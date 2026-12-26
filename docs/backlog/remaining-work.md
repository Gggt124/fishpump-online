# งานที่เหลือทั้งหมด & Cloud Handoff (`Status & Delete-Zone`)

อัปเดต: 2026-12-26 · Branch: `feature/frontend-app-3a` (commit `84568f2`, พร้อม squash-merge เข้า `main` และย้ายทำงานต่อบน **cloud environment**)

เอกสารนี้เป็น **Canonical Status Owner** สำหรับงานที่ยังค้างอยู่ ณ ปัจจุบัน (ควบคู่กับ `docs/backlog/after-frontend.md` สำหรับรายละเอียดเฟิร์มแวร์/ข้อ minor เดิม)

> **สถานะสภาพแวดล้อม (2026-12-26):**
> - **เปลี่ยนวง LAN แล้ว — `192.168.1.51` และบอร์ดทดสอบ `192.168.1.43` ใช้งานไม่ได้ชั่วคราว:** งาน re-deploy และทดสอบบน LAN ทั้งหมด (§1 และ §3) **เลื่อนไว้ทำเมื่อกลับไปวง LAN เดิม**
> - **สิ่งที่ต้องจำเมื่อกลับไป `192.168.1.51`:** ต้อง re-deploy ทั้ง `frontend-app` + `nginx.conf` (security headers) + **`fp-notify`** (มีการเปลี่ยน API ใน `c6f46a4` — flexible channel prefs / rule owners / pond overrides) เพราะของบน `192.168.1.51` ยังเป็นรอบ `2026-12-16` (`ba78242`)
> - **Cloud Environment Handoff:** หลัง squash-merge `feature/frontend-app-3a` → `main` และ push ขึ้น GitHub ให้ทำงานต่อจาก `main` (ดู `.github/workflows/ci.yml` สำหรับ CI ที่รันอัตโนมัติ: `checks` firmware/scripts/thingsboard/QEMU และ `frontend` typecheck/vitest/build — *หมายเหตุ: `notify/` ยังไม่ได้ผูกเข้า `ci.yml`*)
> - **ไฟล์ Local-only ที่ไม่ถูก push ขึ้น cloud (ตั้งใจไม่ stage):** `firmware/.vscode/settings.json`, `frontend-app/e2e/zz-shots.spec.ts`, `repomix-output.xml`, `design/canvas/`, `design/look-check-*/`, และไฟล์ draft/ref ที่ไม่ track ใน `design/`
> - **Firmware ปัจจุบันบน repo:** `firmware/version.txt` = **`0.5.0`** (commit `49f1dcf` — safety limits & timed pump stop; เช็กลิสต์ทดสอบอยู่ที่ [`docs/bench-test-firmware-0.5.md`](../bench-test-firmware-0.5.md))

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

## 1. ทดสอบจากการใช้งานจริงบน LAN (`192.168.1.51`) *(เลื่อนชั่วคราว — เปลี่ยนวง LAN เมื่อ 2026-12-26)*

> ทำข้อนี้เมื่อกลับไปวง LAN เดิม โดย **ต้อง re-deploy `frontend-app` + `nginx.conf` + `fp-notify` ชุดล่าสุดก่อนทดสอบ**

- [ ] **Re-deploy ชุดล่าสุดขึ้น `192.168.1.51`** (ปัจจุบันยังเป็นรอบ `ba78242` เมื่อ `2026-12-16` ยังไม่มีงาน FE `2026-12-17`–`26`, `nginx.conf` security headers, และ `notify/` `c6f46a4`)

- **ทดสอบแจ้งเตือน Telegram จริงกับ `@Notify_FP01_bot`:**
  - [x] เชื่อม Telegram (`@Notify_FP01_bot`) และส่งข้อความทดสอบผ่านแล้ว (2026-12-16)
  - [ ] ทดสอบครบวงจร: เกิด alarm → ได้รับข้อความ Telegram → กดรับทราบ (`ack`) ในแอป → ข้อความเดิมแก้เป็น `✓ รับทราบแล้วโดย ...` (`editMessageText`) → alarm หาย (`cleared`) → ได้ข้อความหาย
