# F-Theme Login, Set Password & Branded Splash Design

- **Date:** 2026-12-24
- **Status:** Draft for review (with OpenDesign draft)
- **Scope:** Frontend-only (`frontend-app/` + `docs/` + `design/opendesign/` draft)

## 1. Goal & Motivation

Replace the standalone Koi/Gold login screen (`.lg`, `koi.jpg`, WebGL water canvas, gold buttons, gold bloom transition) and bare spinner splash with a unified **F Design System** experience that matches the signed-in webapp across **Light** and **Dark** themes.

Approved user decisions from brainstorming:
1. **Visual direction (A):** Clean Modern **Split Layout** on desktop (`desk` / `narrow` ≥ 900px) and **centered logo + clean form** on mobile (`phone`), styled strictly with F Design System tokens (`src/styles/tokens.ts` → `styles/f/tokens.css`), supporting both Light and Dark themes.
2. **Entry flow (A):** Open `/login` directly to the email/password sign-in form (no extra Welcome step). `ลืมรหัสผ่าน?`, `ส่งลิงก์แล้ว`, and `SetPasswordScreen` (`/login/createPassword`, `/login/resetPassword`) share the exact same layout and card surface.
3. **Loading & transition (A):** Branded Splash (`Magic drum Filter` logo + thin indeterminate blue progress bar + short status copy) across `index.html` boot shell, `<Splash>`, and post-login transition, fading smoothly into the webapp (~280–320ms, zero delay when `prefers-reduced-motion: reduce`).

## 2. Architecture & Reuse

Follow existing `frontend-app/AGENTS.md` and `src/arch.test.ts` invariants:
- **Zero hardcoded colours:** All new CSS lives in `frontend-app/src/styles/f/login.css`, scoped strictly under `.f`, referencing only F tokens (`--page`, `--surface`, `--primary`, `--primary-hover`, `--primary-ink`, `--primary-soft`, `--primary-line`, `--selected`, `--ink`, `--ink2`, `--ink3`, `--hair`, `--line`, `--track`, `--field`, `--field-line`, `--bad`, `--bad-bg`, `--ok`, `--ok-bg`, `--ring-card`, `--chart-band`, `--tone-temp`, `--tone-wash`, etc.).
- **Zero new dependencies, zero WebGL overhead:** Remove `PondWater.tsx`, `water.ts`, `LoginIcon.tsx`, and `src/styles/login.css` (`@import "./styles/login.css"` in `src/index.css`). Replace water photo/canvas with CSS-only subtle concentric blue water-ripple geometry using F tokens.
- **Reuse F UI primitives:**
  - `BrandLogo` (`src/ui/BrandLogo.tsx`) — automatically swaps `brand-light.png` / `brand-dark.png` via `.f[data-theme="dark"]`.
  - `Icon` (`src/ui/Icon.tsx`) — use existing Solar icons (`sun`, `moon`, `bad`, `info`, `back`, `mail`, `eye`, `bell`, `graph`, `pump`, `lock`). Zero raw inline `<svg>` icons.
  - `Button` (`src/ui/Button.tsx`) — primary submit, quiet/link buttons, `busy` / `busyText` state (`aria-disabled` + spinner).
  - `Note` (`src/ui/Note.tsx`) — error and session notice banners (`role="alert"` on `level="bad"`).
  - `LoginField` (`src/screens/login/fields.tsx`) — shared wrapper styled with `.f .fld` / `.f .inp` / `.f .fmsg.err` classes so every `id`, focus target, `aria-invalid`, `aria-describedby`, and `disabled` contract stays exact without modifying `src/ui/TextField.tsx`.
- **Unchanged boundaries:** No changes to `firmware/`, `thingsboard/`, `notify/`, `src/tb/auth.ts`, `src/tb/impersonateStorage.ts`, `src/app/session.tsx` token refresh/redirect logic, or ThingsBoard role permissions.

## 3. Layout & Visual Design

