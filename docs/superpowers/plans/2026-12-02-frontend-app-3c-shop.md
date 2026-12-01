# แอปหน้าบ้าน 3c: หน้าคนของร้าน (จ1–จ8) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ให้เจ้าของร้านและช่าง (`TENANT_ADMIN`) มีหน้าของตัวเองตามกระดานหน้า 5 ได้แก่ ภาพรวมทุกบ่อ, บ่อของลูกค้าพร้อมแก้ค่าที่อันตรายผ่านทางของร้าน, ลูกค้า, เพิ่มบ่อและผูกบอร์ด, อัปเดตบอร์ด, และสิทธิ์กับบัญชีช่าง รวมถึงเขียนชื่อร้านและเบอร์ช่างลง Customer ที่จอ ง1 ของลูกค้าอ่านอยู่

**Architecture:**
- **ต่อจาก 3a และ 3b ไม่รื้อ:** ใช้ `TbClient`, `usePonds`, `derivePond`, `explainError`, `useAlerts`, `Stepper`, `Switch`, `Segmented`, `Sheet`, `Button` และ class ของ `fp.css` เหมือนเดิม ทุกคำขอ REST ใหม่อยู่ใน `src/tb/` ที่เดียว
- **ค่าที่อันตรายไปทางเดียว:** method ใน `thingsboard/rpc_policy.json` ส่งด้วย `applyViaShop` เท่านั้น ซึ่งเขียน `apply_request` ลง asset `shop-<ชื่อบอร์ด>` แล้วรอ `apply_result` ที่ `request_id` ตรงกัน (สัญญาใน `thingsboard/README.md` หัวข้อ "คำสั่งอันตรายและทางของร้าน") `rpcTwoWay` ของ 3a ยังปฏิเสธ method เหล่านี้เหมือนเดิม
- **ตรรกะแยกจากจอ:** การเรียงบ่อ การนับ ฟอร์มกันปั๊มเดินแห้ง กราฟความเย็น สถานะ OTA และแถวประวัติ เป็นฟังก์ชันล้วนใน `src/domain/` และมี unit test ของตัวเอง
- **หน้าของร้านอยู่ใต้ `/shop`:** กว้างตั้งแต่ 1024px ใช้เมนูด้านข้าง (`.dk` `.side` ของกระดาน) แคบกว่านั้นยุบเป็นคอลัมน์เดียวพร้อมเมนูล่าง (จอ จ6)

**Tech Stack:** เหมือน 3b (React 19, TypeScript strict, Vite, TanStack Query v5, React Router, Vitest + Testing Library + `vitest-axe`, Playwright ใน Edge กับ mock ThingsBoard ใน `e2e/mock-tb/`) ไม่เพิ่ม dependency ใหม่

**Spec:** `docs/superpowers/specs/2026-11-24-frontend-app-design.md` ข้อ 6 (ทั้งหมด), 7 (แถว จ1–จ8), 7.2, 8, 10, 11, 12, 14 ข้อ 3 และ 15 (ปุ่มปลดล็อก, ผูกบอร์ด)

**หน้าตาที่อนุมัติ:** กระดาน "fishpump ทุกหน้าจอ" https://claude.ai/artifact/SoikqTc7rZKFhXPMNvKwKX หน้า 5: `project/owner-overview` (จ1), `owner-pond` (จ2), `owner-customers` (จ3), `owner-add` (จ4), `owner-firmware` (จ5), `owner-mobile` (จ6), `sf-connect` (จ7), `sf-roles` (จ8) และกฎ CSS ส่วน "desktop: business owner" ของ `project/fp.css` อ่านด้วย Artifact tool (`read` ตาม `path` เช่น `project/owner-pond.dc.html`) ตัวเลข ชื่อคน และชื่อบ่อในกระดานเป็นตัวอย่าง ห้ามคัดลอกมาใส่จอ

## ขอบเขตของแผนนี้

| แผน | จอ | สถานะ |
|---|---|---|
| 3a | ก1–ก7, ข1–ข10 | ทำแล้วบน `feature/frontend-app-3a` |
| 3b | ค1–ค5, ง1–ง6 | ทำแล้วบน `feature/frontend-app-3a` (ถึง 29aad18) |
| **3c (แผนนี้)** | จ1–จ8 | หน้าคนของร้าน, ทางของร้าน, ชื่อร้านและเบอร์ช่าง, บัญชีช่าง |

หลังแผนนี้แอปมีครบทุกจอในกระดาน จึงไปต่อที่ Docker test deploy

## เรื่องที่กระดานกับความจริงไม่ตรงกัน (ผมตัดสินเองแล้ว)

1. **จ3 ตัดตัวเลือกสิทธิ์ "ดูและสั่งงาน / ดูอย่างเดียว"** เพราะ spec 6.1 ตัด "ลูกค้าดูอย่างเดียว" ออกแล้ว (CE กันทีละคนไม่ได้)
2. **จ4 แสดง Provision key และ Provision secret แทน "รหัสบอร์ด (token)"** เพราะบอร์ดลงทะเบียนเองด้วย provision key (spec 15) ชื่อช่องในจอต้องตรงกับหน้าเว็บของบอร์ด (`firmware/main/static/index.html`): "เซิร์ฟเวอร์", "พอร์ต", "Provision key", "Provision secret" ชื่อบอร์ดตั้งเองจาก MAC ช่างจึงไม่ต้องกรอก "ชื่ออุปกรณ์"
3. **จ4 และ จ7 รายการตรวจเปลี่ยนเป็นสิ่งที่ ThingsBoard เห็นได้จริง:** "บอร์ดลงทะเบียนกับเซิร์ฟเวอร์ร้านแล้ว", "บอร์ดออนไลน์", "ได้ค่าแรกจากเซ็นเซอร์" เพราะ ThingsBoard ไม่รู้ว่าบอร์ดต่อ Wi‑Fi บ้านแล้วจนกว่าบอร์ดจะต่อเซิร์ฟเวอร์ได้
4. **จ4 ขั้น "ช่วงปลอดภัย" ใช้จอ ง3 ของ 3b** (`/settings/:deviceId/safe`) ไม่ทำฟอร์มซ้ำ
5. **จ5 ไม่มีแถบเปอร์เซ็นต์ดาวน์โหลด** เพราะบอร์ดส่งแค่ `fw_state` (device-api ข้อ 12.2) และ **การอัปโหลดไฟล์ `.bin` ยังทำด้วย `thingsboard/tb_ota.py`** แอปเลือกได้เฉพาะรุ่นที่อัปโหลดไว้แล้ว เพราะไฟล์มาจาก release pipeline ไม่ใช่จากคอมของช่าง
6. **จ2 ตัดปุ่ม "ทดสอบเปิด 60 วินาที" ของความเย็น** และไม่มีการคาลิเบรต pH ชดเชยค่า หรือล้างค่าไฟสะสมในรอบนี้ งานเหล่านี้ทำที่หน้างานผ่านหน้าเว็บของบอร์ดหรือ dashboard ทดสอบ (บอร์ดที่ `--allow-direct`) ถ้าผู้ใช้อยากได้ในแอป เพิ่มเป็นแผงใน จ2 ด้วย `useShopSave` เดียวกัน
7. **จ2 ตัด "เปิดมาแล้ว" และน้ำหนักบ่อ "12 ตัน"** เพราะ ThingsBoard ไม่มีค่าเหล่านี้ ส่วน "คีย์อัปเดต" ใช้ `tb_link.ota_key_fp` และเตือนเมื่อ `ota_key_dev` เป็น true
8. **ประวัติใน จ2 มาจาก alarm และ audit log ของ ThingsBoard** ไม่มีแถว "น้ำไม่ไหล ตัดปั๊ม" รายครั้ง (เหตุผลเดียวกับ ruling 4 ของ 3b) ส่วน "เหตุการณ์ล่าสุด" ใน จ1 ใช้ alarm อย่างเดียว
9. **"ตั้งค่าร้าน" รวม จ8 ไว้ด้วย** คือชื่อร้าน เบอร์ช่าง ที่อยู่เซิร์ฟเวอร์ ตารางสิทธิ์ และบัญชีช่าง ช่างไม่เห็นเมนูนี้และเปิด route นี้ไม่ได้ (spec 6.1) แต่ตารางสิทธิ์ไม่ใช่ความลับ
10. **ชื่อร้าน เบอร์ช่าง และที่อยู่เซิร์ฟเวอร์ตัวจริงเก็บเป็น SERVER_SCOPE attribute ของ tenant** (`shop_name`, `shop_phone`, `shop_server`) แล้วคัดลอก `shop_name` กับ `shop_phone` ลง Customer ทุกราย (spec 14 ข้อ 3) ตอนบันทึก และตอนสร้างลูกค้าใหม่
11. **ลูกค้าที่ส่งอีเมลเชิญไม่ได้** (ThingsBoard ยังไม่ตั้ง mail server) ยังสร้างได้ และจอให้ปุ่ม "คัดลอกลิงก์เปิดบัญชี" (`/api/user/{id}/activationLink`) ให้ช่างส่งเองทาง LINE
12. **ย้ายบ่อไปลูกค้าคนอื่น ลบลูกค้า และลบบ่อ** ทำในหน้าเว็บของ ThingsBoard ไม่อยู่ในรอบนี้
13. **แท็บแรกของเมนูล่างของคนของร้านเป็น "ร้าน"** (ไป `/shop`) ส่วนกราฟ แจ้งเตือน และตั้งค่ายังเหมือนลูกค้า ช่างจึงใช้จอ ข ค ง ของบ่อใดก็ได้ และกลับหน้าร้านได้ในแตะเดียว
14. **รายการบอร์ดของร้านอ่านได้ครั้งละ 100 ตัว** เหมือน `listPonds` ของ 3a ถ้าร้านมีเกิน 100 บ่อค่อยเพิ่มการอ่านทีละหน้า

## Global Constraints

