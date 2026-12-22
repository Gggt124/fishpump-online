# Design Spec — ระบบตั้งค่าแจ้งเตือนแบบอิสระ (ลูกค้า & ร้านค้า)

**Date:** 2026-12-22  
**Status:** Draft for user review  
**References:**
- [`2026-12-15-fp-notify-and-tb-integration-design.md`](2026-12-15-fp-notify-and-tb-integration-design.md)
- [`notify/src/db.ts`](../../../notify/src/db.ts), [`notify/src/server.ts`](../../../notify/src/server.ts), [`notify/src/outbox.ts`](../../../notify/src/outbox.ts), [`notify/src/tb.ts`](../../../notify/src/tb.ts)
- [`frontend-app/src/domain/rules.ts`](../../../frontend-app/src/domain/rules.ts)
- [`frontend-app/src/notify/client.ts`](../../../frontend-app/src/notify/client.ts)
- [`frontend-app/src/screens/alerts/ChannelsTab.tsx`](../../../frontend-app/src/screens/alerts/ChannelsTab.tsx), [`RulesTab.tsx`](../../../frontend-app/src/screens/alerts/RulesTab.tsx), [`RuleEditScreen.tsx`](../../../frontend-app/src/screens/alerts/RuleEditScreen.tsx)
- [`frontend-app/src/screens/shop/ShopAlertsScreen.tsx`](../../../frontend-app/src/screens/shop/ShopAlertsScreen.tsx), [`ShopRulesPanel.tsx`](../../../frontend-app/src/screens/shop/ShopRulesPanel.tsx)

---

## 1. เป้าหมายและขอบเขต

ยกระดับระบบแจ้งเตือนออนไลน์ให้ผู้ใช้ (ทั้งลูกค้าและร้านค้า) ควบคุมได้อิสระตามแนวทางสากล (Novu / Knock / Grafana) โดยเก็บความเรียบง่ายสำหรับเจ้าของบ่อทั่วไป:

1. **สวิตช์หลัก `รับแจ้งเตือนออนไลน์`:** ปิดตัวเดียวหยุดส่งออนไลน์ทุกช่องทางทันที (ยังคงค่าที่เลือกไว้ในช่องทาง/ระดับ/บ่อ) เพื่อให้ลูกค้าที่ต้องการดูเฉพาะไฟ LED หรือเสียงหน้าเครื่องในอนาคตปิดออนไลน์ได้ทั้งหมด
2. **เปิด/ปิดรายช่องทาง + เลือกระดับแยกต่อช่องทาง:**
   - **Telegram:** เปิด/ปิดช่องทางแยกจากการผูกบัญชีได้ · **ล็อกให้ส่งเฉพาะระดับ `อันตราย` เท่านั้น** (`warning` และ `info` ล็อกปิดทั้งฝั่งเซิร์ฟเวอร์และ UI เพื่อไม่ให้ข้อความรก)
   - **Email:** เปิด/ปิดช่องทางและเลือกระดับ `อันตราย` / `เตือน` / `ข้อมูล` ได้อิสระ 100% — **ไม่มีการบังคับส่ง Email เมื่อ Email ปิดอยู่หรือระดับนั้นปิดอยู่ แม้ Telegram จะถูกบล็อก (`403`)**
   - **Web Push (เตรียมโครงสร้างไว้ล่วงหน้า):** มี slot ใน schema และ UI แสดงสถานะ `รอเปิดใช้งานบน HTTPS` (disabled) — ยังไม่ลง VAPID/Service Worker จริงในรอบนี้ เพราะ LAN ยังใช้ `http://192.168.1.51` (iOS Safari PWA 16.4+ และเบราว์เซอร์มือถือบังคับ HTTPS)
