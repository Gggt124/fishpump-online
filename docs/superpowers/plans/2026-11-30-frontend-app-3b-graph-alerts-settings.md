# แอปหน้าบ้าน 3b: กราฟ แจ้งเตือน และตั้งค่า Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เติมแท็บ "กราฟ" "แจ้งเตือน" และ "ตั้งค่า" ที่ 3a ปล่อยไว้เป็นหน้า "ส่วนนี้ยังไม่เปิดใช้ในรุ่นนี้" ให้เป็นจอ ค1–ค5 และ ง1–ง6 ตามกระดาน: กราฟย้อนหลัง, แจ้งเตือนพร้อมรับทราบทั้งที่บอร์ดและ ThingsBoard, ตั้งค่าที่ลูกค้าแก้ได้, และการแสดงผลที่เก็บใน user settings ของ ThingsBoard

**Architecture:**
- **ต่อจาก 3a ไม่รื้อ:** ใช้ `TbClient`, `derivePond`, `explainError`, `rpcTwoWay`, ชิ้นส่วนใน `src/ui/` และ class ของ `fp.css` เหมือนเดิม ทุกคำขอ REST ใหม่อยู่ใน `src/tb/` ที่เดียว
- **ตรรกะแยกจากจอ:** ทุกการคำนวณ (ช่วงกราฟ ค่าไฟ ช่วงที่ออกนอกช่วงปกติ ฟอร์มตั้งเวลา กฎแจ้งเตือน ผลของการเปลี่ยน Wi‑Fi) เป็นฟังก์ชันล้วนใน `src/domain/` และมี unit test ของตัวเอง
- **ทุกการบันทึกค่าบอร์ดเป็น RPC two-way ครั้งเดียว:** ปุ่มบันทึกปุ่มเดียวต่อจอ รอคำตอบจริงก่อนบอกว่าบันทึกแล้ว ไม่ส่งซ้ำเอง (spec 7.2 และโน้ตของกระดานหน้า 4)

**Tech Stack:** เหมือน 3a (React 19, TypeScript strict, Vite, TanStack Query v5, React Router, Vitest + Testing Library + `vitest-axe`, Playwright ใน Edge กับ mock ThingsBoard ใน `e2e/mock-tb/`) ไม่เพิ่ม dependency ใหม่ กราฟวาดด้วย SVG เองแบบ `MiniChart` ของ 3a

**Spec:** `docs/superpowers/specs/2026-11-24-frontend-app-design.md` ข้อ 3, 4, 6.2, 7 (แถว ค1–ค2, ค3–ค5, ง1–ง6), 7.2, 8, 10, 14 ข้อ 1–2 และ 15

**หน้าตาที่อนุมัติ:** กระดาน "fishpump ทุกหน้าจอ" https://claude.ai/artifact/SoikqTc7rZKFhXPMNvKwKX หน้า 3 (`project/graph-temp`, `graph-power`, `alerts`, `alert-detail`, `alerts-empty`) และหน้า 4 (`project/settings`, `set-pump`, `set-safe`, `set-guard`, `set-wifi`, `set-display`) อ่านด้วย Artifact tool (`read` ตาม `path` เช่น `project/set-pump.dc.html`) ตัวเลขในกระดานเป็นตัวอย่าง ห้ามคัดลอกมาใส่จอ

## ขอบเขตของแผนนี้

| แผน | จอ | สถานะ |
|---|---|---|
| 3a | ก1–ก7, ข1–ข10 | ทำแล้วบน `feature/frontend-app-3a` |
| **3b (แผนนี้)** | ค1–ค5, ง1–ง6 | กราฟ, แจ้งเตือนและรับทราบ, ตั้งค่าที่ลูกค้าแก้ได้, การแสดงผลใน user settings |
| 3c | จ1–จ8 | หน้าคนของร้าน, ทางของร้าน (`apply_request` / `apply_result`), ชื่อร้านและเบอร์ช่าง |

คนของร้าน (`TENANT_ADMIN`) ใช้จอ ค และ ง ชุดเดียวกับลูกค้าในแผนนี้ ส่วนการแก้ค่าที่อันตรายของช่างอยู่ในแผน 3c

## เรื่องที่กระดานกับความจริงไม่ตรงกัน (ผมตัดสินเองแล้ว)

กระดานวาดก่อนเขียน spec บางอย่างในกระดานจึงทำไม่ได้จริงหรือขัดกับ spec ข้อ 4 ("ข้อความในแอปต้องตรงกับความจริงของระบบ") แผนนี้ตัดสินดังนี้:

1. **ช่วงเวลาของกราฟเป็น 6 ชม. / 24 ชม. / 7 วัน ตาม spec ข้อ 7** ไม่ใช่ 24 ชม. / 7 วัน / 30 วันตามกระดาน ส่วนประวัติแจ้งเตือนยังเป็น 30 วันตามกระดาน ถ้าผู้ใช้อยากได้ 30 วันในกราฟ แก้ที่ `RANGES` ใน Task 3 ที่เดียว
2. **ไม่มีการแจ้งเตือนเด้งบนมือถือในรอบนี้** (spec ข้อ 3) จึงตัดแถว "การแจ้งเตือนบนมือถือ" ใน ง1, แถว "ติดต่อบ่อไม่ได้นานเกิน" และโน้ต "ส่งถึงคุณและช่างประจำบ่อ" ใน ง3, บรรทัดท้าย ค3, แถว "ช่างประจำบ่อเห็นแล้ว / แจ้งบนมือถือส่งแล้ว" ใน ค4 และเปลี่ยนข้อความใน ค5 (ดู Task 5)
3. **ประวัติแจ้งเตือนมีเฉพาะ alarm ของบอร์ด** ไม่มีแถว "ติดต่อบ่อไม่ได้ 18 นาที" หรือ "ช่างอัปเดตบอร์ด" เพราะ ThingsBoard ไม่ได้สร้าง alarm ของสองเรื่องนี้
4. **ค4 ไม่มีลำดับเวลา "13:58 ตัดปั๊มครั้งที่ 1 …"** เพราะประวัติในบอร์ดใช้เวลานับจากเปิดเครื่อง ไม่ใช่เวลานาฬิกา และไม่อยู่ใน ThingsBoard
5. **ง1 ตัดแถว "ชื่อและรูปบ่อ":** ลูกค้าแก้ device ใน ThingsBoard CE ไม่ได้ และรูปบ่อจริงไม่อยู่ในรอบนี้ (spec 14 ข้อ 4)
6. **ง1 "รุ่นของบอร์ด" แสดงแค่เลขรุ่น** ไม่มีคำว่า "ล่าสุดแล้ว" เพราะลูกค้าอ่านรายการ OTA package ไม่ได้
7. **ค่าไฟต่อหน่วยเป็นค่าเดียวต่อบัญชี** (spec 14 ข้อ 2 และ spec 7 แถว ง ให้เก็บใน user settings) แถวนี้จึงย้ายจากกลุ่ม "บ่อนี้" ไปกลุ่ม "แอป"
8. **ง3 ปุ่ม "ใช้ค่าที่ช่างแนะนำ" เปลี่ยนเป็น "ใช้ค่าเริ่มต้น"** และใช้ค่า 24–28° กับ pH 7.0–8.2 ของ spec 15 เพราะยังไม่มีที่เก็บค่าที่ช่างแนะนำ
9. **ง4 ตัดแถว "ตัดปั๊มใน 30 วัน"** เหลือ "ล็อกปั๊มใน 30 วัน" เพราะการตัดแต่ละครั้งไม่เป็น alarm และนับจาก telemetry 30 วันไม่ได้โดยไม่ดึงข้อมูลหลายหมื่นจุด
10. **ง2 "ทุกๆ" ของล้างกรองเปลี่ยนเป็น "เว้นระหว่างรอบ"** เพราะค่าที่บอร์ดเก็บ (`wash_off`) คือเวลาพักหลังล้างเสร็จ ไม่ใช่รอบทั้งหมด
11. **ง6 "ภาพน้ำขยับ" เปลี่ยนเป็น "ให้ภาพขยับ"** สวิตช์นี้หยุดทุกการขยับในแอปเหมือนตั้ง "ลดการเคลื่อนไหว" ของเครื่อง เพราะหน้าบ่อไม่มีภาพน้ำที่ขยับแยกต่างหาก
12. **ช่วงปกติของเกจอ่านจากกฎ `outside` ทั้งที่เปิดและปิดอยู่** (เปลี่ยนจาก 3a ที่อ่านเฉพาะกฎที่เปิด) เพราะสวิตช์ "แจ้งเมื่อค่าออกนอกช่วง" ใน ง3 ปิดแค่การแจ้งเตือน ช่วงที่ลูกค้าตั้งยังต้องเป็นแถบเขียวในเกจและกราฟ ผลข้างเคียง: บอร์ดใหม่ที่มีกฎ pH ตั้งต้นของเฟิร์มแวร์ (6.5–8.5 ปิดอยู่) จะแสดงช่วง 6.5–8.5 แทน 7.0–8.2 "ยังไม่ได้ตั้ง"
13. **ข้อความใต้ ข10 ของ 3a ยังคงเดิม** ("ผลจะขึ้นที่หน้าบ่อ") เพราะผลของคำสั่งไม่เป็น alarm จึงไม่ขึ้นในจอแจ้งเตือน
14. **ไม่ใช้ Animated Theme Toggler ของ Magic UI ใน ง6** ใช้ปุ่มแบ่งช่องธรรมดาตามกระดาน เพราะ 3a ไม่ได้คัดลอก Magic UI เข้าโปรเจกต์ แต่ทำชิ้นที่ขยับด้วย class ของ `fp.css` (`.rp`, `.beam`, `.pulse`, `.al`) ส่วน "Animated List" ของแจ้งเตือนใหม่ใช้ `.al`
15. **ค่าในกระดานเปลี่ยนตามบอร์ดจริง:** รายการ Wi‑Fi มาจาก `wifi.scan` ส่วนเวลาในจอตั้งเวลาปั๊มแสดงตามค่าจริงของบอร์ด ซึ่งอาจเป็นวินาที (บอร์ดบน bench ตั้งเปิด 20 วินาที) จอจึงไม่เขียน "นาที" ตายตัวแบบกระดาน

## Global Constraints