- **ทุกข้อใน Global Constraints ของแผน 3a และ 3b ยังบังคับใช้** (`docs/superpowers/plans/2026-11-25-frontend-app-3a-login-pond.md`, `docs/superpowers/plans/2026-11-30-frontend-app-3b-graph-alerts-settings.md`) รวมถึง ThingsBoard CE 4.3.1 เท่านั้น, มีแค่ `src/tb/` ที่เรียก `fetch` หรือ `new WebSocket`, two-way ทุกคำสั่งและห้ามส่งซ้ำเอง, ผู้สูงวัย (17px, 48px, 4.5:1, ไอคอน+คำ+สี, ลดการเคลื่อนไหว, 360px), ข้อความไทยทั้งหมด, ไม่มี hex ในไฟล์ component, ขนาดตัวหนังสือเป็น `rem`, ค่าบอร์ดที่ยังไม่มาแสดง "ยังไม่ได้ค่าจากบอร์ด" และห้ามเติมค่าเริ่มต้นไปทับ
- **ค่าที่อันตราย:** ทุก method ที่ `isDangerous()` เป็น true ส่งผ่าน `applyViaShop` เท่านั้น และเฉพาะบทบาท `owner` หรือ `technician` จอของลูกค้าไม่มีปุ่มหรือช่องแก้ค่าเหล่านี้
- **asset ของร้าน:** แอปห้ามเขียน `bench_allow_direct` ห้ามมอบ asset ให้ Customer และชื่อทั้งหมดอ่านจาก `rpc_policy.json` ส่วน `shop` (ห้ามพิมพ์ `"shop-"`, `"fishpump_board"`, `"apply_request"` ซ้ำในโค้ด)
- **ห้ามส่งซ้ำเองทางของร้าน:** ถ้า `apply_result` ไม่มาใน 30 วินาที ผลคือ `unknown_result` และจอบอกว่ายังไม่รู้ผล ไม่ใช่ "ยังไม่ได้บันทึก"
- **หน้าของร้านต้องใช้ได้ทั้งที่ 1280px และ 360px** (`e2e/layout.spec.ts` ตรวจทั้งสองขนาด)
- **ข้อความ:** หน้าของร้านใช้คำเดียวกับกระดาน เช่น "บ่อที่ต้องดูก่อน", "ช่างแก้ได้", "ส่งลิงก์เชิญทางอีเมล" ระหว่างรอทางของร้าน ปุ่มเขียน "กำลังส่งถึงบอร์ด…" ได้ `ok` แสดง toast "บอร์ดใช้ค่าใหม่แล้ว"
- **รหัสผ่านและความลับ:** Claude ห้ามพิมพ์รหัสผ่าน ThingsBoard, provision secret จริง หรือ OTA key ใน test หรือเอกสาร test ใช้ค่าปลอมใน `e2e/mock-tb/` เท่านั้น จอแสดง Provision secret แบบซ่อน มีปุ่ม "แสดง" และ "คัดลอก"
- **git:** อยู่บน `feature/frontend-app-3a`, ห้าม stage `firmware/.vscode/settings.json`, `docs/bench-test-alarms.md`, `.claude/` และ `.superpowers/`, ห้าม `git stash`, `git reset`, `git checkout --`, ห้าม push จนกว่าผู้ใช้สั่ง, commit ลงท้ายด้วย `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- **พอร์ต:** 5173 เป็น dev server ของผู้ใช้ ห้ามแตะ e2e ใช้ 5174 และ mock 18080 kill เฉพาะ PID ที่ค้างหลังดู command line แล้ว
- **อ่านอย่างเดียว:** ห้ามแก้ `firmware/` และ `thingsboard/` (ยกเว้น `thingsboard/README.md` ใน Task 12) ห้ามรัน `tb_setup.py` หรือสคริปต์ใดกับ ThingsBoard จริง

## Review Focus

1. **`apply_result` ที่ค้างอยู่จากคำขอก่อนหน้า หรือมาไม่ทันใน 30 วินาที:** แอปต้องรอเฉพาะ `request_id` ของตัวเอง ห้ามอ่านผลเก่าเป็นผลใหม่ และหมดเวลาต้องบอก "ยังไม่รู้ผล" ไม่ส่งซ้ำ ทดสอบที่ Task 1 (`a stale apply_result from an earlier request is ignored`, `no result in time is unknown_result and nothing is sent again`)
2. **บอร์ดเฟิร์มแวร์เก่าที่ `cfg_protection` ไม่มี `limits` หรือ `config_source` เป็น `clamped`:** จอแก้ค่าต้องไม่เดาขีดเอง ต้องแสดงอ่านอย่างเดียวพร้อมบอกให้อัปเดตบอร์ด และเตือนค่าที่ถูกบีบ ทดสอบที่ Task 4 (`no limits from the board means read only`) และ Task 6 (`a clamped board shows the warning above the editor`)
3. **ผูกบอร์ดที่มีลูกค้าแล้วหรือมี asset แล้ว และกด "ผูกบอร์ดนี้" สองครั้ง:** รายการให้เลือกเฉพาะบอร์ดที่ยังไม่มีลูกค้า การผูกต้องได้ asset และ relation อย่างละหนึ่ง และการผูกซ้ำใช้ asset เดิม ทดสอบที่ Task 1 (`ensureShopAsset twice makes one asset and one relation`) และ Task 8 (`double tap on bind binds once`)
4. **บันทึกเบอร์ช่างแล้วเขียนลง Customer บางรายไม่สำเร็จ:** จอต้องบอกว่ารายไหนยังไม่ได้ และให้ลองเฉพาะรายนั้นใหม่ ห้ามบอกว่าบันทึกครบ ทดสอบที่ Task 10 (`a customer that failed is named and can be retried alone`)
5. **กราฟความเย็นที่อุณหภูมิไม่เรียงขึ้น ซ้ำกัน หรือจุดน้อยกว่า 2:** ปุ่มบันทึกต้องกดไม่ได้พร้อมเหตุผล และคำขอต้องมีขั้วรีเลย์เท่าค่าที่เก็บ ทดสอบที่ Task 4 (`curve temperatures must rise`, `the cooling request carries the stored polarity and no test mode`)

---

## สัญญาที่แผนนี้ใช้ (ตรวจกับโค้ดแล้ว 2026-12-02)

ที่มา: `docs/firmware/device-api.md` ข้อ 3, 5, 11.1, 12, `thingsboard/README.md`, `thingsboard/rpc_policy.json`, `thingsboard/tb_setup.py` (`ensure_shop_asset`), `thingsboard/tb_ota.py`, `firmware/main/dapi_cooling.c`, `firmware/main/static/index.html`

- **ทางของร้าน:** `apply_request = {request_id, method, params}` บน SERVER_SCOPE ของ asset `shop-<ชื่อบอร์ด>`; `apply_result = {request_id, method, ok, reply, error}` โดย `error` เป็น code ของบอร์ด หรือ `bad_request`, `no_board`, `board_offline`, `no_reply`, `rpc_failed` rule chain รอบอร์ด 20 วินาที ค่า attribute อาจมาเป็น object หรือข้อความ JSON
- **`ensure_shop_asset` ของ `tb_setup.py`:** หา asset ด้วย `GET /api/tenant/assets?assetName=` (404 = ไม่มี) ถ้าไม่มีสร้างด้วย `POST /api/asset {name, assetProfileId}` (profile `fishpump_shop` จาก `GET /api/assetProfiles`), asset ที่มี `customerId` ไม่ใช่ null id ดึงกลับด้วย `DELETE /api/customer/asset/{id}`, relation จาก asset ไป device ตรวจด้วย `GET /api/relation?fromId&fromType=ASSET&relationType&toId&toType=DEVICE` (404 = ไม่มี) แล้ว `POST /api/relation`, ถ้ายังไม่มี `bench_allow_direct` เขียน `false`, และเขียน `inactivityTimeout = 180000` บน device ทุกครั้ง
- **`cfg_protection`:** `config_source`, `limits{prime_sec, dry_trip_sec, retry_wait_min, max_retries}` (คู่ `[min,max]`), `pump{enabled, prime_sec, dry_trip_sec, retry_wait_min, retry_backoff, max_retries}`
- **`protection.set`:** `{pump:{ทั้ง 6 key}}` ตัวเลขเต็มไม่ติดลบ params ไม่เกิน 384 byte; **`protection.measure.set`** `{action:'start'|'stop'}` (อันตราย ไปทางของร้าน); **`protection.measure.get`** อ่านอย่างเดียว ส่งตรงได้ ตอบ `state` (`idle`/`running`/`done`/`no_flow`/`stopped`), `elapsed_ms`, `suggested_prime_sec`
- **`cfg_cooling`:** `points[]{temp_c, temp_c_x10, output_mv, output_volts}`, `curve_type`, `auto_enable`, `min_off_sec`, `test_timeout_sec`, `mode`, `cooling_relay_polarity`, `limits{min_off_sec_min, min_off_sec_max, min_points, max_points, max_output_mv, …}`
- **`cooling.config.set` แบบ curve:** `points` 2..8 จุด อุณหภูมิเพิ่มขึ้นเท่านั้น `temp_c_x10` -500..1500 `output_mv` 0..10000, `min_off_sec` 120..86400, `cooling_relay_polarity` ต้องเท่าค่าที่เก็บ (ไม่งั้น `read_only_field`), `mode` `test_on` บันทึกไม่ได้ (`test_mode_not_persistent`), params ไม่เกิน 1536 byte
- **`tb_link` (client attribute):** `device_name`, `fw_version`, `ota_key_fp`, `ota_key_dev`
- **OTA:** package `title = "fishpump"`, `type = FIRMWARE` (`GET /api/otaPackages`) มอบให้บอร์ดด้วยการตั้ง `firmwareId` ของ device (`GET /api/device/{id}` แล้ว `POST /api/device`) telemetry ของบอร์ด `fw_state` (`DOWNLOADING` → `DOWNLOADED` → `VERIFIED` → `UPDATING` → `UPDATED` หรือ `FAILED`), `fw_error` (ตารางใน device-api 12.3), `current_fw_version`
- **ผูกบอร์ด:** หน้าเว็บของบอร์ด เมนู ThingsBoard มีช่อง "เซิร์ฟเวอร์", "พอร์ต", "ชื่ออุปกรณ์", "Provision key", "Provision secret" provision key/secret อยู่ใน `profileData.provisionConfiguration` (`provisionDeviceKey`, `provisionDeviceSecret`) ของ device profile `fishpump`

---

### Task 1: ทางของร้านและ asset ของร้าน (`src/tb/shopPath.ts`)

**Files:**
- Create: `frontend-app/src/tb/shopPath.ts`
- Modify: `frontend-app/src/tb/http.ts` (เพิ่ม `del`), `frontend-app/src/tb/types.ts`, `frontend-app/src/tb/auth.ts` (`tenantId`), `frontend-app/src/tb/client.ts`, `frontend-app/src/domain/errors.ts`, `frontend-app/src/test/fakeTb.ts`, `frontend-app/src/test/fakeFetch.ts` (ถ้าต้องรองรับ DELETE)
- Test: `frontend-app/src/tb/shopPath.test.ts`, `frontend-app/src/tb/auth.test.ts`, `frontend-app/src/domain/errors.test.ts`

**Interfaces:**
- Consumes: `Http`, `isDangerous` (3a), `policy.shop` จาก `thingsboard/rpc_policy.json`
- Produces:
  ```ts
  // http.ts: same contract as post
  del<T>(path: string, opts?: PostOptions): Promise<HttpResult<T>>;
  // types.ts: TbUser gets
  tenantId: string;                       // raw.tenantId.id ('' when missing)
  // client.ts: TbClient gets
  applyViaShop(deviceId: string, method: string, params: object,
               opts?: { waitMs?: number; pollMs?: number }): Promise<RpcResult>;   // waitMs 30000, pollMs 1000
  ensureShopAsset(device: { id: string; name: string }): Promise<string>;      // asset id
  ```
- **`applyViaShop`:** method ที่ `isDangerous` เป็น false คืน `{ok:false, error:'not_allowed'}` ทันที, หา asset จากชื่อบอร์ด (`GET /api/device/{id}` แล้ว `GET /api/tenant/assets?assetName=<prefix><name>` เก็บ asset id ไว้ต่อ deviceId), 404 คืน `no_shop_asset`, สร้าง `request_id` ด้วย `crypto.randomUUID()`, `POST /api/plugins/telemetry/ASSET/{assetId}/attributes/SERVER_SCOPE` ด้วย `{[request_key]: {request_id, method, params}}` ครั้งเดียว (status 0 คืน `network`, อื่นที่ไม่ใช่ 2xx คืน `rpc_failed`), แล้ว poll `GET .../values/attributes/SERVER_SCOPE?keys=<result_key>` ทุก `pollMs` จนเจอ `request_id` ตรงกัน (`ok` จริง → `{ok:true, reply: reply ?? {}}`, ไม่จริง → `{ok:false, error: error || 'rpc_failed', reply}`) GET ที่ล้มระหว่าง poll ไม่หยุดการรอ เกิน `waitMs` คืน `unknown_result`
- **`ensureShopAsset`:** ทำตาม `ensure_shop_asset` ของ `tb_setup.py` ข้อ 1–5 (ดู "สัญญาที่แผนนี้ใช้") ไม่มี asset profile `fishpump_shop` ให้ throw `Error('no_asset_profile')` ห้ามเขียน `bench_allow_direct` ถ้ามีค่าอยู่แล้ว
- **error code ที่เพิ่ม:**

| code | ข้อความ | action |
|---|---|---|
| `unknown_result` | ยังไม่รู้ผลจากบอร์ด ตรวจค่าในบอร์ดก่อนสั่งใหม่ | null |
| `no_shop_asset`, `no_board` | บอร์ดนี้ยังไม่ได้ผูกกับร้าน ผูกบอร์ดใหม่จากหน้าเพิ่มบ่อ | null |
| `bad_request` | แอปส่งคำขอผิดรูปแบบ แจ้งผู้พัฒนา | null |
| `no_asset_profile` | ThingsBoard ยังไม่ได้ตั้งทางของร้าน ให้ผู้พัฒนารัน tb_setup.py | null |

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('applyViaShop writes one apply_request on the shop asset and returns the matching result', async () => {
  // fake: device d1 name fishpump-aa, asset shop-fishpump-aa id as1; apply_result arrives on the 2nd poll
  const r = await tb.applyViaShop('d1', 'protection.set', { pump: PUMP }, { pollMs: 1 });
  expect(posts('/api/plugins/telemetry/ASSET/as1/attributes/SERVER_SCOPE')).toHaveLength(1);
  expect(r).toEqual({ ok: true, reply: { ok: true, pump: PUMP } });
});
test('a stale apply_result from an earlier request is ignored', ...);   // request_id 'old' ตลอด -> unknown_result
test('no result in time is unknown_result and nothing is sent again', ...); // waitMs 5, pollMs 1 -> POST ครั้งเดียว
test('a board error in apply_result comes back as that error', ...);    // {ok:false, error:'value_out_of_range'}
test('apply_result sent as JSON text is read the same', ...);
test('a method that is not dangerous never goes through the shop path', ...); // pump.start -> not_allowed, ไม่มี POST
test('a board with no shop asset is no_shop_asset', ...);
test('ensureShopAsset twice makes one asset and one relation', ...);
test('ensureShopAsset keeps bench_allow_direct when it is already set', ...);
test('ensureShopAsset pulls an asset back from a customer and sets inactivityTimeout', ...);
// auth.test.ts
test('toUser reads the tenant id', ...);
```

