# Gemini-Style Fluidity: Persistent Shell, M3 Motion & Idle Data Prefetch

Date: 2026-12-20
Status: Updated after `/grilling` (awaiting final confirmation before `writing-plans`)
Scope: `frontend-app/` only (Approach A). Zero new npm dependencies; `motion` package stays out of the entry bundle; zero `localStorage`/`IndexedDB` persistence of telemetry or `currentUser` (`sessionStorage` stores only graph UI preference strings `fp.range` and `fp.graphKind`).

## Goal

Bring `frontend-app/` to the calm, native-feeling fluidity observed on `https://gemini.google.com/app` (logged-out analysis, 2026-12-20):
1. **Stationary outer chrome:** `AppBar`, `BottomNav`, `SideNav`, `SideRail`, and `TopBar` stay mounted across route transitions so the `BottomNav .pill` indicator glides smoothly via GPU `transform`, `scrollbar-gutter: stable` eliminates horizontal shift, and per-route scroll positions restore naturally.
2. **Snappy asymmetric motion (M3-style, pure CSS + `--m`):** fast-decelerate enter, faster-accelerate exit across routes, sub-tabs, `Sheet`, `Drawer`, `Dialog`, `Popover`, `Toast`, `Tabs`, shimmer, and interactive rows/controls — all multiplied by `--m` so `data-motion="off"` and `prefers-reduced-motion: reduce` snap instantly to zero motion.
3. **Near-instant first visits after hard reload:** lightweight idle + intent TanStack Query data prefetching for customer `/alerts` (cleared history) and `/graph` (exact last-viewed `(kind, range)` UI preference) eliminates the first-visit `Skeleton` flash without persisting sensor data to disk.

## Non-Goals (Out of Scope)

- React `<Activity>` Keep-Alive hidden tabs (deferred; persistent `AppShell` + scroll memory + idle data prefetch + smooth transitions solve the perceived hitch without duplicate `#main-content` IDs or hidden-drawer lifecycle bugs).
- CSS/React View Transitions API (`document.startViewTransition` / `<ViewTransition>`): Gemini Web App itself does not use View Transitions API; pure CSS compositor transitions work identically across Chromium, Safari/iOS, and Firefox.
- `Sheet` live drag-follow on swipe-to-close (deferred; CSS `f-down` exit animation covers this round without touch/scroll conflict risk).
- Sliding/animating `BottomNav` height on `form` pages (instant show/hide avoids `.shmain` height reflow during push/pop).
- Persisting TanStack Query cache, `pondStore`, or `currentUser` to `localStorage`/`IndexedDB` (`src/pwa.ts` invariant intact).
- Speculative cross-customer API prefetching on `/shop` (keeps backend load safe; `/shop` retains existing chunk preload).
- Importing the `motion` npm package in `src/ui/` or entry chunks (keeps `npm run size` under `250 KB` gzip).
- Any changes under `firmware/`, `thingsboard/`, or `notify/`.
- Changing `readNumber(v, fault)` masking, `linkLost` timing, or `HomeRedirect` `userSettings` wait.

## Settled Decisions (from `/grilling`)

- **Scroll memory:** In-memory `Map<string, number>` keyed by `pathname` (cleared on reload/logout because it lives inside `PersistentShellLayout`). Restores scroll on tab switches and `POP` (back), resets to `0` on same-section drill-in `PUSH`, and leaves scroll untouched on desktop `DetailHost` drawer open/close.
- **Route transition style:** Tab switches use **pure fade-in** (`160ms`, no vertical shift, matching Gemini). Phone sub-page drill-in/back use directional **push/pop slides** (`16px` / `-12px` + fade).
- **Sub-tab transitions:** Pure fade-in (`160ms`, `--m`-scaled) inside `/alerts` (`tab`), `/graph` (`kind:range`), and desktop `SettingsShell` (`<SettingsPane>` card only — left `SettingsNav` stays stationary).
- **`BottomNav` on `form` pages:** Instant show/hide (zero height reflow).
- **Graph tab memory & prefetch:** Persist `kind` (`fp.graphKind`) alongside existing `range` (`fp.range`) in `sessionStorage` so returning to `/graph` keeps `ph`/`power` selected. Idle prefetch fetches **only** that exact `(savedKind, savedRange)` pair plus its corresponding runs query (same request count as before, zero cache miss on `ph`/`7d`/`30d`!).
- **`Sheet` swipe-to-close:** Threshold swipe + CSS `f-down` exit only (no drag-follow in this round).
- **Direct `<AppShell>` callers:** In addition to `src/app/frames.tsx`, three screens call `<AppShell>` directly — `src/screens/settings/SettingsShell.tsx`, `src/screens/shop/AddPondScreen.tsx`, and `src/screens/shop/ShopSettingsScreen.tsx`. All three must switch to `<ShellFrame>` so zero double sidebars or double TopBars occur.