- **ทุกข้อใน Global Constraints ของแผน 3a ยังบังคับใช้** (`docs/superpowers/plans/2026-11-25-frontend-app-3a-login-pond.md`): ThingsBoard CE 4.3.1 เท่านั้น, มีแค่ `src/tb/` ที่เรียก `fetch` หรือ `new WebSocket`, RPC two-way ทุกคำสั่งและห้ามส่งซ้ำเอง, ห้ามส่ง method ใน `thingsboard/rpc_policy.json` เป็น RPC ตรง, ค่าเก่า 90 วินาที, ผู้สูงวัย (ตัวหนังสือ 17px ขึ้นไป จุดแตะ 48px ปุ่มหลัก 56px สีตัดกัน 4.5:1 สถานะมีไอคอน คำ สีพร้อมกัน ลดการเคลื่อนไหวแล้วหยุด ใช้ได้ที่กว้าง 360px), ข้อความไทยทั้งหมด, สีพาสเทลบอกชนิดอุปกรณ์เท่านั้น, ไม่มี hex ในไฟล์ component
- **ขนาดตัวหนังสือใช้ `rem`** และห้ามตั้ง `font-size` ของ `html` นอกจากใน Task 2 (บทเรียน bench 2026-11-30: `<meta name="text-scale">` ต้องคุมขนาดฐาน)
- **ข้อความไทยที่เป็นวลี** ใช้ `Phrases` ของ 3a เมื่อยาวพอจะตัดบรรทัด ห้ามใช้ class `.wrap` เป็นตัวปรับแต่ง (เป็น class ห่อแอป)
- **ทุกจอใหม่ต้องผ่าน `e2e/layout.spec.ts`** (ไม่เลื่อนข้าง ไม่มีอะไรล้นการ์ด ที่ 360px ทั้งขนาดปกติและ 200%) โดยเพิ่ม route ใหม่ใน `ROUTES` (Task 10)
- **ค่าบอร์ดที่ยังไม่มา:** จอตั้งค่าที่ไม่มี attribute ที่ต้องใช้ แสดง "ยังไม่ได้ค่าจากบอร์ด" และปุ่มบันทึกกดไม่ได้ ห้ามเติมค่าเริ่มต้นแล้วส่งไปทับค่าของบอร์ด
- **บอร์ดติดต่อไม่ได้ (`active` false):** ปุ่มบันทึก รับทราบ และ Wi‑Fi กดไม่ได้ พร้อมบรรทัด "ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้"
- **บันทึกค่าบอร์ด:** ระหว่างรอ ปุ่มเขียน "กำลังบันทึก…" และกดซ้ำไม่ได้ ได้ `ok` แล้วแสดง toast "บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว" ไม่ `ok` แสดง "ยังไม่ได้บันทึก" ตามด้วยข้อความจาก `explainError` ในจอเดิม
- **รหัสผ่าน:** Claude ห้ามพิมพ์รหัสผ่านของ ThingsBoard หรือรหัส Wi‑Fi จริง test ใช้รหัสทดสอบใน test หรือใน `e2e/mock-tb/accounts.json` เท่านั้น ห้าม log รหัส Wi‑Fi
- **git:** อยู่บน `feature/frontend-app-3a` (แผนของผู้ใช้: ทำหน้าบ้านทั้งหมดใน branch เดียว), ห้าม stage `firmware/.vscode/settings.json`, `docs/bench-test-alarms.md` และ `.claude/`, ห้าม `git stash`, `git reset`, `git checkout --`, ห้าม push จนกว่าผู้ใช้สั่ง, commit ลงท้ายด้วย `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- **พอร์ต:** 5173 เป็น dev server ของผู้ใช้ ห้ามแตะ e2e ใช้ 5174 และ mock 18080 ถ้ามี server ค้างให้ kill เฉพาะ PID นั้น (ดู command line ก่อน)
- **เฟิร์มแวร์อ่านอย่างเดียว:** ห้ามแก้ `firmware/`

## Review Focus

1. **บอร์ดดับไปหลายชั่วโมงหรือหลายวันในช่วงของกราฟ:** ช่วงที่ไม่มีข้อมูลต้องเป็นเส้นประ ห้ามลากเส้นตรงข้ามหรือตกไปที่ 0 และค่าต่ำสุด เฉลี่ย สูงสุดคิดจากช่วงที่มีข้อมูลเท่านั้น ทดสอบที่ Task 3 (`an empty bucket is a gap, not zero`) และ Task 4 (`graph with a gap draws a dashed line`)
2. **มิเตอร์ไฟถูกรีเซ็ตหรือเปลี่ยนตัวกลางช่วง:** ไฟที่ใช้ต้องไม่ติดลบและไม่กระโดดเป็นหลายพันหน่วย ทดสอบที่ Task 3 (`energy across a counter reset is never negative`)
3. **เปิดจอตั้งเวลาปั๊มตอนที่ `cfg_pump` ยังไม่มาหรือมาไม่ครบ:** ห้ามส่งค่าเริ่มต้นไปทับค่าของบอร์ด และขั้วรีเลย์ที่ส่งต้องเป็นค่าที่บอร์ดเก็บอยู่ ทดสอบที่ Task 7 (`no cfg_pump means no save`, `the request carries the stored polarity`)
4. **รับทราบแจ้งเตือนที่บอร์ดลืมไปแล้ว (บอร์ดรีสตาร์ต หรือเรื่องหายไปเอง):** บอร์ดตอบ `not_found` แล้วแอปต้องรับทราบที่ ThingsBoard ต่อและไม่ขึ้น error ทดสอบที่ Task 5 (`board not_found still acks on ThingsBoard`)
5. **เปลี่ยน Wi‑Fi แล้วบอร์ดย้อนกลับเอง:** แอปต้องบอกว่าต่อไม่ได้และบอร์ดกลับมาใช้ Wi‑Fi เดิมแล้ว ห้ามบอกว่าสำเร็จ ทดสอบที่ Task 9 (`a rollback is reported as not connected`)

---

## ค่าจากบอร์ดที่แผนนี้ใช้ (ตรวจกับโค้ดแล้ว 2026-11-30)

ที่มา: `docs/firmware/device-api.md` ข้อ 2, 3, 4, 7 และ 11, `firmware/components/uplink_format/uplink_format.c`, `firmware/components/alarm_rules/alarm_presets.c`, `firmware/components/signal_registry/signal_registry.c`, `thingsboard/rule_chains/fishpump.json`

- **`alarm_rules` (client attribute):** `{"alarm_rules":[rule…]}` แต่ละกฎมี `id`, `name`, `enabled`, `signal`, `condition`, `lo`/`hi` (outside, inside) หรือ `threshold`, `hysteresis`, `delay_sec`, `severity` (`info`/`warning`/`critical`), `latch`, `gate` เฟิร์มแวร์ตั้งต้นมีกฎ id 1 "pH ผิดช่วง" (`water_ph` outside 6.5–8.5 ปิดอยู่) และ id 2 "น้ำร้อนเกิน" (`pt100_temp_c` above 32) ไม่มีกฎ outside ของอุณหภูมิ เก็บได้สูงสุด 24 กฎ ชื่อยาวได้ 96 byte
- **`alarms.rules.set`:** ส่งกฎทั้งก้อน ไม่มี `id` คือสร้างใหม่ ขนาด params ต้องไม่เกิน 767 byte
- **`alarms.ack`:** `{id}` เป็น rule id ของบอร์ด (ไม่ใช่ id ของ ThingsBoard) ตอบ `acked` หรือ 404 `not_found`
- **alarm ของ ThingsBoard:** type `rule_<id>`, `details` คือ event ของบอร์ด: `rule_id`, `name`, `signal`, `severity`, `value`, `reason` rule chain ไม่รับทราบ alarm ของ ThingsBoard เมื่อบอร์ดรับทราบ (event `acked` ไปทาง `other`) แอปจึงต้องรับทราบทั้งสองที่
- **`cfg_pump` (client attribute):** `water_set1_on`, `water_set1_off`, `water_set2_on`, `water_set2_off` (วินาที 5..86400), `water_set1_start_phase`, `water_set2_start_phase` (`on`/`off`), `water_auto_start`, `relay1_polarity`, `wash_on`, `wash_off`, `wash_start_phase`, `wash_auto_start`, `min_dwell_sec` และ key อ่านอย่างเดียว
- **`pump.config.set`:** แทนที่ทั้งชุด key ที่ต้องมีคือ 4 timer, `water_auto_start`, `relay1_polarity` (ต้องเท่าค่าที่เก็บ), 2 start phase ขนาด params ต้องไม่เกิน 511 byte ห้ามส่ง key อ่านอย่างเดียว (`read_only_field`)
- **`cfg_protection` (client attribute):** `config_source`, `limits`, `pump{enabled, prime_sec, dry_trip_sec, retry_wait_min, retry_backoff, max_retries}`
- **`wifi` (client attribute):** `ssid`, `ip`, `mode`, `ap_enabled`, `auto`, `auto_index`, `profiles[]{ssid, auto, connected}` และ telemetry `wifi_rssi_dbm` (0 ตอนไม่ได้ต่อ)
- **Wi‑Fi:** `wifi.scan` ตอบ `networks[]{ssid, rssi, auth, channel, connected}` หรือ `scan_busy`; `wifi.connect {ssid, password}` จาก ThingsBoard ตอบ `{ok:true, staged:true}` แล้วบอร์ดรีสตาร์ตไปลองเครือข่ายใหม่ ถ้า Wi‑Fi ไม่ขึ้นใน 30 วินาทีหรือ ThingsBoard ไม่ยืนยันใน 180 วินาที บอร์ดกลับไปใช้เครือข่ายเดิม; `wifi.profiles.forget {ssid}` ลบเครือข่ายที่ใช้อยู่ไม่ได้ (`in_use`)
- **`tb_link` (client attribute):** `fw_version`
- **ค่าไฟสะสม:** telemetry `pump_energy_wh`, `chiller_energy_wh` เป็นตัวนับที่เพิ่มขึ้นเรื่อยๆ และกลับเป็น 0 เมื่อ `power.reset_energy` หรือเปลี่ยนมิเตอร์

---

### Task 1: คำขอ ThingsBoard ใหม่ (`src/tb/`)

**Files:**
- Modify: `frontend-app/src/tb/queries.ts`, `frontend-app/src/tb/auth.ts`, `frontend-app/src/tb/client.ts`, `frontend-app/src/test/fakeTb.ts`
- Test: `frontend-app/src/tb/queries.test.ts`, `frontend-app/src/tb/auth.test.ts`

**Interfaces:**
- Consumes: `Http` (3a)
- Produces (เพิ่มใน `TbClient`):
  ```ts
  // TbAlarm ของ 3a ได้ field เพิ่ม
  interface TbAlarm { …; deviceId: string; signal: string | null; value: number | null;
                      status: 'ACTIVE' | 'CLEARED'; clearTs: number | null }
  type Agg = 'AVG' | 'MIN' | 'MAX';
  interface Bucket { ts: number; value: number }       // ts = เวลาเริ่มของช่อง (startTs + i*interval)
  aggHistory(deviceId: string, keys: string[], startTs: number, endTs: number,
             intervalMs: number, agg: Agg): Promise<Record<string, Bucket[]>>;
  clearedAlarms(deviceId: string, sinceTs: number): Promise<TbAlarm[]>;   // 30 วันล่าสุด ใหม่สุดก่อน
  ackAlarm(alarmId: string): Promise<void>;                                // POST /api/alarm/{id}/ack
  userSettings(): Promise<Record<string, unknown>>;                         // GET /api/user/settings
  saveUserSettings(patch: Record<string, unknown>): Promise<void>;         // PUT /api/user/settings (รวมกับของเดิม)
  // ใน Auth
  changePassword(current: string, next: string): Promise<'ok' | 'wrong_current' | 'rejected' | 'network'>;
  ```
- `aggHistory` เรียก `/api/plugins/telemetry/DEVICE/{id}/values/timeseries` ด้วย `keys, startTs, endTs, interval, intervalType: 'MILLISECONDS', agg, limit: 1000, orderBy: 'ASC', useStrictDataTypes: 'false'` แล้วแปลง `ts` ที่ ThingsBoard ส่งมา (อาจเป็นกลางช่อง) เป็นเวลาเริ่มของช่องด้วย `startTs + floor((ts - startTs) / interval) * interval` ค่าที่ไม่ใช่ตัวเลขทิ้งไป
- `clearedAlarms` ใช้ `/api/v2/alarm/DEVICE/{id}` พร้อม `statusList: 'CLEARED', startTime: sinceTs, pageSize: 50, page: 0, sortProperty: 'startTs', sortOrder: 'DESC'`
- `deviceId` อ่านจาก `originator.id` ของ alarm, `signal` และ `value` อ่านจาก `details`
- `changePassword` เรียก `POST /api/auth/changePassword {currentPassword, newPassword}` ถ้าคำตอบมี `token` และ `refreshToken` ให้เก็บแทนของเดิม (ThingsBoard รุ่นใหม่ออก token ใหม่หลังเปลี่ยนรหัส) 400 ที่ `message` มีคำว่า `current password` (ไม่สนตัวพิมพ์) คือ `wrong_current` 400 อื่นคือ `rejected`
- ตัวปลอม `fakeTb` มีทุก method ใหม่ เก็บ `acked: string[]` และ `savedSettings` ให้ test ตรวจ

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('aggHistory asks ThingsBoard to aggregate and keys buckets by their start', async () => {
  // fake GET .../values/timeseries -> { water_ph: [{ ts: 1_150_000, value: '7.6' }, { ts: 1_450_000, value: 'x' }] }
  const r = await tb.aggHistory('d1', ['water_ph'], 1_000_000, 1_600_000, 300_000, 'AVG');
  expect(lastQuery()).toMatchObject({ agg: 'AVG', interval: '300000', intervalType: 'MILLISECONDS' });
  expect(r.water_ph).toEqual([{ ts: 1_000_000, value: 7.6 }]);
});
test('clearedAlarms reads the v2 list with CLEARED and maps originator, signal, value and clearTs', ...);
test('ackAlarm posts to the alarm ack path', ...);                // POST /api/alarm/a1/ack
test('saveUserSettings sends a PUT with only the given keys', ...); // body {fishpump:{theme:'dark'}}
test('changePassword stores the new token pair when ThingsBoard sends one', ...);
test('changePassword with a wrong current password is wrong_current', ...); // 400 {message:"Current password doesn't match!"}
test('changePassword other 400 is rejected and a dropped connection is network', ...);
```

