# งานที่รอทำต่อ (หลัง frontend)

อัปเดต: 2026-11-21 · เฟิร์มแวร์ 0.4.0 บน `main`
> **อัปเดตอ้างอิง (2026-12-26):** เวอร์ชันเฟิร์มแวร์ปัจจุบันใน [`firmware/version.txt`](../../firmware/version.txt) คือ **`0.5.0`** (commit `49f1dcf`, เช็กลิสต์ [`docs/bench-test-firmware-0.5.md`](../bench-test-firmware-0.5.md)) และสถานะงานค้างล่าสุด / Delete-Zone / LAN+Cloud handoff อยู่ที่ [`docs/backlog/remaining-work.md`](remaining-work.md) (ไฟล์นี้คงรายละเอียดเชิงลึกและข้อ minor เดิม)
ไฟล์นี้รวมทุกอย่างที่ยังไม่ได้ทำ: ข้อทดสอบบนบอร์ด งานที่ต้องมีฮาร์ดแวร์ งานที่เลื่อนไว้ และข้อเล็กที่ตั้งใจไม่แก้
ภาพรวมของงานที่ทำเสร็จแล้วอยู่ใน [`docs/summary.md`](../summary.md) และโครงสร้างเฟิร์มแวร์อยู่ใน [`docs/firmware/reference.md`](../firmware/reference.md)
ประวัติละเอียด (spec, แผน, ผล bench ทุกรอบ) อยู่ใน branch เก็บถาวร `archive/fw-v0.4.0-history`

---

## (a) ทดสอบบนบอร์ดที่ยังค้าง

ขั้นตอนทั้งหมดอยู่ใน [`docs/bench-test-pending.md`](../bench-test-pending.md)

- ไม่ต้องต่อเซนเซอร์:
  - LED staging ทับสีแจ้งเตือน (A1)
  - น้ำกลับมาไหลระหว่างรอลองใหม่ (A2)
  - log ตอนรอ 20 นาที (A3)
  - เปลี่ยน Wi-Fi จาก ThingsBoard แบบเต็ม ต้องมี access point ตัวที่สอง (A4)
  - OTA checksum ไม่ตรง (A5)
  - เวลาที่ ThingsBoard พร้อมหลัง `docker start` (A6)
  - TLS ใบรับรองไม่น่าเชื่อถือ ทำหลังมีเซิร์ฟเวอร์ TLS (A7)
  - แท็บซ่อนจริงบนมือถือ ไม่บังคับ (A8)
- ต้องต่อเซนเซอร์: PZEM ×2 (ปั๊มน้ำและ Chiller), pH SEN0708 พร้อมคาลิเบรต, จูน preset แจ้งเตือน 3 ข้อด้วยค่าจริง, ปั๊มและ flow switch จริงในท่อ (B1–B4)

### บันทึก bench แจ้งเตือนของคุณ (2026-11-16)

ทุกข้อที่คุณจดไว้ในรอบนั้นถูกแก้และทดสอบผ่านบนบอร์ดแล้ว ยกเว้น buzzer บนบอร์ด

| สิ่งที่คุณพบ | ทำแล้ว |
|---|---|
| ปั๊มเดินเป็นรอบแล้วกฎ "ปั๊มน้ำเปิดแต่น้ำไม่ไหล" ไม่ปกป้องปั๊ม และประวัติเกิด/หายสลับกันเต็มไปหมด | ระบบป้องกันเดินแห้ง: ตัดปั๊ม รอลองใหม่แบบ backoff แล้วล็อกจนกดรับทราบ |
| แจ้งเตือนบนเว็บรับรู้ช้าและหลุดง่าย อยากได้กระดิ่ง จุดแดงต้องไม่หายเอง และเหตุวิกฤตต้องแจ้งให้หนักกว่านี้ | กระดิ่งมุมขวาบน จุดแดงค้างจนเปิดดู อัปเดตทุก 3 วินาที overlay วิกฤตพร้อมเสียงจากเบราว์เซอร์ |
| LED เป็นเขียวทั้งที่มีแจ้งเตือนระดับเตือน | LED ตามระดับ: วิกฤตแดงกระพริบ เตือนส้มค้าง ข้อมูลน้ำเงินค้าง |
| คำซ้ำ "รีเลย์ 1 เปิด เปิด", "ลูกลอยลอย เปิด" | ค่าของสัญญาณแบบ bool แสดงเป็น ใช่/ไม่ใช่ |
| คำสั่ง curl ทดสอบความปลอดภัยของ API ใช้ใน PowerShell ไม่ได้ | เขียนใหม่เป็น PowerShell แล้วทดสอบผ่าน |
| log ซ้ำทุกวินาทีตอน PT100 เสีย และบรรทัด E ของ TWDT ตอนบูต | log ครั้งเดียวตอนเริ่มเสียและตอนกลับมา บรรทัด TWDT ไม่เป็น error แล้ว |
| **ยังไม่ทำ:** buzzer บนบอร์ด | ดูข้อ (b) |

---

## (b) ต้องมีฮาร์ดแวร์หรือการตัดสินใจก่อน

- [ ] **Buzzer บนบอร์ด** ต้องเลือก GPIO และต่อฮาร์ดแวร์ก่อน ตอนนี้เสียงเตือนมาจากเบราว์เซอร์ (ต้องคลิกหน้าเว็บหนึ่งครั้งก่อนจึงจะดัง และหน้าเว็บต้องเปิดอยู่)
- [ ] **ระบบป้องกัน Chiller** (ทำนองเดียวกับป้องกันปั๊มเดินแห้ง) เลื่อนไว้ ต้องมี spec ใหม่ และต้องรู้พฤติกรรมจริงของ Chiller จาก bench ส่วน B ก่อน
- [ ] **ตัวเลือกกลับขั้ว flow switch** ถ้าสวิตช์จริงเป็นแบบ NC

---

## (c) ThingsBoard และแพลตฟอร์ม

### งาน Phase 3 ส่วนที่ 2 — บริการ `fp-notify` และ ThingsBoard (`192.168.1.51`) · บันทึกเพิ่ม 2026-12-14

> **หมายเหตุ:** ฝั่ง Frontend (`src/notify/`, หน้า `/alerts*`, `/notify` Vite proxy) ทำใน Phase 3 ส่วนที่ 1 บน branch `feature/frontend-app-3a` เสร็จก่อน โดยใช้ Mock `/notify/*` และ `fakeNotify` · เมื่อย้ายมาต่อกับเซิร์ฟเวอร์จริงที่ `192.168.1.51` ต้องทำรายการด้านล่างนี้ให้ครบ:

- [x] **สร้างบริการ `notify/` (`fp-notify`, TypeScript + Node 24 + `node:sqlite`)** ตามสเปก [`2026-12-10-f-system-design.md §6`](../superpowers/specs/2026-12-10-f-system-design.md):
  - REST API ครบชุด: `GET/PUT /me/notify`, `POST /me/telegram/link`, `GET /me/telegram`, `POST /me/telegram/test`, `DELETE /me/telegram`, `GET /me/mutes`, `PUT/DELETE /me/mutes/{device}/{ruleId}`, `GET /ponds/{device}/people`, `POST /events/alarm` (header `X-FP-Secret`), `POST /tg/webhook` (header `X-Telegram-Bot-Api-Secret-Token`), `GET /health`
  - Auth & Role: ตรวจ JWT กับ `GET /api/auth/user` ของ ThingsBoard (cache ไม่เกิน 5 นาที) + service account `notify@fishpump.local` สำหรับอ่านรายชื่อผู้ใช้/อีเมล
  - SQLite schema (`WAL`): `telegram_links`, `link_codes` (16 ตัว 10 นาที ใช้ครั้งเดียว), `prefs`, `mutes`, `outbox` (กันซ้ำ + retry 30s / 2m / 10m + 403 set `broken` แล้วสลับ email)
  - รองรับโหมด `poll` / `webhook` / `dryrun` บน LAN (`TB_URL=http://tb-node:8080`, `nginx /notify/`) และตรวจจับ ack ทุก 10 วินาทีผ่าน `/api/alarm/info/{id}` + audit log (เพราะ TB CE 4.3.1 REST `/ack` ไม่ยิงเข้า rule chain)
  - Catch-up ย้อนหลัง 1 ชม. ตอน boot เพื่อส่ง alarm อันตรายที่ยังไม่ ack (unit tests `notify/` ผ่าน 24/24; deploy บน `192.168.1.51` ในโหมด `dryrun` จนกว่าจะใส่ `TG_BOT_TOKEN` / `SMTP_HOST` ใน `.env`)
