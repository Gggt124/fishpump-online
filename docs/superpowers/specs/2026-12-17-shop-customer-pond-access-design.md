# ออกแบบการจัดการบัญชีลูกค้าและสิทธิ์เข้าถึงบ่อฝั่งร้าน (Shop Customer & Pond Access)

วันที่: 2026-12-17
สถานะ: อนุมัติแล้ว (Finalized after `/grill-me`)
ขอบเขต: `frontend-app/` (`src/tb/`, `src/test/fakeTb.ts`, `src/screens/shop/`, `src/styles/f/shop.css`, `e2e/mock-tb/server.mjs`)

---

## 1. เป้าหมายและปัญหาที่แก้

ในโครงสร้าง ThingsBoard CE ปัจจุบัน:
- 1 บ่อ (Device ประเภท `fishpump`) ผูกกับลูกค้า (`Customer`) ได้ทีละ 1 ราย (หรือว่างไม่มีเจ้าของ)
- บัญชีผู้ใช้ (`CUSTOMER_USER`: `เจ้าของบ่อ` และ `คนในบ้าน`) ภายใต้ Customer เดียวกันจะมองเห็นบ่อทั้งหมดที่ผูกกับ Customer นั้น

จุดบอดของ UI ปัจจุบัน:
1. **เพิ่ม/ลดบ่อให้ลูกค้าเดิมไม่ได้:** หน้า `/shop/customers` (`CustomerDetailPanel.tsx`) แสดงเฉพาะรายการบ่อที่มีอยู่ แต่ไม่มีปุ่มเพิ่มบ่อว่าง, ย้ายบ่อจากลูกค้ารายอื่น, หรือถอดบ่อออกจากลูกค้าเดิม (`shopAdmin.ts` ไม่มี `unassignDevice`)
2. **จัดการสิทธิ์บ่อจากหน้าบ่อไม่ได้:** หน้า `/shop/pond/:id` (`ShopPondScreen.tsx`) แสดงเพียงชื่อลูกค้าและเบอร์โทร แต่ไม่มีจุดกดมอบบ่อว่าง, เปลี่ยนลูกค้า, หรือถอดลูกค้าออกจากบ่อนั้น
3. **แก้ไข/ลบลูกค้า และลบคนในบ้านไม่ได้:** ไม่มี UI แก้ไขข้อมูลลูกค้าเดิม (`updateCustomer`), ลบลูกค้า (`deleteCustomer`), หรือลบบัญชีคนในบ้าน/บัญชีรอเชิญ (`deleteUser` มีใน `shopAdmin.ts` แล้วแต่ยังไม่ถูกนำมาใช้ในหน้าลูกค้า)

---

## 2. สถาปัตยกรรม & Data Layer

### 2.1 `src/tb/shopAdmin.ts` และ `src/tb/client.ts`
เพิ่ม 3 เมธอดสำหรับ `TENANT_ADMIN` ตาม ThingsBoard CE REST API:
- `unassignDevice(deviceId: string): Promise<void>`
  - เรียก `DELETE /api/customer/device/${deviceId}` (ใช้ `must(...)`)
- `updateCustomer(c: { id: string; title: string; phone: string | null; email: string | null }): Promise<Customer>`
  - เรียก `POST /api/customer` โดยส่ง `id: { id: c.id, entityType: 'CUSTOMER' }`, `title`, `phone: c.phone ?? undefined`, `email: c.email ?? undefined` แล้วคืนค่า `toCustomer(body ?? {})`
- `deleteCustomer(customerId: string): Promise<void>`
  - เรียก `DELETE /api/customer/${customerId}` (ใช้ `must(...)`)

ใช้เมธอดที่มีอยู่แล้วร่วมด้วย:
- `assignDevice(customerId: string, deviceId: string)` → `POST /api/customer/${customerId}/device/${deviceId}` (ใน ThingsBoard การ assign device ให้ customer ใหม่จะย้ายออกจาก customer เดิมอัตโนมัติ)
- `deleteUser(userId: string)` → `DELETE /api/user/${userId}`

### 2.2 Mock & Test Doubles (`src/test/fakeTb.ts`, `e2e/mock-tb/server.mjs`)
- **`src/test/fakeTb.ts`:**
  - เพิ่ม `unassignDevice` (ลบ `fake.assigned[deviceId]` และบันทึก log `unassignDevice:${deviceId}`)
  - เพิ่ม `updateCustomer` (อัปเดต `fake.customers` และบันทึก `updatedCustomers`)
  - เพิ่ม `deleteCustomer` (ลบออกจาก `fake.customers` / `fake.users` และบันทึก `deletedCustomers`)
