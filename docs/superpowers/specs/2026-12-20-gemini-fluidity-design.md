# Gemini-Style Fluidity: Persistent Shell, M3 Motion & Idle Data Prefetch

Date: 2026-12-20
Status: Draft (awaiting user spec review)
Scope: `frontend-app/` only (Approach A). Zero new npm dependencies; `motion` package stays out of the entry bundle; zero `localStorage`/`IndexedDB` persistence of telemetry or `currentUser`.

## Goal

Bring `frontend-app/` to the calm, native-feeling fluidity observed on `https://gemini.google.com/app` (logged-out analysis, 2026-12-20):
1. **Stationary outer chrome:** `AppBar`, `BottomNav`, `SideNav`, `SideRail`, and `TopBar` stay mounted across route transitions so the `BottomNav .pill` indicator actually glides instead of teleporting and `scrollbar-gutter: stable` eliminates horizontal shift.
2. **Snappy asymmetric motion (M3-style, pure CSS + `--m`):** fast-decelerate enter, faster-accelerate exit across routes, `Sheet`, `Drawer`, `Dialog`, `Popover`, `Toast`, `Tabs`, shimmer, and interactive rows/controls — all multiplied by `--m` so `data-motion="off"` and `prefers-reduced-motion: reduce` snap instantly to zero motion.
3. **Near-instant first visits after hard reload:** lightweight idle + intent TanStack Query data prefetching for customer `/alerts` (cleared history) and `/graph` (default `24h` temp + runs) eliminates the first-visit `Skeleton` flash without persisting sensor data to disk.

## Non-Goals (Out of Scope)

- React `<Activity>` Keep-Alive hidden tabs (deferred; persistent `AppShell` + idle data prefetch + smooth route enter solve the perceived hitch without duplicate `#main-content` IDs or hidden-drawer lifecycle bugs).
- CSS/React View Transitions API (`document.startViewTransition` / `<ViewTransition>`): Gemini Web App itself does not use View Transitions API; pure CSS compositor transitions work identically across Chromium, Safari/iOS, and Firefox.
- Persisting TanStack Query cache, `pondStore`, or `currentUser` to `localStorage`/`IndexedDB` (`src/pwa.ts` invariant intact).
- Speculative cross-customer API prefetching on `/shop` (keeps backend load safe; `/shop` retains existing chunk preload).
- Importing the `motion` npm package in `src/ui/` or entry chunks (keeps `npm run size` under `250 KB` gzip).
- Any changes under `firmware/`, `thingsboard/`, or `notify/`.
- Changing `readNumber(v, fault)` masking, `linkLost` timing, or `HomeRedirect` `userSettings` wait.

## Design

### 1. Persistent `AppShell` & Route Grouping

Currently `PageFrame`, `DetailFrame`, `FormFrame`, and `SettingsFrame` (`src/app/frames.tsx`) each render their own `<AppShell>`, unmounting and remounting the entire navigation chrome on every navigation.

#### 1.1 Route Topology (`src/app/routes.tsx`, `src/app/shells/ShopF.tsx`)
- Keep `/start` (`StartScreen`, renders `.onb-shell`) and `/graph/full` (`GraphFullScreen`, renders `.gfull`) directly under `<CustomerF />` with **no** persistent `AppShell`.
- Wrap all other customer routes (`/pond`, `/pond/:pondId/*`, `/graph`, `/alerts*`, `/settings*`) inside a new layout route `<PersistentShellLayout />` under `<CustomerF />`.
- On `/shop*`, place `<PersistentShellLayout />` in `routes.tsx` directly inside `<LazyRequireShop />` (so `RequireShop` redirects run before mounting chrome), and replace the raw `<Suspense>` fallback in `ShopFReady` (`src/app/shells/ShopF.tsx`) with `<DelayedFallback delayMs={180}>` (exported from `src/app/AppStatus.tsx` or a shared module to avoid circular imports between `routes.tsx` and `ShopF.tsx`).
- Place `<Suspense fallback={delayedPaneLoading}>` **inside** `PersistentShellLayout`'s `<Outlet />` slot so lazy route suspension never replaces the persistent navigation bars.

