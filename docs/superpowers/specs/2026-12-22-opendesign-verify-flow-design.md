# ออกแบบระบบ Verify / Look Check และ Agent Flow แบบ OpenDesign-first (Multi-Harness)

วันที่: `2026-12-22`
สถานะ: รอผู้ใช้ตรวจทาน Spec ก่อนเริ่มเขียนแผน (`writing-plans`)

## 1. บริบทและปัญหา

เดิมระบบตรวจสอบหน้าตา (`Canvas Look Check`) ในโปรเจกต์ผูกอยู่กับ Claude Canvas (`design/canvas/project/F-*.dc.html`) และสคริปต์เรนเดอร์รูปแบบ `.dc.html` (`design/canvas/shoot.mjs`, `design/canvas/audit.mjs`) ซึ่งมีข้อจำกัดดังนี้:

1. **ผูกกับแพลตฟอร์มเดียว:** harness อื่นนอกจาก Claude ไม่สามารถเปิดดูหรือแสดงผลดีไซน์บน Claude Canvas ให้ผู้ใช้เห็นได้
2. **รูปแบบไฟล์เฉพาะทาง:** ไฟล์ `.dc.html` ใช้แท็ก `<helmet>`, `<x-dc>`, และ `<script type="text/x-dc">` ต้องพึ่งสคริปต์แยกชิ้นส่วนแล้วฉีด `dcrender.js` ผ่าน `page.route()`
3. **การย้ายล่าสุด:** เราได้แปลงบอร์ดชุด `F-*` เป็นไฟล์ HTML มาตรฐานที่เปิดผ่านเบราว์เซอร์ได้ทันที (`window.__dcMount(...)` + รับ props ผ่าน URL query string) ไปไว้ในโปรเจกต์ `Fishpump Canvas F` (`fishpump-canvas-f`) ใน OpenDesign แล้ว แต่หากปล่อยให้ไฟล์อยู่ที่ `AppData\Roaming\Open Design\...` จะผูกกับ path เฉพาะเครื่องและ harness อื่นเข้าถึงไม่ได้

## 2. เป้าหมายและขอบเขต

### เป้าหมาย (In Scope)

1. **Single Source of Truth ใน repo (`design/opendesign/`):** เก็บชุดไฟล์ HTML ของบอร์ด `F` ไว้ที่เดียวใน `design/opendesign/` และให้ผู้ใช้ผูกกับ OpenDesign โดยตรงผ่าน `New Project → From existing folder` (ไม่ต้องเก็บสำเนาที่ 2 ใน `AppData`)
2. **Verify / Look Check ใช้ได้กับทุก Harness:** มี `serve.mjs`, `shoot.mjs`, `audit.mjs`, และ `shots_smoke.json` ใต้ `design/opendesign/` ที่เสิร์ฟไฟล์ผ่าน local HTTP server (`127.0.0.1:0`) และเรนเดอร์ด้วย Playwright Edge — ทำงานได้แม้ปิด OpenDesign หรือไม่มี MCP
3. **Skill กลางสำหรับทุก Harness:** สร้าง `.agents/skills/opendesign-look-check/SKILL.md` และ mirror ไป `.claude/skills/opendesign-look-check/SKILL.md` (ตามกฎ Multi-Harness ใน `AGENTS.md`) เพื่อแยกขั้นตอนละเอียดของ OpenDesign MCP + local fallback + Look Check ออกจาก `AGENTS.md`
4. **อัปเดตเอกสารตาม `living-docs-governance` เฉพาะบทบาทที่ได้รับผลกระทบ:**
   - **Constitution:** `AGENTS.md`, `frontend-app/AGENTS.md`
   - **Map:** `docs/frontend/map.md` (เพิ่ม 1 แถวในตาราง §4)
   - **History (ADRs):** `docs/frontend/history.md` (เพิ่ม 1 รายการวันที่ `2026-12-22`)
   - **Status & Delete-Zone (`docs/backlog/remaining-work.md`):** **ไม่แก้ไข** เพราะไม่ได้ลบ `design/canvas/project/` ถาวรและไม่มี blocker ใหม่

### นอกขอบเขต (Non-Goals)