3. **ระดับ `อันตราย` ปิดได้พร้อม Confirmation Dialog:** ค่าเริ่มต้นเปิดไว้เสมอ แต่ปิดได้ทุกจุด (สวิตช์หลักออนไลน์ขณะเปิดรับ `อันตราย`, สวิตช์ `อันตราย` ใน Telegram/Email, สวิตช์ `อันตราย` รายบ่อ, และสวิตช์ปิดแจ้งเตือนออนไลน์รายกฎระดับ `อันตราย`) โดยต้องผ่าน `Dialog` ยืนยันทุกครั้ง
4. **ปลดล็อก Per-Rule Mute:** ปิดแจ้งเตือนออนไลน์รายกฎได้ทุกกฎรวมทั้ง `critical` และ `range` (มีผลเฉพาะบัญชีตัวเอง ไม่ปิดการทำงานของบอร์ด)
5. **ช่วงเงียบ (Quiet Hours):** คงไว้ + แก้เวลา `from`–`to` ได้ + สวิตช์ `รวมเรื่องอันตรายด้วย` (default: ปิดช่วงเงียบ และไม่รวม `อันตราย`)
6. **ฝั่งร้านค้า (Global Default + Per-Pond Override + Rule Owner Filter):**
   - มีค่า Global Default ของกลุ่มเจ้าของกฎ: ค่าเริ่มต้นรับเฉพาะ `system` + `shop` (ปิด `range` และ `customer` เพื่อไม่ให้กฎที่ลูกค้าตั้งเองปนเข้าร้าน)
   - ตั้งค่าเฉพาะบ่อ (Override) ได้ 3 อย่างต่อบ่อ: `เปิด/ปิดบ่อ`, `ระดับ (อันตราย/เตือน/ข้อมูล)`, และ `กลุ่มเจ้าของกฎ (system/shop/range/customer)` ส่วนช่องทางส่งและช่วงเงียบใช้ค่า Global ร่วมกัน
   - หน้า `/shop/alerts` ในแอปยังคงแสดงเรื่องแจ้งของทุกบ่อตามเดิม (การตั้งค่าแจ้งเตือนคุมเฉพาะการส่งออกออนไลน์)
7. **ความชัดเจนของข้อความ (Copy):** หลีกเลี่ยงคำว่า `"ปิดเสียง"` ที่อาจสับสนกับเสียงเตือนหน้าเครื่องบอร์ดในอนาคต ใช้คำว่า **`รับแจ้งเตือนออนไลน์`** / **`ส่งแจ้งเตือนออนไลน์ให้ฉัน`** / **`ไม่ส่งแจ้งเตือนออนไลน์`** และระบุชัดว่า *`ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง`*
8. **ThingsBoard:** **ไม่แก้ไข `thingsboard/rule_chains/fishpump.json` หรือ `thingsboard/rpc_policy.json`** — บอร์ดและ ThingsBoard ยังตรวจกฎ สร้าง alarm บันทึกประวัติ และส่งทุก event มาที่ `fp-notify` ตามเดิม

### นอกขอบเขต (Out of Scope)
- การทำ Web Push จริง (VAPID keys, `injectManifest` Service Worker, PushSubscription DB) — ทำหลังขึ้น HTTPS/VPS
- เสียงเตือนหน้าเครื่อง (buzzer) และการตั้งค่าเปิด/ปิดเสียงใน web ของบอร์ด (`firmware/`)
- การแก้ไข ThingsBoard Rule Chain หรือ `rpc_policy.json`
- การเปลี่ยน `Telegram` ให้ส่ง `warning` / `info`
- การตั้งค่าช่องทางส่ง (Telegram/Email) แยกเฉพาะบ่อ (ใช้ค่า Global ของบัญชีร่วมกัน)

---

## 2. การออกแบบฝั่ง `notify/` (`fp-notify`)

### 2.1 Type Definitions (`notify/src/types.ts`)