- [x] **แก้ ThingsBoard Rule Chain (`thingsboard/`)** ตาม [`2026-12-10-f-system-design.md §7, §8, §9`](../superpowers/specs/2026-12-10-f-system-design.md):
  - เพิ่ม REST API call ส่ง `POST /events/alarm` พร้อม `X-FP-Secret` (inject จาก env ตอน `tb_setup.py`) เมื่อเกิด alarm และกลับปกติ (`verify_contracts.py` C6c/C6e ผ่าน; `test_rule_chains.py` & `unittest` 34/34 ผ่าน)
  - ขยาย `rpc_policy.json` / `Direct RPC allowed?` (TBEL แบบไม่ใช้ `try/catch` ตามข้อจำกัด MVEL2 ของ CE 4.3.1) บล็อกคำสั่งตรงสำหรับ `alarms.rules.set` และ `alarms.rules.delete` ที่มี `id` ช่วงของร้าน (`1000–64999`) + ผ่าน `rpc_guard_test.py` G2e/G3b (25/25 PASS)
- [ ] **พิสูจน์บน bench (`192.168.1.51` + ThingsBoard CE 4.3.1)** ตาม `§12`:
  - [x] ทดสอบ `POST /api/alarm` เขียน `details.shop_ack` โดยไม่เปลี่ยนสถานะ ack ของลูกค้า/บอร์ด และลูกค้าอ่านเห็น `details` (`verify_contracts.py` C1)
  - [x] ทดสอบสิทธิ์ลูกค้าอ่าน `shop_info` บน Customer และเขียน `rule_meta` บน device ของตัวเอง (`verify_contracts.py` C3a, C3c ผ่าน)
  - [ ] **รอทดสอบ Alarm ครบวงจร / SMTP จริง:** ทดสอบเชื่อม Telegram `getUpdates` (`@Notify_FP01_bot`) และส่งข้อความทดสอบผ่านแล้ว (2026-12-16) · **ยังเหลือ:** ทดสอบข้อความแจ้งเตือน เกิด / หาย / ack (`editMessageText`) + อีเมลจริงผ่าน SMTP
- [ ] **Tenant profile TTL 90 วัน & data retention:** ยืนยัน `http://fp-notify:8787` + nginx `location /notify/` บน `192.168.1.51` แล้ว · **ยังเหลือ:** ตั้ง alarm/telemetry TTL 90 วันใน ThingsBoard ตอนขึ้น VPS

### งาน Phase 4 — ตั้งค่าลูกค้า & `/start` (`192.168.1.51` + ThingsBoard CE 4.3.1) · บันทึกเพิ่ม 2026-12-14

> **หมายเหตุ:** ฝั่ง Frontend (`/settings*` ครบ 10 หน้าย่อย และ `/start` onboarding wizard) พัฒนาและทดสอบกับ `mock-tb` และ `fakeNotify` บน branch `feature/frontend-app-3a` แล้ว · ผลยืนยันบน ThingsBoard CE 4.3.1 (`192.168.1.51`, 2026-12-16):

- [x] **สิทธิ์แก้ไขเบอร์โทรลูกค้า (`POST /api/user`):** ยืนยันบน ThingsBoard CE 4.3.1 แล้วว่า `CUSTOMER_USER` มีสิทธิ์เรียก `POST /api/user` อัปเดตฟิลด์ `phone` ของตัวเองได้จริง (`verify_contracts.py` C3b PASS)
- [x] **`shop_info` & `tech` Attributes:** ยืนยันการเขียน Customer `SERVER_SCOPE` `shop_info` + Device `SERVER_SCOPE` `tech` ด้วย `TENANT_ADMIN` และการอ่านจาก `CUSTOMER_USER` แล้ว (`verify_contracts.py` C2, C3a PASS)
- [x] **`GET /notify/ponds/{device}/people`:** ยืนยัน `fp-notify` จริงคืนรายชื่อผู้ใช้ในบ้าน + เจ้าของร้าน โดยไม่เปิดเผย `email`/`phone` และไม่รวม service account (`verify_contracts.py` C6f PASS)
- [x] **`fishpump.onboarded_at` ผ่าน `PUT /api/user/settings`:** ยืนยัน ThingsBoard จริงบันทึก `fishpump.onboarded_at` ร่วมกับการตั้งค่าอื่นได้โดยไม่เขียนทับ (`verify_contracts.py` C4 PASS)
- **หมายเหตุยกเว้นดีไซน์ที่อนุมัติแล้ว (Phase 4 Look Check, 2026-12-14):** คงรายละเอียดหน้าตาที่ต่างจากบอร์ด `F-CustPhone` / `F-CustDesk` ได้ตามที่ผู้ใช้ตรวจแล้ว:
  1. ปุ่ม `บันทึกลงบอร์ด` บน Desktop (เช่น `WashTimerScreen`) คงขนาดปุ่มพอดีข้อความชิดซ้าย (มือถือเต็มความกว้าง)
  2. Settings Hub บนมือถือ (`/settings`): Topbar แสดงชื่อบ่อใต้ `ตั้งค่า` ไม่มีไอคอนกระดิ่ง และวางปุ่ม `สลับ` ไว้ที่หัวข้อกลุ่ม `บ่อ · ...` (พร้อมป้าย `เปิดเสมอ` ที่ `กันปั๊มเดินแห้ง` และไอคอนปัจจุบัน)
  3. ลำดับการ์ดใน `GuardScreen` (`เฝ้าอยู่` → `Note` → `ค่าที่ตั้งไว้`) และกรอบไอคอนวงกลมใน `ShopInfoScreen`
  4. Desktop Topbar ใช้ shared `AppShell` ของ Phase 1–3 (ไม่มี breadcrumb `บ่อ / ตั้งค่า` และไม่มีกระดิ่ง/อวาตาร์ซ้ำมุมขวาบน)
  5. ส่วนที่เพิ่มเพื่อใช้งานจริงตาม Spec: เมนู `ค่าไฟต่อหน่วย`, แยกการ์ดอุณหภูมิ/pH + ปุ่มค่าเริ่มต้น + toggle แจ้งเตือนใน `SafeRangeScreen`, flow `ค้นหา Wi-Fi` + รหัส + saved networks ใน `WifiScreen`, ขนาดอักษร 3 ระดับใน `DisplayScreen`, และแถว `เบอร์ช่าง` ใน `ShopInfoScreen`

### งาน Phase 5 — แอปร้านค้า (/shop*, 192.168.1.51 + ThingsBoard CE 4.3.1)