- [ ] **Step 2: รันให้ล้ม**

Run: `npm --prefix frontend-app test -- src/tb/queries.test.ts src/tb/auth.test.ts`
Expected: FAIL เพราะยังไม่มี method ใหม่

- [ ] **Step 3: ทำ method ใหม่และตัวปลอม**
- [ ] **Step 4: รันให้ผ่าน** Run เดิม Expected: PASS และ `npm --prefix frontend-app run typecheck` ผ่าน
- [ ] **Step 5: Commit** `feat(app): ThingsBoard aggregated history, alarm history and ack, user settings, password change`

---

### Task 2: การแสดงผลจาก user settings (ธีม ขนาดตัวหนังสือ การขยับ การสั่น ค่าไฟ)

**Files:**
- Create: `frontend-app/src/settings/display.ts`, `frontend-app/src/settings/useDisplay.tsx`
- Modify: `frontend-app/src/theme.tsx`, `frontend-app/src/App.tsx`, `frontend-app/src/ui/useReducedMotion.ts`, `frontend-app/src/styles/app.css`
- Test: `frontend-app/src/settings/display.test.ts`, `frontend-app/src/settings/useDisplay.test.tsx`

**Interfaces:**
- Consumes: `userSettings`, `saveUserSettings` (Task 1)
- Produces:
  ```ts
  type ThemeChoice = 'light' | 'dark' | 'system';
  type TextSize = 'normal' | 'large' | 'xlarge';
  interface Display { theme: ThemeChoice; textSize: TextSize; motion: boolean; vibrate: boolean; unitPrice: number }
  const DEFAULT_DISPLAY: Display;           // light, normal, true, true, 5
  const TEXT_SCALE: Record<TextSize, string>; // normal '100%', large '115%', xlarge '130%'
  function parseDisplay(raw: unknown): Display; // ค่าที่ผิดชนิดหรือนอกช่วงใช้ค่าเริ่มต้นทีละ field; unitPrice 1..15
  const DisplayProvider: React.FC<{ children: React.ReactNode }>;
  function useDisplay(): { display: Display; save(patch: Partial<Display>): Promise<'ok' | 'local_only'> };
  function useMotionAllowed(): boolean;     // false เมื่อเครื่องตั้งลดการเคลื่อนไหว หรือ display.motion เป็น false
  function buzz(display: Display): void;    // navigator.vibrate?.(30) เมื่อ vibrate เป็น true
  ```
- **ที่เก็บ:** key `fishpump` ใน user settings ของ ThingsBoard และสำเนาใน `localStorage` key `fp.display` เพื่อให้เปิดแอปแล้วได้ธีมทันทีก่อนโหลดเสร็จ ค่าจาก ThingsBoard ชนะเมื่อมาถึง
- **`save`:** ใช้ค่าใหม่บนจอทันทีและเขียน `fp.display` แล้วส่ง `saveUserSettings({fishpump: <Display ทั้งก้อน>})` ถ้าส่งไม่สำเร็จคืน `'local_only'` และจอแสดง "ใช้ในเครื่องนี้แล้ว แต่ยังบันทึกลงบัญชีไม่ได้ ลองอีกครั้งภายหลัง"
- **prop `theme` ของ `App`:** ยังรับได้เพื่อให้ test ของ 3a บังคับธีมได้ ถ้าส่งมาจะชนะค่าใน user settings
- **ธีม:** `ThemeProvider` รับ `ThemeChoice` ถ้าเป็น `system` ใช้ `prefers-color-scheme` และเปลี่ยนตามเมื่อเครื่องเปลี่ยน หน้าเข้าสู่ระบบยังอยู่นอก `ThemeProvider` เหมือน 3a
- **ขนาดตัวหนังสือ:** ตั้ง `document.documentElement.style.fontSize = TEXT_SCALE[...]` เฉพาะตอนอยู่ในแอปหลัง login (effect ใน `RequireSession`) และล้างกลับเป็น `''` ตอน unmount หรือออกจากระบบ
- **การขยับ:** `useReducedMotion` ของ 3a ทุกจุดเปลี่ยนไปใช้ `useMotionAllowed` และราก `.ph` ได้ `data-motion="off"` ซึ่ง `app.css` หยุด animation และ transition แบบเดียวกับ `prefers-reduced-motion` ใน `fp.css`
- **การสั่น:** เรียก `buzz` ตอนกดยืนยันหยุดปั๊มใน ข5 และตอนกด "ปลดล็อกและเปิดปั๊ม"

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('parseDisplay keeps good fields and defaults the bad ones', () =>
  expect(parseDisplay({ theme: 'dark', textSize: 'huge', unitPrice: 99 })).toEqual({ ...DEFAULT_DISPLAY, theme: 'dark' }));
test('the cached display applies before ThingsBoard answers, then ThingsBoard wins', ...);
test('system theme follows the phone and changes with it', ...);     // matchMedia('(prefers-color-scheme: dark)')
test('text size sets the root font size only inside the app and clears on sign out', ...);
test('motion off stops animations like reduced motion does', ...);   // data-motion="off" และ useMotionAllowed false
test('a failed save keeps the change on this phone and says so', ...); // คืน 'local_only'
test('login page keeps its look whatever the display settings are', ...);
```

- [ ] **Step 2: รันให้ล้ม** Run: `npm --prefix frontend-app test -- src/settings` Expected: FAIL
- [ ] **Step 3: ทำ `display.ts`, `useDisplay.tsx` และแก้ theme, App, useReducedMotion, app.css**
- [ ] **Step 4: รันทั้งชุด** Run: `npm --prefix frontend-app test` Expected: PASS ทั้งหมด (test ของ 3a ที่ตรวจ reduced motion ยังผ่าน)
- [ ] **Step 5: Commit** `feat(app): theme, text size, motion and vibration from the user's ThingsBoard settings`

---

### Task 3: คำนวณกราฟและค่าไฟ (`src/domain/history.ts`)

**Files:**
- Create: `frontend-app/src/domain/history.ts`
- Test: `frontend-app/src/domain/history.test.ts`

**Interfaces:**
- Consumes: `Bucket` (Task 1), `clockText` และ `startOfToday` (3a)
- Produces:
  ```ts
  type RangeId = '6h' | '24h' | '7d';
  const RANGES: Record<RangeId, { label: string; spanMs: number; bucketMs: number; energyBucketMs: number }>;
  // 6h: '6 ชม.' 6 ชม., ช่อง 5 นาที, ค่าไฟรายชั่วโมง
  // 24h: '24 ชม.' 24 ชม., ช่อง 15 นาที, ค่าไฟรายชั่วโมง
  // 7d: '7 วัน' 7 วัน, ช่อง 1 ชม., ค่าไฟรายวัน
  function rangeWindow(id: RangeId, now: number): { start: number; end: number };
  // 6h, 24h: [now - span, now]; 7d: [startOfToday(now) - 6 วัน, now] เพื่อให้แท่งรายวันตรงกับวันจริง
  interface SeriesStats { min: number; avg: number; max: number }
  function seriesStats(avg: Bucket[], min: Bucket[], max: Bucket[]): SeriesStats | null; // null เมื่อไม่มีข้อมูล; avg เป็นค่าเฉลี่ยของช่องที่มีข้อมูล
  interface Span { start: number; end: number; worst: number; side: 'high' | 'low' }
  function outOfRange(min: Bucket[], max: Bucket[], range: [number, number], bucketMs: number): Span[];
  // ช่องที่ max > hi หรือ min < lo ต่อกันเป็นช่วงเดียว, end = เริ่มช่องสุดท้าย + bucketMs, worst = ค่าที่ไกลช่วงที่สุด
  function bucketEnergyWh(prevMax: number | null, min: number, max: number): number;
  // prevMax != null และ min >= prevMax -> max - prevMax (รวมพลังงานที่ข้ามรอยต่อช่อง) ไม่เช่นนั้น max - min (มีการรีเซ็ตในช่อง); ไม่ติดลบ
  interface EnergyBar { ts: number; pumpWh: number | null; chillerWh: number | null }
  function energyBars(start: number, end: number, bucketMs: number,
                      pump: { min: Bucket[]; max: Bucket[] }, chiller: { min: Bucket[]; max: Bucket[] }): EnergyBar[];
  // หนึ่งแท่งต่อช่องตั้งแต่ start ถึง end ช่องที่ไม่มีข้อมูลเป็น null
  function totalKwh(bars: EnergyBar[]): number | null;   // null เมื่อทุกแท่งเป็น null
  function costBaht(kwh: number, unitPrice: number): number; // ปัดเป็นบาทเต็ม
  function compareText(now: number | null, before: number | null): { text: string; level: 'ok' | 'warn' } | null;
  // "น้อยลง 6%" ok, "มากขึ้น 12%" warn, "เท่าเดิม" ok เมื่อต่างกันไม่ถึง 1%, null เมื่อไม่มีค่าใดค่าหนึ่งหรือ before เป็น 0
  function barLabel(ts: number, bucketMs: number): string; // รายวัน: "จ." "อ." … "อา."; รายชั่วโมง: "14:00"
  ```

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('7d window starts at midnight six days ago', ...);
test('seriesStats is null with no buckets and ignores missing buckets', ...);
test('an empty bucket is a gap, not zero', () => {
  // min/max มีช่อง 0 และ 2 ไม่มีช่อง 1 -> ไม่มีช่วงไหนนับว่าต่ำกว่าช่วง และ seriesStats.min ไม่ใช่ 0
});
test('outOfRange joins neighbouring buckets and reports the worst value', () =>
  expect(outOfRange(MIN, MAX, [24, 28], 3_600_000)).toEqual([{ start: T1, end: T3 + 3_600_000, worst: 29.3, side: 'high' }]));
