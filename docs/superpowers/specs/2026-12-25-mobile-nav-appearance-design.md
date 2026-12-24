# Mobile Navigation Appearance (`floating` / `top` / `drawer`) — Design Spec

- **Date:** 2026-12-25
- **Branch:** active feature branch (no new branch/worktree per `frontend-app/AGENTS.md`)
- **Status:** Draft for user review (pre-implementation)
- **Visual draft:** [`design/opendesign/mobile-browser-toolbar-draft.html`](../../../design/opendesign/mobile-browser-toolbar-draft.html)

## 1. Problem & Goal

When customers or shop owners open the web app in mobile browsers that render a bottom browser toolbar (plus Android 3-button nav bar), the existing full-width 78px `BottomNav` stacks flush against the browser chrome and system bar — creating three visually heavy stacked bars at the bottom (~37% of screen height eaten across top + bottom bars).

The product goal is to keep the frictionless **"open link → log in → use immediately"** web app experience (no forced app/PWA installation), while letting users choose the mobile navigation style that best fits their device/browser:

1. **`floating` (default — draft option `2`):** Floating rounded pill `BottomNav` visually separated above the browser toolbar.
2. **`top` (draft option `1a`):** 4-tab strip directly below `AppBar`, leaving zero app bar at the bottom.
3. **`drawer` (draft option `1b`):** Hamburger button (`☰`) on the left of `AppBar` opening a left slide-out `<Drawer>`, maximizing vertical content space.

Choices are stored on the user's account so they persist across logouts, browser refreshes, and devices, and can be changed anytime in `หน้าตาแอป` (`/settings/display` and `/shop/settings/display`).

## 2. Decisions Locked During Brainstorming

| Topic | Decision |
| :--- | :--- |
| Available `navStyle` values | Exactly 3: `'floating' \| 'top' \| 'drawer'` (no 4th full-width legacy bar) |
| Storage scope | Account-scoped in ThingsBoard `PUT /api/user/settings` under `fishpump.navStyle` (cached in `localStorage` `fp.display` and `sessionStorage` `fp.imp.display`) |
| Default for new & existing users | `'floating'` (existing accounts with `onboarded_at` are NOT sent back to `/start`) |
| `/start` onboarding flow | Step 1 = Appearance (`รูปแบบเมนูมือถือ` + `ธีม`), Step 2 = Telegram link (skip jumps to Step 4), Step 3 = Telegram test, Step 4 = `พร้อมแล้ว` (summary includes chosen `navStyle`, `theme`, and Telegram status) |
| Scope across roles | Shared `Display` setting applies to both customer and shop owner mobile shells (`layout === 'phone'`); desktop/narrow (`SideNav`/`SideRail`) unchanged |
| Back-button safety (`drawer` mode) | Detail/deep pages with `onBack` keep `<` back arrow on the left of `AppBar`; only top-level tab pages (`!onBack`) show `☰` |
| Form pages (`form === true`) | All 3 modes hide navigation (`floating` pill, `top` tabs, and `menu` drawer trigger) and keep `<` back arrow + `SaveBar` |
| Browser chrome color harmony | Sync `<meta name="theme-color">` with resolved theme (`#FFFFFF` / `#0E131C`) and add `<meta name="color-scheme" content="light dark">` in `index.html` |

## 3. Data Model & Persistence

### 3.1 `frontend-app/src/settings/display.ts`
- Add `export type NavStyle = 'floating' | 'top' | 'drawer'`
- Add `navStyle: NavStyle` to `Display`
- Set `DEFAULT_DISPLAY.navStyle = 'floating'`
- Add `NAV_STYLES: NavStyle[] = ['floating', 'top', 'drawer']`
- In `parseDisplay(raw)`: validate `r.navStyle` against `NAV_STYLES`, falling back to `d.navStyle` (`'floating'`) for missing/invalid values.

### 3.2 `frontend-app/src/settings/useDisplay.tsx`
- No structural change needed: `save({ navStyle })` already updates React state immediately, writes scoped cache (`fp.display` or `fp.imp.display`), and merges `{ fishpump: { ...existing, navStyle } }` into ThingsBoard `/api/user/settings`.
- Note: Impersonation mode (`fp.imp.display`) automatically shows and lets the owner preview/change the customer's `navStyle` without overwriting the owner's own setting.

### 3.3 `index.html` & dynamic `theme-color`
- Add `<meta name="color-scheme" content="light dark" />` in `frontend-app/index.html`.
- Update the inline boot script in `index.html` to set `<meta name="theme-color">` immediately to `#0E131C` (dark) or `#FFFFFF` (light) before React mounts, matching `html[data-boot-theme]`.
- Sync `<meta name="theme-color">` inside `src/app/FRoot.tsx` whenever the resolved app theme changes, reading `F_TOKENS.page.light` / `F_TOKENS.page.dark` directly from `@/styles/tokens` (zero duplicated hex literals).

