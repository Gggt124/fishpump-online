# fishpump แอปหน้าบ้าน

แอปเว็บสำหรับเจ้าของบ่อปลาคาร์ปและคนของร้าน ทำงานบน ThingsBoard CE โดยตรง ไม่มีเซิร์ฟเวอร์ของเราเอง ที่มาของงานอยู่ใน spec [`docs/superpowers/specs/2026-11-24-frontend-app-design.md`](../docs/superpowers/specs/2026-11-24-frontend-app-design.md)

## รันบนเครื่อง

ต้องใช้ Node 24 และ npm

```
npm install
FP_TB_URL=http://192.168.1.51:8080 npm run dev
```

- `FP_TB_URL` คือ ThingsBoard ที่ proxy ของ Vite ส่ง `/api` และ `/api/ws` ไปให้ ถ้าไม่ตั้งจะใช้ `http://192.168.1.51:8080`
- บน PowerShell ให้ตั้งเป็น `$env:FP_TB_URL = "http://192.168.1.51:8080"` ก่อน `npm run dev`
- dev server เปิดให้เครื่องอื่นในวง LAN เข้าได้ จึงลองบนมือถือได้ด้วยที่อยู่ที่ Vite พิมพ์ออกมา

## คำสั่ง

| คำสั่ง | ทำอะไร |
|---|---|
| `npm test` | unit test และ component test (Vitest) |
| `npm run typecheck` | ตรวจ TypeScript |
| `npm run build` | สร้างไฟล์นิ่งใน `dist/` |
| `npm run e2e` | เทสต์ด้วยเบราว์เซอร์จริง (Playwright) ดูหัวข้อด้านล่าง |

## ทดสอบด้วยเบราว์เซอร์จริง

```
npm run e2e
```

- Playwright เปิด Microsoft Edge ที่ติดตั้งอยู่แล้วในเครื่อง (`channel: 'msedge'`) จึงไม่ต้อง `playwright install`
- ไม่แตะ ThingsBoard จริงเลย Playwright เปิดตัวปลอมของ ThingsBoard (`e2e/mock-tb/server.mjs` ที่ `127.0.0.1:18080` บัญชีทดสอบอยู่ใน `e2e/mock-tb/accounts.json`) และ Vite ที่พอร์ต 5174 ซึ่งตั้ง `FP_TB_URL=http://127.0.0.1:18080` ให้เอง (5173 ปล่อยไว้ให้ dev server ของเรา)
- ครอบคลุม: เข้าสู่ระบบทั้งทางผ่านและทางพลาด (รหัสผิด บัญชีถูกล็อก เซิร์ฟเวอร์ล่ม หมดเวลา ต่ออายุ token ออกจากระบบ) สถานะหน้าบ่อ (ปกติ ค่าเก่า บอร์ดออฟไลน์ ลิงก์สดหลุดแล้วกลับมา) และคำสั่งปั๊ม (ปลดล็อก dry-run เริ่ม หยุด) รวมทั้งตอนบอร์ดไม่ตอบ
- รอบเต็มใช้เวลาไม่กี่นาที เพราะบางเทสต์ต้องรอ timeout 20 วินาทีจริงของแอป
- `npm run mock-tb` เปิดตัวปลอมเดี่ยว ๆ ได้ ส่วนเทสต์ของตัวปลอมเอง: `node --test "e2e/mock-tb/*.test.mjs"`

## โครงของโค้ด