- **`e2e/mock-tb/server.mjs`:**
  - `POST /api/customer`: ถ้า body มี `id?.id` ให้แก้ไขข้อมูลลูกค้าเดิมใน `state.customers` (เช็กชื่อซ้ำยกเว้นตัวเอง; ถ้าไม่พบคืน `404`)
  - `DELETE /api/customer/:id`: ลบลูกค้าใน `state.customers` & `state.customerAttrs`, ถอด `customerId = null` จาก devices ที่ค้างอยู่, และลบ users + activation tokens ของลูกค้ารายนั้น
  - `DELETE /api/customer/device/:id`: ตั้ง `dev.customerId = null`, เพิ่ม audit row `UNASSIGNED_FROM_CUSTOMER`, และคืน `deviceJson(dev)`
  - `DELETE /api/user/:id`: รองรับการลบ user ที่ไม่ใช่ owner หลักที่กำลังใช้งาน (หรือ user ใน `state.extraUsers` / `CUSTOMER_USER` ของ mock) เพื่อให้กดทดสอบลบคนในบ้านใน `dev:mock` ได้จริง

### 2.3 Query Invalidation & Error Mapping
- ทุก action สำเร็จให้ invalidate queries ที่เกี่ยวข้อง:
  - เพิ่ม/ถอด/ย้ายบ่อ → `qk.shopDevices()` (และ `qk.customers()` เมื่อมีการย้าย/เปลี่ยนชื่อ)
  - แก้ไข/ลบลูกค้า → `qk.customers()`, `qk.shopDevices()`, `qkRoot('customer-users')`
  - ลบผู้ใช้ → `qkRoot('customer-users')`
- ใช้ `failText(e)` แสดงข้อความภาษาไทยที่เข้าใจง่าย และกรณีชื่อซ้ำ (`isTaken(e)`) ให้แจ้งว่า *"มีลูกค้าชื่อนี้อยู่แล้ว ใช้ชื่ออื่นหรือเพิ่มชื่อเล่นต่อท้าย"*

---

## 3. การออกแบบ UI/UX ฝั่งหน้าลูกค้า (`/shop/customers`)

ใช้ Responsive Overlay เดิม (`Sheet` บน `phone`, `Drawer` บน `narrow`/`desk`) และ `Dialog` ยืนยันสำหรับงานที่ลบ/ถอดสิทธิ์

### 3.1 หัวการ์ดลูกค้าใน `CustomerDetailPanel.tsx`
- เพิ่มปุ่ม `แก้ไข` และ `ลบลูกค้า` ในกลุ่มปุ่มจัดการของลูกค้า (`shop-cust-acts` หรือส่วนหัวการ์ด):
  - **แก้ไขข้อมูลลูกค้า (`EditCustomerOverlay`):**
    - ฟอร์มแก้ไข `ชื่อลูกค้าหรือร้าน` (บังคับกรอก), `เบอร์โทร`, `อีเมลติดต่อ` (มีคำอธิบายใต้ช่องอีเมลว่า *"ใช้ติดต่อเท่านั้น — หากเปลี่ยนอีเมลล็อกอิน ให้เชิญบัญชีใหม่แล้วลบบัญชีเดิม"*)
    - กดบันทึก → เรียก `tb.updateCustomer(...)` → invalidate + toast `"บันทึกข้อมูลลูกค้าแล้ว"`
  - **ลบลูกค้า (`Dialog` ยืนยัน):**
    - หาก `ponds.length > 0` → เปิด `Dialog` แจ้งเตือน *"ยังลบลูกค้าไม่ได้เพราะมีบ่อผูกอยู่ N บ่อ กรุณาถอดหรือย้ายบ่อออกก่อน"* (มีปุ่มปิดอย่างเดียว เพื่อป้องกันบ่อหลุดโดยไม่ตั้งใจ)
    - หาก `ponds.length === 0` → เปิด `Dialog` ยืนยัน *"ลบลูกค้า [ชื่อ]?"* พร้อมอธิบายว่าบัญชีลูกค้าและคนในบ้านของรายนี้จะเข้าแอปไม่ได้อีก กดยืนยัน → เรียก `tb.deleteCustomer(customer.id)` → invalidate + toast + `navigate('/shop/customers')`

