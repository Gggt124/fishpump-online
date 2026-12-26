# ออกแบบระบบ Verify / Look Check และ Agent Flow แบบ OpenDesign-first (Multi-Harness)

วันที่: `2026-12-22`
สถานะ: อนุมัติแล้วหลัง `/grilling` (`Q1–Q11`) — พร้อมสร้าง Implementation Plan (`writing-plans`)

## 1. บริบทและปัญหา

เดิมระบบตรวจสอบหน้าตา (`Canvas Look Check`) ในโปรเจกต์ผูกอยู่กับ Claude Canvas (`design/canvas/project/F-*.dc.html`) และสคริปต์เรนเดอร์รูปแบบ `.dc.html` (`design/canvas/shoot.mjs`, `design/canvas/audit.mjs`) ซึ่งมีข้อจำกัดดังนี้:

1. **ผูกกับแพลตฟอร์มเดียว:** harness อื่นนอกจาก Claude ไม่สามารถเปิดดูหรือแสดงผลดีไซน์บน Claude Canvas ให้ผู้ใช้เห็นได้
2. **รูปแบบไฟล์เฉพาะทาง:** ไฟล์ `.dc.html` ใช้แท็ก `<helmet>`, `<x-dc>`, และ `<script type="text/x-dc">` ต้องพึ่งสคริปต์แยกชิ้นส่วนแล้วฉีด `dcrender.js` ผ่าน `page.route()`
3. **การย้ายล่าสุด:** เราได้แปลงบอร์ดชุด `F-*` เป็นไฟล์ HTML มาตรฐาน (`window.__dcMount(...)` + `dcrender.js` + `URLSearchParams`) ไปไว้ในโปรเจกต์ `Fishpump Canvas F` (`fishpump-canvas-f`) ใน OpenDesign แล้ว แต่หากปล่อยไว้ที่ `AppData\Roaming\Open Design\...` จะผูกกับ path เฉพาะเครื่องและ harness อื่นเข้าถึงไม่ได้

## 2. เป้าหมายและขอบเขต

### เป้าหมาย (In Scope)

1. **Single Source of Truth ใน repo (`design/opendesign/`):** เก็บชุดไฟล์ดีไซน์ล้วน 8 ไฟล์ (`index.html` + inline favicon, `f-*.html` 5 ไฟล์, `dcrender.js`, `koi.jpg`) ไว้ที่เดียวใน `design/opendesign/` โดย **ไม่คัดลอก** `index.html.artifact.json` เก่า และให้ผู้ใช้ผูกกับ OpenDesign โดยตรงผ่าน `New Project → From existing folder` (`Q5 B`)
2. **แยกสคริปต์ Verify ออกจากโฟลเดอร์ OpenDesign (`scripts/opendesign-verify/`):** วาง `serve.mjs`, `shoot.mjs`, `audit.mjs`, และ `shots_smoke.json` (พร้อม unit test `serve.test.mjs`) ที่ `scripts/opendesign-verify/` เพื่อไม่ให้ปนกับ workspace ของ OpenDesign และให้ Git track ได้เต็มรูปแบบ พร้อมรองรับ flag `--dir <path>` (default = `design/opendesign`) (`Q1 A`, `Q6 A`)
3. **Track เฉพาะ `design/opendesign/` และ ignore metadata ของ OpenDesign:** track `design/opendesign/` และ `scripts/opendesign-verify/` ลง Git (แก้ไขกฎใน `frontend-app/AGENTS.md` §1 ให้ห้าม stage เฉพาะ `design/canvas/` และ `design/look-check-*/`) และเพิ่ม `.gitignore` สำหรับ `design/opendesign/.file-versions/`, `design/opendesign/.od-manifest.json`, และ `design/opendesign/*.artifact.json` (`Q7 B`, `Q11 A`)
4. **Skill กลางสำหรับทุก Harness:** สร้าง `.agents/skills/opendesign-look-check/SKILL.md` และ mirror ไป `.claude/skills/opendesign-look-check/SKILL.md` เพื่อแยกขั้นตอนละเอียดของ OpenDesign MCP + local fallback + Look Check + Exceptions Ledger ออกจาก `AGENTS.md` (`Q4 A`)
5. **อัปเดตเอกสารตาม `living-docs-governance` เฉพาะบทบาทที่ได้รับผลกระทบ:**
   - **Constitution:** `AGENTS.md`, `frontend-app/AGENTS.md`
   - **Map:** `docs/frontend/map.md` (เพิ่ม 1 แถวในตาราง §4)
   - **History (ADRs):** `docs/frontend/history.md` (เพิ่ม 1 รายการวันที่ `2026-12-22`)
   - **Status & Delete-Zone (`docs/backlog/remaining-work.md`):** **ไม่แก้ไข** เพราะไม่ได้ลบ `design/canvas/project/` ถาวรและไม่มี blocker ใหม่