| ที่ | ทำอะไร |
|---|---|
| `src/tb/` | ที่เดียวที่คุยกับ ThingsBoard: เข้าสู่ระบบ, REST, WebSocket และ RPC (`TbClient`) รวมทางของร้าน (`shopPath.ts`: `applyViaShop`, `ensureShopAsset`) และงานผู้ดูแลร้าน (`shopAdmin.ts`: ลูกค้า ผู้ใช้ ผูกบอร์ด OTA) |
| `src/domain/` | ฟังก์ชันล้วนที่แปลงข้อมูลบอร์ดเป็นสิ่งที่จอแสดง: สถานะบ่อ ค่าเก่า การ์ดอุปกรณ์ ข้อความ error และตารางสิทธิ์ |
| `src/pond/` | hook ของหน้าบ่อ (`usePond`, `usePonds`) และคำสั่งปั๊ม |
| `src/ui/` | ชิ้นส่วนหน้าจอ ใช้ class จาก `src/styles/fp.css` ซึ่งยกมาจากกระดานออกแบบ |
| `src/screens/` | จอตามรหัสบนกระดาน (ก, ข ของ 3a; กราฟ แจ้งเตือน และตั้งค่าใน `settings/` ของ 3b; จอของร้าน จ1–จ8 ใน `shop/` ของ 3c) |
| `src/settings/` | hook ของจอตั้งค่า: `useBoardSave` (ทางเดียวที่จอตั้งค่าเขียนลงบอร์ด) `useWifiScan` `useShop` |
| `src/shop/` | hook ของหน้าของร้าน: `useShopSave` (ทางเดียวที่ส่งค่าอันตรายลงบอร์ด) `useShopPonds` `useShopProfile` `failText` |
| `src/test/` | ตัวปลอมของ ThingsBoard (`fakeTb`) และข้อมูลตัวอย่าง |

รายการคำสั่งอันตรายอ่านจาก `../thingsboard/rpc_policy.json` ไฟล์เดียวกับที่ rule chain ใช้ แอปไม่ส่งคำสั่งเหล่านี้เป็น RPC ตรง

## หน้าของร้าน (`/shop`)

เจ้าของร้านและช่างเข้าสู่ระบบแล้วไปที่ `/shop` (ลูกค้าไปที่ `/pond`) หน้าของร้านมี 8 จอ: ภาพรวม `/shop` และ `/shop/ponds`, บ่อของลูกค้า `/shop/pond/:deviceId` (กันปั๊มเดินแห้ง วัดเวลาน้ำขึ้น กราฟความเย็น ประวัติการแก้), ลูกค้า `/shop/customers` (เชิญทางอีเมล หรือคัดลอกลิงก์), เพิ่มบ่อและผูกบอร์ด `/shop/add`, อัปเดตบอร์ด `/shop/firmware`, ตั้งค่าร้าน `/shop/settings` (เฉพาะเจ้าของร้าน)

บทบาทอ่านจาก `authority` และ `additionalInfo.fishpump_role` ของผู้ใช้ (`src/domain/permissions.ts`, `roles.ts`):

| บทบาท | ใน ThingsBoard | เห็นอะไร |
|---|---|---|
| เจ้าของร้าน `owner` | tenant admin | ทุกจอของร้าน รวมตั้งค่าร้านและบัญชีช่าง |
| ช่าง `technician` | tenant admin | จอของร้านทั้งหมด ยกเว้นตั้งค่าร้าน |
| ลูกค้า | customer user | บ่อของตัวเองเท่านั้น ไม่มีปุ่มแก้ค่าอันตราย |

ค่าอันตราย (กันปั๊มเดินแห้ง วัดเวลาน้ำขึ้น กราฟความเย็น คาลิเบรต) ไม่ส่งเป็น RPC ตรง แอปเขียน `apply_request` บน asset `shop-<บอร์ด>` แล้วรอ `apply_result` ไม่เกิน 30 วินาที ถ้าไม่มาจะบอกว่า "ยังไม่รู้ผล" และไม่ส่งซ้ำเอง รายชื่อ method และชื่อ asset อ่านจาก `thingsboard/rpc_policy.json` (ตรวจใน `src/arch.test.ts`)

**ค่าที่ต้องมีใน ThingsBoard ก่อนใช้หน้าของร้าน**