### 3.2 ส่วน `บ่อของลูกค้า · N` ใน `CustomerDetailPanel.tsx`
- **ปุ่มเพิ่มบ่อ:** ใส่ `action={{ label: 'เพิ่มบ่อ', icon: 'add', ... }}` บน `SectionHeader` ของส่วนนี้
  - กดแล้วเปิด **`CustomerPondsOverlay`** (มีช่องค้นหา) แสดงเฉพาะ **บ่อว่าง (ยังไม่มีลูกค้า)** เท่านั้น — เลือกด้วย `Checkbox` ได้หลายบ่อพร้อมกัน และไม่แสดงบ่อของลูกค้ารายอื่นเพื่อป้องกันการกดย้ายผิดพลาด (หากไม่มีบ่อว่าง จะแสดงคำแนะนำให้ถอดบ่อจากลูกค้ารายเดิมก่อน หรือไปจัดการสิทธิ์ที่หน้าบ่อโดยตรง)
  - กด `บันทึก` → เรียก `tb.assignDevice(customer.id, deviceId)` ทีละบ่อที่เลือก (หากบ่อใดไม่สำเร็จ ให้คงบ่อที่ยังไม่สำเร็จไว้ในรายการเลือกและแสดง error เพื่อกดซ้ำได้โดยไม่ทำซ้ำบ่อที่สำเร็จแล้ว)
- **ปุ่มถอดบ่อในแต่ละแถว:**
  - แสดงแต่ละแถวเป็น container `.row` (ไม่ซ้อน `<button>` ใน `<button>` ตามกฎ `useNoNestedControl`) โดยด้านซ้ายเป็นปุ่ม/ลิงก์กดเข้าไปยัง `/shop/pond/${p.id}` และด้านขวา (`.rtail`) มีค่าอุณหภูมิ + ปุ่ม `ถอด` (`Button` `size="sm"` `variant="ghost"`/`secondary`, `min-height >= 44px` บนมือถือ)
  - กด `ถอด` → เปิด `Dialog` ยืนยันระดับอันตรายสีแดง (`tone="bad"`, `variant="danger"`) หัวข้อ *"ถอดบ่อ [ชื่อบ่อ] ออกจาก [ชื่อลูกค้า]?"* ปุ่ม **`ยืนยันถอดบ่อ`** พร้อมข้อความเตือนชัดเจนว่าจะตัดสิทธิ์เข้าดูและแจ้งเตือนทันที (ค่าตั้งและประวัติในบอร์ดยังอยู่ครบ) — ใช้ข้อความเตือนชุดเดียวกับหน้าบ่อ (`unassignPondConfirmCopy`)
  - ยืนยัน → เรียก `tb.unassignDevice(p.id)` → invalidate `qk.shopDevices()` + toast `"ถอดบ่อแล้ว"`

### 3.3 ส่วน `คนที่ดูบ่อได้` ใน `CustomerDetailPanel.tsx`
- ปุ่ม **`เชิญคนเพิ่ม`** (แทนปุ่ม `เชิญคนในบ้าน` เดิม) เปิด Drawer/Sheet เดียวที่เลือกบทบาทได้:
  - **`คนในบ้าน`** (สั่งปั๊มได้ ตั้งกฎและเชิญคนอื่นไม่ได้) vs **`เจ้าของบ่อ`** (ตั้งกฎและเชิญคนเพิ่มได้)
  - หากลูกค้ายังไม่มีบัญชีเลย ให้ตั้งค่าเริ่มต้นเป็น `เจ้าของบ่อ` ให้อัตโนมัติ; หากมีบัญชีอยู่แล้วให้ตั้งค่าเริ่มต้นเป็น `คนในบ้าน`
- สำหรับแต่ละบัญชีในรายการ:
  - แสดงปุ่ม `ลบ` บน **ทุกบัญชี** ในรายการ (ทั้ง `คนในบ้าน`, `บัญชีที่รอเปิดลิงก์เชิญ`, และ `เจ้าของบ่อ`)
  - กด `ลบ` → เปิด `Dialog` ยืนยัน *"ลบบัญชี [ชื่อ/อีเมล]?"*:
    - หากเป็นการลบ `เจ้าของบ่อ` หรือเป็นบัญชีสุดท้ายของลูกค้าที่ยังมีบ่อผูกอยู่ (`ponds.length > 0`) → แสดง `Dialog` เตือนระดับอันตราย (`danger`) ชัดเจนว่า *"ลูกค้าจะเข้าแอปดูบ่อไม่ได้จนกว่าจะเชิญบัญชีใหม่"*
    - ยืนยันแล้วเรียก `tb.deleteUser(u.id)` → invalidate `qkRoot('customer-users')` + toast `"ลบบัญชีแล้ว"`

---

## 4. การออกแบบ UI/UX ฝั่งหน้าบ่อ (`/shop/pond/:id`)