- [ ] **ทดสอบพฤติกรรมมือถือจริงผ่าน LAN ([`bench-test-pending.md`](../bench-test-pending.md) A8):**
  - หน้า Login (`/login`) และติดตั้งเป็น PWA (standalone mode)
  - เปิดหน้าควบคุมแล้วสลับไปแอปอื่น / พับหน้าจอเกิน 60 วินาที → WebSocket ตัดอัตโนมัติ และกลับมาเปิดแอปแล้วข้อมูลสดอัปเดตเองโดยไม่ต้องรีเฟรช
- [ ] **ตั้งค่าและทดสอบอีเมลจริง (`SMTP_*`) ใน `~/infra/fp-notify/.env` (ถ้าต้องการใช้อีเมล):**
  - ใส่ `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` แล้ว restart `fp-notify`
  - ทดสอบส่งอีเมลแจ้งเตือนปกติ + กรณีผู้ใช้บล็อกบอท Telegram (`403`) แล้วสลับไปส่งอีเมลสำรองอัตโนมัติ

---

## 2. ฐานข้อมูล ThingsBoard, Retention และเตรียมขึ้น VPS

แผนละเอียดอยู่ใน [`thingsboard-data-and-deploy.md`](thingsboard-data-and-deploy.md)

- [ ] **วัดขนาดฐานข้อมูล `ts_kv` ครบ 7 วันและตั้งนโยบายเก็บข้อมูล:**
  - ค่า Day-0 (2026-12-16): `ts_kv` มี **3,394,918 แถว** รวม 6 partitions ขนาด **515 MB** (`ts_kv_2026_11` 330 MB, `ts_kv_2026_12` 182 MB, `ts_kv_2026_10` 2,744 kB, `ts_kv_latest` 88 kB)
  - รันวัดซ้ำอีก 7 วัน → ตัดสินนโยบายกลุ่ม A/B/C → ตั้ง `TTL` 90 วัน / ลดความถี่ลงประวัติ DB (ห้ามแยกเวลา `LATEST`/WS ของค่าเซนเซอร์ออกจาก `*_fault` เพราะ Frontend ใช้ `readNumber(v, fault)` ตรวจ timestamp คู่กัน)
- [ ] **เตรียม Deploy จริงบน VPS (ก่อนเปิดใช้ลูกค้าหลายราย):**
  - Domain + HTTPS Reverse Proxy (และสลับ Telegram จาก `poll` เป็น `webhook` ถ้าต้องการ)
  - MQTT TLS พอร์ต `8883` + ใบรับรองจริง (รวมทดสอบ OTA ผ่าน TLS; ตอนนี้ OTA ส่งไฟล์ผ่าน MQTT ธรรมดา)
  - เปลี่ยนรหัสผ่านบัญชีเริ่มต้นของ ThingsBoard (`sysadmin` และ `tenant`), ปิดพอร์ตที่ไม่ใช้, ตั้ง Tenant Profile quota/TTL
  - สคริปต์เพิ่มลูกค้าใหม่ / multi-tenant (สร้าง customer, user, label บ่อ, assign อุปกรณ์) และระบบ backup `pg_dump` + เฝ้าดูพื้นที่ดิสก์/สถานะอุปกรณ์ offline
  - วาง `docker-compose.yml` ของ ThingsBoard อย่างเป็นทางการใน repo (อ้างอิงร่างใน branch `setup_thingsboard_docker_compose`)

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
  - ข้าม `do_state` ใน tick ที่เพิ่งส่ง identity/rules เพื่อลด outbox เต็มชั่วคราว
  - ตรวจสาเหตุ `task_teardown` หน่วง ~5 วินาที, `hwm_alarm` (~2136 > งบ 512), และ `heap_min` (~105–108 KB) หลังเปิด TLS (พิจารณา PSRAM ให้ mbedTLS)
  - ปรับ Wi-Fi staging fallback timer 30 วินาทีให้เร็วขึ้น (ตอนนี้ถอยกลับที่ 180 วินาที) และตรวจเพดาน 512 ไบต์ของ `pump.config.set` ถ้าจะเพิ่ม key ใหม่
  - เพิ่ม HWM ของ task `tb_ota` และแก้ log `PENDING_VERIFY -> VALID` ไม่ให้ขึ้นซ้ำเมื่อเป็น `VALID` อยู่แล้ว
  - ป้องกันเฟิร์มแวร์ปฏิเสธ SSID ที่ไม่อยู่ใน scan ล่าสุด (ฝั่ง dashboard widget กัน `"แก้ก่อนส่ง"` และ SSID ว่างให้แล้ว)
  - ลบโปรไฟล์ Wi-Fi `Ggggg` ที่เหลือจากการทดสอบบนบอร์ด (ถ้ามีค้างใน NVS)