## 4. Design System Additions

1. **New icon `menu` (`frontend-app/src/ui/Icon.tsx` + `frontend-app/scripts/gen-icons.mjs`):**
   - Add `'menu'` to `IconName` (73 → 74 icons).
   - Because `design/icons/solar*.json` does not bundle a hamburger glyph, add an explicit linear Solar-style entry in `frontend-app/scripts/gen-icons.mjs` (`EXTRA_ICONS.menu`, 3 horizontal rounded bars, `stroke-width="1.5"`, `viewBox="0 0 24 24"`, duo reuses line just like `back`/`right`/`search`/`close`), then regenerate `src/ui/icons.gen.ts`.
   - Zero inline UI icon `<svg>` in `src/screens/` or `src/ui/`.
2. **New token `shadow-pill` (`frontend-app/src/styles/tokens.ts` → regenerate `tokens.css`):**
   - Light: `'0 0 0 1px rgba(16,24,40,.07), 0 10px 26px -10px rgba(16,24,40,.28), 0 2px 6px rgba(16,24,40,.06)'`
   - Dark (`shadowDark`): `'0 0 0 1px rgba(255,255,255,.12), 0 14px 32px -10px rgba(0,0,0,.65)'`
   - Regenerate `src/styles/f/tokens.css` via `UPDATE_TOKENS=1 npm test -- src/styles/fTokens.test.ts` (never hand-edit `tokens.css`).
   - Use `color-mix(in srgb, var(--bar-bg) 94%, transparent)` with `backdrop-filter: blur(14px)` for the pill background so `css.test.ts` finds zero hardcoded colours outside `tokens.css`.
3. **Existing UI primitives updated (backward-compatible defaults):**
   - **`AppBar` (`src/ui/AppBar.tsx`):** extend `left?: 'back' | 'account' | 'menu' | null` and add optional `onMenu?: () => void`. When `left === 'menu'`, render `<IconButton icon="menu" label="เปิดเมนู" expanded={menuOpen} onClick={onMenu} />` (add optional `menuOpen?: boolean` for `aria-expanded`).
   - **`Drawer` (`src/ui/Drawer.tsx`, `src/styles/f/overlay.css`):** add optional `side?: 'right' | 'left'` (default `'right'`). When `side === 'left'`, anchor `left: 0; right: auto`, slide from `translateX(-100%)` to `none`, width `min(17.5rem, 82vw)` on phone, reuse existing focus trap, scroll lock, scrim, Escape handling, and reduced-motion `--m`.
   - **`BottomNav` (`src/ui/BottomNav.tsx`, `src/styles/f/shell.css`):** render as Floating Pill when `navStyle === 'floating'` (default) — rounded capsule (`border-radius: var(--r-full)`), `62px` (`3.875rem`) tall, anchored `position: absolute; left: 1rem; right: 1rem; bottom: calc(.75rem + env(safe-area-inset-bottom, 0px))` inside `.shell` (which is `position: relative; height: 100dvh; overflow: hidden`), keeping the sliding `.pill` indicator, duo active icon, red count badge, lock indicator, `>= 44px` tap targets, and `aria-current="page"`.
     - Add `.shell[data-nav="floating"] .shmain { padding-bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px)); }` so scrollable content never gets hidden behind the floating pill.
     - Keep `BottomNav` pure presentation (`src/ui/` does not read data layer; `AppShell` passes the chosen style or renders the matching nav component).
   - **New `TopTabs` (`src/ui/TopTabs.tsx`, `src/styles/f/shell.css`):** clean 4-column horizontal tab strip directly below `AppBar` (`44px` / `2.75rem` min-height), active tab highlighted with `--primary-ink` + `2.5px` bottom bar (`--primary`), optional red count badge & technician lock icon, `aria-label="เมนู"`, `aria-current="page"`, same `onIntent` / `onChange` callbacks as `BottomNav`. When `navStyle === 'top'`, remove bottom shadow on `.abar` so there is no double divider line between `AppBar` and `TopTabs`.
   - **New `NavStylePicker` (`src/ui/NavStylePicker.tsx`):** pure presentation radio-group (`role="radiogroup"`) of 3 selectable cards (`แคปซูลลอย`, `แท็บด้านบน`, `ปุ่มเมนู ☰`), each showing a crisp CSS-only mini phone wireframe preview (zero inline `<svg>`), short Thai helper line (`กดมือเดียวง่าย · แยกจากแถบเบราว์เซอร์`, `ไม่มีแถบล่างซ้อน · เห็นครบ 4 แท็บ`, `พื้นที่จอสูงสุด · กด ☰ เพื่อเปิดเมนู`), active ring (`--primary`), and keyboard arrow/space/enter support. Works cleanly in both light and dark themes and across phone & desktop widths.

