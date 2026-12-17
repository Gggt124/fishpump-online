# Archive ระบบช่าง/ระบบร้านหลายบทบาท และย่อข้อมูลติดต่อลูกค้า

วันที่: 2026-12-17
สถานะ: อนุมัติดีไซน์แล้ว (รอตรวจ spec)
ขอบเขต: `frontend-app/` (`src/`, `e2e/mock-tb/` ถ้าจำเป็น) และเอกสาร `docs/`
อ้างอิง: `docs/frontend/map.md`, `docs/backlog/remaining-work.md`, `docs/frontend/history.md`

---

## 1. เป้าหมาย

ลดความซับซ้อนของแอปที่ลูกค้าทั่วไปเห็นว่า "วุ่นวาย" โดย:

1. เหลือบัญชีเพียง 2 แบบ: **เจ้าของธุรกิจ (`owner`) 1 บัญชี** และ **ลูกค้า (`customer`)** ที่เหลือทั้งหมด
2. ปิด/archive ระบบระดับช่างและระบบร้านที่ซับซ้อน (ช่างในร้าน, หลายบทบาท/สิทธิ์, ช่างประจำบ่อ, ข้อมูลร้านหลายฟิลด์, กล่องร้านใน Sidebar `/shop`)
3. ลูกค้าเห็นข้อมูลติดต่อของร้านแบบง่ายๆ เท่านั้น: **ชื่อร้าน + เบอร์โทร + ปุ่มโทร**
4. เก็บโค้ดที่ปิดไว้ใน repo ผ่าน **flag กลาง** ไม่ลบถาวร และมี **เอกสารสถานะสำหรับมนุษย์** ที่อ่านได้โดยไม่ต้องเปิดโค้ด

---

## 2. Flag กลาง (`src/app/features.ts`)

สร้างไฟล์ใหม่:

```ts
/** ฟีเจอร์ที่พักไว้ก่อน (archive) — true = ปิด/ซ่อน, false = เปิดคืน */
export const ARCHIVED_FEATURES = {
  shopStaff: true,       // ระบบช่าง/บทบาท technician/ช่างประจำบ่อ/role matrix/owner-only locks
  familyRole: true,      // บทบาทคนในบ้าน (family) และการแบ่งเจ้าของบ่อ/คนในบ้าน
  shopExtendedInfo: true, // เวลาเปิดร้าน/นอกเวลา/ตั้งแต่ปี/การคัดลอกฟิลด์เหล่านี้
  shopChromeBox: true,   // กล่องร้าน "ร้านปลาคราฟ · 2 บ่อ · 1 ราย" ใน Sidebar /shop
} as const

export type ArchivedFeature = keyof typeof ARCHIVED_FEATURES
export const archived = (k: ArchivedFeature): boolean => ARCHIVED_FEATURES[k]
```

หลักการ:
- ทุกจุดที่ซ่อน/ปิด UI หรือ route ต้องเช็ก flag จากไฟล์นี้ที่เดียว (ไม่กระจายค่าคงที่ตามหน้าจอ)
- คอมโพเนนต์/ฟังก์ชันเดิมยังอยู่ในไฟล์เดิมและไม่ลบออก; เมื่อ flag เป็น `false` ต้องกลับไปทำงานเหมือนเดิม
- ห้ามให้ `src/tb/` หรือ `src/ui/` import `@/app/features` (รักษา layering ใน `src/arch.test.ts`) — ใช้ flag เฉพาะชั้น `screens/`, `app/`, `domain/` (หรือ helper ที่เหมาะสม)

---

## 3. บทบาทบัญชีและพฤติกรรมเมื่อ archive