- [ ] **Step 2: รันให้ล้ม** Run: `npm --prefix frontend-app test -- src/tb src/domain/errors.test.ts` Expected: FAIL เพราะยังไม่มี `applyViaShop`
- [ ] **Step 3: ทำ `shopPath.ts`, `del`, `tenantId`, error code และตัวปลอม** ตัวปลอม `fakeTb` มี `applyViaShop` ที่เก็บ `shopCalls: {deviceId, method, params}[]` และตอบตามที่ test ตั้ง
- [ ] **Step 4: รันให้ผ่าน** Run เดิม และ `npm --prefix frontend-app run typecheck` Expected: PASS
- [ ] **Step 5: Commit** `feat(app): shop path through the shop asset, and shop asset setup like tb_setup`

---

### Task 2: คำขอ ThingsBoard ของร้าน (`src/tb/shopAdmin.ts`)

**Files:**
- Create: `frontend-app/src/tb/shopAdmin.ts`
- Modify: `frontend-app/src/tb/client.ts`, `frontend-app/src/test/fakeTb.ts`
- Test: `frontend-app/src/tb/shopAdmin.test.ts`

**Interfaces:**
- Consumes: `Http` (รวม `del`), `TbUser.tenantId` (Task 1), `parseValue` (3a)
- Produces (เพิ่มใน `TbClient`):
  ```ts
  interface ShopDevice { id: string; name: string; label: string | null; customerId: string | null;
                         customerTitle: string | null; firmwareId: string | null; createdTime: number }
  listShopDevices(): Promise<ShopDevice[]>;           // GET /api/tenant/deviceInfos pageSize 100, เฉพาะ type 'fishpump'
  interface Customer { id: string; title: string; phone: string | null; email: string | null }
  listCustomers(): Promise<Customer[]>;               // GET /api/customers pageSize 100 sortProperty title ASC
  createCustomer(c: { title: string; phone: string | null; email: string | null }): Promise<Customer>;
  interface AppUser { id: string; email: string; firstName: string | null; authority: Authority;
                      role: 'owner' | 'technician' | null; lastLoginTs: number | null; activated: boolean }
  customerUsers(customerId: string): Promise<AppUser[]>;   // GET /api/customer/{id}/users
  tenantAdmins(): Promise<AppUser[]>;                       // GET /api/users แล้วเก็บเฉพาะ TENANT_ADMIN
  inviteUser(u: { email: string; firstName: string | null; customerId?: string; technician?: boolean }):
    Promise<{ user: AppUser; mailSent: boolean }>;
  activationLink(userId: string): Promise<string>;          // GET /api/user/{id}/activationLink (ตัวหนังสือ)
  resendInvite(email: string): Promise<void>;               // POST /api/user/sendActivationMail?email=
  deleteUser(userId: string): Promise<void>;                // DELETE /api/user/{id}
  assignDevice(customerId: string, deviceId: string): Promise<void>;  // POST /api/customer/{cid}/device/{did}
  setDeviceLabel(deviceId: string, label: string): Promise<void>;     // GET /api/device/{id} แล้ว POST /api/device
  interface FwPackage { id: string; version: string; createdTime: number }
  firmwarePackages(): Promise<FwPackage[]>;    // title 'fishpump' type FIRMWARE เรียงรุ่นใหม่ก่อน (เทียบ x.y.z เป็นตัวเลข)
  assignFirmware(deviceId: string, packageId: string | null): Promise<void>;  // ตั้งหรือล้าง firmwareId
  interface DeviceFirmware { running: string | null; state: string | null; error: string | null; stateTs: number | null;
                             keyFp: string | null; devKey: boolean }
  deviceFirmware(deviceId: string): Promise<DeviceFirmware>;  // telemetry fw_state, fw_error, current_fw_version + tb_link
  interface ShopProfile { name: string | null; phone: string | null; server: string | null }
  shopProfile(): Promise<ShopProfile>;                         // TENANT SERVER_SCOPE shop_name, shop_phone, shop_server
  saveShopProfile(p: ShopProfile): Promise<void>;
  writeCustomerShop(customerId: string, p: { name: string | null; phone: string | null }): Promise<void>;
  provisionInfo(): Promise<{ key: string; secret: string } | null>;  // profile fishpump; null เมื่อไม่ได้ตั้ง
  interface AuditRow { ts: number; user: string | null; action: string; data: unknown; ok: boolean }
  auditLog(entity: { type: 'DEVICE' | 'ASSET'; id: string }, sinceTs: number): Promise<AuditRow[]>;
  // GET /api/audit/logs/entity/{type}/{id} pageSize 50 sortProperty createdTime DESC startTime sinceTs
  ```
- `role` อ่านจาก `additionalInfo.fishpump_role` (TENANT_ADMIN ที่ไม่มีค่าเป็น `owner` เหมือน `roleOf`), `lastLoginTs` จาก `additionalInfo.lastLoginTs`, `activated` จาก `additionalInfo.userCredentialsEnabled !== false`
- **`inviteUser`:** `POST /api/user?sendActivationMail=true` ด้วย `{email, firstName, authority, customerId | tenantId, additionalInfo}` (ช่างได้ `authority: 'TENANT_ADMIN'` และ `additionalInfo.fishpump_role: 'technician'`) ถ้าตอบไม่สำเร็จและ `message` มีคำว่า `mail` (ไม่สนตัวพิมพ์) ส่งใหม่ด้วย `sendActivationMail=false` แล้วคืน `mailSent: false` (ruling 11) อื่นๆ throw `HttpError`
- **`writeCustomerShop`:** ค่า null ส่งเป็นข้อความว่าง `""` เพื่อลบค่าเดิม (`shopContact` ของ 3a ถือว่าข้อความว่างคือไม่มี)

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('listShopDevices keeps fishpump boards and reads customer and firmware', ...);
test('tenantAdmins keeps tenant admins only and reads their role', ...);
test('inviteUser sends the activation mail and marks a technician', ...);  // body additionalInfo.fishpump_role 'technician'
test('inviteUser without a mail server creates the user anyway and says so', ...); // 400 "Mail server is not configured" -> mailSent false
test('setDeviceLabel and assignFirmware send the whole device back', ...);  // POST /api/device มีทุก field เดิม
test('firmwarePackages keeps fishpump firmware, newest version first', ...); // 0.10.0 ก่อน 0.9.1
test('deviceFirmware reads the OTA state and the key fingerprint', ...);
test('writeCustomerShop clears a missing phone with empty text', ...);
test('provisionInfo reads the key and secret of the fishpump profile', ...);
test('auditLog maps user, action and status', ...);
```

- [ ] **Step 2: รันให้ล้ม** Run: `npm --prefix frontend-app test -- src/tb/shopAdmin.test.ts` Expected: FAIL
- [ ] **Step 3: ทำ `shopAdmin.ts` และตัวปลอม** ตัวปลอมเก็บ `customers`, `users`, `devices`, `labels`, `assigned`, `firmware`, `shopProfile`, `customerShop` ให้ test ของจอตรวจ
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS และ typecheck ผ่าน
- [ ] **Step 5: Commit** `feat(app): ThingsBoard calls for customers, users, boards, firmware, shop profile and audit`

---

### Task 3: โครงหน้าของร้าน: route, เมนู และ CSS แบบคอม

**Files:**
- Create: `frontend-app/src/screens/shop/ShopShell.tsx`, `frontend-app/src/ui/useWide.ts`, `frontend-app/src/styles/shop.css`
- Modify: `frontend-app/src/App.tsx`, `frontend-app/src/ui/BottomNav.tsx`, `frontend-app/src/main.tsx` หรือที่ import `fp.css` (เพิ่ม `shop.css`)
- Test: `frontend-app/src/screens/shop/shell.test.tsx`, `frontend-app/src/styles/css.test.ts`

**Interfaces:**
- Consumes: `useSession().role` (3a), `useUnackedCount` (3b)
- Produces:
  ```ts
  function useWide(): boolean;   // matchMedia('(min-width: 1024px)') ติดตามการเปลี่ยน
  type ShopPage = 'overview' | 'ponds' | 'customers' | 'firmware' | 'settings';
  function ShopShell(props: { page: ShopPage; title: string; sub?: string; actions?: React.ReactNode;
                              back?: { to: string; label: string }; children: React.ReactNode }): JSX.Element;
  function RequireShop(props: { ownerOnly?: boolean }): JSX.Element;   // layout route
  ```
- **route ใหม่** (ใต้ `RequireSession`, ห่อด้วย `RequireShop`): `/shop` (จ1), `/shop/ponds` (จ1 แบบทุกบ่อ), `/shop/pond/:deviceId` (จ2), `/shop/customers` (จ3), `/shop/add` (จ4/จ7), `/shop/firmware` (จ5), `/shop/settings` (จ8 และตั้งค่าร้าน, `ownerOnly`) ระหว่าง task ที่ยังไม่ทำจอ ใช้หน้าว่างที่มีแค่หัว (task ถัดไปแทนที่)
- **`RequireShop`:** ลูกค้า → `Navigate` ไป `/pond`; `ownerOnly` กับช่าง → `Navigate` ไป `/shop`
- **หน้าแรกหลัง login:** `/` และการเข้าสู่ระบบของคนของร้านไป `/shop` ลูกค้ายังไป `/pond` (แก้ `Navigate` ใน `AppRoutes` ทั้งสองจุด)
- **`ShopShell` กว้าง:** `.dk` > `nav.side` (`aria-label="เมนูเจ้าของกิจการ"`, โลโก้ "fishpump" และ "สำหรับเจ้าของกิจการ", ลิงก์ "ภาพรวม" `/shop`, "บ่อทั้งหมด" `/shop/ponds`, "ลูกค้า" `/shop/customers`, "แจ้งเตือน" `/alerts` พร้อมจำนวน, "อัปเดตบอร์ด" `/shop/firmware`, "ตั้งค่าร้าน" `/shop/settings` เฉพาะ owner, และ "ออกจากระบบ") + `main.main` ที่มี `.phd` (h1, sub, actions)
- **`ShopShell` แคบ:** `.ph` > `header.top` (ชื่อหน้าและ actions) + `main.body` + `nav.tabs` 4 แท็บ "ภาพรวม" "บ่อ" "ลูกค้า" "แจ้งเตือน" ตามจอ จ6 ส่วน "อัปเดตบอร์ด" และ "ตั้งค่าร้าน" อยู่ในจอ จ6 (Task 5)
- **`BottomNav` ของจอ ข ค ง:** บทบาท owner และ technician ได้แท็บแรก "ร้าน" ไอคอน grid ไป `/shop` แทน "บ่อ" (ruling 13)
- **`shop.css`:** พอร์ตกฎส่วน `/* desktop: business owner */` (`.dk`, `.side`, `.nav`, `.logo`, `.logo-sub`, `.main`, `.phd`, `.search`, `.kpis`, `.kpi`, `.panel`, `.ph2`, `.pbody`, `.wx`, `.tbl`, `.cols`, `.drawer`, `.stepsH`, `.stp`, `.prog`, `.st`, `.hl`, `.cnt`), การปรับ soft minimal ของ `.side` และส่วน avatar circles กับ permission matrix จาก `project/fp.css` ของกระดาน สีใช้ตัวแปรเดิม (`var(--…)`) แทน hex (`.side` ใช้ `var(--surface)` ตามชั้น soft minimal) ตัวหนังสือเป็น `rem` และ `@media (prefers-reduced-motion)` กับ `[data-motion="off"]` ครอบ `.dk` ด้วย
- `.ph` ของจอแคบต้องไม่เลื่อนข้าง: `.tbl` อยู่ใน `.wx` ที่เลื่อนข้างได้ในตัวเองเท่านั้น

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('a shop account lands on the shop overview and a customer on the pond', ...);
test('a customer opening a shop address goes to the pond', ...);
test('a technician has no shop settings in the menu and is sent back from its address', ...);
test('wide screens get the side menu and narrow ones the bottom tabs', ...);   // mock matchMedia
test('the pond screens give shop staff a tab back to the shop', ...);           // BottomNav แท็บ "ร้าน" href /shop
test('the shop menu has no axe violations', ...);
// css.test.ts
test('shop.css has no hex colours and no px font sizes', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ shell, route, `useWide`, `shop.css` และแก้ `BottomNav`**
- [ ] **Step 4: รันทั้งชุด** Run: `npm --prefix frontend-app test` Expected: PASS (test ของ 3a ที่ตรวจว่า owner ไป `/pond` หลัง login ให้แก้เป็น `/shop` และจดเป็น ruling)
- [ ] **Step 5: Commit** `feat(app): shop shell with side menu on wide screens and shop routes`

---

### Task 4: ฟอร์มค่าที่อันตรายและการส่งผ่านร้าน (`src/domain/shopForms.ts`, `src/shop/useShopSave.ts`)

**Files:**
- Create: `frontend-app/src/domain/shopForms.ts`, `frontend-app/src/shop/useShopSave.ts`
- Modify: `frontend-app/src/domain/errors.ts`
- Test: `frontend-app/src/domain/shopForms.test.ts`, `frontend-app/src/shop/useShopSave.test.tsx`

**Interfaces:**
- Consumes: `applyViaShop` (Task 1), `explainError`, `useSession().role`
- Produces:
  ```ts
  type Pair = [number, number];
  interface ProtectionForm { enabled: boolean; primeSec: number; dryTripSec: number; retryWaitMin: number;
                             retryBackoff: boolean; maxRetries: number }
  interface ProtectionLimits { primeSec: Pair; dryTripSec: Pair; retryWaitMin: Pair; maxRetries: Pair }
  function protectionFrom(attr: unknown): { form: ProtectionForm; limits: ProtectionLimits | null;
                                             source: string | null } | null;   // null เมื่อไม่มี pump
  function protectionRequest(f: ProtectionForm): { pump: Record<string, number | boolean> };  // ครบ 6 key
  function stepIn(v: number, dir: -1 | 1, [lo, hi]: Pair, step?: number): number;   // ไม่เกินขอบ step ค่าเริ่มต้น 1
  function primeHitCeiling(suggested: number, limits: ProtectionLimits): boolean;   // suggested >= primeSec[1]
  interface CurvePoint { tempC: number; pct: number }        // pct 0..100 จาก output_mv / max_output_mv
  interface CoolingForm { points: CurvePoint[]; minOffSec: number }
  interface CoolingLimits { minPoints: number; maxPoints: number; maxOutputMv: number; minOff: Pair }
  function coolingFrom(attr: unknown): { form: CoolingForm; limits: CoolingLimits } | null;
  function curveProblem(f: CoolingForm, l: CoolingLimits): string | null;
  // "ต้องมี <minPoints> ถึง <maxPoints> จุด", "อุณหภูมิต้องเพิ่มขึ้นทีละจุด", "พักคอมเพรสเซอร์ต้องอยู่ระหว่าง <a> ถึง <b>"
  function coolingRequest(cfg: Record<string, unknown>, f: CoolingForm, l: CoolingLimits): Record<string, unknown>;
  // points [{temp_c_x10, output_mv}], curve_type, auto_enable, test_timeout_sec, cooling_relay_polarity จากค่าเดิม,
  // min_off_sec จากฟอร์ม, mode ส่งเฉพาะเมื่อค่าเดิมเป็น 'auto' หรือ 'force_off'
  function useShopSave(deviceId: string): { save(method: string, params: object): Promise<RpcResult>;
                                            busy: boolean; error: string | null; done: boolean };
  ```
- `useShopSave` ทำแบบเดียวกับ `useBoardSave` ของ 3b (ครั้งเดียวต่อการกด ระหว่าง busy คืน promise เดิม ไม่ส่งซ้ำเอง) แต่ส่งด้วย `applyViaShop` บทบาทลูกค้าคืน `not_allowed` โดยไม่เรียก ThingsBoard ข้อความ error: `unknown_result` ใช้ข้อความของ code ตรงๆ ไม่ขึ้นต้นด้วย "ยังไม่ได้บันทึก" ส่วน code อื่นขึ้นต้นด้วย "ยังไม่ได้บันทึก "
- **error code ที่เพิ่ม:**

| code | ข้อความ | action |
|---|---|---|
| `hardware_safety` | พักคอมเพรสเซอร์สั้นเกินไป บอร์ดไม่รับ | null |
| `invalid_points_count`, `invalid_point`, `invalid_curve_points`, `invalid_curve_type`, `invalid_cooling_mode`, `test_mode_not_persistent` | กราฟความเย็นนี้บอร์ดไม่รับ ตรวจจุดแล้วลองใหม่ | null |
| `flow_already_on` | น้ำไหลอยู่แล้ว วัดเวลาน้ำขึ้นไม่ได้ หยุดปั๊มก่อนแล้ววัดใหม่ | null |
| `measure_unavailable` | วัดตอนปั๊มน้ำทำงานไม่ได้ หยุดปั๊มก่อนแล้ววัดใหม่ | null |
| `flow_unavailable` | บอร์ดอ่านเซ็นเซอร์น้ำไหลไม่ได้ ตรวจสายเซ็นเซอร์ | call_shop |

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('protectionFrom reads the form, the limits and where the values came from', ...);
test('no limits from the board means read only', () =>
  expect(protectionFrom({ config_source: 'stored', pump: PUMP })!.limits).toBeNull());
test('protectionRequest sends all six keys as whole numbers', ...);
test('stepIn stays inside the board limits', () => {
  expect(stepIn(120, 1, [5, 120])).toBe(120);
  expect(stepIn(5, -1, [5, 120])).toBe(5);
});
test('a suggestion at the ceiling says the pipe fills too slowly', () =>
  expect(primeHitCeiling(120, LIMITS)).toBe(true));
test('curve temperatures must rise', () =>
  expect(curveProblem({ points: [{ tempC: 27, pct: 0 }, { tempC: 27, pct: 50 }], minOffSec: 180 }, CL)).toBe('อุณหภูมิต้องเพิ่มขึ้นทีละจุด'));
test('the cooling request carries the stored polarity and no test mode', () => {
  const r = coolingRequest({ ...CFG_COOLING, mode: 'test_on', cooling_relay_polarity: 'active_high' }, FORM, CL);
  expect(r.cooling_relay_polarity).toBe('active_high');
  expect(r).not.toHaveProperty('mode');
});
test('the cooling request fits in 1536 bytes with eight points', ...);
test('useShopSave sends once per press through the shop path', ...);
test('useShopSave never sends for a customer', ...);
test('unknown_result is shown as not known, not as not saved', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `shopForms.ts`, `useShopSave.ts` และ error code**
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): dry-run guard and cooling curve forms sent through the shop path`