## 5. `AppShell` Wiring (`frontend-app/src/app/shells/AppShell.tsx`)

- Read `const { display } = useDisplay()` inside `AppShell` (allowed in `src/app/`).
- Only when `layout === 'phone'`:
  - Set `data-nav={display.navStyle}` on `.shell`.
  - If `form === true`: render standard `AppBar` (`left: onBack ? 'back' : account ? 'account' : null`) + `main` (no `BottomNav`, no `TopTabs`, no `menu` drawer trigger).
  - If `form === false`:
    - **`floating`:** `AppBar` (`left: onBack ? 'back' : account ? 'account' : null`) + `main` + `<BottomNav ... />` (floating pill).
    - **`top`:** `AppBar` (`left: onBack ? 'back' : account ? 'account' : null`, flat bottom borderless seam) + `<TopTabs ... />` + `main`.
    - **`drawer`:**
      - `AppBar` (`left: onBack ? 'back' : 'menu'`, `onMenu: () => setDrawerOpen(true)`, `menuOpen: drawerOpen`).
      - `<Drawer side="left" open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Drum filter">` containing:
        - The 4 main nav items (`tabs`), active marked `aria-current="page"`, red count badge, lock state, `onIntent` & `onChange` (selecting a tab closes the drawer and navigates via `startTransition`).
        - If `account` is provided, render an account footer row (`<Avatar />`, name, chevron) at the bottom that closes the drawer and calls `account.onClick()`.
      - Close drawer automatically whenever `pathname` changes or when leaving `drawer` mode / `phone` layout.
- Narrow (`768–1023`) and Desk (`>= 1024`) branches remain completely unchanged (`SideRail` / `SideNav` + `TopBar`).

## 6. Screen Changes

### 6.1 `StartScreen` (`frontend-app/src/screens/start/StartScreen.tsx`)
Change from `2 steps + พร้อมแล้ว` to **`3 steps + พร้อมแล้ว`**:
- `Step = 1 | 2 | 3 | 4`
- `parseStep(raw)`: `'2'` → `2`, `'3'` → `3`, `'4'` → `4`, default → `1`.
- `StepBar`: 3 progress bars (`ขั้นที่ ${step} จาก 3` for steps 1–3, `'พร้อมแล้ว'` for step 4).
- **Step 1 · `เลือกหน้าตาแอป`:**
  - `NavStylePicker` (`value={display.navStyle}`, `onChange={(navStyle) => void save({ navStyle })}`)
  - `Segmented` for `ธีม` (`สว่าง / มืด / ตามมือถือ`, `value={display.theme}`, `onChange={(theme) => void save({ theme })}`)
  - Subtle note when on desktop/tablet (`layout !== 'phone'`): `รูปแบบเมนูมีผลเมื่อเปิดบนมือถือเท่านั้น`
  - Subtle hint: `เปลี่ยนทีหลังได้ตลอดที่ หน้าตาแอป`
  - Actions: Primary `ต่อไป` → Step 2; Link `ข้าม ใช้ค่าเริ่มต้น` → saves nothing (keeps current/default values) and goes to Step 2.
- **Step 2 · `รับแจ้งเตือนทาง Telegram`** (previously Step 1):
  - Same link/poll/unavailable UI.
  - Linked → `ต่อไป` goes to Step 3.
  - Skip (`ข้ามไปก่อน`) → jumps directly to Step 4 (`พร้อมแล้ว`), preserving the approved rule from `docs/frontend/history.md` (`Q3 A`).
- **Step 3 · `ลองส่งข้อความทดสอบ`** (previously Step 2):
  - If `!linked`, back button goes to Step 2 (`กลับไปเชื่อม`), skip goes to Step 4.
  - If test received → `ได้รับแล้ว` goes to Step 4.
- **Step 4 · `พร้อมแล้ว`** (previously Step 3):
  - Summary `<List>` rows:
    - `รูปแบบเมนูมือถือ`: `แคปซูลลอย` / `แท็บด้านบน` / `ปุ่มเมนู ☰`
    - `ธีม`: `สว่าง` / `มืด` / `ตามมือถือ`
    - `แจ้งเตือน Telegram`: `เชื่อมแล้ว · @...` / `เชื่อมแล้ว` / `ยังไม่เชื่อม`
  - Primary `ไปหน้าบ่อ` calls `markOnboarded()` (saving `onboarded_at` into `userSettings.fishpump`) and navigates to `/pond`.
  - Also pass `navStyle` & `theme` inside the `save()` calls immediately on Step 1 so even if the user reloads during Step 2, their chosen appearance is already saved.
  - `HomeRedirect` in `src/app/routes.tsx` stays unchanged: existing customers with `onboarded_at` go straight to `/pond`.