| ประเภทบัญชี ThingsBoard | `fishpumpRole` | บทบาทเมื่อ flag เปิด (ค่าเริ่มต้น) | หมายเหตุ |
|---|---|---|---|
| `TENANT_ADMIN` | ไม่ใช่ `technician` | `owner` (แสดงว่า "เจ้าของธุรกิจ") | แอปไม่มี UI สร้าง/เชิญ owner หรือ technician เพิ่ม; มีได้ 1 บัญชี |
| `TENANT_ADMIN` | `technician` | **ถูกบล็อก** | แสดงหน้าบล็อกก่อนเข้า route ใดๆ (รวม `/pond`, `/shop`, preview) — มีปุ่มออกจากระบบเท่านั้น |
| `CUSTOMER_USER` | `family` | `customer` (ยุบเป็นลูกค้าปกติ มีสิทธิ์ลูกค้าครบ) | ไม่ต้องย้าย/แก้ข้อมูล ThingsBoard |
| `CUSTOMER_USER` | อื่นๆ | `customer` | เช่นเดิม |

- ข้อมูล/attrs เดิมใน ThingsBoard ไม่แตะ (ไม่ migrate) — ฟิลด์เก่า `shop_info`, `tech` ถูกเพิกเฉยโดย UI
- ตาราง `PERMISSIONS` ใน `domain/permissions.ts` คงไว้เพื่อให้เปิดคืนได้ แต่ role ที่ archive จะเข้าไม่ถึง
- การเชิญบัญชีใหม่ใน `/shop/customers` สร้างได้เฉพาะบัญชีลูกค้า (`CUSTOMER_USER` ใต้ customer นั้น) ไม่มีตัวเลือกบทบาท
- หน้าบล็อกสำหรับ technician: ข้อความไทยชัดเจน เช่นหัวข้อ "บัญชีช่างถูกปิดใช้งานชั่วคราว" รายละเอียด "ตอนนี้ระบบรองรับเฉพาะบัญชีเจ้าของธุรกิจและลูกค้า กรุณาออกจากระบบหรือติดต่อเจ้าของธุรกิจ" และปุ่ม `ออกจากระบบ`
- Implementation: ขยาย `roleOf`/`useSession` ให้รู้สถานะ blocked (เช่น `roleOf` คงคืน `'technician'` เพื่อให้ tests เดิมจบในกรณี flag ปิด และเพิ่ม helper `isBlockedRole` หรือให้ session มี `blocked` boolean) แล้ว `RequireSession` แสดงหน้าบล็อกก่อน render route ลูก; `RequireShop`/`ShopF`/`CustomerF` เช็ค owner เท่านั้นเมื่อ `shopStaff` archived
- `familyRole` archived: `roleOf` คืน `customer` ให้บัญชี `family` ทั้งหมด (รวมถึง `PERMISSIONS` ที่ใช้ `role` นี้)

---

## 4. ฝั่งลูกค้า

### 4.1 หน้า `ร้านที่ดูแล` (`src/screens/settings/ShopInfoScreen.tsx`)
เมื่อ `shopExtendedInfo` archived:
- `DetailFrame` title `ร้านที่ดูแล` subtitle ชื่อบ่อ, backTo `/settings`
- แสดงการ์ดเดียว: ไอคอนร้าน + **ชื่อร้าน** + **เบอร์โทร** (ถ้ามี) และปุ่ม `โทรหาร้าน` (`tel:` link)
- ไม่แสดง: `ช่างประจำบ่อ`, `เบอร์ช่าง`, `เปิดร้าน`, `เรื่องอันตรายนอกเวลา`, `ดูแลบ่อนี้ตั้งแต่ …`, ข้อความ `ข้อมูลร้านและช่างประจำบ่อ`
- ไม่มีเบอร์โทร = ไม่มีปุ่มโทร; ไม่มีชื่อร้าน = ใช้ fallback `ร้านที่ดูแล`
- Loading/error state ใช้รูปแบบ `DetailFrame` เดิม; ยังใช้ `useShop()` / `usePonds()` เหมือนเดิม
- เมื่อ flag เป็น `false` ต้องกลับไปแสดงข้อมูลเต็มเหมือนเดิม (โค้ดเดิมเก็บไว้ในเงื่อนไข flag)