#### 1.2 Chrome Registration Slot (`src/app/shells/ShellChromeContext.tsx`, `src/app/frames.tsx`)
- Add a tiny context module providing:
  - `PersistentShellLayout`: reads `useShell()` (`kind`, `tabs`, `role`, `navHeader`, `navSections`, `navFooter`, `railPonds`, `search`), holds the active frame's chrome metadata in React state, and renders one persistent `<AppShell {...shell} {...chrome}>` around `<RouteMotionStage><Outlet /></RouteMotionStage>`.
  - `useRegisterShellChrome(chrome)`: called by `PageFrame`, `DetailFrame`, `FormFrame`, and `SettingsFrame` when a persistent host exists.
- **Preventing render loops and stale closures:**
  - Store callback props (`onBack`, `onTitle`, `bell.onClick`, `account.onClick`, `crumbs[i].onClick`) in a `handlersRef` kept current on every render; pass stable wrapper functions to `<AppShell>` that invoke `handlersRef.current`.
  - Compare scalar/structural chrome fields (`title`, `subtitle`, `form`, `Boolean(onBack)`, `Boolean(onTitle)`, `bell?.count`, `bell?.expanded`, `bell?.anchor`, `account?.name`, `crumbs` texts + `Boolean(c.onClick)`) in `useLayoutEffect` and bail out (`return prev`) when unchanged.
  - Track an owner token (`Symbol` per frame instance) so an unmounting frame only resets chrome if it is still the active owner — prevents a departing page's cleanup from wiping an arriving page's header.
- **Standalone unit-test compatibility:**
  - When no `PersistentShellLayout` ancestor is present (e.g. isolated unit tests rendering `<PageFrame>` inside `<ShellProvider>`), frames fall back to rendering `<AppShell {...shell} {...chrome}>` inline exactly as before.
- **Scroll management & layout stability:**
  - Add `scrollbar-gutter: stable` on `.f .shmain` in `src/styles/f/shell.css`.
  - In `PersistentShellLayout`, reset `.shmain.scrollTop = 0` when navigating to a different primary screen (skip resetting when only query params change, or on desktop when opening/closing a `DetailHost` child route in a `Drawer` over `/pond/:pondId`, `/alerts`, or `/alerts/rules`).
- **GPU-composited `BottomNav .pill`:**
  - Replace the `left` transition on `.f .pill` (`src/styles/f/shell.css`) with a GPU-composited `transform` using pure `100%` self-width (reliable across Chromium, Safari/iOS, and Firefox):
    - `.f .pill` becomes a single slot-wide track: `position: absolute; top: .5rem; left: .375rem; width: calc((100% - .75rem) / var(--n, 4)); height: 2rem; transform: translateX(calc(var(--i, 0) * 100%)); transition: transform calc(var(--m) * .32s) cubic-bezier(.2, 0, 0, 1); pointer-events: none;`.
    - `.f .pill::before` draws the centred capsule (`content: ""; display: block; width: min(3.625rem, 100%); height: 100%; margin: 0 auto; border-radius: 1rem; background: var(--primary-soft);`) — no DOM structure change in `BottomNav.tsx`.
    - Preserve `hidden={index < 0}`.
- **No duplicate `onIntent` wiring loss:** `AppShell` keeps `useTransition` around `navigate(t.to)`, the `150 ms` `.nav-progress` bar, `onIntent` route chunk preload, and adds `onIntent` data prefetch (Section 3).

---

### 2. M3-Style Motion Tokens & Enter/Exit Choreography

