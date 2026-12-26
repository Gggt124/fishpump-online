# Drum filter Branding & Logo Replacement Design

**Date:** 2026-12-18
**Status:** Approved design (sharpened via `/grilling`) — ready for implementation plan
**Scope:** User-facing branding in `frontend-app/` (and corresponding living docs update when implemented)

---

## 1. Goal & Motivation

Replace all user-facing `FishPump` / `fishpump` branding and the water-droplet icon with the business's official **Magic drum Filter** logo (`256×198 px` RGBA PNG with yellow fish mark, red star wand, and `"Magic drum Filter"` wordmark) and the brand title **`Drum filter`**.

Support automatic light/dark text contrast inside the logo where placed on themed surfaces:
- **Light backgrounds:** keep the original black `"Magic drum Filter"` lettering.
- **Dark backgrounds** (dark theme sidebar and dark Koi/Gold login/set-password screens): recolor only the dark neutral text pixels to white (`#FFFFFF`), keeping the yellow fish and red star wand intact.

### Non-Goals / Preserved Contracts
- Internal ThingsBoard, firmware, and notification identifiers remain unchanged so backend contracts do not break:
  - Device profile/type (`'fishpump'`), `fishpump_role`, `fishpump_shop_profile`, `fishpump_board`
  - User settings namespace (`settings.fishpump.onboarded_at`, `settings.fishpump.theme`, etc.)
  - Mock server fixture device names (`fishpump-*`) and example links in tests
- Mobile `<AppBar>` (`< 768 px`) remains unchanged (no logo added, keeping space for pond title and controls).
- Existing tagline `'ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่'` stays unchanged on both the Login screen and PWA manifest description.

---

## 2. Asset Architecture (`frontend-app/public/icons/`)

All brand assets are derived deterministically from the uploaded business logo (`256×198 px` RGBA PNG):

| Asset | Dimensions / Format | Purpose & Visual Rules |
|---|---|---|
| `brand-light.png` | `256×198` PNG (RGBA, transparent) | Exact copy of the uploaded logo (black lettering, yellow fish, red star wand). |
| `brand-dark.png` | `256×198` PNG (RGBA, transparent) | Same logo with only neutral dark lettering pixels converted to `#FFFFFF` while preserving alpha anti-aliasing and keeping yellow/red hues intact. |
| `icon.svg` | `256×256` SVG favicon | White rounded-square badge (`#FFFFFF`, matching `magicdrumfilter.com` tab visibility on both dark and light browser tab bars) with `brand-light.png` embedded via inline base64 data URI and centered inside `viewBox="0 0 256 256"` (avoids external image blocking in favicon sandboxes). |
| `icon-192.png` | `192×192` PNG (opaque) | `brand-light.png` centered with safe margin (~15% padding for maskable compatibility) on `#FFFFFF`. Used for PWA and `<link rel="apple-touch-icon">`. |
| `icon-512.png` | `512×512` PNG (opaque) | `brand-light.png` centered with safe margin (~15% padding for maskable compatibility) on `#FFFFFF`. |

---

## 3. UI & Application Changes

### 3.1 Browser Tab & PWA (`frontend-app/index.html`, `frontend-app/src/pwa.ts`)
- `frontend-app/index.html`:
  - Update `<title>fishpump</title>` to static `<title>Drum filter</title>` across all routes.
  - Keep `<link rel="icon" type="image/svg+xml" href="/icons/icon.svg" />` and add `<link rel="apple-touch-icon" href="/icons/icon-192.png" />`.
  - Update `<meta name="theme-color" content="#FFFFFF" />`.
- `frontend-app/src/pwa.ts`:
  - Update `manifest.name` and `manifest.short_name` from `'fishpump'` to `'Drum filter'`.
  - Keep `manifest.description` as `'ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่'`.
  - Update `manifest.background_color` and `manifest.theme_color` to `'#FFFFFF'`.
  - Add `'icons/brand-light.png'`, `'icons/brand-dark.png'`, and `'icons/icon-192.png'` to `includeAssets` (and retain `workbox.globPatterns` covering `png` and `svg`).

### 3.2 Desktop Sidebar & Narrow Rail (`SideNav.tsx`, `AppShell.tsx`, `shell.css`, `devUi.sections.tsx`)
- `frontend-app/src/app/shells/AppShell.tsx`:
  - Change `<SideNav brand="FishPump" ... />` to `<SideNav brand="Drum filter" ... />`.
- `frontend-app/src/app/devUi.sections.tsx`:
  - Update the `SideNav` showcase prop from `brand="FishPump"` to `brand="Drum filter"`.
- `frontend-app/src/ui/SideNav.tsx`:
  - Update `Brand({ name }: { name?: string })` inside `.logo`:
    - Remove `<i><Icon name="pond" size={18} style="duo" /></i>`.
    - Render both theme logo images:
      - `<img className="logo-img logo-light" src="/icons/brand-light.png" alt="" aria-hidden="true" />`
      - `<img className="logo-img logo-dark" src="/icons/brand-dark.png" alt="" aria-hidden="true" />`
    - Render `{name}` next to the logo when `name` is provided (`SideNav`), and render only the centered logo in `SideRail` (when `name` is omitted).
