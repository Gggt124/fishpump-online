# งานที่เหลือทั้งหมด & Cloud Handoff (`Status & Delete-Zone`)

อัปเดต: 2026-12-31 · Branch: `feature/pre-deploy-readiness` (แยกจาก `main` `981e8f9` — `main` คงสะอาดเหมือนเดิม; เตรียมพร้อมทั้ง Frontend / ThingsBoard / Firmware ก่อนทดสอบ deploy จริง)

> **ข้อตกลง PR (2026-12-31):** งานบน `feature/pre-deploy-readiness` ยังไม่เสร็จ — **ห้ามเปิด/ทำ/เสนอ Pull Request หรือ Merge เข้า `main` จนกว่าเจ้าของงานจะสั่งเอง** (PR #8 ที่เปิดไปก่อนหน้าเพื่อทดสอบ CI — ผ่านครบ `checks`/`frontend`/`notify` — ถูกปิดไว้แล้วโดยเก็บ branch บน GitHub ต่อไป)

เอกสารนี้เป็น **Canonical Status Owner** สำหรับงานที่ยังค้างอยู่ ณ ปัจจุบัน (ควบคู่กับ `docs/backlog/after-frontend.md` สำหรับรายละเอียดเฟิร์มแวร์/ข้อ minor เดิม)

> **สถานะสภาพแวดล้อม (2026-12-31):**
> - **กลับมาอยู่วง LAN เดิมแล้ว (`192.168.1.51`):** เครื่องนี้คือ `192.168.1.51` **อัปเดตและรันล่าสุดแล้ว** — `fishpump-app` (re-deploy `frontend-app/dist` ล่าสุดรวม CSS fix 3 จุด, `dist identical`, `HTTP 200` + security headers ครบ), `tb-node` (เปิด `SQL_TTL_*` 90 วัน `7776000` s แล้ว, `tb-postgres` ไม่ถูกแตะ, `:8080/login` → `200`), `fp-notify` (`healthy`, `/notify/health` → `ok`) · บอร์ดทดสอบ `192.168.1.43` ยังไม่ตอบ ping ในรอบนี้
> - **หมายเหตุ `fp-notify` (2026-12-31):** SQLite มี `telegram_links` สถานะ `linked` 1 บัญชี, `mode = {"telegram":"poll","email":"dryrun"}` และ `SMTP_*` ยังว่างอยู่ · ใน log พบ `tg-poller` เจอ `UND_ERR_CONNECT_TIMEOUT` เป็นช่วงๆ ทุก ~1–10 นาทีบน Wi-Fi ขณะที่ request ปกติต่อไป `api.telegram.org` ได้ `200`
> - **CI (`.github/workflows/ci.yml`):** เพิ่ม job `notify` (`npm ci`, `typecheck`, `test`, `build` บน Node 24) แล้ว — รันยืนยันในเครื่องด้วย Docker `node:24-alpine` ผ่าน `5/5` ไฟล์ (`34/34` tests) · ผล GitHub Actions ล่าสุดของ `main` (`981e8f9`): `checks` = success, `frontend` = success
> - **Playwright E2E 8 ไฟล์ที่ค้าง (2026-12-31, Docker Chromium `mcr.microsoft.com/playwright:v1.65.1-noble`):** รันครบแล้วทั้ง `alerts`, `bench`, `layout`, `pond`, `pump`, `start`, `stepper`, `ui-gallery` (แก้ stale assertions ตาม Archive Flags + `/start` 3 ขั้นตอน และแก้บั๊ก CSS ล้นขอบ `360 px @ 200%` 3 จุดใน `chart.css`, `status.css`, `pond.css` → `guard` `33/33`, `typecheck` 0 errors, `lint` 0 errors / 59 warnings, `size` `245.64 KB` gzip / งบ `250 KB`)
> - **ThingsBoard Infra & `ts_kv` Day-15 (2026-12-31):** เพิ่ม `infra/thingsboard/` (`docker-compose.yml` pin `4.3.1-latest`, `SQL_TTL_*` 90 วัน, `setup.sh` ปฏิเสธ placeholder password, `README.md`, `.env.example`, `.gitignore`) · วัด `ts_kv` จริง: **`5,100,089` แถว** (`+1,705,171` ใน 15 วัน ≈ `113.7k` แถว/วัน), รวมทุก partition + index **`1,210 MB`** (`ts_kv_2026_12` table-only `442 MB` เทียบ `182 MB` Day-0)
> - **Firmware (`0.5.0`, build ด้วย ESP-IDF v6.0.1 ผ่าน `0x1f8170` bytes, 44% free):** แก้ `uplink.c` (skip `do_state` ใน tick ที่เพิ่งส่ง identity/rules), `app_main.c` (log `PENDING_VERIFY -> VALID` เฉพาะตอนเป็น `PENDING_VERIFY` จริง), `tb_ota.c` (log stack HWM ก่อน reboot/exit), `static/app.js` + `static_compressed/` (focus ปุ่ม "ยกเลิก" เมื่ออันตราย + กันกดซ้ำใน `alarmCriticalAck`) · `verify_*.py` + unit tests (`firmware/scripts` + `thingsboard` `40 tests, skipped=1`) ผ่านครบ
> - **ไฟล์ Local-only ที่ยังไม่ track:** `frontend-app/e2e/zz-shots.spec.ts`, `design/HANDOFF.md`, `design/audit-*.md`, และไฟล์ `*-draft.html` ใน `design/opendesign/`
> - **Firmware `0.5.0` Bench:** ผลรอบที่ 1 ใน [`docs/bench-test-firmware-0.5.md`](../bench-test-firmware-0.5.md) ผ่าน **B1–B8** ครบแล้ว เหลือเฉพาะ B8 ข้อ 3 `--writes` ที่ไม่บังคับ

---

## 0. สถานะฝั่ง Frontend & Delete-Zone (บทบาท `Status` ใน Living Docs)

- **โครงสร้างเอกสาร Frontend:** [แผนที่โค้ด (`map.md`)](../frontend/map.md) · [ประวัติการตัดสินใจ (`history.md`)](../frontend/history.md) · [คู่มือ Agent (`frontend-app/AGENTS.md`)](../../frontend-app/AGENTS.md)
- **สถานะตรวจอัตโนมัติล่าสุด (`frontend-app`, 2026-12-26):** `tsc`, `oxlint` (0 errors, 59 warnings), `guard` (`33/33`), `vite build` (+ PWA `sw.js`), `npm run size` (`245.66 KB` gzip / งบ `250 KB`), full `vitest` (`118/118` ไฟล์, `2,048/2,048` tests), `e2e/mock-tb/server.test.mjs` (`63/63`), Playwright E2E เฉพาะชุด `graph`/`settings`/`shop`/`login` (`54/54` หลังปรับ assertion ตาม archive flags `powerCost`/`pondPeople`), `notify/` (`34/34`), `thingsboard/` (`40/40`) — **คงค้าง: E2E อีก 8 ไฟล์ที่ยังไม่รันรอบนี้ (`alerts`, `bench`, `layout`, `pond`, `pump`, `start`, `stepper`, `ui-gallery`), re-deploy LAN และตรวจบนมือถือจริงเมื่อกลับวง LAN เดิม (`§1`)**

### Archive-Zone (ฟีเจอร์ที่พักไว้ชั่วคราวด้วย Flag)

- ทะเบียนกลาง (อ่านง่ายสำหรับมนุษย์): [`docs/frontend/archived-features.md`](../frontend/archived-features.md)
- ตอนนี้ปิด/ซ่อนผ่าน [`frontend-app/src/app/features.ts`](../../frontend-app/src/app/features.ts): `shopStaff` (ระบบช่าง/ช่างประจำบ่อ/สิทธิ์หลายบทบาท), `familyRole` (ยุบ `family` เป็น `customer`), `shopExtendedInfo` (ข้อมูลร้านแบบเต็ม/เวลาเปิดร้าน/ข้อมูลช่าง — หน้าติดต่อลูกค้าใช้หน้า `/settings/contact` รวมศูนย์แสดงชื่อร้าน+ข้อความ+ช่องทางโทร/Facebook/Line), `shopChromeBox` (กล่องสรุปร้านใน Sidebar `/shop`), `powerCost` (ซ่อนราคา/บาท/ค่าไฟต่อหน่วย โดยคง `kWh`/`W`/`V` ไว้) และ `pondPeople` (ซ่อนระบบคนดูบ่อร่วมหลายคน) — ค่าปัจจุบันเป็น `true` ทั้งหมด
- **ต่างจาก Delete-Zone:** ห้ามลบไฟล์/โค้ดที่ระบุในทะเบียนนี้ เพราะเป็นเพียงการพักไว้และต้องเปิดคืนได้ด้วยการตั้ง flag เป็น `false` (ดูขั้นตอนและไฟล์ที่เกี่ยวข้องใน [`archived-features.md`](../frontend/archived-features.md))

### Delete-Zone (สิ่งที่ตั้งใจลบทิ้งถาวร — ห้าม agent สร้างกลับคืน)

| ไฟล์ / แนวทางที่ถูกถอด | เหตุผลที่ถอด | ของใหม่ที่ใช้แทน | เงื่อนไขทบทวน |
|---|---|---|---|
| `src/ui/legacy/`, `src/screens/legacy/`, `src/styles/legacy/` | จบ Phase 6 ย้ายหน้าจอทั้งหมดมาใช้ระบบ F | `src/ui/`, `src/screens/*`, `src/styles/f/*`, `src/styles/f/login.css` | ห้ามสร้างกลับ (บังคับตรวจใน `src/arch.test.ts`) |
| `src/app/theme.tsx`, `<OldLook>` wrapper และสไตล์ Login Koi/Gold แยกเดิม (`.lg` / `src/styles/login.css`) | เลิกใช้ wrapper legacy และย้าย Login/Splash เข้า F Design System (Concept B, `354a4a7`) | `CustomerF` / `ShopF`, `AppStatus.tsx`, `resolvedTheme.ts`, `guestTheme.ts`, `src/styles/f/login.css` | ห้ามสร้างกลับ |
| การใช้ `motion` package ใน `src/ui/Ticker.tsx` | กินขนาด bundle เกินงบ `250 KB` gzip | `requestAnimationFrame` cubic tween ใน `Ticker.tsx` | เพิ่ม library ได้ต่อเมื่อยังต่ำกว่างบและมี ADR |
| กราฟไฟฟ้าแบบแท่งซ้อน (stacked bars) ใน `/graph` | ผู้ใช้ทดสอบแล้วดูเวลาและเทียบ 2 เครื่องยากสำหรับลูกค้าทั่วไป | `LineChart` 2 เส้นมีแกน X/Y ใน `GraphViews.tsx` | เปลี่ยนกลับเฉพาะเมื่อเจ้าของยืนยัน |
| ยิง `alarms.rules.set` / `.delete` (`1000..64999`) ด้วย `useBoardSave` | ถูก `Direct RPC allowed?` ใน rule chain บล็อก | `useShopSave` (`applyViaShop`) ใน `ShopRulesPanel.tsx` | เปลี่ยนเฉพาะเมื่อเปลี่ยน `rpc_policy.json` |

---

## 1. ทดสอบจากการใช้งานจริงบน LAN (`192.168.1.51`) *(กลับมาวง LAN เดิมแล้ว — 2026-12-31)*

- [x] **ตรวจ/Re-deploy ชุดล่าสุดขึ้น `192.168.1.51` (2026-12-31):**
  - `fishpump-app`: re-deploy `frontend-app/dist` ล่าสุด (รวม CSS fix 3 จุดใน `chart.css`, `status.css`, `pond.css`) และ `nginx.conf` แล้ว (`dist identical`, `HTTP 200` พร้อม security headers ครบ: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Content-Security-Policy`, `Cache-Control: no-cache`)
  - `tb-node`: เพิ่ม `SQL_TTL_*` (`7776000` s = 90 วัน, สำรอง compose เดิมที่ `docker-compose.yml.bak-20261231`) และ recreate เฉพาะ `thingsboard-ce` แล้ว (`tb-postgres` healthy ไม่ถูกแตะ, `:8080/login` → `200`)
  - `fp-notify`: ตรงกับ `notify/` (0 diff ทั้ง root และ `src`), container healthy (`mode: {"telegram":"poll","email":"dryrun"}`)
  - **สังเกต:** log ของ `fp-notify` พบ `[tg-poller] error: fetch failed` (`UND_ERR_CONNECT_TIMEOUT`) ต่อเนื่องเป็นช่วงๆ ทุก ~1–10 นาทีบน Wi-Fi (ควรเฝ้าดูระหว่างทดสอบครบวงจร)

- **ทดสอบแจ้งเตือน Telegram จริงกับ `@Notify_FP01_bot`:**
  - [x] เชื่อม Telegram (`@Notify_FP01_bot`) และส่งข้อความทดสอบผ่านแล้ว (2026-12-16; ลิงก์ใน DB ปัจจุบัน 1 บัญชี สถานะ `linked`)
  - [ ] **รอทดสอบครบวงจร (ต้องล็อกอิน ThingsBoard / สร้าง alarm จริง):** เกิด alarm → ได้รับข้อความ Telegram → กดรับทราบ (`ack`) ในแอป → ข้อความเดิมแก้เป็น `✓ รับทราบแล้วโดย ...` (`editMessageText`) → alarm หาย (`cleared`) → ได้ข้อความหาย *(outbox 55 แถวเดิมใน DB เป็น `email` รอบ `2026-12-16` ทั้งหมด)*
- [ ] **ทดสอบพฤติกรรมมือถือจริงผ่าน LAN ([`bench-test-pending.md`](../bench-test-pending.md) A8):**
  - หน้า Login (`/login`) และติดตั้งเป็น PWA (standalone mode)
  - เปิดหน้าควบคุมแล้วสลับไปแอปอื่น / พับหน้าจอเกิน 60 วินาที → WebSocket ตัดอัตโนมัติ และกลับมาเปิดแอปแล้วข้อมูลสดอัปเดตเองโดยไม่ต้องรีเฟรช
- [ ] **ตั้งค่าและทดสอบอีเมลจริง (`SMTP_*`) ใน `~/infra/fp-notify/.env` (ถ้าต้องการใช้อีเมล):**
  - ตอนนี้ `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_FROM` ยังว่างอยู่ (`email: dryrun`)
  - ใส่ค่าแล้ว restart `fp-notify` → ทดสอบส่งอีเมลแจ้งเตือนปกติ + กรณีผู้ใช้บล็อกบอท Telegram (`403`) แล้วสลับไปส่งอีเมลสำรองอัตโนมัติ
- [ ] **ThingsBoard Shop Path — ข้อ G7 ([`bench-test-tb-shop-path.md`](../bench-test-tb-shop-path.md)):**
  - สร้างผู้ใช้ของ customer `ลูกค้าทดสอบ` แล้วรัน `python3 thingsboard/rpc_guard_test.py --user <tenant-admin-email> --customer-user <customer-email>` (ไม่ต้องใช้บอร์ดจริง)

---

## 2. ฐานข้อมูล ThingsBoard, Retention และเตรียมขึ้น VPS

แผนละเอียดอยู่ใน [`thingsboard-data-and-deploy.md`](thingsboard-data-and-deploy.md)

- [x] **วัดขนาดฐานข้อมูล `ts_kv` ครบ 15 วันและเพิ่ม config TTL 90 วันใน repo (2026-12-31):**
  - Day-0 (`2026-12-16`): `3,394,918` แถว · table-only `515 MB`
  - Day-15 (`2026-12-31`): **`5,100,089` แถว** (`+1,705,171` แถวใน 15 วัน ≈ `113.7k` แถว/วัน) · `ts_kv_2026_12` table-only `442 MB` (`+260 MB`), **รวมทุก partition + index `1,210 MB`**
  - เพิ่ม `infra/thingsboard/` (`SQL_TTL_TS_ENABLED=true`, `SQL_TTL_TS_TS_KEY_VALUE_TTL=7776000` 90 วัน — ยืนยันชื่อ env var จาก `thingsboard.yml` ใน `tb-node:4.3.1-latest`) **และนำ `SQL_TTL_*` ขึ้นใช้จริงบน `tb-node` ของ `192.168.1.51` แล้ว** (เหลือกำหนดนโยบายกลุ่ม A/B/C ใน rule chain ถ้าต้องการแยกอายุแต่ละกลุ่ม)
- [ ] **เตรียม Deploy จริงบน VPS (ก่อนเปิดใช้ลูกค้าหลายราย):**
  - Domain + HTTPS Reverse Proxy (และสลับ Telegram จาก `poll` เป็น `webhook` ถ้าต้องการ)
  - MQTT TLS พอร์ต `8883` + ใบรับรองจริง (รวมทดสอบ OTA ผ่าน TLS; ตอนนี้ OTA ส่งไฟล์ผ่าน MQTT ธรรมดา)
  - เปลี่ยนรหัสผ่านบัญชีเริ่มต้นของ ThingsBoard (`sysadmin` และ `tenant`), ปิดพอร์ตที่ไม่ใช้, ตั้ง Tenant Profile quota/TTL
  - สคริปต์เพิ่มลูกค้าใหม่ / multi-tenant (สร้าง customer, user, label บ่อ, assign อุปกรณ์) และระบบ backup `pg_dump` + เฝ้าดูพื้นที่ดิสก์/สถานะอุปกรณ์ offline
  - [x] วาง `docker-compose.yml` ของ ThingsBoard อย่างเป็นทางการใน repo (`infra/thingsboard/` บน branch `feature/pre-deploy-readiness`, ปรับจาก `setup_thingsboard_docker_compose`)

---

## 3. ทดสอบบนบอร์ดจริง ([`docs/bench-test-pending.md`](../bench-test-pending.md) & [`docs/bench-test-firmware-0.5.md`](../bench-test-firmware-0.5.md)) *(ข้อที่ต้องต่อ `192.168.1.51` เลื่อนจนกว่าจะกลับวง LAN เดิม)*

### ส่วน A — ทำได้โดยไม่ต้องต่อเซนเซอร์ (บอร์ด `192.168.1.43`)
- [ ] **A1:** LED staging (อำพันกระพริบ) ทับสีแจ้งเตือน และ LED ภายนอก GPIO 39 ตาม AP
- [ ] **A2:** ป้องกันเดินแห้ง — ต่อจัมเปอร์ GPIO 9–GND กลับเข้ามาก่อนหมดเวลารอลองใหม่ (1 นาที) แล้วปั๊มฟื้นกลับอัตโนมัติ
- [ ] **A3:** ป้องกันเดินแห้ง — serial log ระหว่างรอ 20 นาทีต้องไม่รก (1 บรรทัดต่อการเปลี่ยนสถานะ)
- [ ] **A4:** เปลี่ยน Wi-Fi จาก ThingsBoard (`wifi.connect`) แบบเต็มด้วย AP ตัวที่สองใน LAN เดียวกัน
- [ ] **A5:** ThingsBoard OTA กรณี `fw_checksum` ไม่ตรง → ต้องรายงาน `FAILED` / `checksum_mismatch` และไม่รีบูต
- [ ] **A6:** หยุด/เริ่ม `tb-node` แล้วจับเวลาการต่อกลับอัตโนมัติภายใน 60 วินาที
- [ ] **A7:** MQTT TLS ใบรับรองไม่น่าเชื่อถือ (`tls: server certificate not trusted`) — ทำหลังเปิดเซิร์ฟเวอร์ TLS

### ส่วน B — ต้องต่อเซนเซอร์ / อุปกรณ์จริง
- [ ] **B1:** PZEM-004T ×2 (ปั๊มน้ำ UART0 และ Chiller UART1): เช็กกระแส/แรงดัน/ความถี่/PF, ถอดสายขึ้นแดง, รีเซ็ต kWh
- [ ] **B2:** หัววัด pH SEN0708 + RS485_TTL (**VCC 3.3 V เท่านั้น**): คาลิเบรต 2 จุด (4.01 / 9.18), ตรวจ 6.86, offset, ถอดสาย A/B
- [ ] **B3:** จูนค่า preset แจ้งเตือนด้วยกระแส/กำลังไฟจริง (ปั๊มน้ำ, Chiller standby/ทำงาน, เพิ่มกฎกระแสปั๊มสูงเกิน, ทดสอบรีเลย์ค้าง)
- [ ] **B4:** ปั๊มน้ำ + flow switch + ลูกลอยจริงในท่อ: วัดเวลาล่อน้ำ (`วัดให้`), จูน `prime_sec` / `dry_trip_sec` / backoff

---

## 4. งานฮาร์ดแวร์ / ฟีเจอร์ใหม่ที่รอการตัดสินใจ

- [ ] **Buzzer บนบอร์ด:** เลือกขา GPIO และต่อฮาร์ดแวร์จริง (ปัจจุบันเสียงเตือนดังผ่านเบราว์เซอร์เท่านั้น)
- [ ] **ระบบป้องกัน Chiller:** ออกแบบ spec ใหม่และพัฒนาหลังทราบพฤติกรรมไฟและกระแสจริงของ Chiller จาก bench ส่วน B
- [ ] **ตัวเลือกกลับขั้ว flow switch:** เพิ่มการตั้งค่ากรณีสวิตช์ไหลจริงเป็นแบบ NC (ปัจจุบันรองรับ NO)

---

## 5. งานปรับปรุงฝั่ง `firmware/` และความปลอดภัยก่อนจำหน่ายจริง

รายละเอียดเชิงลึกอยู่ใน [`after-frontend.md`](after-frontend.md) หมวด (c):

- [ ] **ลดโอกาส `alarm_event` หายเมื่อเครือข่ายมีปัญหา:**
  - ปรับการส่ง event จาก `uplink` เฉพาะเมื่อได้ MQTT puback (`MQTT_EVENT_PUBLISHED`), ขยาย ring buffer เกิน 32 ช่อง หรือส่ง active alarms attribute ให้ ThingsBoard เทียบ
- [ ] **ปรับจูน MQTT/Wi-Fi/OTA ในเฟิร์มแวร์:**
  - [x] ข้าม `do_state` ใน tick ที่เพิ่งส่ง identity/rules (`firmware/components/uplink/uplink.c`, `feature/pre-deploy-readiness`) เพื่อลด outbox เต็มชั่วคราว
  - ตรวจสาเหตุ `task_teardown` หน่วง ~5 วินาที, `hwm_alarm` (~2136 > งบ 512), และ `heap_min` (~105–108 KB) หลังเปิด TLS (พิจารณา PSRAM ให้ mbedTLS)
  - ปรับ Wi-Fi staging fallback timer (ตอนนี้ 180 วินาที — คงไว้ตาม `bench-test-pending.md` A4 จนกว่าจะทดสอบจริง) และตรวจเพดาน 512 ไบต์ของ `pump.config.set` ถ้าจะเพิ่ม key ใหม่
  - [x] log `tb_ota` task stack HWM ก่อน reboot/exit (`firmware/main/tb_ota.c`) และแก้ log `PENDING_VERIFY -> VALID` ไม่ให้ขึ้นซ้ำเมื่อเป็น `VALID` อยู่แล้ว (`firmware/main/app_main.c`)
  - ป้องกันเฟิร์มแวร์ปฏิเสธ SSID ที่ไม่อยู่ใน scan ล่าสุด (ฝั่ง dashboard widget กัน `"แก้ก่อนส่ง"` และ SSID ว่างให้แล้ว)
  - ลบโปรไฟล์ Wi-Fi `Ggggg` ที่เหลือจากการทดสอบบนบอร์ด (ถ้ามีค้างใน NVS)
- [ ] **Security & Release Pipeline (สำคัญมากก่อนส่งมอบหลายลูกค้า):**
  - เปิดใช้งาน Secure Boot + OTA signed image (แยกคีย์ไม่ฝัง plain text ใน flash)
  - เปิด **NVS encryption** (`nvs_keys`) และ **Flash encryption** (วางแผน `FLASH.bat` ให้พร้อม เพราะ eFuse ย้อนกลับไม่ได้)
  - [x] เพิ่ม job `notify/` (`npm ci`, `typecheck`, `test`, `build`) ใน `.github/workflows/ci.yml` (`feature/pre-deploy-readiness`) — รอ push/PR ยืนยันบน GitHub Actions จริง
  - [x] ข้อค้าง legacy web UI ในตัวบอร์ด (`firmware/main/static/app.js` + `static_compressed/`): โฟกัสปุ่ม "ยกเลิก" เมื่อ `isDangerous` และกันกดซ้ำใน `alarmCriticalAck` (`feature/pre-deploy-readiness`)

---

## 6. งานเก็บกวาดขั้นสุดท้าย & Merge

- [x] เคลียร์ working tree ฝั่ง `frontend-app/` และ `docs/` แล้ว commit บน `feature/frontend-app-3a` (`84568f2`) พร้อมแก้ bug `snapshotSeq` / `axe heading-order` / `LineChart` `textScale` และอัปเดต test assertions (`2026-12-26`)
- [x] อัปเดตเอกสาร Living Docs (`AGENTS.md`, `map.md`, `history.md`, `archived-features.md`, `remaining-work.md`) และ note วันที่ของเอกสาร firmware `0.4.0` → `0.5.0`
- [x] Squash-merge `feature/frontend-app-3a` → `main` และ push ขึ้น GitHub (`981e8f9`) และตรวจผล GitHub Actions CI แล้ว (`checks`: success, `frontend`: success, `2026-12-27T08:06:40Z`)
- [x] ผูก `notify/` (`npm ci`, `typecheck`, `test`, `build` บน Node 24) เข้า `.github/workflows/ci.yml` และรันทดสอบใน Docker `node:24-alpine` ผ่าน `5/5` ไฟล์ (`34/34` tests) — รอ commit/push ขึ้น `main`
- [x] รัน Playwright E2E อีก 8 ไฟล์ที่เหลือ (`alerts`, `bench`, `layout`, `pond`, `pump`, `start`, `stepper`, `ui-gallery`) ใน Docker Chromium แล้ว (`2026-12-31`) — แก้ archive-flag assertions, `/start` 3-step flow และ CSS 200% overflow 3 จุด (`chart.css`, `status.css`, `pond.css`) และ **re-deploy `frontend-app/dist` ล่าสุดขึ้น `192.168.1.51` แล้ว**
- [ ] เคลียร์ไฟล์ชั่วคราว local-only เฉพาะที่เจ้าของสั่ง (`frontend-app/e2e/zz-shots.spec.ts`, `design/HANDOFF.md`, `design/audit-*.md`, และ `design/opendesign/*-draft.html`)

---

## 7. บันทึก Bug / ข้อที่ต้องแก้จากการทดลองใช้งาน (สำหรับกรอกเพิ่ม)

> *(พักไว้จนกว่าจะกลับวง LAN `192.168.1.51` และ re-deploy ชุดล่าสุดแล้ว)* จดรายการที่พบระหว่างทดลองใช้ `http://192.168.1.51` / บอร์ด `192.168.1.43` / `@Notify_FP01_bot` ด้านล่างนี้ แล้วส่งกลับมาให้ไล่แก้ต่อได้ทันทีครับ:
>
> - [ ] *(ตัวอย่าง) หน้าจอ ... อาการ ... ขั้นตอนที่ทำให้เกิด ...*