#### 2.1 New Motion Tokens (`src/styles/tokens.ts` → regenerate `src/styles/f/tokens.css`)
Keep existing `fast`, `base`, `move`, and `panel` untouched. Add 4 new entries to `F_SCALE.motion` (approved by user in brainstorming):
- `enter`: `calc(var(--m) * .16s) cubic-bezier(.05, .7, .1, 1)` — fast-decelerate enter for menus, popovers, dialogs, route fades.
- `exit`: `calc(var(--m) * .11s) cubic-bezier(.3, 0, .8, .15)` — crisp-accelerate exit for menus, popovers, dialogs, toasts.
- `panel-exit`: `calc(var(--m) * .18s) cubic-bezier(.3, 0, .8, .15)` — `Sheet` / `Drawer` exit (faster than `.28s` open).
- `std`: `calc(var(--m) * .26s) cubic-bezier(.2, 0, 0, 1)` — M3 standard easing for sliding indicators and state shifts.

Regenerate `src/styles/f/tokens.css` only via `UPDATE_TOKENS=1 npx vitest run src/styles/fTokens.test.ts` (never hand-edit `tokens.css`).

#### 2.2 Route Content Transitions (`RouteMotionStage` in `src/app/shells/ShellChromeContext.tsx`, `src/styles/f/shell.css`)
Classify each `pathname` change using `useLocation().pathname`, `useNavigationType()`, and `useLayout()`:
- Compute a `stageKey` for the main page:
  - **Desktop (`layout !== 'phone'`):** strip `DetailHost` drawer child suffixes so opening/closing a Drawer over `/pond/:pondId` (e.g. `/water/*`, `/pump`, `/working/*`, `/cooling`, `/wash`, `/power`), `/alerts/:alarmId`, or `/alerts/rules/*` keeps `stageKey` constant and **never** re-animates the background page.
  - **Phone (`layout === 'phone'`):** include full `pathname` so drilling into sub-pages animates as a push/pop.
- Choose animation class when `stageKey` changes (skip animation on initial mount):
  - `rm-tab`: different top-level section (e.g. `/pond` ↔ `/graph` ↔ `/alerts` ↔ `/settings`), or switching ponds `/pond/:a` ↔ `/pond/:b` → fade-in + `translateY(6px) → 0` over `calc(var(--m) * .2s) cubic-bezier(.05, .7, .1, 1)`.
  - `rm-push`: same top-level section on phone, deeper path depth and `navigationType === 'PUSH'` → fade-in + `translateX(16px) → 0` over `calc(var(--m) * .22s) cubic-bezier(.05, .7, .1, 1)`.
  - `rm-pop`: same top-level section on phone, shallower path depth or `navigationType === 'POP'` → fade-in + `translateX(-12px) → 0` over `calc(var(--m) * .18s) cubic-bezier(.05, .7, .1, 1)`.
- Use `transform` and `opacity` only (no `filter`, no layout props). Under `--m: 0`, keyframes end instantly with zero visual shift.

#### 2.3 Overlay Exit Presence Hook (`src/ui/usePresence.ts`)
A small (~35 lines) pure presentation hook returning `{ mounted: boolean; closing: boolean }`:
- When `open` transitions `true → false`:
  - Check whether motion is disabled: `prefers-reduced-motion: reduce`, enclosing `.f[data-motion="off"]` (or passed `motionOff`), or missing animation runtime (`typeof Element === 'undefined' || typeof Element.prototype.getAnimations !== 'function'`, which handles `jsdom` cleanly so existing overlay tests asserting synchronous unmount on `open={false}` continue passing untouched).
  - If motion is disabled/unavailable → unmount immediately (`mounted: false, closing: false`).
  - Otherwise keep `mounted: true, closing: true` for `exitMs` (via `setTimeout` safety timer, cleared if `open` flips back to `true` or on unmount), then set `mounted: false, closing: false`.