## Design

### 1. Persistent `AppShell` & Route Grouping

Currently `PageFrame`, `DetailFrame`, `FormFrame`, `SettingsFrame` (`src/app/frames.tsx`), `SettingsShell.tsx`, `AddPondScreen.tsx`, and `ShopSettingsScreen.tsx` each render their own `<AppShell>`, unmounting and remounting the entire navigation chrome on every navigation.

#### 1.1 Route Topology (`src/app/routes.tsx`, `src/app/shells/ShopF.tsx`, `src/app/DelayedFallback.tsx`)
- Extract `DelayedFallback` from `src/app/routes.tsx` into `src/app/DelayedFallback.tsx` (re-export from `routes.tsx` for existing test compatibility) so `routes.tsx`, `ShopF.tsx`, and `ShellChromeContext.tsx` avoid circular imports.
- Keep `/start` (`StartScreen`, renders `.onb-shell`) and `/graph/full` (`GraphFullScreen`, renders `.gfull`) directly under `<CustomerF />` with **no** persistent `AppShell`.
- Wrap all other customer routes (`/pond`, `/pond/:pondId/*`, `/graph`, `/alerts*`, `/settings*`) inside `<PersistentShellLayout />` under `<CustomerF />`.
- On `/shop*`, place `<PersistentShellLayout />` directly inside `<LazyRequireShop />` (so `RequireShop` redirects run before mounting chrome), and replace the raw `<Suspense>` fallback in `ShopFReady` (`src/app/shells/ShopF.tsx`) with `<DelayedFallback delayMs={180}>`.
- Place `<Suspense fallback={delayedPaneLoading}>` **inside** `PersistentShellLayout`'s `<Outlet />` slot so lazy route suspension never replaces the persistent navigation bars.

#### 1.2 Chrome Registration Slot (`src/app/shells/ShellChromeContext.tsx`, `src/app/frames.tsx`)
- Provide:
  - `PersistentShellLayout`: reads `useShell()` (`kind`, `tabs`, `role`, `navHeader`, `navSections`, `navFooter`, `railPonds`, `search`), holds the active frame's chrome metadata in React state, and renders one persistent `<AppShell {...shell} {...chrome}>` around `<RouteMotionStage><Suspense fallback={delayedPaneLoading}><Outlet /></Suspense></RouteMotionStage>`.
  - `useRegisterShellChrome(chrome)`: called by `PageFrame`, `DetailFrame`, `FormFrame`, `SettingsFrame`, and a new thin `<ShellFrame>` helper when a persistent host exists.
  - `<ShellFrame>`: used by `SettingsShell.tsx`, `AddPondScreen.tsx`, and `ShopSettingsScreen.tsx` (replaces direct `<AppShell {...shell} ...>` calls) — registers chrome into `PersistentShellLayout` when present, or renders `<AppShell>` inline in standalone tests.
- **Preventing render loops and stale closures:**
  - Store callback props (`onBack`, `onTitle`, `bell.onClick`, `account.onClick`, `crumbs[i].onClick`) in a `handlersRef` kept current on every render; pass stable wrapper functions to `<AppShell>` that invoke `handlersRef.current`.
  - Compare scalar/structural chrome fields (`title`, `subtitle`, `form`, `Boolean(onBack)`, `Boolean(onTitle)`, `bell?.count`, `bell?.expanded`, `bell?.anchor`, `account?.name`, `crumbs` texts + `Boolean(c.onClick)`) in `useLayoutEffect` and bail out (`return prev`) when unchanged.
  - Track an owner token (`Symbol` per frame instance) so an unmounting frame only resets chrome if it is still the active owner.
