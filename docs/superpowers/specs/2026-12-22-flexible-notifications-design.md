# Design Spec — ระบบตั้งค่าแจ้งเตือนแบบอิสระ (ลูกค้า & ร้านค้า)

**Date:** 2026-12-22  
**Status:** Updated after `/grilling` Round 1–2 (Q1–Q12 settled, pending final confirmation)  
**References:**
- [`2026-12-15-fp-notify-and-tb-integration-design.md`](2026-12-15-fp-notify-and-tb-integration-design.md)
- [`notify/src/db.ts`](../../../notify/src/db.ts), [`notify/src/server.ts`](../../../notify/src/server.ts), [`notify/src/outbox.ts`](../../../notify/src/outbox.ts), [`notify/src/tb.ts`](../../../notify/src/tb.ts), [`notify/src/format.ts`](../../../notify/src/format.ts)
- [`frontend-app/src/domain/rules.ts`](../../../frontend-app/src/domain/rules.ts)
- [`frontend-app/src/notify/client.ts`](../../../frontend-app/src/notify/client.ts)
- [`frontend-app/src/screens/alerts/ChannelsTab.tsx`](../../../frontend-app/src/screens/alerts/ChannelsTab.tsx), [`RulesTab.tsx`](../../../frontend-app/src/screens/alerts/RulesTab.tsx), [`RuleEditScreen.tsx`](../../../frontend-app/src/screens/alerts/RuleEditScreen.tsx), [`TelegramLinkScreen.tsx`](../../../frontend-app/src/screens/alerts/TelegramLinkScreen.tsx)
- [`frontend-app/src/screens/start/StartScreen.tsx`](../../../frontend-app/src/screens/start/StartScreen.tsx)
- [`frontend-app/src/screens/shop/ShopAlertsScreen.tsx`](../../../frontend-app/src/screens/shop/ShopAlertsScreen.tsx), [`ShopRulesPanel.tsx`](../../../frontend-app/src/screens/shop/ShopRulesPanel.tsx)

---

## 1. เป้าหมายและขอบเขต

ยกระดับระบบแจ้งเตือนออนไลน์ให้ผู้ใช้ (ทั้งลูกค้าและร้านค้า) ควบคุมได้อิสระตามแนวทางสากล (Novu / Knock / Grafana) โดยเก็บความเรียบง่ายสำหรับเจ้าของบ่อทั่วไป:

1. **สวิตช์หลัก `รับแจ้งเตือนออนไลน์`:** ปิดตัวเดียวหยุดส่งออนไลน์ทุกช่องทางทันที (ยังคงค่าที่เลือกไว้ในช่องทาง/ระดับ/บ่อ) เพื่อให้ลูกค้าที่ต้องการดูเฉพาะไฟ LED หรือเสียงหน้าเครื่องในอนาคตปิดออนไลน์ได้ทั้งหมด
2. **เปิด/ปิดรายช่องทาง + เลือกระดับแยกต่อช่องทาง:**
   - **Telegram:** เปิด/ปิดช่องทางแยกจากการผูกบัญชีได้ (การเชื่อม/เชื่อมใหม่ไม่แอบเปิดสวิตช์แทนผู้ใช้ · `Q12`) · **ล็อกให้ส่งเฉพาะระดับ `อันตราย` เท่านั้น** (`warning` และ `info` ล็อกปิดทั้งฝั่งเซิร์ฟเวอร์และ UI เพื่อไม่ให้ข้อความรก)
   - **Email:** ค่าเริ่มต้นและแถวเก่าที่ migrate ใช้ `{ critical: true, warning: false, info: false }` เพื่อกันอีเมลท่วมเมื่อเปิด SMTP (`Q1`) · เปิด/ปิดช่องทางและเลือกระดับได้อิสระ 100% — **ไม่มีการบังคับส่ง Email เมื่อ Email ปิดอยู่หรือระดับนั้นปิดอยู่ แม้ Telegram จะถูกบล็อก (`403`)**
   - **Web Push (เตรียมโครงสร้างไว้ล่วงหน้า):** มี slot ใน schema และ UI แสดงสถานะ `รอเปิดใช้งานบน HTTPS` (disabled) — ยังไม่ลง VAPID/Service Worker จริงในรอบนี้ เพราะ LAN ยังใช้ `http://192.168.1.51` (iOS Safari PWA 16.4+ และเบราว์เซอร์มือถือบังคับ HTTPS)
