# Design: ปุ่มปั๊มน้ำแบบกลมใหญ่ตาม Board และคำสั่งรันทดสอบในเครื่อง (`dev:mock`)

**วันที่:** 2026-12-12
**สถานะ:** ร่างรอตรวจ (2026-12-12)
**สาขา:** `feature/frontend-app-3a` (ไม่ push / ไม่ merge / ไม่เปิด PR จนกว่าปรับหน้าตาและพร้อมใช้งานจริงครบ)
**อ้างอิง:**
- Board ต้นแบบ: [build_e_home.py](../../../design/canvas/build_e_home.py), [e2_more.py](../../../design/canvas/e2_more.py), [f_theme.py](../../../design/canvas/f_theme.py), [build_f_cdesk.py](../../../design/canvas/build_f_cdesk.py)
- Spec เดิม: [2026-12-10-f-design-system.md](2026-12-10-f-design-system.md), [2026-12-10-f-components.md](2026-12-10-f-components.md), [2026-12-10-f-screens.md](2026-12-10-f-screens.md)

---

## 1. บริบทและเป้าหมาย

จากการเปิดใช้งานจริงบน local preview พบว่าบนหน้าบ่อของลูกค้า:
1. การ์ดปั๊มน้ำบนมือถือและกล่องปั๊มน้ำบนคอมควรใช้ **ปุ่มกลมใหญ่ (`.pbtn`)** ตามที่ออกแบบไว้ใน board ตั้งแต่แรก แทนการใช้ `Switch` บนมือถือและไม่มีปุ่มควบคุมบนหน้าจอคอม (`Kpi`)
2. ปรับให้รันทดสอบหน้าเว็บกับข้อมูลจำลองในเครื่องได้สะดวกด้วยคำสั่งเดียว (`npm run dev:mock`) เพื่อเปิด `mock-tb` และ Vite dev server พร้อมกัน

---

## 2. ส่วนที่ 1 — ปุ่มปั๊มน้ำแบบกลมใหญ่ (`PumpButton`)

### 2.1 โครงสร้าง Component (`src/ui/PumpButton.tsx`)

สร้าง component กลาง `PumpButton` ใน `src/ui/` (ไม่มี state fetch หรือการนำเข้า data layer ตามกฎ `arch.test.ts`):

```ts
export type PumpButtonState = 'on' | 'off' | 'busy' | 'locked' | 'dead'

export interface PumpButtonProps {
  state: PumpButtonState
  label: string
  /** Whether clicking opens pump details (locked) rather than toggling power directly */
  onClick: () => void
}
```

- วาดเป็น `<button type="button" data-card-action className={`pbtn ${state}`} ...>`
- ค่า Accessibility:
  - `aria-label={label}` (ใช้ข้อความอธิบายการกดชัดเจนแบบใน board เช่น `"ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด"`, `"ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด"`, `"ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก"`, `"ปั๊มน้ำ สั่งไม่ได้ตอนนี้"`)
  - `aria-pressed={state === 'on'}` (`true` เฉพาะตอนทำงาน, `false` ในสถานะอื่นตาม board)
  - `aria-busy={state === 'busy' ? 'true' : undefined}` (ระหว่างรอไม่ใส่ `disabled` เพื่อให้โฟกัสไม่หลุด และเพิกเฉยต่อการคลิกซ้ำ แบบ `Button`/`Switch`)
  - `disabled={state === 'dead'}` เมื่อสั่งเครื่องไม่ได้ (บอร์ดออฟไลน์ / ไม่มีเน็ต / รอข้อมูล / ปั๊มรอลองใหม่เอง)
