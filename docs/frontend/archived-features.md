# ฟีเจอร์ที่พักไว้ชั่วคราว (Archive Flags)

บทบาทเอกสาร: **Status / Archive Registry** — ทะเบียนกลางสำหรับฟีเจอร์ที่ยังเก็บโค้ดไว้ครบแต่ซ่อน/ปิดการใช้งานผ่าน flag
อัปเดตล่าสุด: 2026-12-19 · สเปกที่มาของการตัดสินใจ: [`2026-12-17-archive-shop-staff-design.md`](../superpowers/specs/2026-12-17-archive-shop-staff-design.md), [`2026-12-19-archive-power-cost-design.md`](../superpowers/specs/2026-12-19-archive-power-cost-design.md)

> **สรุปสั้น:** ตอนนี้ปิด/พักฟีเจอร์ช่าง ระบบร้านหลายบทบาท และระบบคำนวณค่าไฟ (ราคา/บาท/ค่าไฟต่อหน่วย) โดยควบคุมจากไฟล์เดียวคือ
> [`frontend-app/src/app/features.ts`](../../frontend-app/src/app/features.ts) ค่าปัจจุบันของทั้ง 5 flag เป็น `true` ทั้งหมด (`true` = ปิด/ซ่อนอยู่, `false` = เปิดคืน)
> แอปจึงเหลือบัญชีผู้ใช้เพียง 2 แบบที่มีผลจริง: **เจ้าของธุรกิจ (`owner`) 1 บัญชี** และ **ลูกค้า (`customer`)**
> โดยบัญชี `family` เดิมจะทำงานเป็นลูกค้าอัตโนมัติ และบัญชี `technician` เดิมจะถูกบล็อกที่หน้าจอแจ้งปิดใช้งานชั่วคราว (ไม่แตะ/ย้ายข้อมูล ThingsBoard เดิม)

---

## ตารางทะเบียนฟีเจอร์ที่พักไว้