### นอกขอบเขต (Non-Goals)

- ไม่แก้ไขหรือลบไฟล์ต้นฉบับใน `design/canvas/project/` (เก็บไว้เป็น archive)
- ไม่แก้ไข `frontend-app/src/` รวมถึง comment ใน `frontend-app/src/app/devUi.sections.tsx:57` (`Q10 A`)
- ไม่แก้ไข `frontend-app/scripts/gen-icons.mjs`, `design/icons/solar*.json`, หรือ `frontend-app/src/styles/tokens.ts`
- ไม่ทำสคริปต์ต่อภาพคู่ซ้าย-ขวาอัตโนมัติ (`pair-*.png`) — ให้ harness เปิดเทียบภาพบอร์ดกับภาพจาก `zz-shots.spec.ts` โดยตรง (`Q2 A`)
- ไม่แก้ย้อนหลังเอกสารประวัติ (`docs/superpowers/specs/2026-12-*.md`, `docs/backlog/f-phase1-look-check.md`, `design/HANDOFF.md`)
- ไม่ลบโปรเจกต์สำเนาเดิม `fishpump-canvas-f` ใน OpenDesign โดยอัตโนมัติ (รอผู้ใช้ผูก `design/opendesign/` และยืนยันก่อน)

## 3. สรุปการตัดสินใจจากการ `/grilling` (`Q1–Q11`)

| ข้อ | การตัดสินใจ |
| :--- | :--- |
| `Q1 A` | แยกสคริปต์ verify ออกจาก `design/opendesign/` ไปอยู่ในโฟลเดอร์โค้ดที่ track ใน Git |
| `Q2 A` | `audit.mjs` ตรวจเฉพาะ 5 บอร์ดจริง (ข้าม `index.html` iframe hub); ไม่ทำ script ต่อภาพคู่ซ้าย-ขวา |
| `Q3 A` | `shoot.mjs` / `audit.mjs` รองรับทั้งบอร์ด `dcrender.js` และ HTML ธรรมดา (fail ถ้าสั่ง `steps` แล้วไม่พบ `window.__c`; ถ้าไม่มี `steps` ให้เปิดหน้า + query string + ถ่ายภาพได้) |
| `Q4 A` | Baseline + Exceptions Ledger: บอร์ด `F` เป็นหน้าตาตั้งต้น ไม่ต้องแก้ HTML ทุกครั้งที่ปรับแอป; บังคับอ่าน `docs/frontend/history.md` + `docs/backlog/after-frontend.md` ก่อนรายงาน mismatch |
| `Q5 B` | คัดลอกครบ 8 ไฟล์รวม `koi.jpg` (181 KB); ไม่คัดลอก `index.html.artifact.json` เก่า |
| `Q6 A` | วางสคริปต์ที่ `scripts/opendesign-verify/` (ระดับ root repo) รองรับ `--dir <path>` (default = `design/opendesign`) |
| `Q7 B` | Track เฉพาะ `design/opendesign/` ลง Git (คงกฎห้าม stage `design/canvas/` และ `design/look-check-*/`) |
| `Q8 A` | `audit.mjs` เป็น report-only สำหรับ layout warnings (`small`, `tiny`, `clip`, `hov`, `gap`); exit `1` เฉพาะ runtime/page/console/local-404/missing-handler error |
| `Q9 A` | ใช้ `shots_smoke.json` ไฟล์เดียว โดยใส่ `"audit": false` ให้ `index.html`; บังคับส่ง `<outDir>` (แนะนำ `scratch/` หรือ temp/artifact dir ใน skill) |
| `Q10 A` | ไม่แตะ `frontend-app/src/` รวมถึง `devUi.sections.tsx:57` |
| `Q11 A` | เพิ่ม `.gitignore` เฉพาะ metadata ภายในของ OpenDesign: `design/opendesign/.file-versions/`, `design/opendesign/.od-manifest.json`, `design/opendesign/*.artifact.json` |