### 6.2 `DisplayScreen` (`frontend-app/src/screens/settings/DisplayScreen.tsx`)
Used by both `/settings/display` (customer) and `/shop/settings/display` (owner):
- Add `รูปแบบเมนูมือถือ` section right under `ธีม`, rendering `<NavStylePicker value={display.navStyle} onChange={(navStyle) => void change({ navStyle })} />` with helper text `มีผลเมื่อเปิดบนมือถือเท่านั้น · เปลี่ยนแล้วเห็นผลทันที`.
- Fix the outdated hint under `ธีม`: replace `"มีผลเฉพาะในแอป หน้าเข้าสู่ระบบใช้หน้าตาเดียวเสมอ"` with `"มีผลกับแอปหลังเข้าสู่ระบบ หน้าเข้าสู่ระบบสลับธีมแยกได้"`.

## 7. Error Handling & Edge Cases

- **ThingsBoard unreachable when changing `navStyle`:** `save()` falls back to `local_only` (writes local cache, applies immediately in UI, and `DisplayScreen` shows existing `LOCAL_ONLY_TEXT` warning). On `/start`, if `save()` returns `local_only`, user can still continue normally without blocking onboarding.
- **Legacy/corrupt `userSettings.fishpump.navStyle`:** `parseDisplay` falls back cleanly to `'floating'`.
- **Keyboard & accessibility:**
  - `NavStylePicker` uses `role="radiogroup"` + `role="radio"` + `aria-checked`, `tabIndex` roving or native `<input type="radio">` labels, clear focus ring (`:focus-visible`).
  - `TopTabs` and `BottomNav` keep `aria-current="page"`, `aria-label="เมนู"`, and `>= 44px` tap targets.
  - Left `Drawer` keeps focus trap, `aria-modal="true"`, Escape to close, scrim click to close, and scroll lock via existing `Drawer` hooks.
  - `vitest-axe` passes with zero violations across all 3 modes in both light and dark themes.
- **Safe-area insets:** Floating pill uses `bottom: calc(.75rem + env(safe-area-inset-bottom, 0px))` so iOS home indicators and edge-to-edge Android gesture bars never overlap it.
- **Floating pill scroll clearance:** `.shmain` bottom padding expands under `data-nav="floating"` so the last card/row always scrolls cleanly above the pill.
- **No duplicate lines / raised-in-raised issues:** `TopTabs` sits flush under `AppBar` with only one hairline divider; `NavStylePicker` cards use flat well/ring styling inside settings/onboarding without double elevation.
- **Bundle size (`npm run size`):** Keep added CSS/TS minimal to stay well below the `< 250 KB` gzip budget.

## 8. Testing & Verification

1. **Unit tests:**
   - `src/settings/useDisplay.test.tsx`: default `'floating'`, parsing valid/invalid/missing `navStyle`, saving/caching `navStyle` to account and impersonation storage.
   - `src/app/shells/AppShell.test.tsx`: renders floating pill (`floating`), top tab strip (`top`), hamburger + left drawer (`drawer`), deep page (`onBack`) keeps `<` in `drawer` mode, `form` hides all nav modes, drawer opens/closes on tab select & Escape & pathname change, zero `vitest-axe` violations in light & dark.
   - `src/screens/start/start.test.tsx`: 3 steps + `พร้อมแล้ว`, Step 1 saves `navStyle` and `theme`, Skip on Step 1 goes to Step 2, Skip on Step 2 jumps to Step 4, Step 4 summary displays all 3 values.
   - `src/screens/settings/displayScreen.test.tsx` (new targeted test): selecting `navStyle` calls `save({ navStyle })`, updated theme hint text renders.
   - `src/ui/Icon.test.tsx`: `menu` icon renders cleanly.
   - `src/styles/fTokens.test.ts` & `src/styles/css.test.ts` & `src/arch.test.ts`: regenerate `tokens.css`, verify zero hardcoded colours / zero `!important` / layer boundaries preserved.
2. **Fast Gate (per `frontend-app/AGENTS.md` §6):**
   - `npm run typecheck`
   - `npm run lint`
   - `npm run guard`
   - Targeted Vitest on all touched test files
   - `npm run build` + `npm run size`
3. **Documentation:**
   - Append decision entry to `docs/frontend/history.md` after implementation (noting deliberate deviation from OpenDesign `f-cust-phone.html` / `f-shop-phone.html` baseline).
   - Offer live `dev:mock` preview and optional slow checks (full Vitest, Playwright E2E, OpenDesign look-check) after completion.
