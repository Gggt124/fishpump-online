# Design Spec: เปลี่ยนการเชิญลูกค้าเป็นคัดลอกลิงก์เชิญฝั่งร้านค้า

**วันที่:** 2026-12-23  
**สถานะ:** รอผู้ใช้ทบทวนก่อนวางแผนลงมือทำ  
**ขอบเขต:** Frontend-only (`frontend-app/` และเอกสารที่เกี่ยวข้องใน `docs/`) — ไม่แก้ไข `thingsboard/` หรือ `notify/`

---

## 1. ปัญหาและเป้าหมาย

ปัจจุบันระบบยังไม่ได้เปิดใช้งาน SMTP ส่งอีเมล (`email=dryrun` ใน `fp-notify` และ ThingsBoard CE ยังไม่มี Mail Server) ทำให้การเชิญลูกค้าใหม่ (`InviteDrawer`, `MemberInviteDrawer`) และการกด `ส่งลิงก์อีกครั้ง` ใน `/shop/customers` และ `CustomerDetailPanel` ต้อง:
1. ยิง `POST /api/user?sendActivationMail=true` / `POST /api/user/sendActivationMail` ไปล้มเหลวทุกครั้ง
2. ตกมาแสดงแถบเหลือง `ระบบยังส่งอีเมลไม่ได้` (ในหน้า `/shop/customers` แถบนี้เด้งไปอยู่บนสุดเหนือช่องค้นหา)
3. แสดงข้อความอายุลิงก์คลาดเคลื่อน (`ลิงก์ใช้ได้ 7 วัน` ทั้งที่ค่าเริ่มต้นของ ThingsBoard CE คือ 24 ชั่วโมง / `ttlMs: 86_400_000`)

**เป้าหมาย:** เปลี่ยน flow การเชิญฝั่งร้านให้เป็น **สร้างบัญชีแบบไม่ส่งอีเมล และคัดลอกลิงก์เชิญ URL ล้วนไปส่งให้ลูกค้าเอง (เช่น LINE / Messenger)** โดยไม่โชว์ URL เต็มบนหน้าจอ และแสดงอายุลิงก์จริงจาก `ttlMs` ของ ThingsBoard

---

## 2. การตัดสินใจที่ผู้ใช้ยืนยันแล้ว

1. **รูปแบบการแสดงผล (Q1 = A):** ใช้ปุ่ม **`คัดลอกลิงก์เชิญ`** เป็นหลัก และ **ไม่แสดง URL เต็มบนหน้าจอ** (ลดความเสี่ยงเผลอแคปหน้าจอหลุด และทำให้ตารางสะอาด)
2. **เนื้อหาที่คัดลอกลงคลิปบอร์ด (Q2 = A):** คัดลอก **เฉพาะ URL ล้วนๆ**
3. **แนวทางหลัก (Approach 1):** ข้ามการยิงอีเมลตอนเชิญโดยตรง (`sendActivationMail=false`) เพื่อตัด latency และ error 500 ที่ไม่จำเป็น

---

## 3. รายละเอียดการเปลี่ยนแปลง

### 3.1 ชั้น API (`src/tb/shopAdmin.ts`, `src/tb/client.ts`, `src/test/fakeTb.ts`)

- **`inviteUser(u)`:**
  - เพิ่มตัวเลือก `sendMail?: boolean` (ค่าเริ่มต้นเป็น `true` เพื่อไม่กระทบพฤติกรรม/unit test เดิมที่ทดสอบกรณีส่งเมล)
  - เมื่อ `u.sendMail === false`: ยิง `POST /api/user?sendActivationMail=false` ตรงๆ ครั้งเดียว ไม่ลองยิง `sendActivationMail=true` ก่อน และคืน `{ user, mailSent: false }`
  - เมื่อ `u.sendMail !== false`: คงพฤติกรรมเดิม (ลองส่งเมลและ fallback หากไม่มี Mail Server)
- **`activationLinkInfo(userId)`:**
  - เพิ่มชนิดข้อมูล `ActivationLinkInfo = { url: string; ttlMs: number | null }`
  - เรียก `GET /api/user/${userId}/activationLinkInfo` แล้วคืน `{ url, ttlMs: typeof info.ttlMs === 'number' && info.ttlMs > 0 ? info.ttlMs : null }`
  - คง `activationLink(userId)` เดิมไว้โดยให้เรียก `activationLinkInfo(userId)` แล้วคืน `.url` เพื่อรักษาความเข้ากันได้ย้อนหลัง

### 3.2 Helper แปลงอายุลิงก์ (`formatInviteTtl`)