- `frontend-app/src/styles/f/shell.css`:
  - Replace the `.f .logo i` blue square styling with `.f .logo-img` sizing (`height: 2.375rem; width: auto; flex: none; display: block; object-fit: contain;` — ~38 px tall × ~49 px wide, keeping fish and wand legible beside `Drum filter`), adjusting `.f .logo` `height: auto; min-height: 2.5rem;`.
  - Toggle visibility purely via theme attribute on `.f`:
    - `.f .logo-dark { display: none; }`
    - `.f[data-theme="dark"] .logo-light { display: none; }`
    - `.f[data-theme="dark"] .logo-dark { display: block; }`
  - In `.f .rail .logo`, ensure the centered logo fits cleanly inside the `72 px` rail (`height: 2.25rem; width: auto;`) without clipping.
  - Pure CSS theme switching keeps `src/ui/` pure presentation with zero data-layer imports and zero hardcoded color literals (preserving `src/arch.test.ts`).

### 3.3 Login & Set Password Screens (`src/screens/login/fields.tsx`, `src/styles/login.css`)
- `frontend-app/src/screens/login/fields.tsx`:
  - Used by both `LoginScreen` and `SetPasswordScreen`.
  - In `Brand({ small, animate })`:
    - Replace the per-character `'fishpump'` spans inside `<h1 className="mark">` with the white-text business logo:
      `<img className="mark-img" src="/icons/brand-dark.png" alt="Magic drum Filter" />`
    - Keep the once-per-open entrance animation (`StrictMode`-safe module flag) applied to `.mark` via CSS class `rise` when `animate` is true on first mount, respecting `prefers-reduced-motion`.
    - Keep `<p>ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่</p>` and `<span className="rule" />`.
- `frontend-app/src/styles/login.css`:
  - Size `.lg .mark-img` responsively (`display: block; width: min(14rem, 56vw); height: auto; filter: drop-shadow(0 2px 10px rgba(4,16,14,.85));`) and `.lg .brand.sm .mark-img` (`width: min(10.5rem, 42vw);`) so the white text, yellow fish, and red wand stay sharp over the moving `koi.jpg` background.
  - Apply `@keyframes rise` to `.lg .mark.rise`.

### 3.4 Telegram Link & Onboarding Copy (`TelegramLinkScreen.tsx`, `ShopAlertsScreen.tsx`, `StartScreen.tsx`)
- Replace user-facing `"FishPump"` mentions in bot guidance and test preview copy so customers do not see old branding while still matching the live Telegram bot flow:
  - `src/screens/alerts/TelegramLinkScreen.tsx` & `src/screens/shop/ShopAlertsScreen.tsx`:
    - `'เปิดแชทบอท FishPump แล้วกด Start จากนั้นกลับมาดูหน้านี้'` → `'เปิดแชทบอทแจ้งเตือน แล้วกด Start จากนั้นกลับมาดูหน้านี้'`
    - `'กด Start ในแชทกับบอท FishPump'` → `'กด Start ในแชทกับบอทแจ้งเตือน'`
  - `src/screens/start/StartScreen.tsx`:
    - `'กด Start ในแชทกับบอท FishPump'` → `'กด Start ในแชทกับบอทแจ้งเตือน'`
    - `'FishPump · ข้อความทดสอบ'` → `'Drum filter · ข้อความทดสอบ'`
    - `'เปิดแชตกับบอท FishPump แล้วกด Start อีกรอบ หรือเช็กว่าไม่ได้ปิดเสียงแชต'` → `'เปิดแชตกับบอทแจ้งเตือน แล้วกด Start อีกรอบ หรือเช็กว่าไม่ได้ปิดเสียงแชต'`

---

## 4. Verification & Testing Plan

1. **Unit & Architecture Tests (`frontend-app`):**
   - `src/styles/css.test.ts`: update the `.lg .mark` sizing check to verify responsive `width: min(..., ...vw)` on `.lg .mark-img` and `.lg .brand.sm .mark-img`.
   - `src/screens/login/fields.test.tsx`: verify first-mount `.mark.rise` animation class under `StrictMode` and no repeat on subsequent mounts.
   - `src/screens/login/login.test.tsx` & `src/settings/useDisplay.test.tsx`: verify heading `'Magic drum Filter'` (via `<img alt="Magic drum Filter">` inside `<h1>`) renders on `/login` and `vitest-axe` passes with 0 violations.
   - `src/ui/shell.test.tsx`: update `brand="Drum filter"` and verify `<SideNav>` and `<SideRail>` render the brand images and title cleanly.
   - `src/screens/start/start.test.tsx`: update the expected bot guidance phrase (`'เปิดแชตกับบอทแจ้งเตือน แล้วกด Start อีกรอบ หรือเช็กว่าไม่ได้ปิดเสียงแชต'`).
2. **Fast Gate:** `npm run typecheck`, `npm run lint`, `npm run guard`, targeted Vitest suites, `npm run build`, and `npm run size` (`< 250 KB` gzip JS budget).
3. **Living Docs Update:** Record the approved visual brand change in `docs/frontend/history.md` (and `docs/backlog/after-frontend.md` if needed).
