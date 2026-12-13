# Phase 2 Design: กราฟ · กราฟเต็ม · แถบเครื่องทำงาน · ค่าไฟ 30 วัน

**วันที่:** 2026-12-13  
**สาขา:** `feature/frontend-app-3a`  
**อ้างอิงหลัก:**
- [2026-12-10-f-screens.md](2026-12-10-f-screens.md) (§1, §4, §6.1, §6.7, §6.8)
- [2026-12-10-f-components.md](2026-12-10-f-components.md) (§5.1 `LineChart`, §5.2 `BarChart`)
- [2026-12-10-f-system-design.md](2026-12-10-f-system-design.md) (§5 หน้าไฟฟ้า, หน้ากราฟ / กราฟเต็ม)
- [2026-12-10-f-frontend-architecture.md](2026-12-10-f-frontend-architecture.md) (§9, §11, §12, §14)
- [f-phase0-carry.md](../../backlog/f-phase0-carry.md) (`LineChart` ตารางค่าจำกัดแถว + `test(L11)`)

---

## 1. เป้าหมายและขอบเขต

ย้ายระบบกราฟและสถิติของลูกค้าเข้าสู่ดีไซน์ F (`AppShell` / `DetailFrame` / F tokens & charts) พร้อมเชื่อมต่อข้อมูลจริงจาก ThingsBoard (และจำลองข้อมูล 30 วันใน `dev:mock` โหมด `simulate`) โดยรวมรายการค้างจาก Phase 0/1 ที่ผูกกับชุดไฟล์เดียวกันเข้ามาทำให้จบครบชุด:

1. เส้นทาง `/graph`, `/graph/full` (lazy-load), และ redirect `/graph/power` → `/graph?k=power` ภายใต้ `<CustomerF />` พร้อมพารามิเตอร์ `?k=temp|ph|power&r=24h|7d|30d`
2. หน้า `/graph` บนมือถือ (`CustomerF` + `AppShell`) และบนคอม (`Pond` / `Detail` F layout) รวมถึงหน้า `/graph/full` แบบเต็มจอ
3. การ์ดกราฟ 8-col บนหน้าภาพรวมคอม (`PondDesk.tsx`) ให้สลับค่า (`อุณหภูมิ / pH / ไฟฟ้า`) และช่วง (`24 ชม. / 7 วัน / 30 วัน`) พร้อมลิงก์ `เปิดแบบเต็ม`
4. แถบและสรุป **เครื่องทำงาน** (`ปั๊มน้ำ / ชิลเลอร์ / ล้างกรอง`): `24 ชม.` แสดงช่วงเวลาเปิด-ปิดจริง, `7 วัน / 30 วัน` แสดงชั่วโมงทำงานต่อวัน
5. โมดูล `domain/energy.ts` คำนวณไฟ `วันนี้`, `เดือนนี้ถึงวันนี้` (บน `PowerScreen.tsx`), และ `ค่าไฟช่วงนี้ประมาณ` + แท่งไฟแยกปั๊มน้ำ/ชิลเลอร์ + เทียบช่วงก่อนหน้า (บน `/graph?k=power`)
6. อ่านช่วงแรงดันไฟที่บอร์ดเตือนจาก `alarm_rules` (ใช้ `200–245 V` สำรองเมื่อไม่มีกฎ) บน `PowerScreen.tsx`
7. จำกัดแถวเริ่มต้นใน `<details className="lc-tbl">ตารางค่า</details>` ของ `ui/LineChart.tsx` พร้อมปุ่ม `ดูทั้งหมด` / `ย่อ` (จาก `f-phase0-carry.md`) และโหมดซ่อนตารางค่าสำหรับการ์ดบนภาพรวมคอม
8. Seed ประวัติย้อนหลัง 30 วัน และกฎแรงดันไฟใน `e2e/mock-tb/server.mjs` เมื่อ `simulate === true` (ไม่กระทบ Playwright `simulate=false`)

---

## 2. สถาปัตยกรรมและชั้น Domain

เลือกแนวทาง **แยกชั้น Domain + Hook กลาง (`pond/useGraphData.ts`)** ใช้ร่วมกันทั้ง 4 จุด (`PondDesk`, `/graph` มือถือ, `/graph/full`, `/graph` คอม) และแชร์ `domain/energy.ts` กับ `PowerScreen`