- เพิ่มฟังก์ชันล้วน (เช่น ใน `src/screens/shop/inviteRecovery.tsx` หรือ `src/domain/format.ts` ตามความเหมาะสม — เลือกใส่ไว้ใน `inviteRecovery.tsx` หรือใกล้จุดใช้งานเพื่อไม่กระจายไฟล์) แปลง `ttlMs: number | null` เป็นข้อความไทยอ่านง่าย:
  - `ttlMs === null` หรือ `<= 0` → `null` (แสดงข้อความไม่ระบุตัวเลขแทน เช่น `ลิงก์ใช้ได้ครั้งเดียว`)
  - หารวัน (`86_400_000`) ลงตัวและ `>= 2` วัน → `{d} วัน`
  - หารชั่วโมง (`3_600_000`) ลงตัว → `{h} ชั่วโมง` (ดังนั้น `86_400_000` แสดง `24 ชั่วโมง` ตรงกับ ThingsBoard UI)
  - ปัดขึ้นเป็นชั่วโมงเมื่อ `>= 60` นาทีและไม่ลงตัว → `{Math.round(ttlMs / 3_600_000)} ชั่วโมง` หรือ `{m} นาที` เมื่อ `< 60` นาที
- ใช้ข้อความแสดงผลจริงจาก `ttlMs` ทุกจุด แทนการ hardcode `7 วัน`

### 3.3 ฟอร์มเพิ่มลูกค้าใหม่ / เชิญบัญชีลูกค้า (`src/screens/shop/useAddCustomer.ts`, `src/screens/shop/InviteDrawer.tsx`)

- ปุ่มหลัก (`SEND`): เปลี่ยนจาก `ส่งลิงก์เชิญทางอีเมล` → **`สร้างบัญชีและรับลิงก์`**
- ข้อความช่วยใต้ช่อง `อีเมล`: **`ใช้เข้าสู่ระบบ ร้านคัดลอกลิงก์เปิดบัญชีส่งให้ลูกค้าเอง ร้านไม่เห็นรหัสผ่าน`**
- `tb.inviteUser(...)` ส่ง `sendMail: false` ตรงๆ ทั้งใน `useAddCustomer` และ `MemberInviteDrawer`
- หลังสร้างบัญชีเสร็จ เรียก `tb.activationLinkInfo(userId)` ทันที เก็บ `{ url, ttlMs, manual/copyFailed, copied }`
- เปลี่ยนกล่องหลังสร้างบัญชีจาก `Note level="warn"` (`ระบบยังส่งอีเมลไม่ได้...`) เป็น `Note level="info"`:
  - **`สร้างบัญชีแล้ว ส่งลิงก์นี้ให้ลูกค้าตัวจริงเท่านั้น · ใช้ได้ครั้งเดียว`** (ต่อด้วย `({ttlText})` เมื่อมีค่า เช่น `24 ชั่วโมง`)
  - ตัดบรรทัด hardcode `ลิงก์ใช้ได้ 7 วัน` ออก
  - ปุ่มหลัก: **`คัดลอกลิงก์เชิญ`** (ใช้ `copyText(link.url)` และแสดง toast **`คัดลอกแล้ว`**)
  - กรณีคัดลอกไม่สำเร็จ: แสดง `Note level="warn"` ข้อความ `คัดลอกไม่สำเร็จ ลองกดคัดลอกอีกครั้ง`
  - ปุ่มรอง: **`เสร็จแล้ว`**

### 3.4 ตารางลูกค้า, หน้ารายละเอียด และ Hook คัดลอก (`src/screens/shop/inviteRecovery.tsx`, `CustomersScreen.tsx`, `CustomerDetailPanel.tsx`)

- **ตาราง `/shop/customers`:**
  - หัวคอลัมน์ `actions`: `ส่งลิงก์` → **`ลิงก์เชิญ`**
  - ปุ่มในแถว (เฉพาะบัญชี `รอเปิดลิงก์เชิญ`): `ส่งลิงก์อีกครั้ง` → **`คัดลอกลิงก์เชิญ`** (aria-label: `คัดลอกลิงก์เชิญ ${r.customer.title}`)
  - `busyText`: `กำลังดึงลิงก์…`
- **หน้ารายละเอียด `CustomerDetailPanel`:**
  - ปุ่มบัญชี `waitingOwner` (และปุ่มรายบุคคลเมื่อ `!peopleArchived`): เปลี่ยนจาก `ส่งลิงก์อีกครั้ง` → **`คัดลอกลิงก์เชิญ`**, ไอคอนเปลี่ยนจาก `mail` → **`link`** (มีอยู่แล้วใน `src/ui/icons.gen.ts`)
  - คงปุ่ม **`ส่งลิงก์ตั้งรหัสใหม่`** (`requestReset`) ของลูกค้าที่เปิดบัญชีแล้วไว้เหมือนเดิม