---

### Task 5: ภาพรวมทุกบ่อ จ1 (คอม) และ จ6 (มือถือ)

**Files:**
- Create: `frontend-app/src/domain/overview.ts`, `frontend-app/src/shop/useShopPonds.ts`, `frontend-app/src/screens/shop/OverviewScreen.tsx`
- Modify: `frontend-app/src/App.tsx`, `frontend-app/src/pond/usePonds.ts` (`PondItem` ได้ `fw` และ `lastSeen`)
- Create also: `frontend-app/src/domain/ota.ts` (`compareVersion` เท่านั้น)
- Test: `frontend-app/src/domain/overview.test.ts`, `frontend-app/src/domain/ota.test.ts`, `frontend-app/src/screens/shop/overview.test.tsx`, `frontend-app/src/pond/usePond.test.tsx`

**Interfaces:**
- Consumes: `usePonds`, `PondItem`, `derivePond` (3a), `listShopDevices`, `firmwarePackages` (Task 2), `compareVersion` ยังไม่มี (จ6 เทียบรุ่นด้วยการเทียบ x.y.z แบบเดียวกับที่ Task 9 ทำ ให้ย้ายฟังก์ชันไป `src/domain/ota.ts` ตั้งแต่ task นี้ แล้ว Task 9 ใช้ต่อ), `useAlerts` (3b), `ShopShell` (Task 3) รุ่นของบอร์ดอ่านจาก `tb_link.fw_version` ใน snapshot ไม่ใช่ `deviceFirmware`
- Produces:
  ```ts
  interface ShopPond { id: string; name: string; deviceName: string; customerId: string | null; customerTitle: string | null;
                       view: PondView | null; failed: boolean; fw: string | null; lastSeen: number | null }
  function useShopPonds(): { ponds: ShopPond[]; loading: boolean; error: boolean; retry(): void; updatedAt: number | null };
  // รวม usePonds กับ listShopDevices ตาม id; fw และ lastSeen จาก snapshot ของ summary (tb_link.fw_version, ts ล่าสุดของ telemetry)
  interface Counts { bad: number; off: number; warn: number; ok: number }
  function countLevels(ponds: ShopPond[]): Counts;   // failed หรือ view null นับเป็น off
  function shopOrder(ponds: ShopPond[]): ShopPond[]; // bad, off, warn, ok แล้วชื่อบ่อ; failed อยู่กับ off
  function matchSearch(p: ShopPond, q: string): boolean; // ชื่อบ่อ ชื่อลูกค้า หรือชื่อบอร์ด ไม่สนตัวพิมพ์ ว่าง = ทุกบ่อ
  function lastSeenText(ts: number | null, now: number): string; // < 90 วินาที "ตอนนี้", "<n> นาทีที่แล้ว", "<n> ชม. ที่แล้ว", "<n> วันที่แล้ว", null "ไม่เคย"
  ```
- `useShopPonds` ต้องขยาย summary ของ `usePonds` ให้เก็บ `tb_link` และเวลาค่าล่าสุดด้วย โดยไม่เปลี่ยน `PondView` ของ 3a (เพิ่ม field ใน `PondItem` เช่น `fw` และ `lastSeen`)

**จ1 (`/shop` และ `/shop/ponds`):**
- หัว "ภาพรวมทุกบ่อ" (`/shop/ponds` ใช้ "บ่อทั้งหมด"), sub "<n> บ่อ · ลูกค้า <m> ราย · อัปเดตเมื่อ <lastSeenText(updatedAt)>", ช่อง `search` จริง (`input type="search"` label "ค้นหาบ่อ ลูกค้า หรือชื่อบอร์ด") และปุ่ม "เพิ่มบ่อ" ไป `/shop/add`
- `kpis` 4 ช่อง: "ต้องแก้ตอนนี้" (bad, ขอบแดงเมื่อ > 0), "ติดต่อไม่ได้" (off), "ต้องดู" (warn), "ปกติ" (ok) แต่ละช่องมีไอคอน คำ และสี
- panel "บ่อที่ต้องดูก่อน" (`/shop`: เฉพาะที่ไม่ปกติ พร้อมแถวท้าย "ซ่อนบ่อที่ปกติอีก <n> บ่อ" และปุ่ม "ดูทุกบ่อ"; `/shop/ponds`: ทุกบ่อ) ตาราง `tbl` คอลัมน์ บ่อ (ชื่อ + ลูกค้าหรือ "ยังไม่มีลูกค้า"), สถานะ (`st` คำจาก `view.hero.title` หรือ "ติดต่อไม่ได้"), น้ำ, pH (ค่าเก่าเขียน " ค่าเก่า" ต่อท้ายสีจาง), ปั๊มน้ำ (คำจาก tile ปั๊ม), ติดต่อล่าสุด, รุ่นบอร์ด, ปุ่ม "เปิดดู" (แดงเมื่อ bad) ไป `/shop/pond/:id` แถว bad มี class `hl`
- ไม่มีบ่อในบัญชี: โน้ต "ยังไม่มีบ่อ กดเพิ่มบ่อเพื่อผูกบอร์ดตัวแรก"
- panel "เหตุการณ์ล่าสุด": 6 แถวล่าสุดจาก `useAlerts` (active ใหม่ก่อน แล้ว history) แถวละ "<เวลา> · <ชื่อบ่อ> <หัวเรื่อง>" และผลด้านขวา "ยังไม่แก้" หรือ "รับทราบแล้ว" หรือ "ปกติ" (สีตามสถานะ)

**จ6 (แคบ):** หัว "ภาพรวมทุกบ่อ" ปุ่ม + "เพิ่มบ่อ", `g2` การ์ด 4 ใบแทน kpis, "บ่อที่ต้องดูก่อน" เป็นแถว `row` (พื้น `bad-bg` สำหรับ bad) ไป จ2, ปุ่ม "ดูทุกบ่อ <n> บ่อ", section "อัปเดตบอร์ด" แถวเดียว "ยังเป็นรุ่นเก่า <n> บอร์ด" (เทียบกับรุ่นใหม่สุดจาก `firmwarePackages`, ซ่อนเมื่อ 0 หรือไม่มี package) ไป `/shop/firmware` และสำหรับ owner แถว "ตั้งค่าร้าน" ไป `/shop/settings`