- **Interaction safety during exit:** when `closing === true`, overlays set `data-closing=""` (`pointer-events: none`) and **immediately disable** `useFocusTrap(ref, !closing, ...)` and `useScrollLock(!closing)` so the user never waits 110–180 ms before tapping or scrolling the page behind it.
- Note for `aria-hidden` / `role="dialog"`: while `closing === true`, keep `aria-hidden="true"` and drop `aria-modal="true"` (or rely on `pointer-events: none` + inert focus) so screen readers immediately know the dialog is dismissed.
- Apply `usePresence` + exit CSS keyframes (`src/styles/f/overlay.css`) to:
  - **`Sheet`** (`src/ui/Sheet.tsx`): phone `f-up` enter / `f-down` exit (`panel-exit`, `180ms`); desktop `f-dlg` enter / `f-dlg-out` exit (`exit`, `110ms`).
  - **`Drawer`** (`src/ui/Drawer.tsx`): `f-drw` enter / `f-drw-out` exit (`panel-exit`, `180ms`).
  - **`Dialog`** (`src/ui/Dialog.tsx`): `f-pop` enter / `f-pop-out` exit (`exit`, `110ms`).
  - **`Popover`** (`src/ui/Popover.tsx`): `f-pop` (`scale(0.92) → 1`) enter (`enter`, `160ms`) / `f-pop-out` exit (`exit`, `110ms`).
  - Scrims (`.sheetbg`, `.modalbg`, `.drwbg`): `f-fade` enter (`base`) / `f-fade-out` exit (`exit`, `110ms` or `panel-exit` `180ms` matching its panel).
- **Retain last content safely during exit:** `Sheet`, `Drawer`, `Dialog`, and `Popover` keep their body mounted while `usePresence` reports `mounted === true`. For desktop `DetailHost` (`src/app/frames.tsx`), call `usePresence(Boolean(outlet), 180)` alongside a `lastOutletRef` (updating the ref when `outlet` is non-null and clearing it once `!presence.mounted`) so closing a route-driven Drawer slides the outgoing panel out cleanly instead of unmounting it immediately; phone behavior is unchanged.

#### 2.4 `Toast`, `Tabs`, Shimmer & Tactile Feedback
- **`Toast`** (`src/ui/Toast.tsx`, `src/styles/f/status.css`):
  - Enter animation: `f-toast-in` (`opacity: 0; translateY(-10px) scale(.97)` → `none`, `var(--t-enter)`).
  - Exit animation: `f-toast-out` (`opacity: 1` → `0; translateY(-8px) scale(.98)`, `var(--t-exit)`), triggered on auto-dismiss (`LEAVE_MS`), manual close `×`, or action click. When `max === 1` on phone and a new toast arrives, replace the old toast immediately so two toasts never overlap; when motion is off or `getAnimations` is unavailable, remove immediately.