| ชื่อฟีเจอร์ | Flag (`src/app/features.ts`) | ค่าปัจจุบัน | ผู้ใช้เห็นอะไรตอนปิด | โค้ด/route ที่ยังเก็บไว้ (ไม่ลบ) | วิธีเปิดคืน | วันที่ตัดสินใจ / เงื่อนไขทบทวน |
|---|---|---|---|---|---|---|
| ระบบช่างในร้าน/ช่างประจำบ่อ/สิทธิ์หลายบทบาท | `shopStaff` | `true` (ปิด) | บัญชี `technician` ถูกบล็อกก่อนเข้า route ทั้งหมด (`บัญชีช่างถูกปิดใช้งานชั่วคราว` + ปุ่มออกจากระบบ); `/shop/settings/techs` และ `/shop/settings/roles` redirect ไป `/shop/settings`; ซ่อนเมนู `ช่างในร้าน`, `ใครทำอะไรได้บ้าง`, ไอคอนกุญแจ, ข้อความ `เฉพาะเจ้าของร้าน`, ส่วน/แถว `ช่างประจำบ่อ` และฟอร์มชื่อ-เบอร์ช่างในหน้าบ่อของร้าน; เปลี่ยนคำว่า `ตั้งค่าช่าง` เป็น `ตั้งค่าจากร้าน`; `/shop` ใช้ได้เฉพาะเจ้าของธุรกิจ | `src/app/features.ts`, `src/domain/permissions.ts` (`roleOf`, `isBlockedRole`, ตาราง `PERMISSIONS`), `src/app/session.tsx`, `src/app/routes.tsx`, `src/app/shells/ShopF.tsx`, `src/app/shells/shopChrome.tsx`, `src/screens/shop/ShopSettingsScreen.tsx`, `src/screens/shop/ShopPondScreen.tsx` (`PondTechEditor`), `src/screens/shop/TechnicianAccounts.tsx`, `src/screens/shop/RolesScreen.tsx`, `src/screens/pond/usePondTech.ts` | ตั้ง `shopStaff: false` แล้วตรวจ `permissions.test.ts`, `routes.test.tsx`, `ShopF.test.tsx`, `shopSettings.test.tsx`, `shopPond.test.tsx`, `shell.test.tsx` และทดสอบ route/หน้าจอที่คืนกลับ | 2026-12-17 — ทบทวนเมื่อต้องการเปิดให้มีช่างหลายบัญชีอีกครั้ง หรือเมื่อออกแบบใหม่ให้บัญชีช่างใช้ได้จริง |
| บทบาทคนในบ้าน (`family`) และการแบ่งเจ้าของบ่อ/คนในบ้าน | `familyRole` | `true` (ปิด) | บัญชี `family` เดิมถูกตีความเป็น `customer` อัตโนมัติ (ไม่ migrate ข้อมูล); หน้าจอเชิญ/รายชื่อลูกค้าไม่มีตัวเลือกบทบาท (`คนในบ้าน`/`เจ้าของบ่อ`) และเชิญเป็นบัญชีลูกค้าปกติ; ข้อความบทบาทแสดง `ลูกค้า` และไม่มีข้อความจำกัดสิทธิ์เฉพาะคนในบ้าน | `src/domain/permissions.ts`, `src/screens/shop/InviteDrawer.tsx` (สาขา `role` เดิม), `src/screens/shop/CustomerDetailPanel.tsx` (สาขา `familyArchived`), `src/screens/settings/PeopleScreen.tsx` `ROLE_LABEL`, `src/screens/settings/SafeRangeScreen.tsx` ข้อความ note เดิม | ตั้ง `familyRole: false` แล้วตรวจ `permissions.test.ts`, `customers.test.tsx`, `peopleShopPhone.test.tsx`, `safeRange.test.tsx`, `addPond.test.tsx` และทดสอบการเชิญ/สิทธิ์คนในบ้าน | 2026-12-17 — ทบทวนเมื่อต้องการแยกสิทธิ์คนในบ้าน/เจ้าของบ่ออีกครั้ง |
| ข้อมูลร้านแบบเต็ม (เวลาเปิดร้าน/เรื่องอันตรายนอกเวลา/ข้อมูลช่าง) และการคัดลอกไปลูกค้า | `shopExtendedInfo` | `true` (ปิด) | หน้าตั้งค่า `ช่องทางติดต่อ` (`/settings/contact`) เป็น**หน้าเดียวใช้ร่วมทุกบ่อ** แสดงชื่อร้าน ข้อความถึงลูกค้า (หลายบรรทัด) และช่องทางที่กรอกไว้ (โทร/Facebook/Line กดใช้งานได้) + ปุ่ม `โทรหาร้าน`; ไม่มีเวลาเปิดร้าน/เรื่องอันตรายนอกเวลา/ช่างประจำบ่อ/เบอร์ช่าง/ดูแลบ่อนี้ตั้งแต่…; Sidebar/ฟุตเตอร์ฝั่งลูกค้าไม่มีกล่องติดต่อแล้ว (เหลือบัญชีผู้ใช้); ปุ่มหัวบ่อ `ติดต่อ` เปิดหน้า `/settings/contact`; หน้าข้อมูลร้านของเจ้าของแก้ `ชื่อร้าน`, `เบอร์ร้าน`, `ข้อความถึงลูกค้า`, `Facebook`, `Line`, `ที่อยู่เซิร์ฟเวอร์สำหรับบอร์ด` และคัดลอกข้อมูลติดต่อไปลูกค้าทุกราย | `src/app/features.ts`, `src/screens/settings/ShopInfoScreen.tsx`, `src/app/routes.tsx`, `src/app/shells/customerChrome.tsx`, `src/screens/pond/PondScreen.tsx`, `src/screens/settings/SettingsScreen.tsx`, `src/screens/settings/SettingsShell.tsx`, `src/screens/shop/ShopInfoEditPanel.tsx`, `src/settings/useShop.ts`, `src/tb/queries.ts`, `src/tb/shopAdmin.ts`, `src/ui/TextField.tsx` (`TextArea`), `src/ui/List.tsx` (`ListRow` href) | ตั้ง `shopExtendedInfo: false` แล้วตรวจ `peopleShopPhone.test.tsx`, `shopSettings.test.tsx`, `settingsHub.test.tsx`, `chrome.test.tsx`, `shell.test.tsx`, `tb/queries.test.ts`, `tb/shopAdmin.test.ts` และทดสอบการคัดลอก `info` ไป customer | 2026-12-17 (ปรับเป็นหน้าติดต่อรวมศูนย์/แยกช่องทาง 2026-12-18) — ทบทวนเมื่อต้องการแสดงเวลาเปิดร้าน/ช่องทางนอกเวลาอีกครั้ง |
| กล่องสรุปร้านใน Sidebar ของ `/shop` (`ร้านปลาคราฟ · 2 บ่อ · 1 ราย`) | `shopChromeBox` | `true` (ปิด) | Sidebar `/shop` ไม่แสดง `navHeader` กล่องสรุปร้าน (เมนู ค้นหา และ footer ยังใช้งานได้ตามเดิม) | `src/app/shells/shopChrome.tsx` (`navHeader`), `src/screens/shop/shell.test.tsx`, `src/screens/shop/addPond.test.tsx` | ตั้ง `shopChromeBox: false` แล้วตรวจ `screens/shop/shell.test.tsx`, `ui/shell.test.tsx`, `screens/shop/addPond.test.tsx` | 2026-12-17 — ทบทวนเมื่อต้องการสรุปจำนวนบ่อ/ลูกค้าใน Sidebar อีกครั้ง |
| ระบบคำนวณค่าไฟ (ราคา/บาท/ค่าไฟต่อหน่วย) | `powerCost` | `true` (ปิด) | คงหน่วยไฟจริง (`kWh`, `W`, `V`) และกราฟกำลังไฟไว้ครบ แต่ซ่อนราคา/บาท/ค่าไฟต่อหน่วยทั้งแอป: `/settings/unit-price` redirect ไป `/settings`; ซ่อนเมนู `ค่าไฟต่อหน่วย` ใน `/settings` และ `/power`; หน้า `/power` เปลี่ยนหัวข้อเป็น `การใช้ไฟ` แสดงเฉพาะ `kWh` (ไม่มี `฿`) และข้อความออฟไลน์ `ไม่ทราบกำลังไฟตอนนี้`; หน้า `/graph?k=power` (มือถือ/คอม/เต็มจอ) และ `PondDesk` ซ่อน `ค่าไฟช่วงนี้ประมาณ`, `ประมาณ … บาท`, `หน่วยละ … บาท` และหมายเหตุ `ค่าไฟคิดจาก …` (บนคอมขยาย 3 การ์ดที่เหลือเป็น `span={4}`); ตัด `ค่าไฟ` ออกจากคำค้นหาเมนู | `src/app/features.ts`, `src/app/routes.tsx` (`UnitPriceRoute`), `src/app/shells/customerChrome.tsx`, `src/screens/settings/SettingsScreen.tsx`, `src/screens/settings/SettingsShell.tsx`, `src/screens/settings/UnitPricePanel.tsx`, `src/screens/pond/PowerScreen.tsx`, `src/screens/pond/UnitPriceSheet.tsx`, `src/screens/pond/PondDesk.tsx`, `src/screens/graph/GraphScreen.tsx`, `src/screens/graph/GraphViews.tsx`, `src/settings/display.ts`, `src/domain/energy.ts` | ตั้ง `powerCost: false` แล้วตรวจ `features.test.ts`, `routes.test.tsx`, `power.test.tsx`, `graph.test.tsx`, `pondDesk.test.tsx`, `settingsHub.test.tsx` และทดสอบ route `/settings/unit-price` กับ sheet `ค่าไฟต่อหน่วย` | 2026-12-19 — ทบทวนเมื่อต้องการเปิดคำนวณค่าไฟโดยประมาณและตั้งค่าไฟต่อหน่วยอีกครั้ง |