**โหลด:** รายการโหลดไม่สำเร็จแสดง `LoadError` "โหลดรายการบ่อไม่สำเร็จ" บ่อที่อ่านสถานะไม่ได้แสดง "อ่านสถานะไม่ได้" สีเทา ห้ามแสดงเป็นปกติ

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test.each([['0.10.0', '0.9.1', 1], ['v0.4.0', '0.4.0', 0], ['0.3.2', '0.4.0', -1]])('compareVersion(%s, %s)', ...); // ota.test.ts
test('countLevels counts a pond that could not be read as offline', ...);
test('shopOrder puts danger first, then offline, warnings and normal', ...);
test('matchSearch finds by pond, customer or board name', ...);
test.each([[30_000, 'ตอนนี้'], [5 * 60_000, '5 นาทีที่แล้ว'], [2 * 3_600_000, '2 ชม. ที่แล้ว']])('lastSeenText(%i) is %s', ...);
test('overview lists the ponds that need a look and hides the normal ones', ...);
test('all ponds page lists every pond with customer and firmware', ...);
test('a stale value is marked old in the table', ...);
test('search narrows the table as you type', ...);
test('recent events come from the alarms of every pond', ...);
test('the phone layout shows cards, rows and the firmware line', ...);
test('overview screens have no axe violations at 1280 and 360 px', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `overview.ts`, `useShopPonds.ts` และจอ**
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): shop overview of every pond, danger first`

---

### Task 6: บ่อของลูกค้า จ2

**Files:**
- Create: `frontend-app/src/domain/pondHistory.ts`, `frontend-app/src/screens/shop/ShopPondScreen.tsx`, `ProtectionPanel.tsx`, `CoolingPanel.tsx`, `BoardPanel.tsx`
- Modify: `frontend-app/src/App.tsx`
- Test: `frontend-app/src/domain/pondHistory.test.ts`, `frontend-app/src/screens/shop/shopPond.test.tsx`

**Interfaces:**
- Consumes: `usePond`, `derivePond`, `rememberPond` (3a), `signalWord`, `durationText` และโน้ต `config_source` ของ ง4 (3b), Task 4 ทั้งหมด, `auditLog`, `clearedAlarms`, `activeAlarms`, `listCustomers`, `listShopDevices`, `deviceFirmware` (Task 2), `ShopShell`, `Stepper`, `Switch`, `Sheet`, `Button`
- Produces:
  ```ts
  interface HistoryLine { ts: number; text: string; by: string; result: { text: string; level: 'ok' | 'warn' | 'bad' | 'off' } }
  function auditLine(a: AuditRow, assetId: string): HistoryLine | null;
  // RPC_CALL -> "สั่ง <ชื่อคำสั่งไทย>"; ATTRIBUTES_UPDATED บน asset ที่มี apply_request -> "ช่างแก้ <ชื่อคำสั่งไทย>";
  // ASSIGNED_TO_CUSTOMER -> "มอบบ่อให้ลูกค้า"; UNASSIGNED_FROM_CUSTOMER -> "ถอนบ่อจากลูกค้า"; UPDATED -> "แก้ชื่อบ่อ";
  // อื่นๆ -> null; by = ชื่อผู้ใช้จาก audit; result ok "สำเร็จ" หรือ bad "ไม่สำเร็จ" จาก status
  function alarmLines(active: TbAlarm[], cleared: TbAlarm[]): HistoryLine[];  // by "บอร์ด", ยังค้าง bad "ยังไม่แก้", หายแล้ว ok "กลับมาปกติ"
  const METHOD_WORD: Record<string, string>;
  // pump.start "เปิดปั๊มน้ำ", pump.stop "หยุดปั๊มน้ำ", pump.control "หยุดปั๊มน้ำแบบตั้งเวลา", pump.config.set "ตั้งเวลาปั๊ม",
  // alarms.rules.set "ช่วงปลอดภัย", alarms.ack "รับทราบแจ้งเตือน", cooling.mode.set "โหมดความเย็น",
  // protection.set "กันปั๊มเดินแห้ง", protection.measure.set "วัดเวลาน้ำขึ้น", cooling.config.set "กราฟความเย็น",
  // wifi.connect "เปลี่ยน Wi‑Fi"; method อื่นใช้ชื่อ method
  ```

**จอ (`/shop/pond/:deviceId`):** เปิดแล้วเรียก `rememberPond(deviceId)` เพื่อให้กราฟและตั้งค่าเปิดบ่อนี้
- ลิงก์กลับ "บ่อทั้งหมด" ไป `/shop/ponds`, h1 ชื่อบ่อ, sub "<ลูกค้าหรือ ยังไม่มีลูกค้า> · บอร์ด <ชื่อบอร์ด>", ปุ่ม "โทรหาลูกค้า" (`tel:` เมื่อ Customer มี phone)
- **hero:** เมื่อ `level` เป็น bad แสดง `hero bad` `role="alert"` หัวเรื่องและบรรทัดจาก `derivePond` พร้อมปุ่มแดง "ปลดล็อกและเปิดปั๊ม" (เฉพาะปั๊มถูกล็อก ไป `/pond/:id/working/unlock` ของ 3a) ติดต่อไม่ได้ใช้ `hero off`
- **kpis:** น้ำ (ค่าและ "ปกติ <lo>–<hi>°"), pH, ไฟ ("<kW> kW" และ "ปั๊ม <W> W · Chiller <W> W"), การเชื่อมต่อ ("ออนไลน์" หรือ "ติดต่อไม่ได้" และ "<signalWord> · รุ่น <fw>")
- ลิงก์แถวเดียว "ดูหน้าบ่อแบบที่ลูกค้าเห็น" ไป `/pond/:id`, "กราฟ" ไป `/graph`, "ตั้งค่าที่ลูกค้าแก้ได้" ไป `/settings`
- **`ProtectionPanel` "กันปั๊มเดินแห้ง":** ป้าย `st ok` "ช่างแก้ได้", `config_source` `clamped`/`defaults_after_error`/`defaults` ใช้โน้ตเดียวกับ ง4 ของ 3b, `Switch` "เปิดการกันปั๊มเดินแห้ง" (ปิดต้องยืนยันใน `Sheet`: "ปิดการกันปั๊มเดินแห้งไหม?" "ถ้าน้ำไม่ไหล ปั๊มจะเดินแห้งจนไหม้ได้ ใช้เฉพาะตอนซ่อม" ปุ่ม "ปิดการกัน" และ "ไม่ปิด"), Stepper "รอน้ำขึ้นหลังเปิดปั๊ม" (วินาที), "ตัดปั๊มเมื่อไม่มีน้ำนาน" (วินาที), "รอแล้วลองใหม่" (นาที), "ลองใหม่สูงสุด" (ครั้ง) ช่วงจาก `limits`, `Switch` "เว้นนานขึ้นทุกครั้งที่ลอง", บรรทัด "ช่วงที่บอร์ดรับ: รอน้ำขึ้น <a>–<b> วินาที · ตัดปั๊ม <c>–<d> วินาที" และปุ่ม "บันทึก" ส่ง `protection.set` ผ่าน `useShopSave` (กดได้เมื่อมีค่าเปลี่ยน) `limits` เป็น null: แสดงค่าแบบอ่านอย่างเดียวและโน้ต warn "บอร์ดรุ่นนี้ไม่บอกขีดปลอดภัย อัปเดตบอร์ดก่อนแก้ค่า"
- **วัดเวลาน้ำขึ้น:** ปุ่ม "วัดเวลาน้ำขึ้นใหม่" ส่ง `protection.measure.set {action:'start'}` ผ่าน `useShopSave` แล้วอ่าน `protection.measure.get` (RPC ตรง) ทุก 2 วินาทีจนสถานะไม่ใช่ `running` ระหว่างวัดแสดง "กำลังวัด <วินาที>" และปุ่ม "หยุดวัด" (`action:'stop'`) ผล `done`: โน้ต "วัดจริงล่าสุด: น้ำขึ้นถึงปั๊มใน <elapsed> วินาที ค่าแนะนำคือ <suggested> วินาที" และปุ่ม "ใช้ค่าแนะนำ" (ใส่ในฟอร์ม ยังไม่บันทึก) ถ้า `primeHitCeiling` แสดง warn "น้ำเข้าท่อช้าเกินไป ให้ตรวจท่อและปั๊ม" แทนปุ่มใช้ค่าแนะนำ ผล `no_flow`: "ไม่เห็นน้ำไหลเลยระหว่างวัด ตรวจท่อและปั๊ม"
- **`CoolingPanel` "กราฟความเย็น":** ป้าย "ช่างแก้ได้", ตาราง "อุณหภูมิน้ำ" / "แรงทำความเย็น" แต่ละแถวมี Stepper อุณหภูมิ (ทีละ 0.5°) และแรง (ทีละ 10%) กับปุ่ม "ลบจุด" (เมื่อมีจุดมากกว่า `minPoints`), ปุ่ม "เพิ่มจุด" (ต่อท้าย อุณหภูมิ +1° จากจุดสุดท้าย แรงเท่าจุดสุดท้าย ซ่อนเมื่อครบ `maxPoints`), Stepper "พักคอมเพรสเซอร์หลังปิด" ทีละ 60 วินาทีในช่วง `minOff`, ข้อความจาก `curveProblem` ใต้ตาราง และปุ่ม "บันทึก" ส่ง `cooling.config.set` (กดไม่ได้เมื่อมีปัญหาหรือไม่มีค่าเปลี่ยน) ไม่มี `cfg_cooling`: "ยังไม่ได้ค่าจากบอร์ด"
- **`BoardPanel` "บอร์ด":** ชื่อบอร์ด, รุ่น, "คีย์อัปเดต" `ota_key_fp` (`ota_key_dev` true: warn "บอร์ดนี้ใช้คีย์ทดสอบ อัปเดตทางเว็บของบอร์ดไม่ปลอดภัย"), Wi‑Fi "<ssid> · <ip>" และโน้ตกุญแจ "เปลี่ยนขาบอร์ดและตั้ง IP เอง ทำได้ที่หน้างานผ่านหน้าเว็บของบอร์ดเท่านั้น"
- **"ประวัติของบ่อนี้" (7 วัน):** รวม `alarmLines` กับ `auditLine` ของ device และ asset ของร้าน เรียงใหม่ก่อน สูงสุด 30 แถว ตารางคอลัมน์ เวลา (`วันนี้ 14:02`), เรื่อง, โดย, ผล อ่าน audit ไม่ได้: แสดงเฉพาะ alarm พร้อมบรรทัด "อ่านบันทึกการสั่งงานไม่ได้"
- บอร์ดติดต่อไม่ได้: ปุ่มบันทึกและวัดกดไม่ได้ พร้อม "ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้"
- deviceId ที่ไม่มีในบัญชี: "ไม่พบบ่อนี้ในบัญชี" และลิงก์กลับ

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('auditLine names who did what and drops actions nobody needs', ...);
test('a shop change on the asset is written as a technician change', ...);
test('shop pond shows the danger hero with unlock leading to the working screen', ...);
test('protection save goes through the shop path with all six values', ...);  // fakeTb.shopCalls
test('turning the guard off asks first', ...);
test('a clamped board shows the warning above the editor', ...);
test('measuring fills the suggestion only when the user takes it', ...);
test('a suggestion at the ceiling tells to check the pipe', ...);
test('a curve that does not rise cannot be saved and says why', ...);
test('cooling save keeps the stored polarity', ...);
test('unknown_result after a save says the result is not known', ...);
test('history mixes alarms and audit rows, newest first', ...);
test('an offline board cannot be saved', ...);
test('shop pond screen has no axe violations at 1280 and 360 px', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `pondHistory.ts`, สามแผงและจอ**
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): shop view of one pond with dry-run and cooling settings through the shop path`

---

### Task 7: ลูกค้าและเพิ่มลูกค้า จ3

**Files:**
- Create: `frontend-app/src/screens/shop/CustomersScreen.tsx`, `frontend-app/src/screens/shop/InviteDrawer.tsx`, `frontend-app/src/shop/useShopProfile.ts`
- Modify: `frontend-app/src/App.tsx`, `frontend-app/src/screens/login/validate.ts` (ใช้ตัวตรวจอีเมลเดิม)
- Test: `frontend-app/src/screens/shop/customers.test.tsx`

**Interfaces:**
- Consumes: `listCustomers`, `createCustomer`, `customerUsers`, `inviteUser`, `activationLink`, `resendInvite`, `assignDevice`, `writeCustomerShop`, `shopProfile` (Task 2), `useShopPonds`, `countLevels` (Task 5), `lastSeenText`
- Produces:
  ```ts
  function useShopProfile(): { profile: ShopProfile | null; loading: boolean; error: boolean;
                               save(p: ShopProfile): Promise<void> };  // query key ['shop-profile']
  ```