- **`Tabs`** (`src/ui/Tabs.tsx`, `src/styles/f/controls.css`):
  - Render `<span className="tind" aria-hidden="true" />` inside `.tabs` (works for both equal-width phone tabs and variable-width desktop tabs).
  - Measure active button `offsetLeft` and `offsetWidth` in `useLayoutEffect` (plus `ResizeObserver` when available) and set `--tx` / `--tw` (`px`). Only add `data-ready=""` after the first non-zero measurement so initial mount never slides from `0px` (matching Gemini's `.is-initialized`). Animate `transform` + `width` with `var(--t-std)`.
  - Keep `.tabs button[aria-selected="true"]::before` only when `.tabs:not([data-ready])` so `jsdom` / pre-measure frames always show the active underline with zero flash.
- **Shimmer (`src/styles/f/status.css`):**
  - Update `.f .skel` gradient angle to `-65deg` with `background-size: 250% 100%` and smoother `2s linear infinite` sweep (matches Gemini's calm diagonal shimmer). Keep flat fill when `data-motion="off"` or `prefers-reduced-motion: reduce`.
- **Tactile Feedback (`src/styles/f/list.css`, `src/styles/f/controls.css`, `src/styles/f/shell.css`):**
  - Add `transition: background var(--t-fast)` on `.f .row.act`, `.f .opt`, `.f .dv2.act`, `.f .tr.act`, `.f .abtn`, `.f .ni`, `.f .ri`, `.f .tab`.
  - Keep hover states gated behind `@media (hover: hover)` and touch targets ≥ `44 px` on phone.

---

### 3. Smart Idle + Intent Data Prefetch

After a hard reload, TanStack Query's in-memory cache is empty, so even preloaded JS chunks trigger a `Skeleton` on the first visit to `/alerts` or `/graph`. This section pre-populates only the minimal, high-probability queries in memory.

#### 3.1 Shared Query-Option Builders (`src/pond/useGraphData.ts`)
Export two small pure builders so `useGraphData` and `dataPrefetch` share the exact same `queryKey`, `queryFn`, and `staleTime` (zero key duplication, invariant in `src/app/queryKeys.ts` preserved):
- `waterGraphQueryOptions(tb, pondId, range, kind, seriesKey, now?)`
- `runs24GraphQueryOptions(tb, pondId, now?)`

#### 3.2 `src/app/dataPrefetch.ts`
- **`export const PREFETCH_CLEARED_MAX_PONDS = 3`** (caps fan-out if a customer ever has many ponds).
- **`prefetchAlertsData(qc, tb, pondIds)`:**
  - Respects `shouldPreloadRoutes()` (`saveData !== true`).
  - For `pondIds.slice(0, PREFETCH_CLEARED_MAX_PONDS)`: calls `void qc.prefetchQuery({ queryKey: qk.alarmsCleared(id), queryFn: () => tb.clearedAlarms(id, Date.now() - HISTORY_DAYS * 86_400_000), staleTime: STALE_TIME.summary })`.
  - *(Note: active alarms `qk.alarms(id)` are already fetched on boot by `useUnackedCount()` in `CustomerF.tsx`.)*
- **`prefetchGraphData(qc, tb, pondId, tempKey?)`:**
  - Respects `shouldPreloadRoutes()`.
  - If `!pondId`, return.
  - Calls `void qc.prefetchQuery(waterGraphQueryOptions(tb, pondId, '24h', 'temp', tempKey || 'pt100_temp_c'))` and `void qc.prefetchQuery(runs24GraphQueryOptions(tb, pondId))` (`staleTime: STALE_TIME.history`).
- **`prefetchDataForPath(pathname, ctx)`:**
  - Dispatches `/alerts` → `prefetchAlertsData`, `/graph` → `prefetchGraphData`. Called from `AppShell` `onIntent` (hover/pointerdown/focus) via an optional `onIntentExtra` prop or `ShellChromeContext` callback from `CustomerF`.
- **Idle Trigger (inside `CustomerF` for `!staff` only, skipped on `/start`):**
  - Wait until `!pondsLoading && ponds.length > 0 && shouldPreloadRoutes()`.
  - Determine `activePondId = directPondId ?? ponds[0]?.id` and `tempKey = ponds.find(p => p.id === activePondId)?.view?.tempKey`.
  - Wait for idle (`requestIdleCallback(run, { timeout: 1500 })` or `setTimeout(run, 800)` fallback) so prefetch never competes with initial pond paint or WS handshake.
  - Cancel timer/idle callback on unmount.
  - Run once per pond/tempKey change (TanStack Query also deduplicates and skips fresh entries automatically).
  - Never show error UI on prefetch failure; `prefetchQuery` handles errors silently.
- **No `localStorage` / Service Worker caching:** telemetry remains strictly in memory (`src/pwa.ts` untouched).

---

## Edge Cases & Safety Checks

- **Routes without `AppShell` (`/start`, `/graph/full`):** live directly under `<CustomerF />`, sibling to `<PersistentShellLayout />`, so they never gain unwanted navigation chrome.
- **Desktop `DetailHost` drawer exit:** keeping the last `outlet` rendered only while `Drawer`'s `usePresence` is `closing` lets the Drawer slide out cleanly on close; if the user immediately opens another detail route before `180ms`, `open` flips back to `true`, cancelling exit cleanly.
- **Shop role guard (`/shop*`):** `RequireShop` still blocks non-staff and technicians from `ownerOnly` routes before rendering page content.
- **Unit tests mounting `<PageFrame>` directly:** fallback to inline `<AppShell>` avoids breaking existing frame tests across `src/screens/**`.
- **Motion off / `prefers-reduced-motion: reduce`:** all new tokens multiply by `--m`, `usePresence` unmounts immediately, `Tabs` indicator snaps with zero transition, shimmer renders flat fill.
- **Save-Data mode (`navigator.connection.saveData === true`):** both idle and intent data prefetch skip cleanly.
- **Bundle budget (`250 KB` gzip):** current baseline is `234.25 KB` (`15.75 KB` headroom). Adding `ShellChromeContext`, `usePresence`, `dataPrefetch`, and pure CSS rules is estimated at `~1.5–2.5 KB` gzip (zero new dependencies; `motion` not imported).
- **CSS & arch invariants:** all rules `.f`-scoped, zero `#hex`/`rgb`/`rgba`/`hsl` literals outside `tokens.css`, zero `!important`, `src/ui/` pure presentation (no data-layer imports), query keys only in `src/app/queryKeys.ts`, zero inline UI `<svg>` icons.

## Testing Strategy

1. **`src/app/shells/ShellChromeContext.test.tsx` (new):**
   - Verifies `<BottomNav>` DOM element identity (`===`) stays identical across tab switches (`/pond/p1` → `/graph` → `/alerts` → `/settings`).
   - Verifies `title`, `subtitle`, `form` (hides `BottomNav` on phone), `onBack`, and `crumbs` update properly and stale cleanup does not wipe a newly mounted frame's header.
   - Verifies `.shmain.scrollTop` resets to `0` on primary screen navigation and stays preserved on desktop Drawer open/close.
   - Verifies standalone `<PageFrame>` inside `<ShellProvider>` (without `PersistentShellLayout`) still renders `<AppShell>` inline.
2. **`src/ui/usePresence.test.tsx` (new):**
   - Verifies immediate unmount when reduced motion is preferred or `getAnimations` is unavailable.
   - Verifies exit delay holds `mounted: true, closing: true` when animation runtime is mocked, cancels cleanly if `open` re-opens mid-exit, and unmounts after `exitMs`.
3. **`src/ui/Tabs.test.tsx` (update/add):**
   - Verifies `.tind` is rendered and fallback active indicator works cleanly when unmeasured in `jsdom`, plus arrow-key roving stays intact.
4. **`src/app/dataPrefetch.test.ts` (new):**
   - Respects `saveData: true` (zero `prefetchQuery` calls).
   - Caps `alarmsCleared` prefetch to `PREFETCH_CLEARED_MAX_PONDS` (`3`).
   - Prefetches `24h` `temp` graph series and `runs24` using the exact `qk.*` keys shared with `useGraphData`.
   - Silently swallows rejected prefetch promises.
5. **Existing regression suites & Fast Gate:**
   - `npm run typecheck`
   - `npm run lint`
   - `npm run guard` (`arch.test.ts`, `fTokens.test.ts`, `css.test.ts`)
   - Targeted Vitest on `src/app/shells/`, `src/app/routes.test.tsx`, `src/app/dataPrefetch.test.ts`, `src/ui/usePresence.test.tsx`, `src/ui/Overlay*` / `Tabs` / `Toast` tests, `src/pond/useGraphData.test.ts`
   - `npm run build` + `npm run size` (confirm `< 250 KB` gzip)
   - Manual verification in `npm run dev:mock` (phone `390x844` + desktop `1440x900`, light & dark, plus reduced-motion check).