### 4.1 จุดเข้าจัดการสิทธิ์บน `ShopPondScreen.tsx`
- บน **มือถือ (`phone`)**: ใน `List` ท้ายแท็บ `ภาพรวม` เพิ่ม `ListRow` **"สิทธิ์เข้าถึงบ่อ"** แสดงชื่อลูกค้าปัจจุบัน (หรือ `"ยังไม่มีลูกค้า — แตะเพื่อมอบบ่อ"`) ด้านขวาเป็น chevron เปิด `PondAccessOverlay`
- บน **แท็บเล็ต/คอม (`!isPhone`)**: ในการ์ด `บอร์ด` หรือส่วนสรุปของแท็บ `ภาพรวม` (หรือการ์ด `สิทธิ์เข้าถึงบ่อ`) แสดงแถว `ลูกค้าที่เข้าถึงบ่อ` พร้อมค่าปัจจุบัน (`pond.customerTitle ?? 'ยังไม่มีลูกค้า'`) และปุ่ม `จัดการสิทธิ์` (`เปลี่ยน · ถอด` หรือ `มอบบ่อ`) เพื่อเปิด `PondAccessOverlay`

### 4.2 `PondAccessOverlay` (`Sheet` บนมือถือ / `Drawer` บนคอม)
- ชื่อหัวข้อ: `สิทธิ์เข้าถึงบ่อ · ${pond.name}`
- แสดงสถานะปัจจุบันชัดเจน (`ลูกค้าปัจจุบัน: ...` หรือ `ยังไม่มีลูกค้า (บ่อว่าง)`)
- ช่องค้นหาลูกค้า (`SearchField`) + รายการลูกค้าทั้งหมดให้เลือกแบบเลือกเดี่ยว (`OptionRow` / radio pattern):
  - ตัวเลือกแรก (แสดงเมื่อบ่อมีลูกค้าอยู่แล้ว): **"ไม่มีลูกค้า (ถอดบ่อเป็นบ่อว่าง)"**
  - รายการลูกค้าทั้งหมดในร้าน (แสดงชื่อ + เบอร์โทร + จำนวนบ่อที่มีอยู่)
- พฤติกรรมเมื่อกดบันทึก:
  - หากเลือกเหมือนเดิม → ปิด overlay ทันทีโดยไม่ยิง API
  - หากบ่อมีลูกค้าอยู่แล้วและเลือกเปลี่ยนเจ้าของหรือถอดเป็นบ่อว่าง → แสดง `<Note level="bad">` สีแดงเตือนในฟอร์ม และเมื่อกดบันทึกจะแสดง `Dialog` ยืนยันสีแดงระดับอันตราย (`tone="bad"`, `variant="danger"`) ระบุชัดว่าลูกค้าเดิมจะถูกตัดสิทธิ์เข้าดูบ่อและไม่ได้รับแจ้งเตือนทันที ก่อนเรียก `tb.assignDevice` / `tb.unassignDevice`
  - หากมอบจากบ่อว่างให้ลูกค้า → เรียก `tb.assignDevice` ได้เลยโดยไม่ต้องซ้อน Dialog
  - หลังสำเร็จ → invalidate `qk.shopDevices()` + toast แจ้งผล

---

## 5. แผนการตรวจสอบ (Verification Plan)

1. **Unit & Component Tests (Vitest):**
   - `src/tb/shopAdmin.test.ts`: ทดสอบ `unassignDevice`, `updateCustomer`, `deleteCustomer`
   - `src/screens/shop/customers.test.tsx`: ทดสอบเพิ่มบ่อว่าง/ย้ายบ่อให้ลูกค้าเดิม, ถอดบ่อ + Dialog ยืนยัน, แก้ไขลูกค้า, ป้องกันลบลูกค้าเมื่อยังมีบ่อ, ลบลูกค้าเมื่อไม่มีบ่อ, เชิญเพิ่มทั้ง `เจ้าของบ่อ` และ `คนในบ้าน`, และลบบัญชี (พร้อมเตือนอันตรายเมื่อลบเจ้าของบ่อ/บัญชีสุดท้าย)
   - `src/screens/shop/shopPond.test.tsx`: ทดสอบดูและเปลี่ยน/มอบ/ถอดลูกค้าจากหน้า `/shop/pond/:id`
   - `src/arch.test.ts` & `src/styles/css.test.ts`: ยืนยันไม่มี violation และไม่มี `vitest-axe` error
2. **Build, Size & E2E:**
   - `npm run typecheck`, `npm run lint`, `npm run build`, `npm run size` (`< 250 KB` gzip)
   - `e2e/mock-tb/server.test.mjs` + Playwright `e2e/shop.spec.ts` (และ full E2E ก่อนจบงาน)
   - Canvas Look Check (`390x844` & `1440x900`, light & dark) บนหน้า `/shop/customers` และ `/shop/pond/:id`