- **Standalone unit-test compatibility:**
  - When no `PersistentShellLayout` ancestor is present, all frames fall back to rendering `<AppShell {...shell} {...chrome}>` inline exactly as before.
- **Per-route Scroll Memory & Layout Stability:**
  - Add `scrollbar-gutter: stable` on `.f .shmain` in `src/styles/f/shell.css`.
  - Keep a `scrollMapRef = useRef(new Map<string, number>())` inside `PersistentShellLayout` (automatically cleared on logout/unmount/reload).
  - Save `mainEl.scrollTop` continuously on `scroll` (passive listener) or immediately before route change keyed by the outgoing `pathname`.
  - On `pathname` change (run inside `useLayoutEffect` before paint):
    - **Desktop `DetailHost` drawer open/close** (same parent screen key): leave `scrollTop` untouched.
    - **Same top-level section, deeper path, `navigationType === 'PUSH'` (drill-in sub-page):** set `mainEl.scrollTop = 0`.
    - **Tab switch (different top-level section) or `navigationType === 'POP'` (back) or pond switch:** restore `scrollMapRef.current.get(pathname) ?? 0`.
  - Also ignore query-string-only changes (`?k=ph` / `?r=7d`) so switching `Segmented` tabs doesn't unexpectedly reset scroll.
- **`BottomNav` on `form` pages:** instant mount/unmount when `form` toggles on phone (no height animation, zero `.shmain` reflow).
- **GPU-composited `BottomNav .pill`:**
  - Replace the `left` transition on `.f .pill` (`src/styles/f/shell.css`) with a GPU-composited `transform` using pure `100%` self-width (reliable across Chromium, Safari/iOS, and Firefox):
    - `.f .pill` becomes a single slot-wide track: `position: absolute; top: .5rem; left: .375rem; width: calc((100% - .75rem) / var(--n, 4)); height: 2rem; transform: translateX(calc(var(--i, 0) * 100%)); transition: transform calc(var(--m) * .32s) cubic-bezier(.2, 0, 0, 1); pointer-events: none;`.
    - `.f .pill::before` draws the centred capsule (`content: ""; display: block; width: min(3.625rem, 100%); height: 100%; margin: 0 auto; border-radius: 1rem; background: var(--primary-soft);`) — no DOM structure change in `BottomNav.tsx`.
    - Preserve `hidden={index < 0}`.
- **Keep existing `AppShell` behavior:** `useTransition` around `navigate(t.to)`, `150 ms` `.nav-progress` bar, `onIntent` route chunk preload, and wire optional `onIntentData` callback from `ShellContext` / `CustomerF` for intent data prefetch (Section 3).

---

### 2. M3-Style Motion Tokens & Enter/Exit Choreography

#### 2.1 New Motion Tokens (`src/styles/tokens.ts` → regenerate `src/styles/f/tokens.css`)
Keep existing `fast`, `base`, `move`, and `panel` untouched. Add 4 new entries to `F_SCALE.motion` (user-approved):
- `enter`: `calc(var(--m) * .16s) cubic-bezier(.05, .7, .1, 1)` — fast-decelerate enter for menus, popovers, dialogs, route & sub-tab fades.
- `exit`: `calc(var(--m) * .11s) cubic-bezier(.3, 0, .8, .15)` — crisp-accelerate exit for menus, popovers, dialogs, toasts.
- `panel-exit`: `calc(var(--m) * .18s) cubic-bezier(.3, 0, .8, .15)` — `Sheet` / `Drawer` exit (faster than `.28s` open).
- `std`: `calc(var(--m) * .26s) cubic-bezier(.2, 0, 0, 1)` — M3 standard easing for sliding indicators and state shifts.

Regenerate `src/styles/f/tokens.css` only via `UPDATE_TOKENS=1 npx vitest run src/styles/fTokens.test.ts` (PowerShell: `$env:UPDATE_TOKENS='1'; npx vitest run src/styles/fTokens.test.ts`). Never hand-edit `tokens.css`.

