# Design Spec: โหมดเจ้าของธุรกิจ "เข้าใช้งานในนามลูกค้า" (Customer Impersonation)

**วันที่:** 2026-12-24  
**สถานะ:** รอผู้ใช้ทบทวนก่อนวางแผนลงมือทำ  
**ขอบเขต:** Frontend-only (`frontend-app/` และเอกสารที่เกี่ยวข้องใน `docs/`) — ไม่แก้ไข `thingsboard/`, `notify/` หรือ `firmware/`

---

## 1. ปัญหาและเป้าหมาย

ปัจจุบันบัญชี **เจ้าของธุรกิจ** (`TENANT_ADMIN`) มีสิทธิ์หลังบ้านบน ThingsBoard ครบอยู่แล้ว แต่ในแอป (`frontend-app/`) ส่วนตั้งค่าฝั่งลูกค้าหลายอย่างถูกกันไว้เป็น "ดูอย่างเดียว" ทั้งใน `ShopPondScreen` (`TechTab`) และโหมด `ดูแบบที่ลูกค้าเห็น` (`/pond/:pondId?preview=1`) รวมถึงหน้าตั้งค่าบัญชี/การแจ้งเตือน/Wi‑Fi/กฎของลูกค้าที่เจ้าของเข้าแทนไม่ได้ ทำให้ช่วยลูกค้าที่ใช้งานไม่คล่องได้ไม่เต็มที่

**เป้าหมาย:** ให้เจ้าของธุรกิจเข้าถึงและตั้งค่าแทนลูกค้าได้ครบทุกอย่างที่ลูกค้าทำได้จริง (สั่งปั๊ม/ชิลเลอร์/ล้างกรอง, ช่วงปกติของน้ำ, ตั้งเวลาปั๊ม/ล้างกรอง, Wi‑Fi บอร์ด, กฎลูกค้า, รับทราบแจ้งเตือน, การแจ้งเตือน Telegram/อีเมล/ช่วงเงียบ, เบอร์โทร, หน้าตาแอป) ผ่าน **โหมด "เข้าใช้งานในนามลูกค้า" (Impersonation)** โดย **ไม่** เก็บหรือแสดงรหัสผ่านดิบของลูกค้า และไม่ต้องสร้างฟอร์มตั้งค่าซ้ำ 2 ชุดหรือแก้บริการหลังบ้าน

---

## 2. การตัดสินใจที่ผู้ใช้ยืนยันแล้ว

