# สรุปงาน fishpump: เฟิร์มแวร์ 0.4.0 และ ThingsBoard

อัปเดต: 2026-11-21

> **อัปเดตอ้างอิง (2026-12-26):** เอกสารนี้บันทึกสรุปประวัติเฟิร์มแวร์ `0.4.0` — ปัจจุบัน [`firmware/version.txt`](../firmware/version.txt) อยู่ที่ **`0.5.0`** (commit `49f1dcf`, คู่มือทดสอบ [`bench-test-firmware-0.5.md`](bench-test-firmware-0.5.md)) และงานค้าง/สถานะล่าสุดรวมอยู่ที่ [`backlog/remaining-work.md`](backlog/remaining-work.md)

ระบบควบคุมปั๊มน้ำและการทำความเย็นสำหรับบ่อปลา บนบอร์ด ESP32-S3 ใช้งานได้ 2 ทาง:
- **เว็บแอปในบอร์ด:** ใช้ได้แม้ไม่มีอินเทอร์เน็ต
- **ThingsBoard ผ่าน MQTT:** ดูข้อมูลย้อนหลังและสั่งงานจากระยะไกล เป็นฐานของแอป frontend ที่จะทำต่อ

กฎแจ้งเตือนและระบบป้องกันทั้งหมดทำงานในเฟิร์มแวร์ ThingsBoard เก็บข้อมูล แสดงผล และส่งคำสั่ง

## แผนที่เอกสาร

| อยากรู้เรื่อง | อ่านที่ |
|---|---|
| เฟิร์มแวร์มีส่วนอะไร ทำงานอย่างไร ขาไหนต่ออะไร | [`firmware/reference.md`](firmware/reference.md) |
| API ทุก method, attribute และ telemetry ของ ThingsBoard | [`firmware/device-api.md`](firmware/device-api.md) |
| build, flash, ตั้งเวอร์ชัน | [`firmware-workflow.md`](firmware-workflow.md) |
| ตั้งค่า ThingsBoard ด้วยสคริปต์ | [`../thingsboard/README.md`](../thingsboard/README.md) |
| release, คีย์ OTA, ชุดติดตั้ง, ส่งมอบ (`docs/release/README.md`) | [`release/README.md`](release/README.md) |
| ทดสอบบนบอร์ดของส่วน release (เจ้าของทำเอง) | [`bench-test-release.md`](bench-test-release.md) |
| ทดสอบบนบอร์ดที่ยังค้าง | [`bench-test-pending.md`](bench-test-pending.md) |
| งานที่รอทำและข้อเล็กที่เลื่อนไว้ | [`backlog/after-frontend.md`](backlog/after-frontend.md) |
| แผนเก็บข้อมูลใน ThingsBoard และ deploy บน VPS | [`backlog/thingsboard-data-and-deploy.md`](backlog/thingsboard-data-and-deploy.md) |

ประวัติละเอียด (design spec, แผนงาน, ผล bench ทุกรอบ, commit ย่อย 246 ตัว) ไม่ได้เข้า `main` แต่ยังอยู่ใน branch เก็บถาวร `archive/fw-v0.4.0-history`

---

## งานที่ทำ (ตามลำดับเวลา)

| ช่วง | งาน | ผล |
|---|---|---|
| 27–29 ต.ค. | ย้ายเฟิร์มแวร์มา ESP32-S3 (16 MB, PSRAM 8 MB) | ปั๊ม ความเย็น Wi-Fi เว็บแอป watchdog และรีเลย์ปลอดภัยตอนบูต ค่าตั้งปั๊มเก็บที่ NVS แหล่งเดียว ระบบจอ TFT เดิมย้ายไป branch `archive/tft-system` |
| 10 พ.ย. | PT100 (MAX31865) และสั่ง inverter ของ Chiller | ความเย็นแบบ auto, ปิดบังคับ และทดสอบ พร้อมจัดการ fault |
| 13 พ.ย. | เซนเซอร์ PZEM-004T ×2 และ pH SEN0708 | หน้าเซนเซอร์ คาลิเบรต pH 2 จุด offset รีเซ็ต kWh และติดตาม fault |
| 15 พ.ย. | ระบบแจ้งเตือนและ uplink | กฎ 24 ข้อ preset 13 ข้อ ประวัติ 32 รายการ LED ตามระดับ flow switch และเตรียม payload สำหรับ ThingsBoard |
| 16 พ.ย. | ป้องกันปั๊มเดินแห้ง | ตัดปั๊ม รอลองใหม่แบบ backoff ล็อกจนรับทราบ และปุ่ม "วัดให้" |
| 16–18 พ.ย. | เก็บงานก่อน MQTT (จากบันทึก bench แจ้งเตือนของคุณ) | กระดิ่ง overlay วิกฤตพร้อมเสียง LED ส้ม/น้ำเงิน ค่า bool เป็น ใช่/ไม่ใช่ กฎ blob v2 และ log ไม่รก |
| 18–21 พ.ย. | ThingsBoard MQTT 6 milestone | ดูหัวข้อถัดไป |

### ThingsBoard MQTT (milestone 1–6)

