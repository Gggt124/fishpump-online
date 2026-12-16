# งานที่เหลือทั้งหมด (หลัง Deploy บน LAN `192.168.1.51`)

อัปเดต: 2026-12-16 · Branch ปัจจุบัน: `feature/frontend-app-3a` (commit `ba78242`)

เอกสารนี้รวบรวม **เฉพาะงานที่ยังค้างอยู่** ณ วันที่ระบบหลังบ้าน ThingsBoard + `fp-notify` + Frontend พร้อมใช้งานบน LAN `192.168.1.51` แล้ว เพื่อใช้อ้างอิงควบคู่กับรายการ bug/ข้อแก้ไขที่คุณจะจดเพิ่มหลังทดลองใช้งานจริง

> **สถานะปัจจุบันบน `192.168.1.51` (`copter`):**
> - Web App (`fishpump-app` + `nginx`): เปิดใช้งานได้ที่ `http://192.168.1.51`
> - Notification Service (`fp-notify`): เปิดโหมด `telegram=poll` (`@Notify_FP01_bot`) · `email=dryrun` (ยังไม่มี `SMTP_*`)
> - บอร์ดทดสอบจริง (`fishpump-f261d4` / `192.168.1.43`): ออนไลน์ส่ง telemetry เข้า ThingsBoard แล้ว (ยังไม่ assign ลูกค้า และยังไม่ต่อเซนเซอร์)
> - Branch Policy: ยัง **ไม่ merge/PR เข้า `main`** จนกว่าจะทดลองใช้งาน ปรับดีไซน์ และผ่าน bench จริงครบตามต้องการ

---

## 1. ทดสอบจากการใช้งานจริงบน LAN (`192.168.1.51`)

- [ ] **ทดสอบแจ้งเตือน Telegram จริงกับ `@Notify_FP01_bot`:**
  - เปิดแอป → หน้าแจ้งเตือน/ตั้งค่าช่องทาง → กด **เชื่อม Telegram** → กด **Start** ใน `@Notify_FP01_bot` → กดส่งข้อความทดสอบ
  - ทดสอบครบวงจร: เกิด alarm → ได้รับข้อความ Telegram → กดรับทราบ (`ack`) ในแอป → ข้อความเดิมแก้เป็น `✓ รับทราบแล้วโดย ...` (`editMessageText`) → alarm หาย (`cleared`) → ได้ข้อความหาย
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

## 3. ทดสอบบนบอร์ดจริง ([`docs/bench-test-pending.md`](../bench-test-pending.md))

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
  - ยืนยันการรัน GitHub Actions CI (`ci.yml`, `release.yml`, `run_selftest.sh` QEMU) บน Linux/GitHub จริง ([`docs/release/handover.md`](../release/handover.md))

---

## 6. งานเก็บกวาดขั้นสุดท้าย & Merge

- [ ] ตรวจและแก้ไขรายการ bug / ข้อปรับปรุงดีไซน์ทั้งหมดที่คุณจดเพิ่มจากการทดลองใช้งานระบบ
- [ ] เคลียร์ไฟล์ชั่วคราวเฉพาะที่เจ้าของสั่ง (เช่น `frontend-app/e2e/zz-shots.spec.ts`, โฟลเดอร์ว่างที่มีแค่ `.gitkeep`, หรือ artifacts ตรวจภาพใน `design/`)
- [ ] รันชุดตรวจเต็ม (`vitest`, `tsc`, `oxlint`, `build`, `npm run size`, Playwright E2E, `notify/`, `thingsboard/`) หลังแก้ขั้นสุดท้าย
- [ ] Merge / เปิด PR จาก `feature/frontend-app-3a` → `main` เมื่อยืนยันพร้อมทุกส่วน

---

## 7. บันทึก Bug / ข้อที่ต้องแก้จากการทดลองใช้งาน (สำหรับกรอกเพิ่ม)

> จดรายการที่พบระหว่างทดลองใช้ `http://192.168.1.51` / บอร์ด `192.168.1.43` / `@Notify_FP01_bot` ด้านล่างนี้ แล้วส่งกลับมาให้ไล่แก้ต่อได้ทันทีครับ:
>
> - [ ] *(ตัวอย่าง) หน้าจอ ... อาการ ... ขั้นตอนที่ทำให้เกิด ...*