1. **การจัดการรหัสผ่าน (Q1 = A):** ไม่เก็บและไม่แสดงรหัสผ่านจริงของลูกค้า (ThingsBoard CE เก็บรหัสผ่านแบบแฮชทางเดียว **BCrypt**) — ใช้โหมดเข้าใช้งานในนามลูกค้าแทน
2. **รูปแบบการเข้าถึง (Q2 = A):** สลับเข้าหน้าแอปลูกค้าเต็มรูปแบบด้วย JWT ของลูกค้ารายนั้น (`GET /api/user/{userId}/token`) พร้อมแถบเตือนถาวรและปุ่ม **`กลับหน้าร้าน`** ตลอดเวลา
3. **ปุ่ม `ดูแบบที่ลูกค้าเห็น` เดิม (Q3 = A):** แทนที่ด้วยปุ่มเดียว **`เข้าใช้งานในนามลูกค้า`** — บ่อที่มีบัญชีลูกค้าเปิดใช้งานแล้วจะเข้าตั้งค่าแทนได้เต็มรูปแบบ ส่วนบ่อที่ยังไม่มีลูกค้าหรือบัญชีลูกค้ายังไม่เปิดใช้งานจะตกไปใช้โหมดดูอย่างเดียว (`?preview=1`) พร้อมคำอธิบายสั้นๆ
4. **กรณีลูกค้าเปิดใช้งานแล้วแต่ลืมรหัสผ่าน (Q4 = A):** รอบนี้คงปุ่ม **`ส่งลิงก์ตั้งรหัสใหม่`** (`requestReset`) ทางอีเมลไว้ตามเดิม พร้อมหมายเหตุสั้นๆ ว่าต้องเปิดระบบอีเมล (SMTP) ก่อนส่ง (ThingsBoard CE ไม่มี API คืนลิงก์ตั้งรหัสผ่านใหม่โดยไม่ผ่านอีเมล และตอนนี้ `email=dryrun`)
5. **สถาปัตยกรรม Session (แนวทางที่ 1):** ใช้ `sessionStorage` Overlay แยกระดับแท็บ — เก็บ token ของเจ้าของไว้ใน `localStorage` ตามเดิมเสมอ
6. **แยก `localStorage` ของเครื่องเจ้าของ (Grilling 1A + 3A):** ขณะสวมสิทธิ์ `DisplayProvider` (`fp.display`) และ `lastPond` (`fp.pond`) ใช้ `sessionStorage` (`fp.imp.display`, `fp.imp.pond`) แทน `localStorage` — ไม่เขียนทับและไม่ลบค่าของเจ้าของใน `localStorage` และยังแก้หน้า `หน้าตาแอป` (`/settings/display`) บันทึกลงบัญชีลูกค้าได้เต็มที่
7. **รับทราบแจ้งเตือน (Grilling 2A + 9A):** กด `รับทราบ` (`AlertDetailScreen`) และ `รับทราบทั้งหมด` (`AlertsFeedTab`) ได้ แต่ขึ้น `Dialog` ยืนยันก่อนส่งจริงทุกครั้ง (*"จะบันทึกชื่อผู้รับทราบเป็น {label}"* → `รับทราบในนามลูกค้า` / `ยกเลิก`)
8. **การออกจากโหมด, ปุ่ม Back, และ Idle Timeout (Grilling 4A + 5A + 6B):** ออกได้ทางปุ่ม **`กลับหน้าร้าน`** เท่านั้น (คง `RequireShop` เดิม), ไม่มี auto-timeout, แถบเตือนมีปุ่มเดียว `กลับหน้าร้าน`, และเปลี่ยนปุ่ม `ออกจากระบบ` → `กลับหน้าร้าน` ครบทั้ง 3 จุดฝั่งลูกค้า (`SettingsScreen`, `PondIndex/NoPond`, `GraphScreen` empty state)
9. **ฟอร์มที่ยังไม่บันทึกและกรณี token เจ้าของหมดอายุ (Grilling 7A + 8A):**
   - กด `กลับหน้าร้าน` ขณะมีฟอร์ม dirty (ติดตามผ่าน dirty tracker ใน `unsaved.tsx` โดยไม่เพิ่ม `useBlocker` ซ้อน) → ขึ้น `Dialog` ยืนยันก่อนทิ้งที่แก้และกลับหน้าร้าน
   - หาก token เจ้าของใน `localStorage` หมดอายุระหว่างสวมสิทธิ์ → ล้าง overlay แล้วพาไป `/login` พร้อมข้อความ `เซสชันเจ้าของหมดอายุ กรุณาเข้าสู่ระบบใหม่`

---

## 3. รายละเอียดทางสถาปัตยกรรมและโมดูล

### 3.1 `src/tb/impersonateStorage.ts` (ไฟล์ใหม่)

สร้าง storage wrapper ระดับแท็บสำหรับครอบ `window.localStorage`:

- **Keys ใน `sessionStorage`:**
  - `fp.imp.jwt` — JWT ของลูกค้าขณะสวมสิทธิ์
  - `fp.imp.refresh` — Refresh token ของลูกค้าขณะสวมสิทธิ์
  - `fp.imp.meta` — JSON `{ userId, customerId, label, email, returnTo }` (`ImpersonationMeta`)
  - `fp.imp.display` — แคชค่าหน้าตาแอป (`Display`) เฉพาะโหมดสวมสิทธิ์ (Grilling 1A)
  - `fp.imp.pond` — บ่อล่าสุดเฉพาะโหมดสวมสิทธิ์ (Grilling 1A)