3. **ยืนยันทุกจุดที่ทำให้เรื่อง `อันตราย` หยุดส่ง (`Q6`, `Q8`):** ค่าเริ่มต้นเปิดไว้เสมอ แต่ปิดได้ทุกจุด โดยต้องผ่าน Confirmation `Dialog` ทุกครั้งเมื่อจะ:
   - ปิดสวิตช์หลัก `รับแจ้งเตือนออนไลน์` (ขณะมีช่องทางเปิดรับ `อันตราย` อยู่)
   - ปิดสวิตช์ช่องทาง `Telegram` หรือ `Email` (ขณะเปิด `อันตราย` ในช่องทางนั้นอยู่)
   - ปิดสวิตช์ `อันตราย` ใน `Telegram` หรือ `Email`
   - เปิด `รวมเรื่องอันตรายด้วย` ในช่วงเงียบ
   - ฝั่งร้าน: ปิด `defaultPondEnabled` (`Q8`) หรือปิด `ruleOwners.system` (`Q6`)
   - ฝั่งร้าน (Sheet รายบ่อ): กดบันทึก Override ที่ทำให้ `enabled = false`, `levels.critical = false`, หรือ `ruleOwners.system = false` (ยืนยันตอนกด `บันทึก` เพื่อไม่ให้ถามซ้ำระหว่างลองสลับสวิตช์)
   - หน้ารายละเอียดกฎร้าน (`RuleEditScreen`): ปิด `ส่งแจ้งเตือนออนไลน์ให้ฉัน` บนกฎระดับ `อันตราย`
4. **ปลดล็อก Per-Rule Mute (`Q7`):** ฝั่ง API ปลดล็อกให้ปิดแจ้งเตือนออนไลน์รายกฎได้ทุกกฎรวมทั้ง `critical` และ `range` (มีผลเฉพาะบัญชีตัวเอง ไม่ปิดการทำงานของบอร์ด) · ฝั่ง UI คงสวิตช์ mute รายกฎไว้เฉพาะหน้า `RuleEditScreen` ของกฎร้าน (`owner === 'shop'`) โดยไม่ยัดสวิตช์บัญชีส่วนตัวลงหน้า `SafeRangeScreen` หรือ `GuardScreen`
5. **ช่วงเงียบ (Quiet Hours):** คงไว้ + แก้เวลา `from`–`to` ได้ (ปฏิเสธ `from === to` · `Q11`) + สวิตช์ `รวมเรื่องอันตรายด้วย` (default: ปิดช่วงเงียบ และไม่รวม `อันตราย`)
6. **ฝั่งร้านค้า (Global Default + Opt-in/Opt-out + Per-Pond Override + Rule Owner Filter):**
   - มี `defaultPondEnabled` (default `true` = เปิดทุกบ่อแบบ opt-out; ปิดเป็น `false` เพื่อเลือกเปิดเฉพาะบางบ่อแบบ opt-in · `Q2`)
   - มีค่า Global Default ของกลุ่มเจ้าของกฎ: ค่าเริ่มต้นรับเฉพาะ `system` + `shop` (ปิด `range` และ `customer` เพื่อไม่ให้กฎที่ลูกค้าตั้งเองปนเข้าร้าน)
   - ตั้งค่าเฉพาะบ่อ (Override) ได้ 3 อย่างต่อบ่อ: `เปิด/ปิดบ่อ`, `ระดับ (อันตราย/เตือน/ข้อมูล)`, และ `กลุ่มเจ้าของกฎ (system/shop/range/customer)` ส่วนช่องทางส่งและช่วงเงียบใช้ค่า Global ร่วมกัน
   - หน้า `/shop/alerts` ในแอปยังคงแสดงเรื่องแจ้งของทุกบ่อตามเดิม (การตั้งค่าแจ้งเตือนคุมเฉพาะการส่งออกออนไลน์)
7. **ความชัดเจนของข้อความ (Copy):** หลีกเลี่ยงคำว่า `"ปิดเสียง"` ที่อาจสับสนกับเสียงเตือนหน้าเครื่องบอร์ดในอนาคต ใช้คำว่า **`รับแจ้งเตือนออนไลน์`** / **`ส่งแจ้งเตือนออนไลน์ให้ฉัน`** / **`ไม่ส่งแจ้งเตือนออนไลน์`** และระบุชัดว่า *`ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง`* · ปรับข้อความ `StartScreen` และ `TelegramLinkScreen` ให้ระบุชัดว่า Telegram ส่งเฉพาะ **`เรื่องอันตราย`** (`Q7`)
8. **ThingsBoard:** **ไม่แก้ไข `thingsboard/rule_chains/fishpump.json` หรือ `thingsboard/rpc_policy.json`** — บอร์ดและ ThingsBoard ยังตรวจกฎ สร้าง alarm บันทึกประวัติ และส่งทุก event มาที่ `fp-notify` ตามเดิม

### นอกขอบเขต (Out of Scope)
- การทำ Web Push จริง (VAPID keys, `injectManifest` Service Worker, PushSubscription DB) — ทำหลังขึ้น HTTPS/VPS
- เสียงเตือนหน้าเครื่อง (buzzer) และการตั้งค่าเปิด/ปิดเสียงใน web ของบอร์ด (`firmware/`)
- การแก้ไข ThingsBoard Rule Chain หรือ `rpc_policy.json`
- การเปลี่ยน `Telegram` ให้ส่ง `warning` / `info`
- การตั้งค่าช่องทางส่ง (Telegram/Email) แยกเฉพาะบ่อ (ใช้ค่า Global ของบัญชีร่วมกัน)
- การเพิ่มสวิตช์ mute รายกฎลงใน `SafeRangeScreen` หรือ `GuardScreen` (`Q7`)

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
  from: string // HH:MM (Asia/Bangkok), must differ from `to`
  to: string   // HH:MM (Asia/Bangkok), must differ from `from`
  includeCritical: boolean
}

