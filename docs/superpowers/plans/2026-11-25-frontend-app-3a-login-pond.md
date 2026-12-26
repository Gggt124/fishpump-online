# แอปหน้าบ้าน 3a: โครงแอป เข้าสู่ระบบ และหน้าบ่อ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** สร้างแอปเว็บใน `frontend-app/` ที่ให้เจ้าของบ่อเข้าสู่ระบบ ThingsBoard แล้วเห็นสถานะบ่อจริงแบบสด พร้อมสั่งเปิด หยุด และปลดล็อกปั๊มได้ และรู้ผลจริงจากบอร์ด (spec ข้อ 7 จอ ก1–ก7 และ ข1–ข10)

**Architecture:**
- **ไฟล์นิ่ง:** React + Vite เป็นเว็บนิ่ง คุยกับ REST และ WebSocket ของ ThingsBoard โดยตรง ตอนพัฒนาผ่าน proxy ของ Vite
- **ชั้น ThingsBoard ชั้นเดียว:** โมดูล `src/tb/` เป็นที่เดียวที่เรียก `fetch` และ `WebSocket` หน้าจอทุกจอรับ `TbClient` ผ่าน React context จึงทดสอบด้วยตัวปลอมได้
- **ตรรกะแยกจากหน้าจอ:** `src/domain/` เป็นฟังก์ชันล้วนที่แปลงข้อมูล ThingsBoard เป็นสิ่งที่จอต้องแสดง เช่น สถานะบ่อ ค่าเก่า สถานะการ์ดอุปกรณ์ และข้อความ error ภาษาไทย
- **หน้าตา:** token สีและรูปทรงมาจาก `fp.css` ของกระดาน แปลงเป็น theme ของ Tailwind v4 ชื่อเดิม ชิ้นส่วน Magic UI คัดลอกเข้าโปรเจกต์ผ่าน shadcn CLI

**Tech Stack:** Node 24, npm, Vite, React 19, TypeScript (strict), Tailwind CSS v4, shadcn/ui, Magic UI, `motion`, React Router, TanStack Query v5, `vite-plugin-pwa`, Vitest + Testing Library + jsdom + `vitest-axe`

**Spec:** `docs/superpowers/specs/2026-11-24-frontend-app-design.md` ข้อ 3, 4, 6.1, 6.2, 7 (ก, ข), 7.1, 7.2, 8, 9, 10, 11 และ 15

**หน้าตาที่อนุมัติ:** กระดาน "fishpump ทุกหน้าจอ" https://claude.ai/artifact/SoikqTc7rZKFhXPMNvKwKX หน้า 1 (ก1–ก7), หน้า 2 (ข1–ข10) และหน้า 6 (ฉ1 ชุดสีและชิ้นส่วน) อ่านไฟล์ด้วย Artifact tool (`read` ตาม `path` เช่น `project/pond-ok.dc.html`, `project/fp.css`) ภาพปลาคาร์ปคือ asset `80bdcf01f4fad9e6a2d9836f78a908e8` ของกระดาน ส่วนน้ำที่ขยับแบบ WebGL อยู่ใน prototype https://claude.ai/artifact/HJdQWQ8kcJKpXaDdqgcjgV

## ขอบเขตของแผนนี้

งานหน้าบ้านของ spec ใหญ่เกินแผนเดียว จึงแบ่งเป็น 3 แผน แต่ละแผนได้แอปที่ทำงานและทดสอบได้เอง:

| แผน | จอ | สิ่งที่ได้ |
|---|---|---|
| **3a (แผนนี้)** | ก1–ก7, หน้าตั้งรหัสผ่านจากอีเมล, ข1–ข10 | โครงแอป, ชั้น ThingsBoard, เข้าสู่ระบบ, หน้าบ่อสด, สั่งปั๊ม, ปลดล็อก, PWA, CI |
| 3b | ค1–ค5, ง1–ง6 | กราฟ, แจ้งเตือนและรับทราบ, ตั้งค่าที่ลูกค้าแก้ได้, ธีมและขนาดตัวหนังสือใน user settings |
| 3c | จ1–จ8 | ภาพรวมทุกบ่อ, ลูกค้า, ผูกบอร์ด, OTA, ทางของร้าน (`apply_request` / `apply_result`), บัญชีช่าง |

ในแผนนี้ แท็บ "กราฟ" "แจ้งเตือน" และ "ตั้งค่า" มีอยู่ในเมนูล่าง แต่พาไปหน้าที่เขียนว่า "ส่วนนี้ยังไม่เปิดใช้ในรุ่นนี้" ส่วนคนของร้าน (`TENANT_ADMIN`) ล็อกอินได้และเห็นทุกบ่อของ tenant ผ่านจอ ข เดียวกัน จนกว่าแผน 3c จะเพิ่มจอ จ แอปยังไม่ปล่อยให้ลูกค้าใช้จนกว่าจะครบ 3 แผน

## Global Constraints

- **ThingsBoard CE 4.3.1 เท่านั้น:** ไม่มีเซิร์ฟเวอร์ของเราเอง แอปเรียก `/api` และ `/api/ws` ของ ThingsBoard เท่านั้น
- **ไฟล์และเครื่องมือ:** ทุกอย่างอยู่ใน `frontend-app/` และใช้ npm พร้อม `package-lock.json` TypeScript เปิด `strict`
- **ชั้น ThingsBoard:** มีแค่ `src/tb/` ที่เรียก `fetch` หรือ `new WebSocket` (Task 14 มี test ที่ค้นหาคำเหล่านี้นอก `src/tb/`)
- **token:** เก็บใน `localStorage` key `fp.jwt` และ `fp.refresh` ต่ออายุด้วย `POST /api/auth/token` ออกจากระบบแล้วต้องล้างทั้งคู่
- **RPC:** ใช้ `POST /api/plugins/rpc/twoway/{deviceId}` ทุกคำสั่ง อ่าน `ok` และ `error` จากคำตอบ ห้ามแสดงว่าสำเร็จก่อนได้คำตอบ และห้ามส่งซ้ำเองเมื่อหมดเวลา
- **คำสั่งอันตราย:** แอปห้ามส่ง method ใน `thingsboard/rpc_policy.json` (`dangerous_methods` และ `cooling.mode.set` ที่ mode อยู่ใน `dangerous_cooling_modes`) เป็น RPC ตรง แอป import ไฟล์นี้โดยตรง ไม่คัดลอกรายการ
- **ค่าเก่า:** ค่าล่าสุดที่เก่ากว่า 90 วินาทีติดป้าย "ค่าเก่า" พร้อมเวลาของค่า ข้อความรอบอัปเดตคือ "อัปเดตทุก 30 วินาที"
- **ติดต่อไม่ได้:** เมื่อ server attribute `active` ของบอร์ดเป็น false แสดงจอ ข3 และปุ่มสั่งงานกดไม่ได้ ถ้าค่าเก่าแต่ `active` ยังเป็น true ยังสั่งงานได้
- **ตัวเลขที่วิ่ง:** วิ่งจากค่าเก่าไปค่าใหม่เท่านั้น ห้ามวิ่งจาก 0
- **ผู้สูงวัย:**
  - ตัวหนังสือ 17px ขึ้นไป
  - จุดแตะ 48px ขึ้นไป ปุ่มหลักสูง 56–58px
  - ตัวหนังสือกับพื้นตัดกันอย่างน้อย 4.5:1
  - ทุกสถานะบอกด้วยไอคอน คำ และสีพร้อมกัน
  - ตั้ง "ลดการเคลื่อนไหว" แล้วทุกการขยับหยุด
  - ใช้ได้ที่จอกว้าง 360px