- **พฤติกรรม:**
  - เมื่อมี `fp.imp.meta` ใน `sessionStorage` และเรียก `getItem` / `setItem` / `removeItem` ด้วย `JWT_KEY` หรือ `REFRESH_KEY` → อ่าน/เขียนที่ `fp.imp.jwt` / `fp.imp.refresh` ใน `sessionStorage` แทน `localStorage`
  - เมื่อ **ไม่ได้** สวมสิทธิ์ → ส่งต่อไปยัง `localStorage` ตามปกติ
  - `setImpersonation(meta, jwt, refreshToken)` เขียนทั้ง 3 key ลง `sessionStorage` (หาก `sessionStorage` เขียนไม่สำเร็จให้ throw โดยไม่แตะ `localStorage`)
  - `clearImpersonation()` ลบทั้ง 3 key ออกจาก `sessionStorage`
  - `readImpersonation()` อ่านและ validate shape ของ `fp.imp.meta` (ถ้า JSON เสียหรือฟิลด์หลักว่างให้ลบทิ้งและคืน `null`)
  - `validateReturnTo`: ตรวจสอบ `returnTo` ด้วย `safeShopBack` (fallback `/shop`)
- **ผลลัพธ์:**
  - `localStorage` ของเจ้าของไม่ถูกเขียนทับ ไม่ชนข้ามแท็บ และปิดแท็บแล้วเบราว์เซอร์ยังเป็นบัญชีเจ้าของ 100%
  - รีเฟรชหน้า (`F5`) แท็บเดิมยังอยู่ในโหมดสวมสิทธิ์ต่อได้
  - `tb.token()`, WebSocket (`subscribeDevice`), และ `fp-notify` (`createBrowserNotifyClient(tb)`) ใช้ token ของลูกค้าโดยอัตโนมัติ

### 3.2 `src/tb/http.ts`, `src/tb/shopAdmin.ts`, `src/tb/client.ts`, `src/tb/browser.ts`

- **`src/tb/auth.ts` & `src/tb/http.ts`:**
  - `http.ts`: เพิ่มเมธอด `resetSession()` เพื่อเพิ่ม `sessionEpoch += 1`, ตั้ง `refreshing = null`, และตั้ง `lostReported = false`
  - **เหตุผล:** ป้องกัน race condition กรณีมีคำขอ refresh token ของลูกค้าค้างอยู่ตอนกด `กลับหน้าร้าน` ไม่ให้เขียน token ลูกค้ากลับลง `localStorage` ของเจ้าของ
  - `auth.ts`: ส่งเหตุผล `'logout' | 'auth_lost'` เข้า `onLogout` listener (เป็น optional param เพื่อเข้ากันได้กับ caller เดิมทุกจุด) เพื่อแยกการล็อกเอาต์จริงออกจากกรณี JWT ลูกค้าหมดอายุระหว่างสวมสิทธิ์
  - คง `clearTokens()` เดิมไว้: เมื่อ `authLost` เกิดขณะสวมสิทธิ์ `clearTokens()` จะลบเฉพาะ `fp.imp.jwt`/`fp.imp.refresh` ใน `sessionStorage` (ไม่กระทบ `localStorage` ของเจ้าของ); ส่วนการเรียก `logout()` จริงจะล้าง overlay ใน `sessionStorage` ด้วย
- **`src/tb/shopAdmin.ts`:**
  - เพิ่ม `impersonateUser(userId: string): Promise<{ token: string; refreshToken: string }>` เรียก `GET /api/user/${encodeURIComponent(userId)}/token`
  - ตรวจสอบว่าผลลัพธ์มี `token` และ `refreshToken` ที่เป็น string ไม่ว่าง มิฉะนั้น throw `HttpError`
- **`src/tb/client.ts` & `src/tb/browser.ts`:**
  - รับตัวเลือก `impersonationStorage?: Storage` (ใน `browser.ts` ส่ง `window.sessionStorage`; เทสต์ที่ไม่ใช้จะไม่เปิด overlay และ fallback ทำงานปลอดภัย)
  - เพิ่มบน `TbClient`:
    - `impersonation(): ImpersonationMeta | null`
    - `enterImpersonation(userId: string, meta: Omit<ImpersonationMeta, 'userId'>): Promise<TbUser>`
      1. ปฏิเสธหากกำลังสวมสิทธิ์อยู่แล้ว (กันการซ้อน session)
      2. เรียก `admin.impersonateUser(userId)` ด้วย JWT ของเจ้าของ
      3. เขียน overlay ลง `sessionStorage` และเรียก `http.resetSession()`, `shop.resetCache()`, `admin.resetCache()`
      4. เรียก `GET /api/auth/user` ด้วย JWT ของลูกค้าเพื่อยืนยันและโหลดข้อมูล `TbUser`
      5. หากขั้น 4 ล้มเหลว → **rollback** ทันที (`clearImpersonation()`, `http.resetSession()`, reset caches) แล้ว throw error ต่อ เพื่อให้เจ้าของยังคงอยู่ในหน้าร้าน
    - `exitImpersonation(): Promise<TbUser | null>`
      1. ลบ overlay จาก `sessionStorage`
      2. เรียก `http.resetSession()`, `shop.resetCache()`, `admin.resetCache()`
      3. **ไม่** เรียก `/api/auth/logout` (เพื่อไม่ตัด session จริงของลูกค้า และไม่กระทบ token ของเจ้าของ)
      4. เรียก `auth.currentUser()` เพื่อโหลดบัญชีเจ้าของจาก `localStorage` คืน (ถ้า token เจ้าของหมดอายุแล้วจะคืน `null` เพื่อไป `/login`)
  - ห่อ `logout()` ให้เรียก `clearImpersonation()` ด้วยเมื่อเป็น real logout จากบัญชีเจ้าของ