- [x] **ตรวจ `POST /api/alarm` (`details.shop_ack`) บน ThingsBoard CE 4.3.1 จริง:** ยืนยันแล้วใน `verify_contracts.py` C1 (อัปเดต `details.shop_ack` โดย `acknowledged=False`, `cleared=False`)
- [x] **ตรวจ `POST /api/plugins/telemetry/DEVICE/{id}/attributes/SERVER_SCOPE` (`tech` `{ name, phone }`) บน TB จริง:** ยืนยันแล้วใน `verify_contracts.py` C2
- [x] **ตรวจ Customer `SERVER_SCOPE` `shop_info` (`since`, `hours`, `after_hours`) จาก `copyToCustomers`:** ยืนยันการเขียนด้วย `TENANT_ADMIN` และอ่านด้วย `CUSTOMER_USER` แล้วใน `verify_contracts.py` C2, C3a
- [x] **ตรวจ Rule Chain `rpc_guard` บน ThingsBoard CE 4.3.1 (`rpc_policy.json`):** ยืนยัน `alarms.rules.set` / `alarms.rules.delete` ช่วง `1000..64999` ถูกบล็อกเมื่อส่งตรงและผ่านทาง shop path แล้วใน `rpc_guard_test.py` G2e/G3b (25/25 PASS)
- [x] **ขนาด entry bundle ของแอป:** ลด initial JS ลงเหลือ ~`230.36 KB` gzip (ต่ำกว่างบ `250 KB` gzip ใน Phase 6 หลังถอด `motion` จาก `Ticker.tsx`, ลบโค้ด legacy, และทำ route-level code splitting พร้อมตรวจผ่าน `npm run size`)
- [x] **Canvas Look Check (`F-ShopPhone.dc.html` / `F-ShopDesk.dc.html`):** เทียบภาพ 390×844 และ 1440×900 ทั้งสว่าง/มืดแล้ว แก้ไขการจัดวางตาราง `ทุกบ่อ` บนเดสก์ท็อป (`ShopPondsScreen` + `shop.css`), ตารางสิทธิ์ `ใครทำอะไรได้บ้าง` และหัวข้อ `อัปเดตบอร์ด` บนมือถือ, รวมถึงการตัดบรรทัด `FilterTile` และตัวเลือก `เพิ่มบ่อใหม่` ที่ 360px 200% — ไม่มี variance ที่ค้างเปิดอยู่

### งาน Phase 6 — Deploy บน LAN จริง (`192.168.1.51`)

- [x] **Deploy ขึ้น LAN (`frontend-app/deploy/deploy.sh` -> `192.168.1.51`):** Deploy `frontend-app/dist` + `nginx.conf` (`/notify/` proxy) + `fp-notify` container บน `tb_network` แล้ว; ตรวจ `http://192.168.1.51/` และ `http://192.168.1.51/notify/health` ตอบ `HTTP 200` แล้ว
- [ ] **ตรวจพฤติกรรมจริงบนมือถือ LAN:** ยืนยันหน้า Login (`/login` Koi/Gold) และ PWA standalone mode รวมถึงการตัด WebSocket อัตโนมัติหลังพับแอป/หน้าเบื้องหลังเกิน 60 วินาทีและต่อใหม่ทันทีเมื่อกลับมาเปิดหน้า
- [ ] **Merge & Release Sign-off:** หลังปรับดีไซน์/ทดสอบบน `192.168.1.51` และ bench ส่วน B ครบทุกข้อด้านบนแล้ว ค่อย merge/PR `feature/frontend-app-3a` เข้า `main`

---

- [ ] **การเก็บข้อมูลใน ThingsBoard และการ deploy จริงบน VPS:** ตอนนี้ข้อมูลไม่มีวันถูกลบ ประมาณ 10 GB ต่อปีต่ออุปกรณ์ แผนอยู่ใน [`thingsboard-data-and-deploy.md`](thingsboard-data-and-deploy.md) ทำหลัง frontend ก่อนเปิดใช้กับลูกค้าหลายราย *(วัดค่า Day-0 บน `192.168.1.51` เมื่อ 2026-12-16: `ts_kv` `3,394,918` แถว รวม 6 partitions `515 MB` — `ts_kv_2026_11` `330 MB`, `ts_kv_2026_12` `182 MB`, `ts_kv_2026_10` `2744 kB`, `ts_kv_latest` `88 kB`; ใช้เทียบอีกครั้งหลังครบ 7 วัน)*
- [ ] **แก้ก่อนใช้ alarm ของ ThingsBoard ส่งแจ้งเตือนจริง:**
  - เหตุการณ์ที่ส่งเข้า outbox ของ MQTT แล้วอาจหายใน 2 กรณี:
    - ลิงก์หลุดเงียบที่ไม่ใช่ Wi-Fi หลุด เช่นเราเตอร์ค้าง บอร์ดรู้ตัวในประมาณ 45 วินาที แล้วส่งไม่ทันใน 300 วินาทีที่ outbox เก็บไว้
    - การบันทึกการ์ด ThingsBoard ใหม่ ซึ่งทิ้ง outbox
  - ring เหตุการณ์บนบอร์ดมี 32 ช่อง จะเต็มเมื่อ ThingsBoard ล่มนานประมาณ 30 นาทีที่อัตรา 1 event ต่อนาที (bench ล่ม 38 นาทีเสีย event เก่าสุด 9 ตัว ตามดีไซน์)
  - ทางแก้ที่เป็นไปได้:
    - ส่งต่อเหตุการณ์จาก `uplink` หลังได้ ack แล้วเท่านั้น (`MQTT_EVENT_PUBLISHED`)
    - ส่งรายการ alarm ที่ยัง active เป็น attribute ให้ ThingsBoard เทียบเอง
    - ขยาย ring