- องค์ประกอบภายในและไอคอน:
  - `state === 'on'`: ไอคอน `powerbtn` (`style="line"` สีขาว `--on-primary`) + `<span className="rip" aria-hidden="true"><i /><i /><i /></span>` สำหรับวงคลื่นกระเพื่อม 3 ชั้น (เวลาคำนวณด้วย `--m` ตาม `tokens.ts`, จึงหยุดอัตโนมัติเมื่อผู้ใช้ปิดภาพขยับ)
  - `state === 'off'`: ไอคอน `powerbtn`
  - `state === 'busy'`: ไอคอน `powerbtn` + `<span className="pbtn-spin" aria-hidden="true" />` วงแหวนหมุนรอบขอบปุ่ม (`inset: -5px`)
  - `state === 'locked'`: ไอคอน `lock` (`style="line"` ตามกฎ neutral icon, สี `--bad`) + วงขอบ `--bad` 2px
  - `state === 'dead'`: ไอคอน `powerbtn` + `opacity: .55` และ `cursor: not-allowed`
  - ขนาดไอคอน: ขยาย `size` union ใน `Icon.tsx` ให้รองรับ `26 | 30` เพื่อใช้ขนาดเดียวกับ board (`30` บนมือถือ `78×78`, `26` บนคอม `64×64`; ถ้าต้องการขนาดแยกต่อ layout ใช้ prop `size?: 'lg' | 'md'` ที่ default `'lg'` บนมือถือ / `'md'` บนคอม โดยไม่ใช้ breakpoint prop ของ layout ตามกติกา `2026-12-10-f-components.md`)
  - ใน `PumpCard` (มือถือ) ใช้ขนาด `78×78` + ไอคอน `30`; ใน `PumpWidget` (คอม) ใช้ขนาด `64×64` + ไอคอน `26` (ควบคุมผ่าน CSS `.f .pbtn` และ `.f.fd .pbtn` ทั้งขนาดปุ่มและขนาด `<svg>` ภายใน, ไม่ส่ง prop ขนาดจอเข้า component)

### 2.2 Design Tokens และ CSS

เพิ่ม tokens ใน `src/styles/tokens.ts` และ regenerate `src/styles/f/tokens.css` (ห้ามเขียน hex/rgb ตรงใน `.css` หรือ `.tsx`):
- สีพื้นและเงาสำหรับปุ่ม `.pbtn` ในโหมดสว่างและมืด อ้างอิงค่า `f_theme.py` (`--pOff`, `--pOffSh`, `--pOn`, `--pOnSh`):
  - เพิ่ม `pump-off-bg` (`#F3F5F8` สว่าง / `#1C2330` มืด) ใน `COLOURS` และเพิ่ม `pump-off` (`0 0 0 1px #E1E5EC` / dark `0 0 0 1px rgba(255,255,255,.08)`) กับ `pump-on` (`0 1px 2px rgba(16,24,40,.08), 0 8px 18px -8px rgba(26,124,245,.6)` / dark `0 8px 18px -8px rgba(74,157,255,.55)`) ใน `SHADOW` / `shadowDark` ของ `tokens.ts`
  - สีพื้น `on` ใช้ `--primary` (`#1570E8`) และสีขอบวงคลื่น `.rip` ใช้ `color-mix(in srgb, var(--accent) 50%, transparent)`
- กฎ CSS ทุกตัวใน `styles/f/` ต้องขึ้นต้นด้วย `.f` (ผ่าน `fTokens.test.ts`):
  - ขนาดมือถือ: `.f .pbtn { width: 4.875rem; height: 4.875rem; }` (`78px`)
  - ขนาดคอม: `.f.fd .pbtn { width: 4rem; height: 4rem; }` (`64px`)
  - hover / active: `@media (hover: hover)` เฉพาะ desktop และ `:active` กดยุบ `scale(.95)` คูณ `--m`
  - `:focus-visible`: `outline: 2px solid var(--accent); outline-offset: 2px;`

### 2.3 การวางในการ์ดมือถือ (`PumpCard`) และกล่องคอม (`PumpWidget`)

- **มือถือ (`src/screens/pond/PondScreen.parts.tsx` · `PumpCard`):**
  - คง `<Card title="ปั๊มน้ำ" icon="pump" ... onOpen={onOpen}>`
  - แถวกลาง (`.prun`):
    - ซ้าย (`.ptxt`): สถานะขนาดใหญ่ (`24px`, `font-weight: 600`) ตามระดับสีของสถานะ (`ทำงาน`, `หยุดชั่วคราว`, `พักอยู่`, `ล็อกอยู่`, `กำลังส่ง…`, `ไม่ทราบ`) + บรรทัดรองบอกรอบเวลา / คำแนะนำ
    - ขวา: `<PumpButton ... />` ขนาด `78×78`
  - หากสั่งไม่ได้ (`why` มีค่า และไม่ซ้ำกับ `busy`): แสดง `.pwhy` ใต้แถวปุ่มเหมือนเดิม
  - ล่างสุด: คงแถบ `.pguard` (`กันเดินแห้ง`) เหมือนเดิม