```ts
export type SeverityKey = 'critical' | 'warning' | 'info'
export type RuleOwnerKey = 'system' | 'shop' | 'range' | 'customer'

export interface SeverityLevels {
  critical: boolean
  warning: boolean
  info: boolean
}

export interface TelegramLevels {
  critical: boolean
  warning: false
  info: false
}

export interface RuleOwners {
  system: boolean
  shop: boolean
  range: boolean
  customer: boolean
}

export interface NotifyChannels {
  telegram: { enabled: boolean; levels: TelegramLevels }
  email: { enabled: boolean; levels: SeverityLevels }
  webPush: { enabled: boolean; levels: SeverityLevels; available: false }
}

export interface NotifyQuiet {
  on: boolean
  from: string // HH:MM (Asia/Bangkok)
  to: string   // HH:MM (Asia/Bangkok)
  includeCritical: boolean
}

export interface NotifyPrefs {
  onlineEnabled: boolean
  channels: NotifyChannels
  quiet: NotifyQuiet
  ruleOwners: RuleOwners
}

export interface NotifyChannelStatus {
  email: 'smtp' | 'dryrun'
  webPush: 'pending_https'
}

export interface NotifyMe extends NotifyPrefs {
  telegram: TelegramStatus
  email: string
  channelStatus: NotifyChannelStatus
}

export interface PondNotifyOverride {
  deviceId: string
  enabled: boolean
  levels: SeverityLevels
  ruleOwners: RuleOwners
  updatedAt: number
}
```

**ค่าเริ่มต้น (Defaults) สำหรับผู้ใช้ใหม่:**
- `onlineEnabled: true`
- `channels.telegram: { enabled: true, levels: { critical: true, warning: false, info: false } }`
- `channels.email: { enabled: true, levels: { critical: true, warning: true, info: false } }`
- `channels.webPush: { enabled: false, levels: { critical: true, warning: true, info: false }, available: false }`
- `quiet: { on: false, from: '22:00', to: '07:00', includeCritical: false }`
- `ruleOwners: { system: true, shop: true, range: false, customer: false }` *(มีผลเฉพาะ `owner` / `technician`; ฝั่ง `customer` / `family` ได้รับครบทุกกลุ่มเจ้าของกฎโดยไม่ถูกกรองด้วย `ruleOwners`)*

### 2.2 SQLite Schema & Migration (`notify/src/db.ts`)

1. **ตาราง `prefs` (Idempotent migration ไม่กระทบข้อมูลเดิม):**
   - คงคอลัมน์เดิม (`user_id`, `warning`, `info`, `quiet_on`, `quiet_from`, `quiet_to`, `updated_at`)
   - ตอน `initSchema()` ตรวจ `PRAGMA table_info(prefs)` หากยังไม่มีคอลัมน์ `config_json` ให้รัน `ALTER TABLE prefs ADD COLUMN config_json TEXT;`
   - **การอ่านแถวเก่า (`config_json IS NULL`):**
     - `onlineEnabled: true`
     - `channels.telegram: { enabled: true, levels: { critical: true, warning: false, info: false } }`
     - `channels.email: { enabled: true, levels: { critical: true, warning: Boolean(row.warning), info: Boolean(row.info) } }`
     - `channels.webPush: { enabled: false, levels: { critical: true, warning: Boolean(row.warning), info: Boolean(row.info) }, available: false }`
     - `quiet: { on: Boolean(row.quiet_on), from: row.quiet_from, to: row.quiet_to, includeCritical: false }`
     - `ruleOwners: { system: true, shop: true, range: false, customer: false }`
   - **การบันทึก (`savePrefs`):** merge patch ลึก (deep-merge) กับค่าปัจจุบัน บังคับ `channels.telegram.levels.warning = false`, `channels.telegram.levels.info = false`, `channels.webPush.available = false` และอัปเดตทั้ง `config_json` และคอลัมน์เดิม (`warning = email.levels.warning`, `info = email.levels.info`, `quiet_on`, `quiet_from`, `quiet_to`) เพื่อให้ rollback/ตรวจสอบง่าย

2. **ตารางใหม่ `pond_prefs`:**
   ```sql
   CREATE TABLE IF NOT EXISTS pond_prefs (
     user_id TEXT NOT NULL,
     device_id TEXT NOT NULL,
     enabled INTEGER NOT NULL,
     levels_json TEXT NOT NULL,
     rule_owners_json TEXT NOT NULL,
     updated_at INTEGER NOT NULL,
     PRIMARY KEY (user_id, device_id)
   );
   ```
   - ไม่มีแถว = บ่อนี้ใช้ค่า Global ของร้าน
   - มีแถว = บ่อนี้ใช้ค่า `กำหนดเอง (override)`
   - Methods: `listPondPrefs(userId)`, `getPondPref(userId, deviceId)`, `savePondPref(userId, deviceId, input, now)`, `deletePondPref(userId, deviceId)`