### 3.3 `src/app/session.tsx` & `src/app/routes.tsx`

- ขยาย `Session`:
  - `impersonation: ImpersonationMeta | null`
  - `loginNotice: string | null` และ `clearLoginNotice(): void` (Grilling 7A)
  - `startImpersonation(userId: string, meta: Omit<ImpersonationMeta, 'userId'>): Promise<{ ok: true; user: TbUser } | { ok: false; error: unknown }>`
  - `stopImpersonation(opts?: { notice?: string }): Promise<{ ok: boolean; returnTo: string }>`
- สกัดฟังก์ชัน `clearAppCaches({ preserveLocal }: { preserveLocal: boolean })`:
  - เคลียร์เสมอ: `qc.cancelQueries()`, `qc.clear()`, `resetJobs()`, `resetCommandWaits()`, `resetPondCache()`, `clearGraphPrefs()`, `clearAddPondDraft()`, `clearImpCaches()` (ลบ `fp.imp.display` และ `fp.imp.pond` ใน `sessionStorage`)
  - เคลียร์เฉพาะตอน real logout (`preserveLocal: false`): `clearDisplayCache()` และ `clearLastPond()` บน `localStorage` (Grilling 1A — ไม่ลบของเจ้าของระหว่างเข้า/ออกโหมดสวมสิทธิ์)
- **การจัดการ `auth_lost` ขณะสวมสิทธิ์:**
  - ขยาย `Session` เพิ่ม `impersonationNotice: string | null` และ `clearImpersonationNotice(): void` (เพราะ `ToastHost` อยู่ใต้ `SessionProvider` ใน `ShellProvider` — ให้ `ShopF` อ่านแล้วแสดง toast และเคลียร์)
  - ใน `SessionProvider` เมื่อ `tb.onLogout(reason)` ได้รับ `reason === 'auth_lost'` และ `tb.impersonation() !== null` ห้ามส่งไป `/login` แต่ให้:
    1. ล้าง overlay + reset caches (`preserveLocal: true`) + โหลดเจ้าของจาก `localStorage`
    2. ตั้ง `impersonationNotice = 'เซสชันลูกค้าหมดอายุ กลับหน้าร้านแล้ว'`
    3. พากลับ `returnTo` (ผ่าน `safeShopBack`)
  - หากโหลดเจ้าของคืนไม่ได้ (`null`) ให้ตั้ง `loginNotice = 'เซสชันเจ้าของหมดอายุ กรุณาเข้าสู่ระบบใหม่'` แล้วเปลี่ยน `status` เป็น `'signedOut'` เพื่อไป `/login` (Grilling 7A)