- [x] `clearTs` ของ alarm ใน ThingsBoard เป็นเวลาที่เซิร์ฟเวอร์ได้รับ ไม่ใช่เวลาที่หายจริงบนบอร์ด (`startTs` ใช้เวลาของบอร์ดอยู่แล้ว) ถ้าต้องการเวลาจริง ให้ rule chain ใส่ `ts` ของเหตุการณ์ลงใน alarm details *(แก้แล้ว 2026-12-16 ใน [`thingsboard/rule_chains/fishpump.json`](../../thingsboard/rule_chains/fishpump.json) node `Clear Alarm`: ผสาน `metadata.prevAlarmDetails` เพื่อเก็บรายละเอียดเดิม/ค่า `shop_ack` และเขียน `details.cleared_ts` จากเวลาเหตุการณ์ของบอร์ด; ยืนยันบน `192.168.1.51` ด้วย `tb_event_test.py` 8/8 PASS)*
- [ ] ThingsBoard ไม่เก็บ `alarm_event` เป็น timeseries ถ้า frontend อยากได้ประวัติ ต้องอ่านจาก alarm ของ ThingsBoard
- [ ] ThingsBoard ไม่เก็บสมาชิกที่เป็น null ใน attribute แบบ JSON (เช่น `hardware_map.pending`) frontend ต้องถือว่า field ที่หายไปคือ null
- [ ] ตอนต่อกลับพร้อม event ค้างเต็ม ring outbox ของ MQTT เต็มชั่วคราว: `rules attribute send failed` 2 ครั้ง และ `status send failed` 1 ครั้ง บอร์ดลองใหม่เองแล้วผ่าน ทางแก้: ข้าม `do_state` ใน tick ที่เพิ่งส่ง identity/rules
- [ ] กดบันทึกการ์ด ThingsBoard ขณะลิงก์อยู่ใน backoff มีผลช้าสุดประมาณ 5 วินาที สาเหตุยังไม่ยืนยัน ที่น่าจะเป็นคือ `esp_mqtt_client_destroy` ใน `task_teardown`
- [ ] `hwm_alarm` ต่ำสุด 2136 ระหว่าง ThingsBoard ล่ม (รอบก่อน 2600–2712) ยังเกินงบ 512 สาเหตุยังไม่ชัด
- [ ] `heap_min` อยู่ที่ประมาณ 105–108 KB เกินงบ 100 KB ไม่มาก ต้องวัดใหม่เมื่อเปิด TLS จริง ถ้าตึง ให้ mbedTLS ใช้ PSRAM (`CONFIG_MBEDTLS_EXTERNAL_MEM_ALLOC`)
- [x] **dashboard ทดสอบ:** ปุ่ม `wifi.connect` ส่ง params ตัวอย่าง (`แก้ก่อนส่ง`) ได้ ทำให้บอร์ด stage เครือข่ายที่ไม่มีอยู่และรีบูตฟรี 2 ครั้ง ควรให้ widget ไม่ยอมส่งค่าตัวอย่าง หรือให้เฟิร์มแวร์ปฏิเสธ SSID ที่ไม่เห็นใน scan ล่าสุด *(แก้ฝั่ง widget แล้ว 2026-12-16 ใน [`thingsboard/widgets/fishpump_rpc_panel.json`](../../thingsboard/widgets/fishpump_rpc_panel.json): ปฏิเสธการส่งทุก action ที่ยังมี `"แก้ก่อนส่ง"` และปฏิเสธ `wifi.connect` ที่ `ssid` ว่าง; ทดสอบใน `test_tb_dashboard.py` + deploy ขึ้น `192.168.1.51` แล้ว)*
- [ ] การย้อนกลับเมื่อรหัส Wi-Fi ผิดใช้เวลา 180 วินาที ไม่ใช่ 30 วินาที เพราะ `wifi_manager` ถอยไปเครือข่ายเดิมเองก่อน ปลอดภัยแต่ช้า ทางแก้: ให้ timer 30 วินาทีดูว่าต่ออยู่บน SSID ที่ stage ไว้
- [ ] `pump.config.set` มีเพดาน params 512 ไบต์ เท่ากับ body ของ HTTP กรณียาวสุดของเว็บแอปตอนนี้คือ 475 ไบต์ ถ้าเพิ่ม key ใน config ต้องเช็กเพดานนี้
- [x] ~~การอัปโหลดเฟิร์มแวร์ผ่านเว็บ (`POST /api/ota`) ติดเพดาน 1,966,080 ไบต์ (413)~~ แก้แล้ว 2026-11-21: เพดานตามขนาด slot + 16 ไบต์ IV (`ota_upload_limit`) ยังต้องยืนยันบนบอร์ด ดู `docs/bench-test-release.md` R3
- [x] `tb_ota.py`: เมื่อ upload ล้ม ThingsBoard ทิ้ง package ว่างไว้ ควรลบให้เอง *(แก้แล้ว 2026-12-16 พร้อมตรวจ `--checksum` 64 hex ก่อนสร้าง package และทดสอบใน `test_tb_ota.py`)*
- [x] `tb_ota.py`: ตัวอย่างใน docstring หัวไฟล์ใส่ `--user` หลังคำสั่งย่อย ซึ่ง argparse ไม่รับ (ต้องเป็น `tb_ota.py --user <อีเมล> upload ...`) *(แก้แล้ว 2026-12-16 และยืนยันด้วย `test_tb_ota.py`)*
- [ ] ไม่มีที่รายงาน HWM ของ task `tb_ota` ทางแก้: log ตอน task จบ หรือใส่ใน `BOARD_DIAG`
- [ ] log `OTA firmware validated (PENDING_VERIFY -> VALID)` ขึ้นแม้สถานะเป็น VALID อยู่แล้ว ทำให้อ่าน log สับสน
- [ ] โปรไฟล์ Wi-Fi `Ggggg` บนบอร์ดทดสอบอาจเก็บรหัสที่ผิดไว้ (เหลือจากการทดสอบแทน J4)
- [ ] ตามแผนแพลตฟอร์ม: กฎอยู่ในเฟิร์มแวร์ ส่วน ThingsBoard เก็บข้อมูลและส่งแจ้งเตือน รองรับหลายลูกค้าและหลาย firmware (`identity` มี `fw_type` และ `contract_version` ไว้สำหรับเรื่องนี้)
- [ ] **release pipeline: ยืนยันการรัน CI จริง** (`ci.yml`, `release.yml`, `run_selftest.sh` สำหรับ QEMU ยังไม่เคยรันบน GitHub/Linux) ดู `docs/release/handover.md`
- [ ] **secure boot และ OTA ที่เซ็นลายเซ็น** ตอนนี้คีย์ OTA ฝังใน flash ไม่ได้เข้ารหัส และคีย์เดียวทั้งฝูง จำเป็นเมื่อขายหลายลูกค้า
- [ ] **NVS encryption และ flash encryption ปิดอยู่** (ตรวจ 2026-11-21: `CONFIG_NVS_ENCRYPTION` และ `CONFIG_SECURE_FLASH_ENC_ENABLED` ไม่ได้ตั้งใน `firmware/sdkconfig`, บูต log `NVS init OK (no encryption)`) รหัส Wi-Fi, token ThingsBoard, JWT secret และคีย์ OTA อยู่ใน flash แบบอ่านได้ ใครถือบอร์ดแล้วอ่าน flash ผ่าน USB ได้ก็เห็น partition `nvs_keys` มีแล้วแต่ยังไม่ได้ใช้ ทำพร้อม secure boot และต้องวางแผนก่อน เพราะเปิด flash encryption แล้วย้อนกลับไม่ได้ (eFuse) และ `FLASH.bat` ต้องเปลี่ยนวิธีติดตั้ง
- [ ] **TLS ของ ThingsBoard ก่อนขึ้น VPS:** ThingsBoard OTA ส่งไฟล์ธรรมดาผ่าน MQTT ธรรมดา
- [ ] พิจารณานำของอื่นจากโปรเจกต์เก่า `fish-pump-RelayTimerControl` มาใช้ (`mock_server.py`, `hardware_simulator.py`, `monitor-soak.ps1`, `serial_bridge.py`, `docs/`) ยังไม่ได้ดู
- [ ] ล้างโฟลเดอร์ว่างที่มีแค่ `.gitkeep` (`scripts/`, `scratch/`, `infra/`, `frontend-app/`) และ branch เก่าบน origin เมื่อเจ้าของสั่งเท่านั้น

---

## (d) ข้อเล็กที่ตั้งใจไม่แก้ (minor ที่เลื่อนไว้) พร้อมเหตุผลบรรทัดเดียว

ไม่มีข้อไหนกระทบความปลอดภัยของปั๊มหรือทำให้ข้อมูลหาย เว้นแต่ที่ระบุ

### จากรอบเก็บงานก่อน MQTT (ledger ตามลำดับ task)

**Task 1 (กฎ PENDING / LED level)**
- ไม่มี test ว่าสถานะ FAULT เคลียร์ตัวนับ holding — เหตุผล: โค้ดเคลียร์ทุก verdict ที่ไม่ใช่ HOLD ตามเดิมและมี test ครอบคลุมทางอื่น
- ไม่มี test ตอนตัวจับเวลา hold วนรอบ (wrap) — เหตุผล: ใช้ลบแบบ unsigned เหมือนทุกที่ ผลต่างไม่เกินตัวเลขที่เล็กมาก
- การตรวจ verify เป็น substring อ่อน — เหตุผล: ตัวพฤติกรรมจริงมี test ใน QEMU ตรวจแล้ว

**Task 2 (blob v2)**
- test กรณี record เล็กลงแทบไม่ได้ตรวจอะไร — เหตุผล: spec ต้องการแค่ไม่อ่านเกินและกฎที่ได้ต้องผ่านการตรวจ ผู้ตัดสินให้คงไว้ (ต้นทุนถ้าผิด: test อ่อน)
- ตัวเลข `4` เป็น literal ใน test — เหตุผล: เป็นแค่ขนาด header ของ v1 ใน test เท่านั้น
- คอมเมนต์ header พูดว่า "bad length" — เหตุผล: คอมเมนต์ไม่ตรงนิดเดียว ไม่กระทบพฤติกรรม