### 4.2 Sidebar / ข้อมูลติดต่อในแอปลูกค้า
- `src/app/shells/customerChrome.tsx`: SideFooter ฝั่งร้านเหลือ `name` + `phone` เท่านั้น (detail เป็นเบอร์โทรหรือข้อความสั้นๆ โดยไม่มีคำว่า "ช่างดูแล"); account detail ใช้ "ลูกค้า · email" แทน "เจ้าของบ่อ · email"
- `CallShop` default label เปลี่ยนเป็น `โทรหาร้าน` และทุกจุดที่เขียน hard-coded `โทรหาช่าง` เปลี่ยนเป็น `โทรหาร้าน`
- `SettingsScreen`:
  - `ROLE` map: `customer: 'ลูกค้า'`, `owner: 'เจ้าของธุรกิจ'` (family/technician คงไว้เพื่อ compile แต่ไม่ถูกใช้)
  - `shopSub` fallback เปลี่ยนจาก `ดูข้อมูลร้านและช่าง` เป็น `ดูข้อมูลติดต่อร้าน`
  - ข้อความ guard: `เปิดอยู่ · ร้านตั้งไว้` / `ปิดอยู่ · ติดต่อร้าน`
- `SettingsShell`: หัวข้อเมนู `ร้านที่ดูแล` คงเดิมได้ (ไม่มีคำว่าช่าง)

### 4.3 ยุบคำว่า "ช่าง" และ "คนในบ้าน" ทั่วแอป
- เปลี่ยนข้อความผู้ใช้เห็นที่มีคำว่า "ช่าง" ให้เป็นคำกลางที่หมายถึงร้าน เช่น:
  - `โทรหาช่าง` → `โทรหาร้าน`
  - `โทรหาช่างประจำบ่อ` → `โทรหาร้าน`
  - `ช่างตั้งไว้` → `ร้านตั้งไว้`
  - `ช่างกำลังทดสอบ` → `ร้านกำลังทดสอบ`
  - `แจ้งช่าง` → `แจ้งร้าน`
  - `ติดต่อช่าง` → `ติดต่อร้าน`
  - `มือถือช่าง` → `มือถือร้าน`
  - `ช่างยังไม่ได้ตั้ง` → `ร้านยังไม่ได้ตั้ง`
  - `ตั้งค่าช่าง` → `ตั้งค่าจากร้าน`
- เปลี่ยนข้อความบทบาท `เจ้าของบ่อ` / `คนในบ้าน` ใน UI ที่เกี่ยวกับรายชื่อ/การเชิญเป็น `ลูกค้า` และลบข้อความจำกัดสิทธิ์เฉพาะคนในบ้านที่ไม่มีแล้ว (เช่น `บัญชีคนในบ้านดูช่วงปกติได้อย่างเดียว…`, `คนในบ้านเห็นบ่อเดียวกับลูกค้า…`)
- `PeopleScreen`: ป้ายบทบาททุกบัญชีเป็น `ลูกค้า`; ข้อความ note เปลี่ยนเป็นแนว `อยากเพิ่มหรือเอารายชื่อออก ให้ติดต่อร้านที่ดูแลจัดการให้ แต่ละคนตั้งการแจ้งเตือนของตัวเองได้`
- รายการไฟล์ที่ต้องตรวจข้อความ (รวมถึงเทสต์ที่ผูกข้อความเดิม): `screens/alerts/AlertDetailScreen.tsx`, `ChannelsTab.tsx`, `RuleEditScreen.tsx`, `RulesTab.tsx`, `screens/settings/GuardScreen.tsx`, `PumpTimerScreen.tsx`, `SafeRangeScreen.tsx`, `PeopleScreen.tsx`, `SettingsScreen.tsx`, `screens/pond/CoolingScreen.tsx`, `screens/pond/CallShop.tsx`, `screens/start/StartScreen.tsx`, และ component ที่แสดงข้อความ warning/error ที่มีคำว่า "ช่าง" — กวาดด้วย `grep` ก่อนแก้ และอัปเดตเทสต์ให้ตรงกัน