- **ป้องกัน `signOut()` ตอนสวมสิทธิ์:** หาก `impersonation !== null` เมื่อมีการเรียก `signOut()` ให้เรียก `stopImpersonation()` แทนการออกจากระบบเจ้าของ
- **`HomeRedirect` (`/`) ใน `src/app/routes.tsx`:** หาก `impersonation !== null` ให้พาไป `/pond` แทน `/start` (เจ้าของยังเปิด `/start` เองได้เมื่อต้องการตั้งค่าเริ่มต้นให้ลูกค้า)
- **`LoginRoute` & `LoginScreen.tsx`:** แสดง `loginNotice` เป็น `<Banner>` บนหน้า `welcome` และ `login` เมื่อถูกส่งกลับจากกรณี token เจ้าของหมดอายุระหว่างสวมสิทธิ์ (Grilling 7A)
- **ตรวจสอบ `isPathAllowedForRole` / `CustomerF`:** เมื่อสวมสิทธิ์อยู่ `role` คือ `'customer'` อยู่แล้ว จึงเข้าได้ทุกหน้าฝั่งลูกค้าและใช้ `CUSTOMER_TABS` ได้ตามปกติ (Grilling 4A: ออกได้ทางปุ่ม `กลับหน้าร้าน` เท่านั้น)

---

## 4. รายละเอียด UI/UX และหน้าจอที่เปลี่ยน

### 4.1 แถบเตือนถาวร `ImpersonationBar` (`src/app/ImpersonationBar.tsx` + `src/styles/f/shell.css`)

- แสดงเหนือ `AppShell` ภายใน `<FRoot>` ของ `CustomerFReady` เฉพาะเมื่อ `session.impersonation !== null` (ครอบคลุม `/pond*`, `/graph`, `/graph/full`, `/alerts*`, `/settings*`, `/start`)
- ห่อ content ด้วย `<div className="imp-wrap">` (`display: flex; flex-direction: column; height: 100vh; height: 100dvh; overflow: hidden`) และให้ `.f .imp-wrap .shell` / `.f .imp-wrap .gfull` ใช้ `flex: 1; min-height: 0; height: auto` เพื่อให้ scroll area ภายในไม่ล้นหน้าจอ
- **Tokens & Icons:** ใช้เฉพาะ token และ icon ที่มีอยู่แล้ว (ไม่เพิ่ม token/icon ใหม่):
  - พื้นหลัง `--warn-bg`, ตัวหนังสือ `--warn`, เส้นขอบล่าง `--line`
  - `<Icon name="user" size={18} style="line" />`
  - `<Button variant="secondary" size="sm">กลับหน้าร้าน</Button>` (คงพื้นที่กด `>= 44 px` บนมือถือผ่าน CSS `.f .imp-bar .btn`)
- **Accessibility:** `role="region" aria-label="โหมดเข้าใช้งานในนามลูกค้า"`, ข้อความ `>= 12 px`
- **ข้อความ:**
  - คอม (`desk`/`narrow`): `กำลังเข้าใช้งานในนาม {label} ({email})`
  - มือถือ (`phone`): `ในนาม {label}`
- **พฤติกรรมปุ่ม `กลับหน้าร้าน` (Grilling 8A):**
  - เพิ่ม `hasUnsavedChanges()` ใน `src/app/unsaved.tsx` (อัปเดตโดย `useUnsavedGuard` ตามค่า `dirty` — ไม่เพิ่ม `useBlocker` ซ้อน)
  - เมื่อกด `กลับหน้าร้าน` หาก `hasUnsavedChanges()` เป็น `true` ให้เปิด `Dialog` ยืนยัน: *"มีค่าที่ยังไม่ได้บันทึก ต้องการทิ้งที่แก้และกลับหน้าร้านไหม?"* (ปุ่ม `ทิ้งที่แก้และกลับหน้าร้าน` / `แก้ต่อ`)
  - หากยืนยัน (หรือไม่มีฟอร์มค้าง) ให้เรียก `stopImpersonation()` แล้ว navigate ไปยัง `safeShopBack(res.returnTo)` (หาก `res.ok === false` ให้ `RequireSession` พาไป `/login` พร้อม `loginNotice`)

### 4.2 Helper ข้อความข้อผิดพลาด (`impersonateErrorText`)

ใช้ร่วมกันระหว่าง `CustomerDetailPanel` และ `ShopPondScreen`:

- `HttpError` status `403` → `เซิร์ฟเวอร์ไม่อนุญาตให้เข้าใช้งานในนามลูกค้า (ตรวจสอบการตั้งค่า ThingsBoard: security.user_token_access_enabled)`
- `HttpError` status `400` หรือ `401` → `บัญชีลูกค้านี้ยังไม่ได้เปิดใช้งานหรือถูกปิดอยู่`
- ข้อผิดพลาดอื่น → `เข้าใช้งานในนามลูกค้าไม่สำเร็จ ${failText(e)}`