### 3.1 Desktop Split (`layout !== 'phone'`, min-width `900px`)
Full-viewport 2-column grid (`grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr)`, `min-height: 100dvh`):
- **Left panel — Brand Showcase (`.lg-brand-panel`):**
  - Background: soft tonal surface using `--primary-soft` / `--selected` gradient in Light mode, slate-navy `--sidebar` with subtle `--primary-soft` radial glow in Dark mode.
  - Decorative motif: pure CSS concentric ripple rings + soft water wave glow (`pointer-events: none`, `aria-hidden="true"`), using `--primary-line` / `--chart-band`. Subtle slow breathing motion only when motion is allowed.
  - Content (vertically centered, max-width `420px`):
    - `<BrandLogo alt="Magic drum Filter" />` (rendered in `<h1>` on `/login` welcome-free form view so heading semantics remain clear)
    - Subtitle: *"ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่"*
    - 3 concise value highlights with `<Icon style="duo" />` inside tinted pills:
      - `graph` (`tone="temp"`): *"ดูอุณหภูมิ pH และสถานะบ่อแบบสด"*
      - `bell` (`tone="warn"`): *"แจ้งเตือนทันทีเมื่อค่าผิดปกติ"*
      - `pump` (`tone="pump"`): *"ควบคุมปั๊ม ชิลเลอร์ และล้างกรองได้จากมือถือ"*
- **Right panel — Auth Form Area (`.lg-form-panel`):**
  - Background: `--page`.
  - Top-right utility: compact theme toggle button (`sun` / `moon` icon button, `44×44px` tap target, `aria-label="สลับเป็นธีมมืด"` / `"สลับเป็นธีมสว่าง"`).
  - Centered card (`.lg-card`, max-width `420px`, width `100%`, `--surface`, `--ring-card`, `--r-xl`, padding `32px`).
  - Footer hint below card: *"บัญชีสร้างโดยผู้ติดตั้งบ่อของคุณ / หากยังไม่มีบัญชี กรุณาติดต่อผู้ติดตั้ง"* (2 balanced lines, no orphan Thai word)

### 3.2 Narrow / Tablet (`600px–899px`) & Mobile (`phone`, `< 600px`)
Single-column flow on `--page` with a gentle top atmospheric wash (`radial-gradient` from `--primary-soft` to `transparent`, `pointer-events: none`):
- Top-right compact theme toggle (`44×44px`).
- Centered header block: `<BrandLogo />` (scaled with `min(10.5rem, 48vw)` so it always fits small screens cleanly) + subtitle *"ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่"*.
- Clean form container (max-width `420px`, centered, horizontal padding `20px`): no raised-in-raised nested boxes on mobile; flat direct form on `--page` with subtle divider rhythm and comfortable `48px`+ inputs and `>= 44px` tap targets.
- Footer helper text centered at bottom with safe-area padding (`env(safe-area-inset-bottom)`).

### 3.3 Card Views (Seamless In-Card Switching)
All views live inside `.lg-card` with subtle enter transition (`opacity` + `translateY(6px)` when motion is allowed):
1. **Sign-in (`login` — default view on `/login`):**
   - Heading: `เข้าสู่ระบบ` + short helper *"กรอกอีเมลและรหัสผ่านของบัญชีบ่อปลา"*
   - Optional banner: `<Note level="bad">` for login errors (`bad_credentials`, `locked`, `network`, `server`) or session notices (`notice` prop, e.g. expired owner session).
   - Fields:
     - `อีเมล` (`id="fp-email"`, `type="email"`, `inputMode="email"`, `autoComplete="username"`, placeholder `name@example.com`)
     - `รหัสผ่าน` (`id="fp-password"`, `type={reveal ? 'text' : 'password'}`, `autoComplete="current-password"`, trailing `แสดง`/`ซ่อน` toggle button with `eye` icon, `aria-pressed={reveal}`, `min-height: 44px`)
   - Row link: `ลืมรหัสผ่าน?` (switches to `reset` view, pre-filling `resetEmail` with typed `email`).
   - Primary button: `เข้าสู่ระบบ` (`variant="primary"`, full-width, `busyText="กำลังเข้าสู่ระบบ…"`).