**Task 3 (uplink)**
- `connected_cache` อัปเดตเฉพาะตอน `do_attributes` ทำงาน (ค้างค่าเก่าตอน hub ล่ม) — เหตุผล: เป็นข้อมูลแสดงผลใน preview เท่านั้น
- ตอนนาฬิกามาถึงขณะที่เหตุการณ์ถูกปล่อยไปแล้ว ไม่มี log บอกว่าโหมดไม่มี `ts` จบ — เหตุผล: log อย่างเดียว ไม่กระทบข้อมูล
- preview แสดง `waiting_for_clock:false` ตอนถือเหตุการณ์อยู่แต่ sink หลุด — เหตุผล: ตอนนี้ไม่มี sink จริง ค่อยตรวจกับ MQTT
- การตัดสินว่ามี `ts` หรือไม่ซ้ำกันสองที่ (ผลของ step กับ `unix_now`) — เหตุผล: ซ้ำเชิงโครงสร้าง ผลตรงกัน
- `pending_events` ถูกเขียนนอก `s.lock` — เหตุผล: เป็น uint32 ตัวเดียว ฝั่งอ่านใช้แสดงผล race ไม่เป็นอันตราย (โค้ดเดิม)

**Task 4 (LED)**
- แจ้งเตือนเตือน/ข้อมูลที่ยังไม่รับทราบ **บังสีเขียว "AP เปิด"** — เหตุผล: ตั้งใจตามลำดับใน spec และทดสอบที่ `bench-test-pending.md` ข้อ A1
- คอมเมนต์ของ `last_critical_seq` ควรเขียนว่า "ตั้งแต่บูตนี้" — เหตุผล: คอมเมนต์เท่านั้น
- LED ข้อมูลสีน้ำเงินค้างคล้ายสี recovery AP — เหตุผล: ต่างกันที่ค้าง/กระพริบ และ recovery AP ทับแจ้งเตือนเสมอ

**Task 5 (log/diag)**
- ไม่ตรวจค่าที่คืนจาก `esp_task_wdt_add(NULL)` ในทางที่ตั้งค่าแล้ว — เหตุผล: โค้ดเดิมก็ไม่ตรวจ ถ้าล้มจะไม่มี watchdog ของ task หลักแต่ไม่กระทบการทำงาน
- regex ของ verify (PT100 guard, เก็บ handle) เปราะ — เหตุผล: เป็นตัวตรวจเท่านั้น ถ้าโค้ดเปลี่ยนรูปจะเห็นเป็นผลไม่ผ่านให้แก้เอง
- handle ของ task ค้างถ้า init ซ้ำ — เหตุผล: ไม่มีทาง init ซ้ำในเฟิร์มแวร์นี้ ไม่มี task ถูกลบ

**Task 6 (dry-run guard)**
- guard ยังไม่ init ทำให้ได้ 409 "ต้อง stop ปั๊มก่อน" ซึ่งชวนเข้าใจผิด (INVALID_STATE) — เหตุผล: ของเดิม และเกิดเฉพาะ init ล้มซึ่งบอร์ดจะไม่ใช้งานอยู่แล้ว
- log กู้คืนหลัง retry อาจเอ่ยการกระทำที่ถูกแทนไปแล้ว — เหตุผล: log อย่างเดียว สถานะสุดท้ายถูกต้อง
- ตอบ `unavailable` แทน `measure_unavailable` ตาม spec §5 เมื่อ start ผิดพลาดแบบอื่น — เหตุผล (Ruling): ใช้รหัสเดียวกับ 503 อื่นและสาขานี้ตอนนี้เข้าไม่ถึง (ต้นทุนถ้าผิด: เปลี่ยนสตริงเดียว)

**Task 7 (UI การ์ดเดินแห้ง)**
- poll ตอนแท็บกลับมามองเห็นอาจซ้อนกับ poll ที่ค้างอยู่ (GET เกิน 1 ครั้ง) — เหตุผล: เป็นแค่คำขอ GET เพิ่ม 1 ครั้ง

**Task 8 (กระดิ่ง/overlay)**
- การปิด overlay หลังรับทราบใช้สรุปที่จับไว้ตอนกดปุ่ม — เหตุผล: คิดตามเหตุผลแล้วว่าถูกต้อง แต่ยังไม่ได้ทดสอบ และผลเสียถ้าผิดคือ overlay เด้งซ้ำหนึ่งรอบ
- overlay ไม่มี Tab trap (กด Tab ออกไปโฟกัสหน้าหลังได้) — เหตุผล: ไม่กระทบความปลอดภัย ปุ่มทั้งสองอยู่ในลำดับโฟกัสแรกและ overlay ปิดได้ด้วยเมาส์
- session หมดอายุโดยไม่เปลี่ยนหน้า overlay/เสียงจะค้างจนกว่าจะเปลี่ยนเส้นทางครั้งถัดไป — เหตุผล: เกิดเฉพาะ session หมดอายุตอนเปิด overlay ค้างไว้ และหายเองเมื่อ route เปลี่ยน
- `<dialog>` ของ confirm อยู่ top layer จึงเรียงทับ overlay — เหตุผล: ได้ผลที่ต้องการ (กล่องยืนยันรับทราบต้องมองเห็นเหนือ overlay) ไม่ใช่ข้อบกพร่อง

**ค้างจากการตรวจรอบแก้สุดท้าย (ควรแก้เป็นอย่างแรกเมื่อกลับมา เพราะเกี่ยวกับการเปิดปั๊มกลับ)**
- กล่องยืนยันตอนกด "รับทราบทั้งหมด" บน overlay วางเคอร์เซอร์ที่ปุ่ม "ยืนยัน" และไม่กันการกดซ้ำ ถ้าตั้งใจกดปุ่มรับทราบแล้วกด Enter ค้างหรือดับเบิลคลิกเร็ว อาจยืนยันโดยไม่ทันอ่านคำเตือน — เหตุผลที่ยังไม่แก้: ต้องเล็งกดปุ่มรับทราบเองก่อน (การกดปุ่มเดียวโดยไม่ตั้งใจถูกปิดไปแล้ว) และกระบวนการไม่มีรอบแก้ที่สอง; วิธีแก้: ใส่ flag กันกดซ้ำ และโฟกัส "ยกเลิก" ในกล่องนี้ (~6 บรรทัด)
- คำเตือน "ปั๊มน้ำอาจเริ่มทำงานอีกครั้ง" ตัดสินตอนเปิดกล่องยืนยัน ถ้าเดินแห้งตัดในไม่กี่วินาทีที่กล่องเปิดอยู่ จะรับทราบไปโดยไม่มีคำเตือน — เหตุผลที่ยังไม่แก้: ช่วงเวลาไม่กี่วินาที และถ้ายังไม่มีน้ำ ระบบจะตัดซ้ำเอง; วิธีแก้: ตรวจซ้ำตอนกดยืนยัน หรือแสดงคำเตือนทุกครั้งที่มีเหตุวิกฤต
- ถ้าเหตุถูกรับทราบจากเครื่องอื่นระหว่างดึงสถานะ กล่องยืนยันอาจเปิดโดยไม่มี overlay ข้างหลัง — เหตุผล: กดยืนยันก็แค่รับทราบสิ่งที่เหลือ ไม่มีผลเสีย

**ข้อสังเกตเพิ่มเติม (ไม่ใช่ข้อใน ledger)**
- คอมเมนต์ใน `web_server.c` ยังเขียน "poll every 10 s" — เหตุผล: คอมเมนต์ไม่กระทบพฤติกรรม
- กระดิ่งตำแหน่งคงที่มุมขวาบนอาจใกล้ปุ่มสลับธีมบนมือถือ — เหตุผล: bench รอบ pre-MQTT ข้อ 5 ผ่านแล้ว
- เสียง โฟกัส และเลย์เอาต์ ยังไม่ได้ลองบนเบราว์เซอร์จริงกับบอร์ด — เหตุผล: ไม่มีบอร์ด ต้องดูตอน bench (controller ลองด้วย mock API ในเบราว์เซอร์แล้ว)

