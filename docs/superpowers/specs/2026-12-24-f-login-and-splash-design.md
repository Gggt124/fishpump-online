# F-Theme Login, Set Password & Branded Splash Design

- **Date:** 2026-12-24
- **Status:** Draft updated to **Concept A (Telemetry Split)** for review
- **Scope:** Frontend-only (`frontend-app/` + `docs/` + `design/opendesign/` draft)

## 1. Goal & Motivation

Replace the standalone Koi/Gold login screen (`.lg`, `koi.jpg`, WebGL water canvas, gold buttons, gold bloom transition) and bare spinner splash with a unified **F Design System** experience modeled after real modern IoT/SaaS apps (**Ubiquiti UniFi / Linear / Supabase**) across **Light** and **Dark** themes.

Approved user decisions from brainstorming:
1. **Visual direction (Concept A — Telemetry Split):** Open form directly on the **left column** (44% width, no nested floating box) + framed **dot-grid telemetry preview panel** on the **right column** (56% width) showcasing a compact preview of the Drum Filter pond dashboard (`aria-hidden="true"`, labeled as a sample preview so users never mistake it for live telemetry). Clean single-column form on mobile (`< 900px`).
2. **Entry flow (A):** Open `/login` directly to the email/password sign-in form (no extra Welcome step). `ลืมรหัสผ่าน?`, `ส่งลิงก์แล้ว`, and `SetPasswordScreen` (`/login/createPassword`, `/login/resetPassword`) share the exact same layout and form column.
3. **Loading & transition (A):** Branded Splash (compact `Magic drum Filter` logo + thin indeterminate blue progress bar + short status copy) across `index.html` boot shell, `<Splash>`, and post-login transition, fading smoothly into the webapp (~280–320ms, zero delay when `prefers-reduced-motion: reduce`).

## 2. Architecture & Reuse

Follow existing `frontend-app/AGENTS.md` and `src/arch.test.ts` invariants:
- **Zero hardcoded colours:** All new CSS lives in `frontend-app/src/styles/f/login.css`, scoped strictly under `.f`, referencing only F tokens (`--page`, `--surface`, `--sidebar`, `--th-bg`, `--primary`, `--primary-hover`, `--primary-ink`, `--primary-soft`, `--primary-line`, `--tile-selected`, `--ink`, `--ink2`, `--ink3`, `--hair`, `--line`, `--off-line`, `--track`, `--field`, `--field-line`, `--bad`, `--bad-bg`, `--ok`, `--ok-bg`, `--tone-temp`, `--tone-ph`, `--tone-pump`, `--tone-cool`, `--tone-wash`, etc.).
- **Zero new dependencies, zero WebGL overhead:** Remove `PondWater.tsx`, `water.ts`, `LoginIcon.tsx`, and `src/styles/login.css` (`@import "./styles/login.css"` in `src/index.css`). Replace water photo/canvas with the pure CSS/token telemetry preview card + subtle sparkline SVG (or small presentational preview helper).
- **Important `arch.test.ts` compliance for inline `<svg>`:** `src/arch.test.ts` restricts raw `<svg>` elements inside `src/screens/`. Therefore, the decorative mini sparklines inside the right-hand telemetry preview panel should either reuse a tiny `ui/` component (e.g., `MiniChart` or a simple pure CSS/SVG bar/line inside `src/ui/`) or add the dedicated preview module cleanly — **preferred: reuse `src/ui/MiniChart.tsx` directly (check its props during planning)** so zero new raw `<svg>` tags enter `src/screens/`.
- **Reuse F UI primitives:**
  - `BrandLogo` (`src/ui/BrandLogo.tsx`) — swaps `brand-light.png` / `brand-dark.png` via `.f[data-theme="dark"]`.
  - `Icon` (`src/ui/Icon.tsx`) — Solar icons (`sun`, `moon`, `bad`, `info`, `back`, `mail`, `eye`, `temp`, `ph`, `pump`, `cool`, `wash`).
  - `Button` (`src/ui/Button.tsx`) — primary submit, link/quiet actions, `busy` / `busyText`.
  - `Note` (`src/ui/Note.tsx`) — error and session notice banners (`role="alert"` on `level="bad"`).
  - `Phrases` / `.nb` class — prevent mid-word Thai line breaks such as `ผู้ติด/ตั้ง`.
  - `LoginField` (`src/screens/login/fields.tsx`) — styled with `.f .fld` / `.f .inp` / `.f .fmsg.err` classes so every `id`, focus target, `aria-invalid`, `aria-describedby`, and `disabled` contract stays exact without changing `src/ui/TextField.tsx`.