---

## 5. ฝั่งเจ้าของธุรกิจ (`/shop*`)

### 5.1 Shell และ Sidebar
- `ShopF` / `RequireShop`: เมื่อ `shopStaff` archived ให้ถือว่า staff = `owner` เท่านั้น; บัญชีอื่นถูก redirect `/pond` (และ technician ถูกบล็อกก่อนถึงที่นี่)
- `shopChrome`:
  - เมื่อ `shopChromeBox` archived: `navHeader` เป็น `undefined` (ซ่อนกล่อง `ร้านปลาคราฟ · 2 บ่อ · 1 ราย`)
  - `navSections` คงเมนู `งานของร้าน` (`อัปเดตบอร์ด`, `เพิ่มบ่อ`, `การแจ้งเตือนของฉัน`) และ search เดิม
  - `navFooter` role label: `เจ้าของธุรกิจ` เท่านั้น (ไม่มีสาขา `ช่าง`)
- `SHOP_TABS` คง 4 แท็บเดิม (`บ่อ`, `ลูกค้า`, `แจ้งเตือน`, `ร้าน`)

### 5.2 ตั้งค่าร้าน (`/shop/settings`)
- `ShopSettingsScreen` (ทั้ง desktop nav และ phone hub):
  - แสดงเฉพาะ `อัปเดตบอร์ด` และ `ข้อมูลร้าน` ในกลุ่ม `งานของร้าน`; ซ่อน `ช่างในร้าน` และ `ใครทำอะไรได้บ้าง`
  - ซ่อนไอคอนกุญแจ (`lockTail`), ข้อความ `เมนูที่มีกุญแจ เฉพาะเจ้าของร้านเปิดได้`, และ `ownerGate` toast `เฉพาะเจ้าของร้าน`
  - subtitle ใช้ `เจ้าของธุรกิจ` (ไม่แสดง `ช่าง`)
- Route `/shop/settings/techs` และ `/shop/settings/roles`: เมื่อ archived ให้ redirect ไป `/shop/settings` (เก็บ lazy imports/ไฟล์ `TechnicianAccounts.tsx`, `RolesScreen.tsx` ไว้ ไม่ลบ)
- `ShopInfoEditPanel` (หน้าข้อมูลร้าน):
  - เหลือฟิลด์: `ชื่อร้าน`, `เบอร์ร้าน`, `ที่อยู่เซิร์ฟเวอร์สำหรับบอร์ด` (จำเป็นต่อขั้นตอนผูกบอร์ดใน `AddPondScreen`)
  - ซ่อน `เวลาเปิดร้าน` และ `เรื่องอันตรายนอกเวลา` เมื่อ `shopExtendedInfo` archived
  - บันทึก `saveShopProfile` เฉพาะ name/phone/server; ยังคัดลอก **ชื่อร้าน + เบอร์โทร** ไปที่ลูกค้าทุกราย (`writeCustomerShop` โดยไม่ส่ง `info`) เพราะหน้าลูกค้าอ่าน `shop_name`/`shop_phone` จาก attribute ของ customer — คง progress/retry เมื่อคัดลอกไม่สำเร็จ
  - ข้อความ note ปรับเป็น `ลูกค้าทุกรายเห็นชื่อร้านและเบอร์นี้ในแอป (ไม่ส่งคำสั่งไปที่บอร์ด)`