## 4. สถาปัตยกรรมและส่วนประกอบ

### 4.1 โครงสร้าง `design/opendesign/` (Design Files Only, Git-Tracked)

คัดลอก 8 ไฟล์จาก `C:\Users\Copter\AppData\Roaming\Open Design\namespaces\release-stable-win\data\projects\fishpump-canvas-f\` (ไม่คัดลอก `index.html.artifact.json` และไม่ลบต้นฉบับจนกว่าผู้ใช้ยืนยัน):

- `index.html` (+ เพิ่ม inline SVG data-URI favicon `<link rel="icon" ...>` เพื่อแก้ `/favicon.ico` 404)
- `f-cust-phone.html` — defaults: `state`, `extra`, `motion`, `theme`, `text`, `error`, `titleInk`, `gauge`
- `f-cust-desk.html` — defaults ชุดเดียวกับ `f-cust-phone.html`
- `f-shop-phone.html` — defaults: `state`, `role`, `extra`, `motion`, `theme`, `text`
- `f-shop-desk.html` — defaults ชุดเดียวกับ `f-shop-phone.html`
- `f-system.html` — defaults ชุดเดียวกับ `f-cust-phone.html`
- `dcrender.js` (`window.__dcMount`, `window.__c`, `DCLogic`)
- `koi.jpg` (181 KB เผื่อใช้อ้างอิง/ทำหน้า Login ใน OpenDesign)

`.gitignore` (ต่อท้ายไฟล์):

```gitignore
# OpenDesign local project metadata
design/opendesign/.file-versions/
design/opendesign/.od-manifest.json
design/opendesign/*.artifact.json
```

### 4.2 สเปก `scripts/opendesign-verify/` (Verification Tooling, Git-Tracked)

ไฟล์ทั้งหมด:

- `scripts/opendesign-verify/serve.mjs` — CLI arg parser (`parseArgs`), MIME types, path traversal guard, `startStaticServer(rootDir)` คืน `{ server, port, url, close }` และแจ้ง error ชัดเจนถ้า `rootDir` ไม่มีอยู่จริง
- `scripts/opendesign-verify/serve.test.mjs` — Node built-in test runner (`node --test`) ตรวจ path traversal, missing dir, MIME types, `404`, `parseArgs` (`--dir`), และ graceful close
- `scripts/opendesign-verify/shoot.mjs` — `node scripts/opendesign-verify/shoot.mjs <shots.json> <outDir> [--dir <path>]`
- `scripts/opendesign-verify/audit.mjs` — `node scripts/opendesign-verify/audit.mjs <shots.json> <outDir> [--dir <path>]`
- `scripts/opendesign-verify/shots_smoke.json` — 8 รายการ (`index.html` มี `"audit": false`, บอร์ด `F` ทั้ง 5 สว่าง + `f-cust-phone` มืด + `f-cust-desk` มืด)

สัญญาการทำงานร่วมกัน:

- **Default `--dir`:** `<repoRoot>/design/opendesign` (resolve จาก `import.meta.url` จึงรันได้จากทุก cwd)
- **Local HTTP Server:** `127.0.0.1` พอร์ต `0` (OS เลือกพอร์ตว่าง ไม่ชน `5173`/`5174`/`18080`), ปิดใน `finally` เสมอ
- **Playwright:** โหลดผ่าน `createRequire(new URL('../../frontend-app/package.json', import.meta.url))` และเปิด Edge (`channel: 'msedge'`)
- **Required arguments:** ถ้าไม่ส่ง `<shots.json>` หรือ `<outDir>` ให้พิมพ์ usage และ exit `1` ทันที
- **รูปแบบ `<shots.json>`:**
  ```json
  {
    "board": "f-cust-phone.html",
    "props": { "theme": "มืด", "state": "ปกติ" },
    "w": 390,
    "h": 844,
    "dpr": 1,
    "steps": ["pump.open"],
    "stepWait": 250,
    "scroll": 0,
    "wait": 700,
    "audit": true,
    "name": "cust-phone-dark"
  }
  ```
- **การรองรับบอร์ด `dcrender.js` และ HTML ธรรมดา (`Q3 A`):**
  - หาก `steps` ว่าง/ไม่กำหนด: เปิด URL + query params จาก `props` → รอ font/wait → ถ่ายภาพ (ทำงานได้แม้บอร์ดไม่มี `dcrender.js` หรือ `window.__c`)
  - หาก `steps` มีรายการ: ตรวจ `window.__c && typeof window.__c.renderVals === 'function'` ก่อนเรียก handler — ถ้าไม่พบหรือหา handler ไม่เจอ ให้เพิ่ม error และ fail (`exitCode = 1`)
- **Error Handling & Exit Code (`Q8 A`):**
  - `pageerror`, `console` (`type() === 'error'`), same-origin HTTP `>= 400`, และ missing `window.__c` / handler ใน `steps` → พิมพ์ `ERR` และตั้ง `process.exitCode = 1`
  - External origin error/HTTP `>= 400` (เช่น Google Fonts ขัดข้องเมื่อไม่มีเน็ต) → พิมพ์ `WARN` แยกจาก `ERR` ชัดเจน
  - ใน `audit.mjs`: ข้าม entry ที่ `audit === false`; ตรวจ nested scrollers, fixed/sticky bars, tap target `< 44px` บนมือถือ (`w < 600`), font `< 12px`, text clipping, horizontal overflow, bottom clearance gap; ถ่าย `-a.png` (top) และ `-z.png` (bottom); พิมพ์ JSON metrics แบบ report-only (ไม่ fail จาก layout warnings — fail เฉพาะ runtime/local-404/handler error)

### 4.3 Agent Flow & Shared Skill (`opendesign-look-check`)

สร้างไฟล์:
- `.agents/skills/opendesign-look-check/SKILL.md`
- `.claude/skills/opendesign-look-check/SKILL.md` (mirror ให้ตรงกันทุก byte)

เนื้อหาหลัก:
1. **OpenDesign-first with Local Fallback:**
   - เมื่อมี OpenDesign MCP และเปิดแอปอยู่: ใช้ OpenDesign MCP อ่าน/ค้นหา/แก้ไขหรือสั่งออกแบบในโปรเจกต์ `design/opendesign` (เรียกทีละคำสั่งเพื่อลดโอกาส daemon timeout)
   - เมื่อไม่มี MCP หรือปิดแอปอยู่: อ่าน/แก้ไขไฟล์ใน `design/opendesign/` โดยตรง
   - หากใช้ OpenDesign ปรับบอร์ดชุด `F` ให้พยายามรักษา `URLSearchParams` (`?theme=...&state=...`) เพื่อให้ `shoot.mjs` / `audit.mjs` เลือกธีม/สถานะได้เหมือนเดิม
2. **Baseline + Exceptions Ledger (`Q4 A`):**
   - ถือบอร์ด `F` ใน `design/opendesign/` เป็น baseline ตั้งต้น
   - **ต้องอ่าน** `docs/frontend/history.md` และ `docs/backlog/after-frontend.md` ก่อนสรุปว่าความต่างระหว่างแอปจริงกับบอร์ดเป็นบั๊ก
3. **ขั้นตอน Verify ภาพ/Layout:**
   - รัน `node scripts/opendesign-verify/shoot.mjs scripts/opendesign-verify/shots_smoke.json <scratchOutDir>` (หรือ shot spec เฉพาะหน้า) และ `audit.mjs` เมื่อตรวจ layout
   - รันแอปจริง `FP_SHOTS=1 SHOTS_DIR=<scratchOutDir> npx playwright test zz-shots` ใน `frontend-app/` (ห้ามรันชนพอร์ตกับ `npm run dev:mock`)
   - เปิดเทียบภาพ 2 ไฟล์โดยตรง (`390×844` และ `1440×900`, ทั้ง `สว่าง` และ `มืด`) และเก็บภาพไว้ใน `<scratchOutDir>` หรือ artifact dir (ไม่ทิ้ง PNG ใน repo)
4. **ข้อควรระวัง:**
   - `design/canvas/project/F-*.dc.html` เป็น archive เท่านั้น
   - ห้าม stage `design/canvas/`, `design/look-check-*/`, หรือ `frontend-app/e2e/zz-shots.spec.ts`
   - ใช้เฉพาะชื่อผลิตภัณฑ์ `OpenDesign Cloud` / `Local Codex` ในข้อความถึงผู้ใช้เมื่ออ้างถึงโหมดของ OpenDesign (ไม่เปิดเผย internal tool/runtime ID)

### 4.4 Living Docs Governance Updates

1. **`AGENTS.md` (Constitution):** เปลี่ยนหัวข้อ Canvas Look Check → `## 🎨 Design Look Check (OpenDesign-first) — Mandatory per Frontend Phase` ชี้ไปที่ `design/opendesign/`, `scripts/opendesign-verify/shoot.mjs`, และ skill `opendesign-look-check` (ระบุว่า `design/canvas/project/` เป็น archive)
2. **`frontend-app/AGENTS.md` (Constitution — Frontend):**
   - §1 Forbidden git actions: เปลี่ยนจาก `design/` เป็น `design/canvas/` และ `design/look-check-*/` (อนุญาตให้ track `design/opendesign/` และ `scripts/opendesign-verify/`)
   - §2 Baseline sources: ชี้ไปที่ `design/opendesign/` (`f-cust-phone.html`, `f-cust-desk.html`, `f-shop-phone.html`, `f-shop-desk.html`, `f-system.html`) + exceptions ใน `docs/frontend/history.md` และ `docs/backlog/after-frontend.md` (ระบุว่า `design/canvas/project/` เป็น archive และ `gen-icons.mjs` ยังใช้ `design/icons/` + `design/canvas/*.py` เดิม)
   - §6 Slow / Deep Checks: เปลี่ยนชื่อเป็น `Design Look Check (OpenDesign)` ชี้ไปที่ skill `opendesign-look-check`