- **หน้าเข้าสู่ระบบ:** มีหน้าตาเดียวตามกระดาน (ภาพบ่อมืด ปุ่มทอง แผ่นกระจก) ไม่เปลี่ยนตามธีม และมีเครดิต "ภาพ: Iván Martínez Díaz / Unsplash"
- **ภาษา:** ข้อความในแอปเป็นภาษาไทยทั้งหมด และต้องตรงกับความจริงของระบบ
- **สี:** สีพาสเทลบอกชนิดอุปกรณ์เท่านั้น เขียว เหลือง แดง และเทาใช้กับสถานะเท่านั้น ค่าสีตาม spec ข้อ 8
- **Magic UI ที่ใช้ในแผนนี้:** Animated Circular Progress Bar, Number Ticker, Ripple, Border Beam, Pulsating Button ปุ่มที่เต้นมีได้ปุ่มเดียวต่อจอ และห้ามใช้ Meteors, Particles, Confetti, ตัวหนังสือที่เปลี่ยนรูป และ Dock
- **PWA:** service worker เก็บเฉพาะไฟล์ของแอป ไม่เก็บคำตอบของ `/api`
- **git:**
  - ห้าม stage `firmware/.vscode/settings.json` และ `docs/bench-test-alarms.md`
  - ห้าม `git stash`, `git reset` และ `git checkout --`
  - commit ลงท้ายด้วย `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  - ห้าม push จนกว่าผู้ใช้สั่ง
- **branch:** `feature/frontend-app-3a` แตกจาก `main` (`70a5d8d`)
- **รหัสผ่าน:** Claude ห้ามพิมพ์รหัสผ่านของ ThingsBoard แทนผู้ใช้ การทดสอบกับ ThingsBoard จริงเป็นของผู้ใช้ตามคู่มือใน Task 14

## Review Focus

1. **เปิดแอปค้างไว้หลายชั่วโมงจน JWT และ refresh token หมดอายุ:** แอปต้องพาไปหน้าเข้าสู่ระบบครั้งเดียว ไม่วนขอ token ซ้ำและไม่ค้างที่จอว่าง ทดสอบที่ Task 2 (`refresh fails once then logs out`) และ Task 10 (`expired session shows login`)
2. **บอร์ดใหม่ที่ยังไม่มี telemetry เลย:** การ์ดต้องแสดง "ยังไม่มีข้อมูล" ห้ามแสดง 0 หรือ NaN และห้ามขึ้น "ปลาปลอดภัย" ทดสอบที่ Task 6 (`no telemetry is not ok`) และ Task 11 (`renders a pond with no data`)
3. **RPC หมดเวลาแต่บอร์ดทำไปแล้ว (คำตอบหาย):** แอปบอก "บอร์ดยังไม่ตอบ ยังไม่ได้ทำ" ไม่ส่งซ้ำเอง และการ์ดปั๊มเปลี่ยนตาม telemetry ที่มาทีหลัง ทดสอบที่ Task 12 (`timeout sends one rpc only`)
4. **ts ของค่าอยู่ในอนาคต (นาฬิกาเพี้ยน):** อายุของค่าต้องเป็น 0 ไม่ใช่ติดลบ และไม่แสดง "-5 วินาทีที่แล้ว" ทดสอบที่ Task 6 (`future ts counts as fresh`)
5. **ลูกค้าที่ยังไม่มีบ่อในบัญชี:** แสดง "ยังไม่มีบ่อในบัญชีนี้ ติดต่อผู้ติดตั้ง" ไม่ crash ทดสอบที่ Task 10 (`no ponds shows empty state`)

---

## ค่าจากบอร์ดที่แอปใช้ (ตรวจกับโค้ดแล้ว 2026-11-25)

ที่มา: `firmware/components/signal_registry/signal_registry.c`, `firmware/components/uplink_format/uplink_format.c`, `docs/firmware/device-api.md` ข้อ 2–4 และ 11

- **telemetry ค่าเซนเซอร์:**
  - `water_ph`, `water_temp_c` (หัว pH), `pt100_temp_c`, `pt100_fault`
  - `pump_power_w`, `chiller_power_w`, `pump_energy_wh`, `chiller_energy_wh`
  - `relay1_on`, `pump_is_running`, `pump_active_set`, `float_high`, `flow_on`
  - `cooling_on`, `cooling_duty_pct`
- **status telemetry:** `pump_phase` (`on`/`off`/`idle`), `pump_countdown_sec`, `pump_resume_sec`, `wash_running`, `wash_phase`, `wash_countdown_sec`, `dry_run_enabled`, `dry_run_state` (`disabled`/`monitoring`/`waiting`/`locked`), `dry_run_trips`, `dry_run_max_retries`, `dry_run_wait_sec`, `cooling_mode_name` (`auto`/`force_off`/`test`), `cooling_sensor_state`, `cooling_fault_code`
- **client attribute:** `cfg_pump`, `cfg_cooling`, `cfg_protection`, `alarm_rules` (array ของกฎ), `contract_version`, `tb_link`
- **server attribute ของ device:** `active`
- **alarm ของ ThingsBoard:** type `rule_<id>` ส่วน details คือ event ของบอร์ด (`name`, `rule_id`, `severity`, `value`) alarm กันปั๊มเดินแห้งคือ `rule_65001` (CRITICAL)
- **อุณหภูมิน้ำบนเกจ (ผมตัดสินเอง):** ใช้ `pt100_temp_c` เมื่อมีค่าและ `pt100_fault` ไม่เป็น true เพราะเป็นตัวที่คุมความเย็นและใช้กับกฎ "น้ำร้อนเกิน" ถ้าไม่มีให้ใช้ `water_temp_c`

---

### Task 1: โครงแอป, token สี, PWA และ CI

**Files:**
- Create: `frontend-app/` จาก `npm create vite@latest frontend-app -- --template react-ts` (ลบ `.gitkeep` และ `dist/` กับ `node_modules/` เก่าที่ gitignore ไว้ก่อนสร้าง)
- Create: `frontend-app/src/styles/tokens.css`, `frontend-app/src/styles/app.css`, `frontend-app/vite.config.ts`, `frontend-app/src/pwa.ts`, `frontend-app/README.md`, `frontend-app/public/koi.jpg`, `frontend-app/public/icons/*`
- Create: `frontend-app/src/test/setup.ts`, `frontend-app/src/pwa.test.ts`, `frontend-app/src/styles/contrast.test.ts`
- Modify: `.github/workflows/ci.yml` (job ใหม่ `frontend`)

**Interfaces:**
- Produces:
  - script ใน `package.json`: `dev`, `build` (`tsc -b && vite build`), `test` (`vitest run`), `typecheck` (`tsc -b --noEmit`)
  - `pwaOptions: Partial<VitePWAOptions>` ใน `src/pwa.ts`
  - token CSS ใน `@theme` ของ Tailwind ชื่อเดิมของ `fp.css` เช่น `--color-bg`, `--color-surface`, `--color-surface2`, `--color-ink`, `--color-ink2`, `--color-ink3`, `--color-brand`, `--color-ok`, `--color-ok-bg`, `--color-warn`, `--color-warn-bg`, `--color-bad`, `--color-bad-bg`, `--color-off`, `--color-off-bg`, `--color-p-pump`, `--color-p-pump-i` (และ cool, filter, guard, power)
  - ธีมมืดใช้ selector `[data-theme="dark"]` และค่าจาก `.ph.dark` ของ `fp.css`
  - `export const TOKENS_LIGHT` และ `TOKENS_DARK` (record ของ hex) ใน `src/styles/tokens.ts` เพื่อให้ test ตรวจสีได้

- [ ] **Step 1: สร้างโครงแล้วติดตั้งของ**

ติดตั้ง `tailwindcss @tailwindcss/vite react-router @tanstack/react-query motion vite-plugin-pwa` และ dev `vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom vitest-axe` แล้วรัน `npx shadcn@latest init` (Tailwind v4, alias `@/` = `src/`)

Run: `npm --prefix frontend-app run build`
Expected: build ผ่าน มี `frontend-app/dist/index.html`

- [ ] **Step 2: เขียน test ที่ล้ม**

```ts
// src/pwa.test.ts
test('service worker caches only app files', () => {
  expect(pwaOptions.workbox?.runtimeCaching).toBeUndefined();
  expect(pwaOptions.workbox?.navigateFallbackDenylist?.some(r => r.test('/api/ws'))).toBe(true);
  expect(pwaOptions.manifest && pwaOptions.manifest.lang).toBe('th');
});
// src/styles/contrast.test.ts
test.each(TEXT_PAIRS)('%s on %s is at least 4.5:1 in light and dark', (fg, bg) => {
  expect(contrast(TOKENS_LIGHT[fg], TOKENS_LIGHT[bg])).toBeGreaterThanOrEqual(4.5);
  expect(contrast(TOKENS_DARK[fg], TOKENS_DARK[bg])).toBeGreaterThanOrEqual(4.5);
});
```

`TEXT_PAIRS` คือคู่ที่ใช้จริง: `ink`, `ink2`, `ink3` บน `bg`, `surface`, `surface2` และ `ok`/`warn`/`bad`/`off` บน `*-bg` ของตัวเองและบน `surface` ส่วน `contrast()` เขียนเองตามสูตร WCAG 2.1 relative luminance

- [ ] **Step 3: รันให้ล้ม**

Run: `npm --prefix frontend-app test`
Expected: FAIL เพราะ `pwaOptions` และ `TOKENS_LIGHT` ยังไม่มี

- [ ] **Step 4: ทำ token, PWA, proxy, ฟอนต์ และภาพ**

- **token:** แปลงค่าสีจาก `fp.css` (บรรทัด `:root` และ `.ph.dark`) ไปเป็น `tokens.css` และ `tokens.ts` ให้ตรงกัน ถ้าคู่สีใดไม่ถึง 4.5:1 ให้แก้ให้เข้มขึ้นเท่าที่จำเป็น แล้วจดเป็น ruling
- **ฟอนต์:** Anuphan 400–700 และ Noto Serif Thai 500 จาก Google Fonts ใน `index.html` ขนาดฐานของ `html` คือ 17px
- **PWA:** `VitePWA(pwaOptions)` แบบ `generateSW` โดย `workbox.globPatterns` เป็นไฟล์ของแอป, `navigateFallbackDenylist: [/^\/api/]` และไม่มี `runtimeCaching` ส่วน manifest มี `name: "fishpump"`, `lang: "th"`, `display: "standalone"`, `theme_color: "#12423B"` และไอคอน 192 กับ 512
- **proxy:** `server.proxy` ส่ง `/api` ไปที่ `process.env.FP_TB_URL ?? "http://192.168.1.51:8080"` และส่ง `/api/ws` แบบ `ws: true` ส่วน `server.fs.allow` เพิ่ม `../thingsboard` เพื่อ import `rpc_policy.json`
- **ภาพ:** ดึง asset `80bdcf01f4fad9e6a2d9836f78a908e8` จากกระดานมาเป็น `public/koi.jpg`
- **README:** วิธีรัน (`npm install`, `FP_TB_URL=... npm run dev`, `npm test`, `npm run build`) และบอกว่า `dist/` วางหลัง reverse proxy เดียวกับ ThingsBoard (spec ข้อ 11)

- [ ] **Step 5: รันให้ผ่าน**

Run: `npm --prefix frontend-app test && npm --prefix frontend-app run build`
Expected: PASS ทั้งหมด และ build ผ่าน

- [ ] **Step 6: เพิ่ม job ใน CI**

job `frontend` บน `ubuntu-latest` ใช้ `actions/setup-node@v4` กับ node 24 และ cache npm ของ `frontend-app/package-lock.json` แล้วรัน `npm ci`, `npm run typecheck`, `npm test` และ `npm run build` ใน `frontend-app/`

- [ ] **Step 7: Commit**

```bash
git add frontend-app .github/workflows/ci.yml
git commit -m "feat(app): scaffold frontend-app with tokens, PWA and CI"
```

---

### Task 2: การเข้าสู่ระบบและ token (`src/tb/http.ts`, `src/tb/auth.ts`)

**Files:**
- Create: `frontend-app/src/tb/types.ts`, `frontend-app/src/tb/http.ts`, `frontend-app/src/tb/auth.ts`
- Test: `frontend-app/src/tb/auth.test.ts`, `frontend-app/src/test/fakeFetch.ts`

**Interfaces:**
- Produces:
  ```ts
  type Authority = 'TENANT_ADMIN' | 'CUSTOMER_USER' | 'SYS_ADMIN';
  interface TbUser { id: string; email: string; authority: Authority; customerId: string | null;
                     firstName: string | null; fishpumpRole: 'owner' | 'technician' | null }
  type LoginErrorKind = 'bad_credentials' | 'locked' | 'network' | 'server';
  class LoginError extends Error { kind: LoginErrorKind }
  interface Http { get<T>(path: string, query?: Record<string, string | number>): Promise<T>;
                   post<T>(path: string, body?: unknown, opts?: { timeoutMs?: number }): Promise<HttpResult<T>>;
                   token(): Promise<string | null> }
  type HttpResult<T> = { status: number; body: T | null };
  interface Auth { login(email: string, password: string): Promise<TbUser>; logout(): void;
                   currentUser(): Promise<TbUser | null>; requestReset(email: string): Promise<void>;
                   activate(token: string, password: string): Promise<TbUser>;
                   resetPassword(token: string, password: string): Promise<TbUser>;
                   passwordPolicy(): Promise<{ minimumLength: number }>; onLogout(cb: () => void): () => void }
  function createHttp(opts: { fetch: typeof fetch; storage: Storage; onAuthLost: () => void }): Http;
  function createAuth(http: Http, storage: Storage): Auth;
  ```
- `fishpumpRole` อ่านจาก `additionalInfo.fishpump_role` ของผู้ใช้ (spec ข้อ 6.1) ถ้าไม่มีเป็น null

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('login stores both tokens and loads the user', async () => {
  // fake POST /api/auth/login -> {token, refreshToken}; GET /api/auth/user -> {authority:'CUSTOMER_USER', customerId:{id:'c1'}, additionalInfo:{}}
  const user = await auth.login('a@b.co', 'pw');
  expect(storage.getItem('fp.jwt')).toBe('J1'); expect(storage.getItem('fp.refresh')).toBe('R1');
  expect(user).toMatchObject({ authority: 'CUSTOMER_USER', customerId: 'c1', fishpumpRole: null });
});
test('401 on login is bad_credentials and keeps no token', ...);          // expect kind 'bad_credentials', storage empty
test('network failure on login is network', ...);                         // fetch rejects -> kind 'network'
test('a 401 on a call refreshes once and retries', async () => {
  // GET /api/x -> 401; POST /api/auth/token {refreshToken:'R1'} -> {token:'J2', refreshToken:'R2'}; GET /api/x -> 200
  await http.get('/api/x');
  expect(fetchCalls('/api/auth/token')).toBe(1); expect(storage.getItem('fp.jwt')).toBe('J2');
});
test('refresh fails once then logs out', async () => {
  // GET /api/x -> 401; POST /api/auth/token -> 401
  await expect(http.get('/api/x')).rejects.toThrow();
  expect(fetchCalls('/api/auth/token')).toBe(1); expect(storage.getItem('fp.jwt')).toBeNull();
  expect(storage.getItem('fp.refresh')).toBeNull(); expect(onAuthLost).toHaveBeenCalledTimes(1);
});
test('two calls that both get 401 share one refresh', ...);              // fetchCalls('/api/auth/token') === 1
test('logout clears both tokens', ...);
test('activate and resetPassword log the user in', ...);                 // POST /api/noauth/activate?sendActivationMail=false, POST /api/noauth/resetPassword
test('requestReset posts the email and never reveals if it exists', ...); // 400 or 200 both resolve
```

- [ ] **Step 2: รันให้ล้ม**

Run: `npm --prefix frontend-app test -- src/tb/auth.test.ts`
Expected: FAIL เพราะ `createAuth` ยังไม่มี

- [ ] **Step 3: ทำ `createHttp` และ `createAuth`**

- ทุก call ใส่ header `X-Authorization: Bearer <jwt>`
- refresh ที่ทำพร้อมกันหลาย call ใช้ promise เดียวกัน
- `post` ใช้ `AbortController` ตาม `timeoutMs` และคืน `{status: 408, body: null}` เมื่อหมดเวลาฝั่งแอป
- ถ้า refresh ล้มให้ล้าง token และเรียก `onAuthLost` ครั้งเดียว
- `locked` คือ 401 ที่ `message` มีคำว่า `locked` (ข้อความของ ThingsBoard เมื่อบัญชีถูกล็อกเพราะใส่รหัสผิดหลายครั้ง)

- [ ] **Step 4: รันให้ผ่าน**

Run: `npm --prefix frontend-app test -- src/tb/auth.test.ts`
Expected: PASS

- [ ] **Step 5: Commit** `feat(app): ThingsBoard login, token refresh and logout`

---

### Task 3: RPC และตารางสิทธิ์ (`src/tb/rpc.ts`, `src/domain/permissions.ts`)

**Files:**
- Create: `frontend-app/src/tb/rpc.ts`, `frontend-app/src/domain/permissions.ts`
- Test: `frontend-app/src/tb/rpc.test.ts`, `frontend-app/src/domain/permissions.test.ts`

**Interfaces:**
- Consumes: `Http` (Task 2), `thingsboard/rpc_policy.json`
- Produces:
  ```ts
  type RpcResult = { ok: true; reply: Record<string, unknown> }
                 | { ok: false; error: string; reply: Record<string, unknown> | null };
  function rpcTwoWay(http: Http, deviceId: string, method: string, params?: object,
                     opts?: { timeoutMs?: number }): Promise<RpcResult>;   // ค่าเริ่มต้น timeoutMs 15000
  type Role = 'customer' | 'owner' | 'technician';
  function roleOf(user: TbUser): Role;          // CUSTOMER_USER -> customer; TENANT_ADMIN -> fishpumpRole ?? 'owner'
  function isDangerous(method: string, params?: object): boolean;
  function canSendDirect(method: string, params?: object): boolean;   // false สำหรับอันตรายทุกบทบาท และ hardware.map.set, wifi.disconnect
  function canChange(role: Role, method: string, params?: object): boolean; // คนของร้านได้ทุกตัวยกเว้น LOCAL_ONLY, ลูกค้าไม่ได้ตัวอันตราย
  ```

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
// permissions.test.ts: ตาราง spec ข้อ 6.2 ทุกแถว
test.each([
  ['customer', 'pump.start', {}, true], ['customer', 'pump.control', { action: 'stop', resume_after_min: 30 }, true],
  ['customer', 'pump.config.set', {}, true], ['customer', 'alarms.rules.set', {}, true], ['customer', 'alarms.ack', {}, true],
  ['customer', 'wifi.connect', {}, true], ['customer', 'cooling.mode.set', { mode: 'auto' }, true],
  ['customer', 'cooling.mode.set', { mode: 'force_off' }, true], ['customer', 'cooling.mode.set', { mode: 'test' }, false],
  ['customer', 'cooling.mode.set', { mode: 'test_on' }, false], ['customer', 'protection.set', {}, false],
  ['customer', 'protection.measure.set', {}, false], ['customer', 'cooling.config.set', {}, false],
  ['customer', 'water.calibrate', {}, false], ['customer', 'water.calibrate.cancel', {}, false],
  ['customer', 'water.offset', {}, false], ['customer', 'power.reset_energy', {}, false],
  ['technician', 'protection.set', {}, true], ['owner', 'cooling.config.set', {}, true],
  ['owner', 'hardware.map.set', {}, false], ['technician', 'wifi.disconnect', {}, false],
])('%s may change %s %j: %s', (role, method, params, want) => expect(canChange(role, method, params)).toBe(want));
test('every dangerous method in rpc_policy.json is refused direct', () => {
  for (const m of policy.dangerous_methods) expect(canSendDirect(m, {})).toBe(false);
});
// rpc.test.ts
test('reply with ok:true is ok', ...);                 // 200 {ok:true,x:1} -> {ok:true, reply:{ok:true,x:1}}
test('reply with ok:false carries the board error', ...); // 200 {ok:false,error:'dry_run_locked'} -> error 'dry_run_locked'
test('HTTP 408 and 504 are no_reply', ...);
test('HTTP 409 is board_offline', ...);
test('other HTTP errors are rpc_failed', ...);
test('a dangerous method is refused without any request', async () => {
  const r = await rpcTwoWay(http, 'd1', 'protection.set', { pump: {} });
  expect(r).toEqual({ ok: false, error: 'not_allowed', reply: null }); expect(fetchCount()).toBe(0);
});
```

- [ ] **Step 2: รันให้ล้ม** Run: `npm --prefix frontend-app test -- src/tb/rpc.test.ts src/domain/permissions.test.ts` Expected: FAIL (ยังไม่มีโมดูล)

- [ ] **Step 3: ทำทั้งสองโมดูล** body ของ RPC คือ `{method, params, timeout: timeoutMs}` และอ่าน `params` แบบเดียวกับ `thingsboard/rpc_policy.py` คือดูทั้ง object เป็นข้อความ เพื่อให้ผลเหมือน rule chain

- [ ] **Step 4: รันให้ผ่าน** Expected: PASS

- [ ] **Step 5: Commit** `feat(app): two-way RPC and the permission table from rpc_policy.json`

---

### Task 4: ค่าสดผ่าน WebSocket (`src/tb/live.ts`)

**Files:**
- Create: `frontend-app/src/tb/live.ts`
- Test: `frontend-app/src/tb/live.test.ts`, `frontend-app/src/test/fakeSocket.ts`

**Interfaces:**
- Consumes: `Http.token()` (Task 2)
- Produces:
  ```ts
  interface TsValue { ts: number; value: unknown }   // value แปลงจากข้อความแล้ว: "true" -> true, "26.4" -> 26.4, JSON -> object
  interface DeviceSnapshot { telemetry: Record<string, TsValue>; client: Record<string, TsValue>; server: Record<string, TsValue> }
  function subscribeDevice(deps: { token: () => Promise<string | null>; socket: (url: string) => WebSocket; url: string },
                           deviceId: string, onSnapshot: (s: DeviceSnapshot) => void,
                           onLink?: (up: boolean) => void): () => void;
  ```

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('first frame authenticates and subscribes to latest telemetry, client and server attributes', async () => {
  const sent = JSON.parse(sock.sent[0]);
  expect(sent.authCmd).toEqual({ cmdId: 0, token: 'J1' });
  expect(sent.cmds).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'TIMESERIES', entityType: 'DEVICE', entityId: 'd1', scope: 'LATEST_TELEMETRY' }),
    expect.objectContaining({ type: 'ATTRIBUTES', entityType: 'DEVICE', entityId: 'd1', scope: 'CLIENT_SCOPE' }),
    expect.objectContaining({ type: 'ATTRIBUTES', entityType: 'DEVICE', entityId: 'd1', scope: 'SERVER_SCOPE', keys: 'active' }),
  ]));
});
test('updates merge into one snapshot with parsed values', ...);   // {subscriptionId:1,data:{water_ph:[[1000,"7.6"]],relay1_on:[[1000,"true"]]}} -> telemetry.water_ph {ts:1000,value:7.6}, relay1_on true
test('an older ts never replaces a newer value', ...);
test('a JSON attribute value is parsed to an object', ...);         // cfg_protection '{"pump":{...}}' -> object
test('reconnects after close with 1, 2, 5, 10, 30 s backoff and resubscribes', ...); // vi.useFakeTimers
test('unsubscribe closes the socket and stops reconnecting', ...);
test('onLink reports down on close and up after the first update', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL

- [ ] **Step 3: ทำ `subscribeDevice`** ใช้รูปแบบคำสั่ง `cmds` ของ ThingsBoard 4.x ถ้า bench ใน Task 14 พบว่า 4.3.1 ไม่รับรูปแบบนี้ ให้แก้ที่นี่ที่เดียวแล้วจดเป็น ruling

- [ ] **Step 4: รันให้ผ่าน** Expected: PASS

- [ ] **Step 5: Commit** `feat(app): live device values over the ThingsBoard WebSocket`

---

### Task 5: ข้อมูลอื่นจาก REST และ `TbClient` (`src/tb/queries.ts`, `src/tb/client.ts`)

**Files:**
- Create: `frontend-app/src/tb/queries.ts`, `frontend-app/src/tb/client.ts`, `frontend-app/src/tb/context.tsx`
- Create: `frontend-app/src/test/fakeTb.ts` (ตัวปลอมของ `TbClient` ที่ทุก test ของหน้าจอใช้)
- Test: `frontend-app/src/tb/queries.test.ts`

**Interfaces:**
- Consumes: Task 2–4
- Produces:
  ```ts
  interface Pond { id: string; name: string; label: string | null }       // ชื่อที่แสดง = label ?? name
  interface TbAlarm { id: string; type: string; severity: 'CRITICAL' | 'MAJOR' | 'MINOR' | 'WARNING' | 'INDETERMINATE';
                      acknowledged: boolean; startTs: number; name: string | null; ruleId: number | null }
  interface ShopContact { name: string | null; phone: string | null }
  interface TbClient extends Auth {
    listPonds(user: TbUser): Promise<Pond[]>;                 // ลูกค้า: /api/customer/{cid}/devices?type=fishpump, ร้าน: /api/tenant/devices?type=fishpump (pageSize 100)
    activeAlarms(deviceId: string): Promise<TbAlarm[]>;       // /api/alarm/DEVICE/{id}?searchStatus=ACTIVE&pageSize=50&page=0
    history(deviceId: string, keys: string[], startTs: number, endTs: number): Promise<Record<string, TsValue[]>>;
    alarmCountSince(deviceId: string, type: string, startTs: number): Promise<number>;
    shopContact(customerId: string): Promise<ShopContact>;   // server attribute ของ Customer: shop_name, shop_phone
    rpc(deviceId: string, method: string, params?: object, opts?: { timeoutMs?: number }): Promise<RpcResult>;
    subscribe(deviceId: string, onSnapshot: (s: DeviceSnapshot) => void, onLink?: (up: boolean) => void): () => void;
  }
  function createTbClient(env: { fetch: typeof fetch; storage: Storage; socket: (url: string) => WebSocket; origin: string }): TbClient;
  const TbProvider: React.FC<{ client: TbClient; children: React.ReactNode }>; function useTb(): TbClient;
  ```
- **ชื่อ key ของร้านบน Customer (ผมตัดสินเอง):** `shop_name` และ `shop_phone` เป็น SERVER_SCOPE attribute ของ Customer แผน 3c เขียนค่าเหล่านี้ (spec ข้อ 14 ข้อ 3) ตอนนี้ถ้ายังไม่มีค่า ปุ่ม "โทรหาช่าง" จะไม่แสดง

- [ ] **Step 1: เขียน test ที่ล้ม**: `listPonds uses the customer path for customers`, `listPonds uses the tenant path for tenant admins`, `activeAlarms maps details.name and details.rule_id`, `history parses string values to numbers and booleans`, `shopContact returns nulls when the attributes are missing`
- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `queries.ts`, `client.ts` (รวม Task 2–4), `context.tsx` และ `fakeTb.ts`** ตัวปลอมเก็บ `rpcCalls` ไว้ให้ test ตรวจ และให้ test สั่งคำตอบของแต่ละ method ได้
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): TbClient with ponds, alarms, history and a fake for tests`

---

### Task 6: แปลงข้อมูลเป็นสถานะบ่อ (`src/domain/pond.ts`)

**Files:**
- Create: `frontend-app/src/domain/freshness.ts`, `frontend-app/src/domain/pond.ts`, `frontend-app/src/domain/tiles.ts`, `frontend-app/src/domain/format.ts`
- Test: `frontend-app/src/domain/freshness.test.ts`, `frontend-app/src/domain/pond.test.ts`, `frontend-app/src/domain/tiles.test.ts`, `frontend-app/src/domain/format.test.ts`

**Interfaces:**
- Consumes: `DeviceSnapshot`, `TbAlarm`
- Produces:
  ```ts
  const STALE_MS = 90_000;
  function ageMs(ts: number, now: number): number;                 // ไม่ติดลบ
  function isStale(ts: number | undefined, now: number): boolean;  // ไม่มีค่าก็นับว่าเก่า
  type Level = 'ok' | 'warn' | 'bad' | 'off';
  interface GaugeView { value: number | null; ts: number | null; unit: '°C' | 'pH'; range: [number, number]; rangeSet: boolean;
                        scale: [number, number]; level: 'ok' | 'warn' | 'none'; stale: boolean }
  interface TileView { level: 'ok' | 'idle' | 'warn' | 'bad' | 'off'; state: string; sub: string; action: 'stop' | 'start' | 'open' | null }
  interface PondView { level: Level; title: string; detail: string; lastTs: number | null; stale: boolean; online: boolean;
                       noData: boolean; temp: GaugeView; ph: GaugeView; pump: TileView; cool: TileView; wash: TileView; guard: TileView;
                       powerW: { pump: number | null; chiller: number | null }; dangerAlarm: TbAlarm | null; dryRunLocked: boolean }
  function derivePond(s: DeviceSnapshot, alarms: TbAlarm[], now: number): PondView;
  function sortPonds<T extends { view: PondView }>(ponds: T[]): T[];  // bad, warn, off, ok แล้วตามชื่อ
  function agoText(ms: number): string;      // "4 วินาทีที่แล้ว", "14 นาทีแล้ว", "2 ชั่วโมงแล้ว"
  function countdownText(sec: number): string; // 760 -> "12:40 นาที", 6300 -> "1 ชม. 45 นาที"
  function clockText(ts: number): string;    // "15:12 น."
  ```

**กฎที่ต้องทำตาม** (test ต้องครอบทุกแถว):

| ข้อมูล | ผล |
|---|---|
| `server.active` เป็น false | `level` `off`, title "ติดต่อบ่อไม่ได้", detail "ข้อมูลล่าสุดเมื่อ <agoText>", `online` false, ทุกการ์ด `level` `off`, state "ไม่ทราบ", sub "ล่าสุด: <state เดิม>", action null |
| `dry_run_state` = `locked` | `level` `bad`, title "ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก", `dryRunLocked` true |
| มี alarm CRITICAL ที่ยังไม่หาย (นอกจาก `rule_65001`) | `level` `bad`, title "ต้องแก้ตอนนี้: <name>", `dangerAlarm` คือ alarm นั้น |
| มี alarm WARNING/MAJOR/MINOR, หรือ `dry_run_state` = `waiting`, หรือเกจใดอยู่นอกช่วง | `level` `warn`, title "ต้องดู", detail บอกเรื่องแรกที่เจอ เช่น "น้ำอุ่นกว่าปกติ · 28.9°" |
| ไม่มีค่า telemetry เลย | `noData` true, `level` `warn`, title "ยังไม่มีข้อมูลจากบอร์ด" |
| อื่นๆ | `level` `ok`, title "ปลาปลอดภัย", detail "ทุกค่าปกติ ไม่มีเรื่องต้องทำ" |

- **ช่วงปกติของเกจ:** หากฎใน `alarm_rules` ที่ `enabled` เป็น true, `condition` = `outside` และ `signal` ตรงกับ key ของเกจ ช่วงคือ `[lo, hi]` ถ้าไม่มีใช้ค่าเริ่มต้น อุณหภูมิ 24–28 และ pH 7.0–8.2 พร้อม `rangeSet` false (จอเขียน "ยังไม่ได้ตั้ง") สเกลของเกจคืออุณหภูมิ 20–32 และ pH 6–9
- **การ์ดปั๊มน้ำ:**

| เงื่อนไข (เรียงตามลำดับ) | level | state | sub | action |
|---|---|---|---|---|
| `dry_run_state` = `locked` | bad | ล็อกอยู่ | ตั้งแต่ <clockText ของ ts ที่เปลี่ยนเป็น locked> | open |
| `pump_resume_sec` > 0 | idle | หยุดชั่วคราว | เปิดเองเวลา <clockText(now + resume)> | start |
| `relay1_on` true | ok | ทำงาน | พักในอีก <countdownText(pump_countdown_sec)> ถ้า `pump_phase` = `on` | stop |
| `pump_phase` = `off` | idle | พัก | เปิดในอีก <countdownText> | start |
| อื่นๆ | idle | หยุดอยู่ | แตะเพื่อเปิด | start |

- **การ์ดความเย็น:** `cooling_fault_code` ไม่ว่างและไม่ใช่ `none` แสดง warn "ระวัง" พร้อม "เซนเซอร์อุณหภูมิมีปัญหา", ถ้า `cooling_mode_name` = `force_off` แสดง idle "ปิดไว้", ถ้าเป็น `test` แสดง warn "ช่างกำลังทดสอบ", ถ้าเป็น `auto` และ `cooling_on` เป็น true แสดง ok "ทำงาน" พร้อม "อัตโนมัติ กำลังทำความเย็น" ไม่เช่นนั้นแสดง idle "พัก" พร้อม "อัตโนมัติ น้ำเย็นพอแล้ว"
- **การ์ดล้างกรอง:** `wash_running` true แสดง ok "กำลังล้าง" ไม่เช่นนั้นแสดง idle "พัก" พร้อม "รอบถัดไปในอีก <countdownText(wash_countdown_sec)>"
- **การ์ดกันปั๊มเดินแห้ง:** `monitoring` แสดง ok "เฝ้าอยู่" และ sub ตาม `flow_on` ("น้ำไหลผ่านปั๊มปกติ" / "ยังไม่เห็นน้ำไหล"), `waiting` แสดง warn "รอลองใหม่" พร้อม "อีก <countdownText(dry_run_wait_sec)> · ครั้งที่ <trips> จาก <max>", `locked` แสดง bad "ตัดปั๊มแล้ว" พร้อม "ครบ <trips> จาก <max> ครั้ง", `disabled` แสดง warn "ปิดอยู่" พร้อม "ปั๊มไม่มีตัวกันเดินแห้ง ติดต่อช่าง"

- [ ] **Step 1: เขียน test ที่ล้ม** ทุกแถวของตารางข้างบนเป็น test ของตัวเอง และมีอีก 4 test:

```ts
test('no telemetry is not ok', () => {
  const v = derivePond({ telemetry: {}, client: {}, server: { active: { ts: 1, value: true } } }, [], NOW);
  expect(v.noData).toBe(true); expect(v.level).not.toBe('ok'); expect(v.temp.value).toBeNull();
});
test('future ts counts as fresh', () => { expect(ageMs(NOW + 5000, NOW)).toBe(0); expect(isStale(NOW + 5000, NOW)).toBe(false); });
test('a value 91 s old is stale and 89 s old is not', ...);
test('pt100 is used for temperature unless it has a fault', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำทั้ง 4 ไฟล์** ห้ามมีข้อความที่ไม่มีในตารางข้างบน ยกเว้นข้อความประกอบตัวเลข
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): pond status, freshness and device tiles from ThingsBoard data`

---

### Task 7: แปล error code เป็นภาษาไทย (`src/domain/errors.ts`)

**Files:**
- Create: `frontend-app/src/domain/errors.ts`
- Test: `frontend-app/src/domain/errors.test.ts`

**Interfaces:**
- Produces:
  ```ts
  interface ErrorText { text: string; action: 'goto_danger' | 'call_shop' | 'retry_later' | null }
  function explainError(code: string): ErrorText;
  ```

ข้อความของแผนนี้ (คำสั่งที่จอ ข ใช้: `pump.*`, `alarms.ack`, `alarms.status`, `cooling.mode.set` และ error ทั่วไปของ device-api ข้อ 1.3):

| code | ข้อความ | action |
|---|---|---|
| `no_reply`, `busy` | บอร์ดยังไม่ตอบ ยังไม่ได้ทำ ลองใหม่อีกครั้งในอีกสักครู่ | retry_later |
| `board_offline` | ติดต่อบอร์ดไม่ได้ ยังไม่ได้ทำ | null |
| `dry_run_locked` | ปั๊มถูกล็อก ต้องปลดล็อกก่อน | goto_danger |
| `dry_run_waiting` | ปั๊มกำลังรอลองใหม่เอง รอให้ครบเวลาก่อน | null |
| `measuring` | ช่างกำลังวัดเวลาน้ำเข้าท่อ รอให้วัดเสร็จก่อน | null |
| `status_unavailable`, `start_failed`, `stop_failed`, `control_failed`, `mode_change_failed` | บอร์ดทำคำสั่งนี้ไม่สำเร็จ ลองใหม่ ถ้ายังไม่ได้ให้โทรหาช่าง | call_shop |
| `not_found` | ไม่พบเรื่องนี้ในบอร์ดแล้ว อาจหายไปเองแล้ว | null |
| `not_allowed`, `local_only` | คำสั่งนี้ต้องให้ช่างทำ | call_shop |
| `invalid_resume`, `value_out_of_range`, `invalid_action`, `invalid_json`, `invalid_body`, `too_large` | แอปส่งคำสั่งผิดรูปแบบ แจ้งช่าง | call_shop |
| `memory`, `out_of_memory`, `internal_error`, `rpc_failed` | ระบบขัดข้อง ยังไม่ได้ทำ ลองใหม่อีกครั้ง | retry_later |
| อื่นๆ | บอร์ดตอบว่าทำไม่ได้ (<code>) | call_shop |

- [ ] **Step 1: เขียน test ที่ล้ม** (`test.each` ทุกแถว และ `unknown code keeps the code in the text`)
- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `explainError`** แผน 3b และ 3c เพิ่ม code ของจอตั้งค่าในตารางนี้
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): Thai text for board error codes`

---

### Task 8: ชิ้นส่วนหน้าจอ (`src/ui/`)

**Files:**
- Create via shadcn CLI (Magic UI registry): `animated-circular-progress-bar`, `number-ticker`, `ripple`, `border-beam`, `pulsating-button` ใน `frontend-app/src/components/magicui/`
- Create: `frontend-app/src/ui/Icon.tsx`, `Card.tsx`, `Tag.tsx`, `StatusHero.tsx`, `Gauge.tsx`, `Tile.tsx`, `PowerCard.tsx`, `MiniChart.tsx`, `BottomNav.tsx`, `Sheet.tsx`, `Toast.tsx`, `Button.tsx`, `useReducedMotion.ts`
- Test: `frontend-app/src/ui/ui.test.tsx`

**Interfaces:**
- Consumes: `GaugeView`, `TileView`, `Level` (Task 6)
- Produces (props หลัก):
  - `Gauge({ name: string; view: GaugeView })`: ใช้ Animated Circular Progress Bar ที่แก้ให้วาดแถบช่วงปกติ มี `role="img"` และ `aria-label` เช่น "อุณหภูมิน้ำ 26.4 องศา อยู่ในช่วงปกติ 24 ถึง 28"
  - `Tag({ level, children })`: ไอคอนตาม level (check / alert / wifi-off) + คำ + สี
  - `Tile({ kind: 'pump' | 'cool' | 'filter' | 'guard'; view: TileView; onPress?: () => void; disabled?: boolean })`: Ripple รอบไอคอนเฉพาะ `kind` `pump` ที่ `level` `ok`
  - `PowerCard({ pumpW, chillerW, stale })`: Number Ticker จากค่าเก่าไปค่าใหม่ (ค่าแรกที่ได้แสดงตรงๆ ไม่วิ่ง)
  - `MiniChart({ points: TsValue[]; range: [number, number]; gapMs: number; label: string })`: แถบช่วงปกติสีเขียว เส้นค่า และเส้นประในช่วงที่ห่างกันเกิน `gapMs`
  - `Button({ variant: 'primary' | 'secondary' | 'danger' | 'ghost'; pulse?: boolean; busy?: boolean })`: สูง 56px ขึ้นไป
  - `Sheet`, `Toast`, `BottomNav({ current: 'pond' | 'graph' | 'alerts' | 'settings'; badge?: number })`
- ไอคอนเป็น SVG เส้นแบบในกระดาน (`.i-*` ของ `fp.css`) เขียนเป็น component เดียวคือ `Icon({ name })`

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('every Tag shows an icon and a word', ...);              // getByText('ปกติ') และมี svg อยู่ใน tag
test('Gauge says the value, the unit and the range', ...);   // getByRole('img', {name: /26.4 องศา .*24 ถึง 28/})
test('Gauge says "ยังไม่ได้ตั้ง" when rangeSet is false', ...);
test('Gauge with no value says "ยังไม่มีข้อมูล" and never 0', ...);
test('reduced motion stops the ripple, the beam, the pulse and the ticker', ...); // matchMedia('(prefers-reduced-motion: reduce)') = true -> ไม่มี element ที่มี animation
test('only one pulsing button may render per screen', ...);  // render 2 ปุ่ม pulse -> console.error และปุ่มที่สองไม่เต้น
test('MiniChart draws a dashed line over a gap', ...);
test('touch targets are at least 48px and primary buttons 56px', ...); // อ่าน class ที่กำหนดความสูง
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำชิ้นส่วน** สีทุกตัวใช้ token จาก Task 1 ห้ามใส่ hex ในไฟล์ component
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): screen parts with Magic UI and reduced motion`

---

### Task 9: จอเข้าสู่ระบบ ก1–ก7 และหน้าตั้งรหัสผ่านจากอีเมล

**Files:**
- Create: `frontend-app/src/screens/login/LoginScreen.tsx`, `LoginSheet.tsx`, `ResetSheet.tsx`, `SetPasswordScreen.tsx`, `PondWater.tsx`, `validate.ts`
- Test: `frontend-app/src/screens/login/login.test.tsx`, `frontend-app/src/screens/login/validate.test.ts`

**Interfaces:**
- Consumes: `useTb()` (`login`, `requestReset`, `activate`, `resetPassword`, `passwordPolicy`)
- Produces:
  - route `/login`
  - route `/login/createPassword?activateToken=…` (spec ข้อ 11): หน้าตาเดียวกับหน้าเข้าสู่ระบบ ตั้งรหัสแล้วเข้าแอปทันที
  - route `/login/resetPassword?resetToken=…`
  - `validateLogin(email, password): { email?: string; password?: string }`
  - `PondWater({ still: boolean })`: ภาพ `koi.jpg` กับน้ำที่ขยับแบบ WebGL จาก prototype แตะแล้วเกิดวงน้ำ ถ้า `still` หรือเครื่องไม่มี WebGL แสดงภาพนิ่ง

**พฤติกรรม (ตามกระดานและโน้ตของหน้า 1):**
- ก1 มีปุ่ม "เข้าสู่ระบบ" ที่เปิดแผ่นกระจก ก2 ส่วนตัวอักษร fishpump ลอยขึ้นทีละตัวเฉพาะครั้งแรกที่เปิดแอป
- ปิดแผ่นได้ 3 ทาง: ปุ่ม ✕, ปัดลง หรือแตะน้ำ
- ตรวจช่องกรอกตอนกดปุ่มเท่านั้น (ก3) ข้อความ: "อีเมลนี้ดูไม่ถูกต้อง ต้องมีชื่อหลัง @ เช่น somchai@gmail.com" และ "กรอกรหัสผ่าน"
- รหัสผิด (ก4) แสดง "อีเมลหรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง หรือกด "ลืมรหัสผ่าน?" เพื่อตั้งใหม่" ไม่บอกว่าผิดช่องไหน ส่วน `locked` แสดง "บัญชีถูกล็อกชั่วคราวเพราะใส่รหัสผิดหลายครั้ง รอสักครู่หรือติดต่อผู้ติดตั้ง" และ `network` แสดง "ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง"
- ระหว่างรอ (ก5) ช่องกรอกและลิงก์กดไม่ได้ ปุ่มเขียน "กำลังเข้าสู่ระบบ…"
- ลืมรหัสผ่าน (ก6) เรียก `requestReset` แล้วไป ก7 เสมอ ไม่ว่าอีเมลจะมีอยู่หรือไม่ ปุ่ม "ส่งอีกครั้ง" กดได้หลัง 60 วินาที
- หน้าตั้งรหัสผ่านอ่านความยาวขั้นต่ำจาก `passwordPolicy()` และให้กรอกรหัสสองครั้งให้ตรงกัน
- สำเร็จแล้ววงทองขยายจากปุ่มเข้าสู่หน้าบ่อ (ข้ามเมื่อลดการเคลื่อนไหว)
- มีเครดิต "ภาพ: Iván Martínez Díaz / Unsplash" ใน ก1

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('empty fields show both messages only after pressing the button', ...);
test('wrong password shows one banner that does not name a field', ...); // ไม่มีข้อความใต้ช่องอีเมลหรือรหัสผ่าน
test('fields are disabled while signing in', ...);
test('success goes to /pond', ...);
test('reset always shows the sent screen and blocks resend for 60 s', ...);
test('createPassword with a token signs in and goes to /pond', ...);
test('createPassword refuses a password shorter than the policy', ...);
test('login page ignores the dark theme', ...);                     // render ใต้ data-theme="dark" แล้ว class ของหน้าไม่เปลี่ยน
test('reduced motion renders the still photo', ...);
test('login screens have no axe violations', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำหน้าจอ** ใช้ markup และ class ของกระดาน (`lg`, `glass`, `gbtn`, `lf`, `lc`, `lbanner`, `lerr`) เป็นแบบ แล้วเขียนเป็น Tailwind
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): login, password reset and account activation screens`

---

### Task 10: โครงแอปหลัง login, router และเลือกบ่อ (ข7)

**Files:**
- Create: `frontend-app/src/App.tsx`, `frontend-app/src/main.tsx` (แทนของ Vite), `frontend-app/src/session.tsx`, `frontend-app/src/pond/usePond.ts`, `frontend-app/src/pond/usePonds.ts`, `frontend-app/src/screens/pond/PondSwitch.tsx`, `frontend-app/src/screens/NotYet.tsx`, `frontend-app/src/theme.tsx`
- Test: `frontend-app/src/app.test.tsx`, `frontend-app/src/pond/usePond.test.tsx`

**Interfaces:**
- Consumes: `TbClient`, `derivePond`, `sortPonds`
- Produces:
  - `SessionProvider` และ `useSession(): { user: TbUser | null; role: Role | null; signOut(): void }`
  - route: `/` ไป `/pond`, `/pond/:deviceId`, `/pond/:deviceId/pump`, `/pond/:deviceId/cooling`, `/pond/:deviceId/working/:job` (ข10), `/graph`, `/alerts`, `/settings` (สามตัวหลังเป็น `NotYet`)
  - `usePond(deviceId): { pond: Pond; snapshot: DeviceSnapshot; alarms: TbAlarm[]; view: PondView; now: number; linkUp: boolean }` อัปเดต `now` ทุก 1 วินาที และโหลด alarm ใหม่ทุก 30 วินาทีและทุกครั้งที่ `dry_run_state` เปลี่ยน
  - `usePonds(): { ponds: Array<Pond & { view: PondView | null }>; loading: boolean }`
  - `ThemeProvider({ theme: 'light' | 'dark' })` ตั้ง `data-theme` บนรากของแอป (ไม่ครอบหน้าเข้าสู่ระบบ) แผนนี้ใช้ `light` เสมอ แผน 3b อ่านจาก user settings
  - **บ่อที่เปิดตอนเข้าแอป:** บ่อแรกที่ `level` เป็น `bad` ไม่เช่นนั้นเป็นบ่อล่าสุดที่เลือก (`localStorage` key `fp.pond`) ไม่เช่นนั้นเป็นบ่อแรกตามชื่อ

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('no session shows login', ...);
test('expired session shows login', ...);           // fakeTb.currentUser -> null หลัง onAuthLost
test('no ponds shows empty state', ...);            // getByText('ยังไม่มีบ่อในบัญชีนี้ ติดต่อผู้ติดตั้ง')
test('opens the pond in danger first', ...);
test('opens the last chosen pond otherwise', ...);
test('pond switch lists bad, warn, off, ok in that order with icon and word', ...);
test('graph, alerts and settings tabs show the not-yet page', ...); // "ส่วนนี้ยังไม่เปิดใช้ในรุ่นนี้"
test('usePond unsubscribes when the pond changes', ...);
test('sign out clears tokens and returns to login', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำโครงแอป** ใช้ TanStack Query สำหรับ REST และ `subscribe` ของ `TbClient` สำหรับค่าสด
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): session, router and pond switching`

---

### Task 11: หน้าบ่อ ข1–ข4

**Files:**
- Create: `frontend-app/src/screens/pond/PondScreen.tsx`, `PondHeader.tsx`, `DangerCard.tsx`, `OfflineCard.tsx`, `WaterSection.tsx`, `DevicesSection.tsx`, `TempChartCard.tsx`
- Test: `frontend-app/src/screens/pond/pond.test.tsx`, `frontend-app/src/test/snapshots.ts` (ข้อมูลปลอมของ ข1, ข2, ข3 และบ่อที่ไม่มีข้อมูล)

**Interfaces:**
- Consumes: `usePond`, ชิ้นส่วนจาก Task 8, `explainError`
- Produces: `PondScreen` ที่ route `/pond/:deviceId`

**สิ่งที่จอแสดง (เรียงจากบนลงล่างตามกระดาน):**
- **หัว:** ชื่อบ่อพร้อมลูกศรเปิด ข7, บรรทัดรอง "มี <n> บ่อในบัญชี" และกระดิ่งที่มี badge เป็นจำนวน alarm ที่ยังไม่รับทราบ
- **ข1 ปกติ:**
  - ภาพน้ำพร้อมป้าย "ออนไลน์ · <agoText>"
  - hero สถานะ
  - คุณภาพน้ำ: หัวข้อ "อัปเดตทุก 30 วินาที" และเกจ 2 ตัว
  - อุปกรณ์: การ์ด 4 ใบ
  - ไฟฟ้าตอนนี้
  - กราฟอุณหภูมิน้ำ 24 ชม. (`history` ของ key อุณหภูมิที่เลือกใน Task 6) ส่วนปุ่มช่วงเวลา 6 ชม. / 24 ชม. / 7 วัน อยู่ในแผน 3b แผนนี้แสดงแค่ 24 ชม.
- **ข2 อันตราย:**
  - การ์ดแดงอยู่บนสุดและมี `role="alert"`
  - ถ้า `dryRunLocked` มี 2 ขั้นตอน "ตรวจว่ามีน้ำในบ่อพัก และท่อหรือกรองไม่อุดตัน" และ "แก้แล้วกดปุ่มด้านล่าง บอร์ดจะเปิดปั๊มแล้วเช็กว่าน้ำไหล" ปุ่มเต้น "ปลดล็อกและเปิดปั๊ม" ไป ข10 (`job` = `unlock`)
  - ถ้าเป็น alarm อื่น แสดงชื่อ alarm กับ "โทรหาช่าง"
  - ปุ่ม "โทรหาช่าง" เป็นลิงก์ `tel:` และแสดงเมื่อมี `shop_phone` เท่านั้น
  - ภาพน้ำเป็นสีแดง ป้าย "น้ำไม่หมุนเวียน ตั้งแต่ <clockText>"
- **ข3 ติดต่อไม่ได้:**
  - ภาพน้ำเป็นสีเทาและนิ่ง ป้าย "ออฟไลน์ · <agoText>"
  - การ์ด "บอร์ดยังทำงานตามที่ตั้งไว้" พร้อมรายการตรวจ 2 ข้อแรกของกระดาน
  - ข้อที่สามของกระดาน ("แอปจะแจ้งเตือนอีกครั้ง") ตัดออก เพราะแอปยังไม่มีการแจ้งเตือนเด้ง (spec ข้อ 3)
  - ทุกค่าติดป้าย "ค่าเก่า" การ์ดอุปกรณ์กดไม่ได้ (`aria-disabled`) และหัวข้ออุปกรณ์เขียน "สั่งงานไม่ได้ตอนนี้"
- **ค่าเก่าขณะ `active` เป็น true:** การ์ดที่ค่าเก่าติดป้าย "ค่าเก่า · <clockText>" แต่ยังสั่งงานได้
- **ข4 ธีมมืด:** จอเดียวกันใต้ `data-theme="dark"`

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('renders ข1 with live values and no stale tag', ...);
test('renders ข2 with the alert card first and one pulsing button', ...);
test('renders ข3 with stale tags and disabled tiles', ...);
test('renders a pond with no data', ...);              // "ยังไม่มีข้อมูล" บนเกจ, ไม่มี "ปลาปลอดภัย", ไม่มี "NaN" หรือ "0°"
test('stale values while active keep tiles enabled', ...);
test('renders ข4 in the dark theme with no axe violations', ...);
test('call button shows only when the shop phone is known', ...);
test('pond screens have no axe violations at 360 px', ...);
test('numbers tick from the old value, not from 0', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำหน้าจอ** ใช้กระดาน `pond-ok`, `pond-danger`, `pond-offline`, `pond-dark` เป็นแบบ ค่าตัวเลขในกระดาน (เช่น 26.4°, 12 ตัน) เป็นตัวอย่าง ห้ามคัดลอกมาใส่จอ
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): pond home in normal, danger, offline and dark states`

---

### Task 12: สั่งปั๊ม ข5, ข6, ข10 และการปลดล็อก

**Files:**
- Create: `frontend-app/src/pond/commands.ts`, `frontend-app/src/screens/pond/StopSheet.tsx`, `frontend-app/src/screens/pond/WorkingScreen.tsx`
- Test: `frontend-app/src/pond/commands.test.ts`, `frontend-app/src/screens/pond/commands.test.tsx`

**Interfaces:**
- Consumes: `TbClient.rpc`, `usePond`, `explainError`
- Produces:
  ```ts
  type StopChoice = 15 | 30 | 60 | 'until_started';
  function stopRequest(choice: StopChoice, contractVersion: number | null): { method: string; params?: object };
  // contract_version >= 2 และ choice เป็นตัวเลข -> pump.control {system:'water', action:'stop', resume_after_min}
  // นอกนั้น -> pump.stop
  function findDryRunAlarmId(statusReply: Record<string, unknown>): number | null; // active[] ตัวที่มี dry_run
  type UnlockStep = 'ack' | 'start' | 'flow';
  type UnlockState = { step: UnlockStep; done: UnlockStep[]; failed: string | null };
  function unlockProgress(snapshot: DeviceSnapshot, startedAt: number, now: number): 'waiting' | 'flowing' | 'stopped_again';
  ```

**พฤติกรรม:**
- **แตะการ์ดปั๊มที่ทำงาน (`action` `stop`):**
  - เปิด ข5 ข้อความ "หยุดปั๊มน้ำไหม?" และ "น้ำจะหยุดหมุนเวียนและหยุดผ่านกรอง ถ้าหยุดนาน ปลาอาจขาดออกซิเจน"
  - ตัวเลือก "เปิดกลับเองหลังจาก" คือ 15 นาที, 30 นาที (เลือกไว้ก่อน), 1 ชั่วโมง และ "หยุดจนกว่าจะเปิดเอง" (spec F3)
  - ปุ่มแดงเขียนตามตัวเลือก เช่น "หยุดปั๊ม 30 นาที" หรือ "หยุดปั๊มจนกว่าจะเปิดเอง" และปุ่มรอง "ไม่หยุด"
  - บอร์ดที่ `contract_version` ต่ำกว่า 2 หรือไม่มีค่า มีแค่ตัวเลือก "หยุดจนกว่าจะเปิดเอง" พร้อมบรรทัด "บอร์ดรุ่นนี้ยังตั้งเวลาเปิดกลับไม่ได้"
- **ส่งแล้ว:** ปุ่มขึ้น "กำลังส่ง…" และกดซ้ำไม่ได้ จนกว่าจะได้คำตอบ
  - `ok` แสดง toast ข6 "หยุดปั๊มน้ำแล้ว จะเปิดเองเวลา <clockText>" หรือ "หยุดปั๊มน้ำแล้ว" พร้อมปุ่ม "เปิดเลย" ที่ส่ง `pump.start`
  - ไม่ `ok` แสดงข้อความจาก `explainError` ในแผ่นเดิม และปั๊มยังแสดงตาม telemetry
- **แตะการ์ดปั๊มที่หยุด (`action` `start`):** ส่ง `pump.start` ทันทีโดยไม่ต้องยืนยัน แล้วไป ข10 (`job` = `start`) หัวเรื่อง "เปิดปั๊มน้ำ"
- **ข10 ปลดล็อก (`job` = `unlock`)** หัวเรื่อง "ปลดล็อกปั๊มน้ำ" การ์ดมี Border Beam ขั้นตอน:
  1. "ส่งคำสั่งถึงบอร์ดแล้ว": `alarms.status` แล้ว `alarms.ack {id}` (id จาก `findDryRunAlarmId` ห้ามเขียน 65001 ตายตัว)
  2. "บอร์ดเปิดปั๊ม รอน้ำไหลเต็มท่อ": `pump.start`
  3. "เช็กว่าน้ำไหลผ่านปั๊ม": จบเมื่อ `flow_on` เป็น true หลังเวลาที่เริ่ม ล้มเมื่อ `dry_run_state` กลับเป็น `waiting` หรือ `locked`
- **เวลาในข้อความของ ข10:** "ใช้เวลาไม่เกิน <prime_sec + dry_trip_sec ของ `cfg_protection.pump`> วินาที" ถ้าไม่มีค่าให้ตัดประโยคนี้ (ข้อความในกระดานเขียน 30 วินาทีตายตัว ซึ่งไม่ตรงกับค่าจริง)
- **ขั้นที่ล้ม:** แสดงข้อความจาก `explainError` หรือ "น้ำยังไม่ไหล บอร์ดหยุดปั๊มเองแล้ว ตรวจท่อและกรองอีกครั้ง" พร้อมปุ่ม "กลับไปหน้าบ่อ"
- **ข้อความใต้การ์ด:** "ปิดหน้านี้ได้ ผลจะขึ้นที่หน้าบ่อ" (ในกระดานเขียนว่าขึ้นในแจ้งเตือน แต่จอแจ้งเตือนอยู่ในแผน 3b)
- **หมดเวลา:** ทุกคำสั่งไม่ส่งซ้ำเอง

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('stopRequest uses pump.control with resume_after_min on contract 2', () =>
  expect(stopRequest(30, 2)).toEqual({ method: 'pump.control', params: { system: 'water', action: 'stop', resume_after_min: 30 } }));
test('stopRequest falls back to pump.stop on older boards', () => expect(stopRequest(30, 1)).toEqual({ method: 'pump.stop' }));
test('stopRequest until_started is pump.stop', ...);
test('findDryRunAlarmId reads the active entry with dry_run', ...);     // {active:[{rule_id:3},{rule_id:65001,dry_run:{state:'locked'}}]} -> 65001
test('findDryRunAlarmId is null when no entry has dry_run', ...);
test('stop sheet sends one rpc and shows the toast only after ok', ...);
test('timeout sends one rpc only', ...);       // fake rpc -> {ok:false,error:'no_reply'}; หลังรอ 60 s ด้วย fake timers ยังมี rpcCalls.length === 1 และเห็น "บอร์ดยังไม่ตอบ ยังไม่ได้ทำ"
test('double tap sends one rpc', ...);
test('start goes to the working screen and waits for the reply', ...);
test('unlock runs ack then start then waits for flow', ...);
test('unlock fails when dry_run_state returns to waiting', ...);
test('older boards get only the until-started choice', ...);
test('commands are disabled while offline', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำ `commands.ts`, `StopSheet` และ `WorkingScreen`**
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): stop with auto-resume, start and unlock the pump`

---

### Task 13: หน้าปั๊มน้ำ ข8 และความเย็น ข9

**Files:**
- Create: `frontend-app/src/screens/pond/PumpScreen.tsx`, `frontend-app/src/screens/pond/CoolingScreen.tsx`, `frontend-app/src/domain/today.ts`
- Test: `frontend-app/src/domain/today.test.ts`, `frontend-app/src/screens/pond/details.test.tsx`

**Interfaces:**
- Consumes: `usePond`, `TbClient.history`, `TbClient.alarmCountSince`, `TbClient.rpc`, Task 12 (`StopSheet`)
- Produces:
  ```ts
  function startOfToday(now: number): number;                          // เที่ยงคืนตามเวลาเครื่อง
  function onSeconds(points: TsValue[], from: number, to: number): number; // รวมเวลาที่ค่า boolean เป็น true
  function energyUsedWh(points: TsValue[]): number | null;             // ค่าแรกถึงค่าสุดท้าย, null ถ้ามีน้อยกว่า 2 จุด, ถ้าค่าลดลง (รีเซ็ต) นับเฉพาะช่วงที่เพิ่ม
  function transitions(points: TsValue[]): Array<{ ts: number; on: boolean }>;
  ```

**ข8 ปั๊มน้ำ:**
- วงนับถอยหลังจาก `pump_countdown_sec` / `pump_cycle_sec` พร้อม Tag ของการ์ดปั๊ม
- โน้ต "รอบตอนนี้: เปิด <on> แล้วพัก <off> วนไปเรื่อยๆ ใช้ชุดเวลา <pump_active_set> เพราะลูกลอย<อยู่ล่าง | ยกขึ้น>" (spec ข้อ 14 ข้อ 1) ค่ามาจาก `cfg_pump` (`water_set1_on`, `water_set1_off`, `water_set2_on`, `water_set2_off`) และ `float_high`
- ปุ่ม "หยุดปั๊มน้ำ" หรือ "เปิดปั๊มน้ำ" ใช้ทางเดียวกับ Task 12
- ล้างกรอง: การ์ดสถานะ และปุ่ม "ล้างกรองตอนนี้ 1 รอบ" ที่ส่ง `pump.control {system:'wash', action:'start'}`
- "วันนี้": เปิดรวม (`onSeconds` ของ `relay1_on`), ไฟที่ใช้ (`energyUsedWh` ของ `pump_energy_wh`), กำลังไฟตอนนี้ และกันปั๊มเดินแห้งตัดปั๊ม (`alarmCountSince(deviceId, 'rule_65001', startOfToday)`)
- "เหตุการณ์ล่าสุด": 5 รายการล่าสุดจาก `transitions` ของ `relay1_on` วันนี้ เขียนว่า "เปิด" หรือ "หยุด" พร้อมเวลา
- **ผมตัดสินเอง:** กระดานมี "เปิดโดยคุณ จากแอป" แต่ ThingsBoard ไม่บอกลูกค้าว่าใครสั่ง (audit log อ่านได้เฉพาะ tenant) จึงไม่แสดงว่าใครสั่ง
- ลิงก์ "ตั้งเวลาปั๊มน้ำ" ไป `/settings` ซึ่งยังเป็น `NotYet` จนถึงแผน 3b

**ข9 ความเย็น:**
- สถานะจาก `cooling_on`, `cooling_duty_pct` และอุณหภูมิ
- โหมด "อัตโนมัติ" / "ปิดไว้" ส่ง `cooling.mode.set {mode:'auto' | 'force_off'}` แล้วรอคำตอบก่อนเปลี่ยนปุ่มที่เลือก
- โหมด `test` แสดง "ช่างกำลังทดสอบ" และไม่ให้เลือก
- กราฟ "เย็นแรงแค่ไหน" วาดจาก `cfg_cooling.points` (`temp_c`, `output_mv`) แบบอ่านอย่างเดียว พร้อมจุด "ตอนนี้" และโน้ต "ถ้าอยากเปลี่ยน ติดต่อช่างประจำบ่อ"
- "ตอนนี้": เซนเซอร์อุณหภูมิ (`cooling_sensor_state`), กำลังไฟ Chiller, ไฟที่ใช้วันนี้ (`chiller_energy_wh`) และพักเครื่องหลังปิด (`cfg_cooling.min_off_sec` เป็นนาที)

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('onSeconds sums the true spans inside the window', ...);
test('onSeconds counts a span that started before the window from the window start', ...);
test('energyUsedWh ignores a reset to zero', ...);    // [100, 150, 0, 20] -> 70
test('energyUsedWh is null with fewer than two points', ...);
test('pump screen shows the active set and the float position', ...);
test('wash now sends pump.control wash start', ...);
test('cooling mode changes only after the board answers ok', ...);
test('cooling test mode cannot be chosen by the app', ...);   // ไม่มีปุ่มส่ง test
test('detail screens have no axe violations', ...);
```

- [ ] **Step 2: รันให้ล้ม** Expected: FAIL
- [ ] **Step 3: ทำหน้าจอและ `today.ts`**
- [ ] **Step 4: รันให้ผ่าน** Expected: PASS
- [ ] **Step 5: Commit** `feat(app): pump and cooling detail screens`

---

### Task 14: ตรวจรวม และคู่มือทดสอบกับ ThingsBoard จริง

**Files:**
- Create: `frontend-app/src/arch.test.ts`, `docs/bench-test-frontend-3a.md`
- Modify: `frontend-app/README.md`, `thingsboard/README.md` (หัวข้อสั้นๆ ว่าแอปใช้ key `shop_name`/`shop_phone` บน Customer)

**Interfaces:**
- Consumes: ทุก task

- [ ] **Step 1: เขียน test ที่ล้ม**

```ts
test('only src/tb calls fetch or opens a WebSocket', () => {
  // อ่านทุกไฟล์ .ts/.tsx ใน src นอก src/tb และ src/test แล้วหา /\bfetch\(|new WebSocket\(/
  expect(offenders).toEqual([]);
});
test('no component file has a hex colour', ...);   // src/ui, src/screens ไม่มี /#[0-9a-fA-F]{3,8}\b/
test('no screen text says it updates every 2 seconds', ...); // ไม่มี "2 วินาที" ในข้อความของจอ
```

- [ ] **Step 2: รันให้ล้มหรือผ่าน** ถ้าผ่านเลยให้เปลี่ยนชั่วคราวให้มีไฟล์ที่เรียก `fetch(` นอก `src/tb` เพื่อดูว่าล้ม แล้วลบออก
- [ ] **Step 3: รันทั้งชุด**

Run: `npm --prefix frontend-app run typecheck && npm --prefix frontend-app test && npm --prefix frontend-app run build`
Expected: ผ่านทั้งหมด

- [ ] **Step 4: เขียนคู่มือ `docs/bench-test-frontend-3a.md`** แบบเดียวกับ `docs/bench-test-tb-shop-path.md` ผู้ใช้ทำเองและพิมพ์รหัสผ่านเอง:
  - **A1 รัน:** `FP_TB_URL=http://192.168.1.51:8080 npm --prefix frontend-app run dev` แล้วเปิดบนมือถือในวง LAN เดียวกัน
  - **A2 ล็อกอิน 2 บทบาท:** tenant admin และผู้ใช้ของ customer `ลูกค้าทดสอบ` ส่วนรหัสผิดต้องเห็นข้อความเดียว
  - **A3 ค่าสดและค่าเก่า:** ค่าบนจอตรงกับ dashboard ทดสอบ ป้าย "ออนไลน์ · …" เดินทุกวินาที รูปแบบคำสั่ง `cmds` ของ WebSocket ใช้ได้กับ 4.3.1
  - **A4 ติดต่อไม่ได้:** ถอดไฟบอร์ด ภายในราว 3 นาทีจอเป็น ข3 และกดสั่งงานไม่ได้ เสียบคืนแล้วกลับเป็นปกติเอง
  - **A5 สั่งปั๊ม:** หยุด 15 นาทีได้ toast พร้อมเวลาเปิดกลับ และ `pump_resume_sec` ลดลง กด "เปิดเลย" แล้วปั๊มเปิด ส่วนเปิดจากการ์ดได้ ข10 แล้วจบเมื่อน้ำไหล
  - **A6 ปั๊มถูกล็อกแล้วปลดได้:** ปิดวาล์วหรือยกท่อให้ไม่มีน้ำ รอจนล็อก จอเป็น ข2 แก้แล้วกด "ปลดล็อกและเปิดปั๊ม" ได้ครบ 3 ขั้น
  - **A7 คำสั่งอันตรายจากแอปไม่มีทาง:** ล็อกอินเป็นลูกค้า เปิด DevTools Network ระหว่างใช้ทุกจอ ต้องไม่มี RPC ที่ method อยู่ใน `rpc_policy.json`
  - **A8 ลิงก์ในอีเมล:** ถ้าตั้ง mail server แล้ว ลิงก์ตั้งรหัสผ่านต้องชี้มาที่โดเมนของแอป (base URL ใน general settings ของ ThingsBoard) ถ้ายังไม่ตั้ง ให้บันทึกว่ายังค้าง
  - **A9 การเข้าถึง:** เปิด "ลดการเคลื่อนไหว" ของมือถือแล้วไม่มีอะไรขยับ ขยายตัวหนังสือของระบบแล้วจอยังอ่านได้ที่กว้าง 360px และใช้ Tab ไปถึงทุกปุ่มบนคอม
  - **A10 PWA:** ติดตั้งลงหน้าจอได้ ปิดเน็ตแล้วเปิดแอปต้องเห็นหน้าเข้าสู่ระบบหรือหน้าบ่อที่ติดป้ายค่าเก่า ห้ามเห็นค่าที่ดูเหมือนสด

- [ ] **Step 5: Commit** `docs(app): bench checklist for frontend 3a and architecture checks`

---

## หลังแผนนี้

- ผู้ใช้ทดสอบตามคู่มือ A1–A10 กับ ThingsBoard จริง แล้วค่อย merge
- แผน 3b (กราฟ แจ้งเตือน ตั้งค่า) และ 3c (หน้าคนของร้าน) เขียนหลังแผนนี้ merge แล้ว โดยใช้ `TbClient`, `derivePond`, `explainError` และชิ้นส่วนใน `src/ui/` ต่อ
- G7 ของแผน 2 (สิทธิ์ของลูกค้า) ยังค้าง ควรทำก่อนหรือพร้อมแผน 3c