### 2.1 `src/domain/history.ts`
- ปรับ `RangeId` จาก `'6h' | '24h' | '7d'` เป็น `'24h' | '7d' | '30d'`:
  - `'24h'`: label `'24 ชม.'`, `windowMs = 24 * HOUR`, `bucketMs = 5 * 60_000` (5 นาที `AVG`), `gapMs = 15 * 60_000`
  - `'7d'`: label `'7 วัน'`, `windowMs = 7 * DAY`, `bucketMs = HOUR` (1 ชม. `AVG`), `gapMs = 3 * HOUR`
  - `'30d'`: label `'30 วัน'`, `windowMs = 30 * DAY`, `bucketMs = DAY` (1 วัน `AVG`), `gapMs = 2 * DAY`
- คงการคำนวณจากจุดที่วัดได้จริงเท่านั้น:
  - `seriesStats(points)` → `{ min, avg, max }` (หรือ `null` เมื่อว่าง ไม่ตีความช่องว่างเป็น `0`)
  - `outOfRange(points, [lo, hi], gapMs)` → รายการช่วงเวลาที่ออกนอกกรอบปกติ (เรียงใหม่ล่าสุดอยู่บน)
  - `waterGraphView(...)` (หรือเทียบเท่า) รวมการแปลง `AVG / MIN / MAX` buckets → `points`, `stats`, `outEvents`, `hasGaps`

### 2.2 `src/domain/energy.ts` (ใหม่)
แยกความรับผิดชอบการคำนวณพลังงานไฟฟ้าจากสะสม `pump_energy_wh` และ `chiller_energy_wh` (แบบ `agg=MIN` และ `agg=MAX`):
- **Bucket Wh ของแต่ละช่วงเวลา:**
  - ช่วงปกติ: `max - min` (ถ้า `max < min` ให้ clamp ที่ `0` และไม่ติดลบ)
  - กรณีมีจุดวัดก่อนหน้าที่ต่อเนื่องหรือเกิดการรีเซ็ตมิเตอร์ระหว่างวัน/ระหว่างช่วง (เช่นค่าลดลงอย่างมีนัยสำคัญเมื่อดูจาก raw หรือ min < prevMin ในช่วงเดียวกัน): ใช้ส่วนต่างไม่ให้ค่าหายและไม่ทำให้ค่าไฟติดลบ
- **สรุปวันนี้ & เดือนนี้ถึงวันนี้ (`PowerScreen` + `usePower`):**
  - `todayEnergy(minBuckets, maxBuckets, now)`: คำนวณจากหน้าต่าง `startOfDay(now) .. now` ได้ `{ kwh, partial }`
  - `monthToDateEnergy(minBuckets, maxBuckets, now)`: คำนวณจากหน้าต่าง `startOfMonth(now) .. now` โดยแบ่งเป็น `interval = DAY` และรวมผลรายวัน (`ผลรวมรายวัน`) ได้ `{ kwh, partial }`
  - เมื่อมิเตอร์ฝั่งใดฝั่งหนึ่งมีสถานะเสีย (`*_meter_fault`) หรือขาดข้อมูลทั้งช่วง ให้ระบุ `partial = true` เพื่อขึ้นข้อความบอกผู้ใช้ว่าข้อมูลบางส่วนขาดหาย
- **กราฟไฟตามช่วง (`24h | 7d | 30d`):**
  - `24h` ใช้ `energyBucketMs = HOUR` (24 แท่ง/ชม.), `7d` และ `30d` ใช้ `energyBucketMs = DAY` (7 และ 30 แท่ง/วัน)
  - แปลงเป็น `BarItem[]` พร้อมเทียบช่วงเวลาก่อนหน้า (`beforeFrom .. from`) ด้วย `compareText(nowKwh, prevKwh)` และ `costBaht(totalKwh, unitPrice)`
  - รองรับ fallback/ย้ายฟังก์ชัน `bucketEnergyWh`, `energyBars`, `totalKwh`, `costBaht`, `compareText`, `barLabel` จาก `history.ts` มาอยู่ที่ `energy.ts` (พร้อม re-export หรืออัปเดต import ทั้งหมดให้สะอาด)

### 2.3 `src/domain/runs.ts`
- `24h`: คง `runSpans(points, from, to)` + `washingPoints(wash_phase)` สำหรับ `agg=NONE` (ช่วงเปิด-ปิดจริง + ticks ล้างกรอง)
- `7d / 30d`: เพิ่ม `dailyRunHours(buckets, from, to, days)`:
  - ใช้ `agg=AVG` ต่อวัน (`interval = DAY`) ของ `relay1_on`, `cooling_on`, `wash_running` (ค่าเฉลี่ยสัดส่วนการเปิด `0..1` × 24 ชม. หรือจำนวนชั่วโมงจริงในวันปัจจุบัน `elapsedHours`)
  - คืนค่ารายวัน `Array<{ ts: number; label: string; pumpHrs: number | null; chillerHrs: number | null; washHrs: number | null }>` และยอดรวม / ค่าเฉลี่ยต่อวัน