### 5.3 หน้าบ่อร้าน (`/shop/pond/:deviceId`)
- `ShopPondScreen`:
  - ตัดแท็บ/section `ช่างประจำบ่อ` และแถว `ช่างประจำบ่อ` ในแท็บภาพรวม; ไม่เรียก `usePondTech`/ไม่แสดงฟอร์มชื่อ-เบอร์ช่างเมื่อ `shopStaff` archived (เก็บ `usePondTech.ts`, `pondTech`, `setPondTech` ไว้)
  - เปลี่ยนชื่อแท็บ `ตั้งค่าช่าง` → `ตั้งค่าจากร้าน`, หัวข้อ `ช่างตั้ง` → `ตั้งค่าจากร้าน`
  - คงปุ่ม/เส้นทาง `กันปั๊มเดินแห้ง`, `กราฟความเย็น`, `กฎจากร้าน`, และส่วนอ่านค่าลูกค้าตั้งเอง
- `ProtectionPanel` และข้อความอื่นๆ ใน `/shop` เปลี่ยนคำว่า ช่าง → ร้าน ตามข้อ 4.3

### 5.4 ลูกค้าใน `/shop` (`CustomersScreen`, `CustomerDetailPanel`, `InviteDrawer`)
- เมื่อ `familyRole` archived:
  - `InviteDrawer` / `MemberInviteForm`: ซ่อน `Segmented` เลือกบทบาท (`คนในบ้าน` / `เจ้าของบ่อ`) และ note เรื่องบทบาท; เชิญเป็นบัญชีลูกค้าเดียว (`inviteUser` ไม่ส่ง `family`)
  - `CustomerDetailPanel`: ป้ายรายชื่อบัญชีทุกคนเป็น `ลูกค้า` (ไม่แบ่ง `เจ้าของบ่อ` / `คนในบ้าน`), ซ่อน/ปรับข้อความ note เรื่องคนในบ้าน
  - Dialog ยืนยันการลบปรับข้อความจาก `บัญชีลูกค้าและคนในบ้าน` → `บัญชีลูกค้า`; เงื่อนไขเตือนลบเจ้าของบ่อ/บัญชีสุดท้ายยังคงอยู่
- `AddPondScreen`: `มือถือช่าง` → `มือถือร้าน`, ลบข้อความ note เรื่องคนในบ้านที่เกี่ยวข้องเมื่อ `familyRole` archived

---

## 6. เอกสารสถานะสำหรับมนุษย์ (ไม่ต้องพึ่ง agent)

### 6.1 ไฟล์ใหม่ `docs/frontend/archived-features.md`
หัวข้อภาษาไทยอ่านง่าย ประกอบด้วย:
1. **สรุปด้านบน:** "ตอนนี้ปิด/พักฟีเจอร์อะไรบ้าง" พร้อม flag และที่เก็บค่า (`frontend-app/src/app/features.ts`)
2. **ตารางทะเบียนต่อฟีเจอร์:** ชื่อฟีเจอร์ · flag · ค่าปัจจุบัน (ปิดอยู่) · ผู้ใช้เห็นอะไรตอนปิด · ไฟล์/route ที่ยังเก็บโค้ดไว้ · วิธีเปิดคืนทีละขั้น · วันที่ตัดสินใจ/เงื่อนไขทบทวน
3. **ขั้นตอนเปิดคืน:** แก้ `ARCHIVED_FEATURES.<key> = false` → รัน `npm run typecheck`, `npm run lint`, `npm run guard`, เทสต์ที่เกี่ยวข้อง, `npm run build` + `npm run size`; ตรวจ route/หน้าจอที่คืนสภาพ
4. **ข้อควรระวัง:** ต่างจาก Delete-Zone (`remaining-work.md`) — ที่นี่คือพักไว้ชั่วคราว ห้ามลบไฟล์ที่ระบุ; ข้อมูล ThingsBoard เดิมไม่ถูก migrate; บัญชี technician เดิมจะเข้ากลับได้เมื่อเปิด `shopStaff` คืน (หรือลบ/แก้ใน ThingsBoard)