test('energy across a counter reset is never negative', () => {
  expect(bucketEnergyWh(1200, 1210, 1300)).toBe(100);
  expect(bucketEnergyWh(1300, 0, 40)).toBe(40);
  expect(bucketEnergyWh(null, 500, 520)).toBe(20);
});
test('energyBars has one bar per bucket and null where the meter sent nothing', ...);
test('compareText says less, more or the same', ...);
test('barLabel uses Thai day names for daily bars and clock for hourly', ...);
```

- [ ] **Step 2: รันให้ล้ม** Run: `npm --prefix frontend-app test -- src/domain/history.test.ts` Expected: FAIL
- [ ] **Step 3: ทำ `history.ts`**
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): chart ranges, out-of-range spans and energy per bucket`

---

### Task 4: จอกราฟ ค1 คุณภาพน้ำ และ ค2 ไฟฟ้า

**Files:**
- Create: `frontend-app/src/pond/useCurrentPond.ts`, `frontend-app/src/screens/graph/GraphScreen.tsx`, `WaterGraph.tsx`, `PowerGraph.tsx`, `frontend-app/src/ui/BarChart.tsx`
- Modify: `frontend-app/src/ui/MiniChart.tsx`, `frontend-app/src/App.tsx` (route `/graph`, `/graph/power`), `frontend-app/src/screens/pond/sections.tsx` (การ์ดกราฟ 24 ชม. ของหน้าบ่อมีลิงก์ "ดูกราฟทั้งหมด" ไป `/graph`)
- Test: `frontend-app/src/screens/graph/graph.test.tsx`, `frontend-app/src/ui/ui.test.tsx`

**Interfaces:**
- Consumes: `aggHistory` (Task 1), Task 3 ทั้งหมด, `useDisplay().display.unitPrice` (Task 2), `choosePond`, `lastPond`, `usePonds`, `PondSwitch` (3a)
- Produces:
  - `useCurrentPond(): { pond: PondItem | null; ponds: PondItem[]; loading: boolean; error: boolean; retry(): void }` บ่อเดียวกับที่หน้าบ่อเลือก (`choosePond(ponds, lastPond())`) จอ ค และ ง ใช้ตัวนี้
  - `MiniChart` รับ prop ใหม่ `height?: number` (ค่าเริ่มต้น 120 เท่า 3a) และ `bandLabels?: [string, string]` (ป้ายขอบล่างและบนของแถบเขียว เช่น "24°" "28°")
  - `BarChart({ bars: EnergyBar[]; label: string })`: แท่งซ้อน Chiller (`--brand`) ใต้ ปั๊มน้ำ (`--gold`) ตามกระดาน แท่งที่เป็น null ไม่วาด มี `role="img"` และ `aria-label` บอกช่วงต่ำสุดถึงสูงสุด

**ค1 คุณภาพน้ำ (`/graph`):**
- หัว "กราฟ" และชื่อบ่อ ถ้ามีมากกว่า 1 บ่อ ชื่อบ่อเป็นปุ่มเปิด `PondSwitch`
- แถบเลือก "คุณภาพน้ำ" / "ไฟฟ้า" (`role="tablist"`) และชิปช่วงเวลา 3 ตัวจาก `RANGES` (`role="radiogroup"`) ค่าเริ่มต้น 24 ชม. จำช่วงที่เลือกใน `sessionStorage` key `fp.range`
- **อุณหภูมิ:** ขอ AVG, MIN, MAX ของ `pt100_temp_c` และ `water_temp_c` ใช้ `pt100_temp_c` ถ้ามีข้อมูลในช่วง ไม่เช่นนั้นใช้ `water_temp_c` (เลือกแบบเดียวกับเกจของ 3a)
- **ค่า pH:** AVG, MIN, MAX ของ `water_ph`
- **การ์ดของแต่ละค่า:** หัวข้อพร้อม Tag: "ปกติตลอด <label>" (ok) หรือ "ออกนอกช่วง <n> ครั้ง" (warn) หรือ "ยังไม่มีข้อมูลช่วงนี้" (off) เส้นกราฟจาก AVG (`gapMs` = 2 × `bucketMs`), แถบเขียวจากช่วงปกติของเกจ (`derivePond` ของ snapshot ล่าสุด) พร้อมป้าย "ยังไม่ได้ตั้ง" ถ้า `rangeSet` เป็น false และแถว ต่ำสุด / เฉลี่ย / สูงสุด จาก `seriesStats` (ไม่มีข้อมูลแสดง "–")
- **"ช่วงที่ออกนอกช่วงปกติ":** แต่ละ `Span` เป็นแถว "<สูงกว่า | ต่ำกว่า>ปกติ · <worst>" และ "<clockText(start)> – <clockText(end)>" (ช่วง 7 วันใส่ชื่อวันนำหน้า) ถ้าไม่มี แสดงโน้ต ok "<label> นี้ไม่มีช่วงไหนออกนอกช่วงปกติ"

**ค2 ไฟฟ้า (`/graph/power`):**
- ขอ MIN และ MAX ของ `pump_energy_wh` และ `chiller_energy_wh` ด้วยช่อง `energyBucketMs` ทั้งช่วงนี้และช่วงก่อนหน้าที่ยาวเท่ากัน (เพื่อ "เทียบ <label> ก่อน")
- การ์ดคู่ "ไฟที่ใช้ <label>" (kWh ทศนิยม 1 ตำแหน่ง) และ "ค่าไฟประมาณ" (บาท)
- การ์ด "ไฟที่ใช้<รายวัน | รายชั่วโมง>" พร้อม `BarChart` แกนจาก `barLabel` และคำอธิบายสี "Chiller <kWh>" "ปั๊มน้ำ <kWh>"
- แถว "ใช้มากที่สุด", "ใช้น้อยที่สุด" (ป้ายของแท่งและ kWh ข้ามแท่ง null) และ "เทียบ <label> ก่อน" จาก `compareText` (ซ่อนเมื่อเป็น null)
- บรรทัดท้าย "ค่าไฟคิดจาก <unitPrice ทศนิยม 2 ตำแหน่ง> บาทต่อหน่วย แก้ได้ที่ ตั้งค่า › ค่าไฟต่อหน่วย ตัวเลขเป็นค่าประมาณ อาจไม่ตรงกับบิลการไฟฟ้า"
- ไม่มีข้อมูลมิเตอร์ในช่วงเลย: แทนการ์ดทั้งหมดด้วย "ยังไม่มีข้อมูลไฟฟ้าช่วงนี้ ตรวจว่ามิเตอร์ไฟต่ออยู่" (บอร์ดบน bench ไม่มีมิเตอร์)