### 2.4 `src/domain/rules.ts`
- เพิ่ม helper `findVoltageRange(rules: AlarmRule[]): [number, number]`:
  - หา active rule (ถ้าไม่พบค่อย fallback disabled rule) ที่ตรวจ `pump_voltage_v` หรือ `chiller_voltage_v` (`condition === 'outside'` หรือแปลงจาก `above`/`below` ถ้ามี)
  - หากไม่มีหรืออ่านช่วงไม่ได้ ให้คืนค่าสำรอง `[200, 245]`

---

## 3. Shared Data Hook และ UI Primitives

### 3.1 `src/pond/useGraphData.ts` (ใหม่)
Hook กลางรับ `(pondId: string, kind: GraphKind, range: RangeId, options)`:
- ใช้ React Query keys มาตรฐานใน `app/queryKeys.ts` (`temp`, `ph`, `power`, `runs24`, `runsDaily`) เพื่อให้:
  - การสลับดูบน `PondDesk` → กด `เปิดแบบเต็ม` ไป `/graph`
  - หรือมือถือจาก `/graph` → กด `เต็มจอ` ไป `/graph/full`
  ใช้ข้อมูลใน cache ร่วมกันได้ทันทีโดยไม่ยิง request ซ้ำ
- เมื่อ `kind === 'temp'` หรือ `'ph'`: ดึง `aggHistory` (`AVG`, `MIN`, `MAX`) ของ key ที่เกี่ยวข้อง (`view.tempKey` หรือ `water_ph`) + ดึงข้อมูลเครื่องทำงานตาม `range` (`24h` = raw `relay1_on`, `cooling_on`, `wash_phase`; `7d`/`30d` = `agg=AVG` รายวันของ `relay1_on`, `cooling_on`, `wash_running`)
- เมื่อ `kind === 'power'`: ดึง `aggHistory` (`MIN`, `MAX`) สำหรับ `2 * windowMs` (ช่วงนี้ + ช่วงก่อนหน้า) ของ `pump_energy_wh` และ `chiller_energy_wh` + ข้อมูลเครื่องทำงานช่วงเดียวกัน

### 3.2 `src/ui/LineChart.tsx` & `src/ui/BarChart.tsx`
- **`LineChart.tsx`:**
  - เพิ่ม prop `table?: boolean` (default `true`; ส่ง `table={false}` เมื่อใช้ใน overview widget บน `PondDesk`)
  - ใน `<details className="lc-tbl">`: แสดงเริ่มต้นสูงสุด 12 แถวล่าสุด (หรือทั้งหมดเมื่อ `pts.length <= 12`) พร้อมปุ่ม `ดูทั้งหมด (${pts.length} แถว)` / `ย่อตาราง` เพื่อไม่ให้ตาราง 7 วัน (168 แถว) หรือ 30 วันยืดหน้าจนค้าง
- **`BarChart.tsx`:**
  - รองรับรายการ 24 แท่ง (`24 ชม.`), 7 แท่ง (`7 วัน`), และ 30 แท่ง (`30 วัน`) โดยปรับความถี่ label แกน X ให้ไม่ซ้อนกันเมื่อเป็น 24 หรือ 30 แท่ง

---

## 4. เส้นทาง (Routes) และหน้าจอ (Screens)

### 4.1 `src/app/routes.tsx`
ย้าย route กราฟมาอยู่ใต้ `<CustomerF />`:
- `/graph` → `GraphScreen` (รองรับ query `?k=temp|ph|power&r=24h|7d|30d` พร้อม fallback เป็น `temp` และ `24h` และเก็บช่วงล่าสุดต่อ session ได้โดยที่ query param ใน URL มีลำดับความสำคัญสูงสุด)
- `/graph/full` → lazy-loaded `GraphFullScreen` (`React.lazy(() => import('@/screens/graph/GraphFullScreen'))`) เพื่อรักษาขนาด initial JS bundle ให้ไม่เกินงบ 250KB gzip
- `/graph/power` → `<Navigate to="/graph?k=power" replace />`

### 4.2 มือถือ `/graph` (`DetailFrame` / `AppShell` F)
- ส่วนเลือกด้านบน:
  - `Segmented` ค่า: `อุณหภูมิ` / `pH` / `ไฟฟ้า`
  - `Segmented` ช่วง: `24 ชม.` / `7 วัน` / `30 วัน`