### 4.3 `src/screens/shop/CustomerDetailPanel.tsx`

- เมื่อลูกค้ามีบัญชีเปิดใช้งาน (`activeUser`):
  - เพิ่มปุ่ม **`เข้าใช้งานในนามลูกค้า`** (`icon="user"`, `variant="primary"` ใน `.shop-cust-acts`, `busyText="กำลังเข้าสู่บัญชีลูกค้า…"`)
  - กดแล้วเรียก `startImpersonation(activeUser.id, { customerId: customer.id, label: customer.title, email: activeUser.email, returnTo: '/shop/customers/' + customer.id })`
  - หากสำเร็จ: ถ้า `ponds.length === 1` → `navigate('/pond/' + ponds[0].id)` มิฉะนั้น → `navigate('/pond')`
  - หากล้มเหลว: แสดง `<Note level="bad">{impersonateErrorText(e)}</Note>` โดยไม่ออกจากหน้าลูกค้า
- เมื่อลูกค้าอยู่ในสถานะ `waitingOwner` (ยังไม่เปิดใช้งาน):
  - คงปุ่ม **`คัดลอกลิงก์เชิญ`** ตามเดิม และไม่เปิดให้กด `เข้าใช้งานในนามลูกค้า` พร้อมหมายเหตุสั้นๆ: `ลูกค้าต้องเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้`
- ปุ่ม **`ส่งลิงก์ตั้งรหัสใหม่`** (Q4 = A):
  - คงการทำงานเดิม (`tb.requestReset`) และเพิ่มหมายเหตุสั้นๆ ใต้แถวปุ่มเมื่อมี `activeUser`: `การส่งลิงก์ตั้งรหัสใหม่ต้องเปิดระบบอีเมล (SMTP) บนเซิร์ฟเวอร์ก่อน`

### 4.4 `src/screens/shop/ShopPondScreen.tsx` (Q3 = A)

- แทนที่ปุ่ม/แถว `ดูแบบที่ลูกค้าเห็น` เดิม (ทั้งในมือถือ `OverviewTab` และหัวหน้าเดสก์ท็อป `ShopPondBody`) ด้วย **`เข้าใช้งานในนามลูกค้า`**
- ดึงรายชื่อบัญชีของลูกค้าของบ่อนั้นด้วย `useQuery({ queryKey: qk.customerUsers(pond.customerId), queryFn: () => tb.customerUsers(pond.customerId!), enabled: !!pond.customerId })`
- **3 กรณีชัดเจน:**
  1. **มีบัญชีลูกค้าที่เปิดใช้งานแล้ว (เลือกด้วย `primaryUserOf` จาก `./CustomerDetailPanel` แล้วตรวจว่า `activated === true`):** ปุ่มกดแล้วเรียก `startImpersonation(activeUser.id, { customerId: pond.customerId!, label: pond.customerTitle ?? activeUser.email, email: activeUser.email, returnTo: '/shop/pond/' + pond.id })` แล้ว `navigate('/pond/' + pond.id)`
  2. **กำลังโหลด `customerUsers`:** แสดงปุ่มในสถานะ disabled / loading (ไม่กระพริบไปโหมดดูอย่างเดียว)
  3. **ยังไม่มีลูกค้าผูกบ่อ หรือไม่มีบัญชีที่เปิดใช้งานแล้ว:** ตกกลับไปเป็นลิงก์ **`ดูแบบที่ลูกค้าเห็น`** (`/pond/${pond.id}?preview=1`, read-only) พร้อมคำอธิบาย `ยังไม่มีบัญชีลูกค้าที่เปิดใช้งาน — ดูได้อย่างเดียว`
- เมื่อ `startImpersonation` ล้มเหลว → แสดง toast ข้อความจาก `impersonateErrorText(e)` และอยู่หน้าบ่อร้านเดิม

### 4.5 หน้าจอฝั่งลูกค้าที่มีข้อควรระวังเมื่อ `impersonation !== null`