- **คอม (`src/screens/pond/PondDesk.tsx` · `PumpWidget`):**
  - ใช้ `<Widget title="ปั๊มน้ำ" icon="pump" ... link={{ label: 'ตั้งเวลา', onClick: onSchedule }} onOpen={onOpen}>`
  - `PondScreen.tsx` ส่งค่าคำสั่งปั๊ม (`pumpButtonProps`: `state`, `label`, `why`, `onTap`) เข้า `PondDesk` (ไม่ให้ `PondDesk` เรียก command hook เองเพื่อรักษาโครงสร้างเดิม)
  - เนื้อหาใน `PumpWidget` ตาม `build_f_cdesk.py`:
    - แถวกลาง: ซ้ายเป็นสถานะใหญ่ (`24px`, `600`) + รอบเวลา (`sub`), ขวาเป็น `<PumpButton ... />` ขนาด `64×64`
    - ใต้ปุ่ม: ถ้า `why` มีค่าจากการออฟไลน์/ไม่มีเน็ต/รอลองใหม่ ให้แสดงเหตุผลอ่านชัด
    - แถวล่าง: แสดงสถานะ `กันเดินแห้ง` (`ไอคอน + กันเดินแห้ง + สถานะสีตามระดับ`) ตาม board
  - กดปุ่มกลมบนคอมทำหน้าที่เหมือนมือถือ:
    - ปั๊มทำงาน → เปิด `StopSheet` (ซึ่งเป็น Dialog กลางจอบนคอมอยู่แล้ว)
    - ปั๊มหยุด → เรียก `cmds.startJob('start')` (เปิด Drawer ปั๊มแสดงขั้นตอนทันที)
    - ปั๊มถูกล็อก → เรียก `onOpen()` (เปิด Drawer ปั๊มที่มีเช็กลิสต์ 3 ข้อและปุ่ม `"ปลดล็อกและเปิดปั๊ม"`)

### 2.4 การป้องกันปุ่มซ้อน (`useNoNestedControl` & CSS `z-index`)

- [useNoNestedControl.ts](../../../frontend-app/src/ui/useNoNestedControl.ts): ขยายตัวเลือกอนุญาตปุ่มที่มี `data-card-action` (ควบคู่กับ `[role="switch"]` เดิม) ให้วางภายในการ์ดที่มี `.ocover` ได้ทั้งใน `Card` และ `Widget` (เปิด flag ใน `Widget.tsx` ด้วย)
- [list.css](../../../frontend-app/src/styles/f/list.css): `.f .card.open [data-card-action], .f .wg.open [data-card-action] { position: relative; z-index: 1; }` เพื่อให้ปุ่มกลมอยู่เหนือ `.ocover::after` โดยกดปุ่มกลมแล้วไม่ทะลุไปเปิดหน้าปั๊ม

### 2.5 อัปเดตเอกสาร Spec และ Look-Check

เพื่อให้เอกสารตรงกับ board และโค้ดจริงในทุกจุด:
- [2026-12-10-f-components.md](2026-12-10-f-components.md): เพิ่มหัวข้อ `PumpButton` และปรับข้อความข้อ 6.1 / 6.5 ที่เคยระบุ `Switch` บนการ์ดปั๊ม
- [2026-12-10-f-screens.md](2026-12-10-f-screens.md): ปรับ §6.1 มือถือ (ปุ่มกลมใหญ่ 78×78) และ §6.1 คอม (`PumpWidget` มีปุ่มกลม 64×64 + สถานะกันเดินแห้ง)
- [f-phase1-look-check.md](../../backlog/f-phase1-look-check.md): อัปเดตข้อ 5, 6, 39 หลังถ่ายเทียบ pair ใหม่

---