- การ์ดกราฟหลัก + ปุ่ม `เต็มจอ` (ลิงก์ไป `/graph/full?k=${kind}&r=${range}`)
- **เมื่อ `k=temp` หรือ `k=ph`:**
  - `LineChart` พร้อมช่วงปกติ (`band`), จุดขาดช่วง, tooltip เมื่อแตะลาก, แถบเครื่องทำงานเมื่อดู `24 ชม.`, และตารางค่าแบบย่อได้
  - แถบสถิติ `ต่ำสุด / เฉลี่ย / สูงสุด`
  - การ์ด `ช่วงที่ออกนอกปกติ` (แสดงจำนวนครั้ง รายการเวลา+ค่า หรือข้อความ `"ปกติตลอด …"`)
  - การ์ด `เครื่องทำงานช่วงนี้` (`24 ชม.` แสดงเวลาเปิดรวมปั๊มน้ำ/ชิลเลอร์ + จำนวนรอบล้างกรอง; `7 วัน / 30 วัน` แสดงสรุปชั่วโมงต่อวัน)
- **เมื่อ `k=power`:**
  - การ์ดสรุป `ค่าไฟช่วงนี้ประมาณ` (บาท พร้อมอัตราบาท/หน่วยปัจจุบัน) + ยอด `ใช้ไฟรวม` (kWh) + แยก `ปั๊มน้ำ` / `ชิลเลอร์` + ข้อความเทียบกับช่วงก่อนหน้า (หรือ `"ข้อมูลไม่ครบบางช่วง"`)
  - `BarChart` แท่งไฟซ้อน (`ปั๊มน้ำ` / `ชิลเลอร์`) ราย 1 ชม. (`24 ชม.`) หรือรายวัน (`7 วัน / 30 วัน`)
  - การ์ด `เครื่องทำงานช่วงนี้` เพื่อดูความสัมพันธ์ระหว่างค่าไฟกับชั่วโมงทำงานเครื่อง
- **สถานะไม่มีข้อมูล:** แสดง `Empty` ของ F และ **ห้ามแสดง `0.0`, `บาท`, `kWh`** เมื่อไม่มีข้อมูลวัดจริง

### 4.3 มือถือ `/graph/full`
- Lazy-loaded view เต็มพื้นที่จอ: หัวข้อค่าที่ดู + ปุ่มปิด (กลับ `/graph?k=...&r=...`) + `Segmented` ช่วง (`24 ชม. / 7 วัน / 30 วัน`) + `LineChart` (ไม่มีตารางค่า) หรือ `BarChart`

### 4.4 คอม `/graph` (`CustomerF` Desktop)
- `PageHeader` หัวข้อ `กราฟบ่อ {ชื่อบ่อ}` + `Segmented` ค่า (`อุณหภูมิ / pH / ไฟฟ้า`) และช่วง (`24 ชม. / 7 วัน / 30 วัน`)
- แถว `KPI` สรุปด้านบน (3–4 การ์ดตามชนิดกราฟ: เช่น ต่ำสุด/เฉลี่ย/สูงสุด/ออกนอกช่วง หรือ ค่าไฟประมาณ/ไฟรวม/ปั๊ม/ชิลเลอร์)
- ตาราง layout 2 คอลัมน์ (8+4 หรือการ์ดหลัก+การ์ดข้าง):
  - ซ้าย (8 col): การ์ดกราฟหลัก (`LineChart` หรือ `BarChart`)
  - ขวา (4 col): การ์ด `เครื่องทำงานช่วงนี้` (แถบ 24 ชม. หรือสรุปรายวัน 7 วัน / 30 วัน) + การ์ด `ออกนอกช่วงปกติ` / `รายละเอียดมิเตอร์`

### 4.5 คอม ภาพรวม (`src/screens/pond/PondDesk.tsx`)
- อัปเกรดการ์ดกราฟ 8-col จากเดิมที่แสดงเฉพาะ `อุณหภูมิน้ำ 24 ชม.` เป็น:
  - หัวการ์ดมี `Segmented` เลือกค่า (`อุณหภูมิ / pH / ไฟฟ้า`) + `Segmented sm` เลือกช่วง (`24 ชม. / 7 วัน / 30 วัน`) + ลิงก์ `เปิดแบบเต็ม` → `/graph?k=${kind}&r=${range}`
  - เนื้อหาแสดง `LineChart` (compact, ซ่อนตารางค่า) เมื่อเลือก `temp` หรือ `ph` และแสดง `BarChart` + สรุปยอด kWh เมื่อเลือก `power`