- ไม่แก้ไขหรือลบไฟล์ต้นฉบับใน `design/canvas/project/` (เก็บไว้เป็น archive)
- ไม่แก้ไข `frontend-app/scripts/gen-icons.mjs`, `design/icons/solar*.json`, หรือ `frontend-app/src/styles/tokens.ts` (ทำงานแบบ local อยู่แล้ว ไม่ได้พึ่ง Claude Canvas)
- ไม่แก้ย้อนหลังเอกสารประวัติ (`docs/superpowers/specs/2026-12-*.md`, `docs/backlog/f-phase1-look-check.md`, `design/HANDOFF.md`)
- ไม่ลบโปรเจกต์สำเนาเดิม `fishpump-canvas-f` ใน OpenDesign โดยอัตโนมัติ (รอผู้ใช้ผูก `design/opendesign/` และยืนยันก่อน)
- ไม่ stage โฟลเดอร์ `design/` ลง Git (คงกฎเดิมใน `frontend-app/AGENTS.md`)
- ไม่แตะไฟล์ `frontend-app/src/` (ยกเว้นถ้าผู้ใช้สั่งแยกในอนาคต)

## 3. แนวทางที่พิจารณา (Approaches)

| แนวทาง | ข้อดี | ข้อเสีย | สรุป |
| :--- | :--- | :--- | :--- |
| **A. Single Source of Truth ที่ `design/opendesign/` + OpenDesign "From existing folder"** | คล้ายระบบเดิมที่สุด, มีไฟล์ชุดเดียว, ไม่ผูกกับ Claude หรือ path เฉพาะเครื่อง, ทุก harness เปิดดู/ถ่ายภาพได้แม้ปิด OpenDesign | ผู้ใช้ต้องกดผูกโฟลเดอร์ใน UI ของ OpenDesign เอง 1 ครั้ง (`fromTrustedPicker`) | **เลือกแนวทางนี้** |
| B. ชี้ verify ไปที่ `AppData\Roaming\Open Design\...\fishpump-canvas-f\` | ไม่ต้องคัดลอกไฟล์ออกจาก OpenDesign | ผูกกับ path ของ Windows user เครื่องนี้, sandbox/CI/harness อื่นเข้าถึงไม่ได้, เสี่ยงพังเมื่อ OpenDesign อัปเดต | ไม่เลือก |
| C. แนวทาง A + ย้ายตารางไอคอน `SOL` ออกจาก `design/canvas/*.py` ใน `gen-icons.mjs` | แยก `frontend-app/` ขาดจาก `design/canvas/` 100% | ขยายขอบเขตไปแก้ build script ที่ทำงาน local ได้ปกติอยู่แล้ว | เลื่อนไปทำรอบแยกหากต้องการ |

> หมายเหตุทางเทคนิคที่ยืนยันแล้ว: OpenDesign `0.27.4` รองรับ `New Project → From existing folder` (PR #624) โดยใช้โฟลเดอร์นั้นเป็น `baseDir` และแก้ไฟล์ in-place แต่บังคับเลือกผ่าน folder picker ใน UI (`if (context.hasBaseDir && !context.fromTrustedPicker)`) เพื่อความปลอดภัย จึงให้ผู้ใช้เป็นคนกดผูกโฟลเดอร์ 1 ครั้ง

## 4. สถาปัตยกรรมและส่วนประกอบ

### 4.1 โครงสร้าง `design/opendesign/` (Single Source of Truth)

คัดลอกไฟล์จากโปรเจกต์ `fishpump-canvas-f` มายัง `design/opendesign/` (ไม่ลบต้นฉบับใน `fishpump-canvas-f` จนกว่าผู้ใช้ยืนยัน):

- `index.html` (`12,547 B` + เพิ่ม inline SVG data-URI favicon `<link rel="icon" ...>` เพื่อแก้ `/favicon.ico` 404)
- `f-cust-phone.html` (`790,066 B`) — defaults: `state`, `extra`, `motion`, `theme`, `text`, `error`, `titleInk`, `gauge`
- `f-cust-desk.html` (`1,208,173 B`) — defaults ชุดเดียวกับ `f-cust-phone.html`
- `f-shop-phone.html` (`446,772 B`) — defaults: `state`, `role`, `extra`, `motion`, `theme`, `text`
- `f-shop-desk.html` (`499,637 B`) — defaults ชุดเดียวกับ `f-shop-phone.html`
- `f-system.html` (`1,013,092 B`) — defaults ชุดเดียวกับ `f-cust-phone.html`
- `dcrender.js` (`3,082 B`)
- `koi.jpg` (`181,463 B`)

ไฟล์ที่สร้างเพิ่มสำหรับระบบ verify:

- `design/opendesign/serve.mjs` (helper เปิด/ปิด local static HTTP server ใช้ร่วมกันระหว่าง `shoot.mjs` และ `audit.mjs`)
- `design/opendesign/shoot.mjs`
- `design/opendesign/audit.mjs`
- `design/opendesign/shots_smoke.json`

### 4.2 สเปก `design/opendesign/shoot.mjs` และ `audit.mjs`

ทั้งสองไฟล์ใช้ pattern ที่เข้าใจง่าย แยกหน้าที่ชัดเจน:

- **วิธีเรียกใช้:**
  - `node design/opendesign/shoot.mjs <shots.json> <outDir>`
  - `node design/opendesign/audit.mjs <shots.json> <outDir>`
- **Local HTTP Server:**
  - ใช้ `node:http` เปิด server ชั่วคราวที่ `127.0.0.1` พอร์ต `0` (OS เลือกพอร์ตว่างอัตโนมัติ — ไม่ชนพอร์ต `5173`, `5174`, `18080`)
  - เสิร์ฟไฟล์เฉพาะใต้ `design/opendesign/` เท่านั้น (ป้องกัน path traversal โดยตรวจสอบ `path.resolve` ให้อยู่ภายใต้ `rootDir`)
  - รองรับ MIME types: `.html`, `.js`, `.css`, `.json`, `.jpg`, `.jpeg`, `.png`, `.svg`, `.woff2`, `.ttf`
  - ปิด server ใน `finally` เสมอ แม้เกิด exception ระหว่างรัน
- **รูปแบบ `<shots.json>` (คงความคุ้นเคยกับ `design/canvas/shoot.mjs`):**
  ```json
  [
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
      "name": "cust-phone-dark"
    }
  ]
  ```
  - ฟิลด์ `board`: ชื่อไฟล์สัมพัทธ์กับ `design/opendesign/` (เช่น `f-cust-phone.html`) หรือ `index.html`
  - ฟิลด์ `props`: แปลงเป็น URL query string ด้วย `URLSearchParams` ต่อท้าย URL (`http://127.0.0.1:<port>/<board>?theme=...`)
  - ฟิลด์ `steps`: เรียก handler ผ่าน `window.__c.renderVals()` แบบเดียวกับ `design/canvas/shoot.mjs` เดิม
  - ฟิลด์ `scroll`: เลื่อน `.scroll` ตัวสุดท้ายเหมือนเดิม
  - รองรับ Playwright จาก `frontend-app/package.json` ผ่าน `createRequire` และเปิด Edge (`channel: 'msedge'`) โดย resolve path แบบ relative จาก `import.meta.url` (`../../frontend-app/package.json`) เพื่อให้ทำงานได้ไม่ว่าจะย้าย repo ไปเครื่องไหน
- **Error Handling & Exit Code:**
  - บันทึก `pageerror`, `console` (`type() === 'error'`), `response` ที่ `status() >= 400` และกรณีหา handler ใน `steps` ไม่เจอ (ถ้า error มาจาก local origin ของ server หรือ runtime/handler ของบอร์ด ให้ถือเป็น failure; หากเป็น external CDN เช่น Google Fonts ล่ม/ไม่มีเน็ต ให้พิมพ์ `WARN` โดยยังแยกออกจาก failure ของตัวบอร์ดได้ชัดเจน)
  - หากมี failure ใดๆ (`errs.length > 0`) ให้พิมพ์ `ERR <file> <errors>` และตั้ง `process.exitCode = 1` หลังปิด browser/server ครบทุกรายการ
  - สำหรับ `audit.mjs`: คงการตรวจหลักครบเหมือนของเดิม (nested scrollers, fixed/sticky bars, tap target `< 44px` บนมือถือ, font `< 12px`, text clipping, horizontal overflow, bottom clearance gap หลัง scroll) พร้อมถ่าย `-a.png` (top) และ `-z.png` (bottom) และตั้ง `process.exitCode = 1` เมื่อมี runtime error
- **ไฟล์ `design/opendesign/shots_smoke.json`:**
  - 8 รายการ: `index.html`, `f-cust-phone.html` (สว่าง + มืด), `f-cust-desk.html` (สว่าง + มืด), `f-shop-phone.html` (สว่าง), `f-shop-desk.html` (สว่าง), และ `f-system.html` (สว่าง) เพื่อให้ตรวจสอบได้ครบทุกบอร์ดภายในไม่กี่วินาที

`serve.mjs` รับผิดชอบเพียงเรื่องเดียวคือเปิด/ปิด static HTTP server ภายใต้ `design/opendesign/` พร้อม MIME mapping และ path traversal guard เพื่อลดโค้ดซ้ำระหว่าง `shoot.mjs` กับ `audit.mjs`

### 4.3 Agent Flow & Shared Skill (`opendesign-look-check`)

สร้างไฟล์ `.agents/skills/opendesign-look-check/SKILL.md` และคัดลอกให้ตรงกันทุก byte ที่ `.claude/skills/opendesign-look-check/SKILL.md`:

เนื้อหาหลักที่ skill กำหนด:

1. **ลำดับการเลือกเครื่องมือ (OpenDesign-first with Local Fallback):**
   - **เมื่อ harness ต่อ OpenDesign MCP และเปิดแอปอยู่:** ใช้ OpenDesign MCP อ่าน/ค้นหา/แก้ไขไฟล์หรือสั่งออกแบบในโปรเจกต์ `design/opendesign` (เรียกคำสั่ง MCP แบบเรียงลำดับทีละคำสั่ง ไม่ยิงพร้อมกันจำนวนมากเพื่อลดโอกาส daemon timeout)
   - **เมื่อ harness ไม่มี OpenDesign MCP หรือแอปปิดอยู่:** อ่าน/แก้ไขไฟล์ใน `design/opendesign/` โดยตรงได้เลย
   - **เมื่อต้องการตรวจภาพ/Layout (ทุก harness):** ใช้ `node design/opendesign/shoot.mjs` และ `node design/opendesign/audit.mjs` เสมอ (ไม่ต้องพึ่ง Claude Canvas หรือเปิดแอป OpenDesign)
2. **ขั้นตอน Look Check คู่กับแอปจริง:**
   - ถ่ายภาพบอร์ดอ้างอิงจาก `design/opendesign/` ด้วย `shoot.mjs` (`390×844` มือถือ และ `1440×900` คอม, ทั้ง `theme: "สว่าง"` และ `theme: "มืด"`)
   - ถ่ายภาพแอปจริงด้วย `FP_SHOTS=1 SHOTS_DIR=<dir> npx playwright test zz-shots` ใน `frontend-app/` (ห้ามรันชนพอร์ตกับ `npm run dev:mock`)
   - เปิดภาพเทียบตรงๆ และเช็ก **ข้อยกเว้นที่อนุมัติแล้ว** ใน `docs/frontend/history.md` และ `docs/backlog/after-frontend.md` ก่อนถือว่าความต่างเป็นบั๊ก
   - แก้เฉพาะ mismatch ที่แท้จริงโดยไม่ทำลาย spec/test contract แล้วรัน verification หลังแก้ไขรอบสุดท้าย
3. **ข้อควรระวัง / Rules:**
   - ห้ามใช้ `design/canvas/project/F-*.dc.html` เป็น baseline หลักแล้ว (archive เท่านั้น)
   - ห้าม stage `design/` หรือ `frontend-app/e2e/zz-shots.spec.ts`
   - ยึดกฎคำศัพท์ของ OpenDesign ในข้อความถึงผู้ใช้ (ไม่เปิดเผยชื่อ tool/runtime ID ภายในเป็น product copy)
   - รายงานผลเป็นภาษาไทยพร้อมคำสั่งจริงและขอบเขตที่รัน

### 4.4 การอัปเดต Living Docs Governance

อัปเดตเฉพาะบทบาทที่ได้รับผลกระทบ (1 ความจริงมี 1 เจ้าของ):

1. **`AGENTS.md` (Constitution):**
   - เปลี่ยนหัวข้อ `## 🎨 Canvas Look Check — Mandatory per Frontend Phase` → `## 🎨 Design Look Check (OpenDesign-first) — Mandatory per Frontend Phase`
   - ระบุสั้นๆ ให้ชี้ไปที่ `design/opendesign/` + `design/opendesign/shoot.mjs` + skill `opendesign-look-check` (ไม่คัดลอกขั้นตอนยาวจาก skill มาไว้ซ้ำ)
   - ระบุว่า `design/canvas/project/` เป็น archive
2. **`frontend-app/AGENTS.md` (Constitution — Frontend):**
   - §0/§2 Baseline sources: เปลี่ยนจาก `design/canvas/project/F-*.dc.html` เป็น `design/opendesign/` (`f-cust-phone.html`, `f-cust-desk.html`, `f-shop-phone.html`, `f-shop-desk.html`, `f-system.html`) + ระบุว่า `design/canvas/project/` เป็น archive และ `gen-icons.mjs` ยังใช้ `design/icons/` + `design/canvas/*.py` เดิม
   - §6 Slow / Deep Checks table: เปลี่ยนคำเรียก `Canvas Look Check` → `Design Look Check (OpenDesign)` พร้อมอ้างอิง skill `opendesign-look-check`
3. **`docs/frontend/map.md` (Map):**
   - เพิ่ม 1 แถวในตาราง §4 ("ต้องการแก้ / ตรวจสอบ → ไปที่ไฟล์ → ตรวจยืนยันด้วย"):
     - แถวเทียบดีไซน์ / Look Check → `design/opendesign/` (`index.html`, `f-*.html`; `design/canvas/project/` เป็น archive) → `node design/opendesign/shoot.mjs` / `audit.mjs`, `opendesign-look-check`
4. **`docs/frontend/history.md` (History / ADRs):**
   - เพิ่มรายการใหม่ไว้บนสุด (โดยคงรายการที่แก้ไขค้างอยู่ในไฟล์เดิมไว้ครบ):
     - `[2026-12-22] Governance/Tooling · ย้ายแหล่งดีไซน์หลักและระบบ Look Check จาก Claude Canvas มาเป็น OpenDesign (design/opendesign/)` — ระบุเหตุผล (รองรับหลาย harness, ไม่ผูก Claude Canvas, Single Source of Truth ผ่าน "From existing folder"), ของเดิมที่คงเป็น archive (`design/canvas/project/`), และสิ่งที่ยังไม่ย้าย (`scripts/gen-icons.mjs` + `design/icons/`)

## 5. ข้อควรระวังและวิธีจัดการความเสี่ยง

- **ไฟล์ขนาดใหญ่ (`f-cust-desk.html` ~1.2 MB, `f-system.html` ~1.0 MB):** การแก้ผ่าน OpenDesign หรือ LLM บางตัวอาจช้า แต่การแยกไฟล์ย่อยอยู่นอกขอบเขตรอบนี้ (ทำแยกภายหลังได้หากจำเป็น)
- **การผูกโฟลเดอร์ใน OpenDesign:** ระบบจะให้ผู้ใช้กดเลือก `design/opendesign/` ผ่าน `New Project → From existing folder` เอง 1 ครั้ง; OpenDesign อาจวาง marker file เช่น `.od-manifest.json` ข้างใน ซึ่งไม่กระทบการ git เพราะ `design/` ไม่ถูก stage อยู่แล้ว
- **การเก็บกวาด `fishpump-canvas-f`:** หลังผู้ใช้ผูก `design/opendesign/` และยืนยันว่าเปิดดู/แก้ได้ปกติแล้ว จะสอบถามผู้ใช้ก่อนลบโปรเจกต์สำเนาเดิม (ไม่ลบอัตโนมัติ)
- **การป้องกันไฟล์ค้างใน `docs/frontend/history.md`:** มีการแก้ไขค้างอยู่ก่อนแล้วใน workspace — ให้ใช้วิธี `edit_file` แทรกเฉพาะบรรทัดใหม่ด้านบนสุดของรายการ และไม่ใช้ `git checkout`/`reset`

## 6. เกณฑ์การตรวจสอบความสำเร็จ (Verification Plan)

1. ตรวจสอบไฟล์ใน `design/opendesign/` ครบทั้ง 8 ไฟล์ต้นฉบับ + `serve.mjs` + `shoot.mjs` + `audit.mjs` + `shots_smoke.json` และเช็ก `node --check` ผ่านทุก `.mjs`
2. รัน `node design/opendesign/shoot.mjs design/opendesign/shots_smoke.json <scratchOutDir>` — ต้อง exit `0` และไม่มี `ERR` (รวมถึงไม่มี `/favicon.ico` 404)
3. เปิดดูภาพ PNG ผลลัพธ์อย่างน้อย 1 มือถือสว่าง, 1 มือถือมืด, 1 คอมสว่าง, 1 คอมมืด เพื่อยืนยันว่าเรนเดอร์จริงถูกต้อง
4. รัน `node design/opendesign/audit.mjs design/opendesign/shots_smoke.json <scratchOutDir>` — ต้อง exit `0`, รายงาน metrics JSON และสร้าง `-a.png` / `-z.png` ได้จริง
5. ตรวจสอบว่า `.agents/skills/opendesign-look-check/SKILL.md` กับ `.claude/skills/opendesign-look-check/SKILL.md` มีเนื้อหาตรงกันทุก byte (sha256 ตรงกัน)
6. ตรวจสอบ `git diff` เฉพาะไฟล์ที่ตั้งใจแก้ (`AGENTS.md`, `frontend-app/AGENTS.md`, `docs/frontend/map.md`, `docs/frontend/history.md`, `.agents/skills/opendesign-look-check/SKILL.md`, `.claude/skills/opendesign-look-check/SKILL.md`) และยืนยันว่า `design/canvas/project/` ไม่ถูกแตะต้อง
7. แจ้งขั้นตอนสั้นๆ ให้ผู้ใช้กด `New Project → From existing folder` → เลือก `design/opendesign/` ใน OpenDesign เพื่อใช้งานจริง