### 2.3 HTTP Endpoints & Validation (`notify/src/server.ts`)

- **`GET /me/notify`** → คืน `NotifyMe` (พร้อม `channelStatus`)
- **`PUT /me/notify`** → รองรับ partial patch (deep-merge) ของ `onlineEnabled`, `channels`, `quiet`, `ruleOwners`:
  - ถ้าส่ง `channels.telegram.levels.warning === true` หรือ `info === true` → ตอบ **`400 { error: 'telegram_critical_only' }`** (ถ้าส่งมาเฉพาะ `{ critical }` ให้คง `warning: false, info: false` ตามเดิม)
  - ถ้าส่ง `channels.webPush.enabled === true` → ตอบ **`400 { error: 'webpush_unavailable' }`** (รองรับเก็บ `channels.webPush.levels` ไว้ล่วงหน้าได้ แต่เปิดใช้งานจริงไม่ได้จนกว่าจะขึ้น HTTPS)
  - ตรวจ boolean ทุก flag และ `HH:MM` สำหรับ `quiet.from` / `quiet.to` (format ผิดตอบ `400`)
- **`PUT /me/mutes/:deviceId/:ruleId`** → ถอดการเช็ก `tb.isRuleCriticalOrRange(deviceId, ruleId)` ออก (`204` เสมอเมื่อมีสิทธิ์เข้าถึง `deviceId`)
- **`GET /me/ponds/notify`** → ต้องเป็น `owner` หรือ `technician` (`403` ถ้าไม่ใช่) · คืน `PondNotifyOverride[]`
- **`PUT /me/ponds/:deviceId/notify`** → ต้องเป็น `owner` หรือ `technician` + `requireDeviceAccess(jwt, deviceId)` · body ต้องมี `{ enabled: boolean, levels: SeverityLevels, ruleOwners: RuleOwners }` · คืน `PondNotifyOverride`
- **`DELETE /me/ponds/:deviceId/notify`** → ต้องเป็น `owner` หรือ `technician` + `requireDeviceAccess(jwt, deviceId)` · ลบ override คืน `204`

### 2.4 Rule Owner Classification (`notify/src/tb.ts`)

เพิ่ม `getRuleOwner(deviceId: string, ruleId: number | null): Promise<RuleOwnerKey>`:
- Cache ต่อ `deviceId` ในหน่วยความจำ `30 วินาที` เก็บ `{ alarmRules, ruleMeta, expiresAt }`
- ดึงจาก ThingsBoard ผ่าน service token:
  - `CLIENT_SCOPE`: `alarm_rules`
  - `SERVER_SCOPE`: `rule_meta` (ถ้าไม่มีหรือว่าง fallback อ่าน `CLIENT_SCOPE`: `rule_meta`)
- ใช้กฎเดียวกับ `frontend-app/src/domain/rules.ts` (`ruleOwner`):
  1. `ruleId === null || !Number.isInteger(ruleId) || ruleId < 1 || ruleId >= 65000` → `'system'`
  2. ถ้ารายการ `alarm_rules` มีกฎนี้และเป็น range rule ของ `temp` (`pt100_temp_c` / `water_temp_c`) หรือ `ph` (`water_ph`) ที่มี `condition === 'outside'` → `'range'` *(ถ้าไม่มี `alarm_rules` ให้เช็ก `ruleId <= 12` + `condition === 'outside'` + signal ข้างต้น)*
  3. ถ้า `ruleMeta[String(ruleId)]` มี `owner` หรือ `by` เป็น `'shop'` → `'shop'`, `'customer'` → `'customer'`
  4. ถ้า `ruleId <= 12 || ruleId >= 1000` → `'shop'`
  5. อื่นๆ (`13..999`) → `'customer'`
- **Error Fallback:** ถ้าเรียก ThingsBoard ดึง attributes ล้มเหลว ให้จำแนกด้วยข้อ 1, 4, 5 จาก `ruleId` อย่างเดียว (ไม่ drop alarm และไม่ cache ผล error)

### 2.5 Delivery Engine (`notify/src/outbox.ts`)

