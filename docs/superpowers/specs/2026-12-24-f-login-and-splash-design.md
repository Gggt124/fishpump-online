# F-Theme Login, Set Password & Branded Splash Design

- **Date:** 2026-12-24 (updated 2026-12-25 to Concept B)
- **Status:** Draft updated to **Concept B (Minimalist Centered Card)** for review
- **Scope:** Frontend-only (`frontend-app/` + `docs/` + `design/opendesign/` draft)

## 1. Goal & Motivation

Replace the standalone Koi/Gold login screen (`.lg`, `koi.jpg`, WebGL water canvas, gold buttons, gold bloom transition) and bare spinner splash with a unified **F Design System** experience modeled after modern minimal SaaS apps (**Vercel / Clerk / Tailscale**) across **Light** and **Dark** themes.

Approved user decisions from brainstorming:
1. **Visual direction (Concept B — Minimalist Centered Card):** Single compact card centered on a calm neutral canvas (`--th-bg` light / `--page` dark) with an ultra-subtle masked architectural grid, `<BrandLogo />` centered above the card, and zero decorative clutter. Looks consistent across desktop, tablet, and phone.
2. **Entry flow (A):** Open `/login` directly to the email/password sign-in form (no extra Welcome step). `ลืมรหัสผ่าน?`, `ส่งลิงก์แล้ว`, and `SetPasswordScreen` (`/login/createPassword`, `/login/resetPassword`) share the exact same card shell.
3. **Loading & transition (A):** Branded Splash (compact `Magic drum Filter` logo + thin indeterminate blue progress bar + short status copy) across `index.html` boot shell, `<Splash>`, and post-login transition, fading smoothly into the webapp (~280–320ms, zero delay when `prefers-reduced-motion: reduce`).

## 2. Architecture & Reuse

Follow existing `frontend-app/AGENTS.md` and `src/arch.test.ts` invariants:
- **Zero hardcoded colours:** All new CSS lives in `frontend-app/src/styles/f/login.css`, scoped strictly under `.f`, referencing only F tokens (`--page`, `--surface`, `--th-bg`, `--primary`, `--primary-hover`, `--primary-ink`, `--primary-soft`, `--accent`, `--ink`, `--ink2`, `--ink3`, `--hair`, `--line`, `--track`, `--field`, `--field-line`, `--bad`, `--bad-bg`, `--on-primary`, `--shadow-ring-card`, etc.).
- **Zero new dependencies, zero WebGL overhead, zero raw `<svg>` icons in `src/screens/`:** Remove `PondWater.tsx`, `water.ts`, `LoginIcon.tsx`, and `src/styles/login.css` (`@import "./styles/login.css"` in `src/index.css`). No mock charts or decorative SVGs are needed.
- **Reuse F UI primitives:**
  - `BrandLogo` (`src/ui/BrandLogo.tsx`) — swaps `brand-light.png` / `brand-dark.png` via `.f[data-theme="dark"]`.
  - `Icon` (`src/ui/Icon.tsx`) — Solar icons (`sun`, `moon`, `bad`, `back`, `mail`, `eye`).
  - `Button` (`src/ui/Button.tsx`) — primary submit, `busy` / `busyText`.
  - `Note` (`src/ui/Note.tsx`) — error and session notice banners (`role="alert"` on `level="bad"`).
  - `.nb` phrase class — prevent mid-word Thai line breaks such as `ผู้ติด/ตั้ง`.
  - `LoginField` (`src/screens/login/fields.tsx`) — styled with `.f .fld` / `.f .inp` / `.f .fmsg.err` classes so every `id`, focus target, `aria-invalid`, `aria-describedby`, and `disabled` contract stays exact without modifying `src/ui/TextField.tsx`.
- **Unchanged boundaries:** No changes to `firmware/`, `thingsboard/`, `notify/`, `src/tb/auth.ts`, `src/tb/impersonateStorage.ts`, `src/app/session.tsx` token refresh/redirect logic, or ThingsBoard role permissions.

## 3. Layout & Visual Design

### 3.1 Centered Minimal Shell (All Viewports)
Full-viewport centered flex/grid container (`.lg-shell`, `min-height: 100dvh`, background `--th-bg` in Light / `--page` in Dark):
- **Subtle grid backdrop (`.lg-grid`, `aria-hidden="true"`):**
  - `48px × 48px` hairline grid drawn with `linear-gradient` using `--line`, softly faded out via radial `mask-image` so the center feels crisp and the outer edges stay calm.
- **Top-right utility:**
  - Compact theme toggle button (`sun` / `moon`, `44×44px` tap target, `--surface` + `1px solid var(--hair)`, `aria-label="สลับเป็นธีมมืด"` / `"สลับเป็นธีมสว่าง"`).
