# Archive ระบบคำนวณค่าไฟ (ซ่อนราคา/บาท/ค่าไฟต่อหน่วย)

วันที่: 2026-12-19
สถานะ: อนุมัติดีไซน์แล้ว
ขอบเขต: `frontend-app/` และเอกสาร `docs/`
อ้างอิง: `docs/frontend/archived-features.md`, `docs/frontend/map.md`, `docs/backlog/remaining-work.md`

---

## 1. เป้าหมาย

พักระบบคำนวณค่าไฟ (ราคาต่อหน่วยและจำนวนเงินโดยประมาณเป็นบาท) ให้เรียบง่ายขึ้น โดยคงหน่วยไฟจริง (`kWh`, `W`, `V`) และกราฟกำลังไฟไว้ครบ ตามรูปแบบ archive flag เดียวกับระบบช่าง (`ARCHIVED_FEATURES` ใน `frontend-app/src/app/features.ts`)

## 2. Flag กลาง

เพิ่ม `powerCost: true` ใน `frontend-app/src/app/features.ts`:
- `true` = ซ่อน UI และ redirect route `/settings/unit-price`
- `false` = เปิดคืนทันทีโดยไม่ต้องย้าย/แก้ข้อมูล ThingsBoard

ไม่ลบโค้ดคำนวณหรือหน้าจอเดิม (`domain/energy.ts`, `pond/usePower.ts`, `pond/useGraphData.ts`, `screens/settings/UnitPricePanel.tsx`, `screens/pond/UnitPriceSheet.tsx`, `settings/display.ts`)

## 3. พฤติกรรมเมื่อ `archived('powerCost') === true`

| พื้นที่ | ไฟล์ | พฤติกรรมตอน archive |
|---|---|---|
| ตั้งค่า (`/settings`) | `SettingsScreen.tsx`, `SettingsShell.tsx` | ซ่อนเมนู `ค่าไฟต่อหน่วย` และไม่ mount `<UnitPriceSheet />` |
| Route `/settings/unit-price` | `routes.tsx` | `<Navigate to="/settings" replace />` |
| หน้าไฟฟ้า (`/power`) | `PowerScreen.tsx` | เปลี่ยนส่วน `ค่าไฟโดยประมาณ` → `การใช้ไฟ` (ซ่อน note `฿ ... ต่อหน่วย`), การ์ด `วันนี้` / `เดือนนี้ถึงวันนี้` แสดงเฉพาะ `kWh` (หรือ `—`), ซ่อนแถว `ค่าไฟต่อหน่วย` และไม่ mount `<UnitPriceSheet />`, ข้อความออฟไลน์เปลี่ยนเป็น `บอร์ดออฟไลน์ ไม่ทราบกำลังไฟตอนนี้` |
| หน้ากราฟ (`/graph?k=power`) มือถือ | `GraphScreen.tsx` | ซ่อนการ์ด `ค่าไฟช่วงนี้ประมาณ` เหลือการ์ด `ใช้ไฟรวม` กว้างเต็มแถว (`grid-cols-1`) |
| หน้ากราฟ (`/graph?k=power`) คอม | `GraphScreen.tsx` | ซ่อน `<Widget title="ค่าไฟช่วงนี้ประมาณ">` และขยาย `ใช้ไฟรวม`, `ปั๊มน้ำ`, `ชิลเลอร์` เป็น `span={4}` |
| รายละเอียดมิเตอร์ / เต็มจอ | `GraphViews.tsx` | `PowerDetailsRows`: `รวมทั้งหมด` แสดงเฉพาะ `X.X kWh` และซ่อนหมายเหตุ `ค่าไฟคิดจาก ...`; `GraphChartContent` (`showPowerHeader`): แสดงเฉพาะ `X.X kWh` ซ่อน `ประมาณ ... บาท` และ `หน่วยละ ... บาท` |
| ภาพรวมบ่อคอม | `PondDesk.tsx` | หัวกราฟไฟฟ้าแสดงเฉพาะ `X.X kWh` ซ่อน `ประมาณ ... บาท` และ `หน่วยละ ... บาท` |
| คำค้นหาเมนู | `customerChrome.tsx` | ตัด `ค่าไฟ` ออกจาก `words` ของเมนู `ไฟฟ้า` |

## 4. เอกสารและการตรวจสอบ

- อัปเดต `docs/frontend/archived-features.md`, `docs/frontend/map.md`, `docs/backlog/remaining-work.md` (§0 Archive-Zone) และ `docs/frontend/history.md`
- อัปเดตเทสต์ที่เกี่ยวข้อง (`power.test.tsx`, `graph.test.tsx`, `pondDesk.test.tsx`, `settingsHub.test.tsx`, `routes.test.tsx`) โดยไม่ลบโค้ดเดิมที่ซ่อนอยู่
- ผ่าน Fast Gate: `typecheck`, `lint`, `guard`, targeted Vitest, `build`, `size`