สำหรับ event `status === 'created'`:
1. `sev = normalizeSeverity(event.severity)` → แปลงเป็น `sevKey: 'critical' | 'warning' | 'info'`
2. ดึง `owner = await tb.getRuleOwner(event.device, ruleId)`
3. วนแต่ละ `person` จาก `tb.listPondPeople(event.device)`:
   1. โหลด `prefs = db.getOrCreatePrefs(person.id, now)`
   2. ถ้า `!prefs.onlineEnabled` → ข้ามทุกช่องทาง
   3. ถ้า `ruleId !== null && db.isMuted(person.id, event.device, ruleId)` → ข้ามทุกช่องทาง (รวม `CRITICAL`)
   4. ถ้า `person.role === 'owner' || person.role === 'technician'`:
      - โหลด `override = db.getPondPref(person.id, event.device)`
      - ถ้ามี `override`:
        - ถ้า `!override.enabled` → ข้าม
        - ถ้า `!override.ruleOwners[owner]` → ข้าม
        - ถ้า `!override.levels[sevKey]` → ข้าม *(AND gate ร่วมกับระดับของช่องทาง)*
      - ถ้าไม่มี `override`:
        - ถ้า `!prefs.ruleOwners[owner]` → ข้าม
   5. คำนวณ `silent = inQuietHours(now, prefs.quiet) && (sev !== 'CRITICAL' || prefs.quiet.includeCritical)`
   6. **Telegram:** ส่งเมื่อ `tgLinked && prefs.channels.telegram.enabled && sev === 'CRITICAL' && prefs.channels.telegram.levels.critical` (ไม่แนบ `fallbackEmail`)
   7. **Email:** ส่งเมื่อ `Boolean(person.email) && prefs.channels.email.enabled && prefs.channels.email.levels[sevKey]` (อิสระจาก Telegram)
   8. **Web Push:** ยังไม่ส่ง (รอ `available: true` หลังขึ้น HTTPS)
4. **เมื่อ Telegram ตอบ HTTP `403` (blocked):** เรียก `db.markTelegramBroken(userId, now)` และ `db.markOutboxFailed(row.id, -now, res.error, row.tries + 1)` — **ไม่ enqueue fallback email**
5. **`cleared` / `acked`:** ทำงานเฉพาะกับ `created` Telegram receipts เดิม · `cleared` ใช้ `silent = inQuietHours(now, prefs.quiet) && (sev !== 'CRITICAL' || prefs.quiet.includeCritical)`
6. **`recoverRecentCriticalAlarms()`:** เรียกผ่าน `handleAlarmEvent(alarm)` จึงเคารพการตั้งค่าใหม่ทั้งหมดอัตโนมัติ

---

## 3. การออกแบบฝั่ง Frontend (`frontend-app/`)

### 3.1 Data Client & Hooks (`src/notify/`)
- อัปเดต `src/notify/client.ts` ให้ใช้ type ชุดใหม่ (`NotifyMe`, `NotifyPrefsPatch`, `PondNotifyOverride`, `RuleOwnerKey`, `SeverityKey`) และเพิ่ม methods:
  - `pondPrefs(): Promise<PondNotifyOverride[]>`
  - `savePondPref(deviceId: string, body: Omit<PondNotifyOverride, 'deviceId' | 'updatedAt'>): Promise<PondNotifyOverride>`
  - `resetPondPref(deviceId: string): Promise<void>`
- อัปเดต `src/app/queryKeys.ts` เพิ่ม `notifyPondPrefs: () => ['notify', 'pond-prefs'] as const`
- เพิ่ม `usePondNotifyPrefs()` ใน `src/notify/useNotify.ts` และ `savePondPref` / `resetPondPref` ใน `src/notify/useNotifyWrite.ts`
- อัปเดตข้อความ toast ใน `src/notify/useNotifyWrite.ts`:
  - mute: `'หยุดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว'`
  - unmute: `'เปิดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว'`
  - pond override save/reset: `'บันทึกแจ้งเตือนบ่อนี้แล้ว'` / `'กลับไปใช้ค่าเริ่มต้นของร้านแล้ว'`