export interface NotifyPrefs {
  onlineEnabled: boolean
  defaultPondEnabled: boolean // used for shop (default true = opt-out; false = opt-in)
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

export interface TelegramTestResult {
  ok: boolean
  error?: string
  deliveryPaused?: boolean
  pauseReason?: 'online_off' | 'channel_off' | 'critical_off'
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
- `defaultPondEnabled: true` *(มีผลเฉพาะ `owner` / `technician`)*
- `channels.telegram: { enabled: true, levels: { critical: true, warning: false, info: false } }`
- `channels.email: { enabled: true, levels: { critical: true, warning: false, info: false } }` *(`Q1`: กันอีเมลท่วมเมื่อเปิด SMTP)*
- `channels.webPush: { enabled: false, levels: { critical: true, warning: false, info: false }, available: false }`
- `quiet: { on: false, from: '22:00', to: '07:00', includeCritical: false }`
- `ruleOwners: { system: true, shop: true, range: false, customer: false }` *(มีผลเฉพาะ `owner` / `technician`; ฝั่ง `customer` / `family` ได้รับครบทุกกลุ่มเจ้าของกฎโดยไม่ถูกกรองด้วย `ruleOwners`)*

### 2.2 SQLite Schema & Migration (`notify/src/db.ts`)

1. **ตาราง `prefs` (Idempotent migration ไม่กระทบข้อมูลเดิม):**
   - คงคอลัมน์เดิม (`user_id`, `warning`, `info`, `quiet_on`, `quiet_from`, `quiet_to`, `updated_at`)
   - ตอน `initSchema()` ตรวจ `PRAGMA table_info(prefs)` หากยังไม่มีคอลัมน์ `config_json` ให้รัน `ALTER TABLE prefs ADD COLUMN config_json TEXT;`
   - **การอ่านแถวเก่า (`config_json IS NULL`):**
     - `onlineEnabled: true`
     - `defaultPondEnabled: true`
     - `channels.telegram: { enabled: true, levels: { critical: true, warning: false, info: false } }`
     - `channels.email: { enabled: true, levels: { critical: true, warning: false, info: false } }` *(`Q1`: ไม่นำ `row.warning = 1` เก่ามาเปิดอีเมลเตือนอัตโนมัติ เพื่อกันอีเมลท่วมตอนใส่ `SMTP_*`)*
     - `channels.webPush: { enabled: false, levels: { critical: true, warning: false, info: false }, available: false }`
     - `quiet: { on: Boolean(row.quiet_on), from: row.quiet_from, to: row.quiet_to, includeCritical: false }`
     - `ruleOwners: { system: true, shop: true, range: false, customer: false }`
   - **การบันทึก (`savePrefs`):** deep-merge patch กับค่าปัจจุบัน บังคับ `channels.telegram.levels.warning = false`, `channels.telegram.levels.info = false`, `channels.webPush.available = false` และอัปเดตทั้ง `config_json` และคอลัมน์เดิม (`warning = email.levels.warning`, `info = email.levels.info`, `quiet_on`, `quiet_from`, `quiet_to`) เพื่อให้ rollback/ตรวจสอบง่าย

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
   - ไม่มีแถว = บ่อนี้ใช้ค่า Global ของร้าน (เปิด/ปิดตาม `defaultPondEnabled`)
   - มีแถว = บ่อนี้ใช้ค่า `กำหนดเอง (override)`
   - Methods: `listPondPrefs(userId)`, `getPondPref(userId, deviceId)`, `savePondPref(userId, deviceId, input, now)`, `deletePondPref(userId, deviceId)`

### 2.3 HTTP Endpoints & Validation (`notify/src/server.ts`)

- **`GET /me/notify`** → คืน `NotifyMe` (พร้อม `channelStatus`)
- **`PUT /me/notify`** → รองรับ partial patch (deep-merge) ของ `onlineEnabled`, `defaultPondEnabled`, `channels`, `quiet`, `ruleOwners`:
  - ถ้าส่ง `channels.telegram.levels.warning === true` หรือ `info === true` → ตอบ **`400 { error: 'telegram_critical_only' }`** (ถ้าส่งมาเฉพาะ `{ critical }` ให้คง `warning: false, info: false` ตามเดิม)
  - ถ้าส่ง `channels.webPush.enabled === true` → ตอบ **`400 { error: 'webpush_unavailable' }`** (รองรับเก็บ `channels.webPush.levels` ไว้ล่วงหน้าได้ แต่เปิดใช้งานจริงไม่ได้จนกว่าจะขึ้น HTTPS)
  - ตรวจ boolean ทุก flag และตรวจ `HH:MM` สำหรับ `quiet.from` / `quiet.to` · **ถ้า `nextFrom === nextTo` (เทียบกับค่าหลัง merge) ให้ตอบ `400 { error: 'invalid_quiet_hours' }` (`Q11`)**
- **`POST /me/telegram/test` (`Q5`):**
  - ยังส่งข้อความทดสอบตามปกติแม้ปิดสวิตช์หลัก/ช่องทาง/ระดับ เพื่อตรวจการเชื่อมต่อบอท
  - เมื่อ `sent.ok === true` ตรวจ prefs ของผู้ใช้และแนบ `deliveryPaused: true` + `pauseReason` (`'online_off'` | `'channel_off'` | `'critical_off'`) ตามลำดับ หากถูกปิดอยู่
- **`PUT /me/mutes/:deviceId/:ruleId`** → ถอดการเช็ก `tb.isRuleCriticalOrRange(deviceId, ruleId)` ออก (`204` เสมอเมื่อมีสิทธิ์เข้าถึง `deviceId`)
- **`GET /me/ponds/notify`** → ต้องเป็น `owner` หรือ `technician` (`403` ถ้าไม่ใช่) · คืน `PondNotifyOverride[]`
- **`PUT /me/ponds/:deviceId/notify`** → ต้องเป็น `owner` หรือ `technician` + `requireDeviceAccess(jwt, deviceId)` · body ต้องมี `{ enabled: boolean, levels: SeverityLevels, ruleOwners: RuleOwners }` · คืน `PondNotifyOverride`
- **`DELETE /me/ponds/:deviceId/notify`** → ต้องเป็น `owner` หรือ `technician` + `requireDeviceAccess(jwt, deviceId)` · ลบ override คืน `204`

### 2.4 Rule Owner Classification (`notify/src/tb.ts`)

เพิ่ม `getRuleOwner(deviceId: string, ruleId: number | null): Promise<RuleOwnerKey>` (คงตรงกับ `frontend-app/src/domain/rules.ts` แบบ 1:1 — `Q9`):
- Cache ต่อ `deviceId` ในหน่วยความจำ `30 วินาที` เก็บ `{ alarmRules, ruleMeta, expiresAt }`
- ดึงจาก ThingsBoard ผ่าน service token:
  - `CLIENT_SCOPE`: `alarm_rules`
  - `SERVER_SCOPE`: `rule_meta` (ถ้าไม่มีหรือว่าง fallback อ่าน `CLIENT_SCOPE`: `rule_meta`)
- ลำดับจำแนก:
  1. `ruleId === null || !Number.isInteger(ruleId) || ruleId < 1 || ruleId >= 65000` → `'system'`
  2. ถ้ารายการ `alarm_rules` มีกฎนี้และเป็น range rule ของ `temp` (`pt100_temp_c` / `water_temp_c`) หรือ `ph` (`water_ph`) ที่มี `condition === 'outside'` → `'range'` *(กฎแรงดันไฟ `pump_voltage_v` / `chiller_voltage_v` `outside` คงเป็น `'shop'` ตาม `rules.ts` · `Q9`)*
  3. ถ้า `ruleMeta[String(ruleId)]` มี `owner` หรือ `by` เป็น `'shop'` → `'shop'`, `'customer'` → `'customer'`
  4. ถ้า `ruleId <= 12 || ruleId >= 1000` → `'shop'`
  5. อื่นๆ (`13..999`) → `'customer'`
- **Error Fallback:** ถ้าเรียก ThingsBoard ดึง attributes ล้มเหลว ให้จำแนกด้วยข้อ 1, 4, 5 จาก `ruleId` อย่างเดียว (ไม่ drop alarm และไม่ cache ผล error)

### 2.5 Delivery Engine (`notify/src/outbox.ts`)

สร้าง helper กลาง `canDeliverToPerson({ person, prefs, override, muted, owner, sevKey })` เพื่อใช้ทั้ง `created` และ `cleared`:
1. ถ้า `!prefs.onlineEnabled` → `false`
2. ถ้า `muted` (`ruleId !== null && db.isMuted(person.id, deviceId, ruleId)`) → `false` (รวม `CRITICAL`)
3. ถ้า `person.role === 'owner' || person.role === 'technician'`:
   - ถ้ามี `override`:
     - ถ้า `!override.enabled` → `false`
     - ถ้า `!override.ruleOwners[owner]` → `false`
     - ถ้า `!override.levels[sevKey]` → `false` *(AND gate ร่วมกับระดับของช่องทาง)*
   - ถ้าไม่มี `override`:
     - ถ้า `!prefs.defaultPondEnabled` → `false` *(`Q2`)*
     - ถ้า `!prefs.ruleOwners[owner]` → `false`

**สำหรับ event `status === 'created'`:**
1. `sev = normalizeSeverity(event.severity)` → แปลงเป็น `sevKey: 'critical' | 'warning' | 'info'`
2. ดึง `owner = await tb.getRuleOwner(event.device, ruleId)`
3. วนแต่ละ `person` จาก `tb.listPondPeople(event.device)`:
   - ตรวจ `canDeliverToPerson(...)` — ถ้าไม่ผ่านข้ามทุกช่องทาง
   - คำนวณ `silent = inQuietHours(now, prefs.quiet) && (sev !== 'CRITICAL' || prefs.quiet.includeCritical)`
   - **Telegram:** ส่งเมื่อ `tgLinked && prefs.channels.telegram.enabled && sev === 'CRITICAL' && prefs.channels.telegram.levels.critical` (ไม่แนบ `fallbackEmail`)
   - **Email:** ส่งเมื่อ `Boolean(person.email) && prefs.channels.email.enabled && prefs.channels.email.levels[sevKey]` (อิสระจาก Telegram)
   - **Web Push:** ยังไม่ส่ง (รอ `available: true` หลังขึ้น HTTPS)

**เมื่อ Telegram ตอบ HTTP `403` (blocked):**
- เรียก `db.markTelegramBroken(userId, now)` และ `db.markOutboxFailed(row.id, -now, res.error, row.tries + 1)` — **ไม่ enqueue fallback email**

**สำหรับ event `status === 'cleared'` (`Q4`, `Q11`):**
- วนเฉพาะ `created` Telegram receipts เดิมที่มี `tgLink.state === 'linked'`
- โหลด `person` role จาก `tb.listPondPeople(event.device)` + `owner = await tb.getRuleOwner(event.device, ruleId)` (ถ้าหาไม่เจอ ใช้ `role = 'customer'` เฉพาะเมื่อไม่มี receipt metadata; หรือดึง `people` ก่อนแบบเดียวกับ `created`)
- ตรวจเงื่อนไขครบชุดเดียวกับ `created`: `canDeliverToPerson(...)` **และ** `prefs.channels.telegram.enabled && sev === 'CRITICAL' && prefs.channels.telegram.levels.critical` — ถ้าปิดอยู่ไม่ส่งข้อความ `cleared` ใหม่
- ใช้ `silent = inQuietHours(now, prefs.quiet) && (sev !== 'CRITICAL' || prefs.quiet.includeCritical)`

**สำหรับ event `status === 'acked'` (`Q4`):**
- ยังเรียก `editMessageText` แก้ bubble เดิมเสมอตราบใดที่ `tgLink.state === 'linked'` และมี `tgMessageId` (ไม่สร้างแจ้งเตือนใหม่ และไม่ปล่อยสถานะเก่าค้างผิด)

**`recoverRecentCriticalAlarms()`:**
- เรียกผ่าน `handleAlarmEvent(alarm)` จึงเคารพการตั้งค่าใหม่ทั้งหมดอัตโนมัติ

---

## 3. การออกแบบฝั่ง Frontend (`frontend-app/`)

### 3.1 Data Client & Hooks (`src/notify/`)
- อัปเดต `src/notify/client.ts` ให้ใช้ type ชุดใหม่ (`NotifyMe`, `NotifyPrefsPatch`, `PondNotifyOverride`, `RuleOwnerKey`, `SeverityKey`, `TelegramTestResult` พร้อม `deliveryPaused`/`pauseReason`) และเพิ่ม methods:
  - `pondPrefs(): Promise<PondNotifyOverride[]>`
  - `savePondPref(deviceId: string, body: Omit<PondNotifyOverride, 'deviceId' | 'updatedAt'>): Promise<PondNotifyOverride>`
  - `resetPondPref(deviceId: string): Promise<void>`
- อัปเดต `src/app/queryKeys.ts` เพิ่ม `notifyPondPrefs: () => ['notify', 'pond-prefs'] as const`
- เพิ่ม `usePondNotifyPrefs()` ใน `src/notify/useNotify.ts` และ `savePondPref` / `resetPondPref` ใน `src/notify/useNotifyWrite.ts`
- อัปเดตข้อความ toast ใน `src/notify/useNotifyWrite.ts`:
  - `testTelegram`: ถ้า `res.ok && res.deliveryPaused` ให้แจ้ง toast ระดับ `warn` ตาม `pauseReason` (`'ส่งทดสอบแล้ว (ตอนนี้ปิดรับแจ้งเตือนออนไลน์อยู่)'` / `'ส่งทดสอบแล้ว (ตอนนี้ปิดช่องทาง Telegram อยู่)'` / `'ส่งทดสอบแล้ว (ตอนนี้ปิดระดับอันตรายใน Telegram อยู่)'`) (`Q5`)
  - `setMute`: `'หยุดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว'` / `'เปิดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว'`
  - `savePondPref` / `resetPondPref`: `'บันทึกแจ้งเตือนบ่อนี้แล้ว'` / `'กลับไปใช้ค่าเริ่มต้นของร้านแล้ว'`

### 3.2 Shared Screen Component (`src/screens/alerts/NotifyPrefsSections.tsx`)
ใช้ร่วมกันทั้ง `ChannelsTab.tsx` (ลูกค้า: `audience="customer"`) และ `ShopChannelsTab` ใน `ShopAlertsScreen.tsx` (ร้าน: `audience="shop"`):

1. **ส่วนบนสุด — `รับแจ้งเตือนออนไลน์`**
   - `Switch` หลักผูก `onlineEnabled`
   - คำอธิบาย: `ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง และประวัติในแอปยังบันทึกตามปกติ`
   - ปิดขณะมีช่องทางที่เปิดอยู่และเปิดรับ `อันตราย` → เด้ง Confirmation `Dialog` (`ปิดรับแจ้งเตือนออนไลน์ทั้งหมดไหม?`)

2. **ส่วนช่องทางส่งแจ้งเตือน (แยกการ์ดทีละช่องทาง ไม่ใช้ตารางกว้างล้นมือถือ)**
   - **การ์ด `Telegram`**
     - สถานะผูกบัญชี (`none` → `เชื่อม Telegram`, `linked` → `เชื่อมแล้ว (@user)` + `ส่งทดสอบ` + `เลิกเชื่อม`, `broken` → `AlertStrip` + `เชื่อมใหม่`)
     - แสดง `Switch` เปิด/ปิดช่องทาง (`channels.telegram.enabled`) และระดับเมื่อ `telegram.state === 'linked'` เท่านั้น (ถ้า `none` / `broken` คงค่าเดิมไว้)
     - ปิด `channels.telegram.enabled` ขณะ `levels.critical === true` → เด้ง Confirmation `Dialog` (`Q6`)
     - ระดับใน Telegram:
       - `อันตราย`: `Switch` (`channels.telegram.levels.critical`) — ปิดเด้ง Confirmation `Dialog`
       - `เตือน` และ `ข้อมูล`: แสดง `Badge` `ล็อกปิด` + คำอธิบาย `Telegram ส่งเฉพาะเรื่องอันตรายเพื่อไม่ให้รก` + `Switch` `checked={false} disabled` *(ไม่ใช้ prop `locked` เพราะข้อความ screen reader ใน `Switch.tsx` ฝังคำว่า `"เปิดเสมอ"`)*
   - **การ์ด `Email`**
     - แสดง `me.email` + `Badge` `รอตั้งค่า SMTP` เมื่อ `channelStatus.email === 'dryrun'` (ยังตั้งค่าเก็บล่วงหน้าได้)
     - `Switch` เปิด/ปิดช่องทาง (`channels.email.enabled`) — คำอธิบาย `ทำงานแยกอิสระ ปิดแล้วจะไม่ส่ง Email เลย แม้ Telegram หลุด` · ปิดขณะ `levels.critical === true` → เด้ง Confirmation `Dialog` (`Q6`)
     - ระดับใน Email (`อันตราย` ปิดเด้ง Confirmation `Dialog`, `เตือน`, `ข้อมูล`) ปรับแยกได้ทั้ง 3 ระดับ
   - **การ์ด `Web Push`**
     - แสดง `Badge` `รอ HTTPS` + `Switch` `checked={false} disabled` + คำอธิบาย `ใช้งานได้เมื่อระบบเปิดบน HTTPS`

3. **ส่วน `ช่วงเงียบ`**
   - `Switch` เปิด/ปิดช่วงเงียบ (`quiet.on`)
   - แถวแก้เวลา `เริ่ม` – `จบ` (`<input type="time">`, tap height `>= 44px`, Token-styled ใต้ `.f`) — ตรวจ `from === to` และแสดงข้อความ error `'เวลาเริ่มและเวลาจบต้องไม่เท่ากัน'` ก่อนส่ง (`Q11`)
   - `Switch` `รวมเรื่องอันตรายด้วย` (`quiet.includeCritical`, default `false`) — เปิดเด้ง Confirmation `Dialog` (`ให้ช่วงเงียบปิดเสียงเรื่องอันตรายด้วยไหม?` · `Telegram จะส่งเรื่องอันตรายแบบไม่เด้งเสียงในช่วงเวลานี้`)

4. **ส่วนเฉพาะฝั่งร้าน (`audience === 'shop'`)**
   - **`ค่าเริ่มต้นของร้าน (Global)`:**
     - `Switch` **`เปิดรับบ่อที่ใช้ค่าเริ่มต้น`** (`defaultPondEnabled`, default `true` · `Q2`) — ปิดแล้วเด้ง Confirmation `Dialog` (`Q8`) · คำอธิบาย `ปิดไว้ถ้าอยากเลือกเปิดเฉพาะบ่อสำคัญ`
     - **กลุ่มกฎที่รับแจ้งเตือน:**
       - `กฎระบบ` (`system`, เช่น กันปั๊มเดินแห้งล็อก) — default เปิด *(ปิดเด้ง Confirmation `Dialog` · `Q6`)*
       - `กฎจากร้าน` (`shop`) — default เปิด
       - `กฎช่วงปลอดภัย` (`range`, อุณหภูมิ / pH) — default ปิด
       - `กฎที่ลูกค้าตั้งเอง` (`customer`) — default ปิด
   - **`ตั้งค่าแจ้งเตือนรายบ่อ`:**
     - แสดงบ่อทั้งหมดจาก `useShopPonds()` พร้อมป้าย:
       - ไม่มี override & `defaultPondEnabled === true` → `ใช้ค่าเริ่มต้น`
       - ไม่มี override & `defaultPondEnabled === false` → `ใช้ค่าเริ่มต้น (ปิดอยู่)` *(`Q8`)*
       - มี override & `enabled === true` → `กำหนดเอง`
       - มี override & `enabled === false` → `ปิดรับบ่อนี้`
     - แตะแต่ละบ่อเปิด `<Sheet>` แก้ไข (ใช้โหมดปุ่ม **`บันทึก`** + **`กลับไปใช้ค่าเริ่มต้น`**, ไม่ auto-save · `Q10`):
       - `Segmented`: `ใช้ค่าเริ่มต้นของร้าน` vs `กำหนดเองเฉพาะบ่อ`
       - เมื่อสลับจาก `ใช้ค่าเริ่มต้น` → `กำหนดเอง` ครั้งแรก ให้ pre-fill จากค่า Global ปัจจุบัน (`enabled = prefs.defaultPondEnabled`, `levels = ระดับที่ช่องทาง Global ที่เปิดอยู่รองรับอย่างน้อย 1 ช่องทาง`, `ruleOwners = prefs.ruleOwners`) *(`Q8`)*
       - เมื่ออยู่ในโหมด `กำหนดเอง`:
         1. `Switch` `เปิดรับแจ้งเตือนบ่อนี้` (`enabled`)
         2. ระดับที่รับ (`อันตราย`, `เตือน`, `ข้อมูล`) — **หากเปิดระดับใดที่ไม่มีช่องทาง Global เปิดรองรับอยู่** (เช่น เปิด `เตือน` แต่ Email ปิด `เตือน` หรือ Email ปิดอยู่) ให้เปิดได้แต่แสดง `<Note level="info">` อธิบายชัดเจนให้ไปเปิดระดับนั้นในส่วนช่องทางส่งด้านบนหลังจากปิด Sheet (ไม่ใส่ปุ่มกระโดดออกจาก Sheet เพื่อกันข้อมูลที่แก้ค้างหาย · `Q3`, `Q10`)
         3. กลุ่มเจ้าของกฎ (`system`, `shop`, `range`, `customer`)
         4. กด **`บันทึก`**: หากการบันทึกนี้ทำให้ `enabled = false`, `levels.critical = false`, หรือ `ruleOwners.system = false` (เทียบกับค่าที่เคยทำงานอยู่) → เด้ง Confirmation `Dialog` ก่อนเรียก `savePondPref` (`Q6`, `Q8`, `Q10`)
         5. ถ้าสลับกลับมา `ใช้ค่าเริ่มต้นของร้าน` และกด **`บันทึก`** (เมื่อเดิมมี override อยู่) หรือกดปุ่ม `กลับไปใช้ค่าเริ่มต้น` → เรียก `resetPondPref`
   - **หมายเหตุในหน้า `/shop/alerts`:** คงการแสดงทุกบ่อครบตามเดิม
   - **Preview Telegram ด้านขวา (desk):** แสดงเฉพาะตัวอย่าง **`อันตราย`** เท่านั้น (ตัดตัวอย่าง `เตือน` และตัดข้อความ `"เรื่องอันตรายส่ง email ซ้ำด้วยเสมอ"`)

### 3.3 หน้าเชื่อม Telegram, Onboarding & หน้ากฎรายข้อ
- **`TelegramLinkScreen.tsx` & `StartScreen.tsx` (`Q7`, `Q12`):**
  - ปรับคำอธิบายให้ระบุชัดว่า Telegram ส่งเฉพาะ **`เรื่องอันตราย`** (`"เรื่องอันตรายของบ่อจะเด้งถึงมือถือทันที แม้ไม่ได้เปิดแอป"`)
  - ในหน้า `เชื่อมแล้ว` ของ `TelegramLinkScreen.tsx` อ่าน `useNotifyPrefs()` — ถ้า `onlineEnabled === false`, `channels.telegram.enabled === false`, หรือ `channels.telegram.levels.critical === false` ให้แสดง `<Note level="warn">` (`"เชื่อมติดแล้ว แต่ตอนนี้ปิดรับแจ้งเตือนทาง Telegram อยู่"`) พร้อมปุ่มกลับไปเปิดในหน้าตั้งค่าแจ้งเตือน โดยไม่แอบเปิดสวิตช์แทนผู้ใช้ (`Q12`)
- **`RulesTab.tsx`:** เปลี่ยนป้าย `ไม่เด้ง` → `ไม่ส่งให้ฉัน` และแสดงสถานะ mute สำหรับกฎร้านทุกระดับรวม `critical`
- **`RuleEditScreen.tsx` (`ShopOrReadOnlyRuleView`):**
  - ปลดล็อกสวิตช์สำหรับกฎร้านระดับ `critical` (`owner === 'shop'` · `Q7`)
  - เปลี่ยนป้ายจาก `เด้งบนมือถือฉัน` → **`ส่งแจ้งเตือนออนไลน์ให้ฉัน`**
  - คำอธิบาย: `เฉพาะบัญชีของคุณ · ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง`
  - ถ้ากดปิดกฎที่ `isCriticalSeverity(rule.severity)` → เด้ง Confirmation `Dialog` ก่อนเรียก `notifyWrite.setMute(pondId, ruleId, true)`
- **`ShopRulesPanel.tsx`:** อัปเดต `Note` บรรทัดบนเป็น `บอร์ดตรวจกฎเหล่านี้เองตลอดเวลา ลูกค้าเห็นกฎ และปิดการส่งแจ้งเตือนออนไลน์ของบัญชีตัวเองได้ (ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง)`

### 3.4 Design Tokens, Accessibility & Living Docs
- ใช้ `.f` tokens และ `<Icon />` เท่านั้น (ตรวจ `arch.test.ts`, `fTokens.test.ts`, `css.test.ts`, `vitest-axe` across phone/desk & light/dark)
- อัปเดต `docs/frontend/history.md` บันทึกความต่างที่อนุมัติจาก OpenDesign board (`f-cust-*.html`, `f-shop-*.html`)

---

## 4. `dev:mock` & แผนการทดสอบ

1. **`frontend-app/e2e/mock-tb/server.mjs`:**
   - อัปเกรด `notifyByUser` เป็นโครงสร้าง `NotifyMe` ใหม่ (พร้อม `defaultPondEnabled: true`, `email.levels.warning: false`, `channelStatus`)
   - รองรับ `GET /me/ponds/notify`, `PUT /me/ponds/:deviceId/notify`, `DELETE /me/ponds/:deviceId/notify`
   - ปฏิเสธ `telegram.levels.warning/info === true` ด้วย `400 telegram_critical_only`, `webPush.enabled === true` ด้วย `400 webpush_unavailable`, และ `quiet.from === quiet.to` ด้วย `400 invalid_quiet_hours`
   - `POST /me/telegram/test` คืน `deliveryPaused` + `pauseReason` เมื่อ prefs ปิดอยู่
   - ปลดล็อก `PUT /me/mutes/:deviceId/:ruleId` ให้ปิดกฎ `critical` / `range` ได้
   - อัปเดต `e2e/mock-tb/server.test.mjs`
2. **Unit & Integration Tests (`notify/`):**
   - `db.test.ts`: migration จาก schema เดิม (ไม่มี `config_json` และมี `warning = 1` → `email.levels.warning = false` ตาม `Q1`) + `defaultPondEnabled` + deep merge + `pond_prefs` CRUD
   - `tb.test.ts`: `getRuleOwner` ครอบคลุม `system`, `range` (temp/pH), `shop` (รวม voltage `outside` ตาม `Q9`), `customer`, `rule_meta` override, `SERVER_SCOPE`→`CLIENT_SCOPE` fallback, cache 30s, และ error fallback
   - `outbox.test.ts`: `onlineEnabled=false`, `defaultPondEnabled=false` (opt-in), channel off, Telegram critical-only, Email independent + no fallback on Telegram `403`, quiet hours `includeCritical`, critical mute, `cleared` checks full eligibility vs `acked` always edits bubble (`Q4`, `Q11`), shop global `ruleOwners`, shop per-pond override (disabled, AND-gate level, ruleOwners), `recoverRecentCriticalAlarms`
   - `server.test.ts`: `400 telegram_critical_only`, `400 webpush_unavailable`, `400 invalid_quiet_hours` (`from === to`), `POST /me/telegram/test` `deliveryPaused`/`pauseReason`, customer `403` on pond notify routes, critical mute allowed (`204`), `channelStatus`
3. **Frontend Tests (`frontend-app/`):**
   - `src/notify/client.test.ts`: endpoint & payload shapes ใหม่
   - `src/screens/alerts/channels.test.tsx`: confirmation dialogs ครบทุกจุด (`Q6`, `Q8`), Telegram locked warning/info, Email independent toggles (`warning` default `false`), SMTP dryrun badge, Web Push pending HTTPS, quiet hours `from`/`to` (`from === to` error) & `includeCritical` confirm, test toast pause warning, zero `vitest-axe` violations
   - `src/screens/alerts/rules.test.tsx`: critical rule mute confirm dialog + non-ambiguous Thai copy
   - `src/screens/alerts/telegram.test.tsx` / `src/screens/start/start.test.tsx`: copy `เรื่องอันตราย` + warning note เมื่อเชื่อมติดแต่ปิดรับแจ้งเตือนอยู่ (`Q7`, `Q12`)
   - `src/screens/shop/shopAlerts.test.tsx`: `defaultPondEnabled` confirm & badge (`ใช้ค่าเริ่มต้น (ปิดอยู่)`), shop global `ruleOwners` (`system` confirm), per-pond override Sheet (pre-fill global, explicit Save/reset, missing-channel hint without leaving Sheet, confirm on Save)

---

## 5. ความเสี่ยงและการดูแล Deploy

- **Working tree เดิมมี uncommitted changes** ใน `notify/src/server.ts`, `frontend-app/src/screens/alerts/ChannelsTab.tsx`, และไฟล์อื่นที่อยู่นอกขอบเขตนี้ — ระหว่างลงมือต้องรักษาการแก้เดิมนั้นไว้ ไม่เขียนทับหรือ revert
- **Deploy บน `192.168.1.51`:** เมื่อถึงเวลา deploy ต้อง rebuild container `fp-notify` และ `frontend-app` พร้อมกัน (SQLite migration ใน `db.ts` ทำงานอัตโนมัติตอน boot โดยไม่ทำลายข้อมูลเดิมใน `notify.db` และบังคับ `email.levels.warning = false` สำหรับแถวเก่าตาม `Q1`) และไม่ต้องรัน `tb_setup.py` ใหม่
- **Web Push:** ยังคงปิดเป็น `available: false` จนกว่าจะย้ายขึ้น HTTPS/VPS