- [ ] **Security & Release Pipeline (สำคัญมากก่อนส่งมอบหลายลูกค้า):**
  - เปิดใช้งาน Secure Boot + OTA signed image (แยกคีย์ไม่ฝัง plain text ใน flash)
  - เปิด **NVS encryption** (`nvs_keys`) และ **Flash encryption** (วางแผน `FLASH.bat` ให้พร้อม เพราะ eFuse ย้อนกลับไม่ได้)
  - ยืนยันการรัน GitHub Actions CI (`ci.yml`, `release.yml`, `run_selftest.sh` QEMU) บน Linux/GitHub จริง ([`docs/release/handover.md`](../release/handover.md)) และพิจารณาเพิ่ม job `notify/` (`npm test`) ใน `.github/workflows/ci.yml`
  - ข้อค้าง legacy web UI ในตัวบอร์ด (`firmware/`): โฟกัสปุ่ม "ยกเลิก" + กันกดซ้ำในกล่องยืนยัน "รับทราบทั้งหมด" บน overlay และตรวจซ้ำคำเตือนก่อนรับทราบ (ดู [`after-frontend.md`](after-frontend.md) หมวด d)

---

## 6. งานเก็บกวาดขั้นสุดท้าย & Merge

- [x] เคลียร์ working tree ฝั่ง `frontend-app/` และ `docs/` แล้ว commit บน `feature/frontend-app-3a` (`84568f2`) พร้อมแก้ bug `snapshotSeq` / `axe heading-order` / `LineChart` `textScale` และอัปเดต test assertions (`2026-12-26`)
- [x] อัปเดตเอกสาร Living Docs (`AGENTS.md`, `map.md`, `history.md`, `archived-features.md`, `remaining-work.md`) และ note วันที่ของเอกสาร firmware `0.4.0` → `0.5.0`
- [ ] Squash-merge `feature/frontend-app-3a` → `main` และ push ขึ้น GitHub (รอเจ้าของสั่ง/ทำเอง) แล้วเช็กผล GitHub Actions CI (`.github/workflows/ci.yml`)
- [ ] *(ทางเลือก)* รัน Playwright E2E อีก 8 ไฟล์ที่เหลือ (`alerts`, `bench`, `layout`, `pond`, `pump`, `start`, `stepper`, `ui-gallery`) และปรับ FE เพิ่มเติมหลังแก้ firmware / ทดสอบบน LAN
- [ ] เคลียร์ไฟล์ชั่วคราว local-only เฉพาะที่เจ้าของสั่ง (`frontend-app/e2e/zz-shots.spec.ts`, `repomix-output.xml`, โฟลเดอร์ว่าง `.gitkeep`, หรือ artifacts ใน `design/`)

---

## 7. บันทึก Bug / ข้อที่ต้องแก้จากการทดลองใช้งาน (สำหรับกรอกเพิ่ม)

> *(พักไว้จนกว่าจะกลับวง LAN `192.168.1.51` และ re-deploy ชุดล่าสุดแล้ว)* จดรายการที่พบระหว่างทดลองใช้ `http://192.168.1.51` / บอร์ด `192.168.1.43` / `@Notify_FP01_bot` ด้านล่างนี้ แล้วส่งกลับมาให้ไล่แก้ต่อได้ทันทีครับ:
>
> - [ ] *(ตัวอย่าง) หน้าจอ ... อาการ ... ขั้นตอนที่ทำให้เกิด ...*