- **Unchanged boundaries:** No changes to `firmware/`, `thingsboard/`, `notify/`, `src/tb/auth.ts`, `src/tb/impersonateStorage.ts`, `src/app/session.tsx` token refresh/redirect logic, or ThingsBoard role permissions.

## 3. Layout & Visual Design

### 3.1 Desktop Split (`min-width: 900px`)
Full-viewport 2-column grid (`grid-template-columns: minmax(0, 44%) minmax(0, 56%)`, `min-height: 100dvh`, background `--page`):
- **Left column — Open Auth Surface (`.lg-left`):**
  - Clean `--page` background, padding `28px 40px`, flex column with `justify-content: space-between`.
  - **Top bar (`.lg-top`):**
    - Left: `<BrandLogo />` (compact `width: 52px`, clean — no duplicate repeated *"Drum filter / Magic drum Filter"* text next to the logo image; optional subtle subtitle *"ระบบดูแลบ่อปลาคาร์ป"* only if balanced).
    - Right: compact theme toggle button (`sun` / `moon`, `min-width: 44px; min-height: 44px`, `aria-label="สลับเป็นธีมมืด"` / `"สลับเป็นธีมสว่าง"`).
  - **Center form container (`.lg-form-wrap`, `max-width: 360px`, width `100%`, centered):**
    - Directly on `--page` (no extra card border inside an empty column).
    - Renders the active view (`login`, `reset`, `sent`, or `SetPasswordScreen`).
  - **Bottom footer (`.lg-help`):**
    - *"บัญชีสร้างโดยผู้ติดตั้งบ่อของคุณ · หากยังไม่มีบัญชี กรุณาติดต่อผู้ติดตั้ง"* (wrapped cleanly with `.nb` phrases).

- **Right column — Framed Telemetry Preview Stage (`.lg-right`):**
  - Padding `12px`, flex container holding `.lg-stage` (`border-radius: 18px`, `border: 1px solid var(--hair)`, subtle dot-grid background using `--off-line` on `--th-bg` in Light and `--line` on `--sidebar` in Dark, gentle top radial `--primary-soft` glow).
  - Decorative container marked `aria-hidden="true"` so screen readers focus purely on signing in.
  - **Preview dashboard card (`.lg-preview-card`):**
    - Header: pond icon + *"บ่อหน้าบ้าน (ตัวอย่าง)"* + green status pill *"ปกติ · สด"*.
    - 2 KPI tiles (`อุณหภูมิน้ำ 25.4 °C`, `ค่า pH 7.42`) using `.num` tabular numerals and mini trend chart (reusing `src/ui/MiniChart` or token-styled sparkline).
    - 3 compact device chips (`ปั๊มน้ำ · ทำงานอยู่` highlighted with `--primary-line` / `--tile-selected`, `ชิลเลอร์ · อัตโนมัติ`, `ล้างกรอง · พร้อมใช้`).
  - **Caption below card:**
    - Heading: *"เฝ้าดูบ่อปลาคาร์ปแบบเรียลไทม์"*
    - Subtitle: *"เช็กค่าน้ำ รับแจ้งเตือนทันที และคุมปั๊มจากมือถือได้ทุกที่"*

### 3.2 Narrow / Tablet & Mobile (`< 900px`)
Single-column clean surface on `--page`:
- Right preview stage (`.lg-right`) is hidden (`display: none`).
- Left column (`.lg-left`) fills `100dvh` with padding `20px 20px calc(24px + env(safe-area-inset-bottom))`.
- Top bar keeps `<BrandLogo />` left and theme toggle right (`>= 44×44px`).
- Form container sits comfortably centered vertically with generous spacing, `>= 44px` input/button heights, and `>= 44px` tap targets on `แสดง/ซ่อน` and `ลืมรหัสผ่าน?`.
- Footer wraps cleanly using `.nb` phrases (never splitting `ผู้ติด/ตั้ง`).