1. **ลิงก์:** MQTT ลงทะเบียนอุปกรณ์เอง ต่อใหม่เองแบบ backoff มีการ์ดในเว็บแอป SNTP และ rule chain ที่แปลงเหตุการณ์เป็น alarm
2. **`device_api` + RPC:** ตาราง method เดียวที่เว็บและ ThingsBoard ใช้ร่วมกัน ครบทุกฟังก์ชันของเว็บแอป มี dashboard ทดสอบ และสคริปต์ parity พิสูจน์ว่าสองทางตอบตรงกัน
3. **สถานะ:** ค่าตั้งเป็น client attribute ส่วนสถานะเป็น telemetry แก้จากเว็บแล้ว ThingsBoard เห็นภายใน 2 วินาที
4. **เปลี่ยน Wi-Fi จากระยะไกล:** ใช้ staging ยืนยันเองเมื่อต่อ ThingsBoard ติด ไม่งั้นย้อนกลับ
5. **อัปเดตเฟิร์มแวร์จาก ThingsBoard:** ตรวจ SHA-256 และย้อนกลับเองถ้าอิมเมจใหม่ต่อ ThingsBoard ไม่ได้ใน 5 นาที
6. **ทดสอบความทนทาน:**
   - TLS ผิดพอร์ตล้มอย่างสะอาด
   - host ผิดแล้วกลับมาต่อได้
   - ThingsBoard ล่ม 38 นาทีแล้วส่งเหตุการณ์ย้อนหลังตามลำดับ
   - ทดสอบต่อเนื่อง 1 ชั่วโมง: RPC 70/70 คำสั่งตอบทั้งหมด, heap ต่ำสุด 107.5 KB
   - หลัง milestone 6 แก้ข้อความ error ของ TLS บนการ์ดให้บอกชัดว่าเป็นเรื่อง TLS

ฝั่งเซิร์ฟเวอร์ (`thingsboard/`):
- `tb_setup.py` ตั้งค่าซ้ำได้ ไม่ต้องตั้งเอง: rule chain, device profile พร้อมการลงทะเบียนเอง, customer ทดสอบ และ dashboard ทดสอบ
- `tb_ota.py` อัปโหลดเฟิร์มแวร์
- `parity_test.py` และ `api_golden.py` ตรวจว่าเว็บ API กับ RPC ตอบตรงกัน

---

## สิ่งที่ทดสอบบนบอร์ดจริงแล้ว

- **เว็บแอปและแจ้งเตือน:** กระดิ่ง overlay เสียง LED ทุกระดับ การรับทราบ กฎแบบ gate และ latch ความปลอดภัยของ API (401/403/400) และ log 3 ชั่วโมงที่มี 3 แท็บเปิดพร้อมกัน
- **ป้องกันเดินแห้ง (ใช้จัมเปอร์แทน flow switch):** ตัดที่เวลาที่ตั้ง backoff 60/120/240 วินาที และล็อกหลังครบจำนวนครั้ง
- **ThingsBoard:**
  - การเชื่อมต่อ การลงทะเบียน และ telemetry
  - RPC ทุกกลุ่ม (parity ผ่าน)
  - attribute และสถานะ
  - เปลี่ยน Wi-Fi แบบย้อนกลับ
  - OTA สำเร็จ, OTA ย้อนกลับ และอิมเมจเสีย
  - ThingsBoard ล่มแล้วต่อกลับ และทดสอบต่อเนื่อง 1 ชั่วโมง
- **ยังไม่ได้ทดสอบ:** เซนเซอร์จริง (PZEM, pH, PT100 ขึ้น fault บนบอร์ดทดสอบเพราะยังไม่ได้ต่อ) ปั๊มจริง และข้ออื่นใน [`bench-test-pending.md`](bench-test-pending.md)

## การตัดสินใจหลักที่ควรรู้

- **ThingsBoard ทำได้เท่าเว็บแอป** (full parity) ยกเว้นเปลี่ยนขา GPIO และรหัสผ่านเว็บ ซึ่งทำได้เฉพาะในเครื่อง
- **คำสั่งเขียนทุกอย่างเป็น RPC ไม่ใช่ shared attribute** เพื่อให้การแก้ล่าสุดชนะเสมอไม่ว่ามาจากทางไหน และ ThingsBoard ไม่แสดงค่าเก่า
- **เปลี่ยน Wi-Fi และอัปเดตเฟิร์มแวร์จากระยะไกลต้องย้อนกลับเองได้** บอร์ดต้องไม่หลุดจนต้องมีคนไปที่หน้างาน
- **ThingsBoard ล่มหรือไม่มีเน็ต ต้องไม่ทำให้ฟังก์ชันในเครื่องหายแม้แต่อย่างเดียว**

## สถานะตอนนี้และงานถัดไป

- เฟิร์มแวร์ 0.4.0 อยู่บน `main` ผ่าน build, self-test บน QEMU (2089 checks) และสคริปต์ตรวจทุกตัว
- บอร์ดทดสอบยังรันบิลด์ก่อนหน้า (โค้ดเดียวกัน ป้ายเวอร์ชัน 0.3.2) จนกว่าจะ flash ใหม่
- ThingsBoard ทดสอบอยู่บนเครื่อง `copter` (192.168.1.51) แบบไม่มี TLS ใน LAN ข้อมูลยังไม่มีวันถูกลบ
- ถัดไป:
  1. ออกแบบแอป frontend แล้วให้ลูกค้าดู
  2. ตัดสินนโยบายเก็บข้อมูล
  3. deploy บน VPS
  - ลำดับเต็มอยู่ใน [`backlog/after-frontend.md`](backlog/after-frontend.md) ข้อ (e)