### 3.2 Shared Screen Component (`src/screens/alerts/NotifyPrefsSections.tsx`)
ใช้ร่วมกันทั้ง `ChannelsTab.tsx` (ลูกค้า: `audience="customer"`) และ `ShopChannelsTab` ใน `ShopAlertsScreen.tsx` (ร้าน: `audience="shop"`):

1. **ส่วนบนสุด — `รับแจ้งเตือนออนไลน์`**
   - `Switch` หลักผูก `onlineEnabled`
   - คำอธิบาย: `ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง และประวัติในแอปยังบันทึกตามปกติ`
   - ถ้าปิดขณะที่ยังมีช่องทางเปิดอยู่และช่องทางนั้นเปิดรับ `อันตราย` → เปิด `Dialog` ยืนยัน:
     - Title: `ปิดรับแจ้งเตือนออนไลน์ทั้งหมดไหม?`
     - Detail: `จะไม่ได้รับแจ้งเตือนทาง Telegram หรือ Email เลย รวมถึงเรื่องอันตราย (ไฟ LED และเสียงหน้าเครื่องไม่ถูกปิด และประวัติในแอปยังบันทึกปกติ)`
     - Confirm: `ปิดทั้งหมด` (`variant: 'danger'`)

2. **ส่วนช่องทางส่งแจ้งเตือน (แยกการ์ดทีละช่องทาง ไม่ใช้ตารางกว้างล้นมือถือ)**
   - **การ์ด `Telegram`**
     - สถานะผูกบัญชี (`none` → `เชื่อม Telegram`, `linked` → `เชื่อมแล้ว (@user)` + `ส่งทดสอบ` + `เลิกเชื่อม`, `broken` → `AlertStrip` + `เชื่อมใหม่`)
     - `Switch` เปิด/ปิดช่องทาง Telegram (`channels.telegram.enabled`) แยกจากการผูกบัญชี (แสดงสวิตช์เปิด/ปิดและระดับเมื่อ `telegram.state === 'linked'` เท่านั้น หากเป็น `none` หรือ `broken` ให้แสดงปุ่มเชื่อม/เชื่อมใหม่และคงค่าเดิมไว้)
     - ระดับใน Telegram:
       - `อันตราย`: `Switch` (`channels.telegram.levels.critical`) — ปิดเด้ง `Dialog` ยืนยัน
       - `เตือน`: แสดง `Badge` `ล็อกปิด` + คำอธิบาย `Telegram ส่งเฉพาะเรื่องอันตรายเพื่อไม่ให้รก` + `Switch` `checked={false} disabled` *(ไม่ใช้ prop `locked` เพราะข้อความ screen reader ใน `Switch.tsx` ฝังคำว่า `"เปิดเสมอ"`)*
       - `ข้อมูล`: แบบเดียวกับ `เตือน`
   - **การ์ด `Email`**
     - แสดง `me.email` + `Badge` `รอตั้งค่า SMTP` เมื่อ `channelStatus.email === 'dryrun'` (ยังตั้งค่าเปิด/ปิดและเลือกระดับเก็บล่วงหน้าได้)
     - `Switch` เปิด/ปิดช่องทาง Email (`channels.email.enabled`) — คำอธิบาย `ทำงานแยกอิสระ ปิดแล้วจะไม่ส่ง Email เลย แม้ Telegram หลุด`
     - ระดับใน Email (`อันตราย` ปิดเด้ง `Dialog`, `เตือน`, `ข้อมูล`) ปรับแยกได้ทั้ง 3 ระดับ
   - **การ์ด `Web Push`**
     - แสดง `Badge` `รอ HTTPS` + `Switch` `checked={false} disabled` + คำอธิบาย `ใช้งานได้เมื่อระบบเปิดบน HTTPS`

3. **ส่วน `ช่วงเงียบ`**
   - `Switch` เปิด/ปิดช่วงเงียบ (`quiet.on`)
   - แถวแก้เวลา `เริ่ม` – `จบ` (`<input type="time">`, tap height `>= 44px`, Token-styled ใต้ `.f`)
   - `Switch` `รวมเรื่องอันตรายด้วย` (`quiet.includeCritical`, default `false`) — ถ้าเปิดเด้ง `Dialog` ยืนยัน: `ให้ช่วงเงียบปิดเสียงเรื่องอันตรายด้วยไหม?` (`Telegram จะส่งเรื่องอันตรายแบบไม่เด้งเสียงในช่วงเวลานี้`)