- **`src/screens/settings/SettingsScreen.tsx` (ทั้ง phone และ narrow/desk):**
  - ซ่อนรายการ/การ์ด `เปลี่ยนรหัสผ่าน` (เพราะ `POST /api/auth/changePassword` ต้องรู้รหัสผ่านเดิมของลูกค้า)
  - เปลี่ยนรายการ/การ์ด `ออกจากระบบ` เป็น **`กลับหน้าร้าน`** (`icon="back"`, ใช้ `useExitImpersonation()` โดยไม่ขึ้น dialog ยืนยันออกจากระบบ)
- **`src/screens/pond/PondIndex.tsx` (`NoPond`) & `src/screens/graph/GraphScreen.tsx` (empty state 0 บ่อ):**
  - เมื่อ `impersonation !== null` ให้เปลี่ยนปุ่ม `ออกจากระบบ` (ทั้งหัวหน้าและปุ่มใน `Empty` ของ `GraphScreen`) เป็น **`กลับหน้าร้าน`** (`icon="back"`, ใช้ `useExitImpersonation()`) (Grilling 6B)
- **`src/screens/settings/DisplayScreen.tsx` / `src/settings/useDisplay.tsx`:**
  - แก้ไขหน้าตาแอปและบันทึกลงบัญชีลูกค้าได้เต็มที่ (Grilling 3A) แต่เก็บแคชใน `sessionStorage` (`fp.imp.display`) โดยไม่แตะ `localStorage['fp.display']` ของเจ้าของ (Grilling 1A)
- **`src/screens/alerts/AlertDetailScreen.tsx` & `src/screens/alerts/AlertsFeedTab.tsx`:**
  - เมื่อ `impersonation !== null` การกด `รับทราบ` หรือ `รับทราบทั้งหมด` ต้องเปิด `Dialog` ยืนยันก่อนส่งจริงทุกครั้ง (*"จะบันทึกชื่อผู้รับทราบเป็น {impersonation.label}"* → ปุ่ม `รับทราบในนามลูกค้า` / `ยกเลิก`) (Grilling 2A + 9A)
- **`src/screens/settings/PasswordPanel.tsx` (`PasswordScreen`):**
  - หากเปิด `/settings/password` ตรงๆ ขณะสวมสิทธิ์ ให้แสดง `<Note level="info">เปลี่ยนรหัสผ่านลูกค้าจากโหมดนี้ไม่ได้ ให้ลูกค้าเปลี่ยนเองหรือส่งลิงก์ตั้งรหัสใหม่จากหน้ารายละเอียดลูกค้า</Note>` และปุ่ม `กลับ` แทนฟอร์ม
- **`src/screens/alerts/TelegramLinkScreen.tsx`:**
  - หาก `impersonation !== null` ให้แสดง `<Note level="warn">กำลังจัดการบัญชีของ {impersonation.label} — ระวังอย่าเชื่อม Telegram ส่วนตัวของคุณเข้าบัญชีลูกค้า</Note>` ด้านบนสุด (ยังคงกดเชื่อม/ยกเลิก/ทดสอบได้ตามปกติ)

---

## 5. Mock Server (`frontend-app/e2e/mock-tb/server.mjs`)

- เพิ่ม endpoint `GET /api/user/:userId/token`:
  - ตรวจสิทธิ์ผู้เรียกจาก `bearer(req)`: ต้องเป็น `TENANT_ADMIN` เท่านั้น (มิฉะนั้นคืน `403`)
  - หา user ตาม `userId` ใน mock state (ไม่พบคืน `404`)
  - ตรวจสถานะเปิดใช้งานของ user (ยังไม่เปิดใช้งานหรือถูกปิดคืน `400`)
  - ออกคู่ `{ token, refreshToken }` ของลูกค้าคนนั้นด้วย helper เดียวกับ `POST /api/auth/login` (บันทึกใน `state.jwts` เพื่อให้ REST, WebSocket, และ mock `fp-notify` ใช้งานเป็นลูกค้ารายนั้นได้ทันที)
- รองรับการทดสอบครบวงจรบน `npm run dev:mock` (`simulate: true`) รวมถึงทดสอบรีเฟรชหน้า (`F5`) และสลับกลับ `/shop`

---

## 6. ขอบเขตที่ตั้งใจไม่เปลี่ยน

