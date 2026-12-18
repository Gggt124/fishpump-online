# Drum filter Branding & Logo Replacement Design

**Date:** 2026-12-18
**Status:** Approved design — ready for spec review & implementation plan
**Scope:** User-facing branding in `frontend-app/` (and corresponding living docs update when implemented)

---

## 1. Goal & Motivation

Replace all user-facing `FishPump` / `fishpump` branding and the water-droplet icon with the business's official **Magic drum Filter** logo (`256×198 px` RGBA PNG with yellow fish mark, red star wand, and `"Magic drum Filter"` wordmark) and the brand title **`Drum filter`**.

Support automatic light/dark text contrast inside the logo:
- **Light backgrounds:** keep the original black `"Magic drum Filter"` lettering.
- **Dark backgrounds** (dark theme sidebar, dark browser tab bar, and dark Koi/Gold login screen): recolor only the dark neutral text pixels to white (`#FFFFFF`), keeping the yellow fish and red star wand intact.

### Non-Goals / Preserved Contracts
Internal ThingsBoard, firmware, and notification identifiers remain unchanged so backend contracts do not break:
- Device profile/type (`'fishpump'`), `fishpump_role`, `fishpump_shop_profile`, `fishpump_board`
- User settings namespace (`settings.fishpump.onboarded_at`, `settings.fishpump.theme`, etc.)
- Mock server fixture device names (`fishpump-*`) and example links in tests

---

## 2. Asset Architecture (`frontend-app/public/icons/`)

All brand assets are derived deterministically from the uploaded business logo (`256×198 px` RGBA PNG) using a repeatable script or asset step:

| Asset | Dimensions / Format | Purpose & Visual Rules |
|---|---|---|
| `brand-light.png` | `256×198` PNG (RGBA, transparent) | Exact copy of the uploaded logo (black lettering, yellow fish, red star wand). |
| `brand-dark.png` | `256×198` PNG (RGBA, transparent) | Same logo with only neutral dark lettering pixels converted to `#FFFFFF` while preserving alpha anti-aliasing and keeping yellow/red hues intact. |
| `icon.svg` | `256×256` SVG favicon | Embeds both `brand-light.png` and `brand-dark.png` centered inside a square `256×256` viewBox, switching visibility via `@media (prefers-color-scheme: dark)` so browser tabs show dark text in light mode and white text in dark mode. |
| `icon-192.png` | `192×192` PNG (opaque) | `brand-light.png` centered with safe margin (~15% padding for maskable compatibility) on `#EDF1F0` (matching `pwaOptions.manifest.background_color`). |
| `icon-512.png` | `512×512` PNG (opaque) | `brand-light.png` centered with safe margin (~15% padding for maskable compatibility) on `#EDF1F0`. |

---

## 3. UI & Application Changes

### 3.1 Browser Tab & PWA (`frontend-app/index.html`, `frontend-app/src/pwa.ts`)
- `frontend-app/index.html`:
  - Update `<title>fishpump</title>` to `<title>Drum filter</title>`.
  - Keep `<link rel="icon" type="image/svg+xml" href="/icons/icon.svg" />`.
- `frontend-app/src/pwa.ts`:
  - Update `manifest.name` and `manifest.short_name` from `'fishpump'` to `'Drum filter'`.
  - Add `'icons/brand-light.png'` and `'icons/brand-dark.png'` to `includeAssets` (and retain `workbox.globPatterns` covering `png` and `svg` so offline/installed PWA caches both variants).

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
  - Replace the `.f .logo i` blue square styling with `.f .logo-img` sizing (`height: 2rem; width: auto; flex: none; display: block; object-fit: contain;`).
  - Toggle visibility purely via theme attribute on `.f`:
    - `.f .logo-dark { display: none; }`
    - `.f[data-theme="dark"] .logo-light { display: none; }`
    - `.f[data-theme="dark"] .logo-dark { display: block; }`
  - In `.f .rail .logo`, ensure the `~41×32 px` logo stays centered inside the `72 px` rail without clipping.
  - Because `SideNav.tsx` uses pure CSS theme switching on `.f[data-theme="dark"]`, `src/ui/` remains 100% pure presentation with zero data-layer imports and zero hardcoded color literals (preserving `src/arch.test.ts`).

### 3.3 Login Screen (`src/screens/login/fields.tsx`, `src/styles/login.css`)
- `frontend-app/src/screens/login/fields.tsx`:
  - In `Brand({ small, animate })`:
    - Replace the per-character `'fishpump'` spans inside `<h1 className="mark">` with the white-text business logo:
      `<img className="mark-img" src="/icons/brand-dark.png" alt="Magic drum Filter" />`
    - Keep the once-per-open entrance animation (`StrictMode`-safe `lettersShown` flag -> renamed or retained cleanly as `brandShown`) applied to the `.mark` / `.mark-img` element via CSS class `rise` when `animate` is true on first mount, respecting `prefers-reduced-motion`.
    - Keep the existing Thai subtitle `<p>ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่</p>` and gold `<span className="rule" />`.
- `frontend-app/src/styles/login.css`:
  - Update `.lg .mark` and `.lg .brand.sm .mark` to size the logo cleanly across mobile and desktop viewports:
    - `.lg .mark-img { display: block; width: min(14rem, 56vw); height: auto; }`
    - `.lg .brand.sm .mark-img { width: min(10.5rem, 42vw); }`
    - `.lg .mark.rise { animation: rise 1s cubic-bezier(.2, .8, .2, 1) both; }`

---

## 4. Verification & Testing Plan

1. **Unit & Architecture Tests (`frontend-app`):**
   - `src/styles/css.test.ts`: update the `.lg .mark` sizing assertion to verify responsive `width: min(..., ...vw)` on `.lg .mark-img` and `.lg .brand.sm .mark-img`.
   - `src/screens/login/fields.test.tsx`: verify first-mount entrance animation class under `StrictMode` and no repeat on subsequent mounts.
   - `src/screens/login/login.test.tsx`: verify heading `'Magic drum Filter'` (via `<img alt="Magic drum Filter">` inside `<h1>`) renders on `/login` and `vitest-axe` passes with 0 violations.
   - `src/ui/shell.test.tsx`: update `brand="Drum filter"` and verify `<SideNav>` and `<SideRail>` render the brand images and title cleanly.
2. **Fast Gate:** `npm run typecheck`, `npm run lint`, `npm run guard`, targeted Vitest suites, `npm run build`, and `npm run size` (confirming `< 250 KB` gzip JS budget remains unaffected).
3. **Visual / Canvas Exception Record:** Update `docs/frontend/history.md` (and `docs/backlog/after-frontend.md` if needed) to document the approved brand deviation from the original Canvas `FishPump` droplet mark.
