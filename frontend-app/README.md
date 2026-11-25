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

## โครงของโค้ด

| ที่ | ทำอะไร |
|---|---|
| `src/tb/` | ที่เดียวที่คุยกับ ThingsBoard: เข้าสู่ระบบ, REST, WebSocket และ RPC (`TbClient`) |
| `src/domain/` | ฟังก์ชันล้วนที่แปลงข้อมูลบอร์ดเป็นสิ่งที่จอแสดง: สถานะบ่อ ค่าเก่า การ์ดอุปกรณ์ ข้อความ error และตารางสิทธิ์ |
| `src/pond/` | hook ของหน้าบ่อ (`usePond`, `usePonds`) และคำสั่งปั๊ม |
| `src/ui/` | ชิ้นส่วนหน้าจอ ใช้ class จาก `src/styles/fp.css` ซึ่งยกมาจากกระดานออกแบบ |
| `src/screens/` | จอตามรหัสบนกระดาน (ก, ข) |
| `src/test/` | ตัวปลอมของ ThingsBoard (`fakeTb`) และข้อมูลตัวอย่าง |

รายการคำสั่งอันตรายอ่านจาก `../thingsboard/rpc_policy.json` ไฟล์เดียวกับที่ rule chain ใช้ แอปไม่ส่งคำสั่งเหล่านี้เป็น RPC ตรง

## ทดสอบกับ ThingsBoard จริง

ทำตามคู่มือ [`docs/bench-test-frontend-3a.md`](../docs/bench-test-frontend-3a.md)

## วางบนเซิร์ฟเวอร์

`dist/` เป็นไฟล์นิ่ง ให้วางที่ราก (`/`) ของโดเมนที่ลูกค้าใช้ หลัง reverse proxy เดียวกับ ThingsBoard แล้วส่ง `/api` และ `/api/ws` ต่อให้ ThingsBoard จึงไม่ต้องตั้ง CORS (spec ข้อ 11) การตั้งจริงบน VPS อยู่ในโปรเจกต์ deploy

service worker ของ PWA เก็บเฉพาะไฟล์ของแอป ไม่เก็บข้อมูลบ่อ

## ภาพ

ภาพปลาคาร์ปในหน้าเข้าสู่ระบบ (`public/koi.jpg`) เป็นภาพของ Iván Martínez Díaz จาก Unsplash
