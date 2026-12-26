# Phase 3 Design (Frontend + Mock `/notify`): แจ้งเตือน · กฎ · ช่องทาง · Telegram

**วันที่:** 2026-12-14  
**สาขา:** `feature/frontend-app-3a`  
**ขอบเขต:** **ส่วนที่ 1 (ฝั่ง Frontend + Mock `/notify/*`)** — งานส่วนที่ 2 (`notify/` service `fp-notify`, ThingsBoard rule chains, และการทดสอบ bench บนเครื่องจริง `192.168.1.51`) ถูกบันทึกติดตามไว้ครบใน [after-frontend.md](../../backlog/after-frontend.md#งาน-phase-3-ส่วนที่-2--บริการ-fp-notify-และ-thingsboard-192168151--บันทึกเพิ่ม-2026-12-14) เพื่อไม่ให้ตกหล่นเมื่อเชื่อมต่อระบบจริง

**อ้างอิงหลัก:**
- [2026-12-10-f-screens.md](2026-12-10-f-screens.md) (§4.1, §6.1, §6.9–§6.13)
- [2026-12-10-f-components.md](2026-12-10-f-components.md) (`FilterChip`, `Badge`/`StatusChip`, `DataTable`, `Inspector`, `Drawer`, `StepSlider`, `Switch`, `Dialog`, `SaveBar`)
- [2026-12-10-f-system-design.md](2026-12-10-f-system-design.md) (§5, §6.3, §8, §9, §10, §11 #14, §13)
- [2026-12-10-f-frontend-architecture.md](2026-12-10-f-frontend-architecture.md) (§6–§8, §11, §14)
- Canvas references: `design/canvas/build_e_cust.py`, `design/canvas/e2_alerts.py`, `design/canvas/build_f_cdesk.py`

---

## 1. เป้าหมายและขอบเขต

ย้ายระบบ **แจ้งเตือน (Alerts) · กฎแจ้งเตือน (Rules) · ช่องทางแจ้งเตือน (Channels) · เชื่อม Telegram** ของลูกค้าเข้าสู่ดีไซน์ F ครบทั้งมือถือ คอมแคบ (`narrow`) และคอมกว้าง (`desk`) พร้อมสร้างชั้น `src/notify/` ตาม interface ของ `fp-notify` และจำลอง `/notify/*` ใน `dev:mock` / Playwright E2E เพื่อให้ใช้งานและทดสอบบนหน้าเว็บได้ครบก่อนต่อกับ `fp-notify` จริงบน `192.168.1.51`:

1. **ชั้น `src/notify/` & Proxy:** `notify/client.ts`, `notify/context.tsx`, `notify/useNotify.ts`, `notify/useNotifyWrite.ts`, `test/fakeNotify.ts`, เปิด `tb.token()` ใน `TbClient`, และเพิ่ม proxy `/notify` → `FP_NOTIFY_URL` ใน `vite.config.ts`
2. **Domain & Permissions:** เพิ่มบทบาท `'family'` + ตารางสิทธิ์ `can(role, action)` ใน `domain/permissions.ts`; เพิ่มเจ้าของกฎตามช่วง ID (`1–99` ช่วงปกติ, `100–999` ลูกค้า max 8 ข้อ, `1000–64999` ร้าน, `>= 65000` ระบบ), ตัวช่วยสร้าง/แก้กฎ + ย้ายกฎช่วงปกติใน `domain/rules.ts`; อัปเดต `domain/alerts.ts` (90 วัน, ข้อมูล 3 ส่วนบนรายละเอียด, `rule_meta`)
3. **เส้นทาง Deep-link หลัง Login:** `RequireSession` และ `LoginRoute` จำปลายทางก่อนพาไป `/login` (เช่น `/alerts/:alarmId` จากข้อความ Telegram) แล้วพากลับหลัง login สำเร็จ
4. **หน้าจอ F ใต้ `<CustomerF>`:**
   - `/alerts` (**เรื่องแจ้ง**): ตัวกรองบ่อ/ระดับ (`FilterChip`), กลุ่มใหม่ (`รับทราบทั้งหมด` ทีละเรื่องห้ามส่งซ้ำ) + กลุ่มรับทราบแล้ว (90 วัน), คอมใช้ `DataTable` + `Inspector`
   - `/alerts/:alarmId`: รายละเอียด 3 ส่วน (`เกิดอะไรขึ้น`, `บอร์ดทำอะไรไปแล้ว`, `ควรทำอะไรต่อ`), ปุ่มรับทราบ / ปลดล็อก (เมื่อเป็น dry-run lock) / โทรหาช่าง, คอมแสดงใน `Inspector` / `DetailHost`
   - `/alerts/rules` (**กฎ**): 3 กลุ่ม (`กฎของฉัน · n/8`, `กฎจากร้าน`, `กฎของระบบ`), ป้าย `เปิดเสมอ` / `ไม่เด้ง` / `ร้านปิดไว้`, สวิตช์เปิด-ปิดกฎตัวเอง, ปุ่ม `เพิ่มกฎ` (ซ่อนสำหรับ `family`)
   - `/alerts/rules/new` & `/alerts/rules/:ruleId`: ฟอร์มกฎของฉัน (`StepSlider`, ตั้งค่าขั้นสูง, `SaveBar`/`useUnsavedGuard`, ลบกฎ) และหน้าดูกฎจากร้าน + สวิตช์ `"เด้งบนมือถือฉัน"` (ล็อกเมื่ออันตราย)
   - `/alerts/channels` (**ช่องทาง**): Telegram (ยังไม่เชื่อม / `@ชื่อ` / หลุด · ส่งทดสอบ · เลิกเชื่อม), Email อ่านอย่างเดียว, ระดับแจ้งเตือน (อันตรายล็อก), ช่วงเงียบ `22:00–06:00`, บันทึกทันทีพร้อม Toast; คอมแสดงตัวอย่างข้อความ Telegram ด้านขวา
   - `/alerts/telegram`: 3 สถานะในหน้าเดียว (ขั้นตอน 1–2–3 → รอ poll ทุก 3 วินาที → เชื่อมแล้ว + ทดสอบ)
   - หน้าภาพรวมบ่อ (`PondScreen` & `PondDesk`): การ์ดเชิญเชื่อม Telegram เมื่อยังไม่เชื่อม หรือแถบ `"Telegram หลุด"` เมื่อ state เป็น `broken` (ซ่อนเมื่อ `fp-notify` ยังไม่ตอบ)
5. **Mock `/notify/*` (`e2e/mock-tb/server.mjs`):** จำลอง API ของ `fp-notify` ใน `mock-tb` ทั้งโหมด E2E และ `dev:mock` (`/__mock/notify` สำหรับทดสอบเชื่อม Telegram, หลุด, ปิดเด้ง, ช่วงเงียบ)

---

## 2. Domain และ Auth / Deep-Link

### 2.1 `src/tb/types.ts`, `src/tb/auth.ts` & `src/tb/client.ts`
- ขยาย `TbUser['fishpumpRole']` เป็น `'owner' | 'technician' | 'family' | null` และอ่าน `'family'` จาก `additionalInfo.fishpump_role`
- เปิดเมธอด `token(): Promise<string | null>` บน `TbClient` (คืน `http.token()`) เพื่อให้ `notify/client.ts` ส่ง JWT ของ ThingsBoard ใน header `Authorization: Bearer <jwt>`
- **Deep-link redirect (`routes.tsx`):** เมื่อ `RequireSession` ส่งผู้ใช้ที่ `signedOut` ไป `/login` ให้แนบปลายทาง `from = location.pathname + location.search` (เฉพาะ path ภายในแอปที่ขึ้นต้นด้วย `/` และไม่ใช่ `//` หรือ `/login*`) และให้ `LoginRoute` ส่งกลับ `from` หลัง sign-in แทนค่าเริ่มต้น `homeOf(role)`

### 2.2 `src/domain/permissions.ts`
- ขยาย `Role = 'customer' | 'family' | 'owner' | 'technician'`
- ใน `roleOf(user)`: เมื่อ `user.authority !== 'TENANT_ADMIN'`, คืน `'family'` ถ้า `user.fishpumpRole === 'family'`, มิฉะนั้นคืน `'customer'` (ผู้ใช้เดิมที่ไม่มี `fishpumpRole` ยังคงเป็น `'customer'` ตาม §13)
- เพิ่มตาราง `can(role: Role, action: PermissionAction): boolean` เป็นจุดเดียวของแอป:
  - `'rules.editOwn'`, `'rules.editRange'`, `'rules.deleteOwn'`: `'customer'` = `true`, `'family'` = `false` (ซ่อนปุ่มแก้ในแอป), `'owner'`/`'technician'` = `false` (กฎร้านอยู่คนละช่วง ID)
  - `'rules.editShop'`, `'shop.pondEdit'`, `'shop.customers'`, `'shop.addPond'`, `'shop.firmware'`: `'owner'` / `'technician'` = `true`
  - `'shop.techs'`, `'shop.info'`: `'owner'` = `true`, `'technician'` = `false`
  - `'notify.editSelf'`, `'alerts.ackCustomer'`: `'customer'` / `'family'` = `true` (และ `'notify.editSelf'` = `true` สำหรับทุกราย)
- เพิ่ม `permissions.test.ts` ทดสอบ matrix ทุก role × ทุก action

### 2.3 `src/domain/rules.ts` (ขยาย)
- **เจ้าของกฎตามสัญญาณจริงของบอร์ด (`alarm_engine.c`):**
  - การสร้างกฎใหม่บนบอร์ด (`alarms.rules.set`) **ห้ามส่ง `id`** ให้บอร์ดกำหนด `next_id` เอง (เริ่มที่ `13+` ถัดจาก factory presets `1..12` ที่มาพร้อมบอร์ด) ส่วนการแก้ไขกฎเดิมส่ง `id` เดิมกลับไป
  - `ruleOwner(rule, rules?, meta?): 'range' | 'customer' | 'shop' | 'system'`:
    - `>= 65000` (หรือไม่มี `id` ของระบบ) → `'system'`
    - ตรงกับ `findRangeRule(rules, 'temp')?.id` หรือ `findRangeRule(rules, 'ph')?.id` → `'range'` (ช่วงปกติ แก้จากหน้าบ่อได้)
    - ระบุ `by === 'shop'`/`owner === 'shop'` ใน `rule_meta` หรือเป็น factory presets `1..12` / `1000..64999` (ที่ไม่ได้แท็ก `customer`) → `'shop'`
    - ที่เหลือ (`13..999` หรือแท็ก `customer` ใน `rule_meta`) → `'customer'`
  - `canAddCustomerRule(rules, meta?): boolean`: นับจำนวนกฎ `'customer'` เทียบกับ `MAX_CUSTOMER_RULES = 8` (ไม่บังคับย้าย `id` ช่วงปกติเข้า `1..2` เพราะบอร์ดไม่อนุญาตให้สร้างกฎด้วยเลข `id` ที่กำหนดเอง; `findRangeRule` หาเจอได้ทุก `id`)
- **แบบฟอร์มกฎ & สรุปประโยค:**
  - `RULE_SIGNALS`: รายการสัญญาณที่เลือกได้ (`pt100_temp_c`, `water_temp_c`, `water_ph`, `pump_power_w`, `chiller_power_w`, `pump_voltage_v`, `pump_current_a`, `cooling_duty_pct`, `pt100_fault`, `water_sensor_fault`, `pump_meter_fault`, `chiller_meter_fault`) พร้อมหน่วย ช่วงค่าเริ่มต้น step `periodSec` และประเภท (`numeric` | `boolean`)
  - `parseRuleMeta(attr)`: อ่าน attribute `rule_meta` (`Record<string, { by?: string; owner?: 'shop' | 'customer'; name?: string; at?: number }>`) สำหรับแสดง `"ตั้งโดย {ร้าน} · {วันที่}"` และแยกเจ้าของกฎร่วม
  - `ruleSentence(rule)`, `ruleConditionText(rule)`, และ `ruleSummaryText(rule)`: สร้างประโยคสรุปภาษาไทยจากเงื่อนไข (`สูงกว่า`, `ต่ำกว่า`, `ออกนอกช่วง`, `อยู่ในช่วง`, `ไม่ส่งค่ามา`, `กลับมาปกติ`, `ทำงาน`), ค่าที่ตั้ง, ระยะเวลา (`delay_sec`), gate (`relay1_on`, `cooling_on`) และระดับ (`CRITICAL` → `อันตราย`, `MAJOR`/`WARNING` → `เตือน`, `INFO` → `ข้อมูล`)
  - `ruleToForm` / `formToRule`: รองรับ `stale` บนสัญญาณ periodic, gate `cooling_on` และบังคับ bounds ตรง `alarm_validate.c` (`delaySec <= 3600`, ชื่อ `< 96` bytes ไม่มี control char/`"`/`\`, `hysteresis < (hi - lo) / 2` สำหรับ range)

### 2.4 `src/domain/alerts.ts` (ขยาย)
- รองรับ history window **90 วัน** (`HISTORY_DAYS = 90`, `HISTORY_PAGE_SIZE = 30`)
- คง `alertView`, `historyRow`, `valueText`, และเพิ่ม:
  - `alertDetailSections(alarm, view)`: สร้างข้อความ 3 ส่วน (`เกิดอะไรขึ้น`, `บอร์ดทำอะไรไปแล้ว`, `ควรทำอะไรต่อ`) สำหรับหน้ารายละเอียด (`/alerts/:alarmId`)
  - ลิงก์ `ruleId` เพื่อกดต่อไปยัง `/alerts/rules/:ruleId` (หรือ `/alerts/rules` เมื่อเป็นกฎระบบ/ช่วงปกติ)

---

## 3. ชั้น `src/notify/`, Proxy และ `mock-tb` (`/notify/*`)

### 3.1 `src/notify/client.ts` & Hooks
ตามสัญญาใน `f-frontend-architecture.md` §8:
- `NotifyMe`: `{ telegram: { state: 'none' | 'linked' | 'broken'; username: string | null }; email: string; levels: { warning: boolean; info: boolean }; quiet: { on: boolean; from: string; to: string } }`
- `NotifyClient`:
  - `me()` (`GET /notify/me/notify`)
  - `savePrefs(p)` (`PUT /notify/me/notify`)
  - `linkTelegram()` (`POST /notify/me/telegram/link`)
  - `telegram()` (`GET /notify/me/telegram`)
  - `testTelegram()` (`POST /notify/me/telegram/test` → `{ ok: true } | { ok: false; error }`)
  - `unlinkTelegram()` (`DELETE /notify/me/telegram`)
  - `mutes()` (`GET /notify/me/mutes`)
  - `setMute(deviceId, ruleId, muted)` (`PUT` / `DELETE /notify/me/mutes/{deviceId}/{ruleId}`)
  - `people(deviceId)` (`GET /notify/ponds/{deviceId}/people`)
- **Authorization & Offline Resilience:**
  - ส่ง `Bearer ${await tb.token()}` ถ้าได้ `401` ลองขอ `tb.token()` อีกรอบหนึ่งครั้งแล้วส่งซ้ำ; หากยัง `401` ค่อยคืน auth error
  - เมื่อ network error / 502 / 503 (`fp-notify` ล่มหรือยังไม่ติดตั้ง): hook คืน `unavailable: true` เพื่อแสดง Note `"ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง"` เฉพาะจุดที่ต้องใช้ (`ช่องทาง`, `เชื่อม Telegram`, `เด้งบนมือถือฉัน`, ป้าย `ไม่เด้ง`) โดยหน้าบ่อและรายการแจ้งเตือนยังใช้งานต่อได้ตามปกติ
- **`useNotify.ts` & `useNotifyWrite.ts`:**
  - ใช้ `qk.notify()` ใน `app/queryKeys.ts` (stale 60s; ระหว่างรอเชื่อม Telegram หน้า `/alerts/telegram` poll `telegram()` ทุก **3 วินาที** และหยุดเมื่อเชื่อมแล้วหรือหมดเวลา 10 นาที)
  - ทุก mutation (`savePrefs`, `setMute`, `testTelegram`, `unlinkTelegram`) invalidate `['notify']` และแสดง Toast ภาษาไทยผ่าน `useToast()`
- **`src/test/fakeNotify.ts`:** mock interface สมบูรณ์สำหรับ Vitest เหมือน `fakeTb.ts`

### 3.2 `vite.config.ts`, `scripts/dev-mock.mjs`, `playwright.config.ts`, `e2e/mock-tb/server.mjs`
- **`vite.config.ts`:** เพิ่ม proxy `'/notify': { target: notifyUrl, changeOrigin: true, rewrite: (p) => p.replace(/^\/notify/, '') }` โดย `notifyUrl = process.env.FP_NOTIFY_URL ?? 'http://localhost:8787'`
- **`dev-mock.mjs` & `playwright.config.ts`:** ส่ง `FP_NOTIFY_URL: http://127.0.0.1:${mockPort}`
- **`e2e/mock-tb/server.mjs`:**
  - รองรับ path ทั้งแบบ `/notify/...` และ `/...` (หลัง rewrite ของ Vite) โดยตรวจ JWT จาก `Authorization` header เพื่อแยก state ของแต่ละ user (`notifyByUser[userId]`)
  - รองรับ test hooks `/__mock/notify` (เช่น `{ state: 'linked' | 'broken' | 'none', username, unavailable: boolean }`) และการจำลองกด Start ใน Telegram (เมื่อ `simulate === true` สามารถเปลี่ยนสถานะหลังเรียก `POST /me/telegram/link` หรือปุ่มจำลองใน E2E ได้)

---

## 4. หน้าจอ F ฝั่งลูกค้า (`/alerts/*` และหน้าบ่อ)

### 4.1 Routes (`src/app/routes.tsx`)
ย้าย `/alerts*` เข้ามาอยู่ใต้ `<CustomerF>`:
- `/alerts` → `AlertsScreen` (ส่วน **เรื่องแจ้ง**) พร้อม child/outlet หรือ nested route สำหรับ `/alerts/:alarmId`
- `/alerts/rules` → `AlertsScreen` (ส่วน **กฎ**) พร้อม child route `/alerts/rules/new` และ `/alerts/rules/:ruleId` (ใช้ `DetailHost`: มือถือเต็มหน้า, คอมเป็น `Drawer` หรือ `Inspector`)
- `/alerts/channels` → `AlertsScreen` (ส่วน **ช่องทาง**)
- `/alerts/telegram` → `TelegramLinkScreen` (มือถือเต็มหน้า; คอมอยู่ใน `Drawer` จากแท็บช่องทาง หรือหน้าเต็มเมื่อเปิดตรง)
- อัปเดต `CUSTOMER_TABS` badge ที่กระดิ่ง/แท็บแจ้งเตือนยังคงจำนวน unacked ตามเดิม

### 4.2 `/alerts` (`เรื่องแจ้ง`)
- **มือถือ:**
  - Tabs ด้านบน: `เรื่องแจ้ง` · `กฎ` · `ช่องทาง` (ซิงก์กับ `/alerts`, `/alerts/rules`, `/alerts/channels`)
  - ตัวกรอง `FilterChip`: `"ทุกบ่อ ▾"` (เปิด Sheet `"ดูบ่อไหน"`) · `"ทุกระดับ ▾"` (เปิด Sheet `"ดูระดับไหน"`) · ปุ่ม `"ล้างตัวกรอง"` เมื่อมีตัวกรอง
  - กลุ่ม **"ใหม่ · n"** + ปุ่ม `"รับทราบทั้งหมด"` (วนเรียก `ackAlert(tb, alarm)` ทีละเรื่องตามลำดับ ห้ามยิงซ้ำเองและรายงานถ้ามีข้อที่รับทราบไม่สำเร็จ)
  - กลุ่ม **"รับทราบแล้ว"** (90 วัน แบ่งหน้า/ปุ่มโหลดเพิ่มทีละ 30 รายการ · `"เก็บเรื่องย้อนหลัง 90 วัน"`)
  - Empty states: เมื่อไม่มีเรื่องค้าง (แยก `ปกติดี`, `ติดต่อบ่อไม่ได้`, `ค่าเก่า`), และเมื่อตัวกรองไม่เจอ (`"ไม่มีเรื่องตามตัวกรองนี้"`)
- **คอม:**
  - `PageHeader` `"แจ้งเตือน"` + `Tabs` 3 ส่วน
  - `DataTable` แบ่งกลุ่ม **ยังไม่รับทราบ** / **รับทราบแล้ว** + `Inspector` ด้านขวาแสดง `/alerts/:alarmId` (เปิดเรื่องแรกอัตโนมัติเมื่อยังไม่ได้เลือก)
  - **หมายเหตุจาก Phase 0 (`f-phase0-carry.md` I4 + DataTable):**
    - `DetailFrame` / รายละเอียดภายใน `Inspector` ต้องตรวจ context `InInspector` (แบบเดียวกับ `InDrawerContext` ใน `app/frames.tsx`) เพื่อไม่ให้ซ้อน `AppShell` เข้าไปใน panel ด้านขวา
    - ตรวจ `DataTable` ตอนที่รายการว่าง (`.empty`) ให้ไม่ชนกฎ accessibility `aria-required-children` ของ `vitest-axe` (`role="grid"` เฉพาะตอนมีแถวที่กดได้ หรือวาง empty state นอก gridbody)

### 4.3 `/alerts/:alarmId`
- หัวเรื่อง: ไอคอนระดับ · ชื่อเรื่อง · ระดับ · เวลา · สถานะ (`ยังไม่แก้` / `รับทราบแล้ว` / `กลับมาปกติ`)
- การ์ด 3 ส่วน: **เกิดอะไรขึ้น** · **บอร์ดทำอะไรไปแล้ว** · **ควรทำอะไรต่อ** · แถวลิงก์ไปกฎ (`กฎที่แจ้ง`) หรือกราฟ (เมื่อเป็นอุณหภูมิ/pH)
- ปุ่มหลัก `"รับทราบ"` → เปลี่ยนเป็น `"รับทราบแล้ว"` (ถ้าเป็น dry-run lock ให้เชื่อมปุ่มไป flow ปลดล็อกของบ่อ) + ปุ่มรอง `"โทรหาช่าง"` (`tel:`)
- กรณีเปิดจาก Telegram แล้วเรื่องนั้นถูกเคลียร์ไปแล้ว → แสดง `"เรื่องนี้กลับมาปกติแล้ว"` / `"ไม่พบเรื่องนี้"` พร้อมปุ่มกลับ `/alerts`

### 4.4 `/alerts/rules`, `/alerts/rules/new`, `/alerts/rules/:ruleId`
- **แท็บกฎ:**
  - Note: `"บอร์ดตรวจกฎเหล่านี้เองตลอดเวลา แม้ปิดแอปหรือเน็ตหลุด"`
  - **"กฎของฉัน · ใช้ไป n/8"**: แถวกฎ + สวิตช์เปิด-ปิด (`alarms.rules.set` ทีละข้อ) · ปุ่ม `"เพิ่มกฎ"` (เปลี่ยนเป็น `"เต็มแล้ว"` เมื่อครบ 8 ข้อ; ซ่อนปุ่มสำหรับ `family`)
  - **"กฎจากร้าน · {ร้าน}ตั้งไว้ · แก้ไม่ได้"**: แถวกฎ + ป้าย `"ไม่เด้ง"` / `"ร้านปิดไว้"` / `"เปิดเสมอ"`
  - **"กฎของระบบ"**: `"กันปั๊มเดินแห้ง"` · `อันตราย` · `"เปิดเสมอ"` (คลิกรายละเอียดได้แบบอ่านอย่างเดียวหรือเชื่อมกันเดินแห้ง)
- **สร้าง / แก้กฎของฉัน (`/alerts/rules/new`, `/alerts/rules/:ruleId`):**
  - กล่องประโยคสรุปด้านบนอัปเดตเรียลไทม์, `TextField` `"ชื่อกฎ"`, แถวเลือก `"ค่าที่ตรวจ"` (Sheet แสดงสัญญาณจาก `alarms.signals` พร้อมค่าตอนนี้จาก WS), `Segmented` เงื่อนไข (`สูงกว่า` / `ต่ำกว่า` / `นอกช่วง` / `ไม่ส่งค่า`), `Stepper` ค่าที่ตั้ง, `StepSlider` `"ต้องเป็นแบบนี้นาน"`, `Segmented` ระดับ (`อันตราย` / `เตือน` / `ข้อมูล`), `"ตั้งค่าขั้นสูง"` พับไว้ (hysteresis, gate, latch), `SaveBar` `"บันทึกลงบอร์ด"` + `useUnsavedGuard` + ปุ่ม `"ลบกฎนี้"` พร้อม Dialog ยืนยัน
  - คอม: เปิดใน `Drawer` ปุ่มบันทึกท้ายเนื้อหา
- **ดูกฎจากร้าน (`/alerts/rules/:ruleId` เมื่อ `owner === 'shop'`):**
  - ประโยคสรุป + `KeyValueRow` (`ค่าที่ตรวจ`, `ตอนนี้`, `สถานะกฎ`, `ตั้งโดย {ร้าน} · {วันที่}`) + `Switch "เด้งบนมือถือฉัน"` (ล็อกเมื่อระดับ `อันตราย` หรือกฎช่วงปกติ) + Note `"อยากเปลี่ยนค่าในกฎนี้ ให้ร้านที่ดูแลแก้ให้"` + `"โทรหา{ร้าน}"`
  - **หมายเหตุกฎคำ:** ห้ามใช้คำว่า `"แจ้งเตือนบนมือถือ"` ในหน้าจอ (`arch.test.ts:159` ห้ามไว้) ให้ใช้คำว่า `"เด้งบนมือถือฉัน"` ตามบอร์ดต้นแบบ `e2_alerts.py`

### 4.5 `/alerts/channels` & `/alerts/telegram`
- **ช่องทาง (`/alerts/channels`):**
  - Telegram: แสดงสถานะ (`ยังไม่เชื่อม` → ปุ่มเชื่อม, `เชื่อมแล้ว @ชื่อ` → `"ส่งทดสอบ"` + `"เลิกเชื่อม Telegram"` พร้อม Dialog ยืนยัน, `หลุด` → `"เชื่อมใหม่"`)
  - Email: อีเมลของบัญชี (อ่านอย่างเดียว + ข้อความติดต่อร้านถ้าจะเปลี่ยน)
  - ระดับแจ้งเตือน: `อันตราย` (ล็อกเปิดตลอด), `เตือน`, `ข้อมูล`
  - ช่วงเงียบ: `Switch` + `22:00–06:00` (ส่งแบบปิดเสียงตอนกลางคืน ยกเว้นอันตราย)
  - เปลี่ยนแล้วบันทึกทันที (`PUT /notify/me/notify`) พร้อม Toast สั้น; คอมมีตัวอย่างข้อความ Telegram ด้านขวา
- **เชื่อม Telegram (`/alerts/telegram`):**
  - สถานะ 1: ขั้นตอน 1–2–3 + ปุ่ม `"เปิด Telegram"` (เปิดลิงก์ `https://t.me/...` ในแท็บใหม่)
  - สถานะ 2: Spinner `"รอคุณกด Start ใน Telegram…"` + poll `GET /notify/me/telegram` ทุก 3 วินาที (นานสุด 10 นาที) + ปุ่ม `"เปิด Telegram อีกครั้ง"`
  - สถานะ 3: `"เชื่อมแล้ว"` `@ชื่อ` + `"ส่งข้อความทดสอบ"` + `"เสร็จ"` (กลับไปหน้าเดิม)

### 4.6 หน้าบ่อ (`PondScreen.tsx` & `PondDesk.tsx`)
- เรียก `useTelegramStatus()` แบบ non-blocking:
  - ถ้า `state === 'none'`: แสดงการ์ดเชิญ `"ยังไม่ได้รับแจ้งเตือนทาง Telegram"` + ปุ่ม `"เชื่อม Telegram"` → `/alerts/telegram`
  - ถ้า `state === 'broken'`: แสดง `AlertStrip` `"Telegram หลุด · ข้อความเตือนอาจส่งไม่ถึง"` + ปุ่ม `"เชื่อมใหม่"` → `/alerts/telegram`
  - ถ้า `fp-notify` ล่ม (`unavailable`): ไม่แสดงแถบกวนใจหน้าบ่อ (จัดการให้หน้าบ่อเปิดและสั่งเครื่องได้ปกติ 100%)

---

## 5. กฎโค้ดและการตรวจสอบ (Verification Criteria)

- **กฎสถาปัตยกรรม (`src/arch.test.ts`):**
  - `fetch` เรียกได้เฉพาะใน `src/tb/` และ `src/notify/client.ts` เท่านั้น; ห้ามใส่ path `'/notify'` นอก `src/notify/client.ts`
  - ห้ามเขียนคำว่า `"แจ้งเตือนบนมือถือ"` ในหน้าจอ (ใช้ `"เด้งบนมือถือฉัน"`)
  - หน้าจอใน `src/screens/alerts/` ห้ามตั้ง React Query key เอง (ใช้ `src/app/queryKeys.ts` เท่านั้น)
  - ห้ามใส่สี hex `#...` ใน `.tsx` และห้ามใช้ `<Icon style="duo" tone="off" />`
- **Tests:**
  - Unit tests (`vitest`): `domain/permissions.test.ts`, `domain/rules.test.ts`, `domain/alerts.test.ts`, `notify/client.test.ts`, `alerts/ack.test.ts`, `screens/alerts/alerts.test.tsx`, `screens/alerts/rules.test.tsx`, `screens/alerts/channels.test.tsx`, `app/deepLink.test.tsx`, `arch.test.ts`
  - Playwright E2E: อัปเดต/เพิ่ม `e2e/alerts.spec.ts` (ครอบคลุม เรื่องแจ้ง + ackAll + กฎของฉัน CRUD + กฎร้าน mute + ช่องทาง + เชื่อม Telegram + `family` role + deep-link `/alerts/:id` หลัง login บนมือถือ 375 และคอม 1280)
  - `npm run typecheck`, `npm run lint`, `npm run build`