**จอ (`/shop/customers`):**
- หัว "ลูกค้า" sub "<n> ราย · <m> บ่อ", ช่องค้นหา "ค้นหาชื่อ เบอร์ หรืออีเมล" และปุ่ม "เพิ่มลูกค้า" (เปิด drawer)
- ตาราง: ลูกค้า (ชื่อ และบรรทัดรอง "<อีเมล> · <เบอร์>" หรือ "<n> บัญชี" เมื่อมีหลายบัญชี หรือ "รอเปิดลิงก์เชิญ" เมื่อทุกบัญชียังไม่ activated), บ่อ ("<n> บ่อ"), สถานะบ่อ (`st` แบบ จ1 จากบ่อแย่ที่สุดของลูกค้า: "<n> ต้องแก้", "ติดต่อไม่ได้", "ปกติ", ไม่มีบ่อ "ยังไม่มีบ่อ"), เข้าแอปล่าสุด (`lastLoginTs` ล่าสุดของทุกบัญชี "ยังไม่เคยเข้า" สีจาง) แถวลูกค้าที่รอเปิดลิงก์มีปุ่มเล็ก "ส่งลิงก์อีกครั้ง"
- **drawer "เพิ่มลูกค้า"** (`section.drawer` บนคอม `Sheet` บนมือถือ): ช่อง "ชื่อลูกค้าหรือร้าน" (ต้องมี), "อีเมล" (ต้องมีและถูกรูปแบบ คำแนะนำ "ใช้เข้าสู่ระบบ ลูกค้าตั้งรหัสผ่านเองจากลิงก์ในอีเมล ร้านไม่เห็นรหัสผ่าน"), "เบอร์โทร" (ไม่บังคับ), "ให้ดูบ่อไหน" รายการ checkbox ของบ่อที่ยังไม่มีลูกค้า (ไม่มี: "ไม่มีบ่อที่ยังว่าง เพิ่มบ่อก่อนหรือเพิ่มทีหลังได้") และปุ่ม "ส่งลิงก์เชิญทางอีเมล" ตรวจช่องตอนกดปุ่มเท่านั้น
- **ลำดับเมื่อกด:** `createCustomer` → `writeCustomerShop` ด้วยชื่อร้านและเบอร์จาก `useShopProfile` (ถ้ามี) → `assignDevice` ทีละบ่อที่เลือก → `inviteUser` ปุ่มเขียน "กำลังสร้าง…" และกดซ้ำไม่ได้ ขั้นไหนล้มให้หยุดและบอกว่าทำถึงขั้นไหนแล้ว เช่น "สร้างลูกค้าแล้ว แต่ยังมอบบ่อ <ชื่อ> ไม่ได้ ลองมอบอีกครั้งจากรายการลูกค้า" (ไม่สร้างลูกค้าซ้ำตอนกดใหม่: drawer จำ id ลูกค้าที่สร้างแล้วและทำต่อจากขั้นที่ล้ม)
- **ผล:** `mailSent` true: toast "ส่งลิงก์เชิญไปที่ <อีเมล> แล้ว" และปิด drawer; false: drawer แสดง "ระบบยังส่งอีเมลไม่ได้ ลูกค้าถูกสร้างแล้ว ส่งลิงก์นี้ให้ลูกค้าเองทาง LINE" พร้อมปุ่ม "คัดลอกลิงก์เปิดบัญชี" (`navigator.clipboard.writeText` ล้มแล้วแสดงลิงก์ให้เลือกเอง)
- อีเมลซ้ำ (ThingsBoard ตอบ 400 ที่ message มี `already`): "อีเมลนี้มีบัญชีอยู่แล้ว"

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('customers list shows ponds, the worst status and last sign in', ...);
test('a customer still waiting on the invite says so and can be sent the link again', ...);
test('adding checks name and email only when pressing the button', ...);
test('adding creates the customer, copies the shop contact, assigns the ponds, then invites', ...); // ลำดับใน fakeTb.log
test('only ponds without a customer can be chosen', ...);
test('a failed assignment is reported and pressing again does not create a second customer', ...);
test('no mail server gives a link to copy instead', ...);
test('an email that already has an account says so', ...);
test('customers screen has no axe violations at 1280 and 360 px', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `useShopProfile.ts`, drawer และจอ**
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): customers list and invite with ponds assigned and shop contact copied`

---

### Task 8: เพิ่มบ่อและผูกบอร์ด จ4 (คอม) และ จ7 (มือถือ)

**Files:**
- Create: `frontend-app/src/domain/bind.ts`, `frontend-app/src/screens/shop/AddPondScreen.tsx`
- Modify: `frontend-app/src/App.tsx`
- Test: `frontend-app/src/domain/bind.test.ts`, `frontend-app/src/screens/shop/addPond.test.tsx`

**Interfaces:**
- Consumes: `listShopDevices`, `listCustomers`, `provisionInfo`, `setDeviceLabel`, `assignDevice`, `ensureShopAsset` (Task 1–2), `snapshot` (3a), `useShopProfile` (Task 7), `ShopShell`
- Produces:
  ```ts
  type BindStep = 'registered' | 'online' | 'first_value';
  function bindProgress(device: ShopDevice | null, snap: DeviceSnapshot | null): Record<BindStep, boolean>;
  // registered: มี device; online: active เป็น true; first_value: มี telemetry ค่าใดค่าหนึ่ง
  function freeBoards(devices: ShopDevice[], since: number): ShopDevice[];
  // บอร์ดที่ยังไม่มีลูกค้า เรียงใหม่ก่อน; createdTime >= since ขึ้นก่อน (บอร์ดที่เพิ่งลงทะเบียนระหว่างเปิดจอ)
  ```

**จอ (`/shop/add`)** `stepsH` 4 ขั้น "ตั้งชื่อบ่อและลูกค้า", "ผูกบอร์ด", "ช่วงปลอดภัย", "ตรวจและเปิดใช้" (`aria-current="step"` ที่ขั้นปัจจุบัน):
1. **ตั้งชื่อบ่อและลูกค้า:** ช่อง "ชื่อบ่อ" (ต้องมี เช่นที่ลูกค้าเรียก) และ `select` "ลูกค้า" จาก `listCustomers` พร้อมตัวเลือก "ยังไม่มอบให้ใคร" และลิงก์ "เพิ่มลูกค้าใหม่" ไป `/shop/customers` ปุ่ม "ถัดไป: ผูกบอร์ด"
2. **ผูกบอร์ด:** panel "ใส่ข้อมูลนี้ในหน้าเว็บของบอร์ด" ขั้นตอน 3 ข้อ ("ต่อมือถือกับ Wi‑Fi ของบอร์ด รหัสอยู่ในชุดติดตั้ง", "ตั้ง Wi‑Fi บ้านลูกค้า แล้วเปิดเมนู ThingsBoard", "ใส่ค่าด้านล่าง แล้วกดบันทึกในหน้าเว็บของบอร์ด") และค่า "เซิร์ฟเวอร์" (`shop_server` หรือ "ยังไม่ได้ตั้ง ตั้งได้ที่ ตั้งค่าร้าน"), "พอร์ต" `1883`, "Provision key", "Provision secret" (ซ่อน มีปุ่ม "แสดง" และ "คัดลอก") `provisionInfo` เป็น null: warn "ThingsBoard ยังไม่ได้ตั้งการลงทะเบียนบอร์ด ให้ผู้พัฒนารัน tb_setup.py" โน้ต warn "ต่อไม่ติด ให้เช็กพอร์ตก่อน ต้องเป็น 1883" panel "รอบอร์ดต่อเข้ามา": อ่าน `listShopDevices` ทุก 5 วินาที แสดง `freeBoards` เป็นรายการให้เลือก ("<ชื่อบอร์ด> · ลงทะเบียน <lastSeenText>") ถ้ายังไม่มี: วงโหลดและ "ยังไม่เห็นบอร์ดใหม่ หน้านี้เปลี่ยนเองเมื่อบอร์ดลงทะเบียน ปกติไม่เกิน 1 นาทีหลังบันทึกในหน้าเว็บของบอร์ด" เลือกแล้วแสดง checklist `ck` จาก `bindProgress` (อ่าน snapshot ของบอร์ดนั้นทุก 5 วินาที, `aria-live="polite"`) และปุ่ม "ผูกบอร์ดนี้กับ <ชื่อบ่อ>" กดได้เมื่อบอร์ด online เกิน 2 นาทีที่ยังไม่ online แสดง warn "เกิน 2 นาทีแล้วยังไม่ติด ให้เช็กพอร์ตในหน้าเว็บของบอร์ดว่าเป็น 1883"
   - **การผูก** (ครั้งเดียวต่อการกด ระหว่างทำปุ่มเขียน "กำลังผูก…"): `ensureShopAsset` → `setDeviceLabel` → `assignDevice` (เมื่อเลือกลูกค้า) ล้มให้บอกขั้นที่ล้มด้วย `explainError` หรือข้อความของขั้น และกด "ลองอีกครั้ง" ทำต่อจากขั้นที่ล้ม (ทุกขั้นทำซ้ำได้โดยไม่สร้างซ้ำ)
   - บนมือถือ (จ7) ส่วนนี้เป็นการ์ดเดียวที่มี `bmn bm` (บอร์ด · เซิร์ฟเวอร์ร้าน · มือถือช่าง) เส้นที่เสร็จแล้วใช้ class `done` และปุ่ม "ยกเลิก" กลับ `/shop`
3. **ช่วงปลอดภัย:** บรรทัด "ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้" ปุ่ม "ตั้งช่วงปลอดภัย" ไป `/settings/:deviceId/safe` (เปิดในแอปเดิม กลับมาด้วยปุ่มกลับของจอนั้น) และปุ่ม "ข้ามไปก่อน"
4. **ตรวจและเปิดใช้:** สรุป kv "บ่อ", "ลูกค้า", "บอร์ด", "สถานะ" (`derivePond`) โน้ต ok "ผูกบอร์ดแล้ว ลูกค้าเห็นบ่อนี้ทันทีที่เข้าสู่ระบบ" (หรือ "ยังไม่ได้มอบให้ลูกค้า" เมื่อไม่ได้เลือก) ปุ่ม "เปิดหน้าบ่อนี้" ไป `/shop/pond/:id` และ "เพิ่มบ่ออีก"

สถานะของตัวช่วยเก็บใน `sessionStorage` key `fp.add` (ชื่อบ่อ ลูกค้า บอร์ดที่เลือก ขั้น) เพื่อให้ไปจอ ง3 แล้วกลับมาที่ขั้นเดิมได้ ล้างเมื่อจบหรือกด "ยกเลิก"

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('bindProgress follows registered, online and first value', ...);
test('freeBoards hides boards that already have a customer and puts new ones first', ...);
test('the board step shows server, port 1883 and the provision key with the secret hidden', ...);
test('no provisioning set up says to run tb_setup.py', ...);
test('a new board appears without reloading the page', ...);   // fake timers 5 s
test('bind is disabled until the board is online', ...);
test('binding makes the shop asset, names the pond and assigns it to the customer', ...);
test('double tap on bind binds once', ...);                     // ensureShopAsset เรียกครั้งเดียว
test('a failed assignment can be retried without a second asset', ...);
test('coming back from the safe range screen returns to the same step', ...);
test('add pond screens have no axe violations at 1280 and 360 px', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `bind.ts` และจอ**
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): add a pond and bind a self-registered board, with the shop asset`

---

### Task 9: อัปเดตบอร์ด จ5

**Files:**
- Create: `frontend-app/src/screens/shop/FirmwareScreen.tsx`
- Modify: `frontend-app/src/domain/ota.ts` (เพิ่ม `otaRow`)
- Modify: `frontend-app/src/App.tsx`
- Test: `frontend-app/src/domain/ota.test.ts`, `frontend-app/src/screens/shop/firmware.test.tsx`

**Interfaces:**
- Consumes: `firmwarePackages`, `assignFirmware`, `deviceFirmware`, `listShopDevices` (Task 2), `useShopPonds`, `compareVersion` (Task 5)
- Produces (ใน `src/domain/ota.ts` ที่ Task 5 สร้าง):
  ```ts
  function compareVersion(a: string, b: string): number;  // (Task 5) x.y.z เป็นตัวเลข ไม่สน v นำหน้า
  interface OtaRow { text: string; level: 'ok' | 'warn' | 'bad' | 'off'; note: string; busy: boolean }
  function otaRow(target: string | null, fw: DeviceFirmware, online: boolean): OtaRow;
  ```
- **`otaRow`:**