## 3. ส่วนที่ 2 — คำสั่งรันทดสอบในเครื่องคำสั่งเดียว (`npm run dev:mock`)

### 3.1 พฤติกรรมของ `frontend-app/scripts/dev-mock.mjs`

เพิ่ม `"dev:mock": "node scripts/dev-mock.mjs"` ใน `frontend-app/package.json`:
1. อ่านพอร์ต mock จาก `process.env.MOCK_TB_PORT ?? 18080` แล้วเรียก `startMock({ port })` จาก `../e2e/mock-tb/server.mjs` โดยตรง
   - หากพอร์ตถูกใช้งานอยู่แล้ว ให้แจ้งข้อความเข้าใจง่ายเป็นภาษาไทย/อังกฤษว่ามีโปรเซสใช้พอร์ตนั้นอยู่ แล้ว exit ด้วย code 1 (ไม่เงียบหาย)
2. สปาวน์ Vite (`node ./node_modules/vite/bin/vite.js` พร้อม `--port 5173` เป็นค่าเริ่มต้น และส่งต่อ extra CLI args เช่น `--port 5174` หรือ `--host` ที่ผู้ใช้ส่งหลัง `npm run dev:mock -- ...` ได้) โดยส่ง `FP_TB_URL=http://127.0.0.1:${mock.port}` ใน env
3. พิมพ์สรุปใน terminal เมื่อเริ่ม:
   - URL เข้าใช้งาน เช่น `http://localhost:5173`
   - รายการบัญชีทดสอบจาก `e2e/mock-tb/accounts.json` (`owner`, `customer`, `technician`, `locked`) โดยไม่อ้างอิงรหัสผ่านจริง
   - วิธีสลับดูสถานะจำลองผ่าน `/__mock/` API (เช่น ออฟไลน์ / ล็อก) หากต้องการทดสอบเพิ่ม
4. จัดการ Shutdown อย่างสะอาด:
   - ดัก `SIGINT` / `SIGTERM`: ปิด child process ของ Vite และเรียก `mock.close()` แล้ว exit
   - ถ้า Vite ปิดตัวลงก่อน ให้ปิด `mock.close()` ตามทันทีเพื่อไม่ให้เหลือพอร์ต 18080 ค้างบน Windows

---

## 4. ขอบเขตการทดสอบหลังปรับแก้

- Unit / Component tests (`vitest run`):
  - เพิ่ม `PumpButton` unit tests (5 states, reduced motion `--m: 0`, keyboard focus, `aria-busy`, `disabled`, accessibility/axe)
  - อัปเดต tests ที่เคยอ้างอิง `getByRole('switch', { name: 'ปั๊มน้ำ' })` (`pond.test.tsx`, `commands.test.tsx`, `shell.test.tsx`) และเพิ่ม assertions ใน `pondDesk.test.tsx` สำหรับปุ่มกลม `PumpWidget` (กดเปิด, กดหยุด → `StopSheet`, กดตอนล็อก → เปิด Drawer ปั๊ม, กดตอนออฟไลน์ → ปิดใช้ + เหตุผล)
  - ตรวจ `fTokens.test.ts` และ `arch.test.ts` ผ่านทั้งหมด (ไม่มี hex/rgb นอก `tokens.ts`, ทุก CSS selector ขึ้นต้นด้วย `.f`)
- Static checks: `npm run typecheck`, `npm run lint`, `npm run build`
- E2E tests (`playwright test`):
  - อัปเดต helper ใน `e2e/pump.spec.ts`, `e2e/bench.spec.ts` (และ `e2e/zz-shots.spec.ts` ที่ยัง untracked) จาก `switch` เป็นปุ่มกลมปั๊มน้ำ พร้อมทดสอบกดปุ่มบน desktop (`1440`) ด้วย
- Look-check & Preview จริง:
  - ถ่ายคู่เทียบหน้าบ่อ (มือถือ 390 + คอม 1440, สว่าง/มืด, ปกติ/ล็อก/ออฟไลน์) ยืนยันตรง board
  - ทดสอบรัน `npm run dev:mock` จริงและเปิดดูในเบราว์เซอร์สำหรับผู้ใช้