### 3.3 Form Views (Seamless In-Column Switching)
All views share `.lg-form-wrap` with a subtle enter transition (`opacity` + `translateY(6px)` when motion is allowed):
1. **Sign-in (`login` — default view on `/login`):**
   - `<h1>` heading: `เข้าสู่ระบบ` + short helper *"กรอกอีเมลและรหัสผ่านของบัญชีบ่อปลาของคุณ"*.
   - Optional banner: `<Note level="bad">` for login errors (`bad_credentials`, `locked`, `network`, `server`) or session notices (`notice` prop).
   - Email field (`id="fp-email"`, `type="email"`, `inputMode="email"`, `autoComplete="username"`, placeholder `name@example.com`).
   - Password field (`id="fp-password"`, label row with right-aligned `ลืมรหัสผ่าน?` link button `min-height: 44px` tap area, input `type={reveal ? 'text' : 'password'}`, `autoComplete="current-password"`, trailing `eye` toggle button with `aria-pressed={reveal}` and `aria-label="แสดงรหัสผ่าน"` / `"ซ่อนรหัสผ่าน"`).
   - Primary button: `เข้าสู่ระบบ` (`variant="primary"`, full-width, `busyText="กำลังเข้าสู่ระบบ…"`).
2. **Request reset (`reset`):**
   - Header row with `<Icon name="back" />` button (`aria-label="ย้อนกลับ"`, `44×44px`) + `<h1>` `ตั้งรหัสผ่านใหม่`.
   - Helper: *"กรอกอีเมลของบัญชี เราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปให้"*.
   - Email field (`id="fp-remail"`) + primary button `ส่งลิงก์ตั้งรหัสผ่าน` + quiet centered link `กลับไปเข้าสู่ระบบ`.
3. **Reset link sent (`sent`):**
   - Tinted icon badge (`<Icon name="mail" style="duo" tone="blue" />` inside `--primary-soft` circle `56×56px`).
   - Heading `ส่งลิงก์แล้ว` (`role="region" aria-label="ส่งลิงก์แล้ว"`).
   - Copy: *"ถ้า {sentTo} มีบัญชีอยู่ จะได้อีเมลภายในไม่กี่นาที ถ้าไม่เห็น ลองดูในกล่องจดหมายขยะ"* (never reveals whether the account exists).
   - Primary button `กลับไปเข้าสู่ระบบ` + countdown status (`role="status"`): *"ส่งอีกครั้งได้ใน {n} วินาที"* → becomes button `ส่งอีกครั้ง` after 60s.
4. **Set / Activate password (`SetPasswordScreen`, `/login/createPassword` & `/login/resetPassword`):**
   - Uses the exact same Split/Mobile shell (`.lg-shell`).
   - Missing token state: `<Note level="bad">` *"ลิงก์นี้ใช้ไม่ได้ ขอลิงก์ใหม่จากผู้ติดตั้ง หรือกด \"ลืมรหัสผ่าน?\" ที่หน้าเข้าสู่ระบบ"* + primary link `ไปหน้าเข้าสู่ระบบ`.
   - Valid token form: `รหัสผ่านใหม่` (`fp-new`) + `พิมพ์รหัสผ่านอีกครั้ง` (`fp-confirm`) + min length helper + primary button `ตั้งรหัสผ่านและเข้าสู่ระบบ` (`busyText="กำลังตั้งรหัสผ่าน…"`).

## 4. Theme Behavior Before Login

- Add a lightweight guest theme helper (`src/app/guestTheme.ts`):
  - Initial read order: `localStorage.getItem('fp.guest.theme')` (`'light' | 'dark'`) → `localStorage.getItem('fp.display')` (`parsed.theme`: `'light' | 'dark' | 'system'`) → `window.matchMedia('(prefers-color-scheme: dark)')`.
  - Toggling theme on `/login` or `SetPasswordScreen` flips `'light'` ↔ `'dark'` and writes only to `fp.guest.theme`. When signed in, `DisplayProvider` controls the account's real theme from ThingsBoard without conflict.
- Update `index.html` boot script to follow the exact same read order **on every route including `/login`** so there is zero white-to-dark flash.

## 5. Branded Splash & Loading Transition