**โหลด:** ใช้ TanStack Query ต่อ `[deviceId, range, kind]`, `staleTime` 60 วินาที ระหว่างโหลดแสดง "กำลังโหลดกราฟ…" โหลดไม่สำเร็จแสดง `LoadError` "โหลดกราฟไม่สำเร็จ" ห้ามแสดงว่าไม่มีข้อมูล

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('water graph asks for average, min and max with the range bucket', ...); // fakeTb.aggCalls มี AVG/MIN/MAX interval 900000 สำหรับ 24h
test('water graph uses the PT100 when it has data and the pH head otherwise', ...);
test('a range with no spans says normal all through', ...);       // "ปกติตลอด 24 ชม."
test('spans are listed with their worst value and times', ...);
test('graph with a gap draws a dashed line', ...);                // มี path ที่ stroke-dasharray
test('power graph shows kWh, cost from the unit price and the comparison', ...);
test('power graph with no meter data says so instead of zero', ...); // ไม่มี "0.0" kWh
test('a load error is not shown as no data', ...);
test('choosing a range is kept while the app is open', ...);
test('graph screens have no axe violations at 360 px', ...);
// ui.test.tsx
test('BarChart skips null bars and names its range', ...);
```

- [ ] **Step 2: รันให้ล้ม** Run: `npm --prefix frontend-app test -- src/screens/graph src/ui/ui.test.tsx` Expected: FAIL
- [ ] **Step 3: ทำจอ** ใช้ markup ของกระดาน (`seg`, `chips`, `chip2`, `chart`, `axis`, `kv`, `note`) และย้ายแท็บกราฟออกจาก `NotYet`
- [ ] **Step 4: รันทั้งชุด** Run: `npm --prefix frontend-app test` Expected: PASS
- [ ] **Step 5: Commit** `feat(app): water quality and power graphs over 6 h, 24 h and 7 days`

---

### Task 5: แจ้งเตือน ค3 ค4 ค5 และการรับทราบ

**Files:**
- Create: `frontend-app/src/domain/alerts.ts`, `frontend-app/src/alerts/useAlerts.ts`, `frontend-app/src/alerts/ack.ts`, `frontend-app/src/screens/alerts/AlertsScreen.tsx`, `AlertDetailScreen.tsx`
- Modify: `frontend-app/src/App.tsx` (route `/alerts`, `/alerts/:alarmId`), `frontend-app/src/ui/BottomNav.tsx` (ทุกจอส่ง badge จาก `useAlerts`), `frontend-app/src/domain/errors.ts`
- Test: `frontend-app/src/domain/alerts.test.ts`, `frontend-app/src/alerts/ack.test.ts`, `frontend-app/src/screens/alerts/alerts.test.tsx`

**Interfaces:**
- Consumes: `activeAlarms`, `clearedAlarms`, `ackAlarm`, `rpc`, `snapshot` (Task 1 และ 3a), `usePonds`, `shopContact`, route ข10 `/pond/:id/working/unlock` (3a)
- Produces:
  ```ts
  const DRY_RUN_ALARM_TYPE = 'rule_65001';
  interface AlertView { id: string; deviceId: string; pondName: string; level: 'bad' | 'warn' | 'info';
                        title: string; sub: string; acked: boolean; canAck: boolean; isDryRun: boolean;
                        graph: 'water' | null; since: number }
  function alertView(a: TbAlarm, pondName: string): AlertView;
  // level: CRITICAL -> bad, MAJOR/MINOR/WARNING -> warn, อื่นๆ -> info
  // title: details.name ?? "เรื่องจากบอร์ด (<type>)"; dry-run ใช้ "ปั๊มน้ำถูกล็อก"
  // sub: "<pond> · <valueText> · ตั้งแต่ <clockText(since)>" (ไม่มี valueText ก็ตัดส่วนนั้น)
  // valueText: signal อุณหภูมิ -> "29.3°", water_ph -> "pH 6.8", อื่นๆ ไม่มี
  // canAck: false สำหรับ dry-run (การรับทราบคือการปลดล็อก ต้องไปทาง ข10) และเมื่อรับทราบแล้ว
  // graph: 'water' เมื่อ signal เป็น pt100_temp_c, water_temp_c หรือ water_ph
  function historyRow(a: TbAlarm, pondName: string, now: number): { title: string; sub: string; when: string };
  // title: ชื่อ alarm และค่า; sub: "<pond> · กลับมาปกติ <clockText(clearTs)>"; when: "วันนี้" "เมื่อวาน" หรือ "20 พ.ย."
  function useAlerts(): { active: AlertView[]; history: ReturnType<typeof historyRow>[]; unacked: number;
                          loading: boolean; error: boolean; refetch(): void };
  // ทุกบ่อในบัญชี โหลดใหม่ทุก 30 วินาที; active เรียง bad ก่อน แล้วใหม่ก่อน
  type AckOutcome = { ok: true } | { ok: false; error: string };
  function ackAlert(tb: TbClient, alarm: TbAlarm): Promise<AckOutcome>;
  ```
- **ลำดับการรับทราบ:** ส่ง `alarms.ack {id: ruleId}` ไปที่บอร์ดก่อน ถ้า `ok` หรือ error เป็น `not_found` (บอร์ดไม่มีเรื่องนี้แล้ว) จึงเรียก `ackAlarm` ของ ThingsBoard ถ้าบอร์ดตอบอย่างอื่นให้หยุดและคืน error นั้น ไม่รับทราบที่ ThingsBoard ฝ่ายเดียว ส่งครั้งเดียว ไม่ส่งซ้ำเอง

**ค3 แจ้งเตือน (`/alerts`):**
- หัว "แจ้งเตือน" และ "ทุกบ่อในบัญชี"
- "ต้องจัดการ" พร้อมจำนวนเรื่อง ใช้ class `.al` ของ `fp.css` ให้รายการใหม่เลื่อนลงมา (หยุดเมื่อไม่ให้ขยับ)
  - `bad`: การ์ดขอบแดง ไอคอน alert, ปุ่มแดง "ดูวิธีแก้" ไป ค4
  - `warn`: การ์ดพื้น `warn-bg` ปุ่ม "รับทราบ" (เมื่อ `canAck` และบ่อ `active`) และ "ดูกราฟ" (เมื่อ `graph` เป็น `water`) ที่รับทราบแล้วแสดง Tag "รับทราบแล้ว" แทนปุ่ม
  - กด "รับทราบ" แล้วปุ่มเขียน "กำลังส่ง…" จนได้คำตอบ ล้มแสดงข้อความจาก `explainError` ใต้การ์ด
- "ก่อนหน้า" และ "30 วันล่าสุด": แถวจาก `historyRow` ไอคอน check บนพื้นเขียว
- โหลดไม่สำเร็จแสดง `LoadError` "โหลดแจ้งเตือนไม่สำเร็จ"

**ค4 รายละเอียด (`/alerts/:alarmId`):**
- hero `role="alert"` (เฉพาะ `bad`) หัวเรื่อง "ยังไม่แก้" หรือ "รับทราบแล้ว" และ "<pond> · ตั้งแต่ <clockText> (<agoText>)"
- **dry-run:** "เกิดอะไรขึ้น": "ระบบไม่เห็นน้ำไหลผ่านปั๊ม จึงตัดปั๊มกันมอเตอร์ไหม้ แล้วลองเปิดใหม่เองจนครบจำนวนครั้งที่ตั้งไว้ น้ำก็ยังไม่ไหล เลยล็อกปั๊มไว้จนกว่าจะมีคนมาดู" "ต้องทำอะไร": สองขั้นตอนเดียวกับ ข2 ของ 3a ปุ่มเต้น "ปลดล็อกและเปิดปั๊ม" ไป `/pond/<deviceId>/working/unlock` และปุ่ม "โทรหาช่าง" (เมื่อมีเบอร์) บรรทัดท้าย "ถ้าปลดล็อกแล้วน้ำยังไม่ไหล ระบบจะตัดปั๊มอีกครั้ง ปั๊มไม่เสียหาย ลองตรวจใหม่หรือโทรหาช่าง"
- **เรื่องอื่น:** "เกิดอะไรขึ้น": "<title> ค่าที่บอร์ดเห็น <valueText> ตั้งแต่ <clockText>" ปุ่ม "รับทราบ", "ดูกราฟ", "ดูหน้าบ่อ" และ "โทรหาช่าง" ตามเงื่อนไขเดียวกับ ค3
- alarm ที่หาไม่เจอแล้ว (ถูก clear ไประหว่างเปิด) แสดง "เรื่องนี้กลับมาปกติแล้ว" และปุ่ม "กลับไปแจ้งเตือน"

**ค5 ไม่มีเรื่องค้าง:** เมื่อ `active` ว่าง แสดงไอคอน check วงใหญ่ "ไม่มีเรื่องค้าง" และ "ทุกบ่อปกติดี ถ้ามีเรื่องที่ต้องดู จะขึ้นที่นี่และที่หน้าบ่อ" ปุ่มรอง "ดูประวัติ 30 วัน" เปิดส่วน "ก่อนหน้า" ใต้ปุ่ม

**badge:** แท็บแจ้งเตือนในทุกจอแสดง `unacked` ของทุกบ่อ ส่วนกระดิ่งบนหัวหน้าบ่อของ 3a ยังนับเฉพาะบ่อนั้น และกดแล้วไป `/alerts`

**error code ที่เพิ่ม:** `unavailable`: "บอร์ดยังไม่พร้อม ลองใหม่อีกครั้งในอีกสักครู่" (`retry_later`)

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test.each(SEVERITY_ROWS)('alertView maps %s to %s', ...);
test('the dry-run alarm cannot be acknowledged from the list', ...);
test('valueText shows degrees for temperature and pH for pH only', ...);
test('ack goes to the board first, then ThingsBoard', async () => {
  await ackAlert(tb, ALARM_RULE_3);
  expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'alarms.ack', params: { id: 3 } }]);
  expect(tb.acked).toEqual(['a3']);
});
test('board not_found still acks on ThingsBoard', ...);
test('a board error stops the ack and ThingsBoard is not touched', ...); // no_reply -> acked ว่าง, rpcCalls.length 1
test('alerts list shows bad first, then warnings, with the right buttons', ...);
test('ack button is disabled while the pond is offline', ...);
test('detail of the dry-run alarm offers unlock and leads to the working screen', ...);
test('no active alarms shows the empty screen and the history on demand', ...);
test('the alerts tab badge counts unacknowledged alarms of every pond', ...);
test('alert screens have no axe violations', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำโมดูลและจอ** ย้ายแท็บแจ้งเตือนออกจาก `NotYet`
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): alerts across ponds with acknowledgement on the board and ThingsBoard`

---

### Task 6: หน้าตั้งค่า ง1, การแสดงผล ง6, ค่าไฟต่อหน่วย และเปลี่ยนรหัสผ่าน

**Files:**
- Create: `frontend-app/src/domain/settingsText.ts`, `frontend-app/src/screens/settings/SettingsScreen.tsx`, `DisplayScreen.tsx`, `UnitPriceSheet.tsx`, `PasswordSheet.tsx`, `frontend-app/src/ui/Stepper.tsx`, `frontend-app/src/ui/Switch.tsx`, `frontend-app/src/ui/Segmented.tsx`
- Modify: `frontend-app/src/App.tsx` (route `/settings`, `/settings/display`), ลบ `frontend-app/src/screens/NotYet.tsx` เมื่อไม่มีใครใช้แล้ว
- Test: `frontend-app/src/domain/settingsText.test.ts`, `frontend-app/src/screens/settings/settings.test.tsx`, `frontend-app/src/ui/ui.test.tsx`

**Interfaces:**
- Consumes: `useCurrentPond` (Task 4), `useDisplay` (Task 2), `changePassword`, `passwordPolicy`, `shopContact` (Task 1 และ 3a), `useSession`, `roleOf`, `derivePond`, `usePond`
- Produces:
  ```ts
  // src/domain/settingsText.ts (Task 7 และ 9 ใช้ต่อ)
  function durationText(sec: number): string;  // 20 -> "20 วินาที", 90 -> "1 นาที 30 วินาที", 1800 -> "30 นาที", 5400 -> "1 ชม. 30 นาที", 14400 -> "4 ชม."
  function signalWord(dbm: number | null): { word: string; level: 'ok' | 'warn' | 'off' };
  // null หรือ 0 -> "ไม่ได้ต่อ" off; >= -60 -> "สัญญาณดี" ok; >= -70 -> "สัญญาณพอใช้" ok; น้อยกว่า -> "สัญญาณอ่อน" warn
  ```
  - `Stepper({ label: string; value: number; text: string; onStep(dir: -1 | 1): void; min: boolean; max: boolean })`: ปุ่ม − และ + ขนาด 48px มี `aria-label` "ลด<label>" "เพิ่ม<label>" ปุ่มที่ชนขอบกดไม่ได้ ค่ากลางมี `aria-live="polite"`
  - `Switch({ label: string; checked: boolean; onChange(v: boolean): void; disabled?: boolean })`: `role="switch"`
  - `Segmented<T>({ label: string; value: T; options: Array<{ value: T; text: string }>; onChange(v: T): void })`: `role="radiogroup"`
  - route ที่ Task 7–9 เติม: `/settings/pump`, `/settings/safe`, `/settings/guard`, `/settings/wifi`

**ง1 ตั้งค่า (`/settings`)** หัว "ตั้งค่า" และชื่อบ่อ กลุ่มเรียงตามกระดาน:
- **บ่อนี้:** "ช่วงปลอดภัยและการแจ้งเตือน" พร้อมบรรทัดรอง "น้ำ <lo>–<hi>° · pH <lo>–<hi>" จากช่วงของเกจ (ไป ง3)
- **อุปกรณ์:** "ตั้งเวลาปั๊มน้ำ" บรรทัดรอง "เปิด <durationText> · พัก <durationText>" ของชุดที่ใช้อยู่ (ไป ง2), "ความเย็น" บรรทัดรอง "อัตโนมัติ" หรือ "ปิดไว้" (ไปจอ ข9 ของ 3a), "กันปั๊มเดินแห้ง" บรรทัดรอง "เปิดอยู่ · ตั้งโดยช่าง" หรือ "ปิดอยู่ · ติดต่อช่าง" พร้อมไอคอนกุญแจ (ไป ง4)
- **บอร์ดที่บ่อ:** "Wi‑Fi ของบอร์ด" บรรทัดรอง "<ssid> · <signalWord>" (ไป ง5) และแถวอ่านอย่างเดียว "รุ่นของบอร์ด" ค่า `tb_link.fw_version` พร้อมบรรทัดรอง "ช่างเป็นคนอัปเดต"
- **แอป:** "การแสดงผล" บรรทัดรอง "ธีม<สว่าง | มืด | ตามมือถือ> · ตัวอักษร<ปกติ | ใหญ่ | ใหญ่มาก>" (ไป ง6) และ "ค่าไฟต่อหน่วย" ค่า "<unitPrice> บาท" เปิด `UnitPriceSheet` (Stepper ทีละ 0.25 บาท ช่วง 1.00–15.00)
- **ช่างประจำบ่อ:** ชื่อร้านและเบอร์จาก `shopContact` ปุ่ม "โทร" เป็นลิงก์ `tel:` ถ้าไม่มีทั้งสองค่า ซ่อนทั้งกลุ่ม (ร้านกรอกในแผน 3c)
- **บัญชี:** อีเมล บรรทัดรอง "<เจ้าของบ่อ | เจ้าของร้าน | ช่าง> · <n> บ่อ", "เปลี่ยนรหัสผ่าน" เปิด `PasswordSheet` และ "ออกจากระบบ" สีแดง (ปุ่มเดิมของ 3a)
- บ่อที่ยังไม่ได้ค่าจากบอร์ดแสดงบรรทัดรอง "ยังไม่ได้ค่าจากบอร์ด" แทนตัวเลข

**ง6 การแสดงผล (`/settings/display`):** `Segmented` ธีม "สว่าง" "มืด" "ตามมือถือ" พร้อมคำอธิบาย "มีผลเฉพาะในแอป หน้าเข้าสู่ระบบใช้หน้าตาเดียวเสมอ", ขนาดตัวอักษร "ปกติ" "ใหญ่" "ใหญ่มาก" พร้อมการ์ดตัวอย่างที่ใช้ `StatusHero` จริงของบ่อปัจจุบัน, `Switch` "ให้ภาพขยับ" (บรรทัดรอง "ปิดได้ถ้าเวียนหัว หรืออยากประหยัดแบตเตอรี่") และ "สั่นเมื่อกดปุ่มสำคัญ" (บรรทัดรอง "เช่น หยุดปั๊ม หรือปลดล็อกปั๊ม") ทุกตัวบันทึกทันทีผ่าน `useDisplay().save`