### 6.2 อัปเดตลิงก์ในเอกสารเดิม
- `docs/frontend/map.md`: เพิ่มบรรทัดชี้ไป `archived-features.md` ใต้ส่วนต้น/สารบัญบทบาท และหมายเหตุในตารางโมดูลว่าโมดูลที่เกี่ยวข้อง (`shop/`, `screens/shop/*`, role/family) อยู่ภายใต้ flag archive
- `docs/backlog/remaining-work.md` §0: เพิ่มหัวข้อย่อย **Archive-Zone (ฟีเจอร์ที่พักไว้ชั่วคราวด้วย Flag)** สั้นๆ ชี้ไปทะเบียนกลาง (ไม่ซ้ำรายละเอียด)
- `docs/frontend/history.md`: เพิ่ม ADR วันที่ 17 ธ.ค. 2569 เรื่องการ archive ระบบช่าง/หลายบทบาท + เหตุผลและวิธีเปิดคืน

---

## 7. ข้อผิดพลาด / Edge cases

- บัญชี technician เดิมล็อกอิน: เห็นหน้าบล็อกทุกเส้นทาง ไม่เห็นข้อมูลบ่อ/ร้าน; ปุ่มออกจากระบบทำงาน
- Deep link ไป `/shop/settings/techs` หรือ `/shop/settings/roles` → redirect `/shop/settings`
- ชื่อร้าน/เบอร์โทรว่าง: หน้า `ร้านที่ดูแล` ยังแสดงการ์ดได้ ไม่มีปุ่มโทร และไม่สร้าง `tel:` ว่าง
- การคัดลอกข้อมูลร้านไปลูกค้าไม่สำเร็จบางราย: คงสถานะ/ปุ่ม retry เดิม (คัดลอกเฉพาะรายที่ยังไม่สำเร็จ)
- `dev:mock`: ต้องยังสลับทดสอบสถานะบ่อ/ปั๊ม/แจ้งเตือนได้ตามเดิม; มีบัญชี owner, customer และ technician ใน mock อยู่แล้ว (`e2e/mock-tb/accounts.json`) ใช้ทดสอบหน้าบล็อกได้

---

## 8. แผนการตรวจสอบ

1. **Unit/Component (Vitest):**
   - role/session: technician ถูกบล็อก, family → customer, owner ยังเข้า `/shop` ได้
   - `ShopInfoScreen`: เหลือชื่อร้าน+เบอร์+ปุ่มโทร; ไม่มีข้อความ ช่าง/เวลาเปิดร้าน/นอกเวลา; ไม่มีเบอร์ = ไม่มีลิงก์ `tel:`
   - `SettingsScreen`/`SettingsShell`/`customerChrome`: ข้อความและบทบาทใหม่
   - `ShopSettingsScreen`: ซ่อน `ช่างในร้าน`/`ใครทำอะไรได้บ้าง`; route เก่า redirect
   - `ShopInfoEditPanel`: ฟิลด์เหลือ name/phone/server; บันทึกแล้วคัดลอกเฉพาะ name/phone
   - `ShopPondScreen`: ไม่มี section ช่างประจำบ่อ; ชื่อแท็บใหม่
   - `InviteDrawer`/`CustomerDetailPanel`: ไม่มีตัวเลือกบทบาท/คนในบ้าน; เชิญเป็นลูกค้า
   - อัปเดตเทสต์เดิมทุกไฟล์ที่ผูกข้อความ "ช่าง"/"คนในบ้าน"/route เก่า
2. **Fast Gate (ตาม `frontend-app/AGENTS.md` §6):** `npm run typecheck`, `npm run lint`, `npm run guard`, targeted Vitest ของไฟล์ที่แก้, `npm run build` + `npm run size`
3. **ตรวจด้วยตา:** ตรวจหน้า `ร้านที่ดูแล`, `ตั้งค่า`, `/shop` sidebar, `/shop/settings`, `/shop/pond/:id` ตาม Canvas Look Check ที่เกี่ยวข้อง (เสนอทำหลังแก้เสร็จ)