#### 2.2 Route & Sub-Tab Content Transitions (`RouteMotionStage`, `src/styles/f/shell.css`)
Classify each `pathname` change using `useLocation().pathname`, `useNavigationType()`, and `useLayout()`:
- Compute `stageKey`:
  - **Desktop (`layout !== 'phone'`):** strip `DetailHost` drawer child suffixes (`/pond/:id/...`, `/alerts/:alarmId`, `/alerts/rules/*`) so opening/closing a Drawer keeps `stageKey` constant and **never** re-animates the background page.
  - **Phone (`layout === 'phone'`):** include full `pathname` so drilling into sub-pages animates as push/pop.
  - **Desktop `/settings/*`:** strip the child settings leaf from `stageKey` in `RouteMotionStage` so `SettingsLayout`'s left `SettingsNav` stays stationary; apply `.rm-fade` (`key={pathname}`) strictly to `<SettingsPane>` content inside `SettingsShell.tsx`.
- Animation classes on `RouteMotionStage` (skip animation on initial mount):
  - `rm-fade` (tab switch / pond switch / sub-tabs): **pure fade-in** (`opacity: 0 → 1`) over `var(--t-enter)` (`160ms cubic-bezier(.05, .7, .1, 1)`). Zero vertical movement.
  - `rm-push` (same top-level section on phone, deeper path depth, `navigationType === 'PUSH'`): `opacity: 0 → 1` + `translateX(16px → 0)` over `calc(var(--m) * .22s) cubic-bezier(.05, .7, .1, 1)`.
  - `rm-pop` (same top-level section on phone, shallower path depth or `navigationType === 'POP'`): `opacity: 0 → 1` + `translateX(-12px → 0)` over `calc(var(--m) * .18s) cubic-bezier(.05, .7, .1, 1)`.
- **Sub-tab fade-in (using the same `.f .rm-fade` class):**
  - `AlertsScreen.tsx`: wrap tab body in `<div key={tab} className="rm-fade">` (skip initial mount animation if desired, or keep gentle `160ms` fade when switching `tab`).
  - `GraphScreen.tsx`: wrap metric/range body in `<div key={`${kind}:${range}`} className="rm-fade">` (preserve layout height smoothly).
  - `SettingsShell.tsx` (desktop): wrap `<Outlet />` inside `<SettingsPane>` in `<div key={pathname} className="rm-fade">`.
- Use `transform` and `opacity` only (no `filter`, no layout props). Under `--m: 0`, keyframes finish immediately with zero visual shift.

#### 2.3 Overlay Exit Presence Hook (`src/ui/usePresence.ts`)
A small (~35 lines) pure presentation hook returning `{ mounted: boolean; closing: boolean }`:
- When `open` transitions `true → false`:
  - Check whether motion is disabled: `prefers-reduced-motion: reduce`, enclosing `.f[data-motion="off"]`, or missing animation runtime (`typeof Element === 'undefined' || typeof Element.prototype.getAnimations !== 'function'`, keeping `jsdom` overlay tests that assert synchronous unmount on `open={false}` green without artificial timer boilerplate).
  - If motion is disabled/unavailable → unmount immediately (`mounted: false, closing: false`).
  - Otherwise keep `mounted: true, closing: true` for `exitMs` (via `setTimeout` safety timer, cleared if `open` flips back to `true` or on unmount), then set `mounted: false, closing: false`.
- **Interaction & a11y safety during exit:** when `closing === true`, overlays set `data-closing=""` (`pointer-events: none`), `aria-hidden="true"`, drop `aria-modal`, and immediately pass `!closing` to `useFocusTrap(ref, !closing, ...)` and `useScrollLock(!closing)` so focus returns and the page behind is interactive immediately without waiting 110–180 ms.
- Apply `usePresence` + exit CSS keyframes (`src/styles/f/overlay.css`) to:
  - **`Sheet`** (`src/ui/Sheet.tsx`): phone `f-up` enter / `f-down` exit (`panel-exit`, `180ms`); desktop `f-dlg` enter / `f-dlg-out` exit (`exit`, `110ms`). No live drag-follow in this round.
  - **`Drawer`** (`src/ui/Drawer.tsx`): `f-drw` enter / `f-drw-out` exit (`panel-exit`, `180ms`).
  - **`Dialog`** (`src/ui/Dialog.tsx`): `f-pop` enter / `f-pop-out` exit (`exit`, `110ms`).
  - **`Popover`** (`src/ui/Popover.tsx`): `f-pop` (`scale(0.92) → 1`) enter (`enter`, `160ms`) / `f-pop-out` exit (`exit`, `110ms`).
  - Scrims (`.sheetbg`, `.modalbg`, `.drwbg`): `f-fade` enter (`base`) / `f-fade-out` exit (`exit` `110ms` or `panel-exit` `180ms` matching panel).