**`PasswordSheet`:** ช่อง "รหัสผ่านตอนนี้", "รหัสผ่านใหม่", "รหัสผ่านใหม่อีกครั้ง" ตรวจตอนกดปุ่ม "เปลี่ยนรหัสผ่าน": ความยาวขั้นต่ำจาก `passwordPolicy()` ("รหัสผ่านใหม่ต้องยาวอย่างน้อย <n> ตัว") และสองช่องตรงกัน ("รหัสผ่านใหม่สองช่องไม่ตรงกัน") ผล: `ok` ปิดแผ่นและ toast "เปลี่ยนรหัสผ่านแล้ว", `wrong_current` "รหัสผ่านตอนนี้ไม่ถูกต้อง", `rejected` "ระบบไม่รับรหัสผ่านใหม่นี้ ลองรหัสที่ยาวขึ้นหรือต่างจากเดิม", `network` "ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง"

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test.each([[20, '20 วินาที'], [90, '1 นาที 30 วินาที'], [1800, '30 นาที'], [5400, '1 ชม. 30 นาที'], [14400, '4 ชม.']])
  ('durationText(%i) is %s', (s, want) => expect(durationText(s)).toBe(want));
test.each([[null, 'ไม่ได้ต่อ'], [0, 'ไม่ได้ต่อ'], [-55, 'สัญญาณดี'], [-65, 'สัญญาณพอใช้'], [-80, 'สัญญาณอ่อน']])
  ('signalWord(%s) is %s', (d, want) => expect(signalWord(d).word).toBe(want));
test('settings lists the groups of the board in order, without the rows this round cannot do', ...);
// ไม่มี "ชื่อและรูปบ่อ", "การแจ้งเตือนบนมือถือ", "ล่าสุดแล้ว"
test('rows show the board values and say so when they have not arrived', ...);
test('the shop group hides when there is no shop name or phone', ...);
test('display choices save to user settings and apply at once', ...);
test('unit price stays between 1 and 15 baht in 0.25 steps', ...);
test('password sheet checks length and match only when pressing the button', ...);
test('a wrong current password says so and keeps the sheet open', ...);
test('settings screens have no axe violations at 360 px', ...);
// ui.test.tsx
test('Stepper buttons are 48 px, named, and disabled at the ends', ...);
test('Switch and Segmented expose their roles and checked state', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำจอ** ใช้ markup ของกระดาน (`gl`, `list`, `row`, `ri`, `rt`, `rv`, `lock`, `fld`, `stepper`, `seg`, `sw`, `sticky`)
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): settings home, display settings, unit price and password change`

---

### Task 7: ตั้งเวลาปั๊มน้ำ ง2

**Files:**
- Create: `frontend-app/src/domain/pumpForm.ts`, `frontend-app/src/settings/useBoardSave.ts`, `frontend-app/src/screens/settings/PumpTimerScreen.tsx`
- Modify: `frontend-app/src/domain/errors.ts`, `frontend-app/src/App.tsx`
- Test: `frontend-app/src/domain/pumpForm.test.ts`, `frontend-app/src/settings/useBoardSave.test.tsx`, `frontend-app/src/screens/settings/pumpTimer.test.tsx`

**Interfaces:**
- Consumes: `usePond`, `TbClient.rpc`, `explainError`, `Stepper`, `Switch`, `Segmented`, `durationText` (Task 6)
- Produces:
  ```ts
  const DURATION_LADDER: number[]; // [5,10,15,20,30,45,60,120,180,300,600,900,1200,1800,2700,3600,5400,7200,10800,14400,21600,28800,43200,86400]
  function stepDuration(sec: number, dir: -1 | 1): number;  // ค่าถัดไปบนบันได ค่าที่ไม่อยู่บนบันไดไปขั้นที่ใกล้ที่สุดในทิศนั้น ไม่เกิน 5..86400
  interface PumpForm { set1On: number; set1Off: number; set1Start: 'on' | 'off'; set2On: number; set2Off: number;
                       set2Start: 'on' | 'off'; washOn: number | null; washOff: number | null; autoStart: boolean }
  function pumpFormFrom(cfg: unknown): PumpForm | null; // null เมื่อ key ที่ต้องมีขาดหรือผิดชนิด
  function pumpConfigRequest(cfg: Record<string, unknown>, form: PumpForm): Record<string, unknown>;
  // ส่งเฉพาะ: water_set1_on/off, water_set2_on/off, water_set1_start_phase, water_set2_start_phase, water_auto_start,
  // relay1_polarity (ค่าเดิมจาก cfg), wash_on, wash_off, wash_auto_start (= autoStart) เมื่อ cfg มี wash,
  // wash_start_phase และ min_dwell_sec (ค่าเดิมจาก cfg ถ้ามี) — ห้ามมี key อ่านอย่างเดียวและ alias
  function useBoardSave(deviceId: string): { save(method: string, params: object): Promise<RpcResult>;
                                             busy: boolean; error: string | null; done: boolean };
  // ส่งครั้งเดียวต่อการกด ระหว่าง busy คืน promise เดิม ไม่ส่งซ้ำเอง; error เป็นข้อความ "ยังไม่ได้บันทึก " + explainError(code).text
  ```
- `useBoardSave` เป็นทางเดียวที่จอตั้งค่า (Task 7–9) ใช้ส่งคำสั่งที่เปลี่ยนค่าบอร์ด

**จอ (`/settings/pump`):**
- หัว "ตั้งเวลาปั๊มน้ำ" ปุ่มกลับไป `/settings` และคำอธิบาย "ปั๊มเปิดแล้วพักสลับกันไปเรื่อยๆ บอร์ดเลือกชุดเวลาเองตามระดับน้ำที่ลูกลอยวัดได้"
- การ์ด "ชุดเวลา 1" บรรทัดรอง "ใช้ตอนลูกลอยอยู่ล่าง" และ "ชุดเวลา 2" "ใช้ตอนลูกลอยยกขึ้น" (spec 14 ข้อ 1) ชุดที่ตรงกับ `pump_active_set` ต่อท้าย " · ใช้อยู่ตอนนี้" แต่ละชุดมี Stepper "เปิด" "พัก" และ `Segmented` "เริ่มรอบด้วย" "เปิดปั๊ม" / "พักก่อน"
- การ์ด "ล้างกรอง" (เมื่อ cfg มี `wash_on`): Stepper "ล้างนาน" และ "เว้นระหว่างรอบ"
- `Switch` "เริ่มทำงานเองเมื่อไฟกลับมา" บรรทัดรอง "ไฟดับแล้วกลับมา ปั๊มและล้างกรองเริ่มรอบใหม่เอง"
- บรรทัด "ตั้งได้ตั้งแต่ 5 วินาทีถึง 24 ชั่วโมง ถ้าเปิดสั้นเกินไป น้ำอาจหมุนเวียนไม่พอ"
- แถบล่าง: ปุ่ม "บันทึก" กดได้เมื่อมีค่าเปลี่ยน และบรรทัด "บอร์ดใช้ค่าใหม่ทันทีหลังบันทึก"
- ได้ `ok` แล้วค่าตั้งต้นของฟอร์มเป็นค่าจากคำตอบของบอร์ด (คำตอบมี key ของ `pump.config.get`) ระหว่างแก้ ถ้า `cfg_pump` ใหม่มาถึง ฟอร์มไม่ทับค่าที่ผู้ใช้แก้อยู่

**error code ที่เพิ่ม:**

| code | ข้อความ | action |
|---|---|---|
| `duration_out_of_range` | เวลาต้องอยู่ระหว่าง 5 วินาทีถึง 24 ชั่วโมง | null |
| `invalid_start_phase` | บอร์ดนี้เริ่มรอบด้วยแบบที่เลือกไม่ได้ | null |
| `read_only_field`, `missing_or_invalid_field`, `invalid_type`, `missing_field`, `min_dwell_out_of_range`, `invalid_relay_polarity` | แอปส่งค่าที่บอร์ดไม่รับ แจ้งช่าง | call_shop |
| `settings_save_failed`, `settings_apply_failed`, `settings_load_failed`, `storage_failed` | บอร์ดบันทึกค่าไม่สำเร็จ ลองใหม่อีกครั้ง | retry_later |

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test.each([[20, 1, 30], [20, -1, 15], [1800, 1, 2700], [100, 1, 120], [100, -1, 60], [86400, 1, 86400], [5, -1, 5]])
  ('stepDuration(%i, %i) is %i', (s, d, want) => expect(stepDuration(s, d)).toBe(want));
test('no cfg_pump means no save', ...);                  // pumpFormFrom(undefined) null และจอแสดง "ยังไม่ได้ค่าจากบอร์ด" ปุ่มกดไม่ได้
test('the request carries the stored polarity', () =>
  expect(pumpConfigRequest({ ...CFG, relay1_polarity: 'active_high' }, FORM).relay1_polarity).toBe('active_high'));
test('the request has no read-only keys and fits in 511 bytes', ...);
test('double tap on save sends one rpc', ...);
test('ok resets the form to the board reply; an error says not saved with the reason', ...);
test('a new cfg_pump while editing does not overwrite the edits', ...);
test('save is disabled while the pond is offline', ...);
test('pump timer screen has no axe violations', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `pumpForm.ts`, `useBoardSave.ts` และจอ**
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): pump and wash timer settings saved to the board`

---

### Task 8: ช่วงปลอดภัยและการแจ้งเตือน ง3

**Files:**
- Create: `frontend-app/src/domain/rules.ts`, `frontend-app/src/screens/settings/SafeRangeScreen.tsx`
- Modify: `frontend-app/src/domain/pond.ts` (`rangeOf` ตาม ruling 12 และอุณหภูมิ), `frontend-app/src/domain/errors.ts`, `frontend-app/src/App.tsx`
- Test: `frontend-app/src/domain/rules.test.ts`, `frontend-app/src/domain/pond.test.ts`, `frontend-app/src/screens/settings/safeRange.test.tsx`

**Interfaces:**
- Consumes: `useBoardSave`, `Stepper`, `Switch` (Task 6–7), `usePond`
- Produces:
  ```ts
  interface AlarmRule { id?: number; name: string; enabled: boolean; signal: string; condition: string;
                        lo?: number; hi?: number; threshold?: number; hysteresis?: number; delay_sec?: number;
                        severity: string; latch?: boolean; gate?: { signal: string; when: boolean } | null }
  function rulesFrom(attr: unknown): AlarmRule[] | null;          // null เมื่อยังไม่มี attribute
  function findRangeRule(rules: AlarmRule[], kind: 'temp' | 'ph'): AlarmRule | null;
  // temp: กฎ outside ของ pt100_temp_c ก่อน แล้วค่อย water_temp_c; ph: outside ของ water_ph
  interface RangeForm { temp: [number, number]; ph: [number, number]; alert: boolean }
  const RANGE_LIMITS: { temp: { min: 15; max: 35; step: 0.5; gap: 1 }; ph: { min: 5; max: 10; step: 0.1; gap: 0.2 } };
  const DEFAULT_RANGES: { temp: [24, 28]; ph: [7.0, 8.2] };
  function rangeFormFrom(rules: AlarmRule[]): RangeForm;   // กฎที่ไม่มีใช้ DEFAULT_RANGES; alert = มีกฎที่เปิดอยู่อย่างน้อยหนึ่งกฎ
  function stepRange(r: [number, number], end: 0 | 1, dir: -1 | 1, kind: 'temp' | 'ph'): [number, number];
  // ขยับทีละ step ไม่เกินขอบ และ lo กับ hi ห่างกันอย่างน้อย gap ปัดทศนิยมให้ตรง step
  function rangeRuleRequests(rules: AlarmRule[], form: RangeForm, changed: { temp: boolean; ph: boolean }): AlarmRule[];
  // แต่ละค่าที่เปลี่ยน: มีกฎเดิม -> กฎเดิมทั้งก้อน แก้ lo, hi, enabled = form.alert, delay_sec 300
  // ไม่มีกฎ -> กฎใหม่ไม่มี id: temp {name:'อุณหภูมิน้ำผิดช่วง', signal:'pt100_temp_c'}, ph {name:'pH ผิดช่วง', signal:'water_ph'},
  //            condition 'outside', severity 'warning', hysteresis temp 0.3 / ph 0.1, delay_sec 300, latch false, enabled = form.alert
  // สวิตช์ alert เปลี่ยนอย่างเดียวก็ส่งทั้งสองกฎที่มีอยู่
  ```