- ไม่แก้ไข `thingsboard/`, `notify/`, หรือ `firmware/`
- ไม่เก็บหรือแสดงรหัสผ่านดิบของลูกค้า และไม่สร้าง endpoint ตั้งรหัสผ่านแทนลูกค้า
- ไม่เปิด/แก้ archived flags (`pondPeople`, `shopStaff`, `familyRole`, `shopExtendedInfo`, `shopChromeBox`, `powerCost`)
- ไม่แก้บอร์ดฐาน OpenDesign จนกว่าจะมี Design Look Check รอบถัดไป (บันทึกข้อยกเว้น UI เพิ่ม `ImpersonationBar` และแทนที่ `ดูแบบที่ลูกค้าเห็น` ลง `docs/frontend/history.md` และ `docs/frontend/map.md`)
- การตรวจสอบบนเซิร์ฟเวอร์จริง (`192.168.1.51`): เมื่อ deploy รอบถัดไป ให้ลองกด `เข้าใช้งานในนามลูกค้า` 1 ครั้งเพื่อยืนยันว่า ThingsBoard CE 4.3.1 เปิด `security.user_token_access_enabled=true` (ค่าเริ่มต้นของ CE คือเปิด)

---

## 7. แผนการทดสอบและการยืนยัน

- **Unit & Component Tests (Vitest):**
  - `src/tb/impersonateStorage.test.ts`: ทดสอบ overlay แยก `sessionStorage`/`localStorage`, persistence ข้าม reload, และ `clearImpersonation` / JSON เสีย
  - `src/tb/http.test.ts`: ทดสอบ `resetSession()` ป้องกัน in-flight refresh ทับ token หลังออกจากโหมดสวมสิทธิ์
  - `src/tb/shopAdmin.test.ts`: ทดสอบ `impersonateUser` (`200`, `403`, `400`, response ไม่มี token) และ rollback เมื่อ `enterImpersonation` โหลด `/api/auth/user` ไม่ผ่าน
  - `src/app/session.test.tsx`: ทดสอบ `startImpersonation`, `stopImpersonation`, `onAuthLost` กลับเป็นเจ้าของแทนการไป `/login`, `signOut()` ขณะสวมสิทธิ์กลับหน้าร้าน, ล้าง cache ครบ, และ `HomeRedirect` ข้าม `/start`
  - `src/screens/shop/customers.test.tsx`: ปุ่ม `เข้าใช้งานในนามลูกค้า` สำหรับลูกค้าที่เปิดใช้งานแล้ว (1 บ่อ → `/pond/:id`, 0/หลายบ่อ → `/pond`), ปิดไว้/คำอธิบายสำหรับ `waitingOwner`, หมายเหตุ SMTP สำหรับ `ส่งลิงก์ตั้งรหัสใหม่`, และการแสดง error `403`/`400`
  - `src/screens/shop/shopPond.test.tsx`: แทนที่ `ดูแบบที่ลูกค้าเห็น` ด้วย `เข้าใช้งานในนามลูกค้า` เมื่อมีบัญชีเปิดใช้งาน, fallback เป็น `?preview=1` เมื่อไม่มีลูกค้าหรือยังไม่เปิดใช้งาน, loading state, และการแสดง toast error
  - `src/app/ImpersonationBar.test.tsx` + tests ใน `SettingsScreen` / `PasswordScreen` / `TelegramLinkScreen`: แถบเตือนบน phone/desk, ปุ่ม `กลับหน้าร้าน`, ซ่อน `เปลี่ยนรหัสผ่าน`, `PasswordScreen` แสดง note, `TelegramLinkScreen` แสดงคำเตือน, และ `vitest-axe` ผ่านครบ light/dark & phone/desk
- **Mock Server Test:**
  - `node --test e2e/mock-tb/server.test.mjs`: ทดสอบ `GET /api/user/:userId/token` (`200`, `403` non-admin, `404`, `400` unactivated)
- **Fast Gate หลังแก้เสร็จ:**
  - `npm run typecheck`, `npm run lint`, `npm run guard`
  - Targeted Vitest บนไฟล์เทสต์ที่แตะทั้งหมด
  - `npm run build` + `npm run size`
- **Slow / Deep Checks (เสนอให้ผู้ใช้เลือกสั่งหลังจบ Fast Gate):**
  - Targeted Playwright E2E (`e2e/shop.spec.ts`)
  - Full Vitest / Full Playwright E2E / Design Look Check (OpenDesign)