2. **Request reset (`reset`):**
   - Header row with `<Icon name="back" />` button (`aria-label="ย้อนกลับ"`) + heading `ตั้งรหัสผ่านใหม่`.
   - Helper: *"กรอกอีเมลของบัญชี เราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปให้"*
   - Email field (`id="fp-remail"`) + primary button `ส่งลิงก์ตั้งรหัสผ่าน` + quiet link `กลับไปเข้าสู่ระบบ`.
3. **Reset link sent (`sent`):**
   - Centered status badge (`<Icon name="mail" style="duo" tone="blue" />` inside `--primary-soft` circle `56×56px`).
   - Heading `ส่งลิงก์แล้ว` (`role="region" aria-label="ส่งลิงก์แล้ว"`).
   - Copy: *"ถ้า {sentTo} มีบัญชีอยู่ จะได้อีเมลภายในไม่กี่นาที ถ้าไม่เห็น ลองดูในกล่องจดหมายขยะ"* (never reveals whether account exists).
   - Primary button `กลับไปเข้าสู่ระบบ` + countdown status (`role="status"`): *"ส่งอีกครั้งได้ใน {n} วินาที"* → becomes button `ส่งอีกครั้ง` after 60s.
4. **Set / Activate password (`SetPasswordScreen`, `/login/createPassword` & `/login/resetPassword`):**
   - Same Split/Mobile wrapper and `.lg-card`.
   - Missing token state: `<Note level="bad">` *"ลิงก์นี้ใช้ไม่ได้ ขอลิงก์ใหม่จากผู้ติดตั้ง หรือกด \"ลืมรหัสผ่าน?\" ที่หน้าเข้าสู่ระบบ"* + primary link `ไปหน้าเข้าสู่ระบบ`.
   - Valid token form: `รหัสผ่านใหม่` (`fp-new`) + `พิมพ์รหัสผ่านอีกครั้ง` (`fp-confirm`) + min length helper + primary button `ตั้งรหัสผ่านและเข้าสู่ระบบ` (`busyText="กำลังตั้งรหัสผ่าน…"`).

## 4. Theme Behavior Before Login

- Add a tiny helper (`src/app/guestTheme.ts` or in `src/app/resolvedTheme.ts`):
  - Read initial theme preference from `localStorage.getItem('fp.display')` (`parsed.theme`: `'light' | 'dark' | 'system'`, fallback `'system'`).
  - Use a dedicated local key `fp.guest.theme` (`'light' | 'dark'`) with read order: `fp.guest.theme` (if toggled on login) → `fp.display.theme` (last signed-in preference on this device) → `prefers-color-scheme`. When a user signs in and `DisplayProvider` loads their account settings, account theme takes over cleanly without overwriting ThingsBoard account preferences on sign-in.
  - Update `index.html` boot script to read the same order (`fp.guest.theme` → `fp.display.theme` → `prefers-color-scheme`) **on every route including `/login`** so there is zero white-to-dark flash on page load.

## 5. Branded Splash & Loading Transition

1. **`index.html` boot shell (pre-JS):**
   - Matches `<Splash>` visually: centered `<img src="/icons/brand-light.png">` / `<img src="/icons/brand-dark.png">` swapped via `html[data-boot-theme]`, thin indeterminate progress bar (`width: 140px; height: 3px; border-radius: 999px; background: var(--track)` with sliding `#1570E8` indicator), and muted status text `กำลังโหลด…`.
   - Zero layout shift when React mounts `<Splash>` right on top.