> หมายเหตุ: เมื่อเปิด flag ใดคืน ตาราง `PERMISSIONS`, route และ UI เดิมจะกลับมาทำงานตามโค้ดที่เก็บไว้ โดยไม่ต้องย้าย/แก้ข้อมูล ThingsBoard ของลูกค้าหรือช่างเดิม

---

## ขั้นตอนเปิดคืนทีละขั้น

1. แก้ค่าที่ [`frontend-app/src/app/features.ts`](../../frontend-app/src/app/features.ts) เช่น `shopStaff: false`
2. รัน `cd frontend-app`
3. `npm run typecheck`
4. `npm run lint`
5. `npm run guard` (ตรวจ `arch.test.ts`, design tokens, CSS)
6. รัน targeted Vitest ของไฟล์ที่เกี่ยวข้องกับ flag นั้น (ดูคอลัมน์ "วิธีเปิดคืน")
7. `npm run build` และ `npm run size` (ต้องไม่เกินงบ `250 KB` gzip)
8. ทดสอบด้วยตา/`npm run dev:mock`: route และหน้าจอที่เปิดคืน รวมถึงบัญชี `technician` เดิม (ตรวจสอบว่าหน้าบล็อกหายและเข้าได้ตามสิทธิ์เดิม)

---

## ข้อควรระวัง

- **ต่างจาก Delete-Zone ใน [`docs/backlog/remaining-work.md`](../backlog/remaining-work.md):** Archive-Zone คือ "พักไว้ชั่วคราว" — **ห้ามลบไฟล์หรือลบโค้ด** ที่ระบุไว้ในตารางนี้เพราะยังต้องใช้เมื่อเปิดคืน
- ข้อมูล ThingsBoard เดิม **ไม่ถูก migrate**: บัญชี `family` เดิมยังเป็น `family` ใน ThingsBoard และจะกลับมามีผลเป็นบทบาทคนในบ้านเมื่อ `familyRole: false`; บัญชี `technician` เดิมจะเข้าใช้งานได้อีกครั้งเมื่อ `shopStaff: false`
- อย่า import `@/app/features` ใน `src/tb/` หรือ `src/ui/` (ผิดกฎ layering ใน `src/arch.test.ts`) — จุดเช็ก flag ต้องอยู่ใน `screens/`, `app/`, `domain/`
- วันที่/ผู้ตัดสินใจ: 2026-12-17 ตาม [`2026-12-17-archive-shop-staff-design.md`](../superpowers/specs/2026-12-17-archive-shop-staff-design.md)