- **Centered stack (`.lg-stack`, `max-width: 392px`, width `100%`, gap `20px`):**
  - **Brand header:** `<BrandLogo alt="Magic drum Filter" />` centered cleanly above the card (`width: min(6.75rem, 36vw)` ≈ `108px`).
  - **Auth card (`.lg-card`):** `--surface`, `1px solid var(--hair)`, `border-radius: var(--r-xl)`, padding `28px` on desktop (`24px 20px` on phone `< 600px`), subtle elevation shadow. (No raised-in-raised nested boxes inside the card.)
  - **Footer (`.lg-help`):** Centered muted text below the card: *"บัญชีสร้างโดยผู้ติดตั้งบ่อของคุณ · หากยังไม่มีบัญชี กรุณาติดต่อผู้ติดตั้ง"* (wrapped cleanly with `.nb` phrases).
  - **No fake static status pill:** Omit the static green *"ระบบพร้อมใช้งาน"* badge from the early concept preview so users are never shown a misleading "online" indicator when the server is unreachable.

### 3.2 Card Views (Seamless In-Card Switching)
All views render inside `.lg-card` with a gentle enter transition (`opacity` + `translateY(6px)` when motion is allowed):
1. **Sign-in (`login` — default view on `/login`):**
   - `<h1>` heading: `เข้าสู่ระบบ` + short helper *"กรอกอีเมลและรหัสผ่านของบัญชีบ่อปลาของคุณ"*.
   - Optional banner: `<Note level="bad">` for login errors (`bad_credentials`, `locked`, `network`, `server`) or session notices (`notice` prop, e.g. expired owner session).
   - Email field (`id="fp-email"`, `type="email"`, `inputMode="email"`, `autoComplete="username"`, placeholder `name@example.com`).
   - Password field (`id="fp-password"`, label row with right-aligned `ลืมรหัสผ่าน?` link button with `min-height: 44px` tap area, input `type={reveal ? 'text' : 'password'}`, `autoComplete="current-password"`, trailing `eye` toggle button `44×44px` with `aria-pressed={reveal}` and `aria-label="แสดงรหัสผ่าน"` / `"ซ่อนรหัสผ่าน"`).
   - Primary button: `เข้าสู่ระบบ` (`variant="primary"`, full-width, `min-height: 46px`, `busyText="กำลังเข้าสู่ระบบ…"`).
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
   - Uses the exact same centered minimal shell (`.lg-shell` + `.lg-card`).
   - Missing token state: `<Note level="bad">` *"ลิงก์นี้ใช้ไม่ได้ ขอลิงก์ใหม่จากผู้ติดตั้ง หรือกด \"ลืมรหัสผ่าน?\" ที่หน้าเข้าสู่ระบบ"* + primary link `ไปหน้าเข้าสู่ระบบ`.
   - Valid token form: `รหัสผ่านใหม่` (`fp-new`) + `พิมพ์รหัสผ่านอีกครั้ง` (`fp-confirm`) + min length helper + primary button `ตั้งรหัสผ่านและเข้าสู่ระบบ` (`busyText="กำลังตั้งรหัสผ่าน…"`).

### 3.3 Mobile (`< 600px`)
- Uses the exact same centered layout with safe-area padding (`padding: calc(20px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom))`).
- Top-right theme toggle stays pinned cleanly without overlapping the brand logo.
- Card padding tightens to `24px 20px`; every interactive control meets `>= 44px` tap target height.

## 4. Theme Behavior Before Login

- Add a lightweight guest theme helper (`src/app/guestTheme.ts`):
  - Initial read order: `localStorage.getItem('fp.guest.theme')` (`'light' | 'dark'`) → `localStorage.getItem('fp.display')` (`parsed.theme`: `'light' | 'dark' | 'system'`) → `window.matchMedia('(prefers-color-scheme: dark)')`.
  - Toggling theme on `/login` or `SetPasswordScreen` flips `'light'` ↔ `'dark'` and writes only to `fp.guest.theme`. When signed in, `DisplayProvider` controls the account's real theme from ThingsBoard without conflict.
- Update `index.html` boot script to follow the exact same read order **on every route including `/login`** so there is zero white-to-dark flash.

## 5. Branded Splash & Loading Transition

1. **`index.html` boot shell (pre-JS):**
   - Centered `<img src="/icons/brand-light.png">` / `<img src="/icons/brand-dark.png">` swapped via `html[data-boot-theme]`, thin indeterminate progress bar (`width: 148px; height: 3px; border-radius: 999px; background: var(--track)` with sliding `#1570E8` indicator), and muted status text `กำลังโหลด…`.
   - Uses the exact same calm background as `<Splash>` (zero flash or shift when React mounts).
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
  - `docs/frontend/history.md`: record transition from standalone Koi/Gold login to F-theme Minimalist Centered Login & Branded Splash.
  - `docs/frontend/map.md`: update `src/screens/login/` and `src/styles/f/login.css` entries.