2. **`AppStatus.tsx` → `<Splash theme={...} label="กำลังโหลด…" />`:**
   - Uses `<FRoot theme={resolved} motion>` + `.f-app-status` + `.f-splash`:
     - `<BrandLogo className="f-splash-logo" alt="Magic drum Filter" />`
     - `<div className="f-splash-bar" aria-hidden="true"><span /></div>`
     - `<b className="f-splash-label">{label}</b>` (`role="status"`).
   - Remove hardcoded `theme="light"` in `src/app/routes.tsx` (`LoginRoute` and lazy `LoginScreen`/`SetPasswordScreen` fallbacks) so `<Splash>` always reflects the resolved guest/saved theme.
3. **Post-login transition (`LoginScreen`):**
   - On `tb.login()` success: call `onSignedIn(user)` as before.
   - If `reduced` motion is true: `navigate(target, { replace: true })` immediately.
   - Otherwise: set `entering = true` to show a full-screen `.lg-entering` branded fade overlay (`BrandLogo` + blue progress bar + *"กำลังเข้าสู่ระบบ…"*), transitioning smoothly over `300ms` (`opacity` 0 → 1 + gentle scale/translate), then `navigate(target, { replace: true })`.
   - Reload while signed in (`L10`): never flashes `/login`; shows `<Splash>` → lands directly on `/pond` or `/shop`.

## 6. Error Handling & Edge Cases

- Empty submit shows field-level errors (`กรอกอีเมล`, `กรอกรหัสผ่าน`) only after submit, sets `aria-invalid="true"`, and focuses the first invalid input (`fp-email` / `fp-password`).
- Auth errors (`bad_credentials`, `locked`, `network`, `server`) clear no typed email, re-enable inputs, settle submit button, and show `<Note level="bad">` without revealing which field was wrong.
- Password reveal toggle keeps focus on password input (`onMouseDown={(e) => e.preventDefault()}`) and disables cleanly while `busy`.
- Unmount safety: preserve `mounted.current` guard so navigating away mid-request never calls `setState`.
- Reduced motion (`prefers-reduced-motion: reduce`): disables ripple animation, card slide transition, progress shimmer movement (renders static bar fill), and skips the `300ms` post-login delay.
- Small screens (`360px` width, `200%` text size): logo uses `min(..., 48vw)`, card padding scales down, no horizontal overflow, all tap targets `>= 44px`.

## 7. Testing & Cleanup Plan

- **Unit tests:**
  - `src/screens/login/login.test.tsx` — update tests for direct form opening (no Welcome click needed), Light & Dark theme rendering + toggle, entering overlay (`.lg-entering`) transition on success with motion, reduced motion immediate navigation, `SetPasswordScreen`, and zero `vitest-axe` violations in both Light and Dark themes.
  - `src/screens/login/fields.test.tsx` — verify updated `LoginField` / `Brand` helpers.
  - `src/styles/css.test.ts` — replace `.lg` assertions with `.f` login assertions (logo fits viewport, no hardcoded colours, `.f` scoping).
  - `src/arch.test.ts` — remove `screens/login/LoginIcon.tsx` from `ALLOWED_SCREEN_SVGS` once deleted.
- **E2E tests:**
  - `frontend-app/e2e/helpers.ts` — simplify `openLogin` (form is already visible on `/login`).
  - `frontend-app/e2e/login.spec.ts` — update selectors (`.lerr` → `.fmsg.err`, `main.lg` → `.lg-page` / `[data-screen="login"]`) while preserving every test scenario L1–L15.
- **Assets cleanup:**
  - Remove `frontend-app/src/styles/login.css`, `frontend-app/src/screens/login/PondWater.tsx`, `frontend-app/src/screens/login/water.ts`, `frontend-app/src/screens/login/LoginIcon.tsx`.
  - Check `frontend-app/public/koi.jpg` references during implementation; remove only if unused outside legacy login. Leave `design/opendesign/koi.jpg` untouched (baseline archive).
- **Living Docs updates (at implementation end):**
  - `docs/frontend/history.md`: record transition from standalone Koi/Gold login to F-theme Split Login & Branded Splash.
  - `docs/frontend/map.md`: update `src/screens/login/` and `src/styles/f/login.css` entries.