3. **`docs/frontend/map.md` (Map):** เพิ่ม 1 แถวในตาราง §4 ชี้ "เทียบดีไซน์ / Look Check" → `design/opendesign/` (`index.html`, `f-*.html`; `design/canvas/project/` เป็น archive) → `scripts/opendesign-verify/shoot.mjs`, `audit.mjs`, `opendesign-look-check`
4. **`docs/frontend/history.md` (History / ADRs):** แทรก 1 รายการใหม่ด้านบนสุดของรายการ (โดยคงรายการที่แก้ไขค้างอยู่ใน working tree ครบทุกบรรทัด)

## 5. เกณฑ์การตรวจสอบความสำเร็จ (Verification Plan)

1. `node --test scripts/opendesign-verify/serve.test.mjs` — PASS 100%
2. `node --check scripts/opendesign-verify/serve.mjs scripts/opendesign-verify/shoot.mjs scripts/opendesign-verify/audit.mjs` — exit `0`
3. `node scripts/opendesign-verify/shoot.mjs scripts/opendesign-verify/shots_smoke.json <scratchOutDir>` — exit `0`, ครบ 8 รูป, ไม่มี `ERR` (และไม่มี `/favicon.ico` 404)
4. เปิดดูภาพ PNG ผลลัพธ์อย่างน้อย 4 ภาพ (มือถือสว่าง, มือถือมืด, คอมสว่าง, คอมมืด)
5. `node scripts/opendesign-verify/audit.mjs scripts/opendesign-verify/shots_smoke.json <scratchOutDir>` — exit `0`, ข้าม `index.html`, พิมพ์ JSON metrics ของทั้ง 7 รอบบอร์ดและสร้าง `-a.png` / `-z.png`
6. ทดสอบ negative case ของ `shoot.mjs` (สั่ง `steps` ไปหา handler ที่ไม่มีจริงหรือบน HTML ธรรมดาที่ไม่มี `window.__c`) → ต้องพิมพ์ `ERR` และ exit `1`
7. ตรวจ sha256 ของ `.agents/skills/opendesign-look-check/SKILL.md` ตรงกับ `.claude/skills/opendesign-look-check/SKILL.md`
8. ตรวจ `git status` / `git diff` ว่าไม่มีไฟล์ต้องห้ามถูก stage และ `design/canvas/project/` + `frontend-app/src/` ไม่ถูกแตะต้อง
9. แจ้งขั้นตอนสั้นๆ ให้ผู้ใช้กด `New Project → From existing folder` → เลือก `design/opendesign/` ใน OpenDesign