4. **ส่วนเฉพาะฝั่งร้าน (`audience === 'shop'`)**
   - **`กลุ่มกฎที่รับแจ้งเตือน (ค่าเริ่มต้นของร้าน)`:**
     - `กฎระบบ` (`system`, เช่น กันปั๊มเดินแห้งล็อก) — default เปิด
     - `กฎจากร้าน` (`shop`) — default เปิด
     - `กฎช่วงปลอดภัย` (`range`, อุณหภูมิ / pH) — default ปิด
     - `กฎที่ลูกค้าตั้งเอง` (`customer`) — default ปิด
   - **`ตั้งค่าแจ้งเตือนรายบ่อ`:**
     - แสดงบ่อทั้งหมดจาก `useShopPonds()` พร้อมป้าย `ใช้ค่าเริ่มต้น` / `กำหนดเอง` / `ปิดรับบ่อนี้`
     - แตะแต่ละบ่อเปิด `<Sheet>` แก้ไข:
       - `Segmented`: `ใช้ค่าเริ่มต้นของร้าน` vs `กำหนดเองเฉพาะบ่อ`
       - เมื่อเป็น `กำหนดเอง`:
         1. `Switch` `เปิดรับแจ้งเตือนบ่อนี้` (`enabled`) — ถ้าปิดขณะที่เปิดระดับ `อันตราย` เด้ง `Dialog`
         2. ระดับที่รับ (`อันตราย` ปิดเด้ง `Dialog`, `เตือน`, `ข้อมูล`) — **หากระดับใดไม่มีช่องทางที่เปิดใช้งานรองรับในระดับ Global** (เช่น เปิด `เตือน` แต่ Email ปิด `เตือน` ไว้ หรือ `Email` ปิดอยู่) แสดง `<Note level="info">` บอกชัดเจนว่าต้องเปิดระดับนั้นในช่องทาง Global ด้วยถึงจะส่งออก
         3. กลุ่มเจ้าของกฎ (`system`, `shop`, `range`, `customer`)
         4. ปุ่มบันทึก (`PUT /me/ponds/:deviceId/notify`) และปุ่ม `กลับไปใช้ค่าเริ่มต้น` (`DELETE /me/ponds/:deviceId/notify`)
   - **หมายเหตุในหน้า `/shop/alerts`:** คงการแสดงทุกบ่อครบตามเดิม
   - **Preview Telegram ด้านขวา (desk):** แสดงเฉพาะตัวอย่าง **`อันตราย`** เท่านั้น (ตัดตัวอย่าง `เตือน` และตัดข้อความ `"เรื่องอันตรายส่ง email ซ้ำด้วยเสมอ"`)

### 3.3 หน้ากฎรายข้อ & คำศัพท์
- **`RulesTab.tsx`:** เปลี่ยนป้าย `ไม่เด้ง` → `ปิดแจ้งเตือน` (หรือ `ไม่ส่งให้ฉัน`) และไม่ซ่อน mute state สำหรับกฎ `critical` อีกต่อไป
- **`RuleEditScreen.tsx` (`ShopOrReadOnlyRuleView`):**
  - ปลดล็อกสวิตช์สำหรับกฎร้านระดับ `critical` และ `range`
  - เปลี่ยนป้ายจาก `เด้งบนมือถือฉัน` → **`ส่งแจ้งเตือนออนไลน์ให้ฉัน`**
  - คำอธิบาย: `เฉพาะบัญชีของคุณ · ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง`
  - ถ้ากดปิดกฎที่ `isCriticalSeverity(rule.severity)` → เด้ง `Dialog` ยืนยันก่อนเรียก `notifyWrite.setMute(pondId, ruleId, true)`