**แก้แล้วในรอบแก้สุดท้าย (ไม่ต้องทำอีก):** Task 2 คอมเมนต์ layout v1; Task 6 verify เกือบ tautology; Task 7 poll วัดล้มเหลว 5 ครั้งแล้วบอร์ดอาจยังวัดอยู่ (ตอนนี้ sync ใหม่เมื่อ poll สถานะถัดไปสำเร็จ); เสียงบี๊ปค้างในแท็บที่ซ่อน

### จาก milestone 2 ThingsBoard (device_api + RPC, ledger ตามลำดับ task) — ข้อที่แก้แล้วใน final review ไม่ได้ใส่ไว้
- Task 1 (harness golden): "skipped in both" นับเป็น PASS · `cooling_mode_replay` เขียน `auto_enable` ด้วย (ต้องให้ mode กับ auto_enable ตรงกันก่อน capture) · selftest ของไฟล์ case ตรวจไม่กี่ endpoint · `--force` ไม่ข้ามการตรวจ poison (README ไม่บอก) — เหตุผล: เป็นตัวทดสอบ baseline จับไว้แล้ว
- Task 2 (device_api): ขอบ `>= max_params_bytes` ตาราง method เต็ม และ busy ยังไม่มีเทสต์ · mutex ไม่ re-entrant (ห้ามเรียกซ้อน) · init ล้มเหลวแค่ log — เหตุผล: เกิดเฉพาะ OOM ตอนบูต หรือเป็นกติกาที่ verifier ตรวจ
- Task 3 (tb_link RPC): คำขอที่ถูกดึงก่อนรื้อลิงก์ยังเรียก method (แค่ทิ้งคำตอบ) · `too_large`/`busy` ไม่มี log ฝั่งบอร์ด · log status ผิดตอนใช้ memory body · `tb_link_rpc_stack_hwm` เป็น int32_t · race `outbox_get_size` ของ esp-mqtt (upstream) · ชื่อ method ใน log ไม่ได้ทำความสะอาด (ผู้เรียกผ่านการยืนยันตัวแล้ว) · HWM ของ task esp-mqtt ไม่อยู่ใน BOARD_DIAG — เหตุผล: ไม่มีผลต่อปั๊ม แคช RPC ครอบกรณีส่งซ้ำแล้ว
- Task 4: regex ตรวจ ack ใน `verify_alarm_system` ไม่ได้ตรวจจริง (เป็นมาก่อน) · GET ของ HTTP รอ mutex ได้ถึง 5 วินาที (bench F7 ไม่เจอ busy) · `rules.set` ถือ root ไว้ระหว่างเรียก engine · register ซ้ำเมื่อ httpd retry — เหตุผล: bench ผ่าน
- Task 5 (widget/parity): case อ่านไม่ assert `ok` เป็น true · restore อาจทับการแก้จากเว็บที่เกิดพร้อมกัน · ข้อความ RESTORE FAILED ทำให้เข้าใจผิดเมื่ออ่านซ้ำจาก TB ล้มหลัง restore สำเร็จ · เทสต์ widget lookup ครอบแค่ทางสร้างใหม่ · `onInit` ไม่อยู่ใน `ngZone.run` — เหตุผล: เป็นเครื่องมือทดสอบ
- Task 7–10: ไม่มี parity case ระดับ guard INVALID_ARG · `cases_for_selftest()` ซ้ำซ้อน · `api_pump_required_u32/bool` เป็นโค้ดตาย · ควรบันทึกรูปแบบ "omit" ของ parity case · `cooling.mode.set` แบบ no-op บังคับ `auto_enable` · การตรวจ substring ใน verifier อ่อน · case เขียนของ water เป็น no-op พิสูจน์ได้แค่ว่าเรียกถึง · restore ที่รับ 202 แข่งกับการเขียนที่เข้าคิว · ลำดับคำ "offset อุณหภูมิ" ต่างจากเว็บ "อุณหภูมิ offset" — เหตุผล: ความสวยงามของโค้ด/เครื่องมือทดสอบ
- Task 11 (Wi-Fi): parity case connect/disconnect/forget จะทำของจริงถ้า LOCAL_ONLY หรือ guard พัง (ควรมีคำเตือนใน README) · อ่าน `params_from` ล้มแล้วได้ FAIL แทน SKIP · indent · selftest NO_LOCK ไม่ได้ตรวจเพดาน params · ที่มีอยู่ก่อน: `wifi_manager_cancel_scan` คืนค่าโดยไม่ล้าง callback ถ้ารอ mutex 5 วินาทีไม่ได้ (เกิดยาก) — เหตุผล: verifier ตรึง flag ไว้แล้ว
- Task 12: `status.get` ตอน OOM ใช้ memory body ร่วม (อนุมัติแล้ว) · literal `body[512]` ของ hardware.map ซ้ำกับ macro · parity ของ status/uplink อาจกระพริบตอนสถานะเปลี่ยน · `status.get` คัดลอก 2 KB สองครั้ง — เหตุผล: เกิดเฉพาะ OOM หรือแค่ทดสอบ
- Task 13: selftest ของ case เขียน pump ใช้ตัวอย่างคำตอบที่เขียนตายตัว (ถ้าเฟิร์มแวร์เพิ่ม key ต้องแก้ตาม) — เหตุผล: parity บนบอร์ดจริงจับได้อยู่แล้ว

### จาก milestone 3 ThingsBoard (ค่าตั้งเป็น attribute + telemetry สถานะ, ledger ตามลำดับ task) — ข้อที่แก้แล้วใน final review ไม่ได้ใส่ไว้
- Task 1 (helper ใน `uplink_format`): ไม่มีเทสต์ว่า commit key เดิมตอนตารางเต็มจะอัปเดต hash · `uplink_status_flatten` ไม่บอกว่า `out` ห้ามเป็น NULL · ไม่มีเทสต์ค่าผิดชนิดที่ path ของ field · `cache_find` แคสต์ทิ้ง const — เหตุผล: ทางโค้ดถูกต้องแล้ว เป็นแค่ช่องว่างของเทสต์/ความสวยงาม
- Task 2 (write hook): hook ได้ status ของ method แม้การจองคำตอบล้มทีหลัง (ผู้เรียกได้ `DAPI_INTERNAL`) · ไม่มีเทสต์ว่า hook ทำงานนอก lock — เหตุผล: hook แค่ตั้ง flag การ rebuild ส่งเฉพาะ key ที่เปลี่ยนจริง
- Task 3 (`uplink`): ถ้าอ่านค่าตั้งไม่ได้ทั้ง 6 ตัวตอนต่อใหม่ (เกิดได้เฉพาะหน่วยความจำหมด) จะยังไม่ส่งซ้ำจนครบ 60 วินาที · ส่งไม่ผ่านแล้วสร้างใหม่ทุก tick จนลิงก์รับ (ควรมี backoff ประมาณ 5 วินาที) · หลุดแล้วต่อใหม่ภายใน tick เดียวไม่ล้าง cache (เหมือน `do_attributes`) · บล็อก "อ่าน sink_ready ใต้ send_lock" และ "คัดลอก source ใต้ lock" ซ้ำสองที่ · ตัวตรวจ verify เป็นการเทียบข้อความ (lock ซ้อนหรือเรียกผ่าน helper จะผ่าน) · `uplink_set_state_source(NULL)` ไม่รอ builder ที่กำลังทำงาน — เหตุผล: final review ตัดสินแล้วว่าไม่มีผลกับผู้ใช้ก่อน bench
- Task 4 (`tb_state`): ตัวตรวจ `== DAPI_OK` เป็น substring เดียว · อ่านล้มต่อเนื่องได้ WARN ถึง 3 บรรทัดทุก 2 วินาที (ไม่มี rate limit) · อ่าน source ล้มทำให้ watched hash เปลี่ยน จึงส่งสถานะเร็วขึ้นตอนล้มและตอนกลับมา (ห่างอย่างน้อย 2 วินาที) · `DELETE /api/confirm` แจ้งแม้ไม่มีอะไร staged — เหตุผล: ไม่ทำให้ค่าผิด
- Task 5 (parity): ผล follow เป็นแถวแยก `<group>/write <name> follow` · selftest ยังไม่ครอบกรณีเห็นช้ากว่า 3 วินาที, เห็นค่าใหม่แต่ไม่เห็นค่าเดิม, TB เขียนล้มแล้วไม่มีแถว follow · `run_status` เทียบนาฬิกา PC กับ ts ของ ThingsBoard (นาฬิกาเพี้ยนมีผล) · strip ซ้ำสองรอบ · `client_attributes` error ต่อเนื่องเสียเวลาเต็ม 5 วินาทีต่อ follow — เหตุผล: เป็นเครื่องมือทดสอบ
- Task 6 (dashboard): `check_pages` อ่าน `state_cases.json`/`signal_registry.c` นอก try (ไฟล์หายได้ traceback แทนข้อความ) · ตรวจ dashboard ที่สร้างแค่ uid ใน layout · template ของ `pump.config.set` ยังใช้ชื่อเก่า `timer1/2_start_phase` ขณะที่ `load_keys` ใช้ `water_set1/2_start_phase` (มีมาก่อน) — เหตุผล: เป็นเครื่องมือทดสอบ
- final review: ตอนต่อใหม่ ข้อความรวม (identity + rules + attribute 6 ตัว + สถานะ) อาจเกิน outbox 16 KB ประมาณ 0.3 KB จะเห็น "send failed" 1–2 บรรทัดและ `tb_failed` เพิ่มทุกครั้งที่ต่อใหม่ แล้วส่งสำเร็จใน 1–2 วินาที ทางแก้ภายหลัง: ข้าม `do_state` ใน tick ที่เพิ่งส่ง identity/rules