1. **`index.html` boot shell (pre-JS):**
   - Centered `<img src="/icons/brand-light.png">` / `<img src="/icons/brand-dark.png">` swapped via `html[data-boot-theme]`, thin indeterminate progress bar (`width: 148px; height: 3px; border-radius: 999px; background: var(--track)` with sliding `#1570E8` indicator), and muted status text `กำลังโหลด…`.
   - Clean calm surface (no heavy blurry halo) matching `<Splash>` pixel-for-pixel.
2. **`AppStatus.tsx` → `<Splash theme={...} label="กำลังโหลด…" />`:**
   - Uses `<FRoot theme={resolved} motion>` + `.f-app-status` + `.f-splash`:
     - `<BrandLogo className="f-splash-logo" alt="Magic drum Filter" />`
     - `<div className="f-splash-bar" aria-hidden="true"><span /></div>`
     - `<b className="f-splash-label">{label}</b>` (`role="status"`).
   - Remove hardcoded `theme="light"` in `src/app/routes.tsx` (`LoginRoute` and lazy `LoginScreen`/`SetPasswordScreen` fallbacks) so `<Splash>` always uses the resolved guest/saved theme.
3. **Post-login transition (`LoginScreen`):**
   - On `tb.login()` success: call `onSignedIn(user)`.
   - If `reduced` motion is true: `navigate(target, { replace: true })` immediately.
   - Otherwise: set `entering = true` to show a full-screen `.lg-entering` branded fade overlay (`BrandLogo` + blue progress bar + *"กำลังเข้าสู่ระบบ…"*), fading smoothly over `300ms`, then `navigate(target, { replace: true })`.
   - Reload while signed in (`L10`): never flashes `/login`; shows `<Splash>` → lands directly on `/pond` or `/shop`.

## 6. Error Handling & Edge Cases

- Empty submit shows field-level errors (`กรอกอีเมล`, `กรอกรหัสผ่าน`) only after submit, sets `aria-invalid="true"`, and focuses the first invalid input (`fp-email` / `fp-password`).
- Auth errors (`bad_credentials`, `locked`, `network`, `server`) keep typed email, re-enable inputs, settle submit button, and show `<Note level="bad">` without revealing which field was wrong.
- Password reveal toggle keeps focus on password input (`onMouseDown={(e) => e.preventDefault()}`) and disables cleanly while `busy`.
- Unmount safety: preserve `mounted.current` guard so navigating away mid-request never calls `setState`.
- Reduced motion (`prefers-reduced-motion: reduce`): disables transitions and bar shimmer movement (shows static bar fill), and skips the `300ms` post-login delay.
- Small screens (`360px` width, `200%` text size): no horizontal overflow, logo fits cleanly, all interactive elements `>= 44px`.

## 7. Testing & Cleanup Plan

- **Unit tests:**
  - `src/screens/login/login.test.tsx` — direct form opening (no Welcome click), Light & Dark rendering + theme toggle, entering overlay (`.lg-entering`) transition with motion, reduced motion immediate navigation, `SetPasswordScreen`, zero `vitest-axe` violations in Light and Dark.
  - `src/screens/login/fields.test.tsx` — updated `LoginField` helper.
  - `src/styles/css.test.ts` — replace `.lg` assertions with `.f` login assertions (logo sizing, input fill, no hardcoded colours).
  - `src/arch.test.ts` — remove `screens/login/LoginIcon.tsx` from `ALLOWED_SCREEN_SVGS` once deleted.
- **E2E tests:**
  - `frontend-app/e2e/helpers.ts` — simplify `openLogin` (form is already visible on `/login`).
  - `frontend-app/e2e/login.spec.ts` — update selectors (`.lerr` → `.fmsg.err`, `main.lg` → `.lg-shell` / `[data-screen="login"]`) while preserving every test scenario L1–L15.
- **Assets cleanup:**
  - Remove `frontend-app/src/styles/login.css`, `frontend-app/src/screens/login/PondWater.tsx`, `frontend-app/src/screens/login/water.ts`, `frontend-app/src/screens/login/LoginIcon.tsx`.
  - Check `frontend-app/public/koi.jpg` references during implementation; remove only if unused. Leave `design/opendesign/koi.jpg` untouched (baseline archive).
- **Living Docs updates (at implementation end):**
  - `docs/frontend/history.md`: record transition from standalone Koi/Gold login to F-theme Telemetry Split Login & Branded Splash.
  - `docs/frontend/map.md`: update `src/screens/login/` and `src/styles/f/login.css` entries.