- **`ShopRulesPanel.tsx`:** อัปเดต `Note` บรรทัดบนเป็น `บอร์ดตรวจกฎเหล่านี้เองตลอดเวลา ลูกค้าเห็นกฎ และปิดการส่งแจ้งเตือนออนไลน์ของบัญชีตัวเองได้ (ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง)`

### 3.4 Design Tokens, Accessibility & Living Docs
- ใช้ `.f` tokens และ `<Icon />` เท่านั้น (ตรวจ `arch.test.ts`, `fTokens.test.ts`, `css.test.ts`, `vitest-axe` across phone/desk & light/dark)
- อัปเดต `docs/frontend/history.md` บันทึกความต่างที่อนุมัติจาก OpenDesign board (`f-cust-*.html`, `f-shop-*.html`)

---

## 4. `dev:mock` & แผนการทดสอบ

1. **`frontend-app/e2e/mock-tb/server.mjs`:**
   - อัปเกรด `notifyByUser` เป็นโครงสร้าง `NotifyMe` ใหม่ (พร้อม migration helper สำหรับ default)
   - รองรับ `GET /me/ponds/notify`, `PUT /me/ponds/:deviceId/notify`, `DELETE /me/ponds/:deviceId/notify`
   - ปฏิเสธ `telegram.levels.warning/info === true` ด้วย `400 telegram_critical_only` และ `webPush.enabled === true` ด้วย `400 webpush_unavailable`
   - ปลดล็อก `PUT /me/mutes/:deviceId/:ruleId` ให้ปิดกฎ `critical` / `range` ได้
   - อัปเดต `e2e/mock-tb/server.test.mjs`
2. **Unit & Integration Tests (`notify/`):**
   - `db.test.ts`: migration จาก schema เดิม (ไม่มี `config_json`) → โครงสร้างใหม่ + deep merge + `pond_prefs` CRUD
   - `tb.test.ts`: `getRuleOwner` ครอบคลุม `system`, `range`, `shop`, `customer`, `rule_meta` override, `SERVER_SCOPE`→`CLIENT_SCOPE` fallback, cache 30s, และ error fallback
   - `outbox.test.ts`: `onlineEnabled=false`, channel off, Telegram critical-only, Email independent + no fallback on Telegram `403`, quiet hours `includeCritical`, critical mute, shop global `ruleOwners`, shop per-pond override (disabled, AND-gate level, ruleOwners), `recoverRecentCriticalAlarms`
   - `server.test.ts`: validation `400 telegram_critical_only`, `400 webpush_unavailable`, customer `403` on pond notify routes, critical mute allowed (`204`), `channelStatus`
3. **Frontend Tests (`frontend-app/`):**
   - `src/notify/client.test.ts`: endpoint & payload shapes ใหม่
   - `src/screens/alerts/channels.test.tsx`: master toggle confirm dialog, Telegram locked warning/info, Email independent toggles, SMTP dryrun badge, Web Push pending HTTPS, quiet hours `from`/`to` & `includeCritical` confirm, zero `vitest-axe` violations
   - `src/screens/alerts/rules.test.tsx`: critical rule mute confirm dialog + non-ambiguous Thai copy
   - `src/screens/shop/shopAlerts.test.tsx`: shop global ruleOwners, per-pond override Sheet (global vs custom, reset, missing-channel hint, confirm on disabling critical)

---

## 5. ความเสี่ยงและการดูแล Deploy

- **Working tree เดิมมี uncommitted changes** ใน `notify/src/server.ts`, `frontend-app/src/screens/alerts/ChannelsTab.tsx`, และไฟล์อื่นที่อยู่นอกขอบเขตนี้ — ระหว่างลงมือต้องรักษาการแก้เดิมนั้นไว้ ไม่เขียนทับหรือ revert
- **Deploy บน `192.168.1.51`:** เมื่อถึงเวลา deploy ต้อง rebuild container `fp-notify` และ `frontend-app` พร้อมกัน (SQLite migration ใน `db.ts` ทำงานอัตโนมัติตอน boot โดยไม่ทำลายข้อมูลเดิมใน `notify.db`) และไม่ต้องรัน `tb_setup.py` ใหม่
- **Web Push:** ยังคงปิดเป็น `available: false` จนกว่าจะย้ายขึ้น HTTPS/VPS