- **พฤติกรรม One-click ใน `useInviteRecovery`:**
  - เปลี่ยนการทำงานหลักเป็น `copyInvite(id)` (คงเมธอด `resend` ได้ถ้ามี caller หรือเปลี่ยนเป็น `copyInvite` และอัปเดตทั้ง 3 ไฟล์ที่เรียกใช้)
  - เมื่อกดปุ่ม:
    1. เรียก `tb.activationLinkInfo(id)`
    2. เรียก `copyText(info.url)` ทันที
    3. **สำเร็จ:** เคลียร์ state (ไม่โชว์แถบค้างด้านบนตาราง) และเด้ง toast **`คัดลอกลิงก์เชิญแล้ว · ใช้ได้ {ttlText}`** (หรือ `คัดลอกลิงก์เชิญแล้ว` ถ้าไม่มี `ttlMs`)
    4. **คลิปบอร์ดถูกบล็อกหลัง async fetch (เช่น Safari/iOS หรือ HTTP LAN):** เก็บ `{ url, ttlMs, copyFailed: true, copied: false }` ไว้ใน state แล้วแสดง `InviteRecoveryView` เฉพาะจุดนั้นพร้อม `Note level="warn"` (`เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ กดปุ่มด้านล่างเพื่อคัดลอกอีกครั้ง`) และปุ่ม **`กดคัดลอกอีกครั้ง`** (ซึ่งรอบนี้จะเรียก `copyText` จาก `url` ใน memory ทันที)
    5. **บัญชีเปิดใช้แล้ว (`isAlreadyActive(e)`):** แสดงข้อความ `บัญชีนี้เปิดใช้แล้ว ไม่ต้องส่งลิงก์อีก` และ invalidate `customer-users`
    6. **ดึงลิงก์ล้มเหลวอื่นๆ:** แสดง `Note level="bad"` ข้อความ `ขอลิงก์เชิญไม่สำเร็จ ${failText(e)}`

### 3.5 `TechnicianAccounts.tsx` (อยู่ใน Archive `shopStaff: true`)

- ปรับการเรียก `useInviteRecovery` และข้อความปุ่ม/โน้ตให้ใช้ `sendMail: false`, `activationLinkInfo`, `copyInvite`, และ `SEND` ตัวใหม่ เพื่อให้ compile และสอดคล้องกันทั้งโค้ดเบส (ไม่ลบไฟล์)

### 3.6 `e2e/mock-tb/server.mjs`

- ตรวจสอบแล้วว่า `mock-tb` รองรับ `POST /api/user?sendActivationMail=false` และ `GET /api/user/:id/activationLinkInfo` คืน `{ value, ttlMs: 86_400_000 }` อยู่แล้ว ไม่ต้องเปลี่ยนโครงสร้าง server

---

## 4. ขอบเขตที่ตั้งใจไม่เปลี่ยน

- ไม่แก้ไข `thingsboard/` หรือ `notify/`
- ไม่เปลี่ยนปุ่ม `ส่งลิงก์ตั้งรหัสใหม่` (`tb.requestReset`) สำหรับบัญชีที่เปิดใช้แล้ว
- ไม่เพิ่ม UI คัดลอกข้อความสำเร็จรูปสำหรับ LINE (ผู้ใช้เลือก URL ล้วน)
- ไม่แสดง URL เต็มใน DOM

---

## 5. แผนการทดสอบและการยืนยัน

- **E2E Tests (`frontend-app/e2e/shop.spec.ts`):**
  - อัปเดต selector และข้อความ (`SEND`, `คัดลอกลิงก์เชิญ`) ให้ตรงกับ UI ใหม่ (เสนอให้ผู้ใช้เลือกสั่งรัน Playwright E2E หลังจบ Fast Gate)
- **Unit Tests:**
  - `src/tb/shopAdmin.test.ts`: ทดสอบ `inviteUser({ ..., sendMail: false })` ยิง `sendActivationMail=false` ครั้งเดียว และ `activationLinkInfo` คืน `{ url, ttlMs }` (รวมกรณีไม่มี `ttlMs` หรือไม่มี `value`)
  - `src/screens/shop/customers.test.tsx`: ทดสอบ:
    - ฟอร์มเพิ่มลูกค้าและเชิญบัญชีลูกค้า: ส่ง `sendMail: false`, ไม่แสดงคำเตือน `ระบบยังส่งอีเมลไม่ได้`, แสดงอายุลิงก์จาก `ttlMs` (เช่น `24 ชั่วโมง`), ไม่แสดง `7 วัน`, และไม่มี URL เต็มใน DOM
    - ปุ่ม `คัดลอกลิงก์เชิญ` ในตารางและหน้ารายละเอียด: กดครั้งเดียวดึงลิงก์ + คัดลอก URL ล้วน + แสดง toast พร้อมอายุลิงก์
    - Fallback เมื่อ `copyText` ถูกปฏิเสธครั้งแรก → แสดงปุ่ม `กดคัดลอกอีกครั้ง` → กดซ้ำคัดลอกได้โดยไม่ fetch ใหม่
    - กรณี `isAlreadyActive` และกรณีดึงลิงก์ล้มเหลว
    - ปุ่ม `ส่งลิงก์ตั้งรหัสใหม่` ของลูกค้าที่เปิดใช้แล้วยังทำงานเหมือนเดิม
- **Verification (Fast Gate):**
  - `npm run typecheck`, `npm run lint`, `npm run guard`
  - Targeted Vitest: `npx vitest run src/tb/shopAdmin.test.ts src/screens/shop/customers.test.tsx` (และเทสต์ไฟล์ที่แตะเพิ่มถ้ามี)
  - `npm run build` + `npm run size`
- **Living Docs:**
  - บันทึก ADR การตัดสินใจลง `docs/frontend/history.md`