### จาก milestone 4 ThingsBoard (เปลี่ยน Wi-Fi จากระยะไกล, ledger ตามลำดับ task) — ข้อที่แก้แล้วใน final review ไม่ได้ใส่ไว้
- Task 1–2: เทสต์ `strcmp` กับค่าที่อาจเป็น NULL จะ crash แทนการรายงาน FAIL · ตัวแปร `s_connected_hook` อยู่ใต้ comment ของ ack ring · ack ring ใช้ร่วมกับ ack ของ uplink (ถ้าเกิน 8 ตัวใน 50 ms จะรอเต็ม 2 วินาทีแทน) · ตัวตรวจ verify เป็นการเทียบข้อความ ไม่จำกัดในตัวฟังก์ชัน — เหตุผล: ทางโค้ดถูกต้อง เป็นช่องว่างของเทสต์
- Task 3–4: ตัวตรวจว่าไม่ log รหัสผ่านดูแค่บรรทัดเดียว — เหตุผล: โค้ดปัจจุบันไม่ log รหัสผ่าน
- Task 5: selftest ปักหมุด case static IP แค่ว่ามี ip และ gateway · บรรทัด README ปนภาษาอังกฤษ · commit 4924c28 selftest แดง (squash ตอน merge) — เหตุผล: เป็นเครื่องมือทดสอบ
- final review: ถ้าโปรไฟล์ครบ 5 แล้ว การบันทึกเครือข่ายใหม่จะดันโปรไฟล์ index 0 ออก ถ้า index 0 เป็น auto เดิมและการตั้ง auto ใหม่ล้ม (ต้อง NVS หรือ heap ล้ม) การย้อนกลับจะบูตเป็น AP อย่างเดียว ทางแก้: จำ SSID ของ auto เดิมแล้วหา index ใหม่หลังบันทึก หรือห้ามดันโปรไฟล์ auto ออกช่วง staging — เหตุผล: ต้องมี NVS/heap ล้มก่อน
- final review: ตัวตรวจ verify ว่า `nvs_store_commit_staging` คืน 0 เมื่อบันทึกล้ม ผ่านได้แม้โค้ดเก่า (เจอ `return 0` ของ type 2) ควรจำกัดในส่วน type 1 · array โปรไฟล์บน heap ถูก free โดยไม่ memset (มีรหัสผ่านอยู่ข้างใน) · selftest QEMU ไม่ link `nvs_store` จึงยืนยัน F1 ได้แค่บนบอร์ด (bench J4)
- final review: ช่วง boot ที่ staged `wifi.profiles.setauto` คำนวณ index จาก overlay แต่ตั้งกับรายการจริง · `/api/confirm` ของเว็บ (type 1) บันทึกโปรไฟล์แต่ไม่ตั้ง auto และไม่ดูค่าที่ commit คืน · `commit_staging` ไม่ดูว่าล้าง `stg_type` สำเร็จไหม · GOT_IP ตอน boot ที่ staged เขียนทับ credential เดิมด้วยเครือข่ายที่ stage · RPC เดิมถูกส่งซ้ำหลังเกิน 30 วินาทีหลังย้อนกลับจะ stage อีก (widget ใช้ RPC 10 วินาทีแบบไม่ persistent) — เหตุผล: มีมาก่อนหรือไม่ทำให้บอร์ดหลุด

### จาก milestone 5 ThingsBoard (อัปเดตเฟิร์มแวร์จาก ThingsBoard)
- ข้อย่อยที่ reviewer พบและเลื่อนไว้ (ledger ของ milestone 5; final review ดูแล้วว่าไม่มีข้อไหนต้องแก้ก่อน bench)
  - Task 1 (parser ของ `fw_*`)
    - ยังไม่มีเทสต์ที่ปักว่า push ที่มีข้อมูลแต่ไม่มี `fw_title` ได้ NONE ไม่ใช่ CLEARED เช่น `{"foo":1}` หรือ `{"deleted":[]}`
    - ยังไม่ได้กำหนดว่า `{"shared":5}` ควรได้ผลอะไร (ตอนนี้ได้ NONE ซึ่งไม่เป็นอันตราย)
    - push ที่มีทั้ง `deleted:["fw_title"]` และ `fw_title` ใหม่ในข้อความเดียวกันจะได้ CLEARED แต่ ThingsBoard ส่งสองอย่างนี้แยกข้อความกันอยู่แล้ว
  - Task 2
    - topic ที่ copy ไว้ให้ data hook ไม่มี NUL ปิดท้าย (ทุกจุดที่ใช้ยึด `topic_len` อยู่แล้ว)
    - verify ยังไม่ครอบคลุมรายละเอียดการ route: ขีดจำกัด 63 ไบต์, ประตู token session, filter string และ QoS
  - Task 3
    - ลำดับ include ของ `ota_lock.h` ไม่ตามตัวอักษร
    - check ที่นับจำนวน release ดูตำแหน่งไม่ได้
    - ไม่มี log ตอน commit NVS ล้ม
  - Task 4
    - hook รายงานผ่าน `tb_link_publish` ทำให้ลำดับ lock สลับกัน (`client_lock` ภายใต้ `MQTT_API_LOCK`) แต่ถูกจำกัดไว้ที่ 200 ms และเป็นทางที่เกิดน้อย ทางแก้: enqueue บน `ev->client` จาก handler เหมือน `rpc_reply_from_handler`
    - `bad_attributes` ถูกรายงานแม้ตอนกำลังดาวน์โหลด
    - `psa_hash_finish` ล้มแล้วกลายเป็น `checksum_mismatch` ซึ่งเป็นรหัส final (`write_failed` เหมาะกว่า)
    - memcpy ทีละไม่เกิน 2 KB ทำอยู่ใน critical section
    - verify บางข้อผูกกับชื่อตัวแปร
  - Task 5
    - ไม่ได้ดูผลของ `esp_timer_stop` ถ้า timer ยิงไปแล้วพอดีที่ 5 นาที จะ mark valid ชนกับการย้อนกลับ ทางแก้: ข้ามการ mark ถ้าได้ `INVALID_STATE` แก้ได้ในราว 3 บรรทัด
    - ข้อความ log "5 min" เขียนตายตัว ไม่ได้อ่านจากค่าคงที่
  - Task 6
    - selftest ของ `tb_ota.py` ไม่ครอบคลุมการแบ่งหน้า (paging) ตอนค้น package และกรณี error
    - ไม่ได้ตรวจว่า `--checksum` เป็น hex 64 ตัว
    - README ไม่มีคำสั่ง build test-block (มีใน `device-api.md` 12.5)
  - final review
    - callback ของ rollback รันบน stack ของ esp_timer ขนาด 3584 ไบต์ (ให้ดูใน K4 ว่าไม่ panic)
    - ระหว่างรอยืนยัน 5 นาที ช่วงรอก่อนต่อใหม่ยังเพิ่มขึ้นได้ถึง 60 วินาที ถ้าใช้ 5 วินาทีคงที่เหมือนตอน staging ภาพที่ดีจะได้ลองต่อมากขึ้น
    - ถ้าไฟดับระหว่าง `nvs_store_set_tb_ota_pending` กับ `esp_ota_set_boot_partition` บอร์ดจะรายงาน `rolled_back` ผิด (ไม่เป็นอันตราย)