- **Desktop `DetailHost` drawer exit (`src/app/frames.tsx`):** call `usePresence(Boolean(outlet), 180)` alongside `lastOutletRef` (updated when `outlet` is non-null, cleared once `!presence.mounted`) so closing a route-driven Drawer slides the outgoing panel out smoothly instead of snapping away; phone behavior is unchanged.

#### 2.4 `Toast`, `Tabs`, Shimmer & Tactile Feedback
- **`Toast`** (`src/ui/Toast.tsx`, `src/styles/f/status.css`):
  - Enter animation: `f-toast-in` (`opacity: 0; translateY(-10px) scale(.97)` → `none`, `var(--t-enter)`).
  - Exit animation: `f-toast-out` (`opacity: 1` → `0; translateY(-8px) scale(.98)`, `var(--t-exit)`), triggered on auto-dismiss (`LEAVE_MS`), manual close `×`, or action click. When `max === 1` on phone and a new toast arrives, replace the old toast immediately so two toasts never overlap; when motion is off or `getAnimations` is unavailable, remove immediately.
- **`Tabs`** (`src/ui/Tabs.tsx`, `src/styles/f/controls.css`):
  - Render `<span className="tind" aria-hidden="true" />` inside `.tabs` (supports both equal-width phone tabs and variable-width desktop tabs).
  - Measure active button `offsetLeft` and `offsetWidth` in `useLayoutEffect` (plus `ResizeObserver` when available) and set `--tx` / `--tw` (`px`). Only set `data-ready=""` after the first non-zero measurement so initial mount never slides from `0px` (matching Gemini's `.is-initialized`). Animate `transform` and `width` with `var(--t-std)`.
  - Keep `.tabs:not([data-ready]) button[aria-selected="true"]::before` as the fallback underline so `jsdom` / pre-measure frames always show the active indicator cleanly.
- **Shimmer (`src/styles/f/status.css`):**
  - Update `.f .skel` gradient angle to `-65deg` with `background-size: 250% 100%` and smoother `2s linear infinite` sweep (matching Gemini's calm diagonal shimmer). Keep flat fill when `data-motion="off"` or `prefers-reduced-motion: reduce`.
- **Tactile Feedback (`src/styles/f/list.css`, `src/styles/f/controls.css`, `src/styles/f/shell.css`):**
  - Add `transition: background var(--t-fast)` on `.f .row.act`, `.f .opt`, `.f .dv2.act`, `.f .tr.act`, `.f .abtn`, `.f .ni`, `.f .ri`, `.f .tab`.
  - Keep hover states gated behind `@media (hover: hover)` and touch targets ≥ `44 px` on phone.

---

### 3. Graph UI Preference Memory & Smart Idle/Intent Data Prefetch

#### 3.1 Persist Graph `kind` Alongside `range` (`src/screens/graph/graphHelpers.ts`, `GraphScreen.tsx`, `GraphFullScreen.tsx`)
- Add `KIND_KEY = 'fp.graphKind'`, `parseKindOrNull(raw: string | null): GraphKind | null`, `savedKind(): GraphKind` (defaults to `'temp'`), `saveKind(kind: GraphKind): void`, and `resolveKind(param: string | null): GraphKind` (uses explicit query param if valid, else `savedKind()`).
- In `GraphScreen.tsx`:
  - Resolve `kind = resolveKind(searchParams.get('k'))`.
  - Call `saveKind(next)` inside `pickKind(next)`.
  - *(Note: explicit URLs like `?k=power` from `/graph/power` still override `savedKind()` cleanly.)*
- In `GraphFullScreen.tsx`: use `resolveKind(searchParams.get('k'))` for consistency.
- Stores only UI preference strings (`'temp' | 'ph' | 'power'`, `'24h' | '7d' | '30d'`) in `sessionStorage` inside `try/catch` — zero sensor telemetry persisted.

#### 3.2 Shared Query-Option Builders (`src/pond/useGraphData.ts`)
Export pure query-option builders so `useGraphData` and `dataPrefetch` share the exact same `queryKey`, `queryFn`, `staleTime`, and `refetchInterval`:
- `waterGraphQueryOptions(tb, pondId, range, kind, seriesKey, now?)`
- `powerGraphQueryOptions(tb, pondId, range, now?)`
- `powerLinesGraphQueryOptions(tb, pondId, range, now?)`
- `runs24GraphQueryOptions(tb, pondId, now?)`
- `runsDailyGraphQueryOptions(tb, pondId, range, now?)`

#### 3.3 `src/app/dataPrefetch.ts`
- **`export const PREFETCH_CLEARED_MAX_PONDS = 3`** (caps fan-out if a customer ever has many ponds).
- **`prefetchAlertsData(qc, tb, pondIds)`:**
  - Respects `shouldPreloadRoutes()` (`saveData !== true`).
  - For `pondIds.slice(0, PREFETCH_CLEARED_MAX_PONDS)`: calls `void qc.prefetchQuery({ queryKey: qk.alarmsCleared(id), queryFn: () => tb.clearedAlarms(id, Date.now() - HISTORY_DAYS * 86_400_000), staleTime: STALE_TIME.summary })`.
  - *(Active alarms `qk.alarms(id)` are already fetched on boot by `useUnackedCount()` in `CustomerF.tsx`.)*
- **`prefetchGraphData(qc, tb, pondId, opts?: { kind?: GraphKind; range?: RangeId; tempKey?: string })`:**
  - Respects `shouldPreloadRoutes()`.
  - If `!pondId`, return.
  - Defaults `kind = savedKind()`, `range = savedRange()`.
  - Prefetches the exact active series (`waterGraphQueryOptions` for `'temp' | 'ph'`, or `powerGraphQueryOptions` + `powerLinesGraphQueryOptions` for `'power'`) plus runs (`runs24GraphQueryOptions` for `'24h'`, else `runsDailyGraphQueryOptions`).
- **`prefetchDataForPath(pathname, ctx)`:**
  - Dispatches `/alerts` → `prefetchAlertsData`, `/graph` → `prefetchGraphData`. Wired from `CustomerF` through `ShellContext`'s optional `onIntentData?: (path: string) => void` into `AppShell`'s `onIntent` handler (`BottomNav` / `SideNav` stay pure presentation).
- **Idle Trigger (inside `CustomerF` for `!staff` only, skipped on `/start`):**
  - Wait until `!pondsLoading && ponds.length > 0 && shouldPreloadRoutes()`.
  - Determine `activePondId = directPondId ?? ponds[0]?.id` and `tempKey = ponds.find(p => p.id === activePondId)?.view?.tempKey`.
  - Wait for idle (`requestIdleCallback(run, { timeout: 1500 })` or `setTimeout(run, 800)` fallback) so prefetch never competes with initial pond paint or WS handshake.
  - Prefetch `alarmsCleared` (≤3 ponds) and `prefetchGraphData(qc, tb, activePondId, { kind: savedKind(), range: savedRange(), tempKey })`.
  - Cancel timer/idle callback on unmount.
  - Never show error UI on prefetch failure; `prefetchQuery` ignores errors silently.
- **No `localStorage` / Service Worker caching:** telemetry remains strictly in memory (`src/pwa.ts` untouched).

---

## Edge Cases & Safety Checks

- **Routes without `AppShell` (`/start`, `/graph/full`):** live directly under `<CustomerF />`, sibling to `<PersistentShellLayout />`, so they never gain unwanted navigation chrome.
- **Direct `<AppShell>` callers (`SettingsShell`, `AddPondScreen`, `ShopSettingsScreen`):** converted to `<ShellFrame>` so no double sidebars/TopBars ever render.
- **Desktop `DetailHost` drawer exit:** keeping the last `outlet` rendered while `usePresence(Boolean(outlet), 180)` is closing lets the Drawer slide out cleanly; re-opening before `180ms` cancels exit cleanly.
- **Shop role guard (`/shop*`):** `LazyRequireShop` wraps `<PersistentShellLayout />`, so non-staff and technicians are redirected before mounting shop chrome.
- **Unit tests mounting frames directly:** fallback to inline `<AppShell>` keeps existing frame tests across `src/screens/**` green.
- **Motion off / `prefers-reduced-motion: reduce`:** all new tokens multiply by `--m`, `usePresence` unmounts immediately, `Tabs` indicator snaps with zero transition, shimmer renders flat fill.
- **Save-Data mode (`navigator.connection.saveData === true`):** both idle and intent data prefetch skip cleanly.
- **Explicit `/graph?k=temp` vs missing `/graph`:** `resolveKind` uses `parseKindOrNull`, so explicit URL query params always beat `savedKind()` while clicking the `กราฟ` tab restores the last-viewed metric.
- **Tab switch vs drill-in scroll restore:** switching top-level tabs restores saved `scrollTop` (even though React Router classifies tab clicks as `PUSH`), while drilling deeper within the same section resets `scrollTop` to `0`.
- **Bundle budget (`250 KB` gzip):** current baseline is `234.25 KB` (`15.75 KB` headroom). Expected delta is `~2–3 KB` gzip (zero new dependencies; `motion` not imported).
- **CSS & arch invariants:** all rules `.f`-scoped, zero `#hex`/`rgb`/`rgba`/`hsl` literals outside `tokens.css`, zero `!important`, `src/ui/` pure presentation, query keys only in `src/app/queryKeys.ts`, zero inline UI `<svg>` icons.

## Testing Strategy

1. **`src/app/shells/ShellChromeContext.test.tsx` (new):**
   - Verifies `<BottomNav>` DOM element identity (`===`) stays identical across tab switches (`/pond/p1` → `/graph` → `/alerts` → `/settings`).
   - Verifies `title`, `subtitle`, `form` (hides `BottomNav` on phone), `onBack`, and `crumbs` update properly, `<ShellFrame>` registers into persistent shell, and stale cleanup does not wipe a newly mounted frame's header.
   - Verifies scroll memory: restores on tab switch and `POP`, resets to `0` on same-section drill-in `PUSH`, preserves scroll on desktop Drawer open/close.
   - Verifies standalone `<PageFrame>` / `<ShellFrame>` inside `<ShellProvider>` (without `PersistentShellLayout`) still renders `<AppShell>` inline.
2. **`src/ui/usePresence.test.tsx` (new):**
   - Immediate unmount when reduced motion is preferred or `getAnimations` is unavailable.
   - Holds `mounted: true, closing: true` during `exitMs` when animation runtime is mocked, cancels cleanly on re-open mid-exit, unmounts after `exitMs`.
3. **`src/ui/controls.test.tsx` / `Tabs` test (update/add):**
   - Verifies `.tind` is rendered and fallback active indicator works cleanly when unmeasured in `jsdom`, plus arrow-key roving stays intact.
4. **`src/screens/graph/graphHelpers.test.ts` or `graph.test.tsx` (update/add):**
   - Verifies `savedKind` / `saveKind` / `resolveKind` persist metric in `sessionStorage`, default to `'temp'`, and let explicit `?k=...` win.
5. **`src/app/dataPrefetch.test.ts` (new):**
   - Respects `saveData: true` (zero `prefetchQuery` calls).
   - Caps `alarmsCleared` prefetch to `PREFETCH_CLEARED_MAX_PONDS` (`3`).
   - Prefetches the exact `(savedKind, savedRange)` pair (`temp`/`ph`/`power` × `24h`/`7d`/`30d`) and matching runs query using shared `qk.*` keys.
   - Silently swallows rejected prefetch promises.
6. **Existing regression suites & Fast Gate:**
   - `npm run typecheck`
   - `npm run lint`
   - `npm run guard` (`arch.test.ts`, `fTokens.test.ts`, `css.test.ts`)
   - Targeted Vitest on touched suites (`shells/`, `routes.test.tsx`, `dataPrefetch.test.ts`, `usePresence.test.tsx`, `overlays.test.tsx`, `controls.test.tsx`, `status.test.tsx`, `useGraphData.test.ts`, `graph`, `settings`, `shop`)
   - `npm run build` + `npm run size` (confirm `< 250 KB` gzip)
   - Manual verification in `npm run dev:mock` (phone `390x844` + desktop `1440x900`, light & dark, plus reduced-motion check).