| เงื่อนไข | text | level | note |
|---|---|---|---|
| ไม่มี target หรือ running เท่า target | อัปเดตแล้ว / ไม่มีงานอัปเดต | ok | "" (มี target: "รีสตาร์ต 1 ครั้ง ประมาณ 20 วินาที") |
| ไม่ online และ running ไม่เท่า target | รอบอร์ดออนไลน์ | off | จะเริ่มเองเมื่อบอร์ดกลับมา |
| `DOWNLOADING` | กำลังดาวน์โหลด | warn | ปั๊มและความเย็นทำงานต่อระหว่างดาวน์โหลด |
| `DOWNLOADED`, `VERIFIED` | ตรวจไฟล์แล้ว รอติดตั้ง | warn | |
| `UPDATING` | กำลังติดตั้ง | warn | บอร์ดจะรีสตาร์ต 1 ครั้ง |
| `FAILED` + `rolled_back` | กลับไปรุ่นเดิม | bad | รุ่นใหม่ต่อเซิร์ฟเวอร์ไม่ได้ใน 5 นาที บอร์ดยังทำงานปกติด้วยรุ่น <running> |
| `FAILED` + code อื่น | อัปเดตไม่สำเร็จ | bad | ข้อความไทยต่อ code ตามตาราง device-api 12.3 (ไม่รู้จัก: "รหัส <code>") |
| อื่นๆ (มี target แต่ยังไม่เริ่ม) | รอเริ่ม | warn | บอร์ดจะเริ่มเมื่อเห็นงานอัปเดต |

**จอ (`/shop/firmware`):** หัว "อัปเดตบอร์ด" sub "ส่งรุ่นใหม่ไปที่บอร์ดผ่านอินเทอร์เน็ต ลูกค้าไม่ต้องทำอะไร"
- kpis "ใช้รุ่น <ใหม่สุด> แล้ว" (ok) และ "ยังเป็นรุ่นเก่า" (warn) โน้ตโล่ "บอร์ดเช็กไฟล์ก่อนติดตั้งทุกครั้ง ถ้ารุ่นใหม่ต่อเซิร์ฟเวอร์ไม่ได้ภายใน 5 นาที บอร์ดกลับไปใช้รุ่นเดิมเอง แนะนำลองกับบ่อของร้านเองก่อน แล้วค่อยอัปเดตบ่อลูกค้า"
- `select` "รุ่นที่จะส่ง" จาก `firmwarePackages` (ใหม่สุดเป็นค่าเริ่มต้น) ไม่มี package: โน้ต "ยังไม่มีรุ่นให้ส่ง อัปโหลดด้วย tb_ota.py ก่อน"
- ตาราง: checkbox, บ่อ (ชื่อ + ลูกค้า), รุ่นตอนนี้, เป็นรุ่น (target หรือ "-"), สถานะ (`st` จาก `otaRow`), หมายเหตุ อ่าน `deviceFirmware` ทุก 10 วินาทีเฉพาะแถวที่ `busy` หรือมี target ไม่เท่ารุ่นตอนนี้
- ปุ่ม "อัปเดตบอร์ดที่เลือก" (กดได้เมื่อเลือกอย่างน้อย 1) เปิด `Sheet` ยืนยัน "ส่งรุ่น <v> ไปที่ <n> บอร์ด?" พร้อมรายชื่อบ่อ แล้ว `assignFirmware` ทีละบอร์ด แสดงผลรายบอร์ด ("ส่งงานแล้ว" หรือ "ส่งไม่ได้ ลองอีกครั้ง") ห้ามส่งซ้ำเอง
- แถวที่มี target และยังไม่เสร็จมีปุ่ม "ยกเลิก" (`assignFirmware(id, null)`) พร้อมยืนยัน "ยกเลิกงานอัปเดตของ <บ่อ>? ถ้าบอร์ดกำลังติดตั้งอยู่ จะติดตั้งต่อจนเสร็จ"

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('a board that rolled back says it is still running the old version', ...);
test('an offline board with a pending update waits for the board', ...);
test('an unknown fw_error still shows its code', ...);
test('updating asks first, then sends each board once', ...);
test('no package means nothing can be sent and says how to upload', ...);
test('cancel clears the target of that board only', ...);
test('firmware screen has no axe violations at 1280 and 360 px', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `ota.ts` และจอ**
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): send uploaded firmware to chosen boards and follow the OTA state`

---

### Task 10: ตั้งค่าร้าน: ชื่อร้าน เบอร์ช่าง เซิร์ฟเวอร์ และ จ8 ใครทำอะไรได้บ้าง

**Files:**
- Create: `frontend-app/src/domain/roles.ts`, `frontend-app/src/screens/shop/ShopSettingsScreen.tsx`
- Modify: `frontend-app/src/App.tsx`, `frontend-app/src/domain/permissions.test.ts`
- Test: `frontend-app/src/domain/roles.test.ts`, `frontend-app/src/screens/shop/shopSettings.test.tsx`

**Interfaces:**
- Consumes: `useShopProfile` (Task 7), `listCustomers`, `writeCustomerShop`, `tenantAdmins`, `inviteUser`, `deleteUser`, `activationLink` (Task 2), `canChange`, `roleOf` (3a)
- Produces:
  ```ts
  interface RoleRow { group: string; text: string; owner: string; technician: string; customer: string }
  const ROLE_ROWS: RoleRow[];   // ข้อความตามจอ จ8 ของกระดาน
  function canDeleteUser(me: TbUser, target: AppUser): boolean;   // owner เท่านั้น, target ต้องเป็น technician และไม่ใช่ตัวเอง
  function copyToCustomers(tb: TbClient, ids: string[], p: { name: string | null; phone: string | null }):
    Promise<{ done: string[]; failed: string[] }>;   // ทีละราย ไม่หยุดเมื่อรายหนึ่งล้ม
  ```
- **`ROLE_ROWS` ต้องตรงกับ `canChange`:** test เทียบแถว "กันปั๊มเดินแห้ง กราฟความเย็น และขาบอร์ด" กับ `canChange('customer', 'protection.set')` เป็น false และแถว "ตั้งเวลาปั๊ม ช่วงปลอดภัย และการแจ้งเตือน" กับ `canChange('customer', 'pump.config.set')` เป็น true

**จอ (`/shop/settings`, owner เท่านั้น):**
- **ข้อมูลร้าน:** ช่อง "ชื่อร้าน", "เบอร์ช่าง" (ตัวเลข ขีด และช่องว่างเท่านั้น `inputMode="tel"`), "ที่อยู่เซิร์ฟเวอร์สำหรับบอร์ด" (คำแนะนำ "ใส่ในหน้าเว็บของบอร์ดตอนผูกบอร์ด เช่น ชื่อโดเมนหรือ IP") ปุ่ม "บันทึก" → `saveShopProfile` แล้ว `copyToCustomers` ทุกลูกค้า แสดงความคืบหน้า "คัดลอกไปที่ลูกค้า <done>/<n> ราย" ล้มบางราย: warn "ยังคัดลอกไม่ได้ <n> ราย: <ชื่อ>, …" พร้อมปุ่ม "ลองเฉพาะรายที่ยังไม่ได้" สำเร็จทั้งหมด: toast "บันทึกแล้ว ลูกค้าทุกรายเห็นชื่อร้านและเบอร์ใหม่"
- **ใครทำอะไรได้บ้าง (จ8):** หัว "ใครทำอะไรได้บ้าง" บรรทัด "แบ่งตามบัญชีของแต่ละคน ช่างทุกคนได้สิทธิ์เท่ากัน" การ์ดสรุป 3 ใบ "เจ้าของร้าน <n> คน", "ช่าง <n> คน", "ลูกค้า <n> ราย · <m> บ่อ" พร้อม avatar circles (อักษรแรกของชื่อหรืออีเมล สูงสุด 4 วง แล้ว "+<n>") ตารางสิทธิ์จาก `ROLE_ROWS` (คำ "ได้" มีไอคอน check "ไม่ได้" มีไอคอน x) และบรรทัดท้าย "ค่าที่อันตรายส่งถึงบอร์ดได้ทางเดียว คือผ่านบัญชีของร้าน และบอร์ดไม่รับค่าที่เกินขีดปลอดภัยไม่ว่าใครตั้ง ทุกการแก้ค่าถูกบันทึกว่าใครทำเมื่อไร"
- **บัญชีช่าง:** รายการช่างจาก `tenantAdmins` ("<ชื่อหรืออีเมล>" บรรทัดรอง "<อีเมล> · เข้าแอปล่าสุด <…>" หรือ "รอเปิดลิงก์เชิญ") ปุ่ม "ลบ" เฉพาะที่ `canDeleteUser` เปิด `Sheet` "ลบบัญชีช่าง <ชื่อ>?" "ช่างคนนี้จะเข้าแอปไม่ได้อีก บันทึกเก่าใน ThingsBoard ยังอยู่" ปุ่ม "เพิ่มช่าง" เปิดฟอร์ม "ชื่อช่าง", "อีเมล" และปุ่ม "ส่งลิงก์เชิญทางอีเมล" (`inviteUser` แบบ technician ผลเหมือน จ3 รวมทางคัดลอกลิงก์)

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('the role table agrees with what the app lets each role change', ...);
test('only the owner can delete, only technicians, never themselves', ...);
test('copyToCustomers keeps going past a failure and names who failed', ...);
test('saving the shop profile copies name and phone to every customer', ...);
test('a customer that failed is named and can be retried alone', ...);
test('adding a technician invites a tenant admin marked technician', ...);
test('deleting a technician asks first', ...);
test('a technician opening the shop settings is sent to the overview', ...);
test('shop settings screen has no axe violations at 1280 and 360 px', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `roles.ts` และจอ**
- [ ] **Step 4: รันทั้งชุด** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): shop settings, the role table and technician accounts`

---

### Task 11: mock ThingsBoard และ e2e ของ 3c

**Files:**
- Modify: `frontend-app/e2e/mock-tb/server.mjs`, `frontend-app/e2e/mock-tb/server.test.mjs`, `frontend-app/e2e/mock-tb/accounts.json` (เพิ่ม `technician` รหัสทดสอบ), `frontend-app/e2e/helpers.ts`, `frontend-app/e2e/layout.spec.ts`, `frontend-app/e2e/bench.spec.ts` (B10)
- Create: `frontend-app/e2e/shop.spec.ts`

**Interfaces:**
- Consumes: ทุก task ของแผนนี้
- **mock ต้องเพิ่ม** (ตั้งและอ่านผ่าน `/__mock/*` ได้):
  - **ทางของร้าน:** asset, asset profile `fishpump_shop`, relation, `POST /api/plugins/telemetry/ASSET/{id}/attributes/SERVER_SCOPE` ที่มี `apply_request` ทำแบบ rule chain: ตรวจรูปแบบ (`bad_request`), ไม่มี relation (`no_board`), บอร์ดไม่ active (`board_offline`), ไม่งั้นเรียกตัวจัดการ RPC เดิมของ mock แล้วเขียน `apply_result` หลัง 300 ms จดลง `/__mock/calls` พร้อม `via: 'shop'` และ `/__mock/shopNoReply` ทำให้ไม่เขียนผลเลย
  - **RPC ที่เพิ่ม:** `protection.set` (ตรวจช่วงจาก `limits` แล้วอัปเดต `cfg_protection`), `protection.measure.set` / `protection.measure.get` (วัด 3 วินาทีแล้ว `done` ค่าแนะนำตั้งได้), `cooling.config.set` (ตรวจจุดและขั้ว แล้วอัปเดต `cfg_cooling`)
  - **RPC อันตรายทางตรง:** ตอบ 408 หลังหมดเวลาเหมือน rule chain ทิ้ง และจดลง calls พร้อม `dropped: true`
  - **REST ของร้าน:** `deviceInfos`, `GET/POST /api/device`, customers, customer users, `POST /api/user` (ตัวเลือก `/__mock/mailServer` = off ตอบ 400 "Mail server is not configured" เมื่อ `sendActivationMail=true`), `activationLink`, `sendActivationMail`, `DELETE /api/user/{id}`, assign device, `otaPackages`, `deviceProfiles` ที่มี provision key/secret ปลอม, TENANT และ CUSTOMER SERVER_SCOPE attributes, audit log, และ `/__mock/register` ที่สร้างบอร์ดใหม่แบบลงทะเบียนเอง (active หลัง 2 วินาที, มีค่าแรกหลัง 4 วินาที)
  - **OTA:** เมื่อตั้ง `firmwareId` mock เดิน `fw_state` ทีละขั้นทุก 1 วินาทีจน `UPDATED` หรือ `FAILED`/`rolled_back` เมื่อ `/__mock/otaOutcome` เป็น `rollback`
  - ลูกค้าเรียก asset, `/api/customers`, `/api/users` หรือ TENANT attributes ได้ 403