- **`rangeOf` ใน `pond.ts`:** อ่านกฎ `outside` ทั้งที่ `enabled` เป็น true และ false (ruling 12) ถ้ามีหลายกฎให้กฎที่เปิดอยู่ชนะ อุณหภูมิใช้กฎของ `pt100_temp_c` ก่อนแล้วค่อย `water_temp_c` ไม่ว่าเกจจะแสดงค่าจากหัวไหน แก้ test ของ 3a ที่อ้างพฤติกรรมเดิมและจดเป็น ruling

**จอ (`/settings/safe`):**
- หัว "ช่วงปลอดภัยและการแจ้งเตือน" คำอธิบาย "ค่าที่อยู่ในช่วงนี้ถือว่าปลอดภัย ออกนอกช่วงนานเกิน 5 นาที แอปขึ้นเตือนที่หน้าบ่อและหน้าแจ้งเตือน และแถบเขียวในกราฟใช้ช่วงนี้"
- การ์ด "อุณหภูมิน้ำ" มีแถบตัวอย่างช่วงบนสเกล 20–32 และ Stepper "ต่ำสุด" "สูงสุด" (หน่วย °C ทศนิยม 1 ตำแหน่ง) การ์ด "ค่า pH" Stepper คู่เดียวกัน และปุ่มรอง "ใช้ค่าเริ่มต้น (24–28° · pH 7.0–8.2)"
- "แจ้งเตือนเมื่อ": `Switch` "ค่าออกนอกช่วงปลอดภัย" บรรทัดรอง "ต้องนานเกิน 5 นาที กันเตือนพร่ำเพรื่อ" และแถวล็อก "ปั๊มถูกตัดหรือถูกล็อก" "เปิดไว้เสมอ เพื่อความปลอดภัยของปลา" ป้าย "เปิดตลอด"
- ปุ่ม "บันทึก" ส่ง `alarms.rules.set` ทีละกฎตามลำดับ temp แล้ว ph ผ่าน `useBoardSave` ถ้ากฎแรกล้มไม่ส่งกฎที่สอง ถ้ากฎแรกผ่านแต่กฎที่สองล้ม แสดง "บันทึกอุณหภูมิแล้ว แต่ยังไม่ได้บันทึก pH " + ข้อความ error
- `alarm_rules` ยังไม่มา แสดง "ยังไม่ได้ค่าจากบอร์ด" ปุ่มบันทึกกดไม่ได้

**error code ที่เพิ่ม:** `rules_full`: "บอร์ดเก็บกฎแจ้งเตือนได้เต็มแล้ว แจ้งช่างให้ลบกฎที่ไม่ใช้" (`call_shop`)

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('findRangeRule prefers the PT100 rule for temperature', ...);
test('stepRange keeps lo below hi by the gap and inside the limits', () => {
  expect(stepRange([24, 25], 0, 1, 'temp')).toEqual([24, 25]);
  expect(stepRange([7.0, 8.2], 1, 1, 'ph')).toEqual([7.0, 8.3]);
});
test('a missing temperature rule is created without an id', ...);
test('an existing rule keeps its id, name, severity and gate and gets the new range', ...);
test('only changed values are sent, and the alert switch sends both rules', ...);
test('each rule request fits in 767 bytes', ...);
test('the gauge range comes from a disabled outside rule too', ...);   // pond.test.ts
test('the temperature range comes from the PT100 rule while the pH head shows the value', ...);
test('second rule failing says the first was saved', ...);
test('no alarm_rules means no save', ...);
test('safe range screen has no axe violations', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `rules.ts`, แก้ `rangeOf` และทำจอ**
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): safe ranges and range alerts saved as board alarm rules`

---

### Task 9: กันปั๊มเดินแห้ง ง4 (อ่านอย่างเดียว) และ Wi‑Fi ของบอร์ด ง5

**Files:**
- Create: `frontend-app/src/domain/wifi.ts`, `frontend-app/src/screens/settings/GuardScreen.tsx`, `WifiScreen.tsx`
- Modify: `frontend-app/src/domain/errors.ts`, `frontend-app/src/App.tsx`
- Test: `frontend-app/src/domain/wifi.test.ts`, `frontend-app/src/screens/settings/guardWifi.test.tsx`

**Interfaces:**
- Consumes: `usePond`, `useBoardSave` (Task 7), `alarmCountSince` (3a), `durationText`, `signalWord` (Task 6), tile กันปั๊มเดินแห้งของ `derivePond` (3a)
- Produces:
  ```ts
  interface WifiInfo { ssid: string | null; ip: string | null; auto: boolean; profiles: Array<{ ssid: string; connected: boolean }> }
  function wifiFrom(attr: unknown): WifiInfo | null;
  type SwitchState = { phase: 'restarting' | 'joined' | 'rolled_back' | 'unknown'; target: string; previous: string | null };
  function wifiSwitchState(target: string, previous: string | null, sentAt: number, now: number,
                           active: boolean, activeTs: number, ssid: string | null, ssidTs: number): SwitchState;
  // joined: ssid === target และ ssidTs > sentAt; rolled_back: ssidTs > sentAt, ssid ไม่ใช่ target และบอร์ดกลับมา active หลัง sentAt;
  // unknown: เกิน 5 นาทีหลัง sentAt โดยยังไม่ joined หรือ rolled_back; อื่นๆ restarting
  ```

**ง4 กันปั๊มเดินแห้ง (`/settings/guard`) อ่านอย่างเดียว:**
- การ์ดสถานะ: ไอคอน คำ และบรรทัดรองจาก tile กันปั๊มเดินแห้ง และ "ถ้าน้ำไม่ไหลผ่านปั๊ม ระบบตัดปั๊มทันที เพราะปั๊มที่หมุนโดยไม่มีน้ำจะร้อนจนไหม้ได้ภายในไม่กี่นาที"
- โน้ตกุญแจ "ค่าเหล่านี้ช่างตั้งให้เหมาะกับปั๊มและท่อของบ่อคุณ ถ้าคิดว่าควรเปลี่ยน โทรหาช่างประจำบ่อ"
- "ค่าที่ตั้งไว้" ป้าย "ตั้งโดยช่าง" จาก `cfg_protection.pump`: "รอน้ำขึ้นหลังเปิดปั๊ม" `prime_sec`, "ตัดปั๊มเมื่อไม่มีน้ำนาน" `dry_trip_sec`, "รอแล้วลองเปิดใหม่" `retry_wait_min` นาที, "เว้นนานขึ้นทุกครั้งที่ลอง" ใช่/ไม่, "ลองใหม่ได้สูงสุด" "<max_retries> ครั้ง แล้วล็อก"
- `config_source` เป็น `clamped` หรือ `defaults_after_error`: โน้ต warn "ค่าบางตัวในบอร์ดเคยตั้งไว้นอกขีดปลอดภัย บอร์ดปรับให้อยู่ในขีดแล้ว แจ้งช่างให้ตรวจ" และ `defaults`: "บอร์ดยังใช้ค่าตั้งต้น ช่างยังไม่ได้ตั้งให้เหมาะกับบ่อนี้"
- "ล็อกปั๊มใน 30 วัน" จาก `alarmCountSince(deviceId, 'rule_65001', now - 30 วัน)` และปุ่ม "โทรหาช่าง" (เมื่อมีเบอร์)
- ไม่มีปุ่มหรือช่องแก้ใดๆ (spec 6.2 `protection.set` เป็นคำสั่งอันตราย)

**ง5 Wi‑Fi ของบอร์ด (`/settings/wifi`):**
- การ์ดเครือข่ายที่ใช้อยู่: `ssid`, "ต่ออยู่ · <signalWord>" (`wifi_rssi_dbm`), "ต่ออัตโนมัติเมื่อเปิดบอร์ด" ใช่/ไม่ และ "ที่อยู่ในบ้าน (IP)"
- "Wi‑Fi ที่บันทึกไว้": ตัวที่ใช้อยู่เขียน "ใช้อยู่ · ลบไม่ได้ระหว่างใช้" ตัวอื่นมีปุ่ม "ลบ" ที่เปิดแผ่นยืนยัน "ลบ <ssid> ออกจากบอร์ดไหม?" แล้วส่ง `wifi.profiles.forget {ssid}`
- "เปลี่ยนไปใช้ Wi‑Fi อื่น": ปุ่ม "ค้นหา Wi‑Fi" ส่ง `wifi.scan` แล้วแสดงรายชื่อที่บอร์ดเห็น (ไม่ซ้ำชื่อ เรียงสัญญาณแรงก่อน ไม่แสดงชื่อว่าง) ให้เลือก, ช่อง "รหัส Wi‑Fi" (`type="password"` มีปุ่ม "แสดง" `autocomplete="off"`) คำแนะนำ "เว้นว่างได้ ถ้าบันทึกรหัสไว้แล้ว", โน้ต warn "บอร์ดจะรีสตาร์ตไปลอง Wi‑Fi ใหม่ แอปติดต่อบ่อไม่ได้ราว 1–3 นาที ถ้าต่อไม่ได้ บอร์ดกลับมาใช้ Wi‑Fi เดิมเอง ปั๊มและความเย็นยังทำงานตามปกติ" และปุ่ม "ลองต่อ Wi‑Fi นี้" ที่ส่ง `wifi.connect {ssid, password}` ผ่าน `useBoardSave`
- หลังได้ `{ok:true, staged:true}`: แสดงการ์ดผลตาม `wifiSwitchState` ทุกวินาที: restarting "บอร์ดกำลังเปลี่ยนไปใช้ <target> รอสักครู่", joined "ต่อ <target> แล้ว", rolled_back "ต่อ <target> ไม่ได้ บอร์ดกลับมาใช้ <previous> แล้ว ตรวจชื่อและรหัส Wi‑Fi แล้วลองอีกครั้ง", unknown "ยังไม่รู้ผล บอร์ดยังไม่กลับมา ถ้าเกิน 10 นาที ตรวจไฟและ Wi‑Fi ที่บ้าน" ช่องรหัสล้างทันทีหลังส่ง
- บรรทัดท้าย "ตั้ง IP เอง หรือปิด Wi‑Fi ของบอร์ด ต้องทำที่บ้าน ผ่านหน้าเว็บของบอร์ด"
- `wifi` ยังไม่มา แสดง "ยังไม่ได้ค่าจากบอร์ด" และปุ่มลองต่อกดไม่ได้ ระหว่างบอร์ด restarting ปุ่มทุกปุ่มกดไม่ได้

**error code ที่เพิ่ม:**

| code | ข้อความ | action |
|---|---|---|
| `scan_busy` | บอร์ดกำลังค้นหา Wi‑Fi อยู่ รอสักครู่แล้วกดค้นหาอีกครั้ง | retry_later |
| `scan_failed`, `scan_timeout` | บอร์ดค้นหา Wi‑Fi ไม่สำเร็จ กดค้นหาอีกครั้ง | retry_later |
| `staging_active` | บอร์ดกำลังเปลี่ยน Wi‑Fi อยู่แล้ว รอให้เสร็จก่อน | null |
| `measure_running` | ช่างกำลังวัดเวลาน้ำเข้าท่อ รอให้วัดเสร็จก่อน | null |
| `in_use` | Wi‑Fi ที่บอร์ดใช้อยู่ตอนนี้แก้หรือลบจากแอปไม่ได้ | null |
| `invalid_ssid`, `ssid_too_long`, `missing_ssid` | ชื่อ Wi‑Fi นี้ใช้ไม่ได้ เลือกจากรายชื่อที่บอร์ดเห็น | null |
| `invalid_password`, `password_too_long` | รหัส Wi‑Fi ยาวเกินไปหรือมีตัวอักษรที่ใช้ไม่ได้ | null |
| `stage_failed`, `connect_error`, `forget_failed` | บอร์ดทำคำสั่งนี้ไม่สำเร็จ ลองใหม่ ถ้ายังไม่ได้ให้โทรหาช่าง | call_shop |

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('joined when the board reports the new network after the request', ...);
test('a rollback is reported as not connected', () =>
  expect(wifiSwitchState('New', 'Old', T, T + 200_000, true, T + 190_000, 'Old', T + 195_000).phase).toBe('rolled_back'));
test('the old ssid from before the request is not a rollback', ...);  // ssidTs < sentAt -> restarting
test('no answer after five minutes is unknown, never joined', ...);
test('guard screen shows the board values and has no way to change them', ...); // ไม่มี button นอกจากโทร และไม่มี rpc
test('guard screen warns about clamped and default settings', ...);
test('wifi connect sends ssid and password once and clears the password field', ...);
test('the network in use has no delete button', ...);
test('scan_busy says to wait and try again', ...);
test('guard and wifi screens have no axe violations', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `wifi.ts` และสองจอ**
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): dry-run guard view and board Wi-Fi change with rollback reporting`