- การ์ด `PondScreen.parts.tsx` บนหน้าภาพรวมมือถือยังคง `TempChartCard` (`อุณหภูมิน้ำ 24 ชม.` + ปุ่ม `ดูกราฟ` → `/graph`) ตามสเปก

### 4.6 หน้าไฟฟ้า (`src/screens/pond/PowerScreen.tsx`) & `src/pond/usePower.ts`
- ขยาย `usePower` ให้คืนทั้ง `todayKwh` / `todayPartial` และ `monthKwh` / `monthPartial` (ผลรวมรายวันตั้งแต่ต้นเดือนถึงวันนี้)
- เพิ่มแถว `"เดือนนี้ถึงวันนี้"` ในกลุ่ม `ค่าไฟโดยประมาณ` คู่กับ `"วันนี้"`
- อ่านช่วงแรงดันเตือนจาก `findVoltageRange(rules)` แทน `VOLT_LO = 200 / VOLT_HI = 245`

---

## 5. Mock Interactive Simulation (`e2e/mock-tb/server.mjs`)

เฉพาะเมื่อ `simulate === true` (ใช้งานใน `npm run dev:mock` เท่านั้น; Playwright E2E ยังคง `simulate=false`):
- Seed history ย้อนหลัง 30 วันให้แต่ละบ่อเริ่มต้น (`pond-a`, `pond-b`) เมื่อ `dev.history` ยังว่าง:
  - `pt100_temp_c`, `water_ph`: จุดตัวอย่างครอบคลุม 30 วัน มีจังหวะขึ้น-ลงตามช่วงวัน และมีช่วงสั้นๆ ที่แตะขอบ/ออกนอกช่วงเพื่อให้รายการ `ออกนอกช่วงปกติ` ทดสอบได้จริง
  - `pump_energy_wh`, `chiller_energy_wh`: ตัวเลขสะสมรายชั่วโมงครบ 31+ วัน (รองรับเทียบกับช่วงก่อนหน้า 30 วันได้โดยไม่มีช่องว่าง)
  - `relay1_on`, `cooling_on`, `wash_running`, `wash_phase`: ประวัติ 24 ชม. + 30 วันให้แถบเครื่องทำงานทั้ง 24 ชม. และ 7 วัน / 30 วันมีข้อมูลแสดงจริง
- Seed กฎแรงดันไฟ (`pump_voltage_v` ช่วง `200–245`) ใน `alarm_rules` เพื่อให้ `PowerScreen` แสดงผลได้ทั้งกรณีอ่านจากกฎและกรณีทดสอบเปลี่ยนกฎ

---

## 6. กฎการออกแบบโค้ดและการตรวจสอบ (Verification Criteria)

- **กฎสถาปัตยกรรม (`arch.test.ts`):**
  - ไฟล์ใน `src/ui/` ห้าม import จาก `tb/`, `pond/`, `app/` (ยกเว้น `useDisplay` และ `useLayout`)
  - ห้ามเขียนสี hex ใน `ui/` และ `screens/` ใช้ CSS tokens เท่านั้น
  - ห้ามใส่ string ที่เป็น RPC อันตรายลงในโค้ดแอปตรงๆ (ยังคงใช้ `rpc_policy.json` ตามเดิม; `power.reset_energy` ห้ามเขียนชื่อเมธอดในโค้ดแอป)
- **การทดสอบที่ต้องผ่านหลังจบงาน:**
  - Vitest: unit tests ใหม่สำหรับ `domain/energy.ts`, `domain/history.ts` (30d), `domain/runs.ts` (daily hours), `domain/rules.ts` (voltage band), `LineChart` (table collapse), `PondDesk`, `PowerScreen` (monthly kWh + voltage rule), `GraphScreen` / `GraphFullScreen`, `arch.test.ts`
  - `npm run typecheck`, `npm run lint`, `npm run build` (ตรวจขนาด bundle < 250KB gzip และแยก chunk `/graph/full`)
  - Playwright `e2e/graph.spec.ts` (อัปเดตให้ครอบคลุมช่วง `24 ชม. / 7 วัน / 30 วัน`, `?k=temp|ph|power`, `/graph/full`, empty state ไม่มี `0.0`, desktop `/graph` และ `PondDesk` picker) โดยเช็กพอร์ตก่อนรันไม่ให้ชนกับ `dev:mock` ที่ผู้ใช้อาจเปิดค้างไว้