- รัน `python thingsboard/tb_setup.py --user <อีเมล tenant admin>` แล้ว (rule chain `fishpump_shop`, asset profile `fishpump_shop`, asset `shop-<บอร์ด>` ทุกบอร์ด) บอร์ดที่ผูกด้วยจอเพิ่มบ่อ (`/shop/add`) จะได้ asset ตอนผูก แต่หน้าบ่อของร้านไม่สร้าง asset เอง ถ้าไม่มี asset การบันทึกค่าอันตรายจะไม่สำเร็จ ต้องผูกบอร์ดหรือรัน `tb_setup.py` ก่อน
- ตั้ง mail server ใน ThingsBoard (System settings → Mail server) และ base URL ใน General settings ให้ชี้โดเมนของแอป ลิงก์เชิญจึงไปที่ `/login/createPassword` ถ้าไม่มี mail server แอปให้คัดลอกลิงก์เชิญแทน
- `shop_server` (เซิร์ฟเวอร์ที่แสดงในจอผูกบอร์ด) `shop_name` และ `shop_phone` กรอกได้ที่ ตั้งค่าร้าน แอปเก็บไว้บน asset `fishpump-shop-profile` เพราะ CE 4.3.1 ไม่ให้ tenant admin เขียน attribute ของ tenant (ดู `thingsboard/README.md`)

## ทดสอบกับ ThingsBoard จริง

ทำตามคู่มือ [`docs/bench-test-frontend-3a.md`](../docs/bench-test-frontend-3a.md) (เข้าสู่ระบบ หน้าบ่อ สั่งปั๊ม) และ [`docs/bench-test-frontend-3b.md`](../docs/bench-test-frontend-3b.md) (กราฟ แจ้งเตือน และตั้งค่า: เวลาปั๊ม ช่วงปลอดภัย Wi-Fi รหัสผ่าน การแสดงผล) และ [`docs/bench-test-frontend-3c.md`](../docs/bench-test-frontend-3c.md) (หน้าของร้าน: บทบาท ทางของร้าน ลูกค้าใหม่ ผูกบอร์ด อัปเดตบอร์ด)

## วางบนเซิร์ฟเวอร์

`dist/` เป็นไฟล์นิ่ง ให้วางที่ราก (`/`) ของโดเมนที่ลูกค้าใช้ หลัง reverse proxy เดียวกับ ThingsBoard แล้วส่ง `/api` และ `/api/ws` ต่อให้ ThingsBoard จึงไม่ต้องตั้ง CORS (spec ข้อ 11) การตั้งจริงบน VPS อยู่ในโปรเจกต์ deploy

**ตัวทดสอบในวง LAN** (`deploy/`): nginx ใน Docker ข้าง ThingsBoard บนเครื่องเดียวกัน เข้าทาง network `tb_network` ของ ThingsBoard แล้วส่ง `/api` และ `/api/ws` ไปที่ `tb-node:8080`

```
bash deploy/deploy.sh
```

- สคริปต์ build แล้วคัดลอก `dist/`, `nginx.conf`, `docker-compose.yml` ไปที่ `~/infra/fishpump-app` ของเครื่อง (ssh alias `copter` หรือตั้ง `FP_HOST=user@host`) แล้วรีสตาร์ต container `fishpump-app` เปิดที่ `http://<เครื่อง>/` (พอร์ต 80 เปลี่ยนได้ด้วย `APP_PORT`)
- ตัวทดสอบเป็น http ธรรมดา เบราว์เซอร์จึงไม่ถือว่าเป็นหน้าปลอดภัย: ปุ่มคัดลอกใช้ไม่ได้ (แอปแสดงลิงก์ให้เลือกเอง) และไม่มี service worker บน VPS จริงต้องเป็น https

service worker ของ PWA เก็บเฉพาะไฟล์ของแอป ไม่เก็บข้อมูลบ่อ

## ภาพ

ภาพปลาคาร์ปในหน้าเข้าสู่ระบบ (`public/koi.jpg`) เป็นภาพของ Iván Martínez Díaz จาก Unsplash