---

### Task 10: mock ThingsBoard และ e2e ของ 3b

**Files:**
- Modify: `frontend-app/e2e/mock-tb/server.mjs`, `frontend-app/e2e/helpers.ts`, `frontend-app/e2e/layout.spec.ts` (`ROUTES`), `frontend-app/e2e/bench.spec.ts` (B10)
- Create: `frontend-app/e2e/graph.spec.ts`, `frontend-app/e2e/alerts.spec.ts`, `frontend-app/e2e/settings.spec.ts`

**Interfaces:**
- Consumes: ทุก task ของแผนนี้
- **mock ต้องเพิ่ม** (ทุกอย่างอ่านหรือตั้งผ่าน `/__mock/*` ได้):
  - timeseries แบบ `agg` + `interval`: คิด AVG/MIN/MAX จากจุดที่ test ใส่ผ่าน `/__mock/history` คืน `ts` เป็นกลางช่องแบบ ThingsBoard ช่องที่ไม่มีจุดไม่ส่ง
  - `GET /api/v2/alarm/DEVICE/{id}` ที่ `statusList=CLEARED` และ `POST /api/alarm/{id}/ack` (ตั้ง `acknowledged`)
  - `GET`/`PUT /api/user/settings` แยกตาม JWT ของผู้ใช้ (PUT รวมกับของเดิม)
  - `POST /api/auth/changePassword` (รหัสปัจจุบันผิดตอบ 400 "Current password doesn't match!" สำเร็จตอบคู่ token ใหม่)
  - RPC ที่เปลี่ยน attribute: `pump.config.set` ตอบค่าใหม่และอัปเดต `cfg_pump`, `alarms.rules.set` ใส่ id ให้กฎใหม่และอัปเดต `alarm_rules`, `alarms.ack`, `wifi.scan`, `wifi.profiles.forget`, `wifi.connect` ตอบ `staged` แล้วจำลองการรีสตาร์ต (`active` false ราว 5 วินาที แล้ว `wifi.ssid` เป็นเครือข่ายใหม่ หรือเครือข่ายเดิมเมื่อ test ตั้ง `/__mock/wifiOutcome` เป็น `rollback`)
- **e2e ที่ต้องมี** (360×800 ใน Edge ใช้ `watchErrors` และ `expectSettled` ของ 3a):
  - `G1` กราฟน้ำ 24 ชม. แสดงช่วงที่ออกนอกช่วง และเปลี่ยนเป็น 7 วันได้; `G2` บอร์ดเปล่าแบบ bench (`BARE_BOARD`) ไม่มีค่าไฟ แสดงข้อความไม่มีข้อมูล ไม่มี "0.0"
  - `N1` alarm warning รับทราบแล้ว mock เห็น `alarms.ack` ที่บอร์ดและ ack ที่ ThingsBoard และ badge ลดลง; `N2` alarm dry-run กด "ดูวิธีแก้" แล้ว "ปลดล็อกและเปิดปั๊ม" ไปจอ ข10; `N3` ไม่มีเรื่องค้างแล้วเปิดประวัติได้
  - `S1` ตั้งเวลาปั๊มแล้วบันทึก params ใน `/__mock/calls` ตรงกับค่าที่กด และหน้า ข8 แสดงรอบใหม่; `S2` ช่วงปลอดภัยใหม่แล้วเกจหน้าบ่อใช้ช่วงใหม่; `S3` เปลี่ยน Wi‑Fi ได้ผล joined และ rollback; `S4` ธีมมืดและตัวอักษรใหญ่ยังอยู่หลังรีโหลดและหลังล็อกอินใหม่ในเบราว์เซอร์อีกชุด (มาจาก user settings ไม่ใช่ localStorage); `S5` เปลี่ยนรหัสผ่านด้วยรหัสทดสอบแล้วล็อกอินใหม่ด้วยรหัสใหม่ได้
  - `layout.spec.ts`: เพิ่ม `/graph`, `/graph/power`, `/alerts`, `/settings`, `/settings/pump`, `/settings/safe`, `/settings/guard`, `/settings/wifi`, `/settings/display` ใน `ROUTES`
  - `bench.spec.ts` B10: เปิดทุกจอใหม่และกดทุกปุ่มบันทึก แล้วตรวจว่าไม่มี method ใน `rpc_policy.json` และรายชื่อ method ที่อนุญาตเพิ่ม `pump.config.set`, `alarms.rules.set`, `alarms.ack`, `wifi.scan`, `wifi.connect`, `wifi.profiles.forget`

- [ ] **Step 1: เพิ่ม mock แล้วเขียน spec ทีละไฟล์** test ที่ล้มเพราะแอปผิดให้จดไว้ แก้แอปแบบ test ก่อน (เขียน unit test ที่ล้มใน task ที่เป็นเจ้าของโค้ด) แล้วรันใหม่
- [ ] **Step 2: รันทั้งชุด**

Run: `npm --prefix frontend-app run e2e`
Expected: ทุก spec ผ่าน (ของ 3a 57 ข้อ บวกของใหม่)

- [ ] **Step 3: Commit** `test(e2e): graphs, alerts and settings against the mock ThingsBoard`

---

### Task 11: ตรวจรวม และคู่มือทดสอบ 3b กับ ThingsBoard จริง

**Files:**
- Modify: `frontend-app/src/arch.test.ts`, `frontend-app/README.md`
- Create: `docs/bench-test-frontend-3b.md`

- [ ] **Step 1: เพิ่ม test ใน `arch.test.ts`**

```ts
test('every board write from a settings screen goes through useBoardSave', ...); // src/screens/settings ไม่เรียก tb.rpc ตรง
test('no screen still shows the not-yet page', ...);                            // ไม่มีไฟล์ใดใน src อ้าง "ส่วนนี้ยังไม่เปิดใช้ในรุ่นนี้"
test('no screen text promises a phone notification', ...);                      // ไม่มี "แจ้งเตือนบนมือถือ" ในข้อความของจอ
```

- [ ] **Step 2: รันทั้งชุด**

Run: `npm --prefix frontend-app run typecheck && npm --prefix frontend-app test && npm --prefix frontend-app run build && npm --prefix frontend-app run e2e`
Expected: ผ่านทั้งหมด

- [ ] **Step 3: เขียนคู่มือ `docs/bench-test-frontend-3b.md`** แบบเดียวกับคู่มือ 3a ผู้ใช้ทำเองและพิมพ์รหัสผ่านเอง เริ่มด้วยตาราง "สิ่งที่ mock พิสูจน์ไม่ได้" แล้วตามด้วยขั้นตอน:
  - **C1 กราฟ:** ThingsBoard 4.3.1 รับ `agg` กับ `interval` จากบัญชีลูกค้า ช่วง 7 วันไม่ช้าเกิน 5 วินาที และเส้นตรงกับกราฟใน dashboard ทดสอบ
  - **C2 รับทราบ:** บัญชีลูกค้ารับทราบ alarm ของบ่อตัวเองได้ (CE อาจไม่ให้) ถ้า ThingsBoard ตอบ 403 ให้บันทึกไว้ แอปต้องบอกว่ารับทราบไม่สำเร็จ
  - **C3 user settings:** บัญชีลูกค้าเขียน `/api/user/settings` ได้ และค่าตามไปมือถืออีกเครื่อง
  - **C4 เปลี่ยนรหัสผ่าน:** ThingsBoard 4.3.1 ตอบคู่ token ใหม่หรือไม่ และหลังเปลี่ยน เครื่องอื่นที่ล็อกอินอยู่ยังใช้ได้หรือไม่ (บันทึกผล)
  - **C5 ตั้งเวลาปั๊ม:** เปลี่ยนรอบบนบอร์ดจริง หน้าเว็บของบอร์ดแสดงค่าใหม่ และขั้วรีเลย์ไม่เปลี่ยน
  - **C6 ช่วงปลอดภัย:** ตั้งช่วงอุณหภูมิให้แคบจนค่าปัจจุบันอยู่นอกช่วง ภายในราว 5 นาทีเกิด alarm ใน ThingsBoard และขึ้นในจอแจ้งเตือน รับทราบแล้วบอร์ดเห็นว่ารับทราบ (`alarms.status`)
  - **C7 Wi‑Fi:** เปลี่ยนไปเครือข่ายที่สอง (ถ้ามี) และลองรหัสผิดเพื่อดูว่าแอปบอก rollback (ถ้ามี AP เดียว ทำเฉพาะรหัสผิด)
  - **C8 การแสดงผล:** ธีมมืด ตัวอักษรใหญ่มาก และปิดการขยับ บนมือถือจริงที่ 360px
- [ ] **Step 4: Commit** `docs(app): bench checklist for frontend 3b and architecture checks`

---

## หลังแผนนี้

- ผู้ใช้ทดสอบตามคู่มือ C1–C8 กับ ThingsBoard จริง แล้วค่อยเขียนแผน 3c
- ruling ข้อ 1 (ช่วงเวลาของกราฟ) และข้อ 12 (ช่วงปกติจากกฎที่ปิดอยู่) เป็นเรื่องที่ผู้ใช้อาจอยากเปลี่ยน ให้ถามตอนส่งแผน
- แผน 3c ใช้ `useBoardSave`, `Stepper`, `Switch`, `Segmented` และ `rules.ts` ต่อ และเพิ่มการเขียน `shop_name` / `shop_phone` ที่กลุ่ม "ช่างประจำบ่อ" ของ ง1 อ่านอยู่