- **e2e ที่ต้องมี** (Edge, `watchErrors`, `expectSettled`; คอมที่ 1280×900 และมือถือที่ 360×800):
  - `O1` เจ้าของร้านเข้าสู่ระบบแล้วอยู่ที่ `/shop` เห็นบ่อที่ถูกล็อกเป็นแถวแรก ค้นหาด้วยชื่อลูกค้าได้ และที่ 360px ได้จอ จ6
  - `O2` จ2 บันทึกกันปั๊มเดินแห้ง: `/__mock/calls` มี `protection.set` แบบ `via: 'shop'` และไม่มี `protection.set` ทางตรง ค่าในจอเป็นค่าใหม่หลัง `cfg_protection` เปลี่ยน; `O2b` วัดเวลาน้ำขึ้นแล้วใช้ค่าแนะนำ; `O2c` `/__mock/shopNoReply` แล้วจอบอก "ยังไม่รู้ผล" และไม่มีคำขอที่สอง
  - `O3` จ2 กราฟความเย็นเพิ่มจุดแล้วบันทึก ขั้วรีเลย์ใน params เท่าค่าที่เก็บ
  - `O4` เพิ่มลูกค้าพร้อมบ่อ แล้วเข้าสู่ระบบเป็นลูกค้าคนนั้น (ตั้งรหัสผ่านผ่าน `/login/createPassword` ด้วยลิงก์จาก mock) เห็นบ่อนั้นและกลุ่ม "ช่างประจำบ่อ" ใน ง1 มีชื่อร้านและเบอร์; `O4b` mail server ปิด ได้ลิงก์ให้คัดลอก
  - `O5` เพิ่มบ่อ: `/__mock/register` แล้วบอร์ดขึ้นในรายการเองภายใน 10 วินาที checklist ครบ ผูกแล้ว mock มี asset `shop-<ชื่อ>` หนึ่งตัว relation หนึ่งเส้น label ตามชื่อบ่อ และลูกค้าเห็นบ่อนั้น
  - `O6` อัปเดตบอร์ด: เลือกสองบอร์ด ยืนยัน แล้วแถวหนึ่งเดินจนอัปเดตแล้ว อีกแถว `rollback` เป็น "กลับไปรุ่นเดิม"
  - `O7` ตั้งค่าร้าน: บันทึกเบอร์ใหม่แล้วลูกค้าทุกรายมีเบอร์นั้น เพิ่มช่างแล้วเข้าสู่ระบบเป็นช่างได้ ช่างไม่เห็นเมนูตั้งค่าร้าน และเปิด `/shop/settings` แล้วกลับ `/shop`
  - `O8` ลูกค้าเปิด `/shop`, `/shop/pond/pond-a` และ `/shop/settings` แล้วไป `/pond` ทุกครั้ง และ mock ไม่เห็นคำขอ asset หรือ customers จากลูกค้า
  - `layout.spec.ts`: เพิ่ม `/shop`, `/shop/ponds`, `/shop/pond/pond-a`, `/shop/customers`, `/shop/add`, `/shop/firmware`, `/shop/settings` พร้อม `shows` ของแต่ละจอ และรันทั้งที่ 360px (ปกติและ 200%) และ 1280px (`ROUTES` ของ 3b ยังรันที่ 360px เท่าเดิม)
  - `bench.spec.ts` B10: เปิดทุกจอของร้าน กดทุกปุ่มบันทึก แล้วตรวจว่าไม่มี method ใน `rpc_policy.json` ที่ส่งทางตรง (`dropped` ว่าง) และทุก method อันตรายมาทาง `via: 'shop'`
- **โน้ต 408:** test ที่ให้บอร์ดไม่ตอบทางตรงต้องยอมให้ Chromium ส่ง POST ซ้ำเองหนึ่งครั้งเหมือน B6 ของ 3b (ruling ของ 3b ใน `docs/superpowers/plans/2026-11-30-frontend-app-3b-record.md`) ส่วนทางของร้านต้องมี `apply_request` เดียวเสมอ

- [ ] **Step 1: เพิ่ม mock พร้อม `server.test.mjs` ของส่วนใหม่ แล้วเขียน spec ทีละไฟล์** test ที่ล้มเพราะแอปผิดให้จดไว้ แก้แอปแบบ test ก่อน (unit test ที่ล้มใน task ที่เป็นเจ้าของโค้ด) แล้วรันใหม่
- [ ] **Step 2: รันทั้งชุด**

Run: `npm --prefix frontend-app run e2e`
Expected: ทุก spec ผ่าน (ของ 3a และ 3b 81 ข้อ บวกของใหม่) ถ้า Vite ตายกลางทาง (`ERR_CONNECTION_REFUSED` ต่อเนื่องหลายข้อ) ให้รันใหม่ตอนเครื่องว่าง ไม่ใช่ bug ของแอป

- [ ] **Step 3: Commit** `test(e2e): shop screens and the shop path against the mock ThingsBoard`

---

### Task 12: ตรวจรวม เอกสาร และคู่มือทดสอบ 3c กับ ThingsBoard จริง

**Files:**
- Modify: `frontend-app/src/arch.test.ts`, `frontend-app/README.md`, `thingsboard/README.md` (หัวข้อ "ค่าที่แอปหน้าบ้านอ่านจาก ThingsBoard")
- Create: `docs/bench-test-frontend-3c.md`

- [ ] **Step 1: เพิ่ม test ใน `arch.test.ts`**

```ts
test('dangerous methods are only sent through useShopSave', ...);   // ไม่มีไฟล์ใดใน src นอก src/tb และ src/shop/useShopSave.ts เรียก applyViaShop
test('shop asset names come from rpc_policy.json', ...);            // ไม่มี 'shop-', 'apply_request', 'apply_result', 'fishpump_board' เป็นข้อความตรงนอก test
test('the app never writes bench_allow_direct', ...);               // ไม่มีข้อความ 'bench_allow_direct' ใน src และ shopPath.ts อ่าน bench_key เพื่อเขียน false เฉพาะเมื่อยังไม่มีค่า
test('customer screens have no shop path', ...);                    // src/screens/{pond,graph,alerts,settings} ไม่ import useShopSave
```

- [ ] **Step 2: รันทั้งชุด**

Run: `npm --prefix frontend-app run typecheck && npm --prefix frontend-app test && npm --prefix frontend-app run build && npm --prefix frontend-app run e2e`
Expected: ผ่านทั้งหมด

- [ ] **Step 3: แก้ README** `frontend-app/README.md`: หน้าของร้าน (`/shop`), บทบาท, ค่าที่ต้องมีใน ThingsBoard (`tb_setup.py` ต้องรันแล้ว, mail server, tenant attribute `shop_server`) `thingsboard/README.md`: `shop_name`/`shop_phone` ตอนนี้เจ้าของร้านกรอกในแอป (หน้า ตั้งค่าร้าน) และ tenant attribute `shop_name`, `shop_phone`, `shop_server`
- [ ] **Step 4: เขียนคู่มือ `docs/bench-test-frontend-3c.md`** แบบเดียวกับคู่มือ 3b ผู้ใช้ทำเองและพิมพ์รหัสผ่านเอง เริ่มด้วยตาราง "สิ่งที่ mock พิสูจน์ไม่ได้" และ "ก่อนเริ่ม" (รัน `tb_setup.py` แล้ว, ตั้ง mail server ถ้ามี, บอร์ดบนโต๊ะ `--block-direct` สำหรับ D2) แล้วตามด้วย:
  - **D1 บทบาท:** เจ้าของร้าน ช่าง และลูกค้าเข้าสู่ระบบแล้วไปหน้าที่ถูก ช่างไม่เห็นตั้งค่าร้าน และ `GET /api/users` ของ ThingsBoard 4.3.1 คืนบัญชีอะไรบ้าง (บันทึก)
  - **D2 ทางของร้าน:** บอร์ดจริงที่ `--block-direct` แก้ "ตัดปั๊มเมื่อไม่มีน้ำนาน" จาก จ2 แล้วหน้าเว็บของบอร์ดเห็นค่าใหม่ และ audit log ใน ThingsBoard มีชื่อช่างที่แก้ ถอดสายแลนบอร์ดแล้วกดบันทึก ต้องได้ "ติดต่อบอร์ดไม่ได้" หรือ "ยังไม่รู้ผล" ภายใน 30 วินาที ไม่ใช่ "บันทึกแล้ว"
  - **D3 วัดเวลาน้ำขึ้น:** ปั๊มหยุดอยู่ กดวัดแล้วได้ค่าแนะนำ (บอร์ดบน bench ที่ไม่มีเซ็นเซอร์น้ำไหลต้องได้ข้อความเซ็นเซอร์ ไม่ค้าง)
  - **D4 กราฟความเย็น:** เพิ่มจุดแล้วบันทึก หน้าเว็บของบอร์ดเห็นจุดใหม่ และขั้วรีเลย์ไม่เปลี่ยน แล้วคืนค่าเดิม
  - **D5 ลูกค้าใหม่:** เพิ่มลูกค้าด้วยอีเมลจริงของผู้ใช้ ลิงก์ในอีเมลพาไป `/login/createPassword` ของโดเมนแอป (ค่า base URL ใน general settings) ตั้งรหัสแล้วเห็นเฉพาะบ่อที่มอบ และ ง1 มีชื่อร้านกับเบอร์ ถ้าไม่มี mail server ลองทางคัดลอกลิงก์
  - **D6 ผูกบอร์ด:** ลงทะเบียนบอร์ดใหม่ (หรือกด "ลงทะเบียนใหม่" ในหน้าเว็บของบอร์ดที่ลบ device ใน ThingsBoard แล้ว) ทำตามจอ จ4 บนคอมและ จ7 บนมือถือ แล้ว ThingsBoard มี asset `shop-<บอร์ด>` ไม่ได้มอบให้ลูกค้า มี relation และ `inactivityTimeout` = 180000 เทียบกับผลของ `tb_setup.py` (รันซ้ำแล้วต้องไม่สร้างอะไรเพิ่ม)
  - **D7 อัปเดตบอร์ด:** อัปโหลดรุ่นทดสอบด้วย `tb_ota.py` แล้วส่งจาก จ5 จอเดินจนอัปเดตแล้ว และ (ถ้าทำได้) รุ่น test-block ต้องขึ้น "กลับไปรุ่นเดิม" ประมาณ 5 นาทีหลังรีสตาร์ต คืนบอร์ดเป็นรุ่นจริงตอนจบ
  - **D8 ตั้งค่าร้านและช่าง:** บันทึกชื่อร้านและเบอร์ ลูกค้าทุกรายเห็นใน ง1 เพิ่มช่างด้วยอีเมลที่สองของผู้ใช้ เข้าสู่ระบบได้ แล้วลบช่างคนนั้น
  - **D9 ลูกค้าเข้าไม่ถึงของร้าน (G7 ของแผน 2 ที่ยังค้าง):** รัน `rpc_guard_test.py --customer-user` ตามคู่มือ `docs/bench-test-tb-shop-path.md` T2 ต้อง `0 FAIL`
  - **D10 คำสั่งซ้ำจาก Chromium:** ถอดสายแลนบอร์ดระหว่างกดเปิดปั๊มจากหน้าบ่อ (ทางตรง) จด timeline ว่า "ยังไม่ได้ทำ" ขึ้นเมื่อไร และเมื่อบอร์ดกลับมา ปั๊มทำงานหรือไม่ (`pump.start` ทำซ้ำได้ไม่มีผลเสีย แต่ผู้ใช้ควรรู้ว่าคำสั่งอาจถึงบอร์ดหลังข้อความ)
  - **D11 หน้าจอ:** จ1–จ8 บนคอมที่ 1280px และมือถือจริงที่ 360px ธีมมืดและตัวอักษรใหญ่มาก
  - ท้ายคู่มือ: ตารางผล และคืนสภาพบอร์ดทดสอบเป็น `--allow-direct`
- [ ] **Step 5: Commit** `docs(app): bench checklist for frontend 3c, shop docs and architecture checks`

---

## หลังแผนนี้

- ผู้ใช้ทดสอบตามคู่มือ D1–D11 และ C1–C8 ของ 3b กับ ThingsBoard จริง
- ต่อไปตามแผนของผู้ใช้: Docker test deploy บน 192.168.1.51 → ผู้ใช้อนุมัติหน้าตา → squash เป็น commit ตามหัวข้อ (แก้ trailer Sonnet ของ 2dd751d) เก็บประวัติจริงไว้ใน archive branch แล้ว merge ครั้งเดียวผ่าน PR แบบ merge commit
- ruling ข้อ 5 (อัปโหลดเฟิร์มแวร์ด้วยสคริปต์), 6 (ไม่มีทดสอบความเย็นและคาลิเบรตในแอป) และ 10 (ที่เก็บชื่อร้าน) เป็นเรื่องที่ผู้ใช้อาจอยากเปลี่ยน ให้ถามตอนส่งแผน
- minor ที่ 3b เลื่อนไว้และเกี่ยวกับ 3c: เมนูล่างอ่านแจ้งเตือนของทุกบ่อทุก 30 วินาที ร้านที่มีหลายสิบบ่อจะมีคำขอมาก ถ้า bench D11 ช้า ให้เปลี่ยน badge ของคนของร้านไปใช้ `/api/alarm/...` แบบรวมของ tenant