### จากระบบป้องกันปั๊มเดินแห้ง (รีวิวส่วน 4 และ 7) ที่ Task 6–7 ไม่ได้แก้

(ข้อที่แก้แล้วในรอบนี้: การซ่อม raise/clear ของแจ้งเตือน, การอ่าน flow switch ไม่ได้ตอนวัด, ช่วงตัวเลขในการ์ด, ข้อความอธิบายเมื่อช่วงเปิดสั้น, poll ตอนซ่อนแท็บ, ฟอร์มไม่เติมค่าหลัง 503, poll วัดล้มเหลว, ข้อ "4." ซ้ำ, ขั้น bench stop ระหว่าง WAIT)

- Task 1: test ค่าขอบบางตัว, `NULL cfg` ไม่ถูกตรวจ, เทียบ uint64 กับค่าคงที่ int — เหตุผล: เรียกจากภายในด้วยค่าที่ผ่านการตรวจแล้วเสมอ
- Task 2: ลด `dry_trip_sec` ต่ำกว่า accum ที่ค้างจะ trip ใน tick ถัดไป; ค่า ack = accum บางส่วน; `dt` ไม่มีขอบบนถ้า scheduler ค้าง; ช่องว่างของ test (ack ใน DISABLED, สายขาดกลางคัน, ลด `max_retries` ระหว่าง WAIT) — เหตุผล: เป็นพฤติกรรมที่ปลอดภัย (ตัดเร็วขึ้น ไม่ใช่ช้าลง) และเกิดเฉพาะแก้ค่าระหว่างทำงาน
- Task 3: verify ไม่พิสูจน์ว่าไม่มี callback ก่อน Give; `on_ack` เป็น NULL ได้ `acked:1`; คอมเมนต์เก่า `alarm_presets.c:18-19`; engine ไม่มี runtime test — เหตุผล: ตัวตรวจ/คอมเมนต์ และ engine ต้องมี FreeRTOS+NVS จึงทดสอบบน QEMU ไม่ได้
- Task 4: regex verify ผ่านด้วยคอมเมนต์; เงื่อนไข inhibit เขียนซ้ำ 3 ที่; `on_phase` ซ้ำกับ `start_phase`; header ไม่อธิบายกรณี `resume=false && running`; คอมเมนต์ `:429`; ไม่มี log ตอน inhibit; `active_set` หยุดเปลี่ยนตอน inhibited; `water_test(false)` ถูกปฏิเสธเมื่อ faulted; ไม่มี runtime test ของ `pump_control`; `notify_state_changed` ถูกเรียกใต้ mutex — เหตุผล: ทั้งหมดไม่กระทบพฤติกรรม และ "ห้ามเปลี่ยนพฤติกรรมปั๊มในรอบนี้"
- Task 5: อ่านสถานะล้มแล้วป้อน `relay_on=false` (เริ่มหน้าต่างผ่อนผันใหม่); flow_switch ยังไม่ init → ตัดเสมอ (fail-safe); flag resume ลดระดับเมื่ออ่านสถานะตอน ack ล้ม; โหลด NVS สองครั้งตอนบูต; `portMAX_DELAY` บน `s_apply` ใน HTTP path; `pending_off` ล้างผ่านสถานะสำรอง; init พลาดหลัง register ไม่มีทางออก (อยู่ฝั่งปลอดภัย); `t0` นับหลัง `water_test` คืนค่า; `ESP_LOGE` ใน `persist_failed`; persist ตอนล็อกพลาดไม่ถูกลองใหม่; verify อิงชื่อ — เหตุผล: ทั้งหมดเป็นกรณีขอบหรือเกิดเฉพาะความล้มเหลวของระบบที่ fail-safe อยู่แล้ว และการแก้แตะเส้นทางควบคุมปั๊ม
- Task 6: start ตอนปั๊มทำงานอยู่และ inhibited ได้ 409 แทน `already_running` (ตั้งใจ); verify ไม่ตรวจว่า stop ไม่ถูกบล็อก — เหตุผล: การเปลี่ยน API ที่ตั้งใจ / ตัวตรวจ
- Task 7: รายการฟังก์ชันใน `test_ui` ไม่ครบและไม่เช็กข้อความไทย; การจัดการ class `is-warn`; GET resume มาช้าหลังออกจาก dashboard อาจ poll หน้าที่ซ่อน 1 ครั้ง; GET resume ล้มทำให้ปุ่มวัดเปิดใช้อีกทั้งที่อาจยังวัดอยู่ — เหตุผล: เกิดยากและผลเสียแค่ข้อความ "กำลังวัดอยู่"
- Task 8: regex ตรวจลำดับ lock ยังอ่อน; ไม่มีคอมเมนต์ว่าการตรวจบนสำเนาพึ่ง `write_lock` — เหตุผล: ตัวตรวจ/คอมเมนต์
- final review: guard กับ alarm engine สถานะไม่ตรงกันเพราะหน่วยความจำไม่พอ ไม่มีการซ่อมเอง — เหตุผล: Task 6 ซ่อมกรณี raise/clear ถูกปฏิเสธแล้ว (ลองซ้ำทุก tick) ที่เหลือคือกรณีที่ engine ล้มถาวรซึ่งหายากมาก
- final review: สถานะ guard/pump ไม่ทันกันตอนจบ WAIT ทำให้ start ล้มแล้วเรียก `stop_water` — เหตุผล: หายาก และผลคือปั๊มหยุดอยู่ (ฝั่งปลอดภัย)

---

## (e) ลำดับที่แนะนำเมื่อกลับมา

1. ทำ frontend แล้วให้ลูกค้าดู
2. วัดขนาดฐานข้อมูลจริงของ ThingsBoard 7 วัน แล้วตัดสินนโยบายเก็บข้อมูล ([`thingsboard-data-and-deploy.md`](thingsboard-data-and-deploy.md))
3. แก้ข้อจำกัด outbox และ ring ของเหตุการณ์ในข้อ (c) ก่อนใช้ alarm ของ ThingsBoard ส่งแจ้งเตือนจริง
4. โปรเจกต์ deploy บน VPS (TLS, backup, ลูกค้าหลายราย) แล้วทำ bench ข้อ A7
5. ต่อเซนเซอร์จริงแล้วทำ bench ส่วน B: PZEM → pH → จูน preset 3 ข้อ → ปั๊มจริงและ flow switch → จูนระบบป้องกันเดินแห้ง
6. หลังรู้พฤติกรรมจริงของ Chiller ค่อยออกแบบระบบป้องกัน Chiller
7. buzzer บนบอร์ด เมื่อตัดสินใจเรื่อง GPIO และฮาร์ดแวร์
