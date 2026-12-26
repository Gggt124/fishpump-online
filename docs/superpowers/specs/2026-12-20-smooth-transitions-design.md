# Smooth Transitions, WS Grace Timer, Ticker Isolation & Fast Boot

Date: 2026-12-20
Status: Draft (updated after `/grilling`, awaiting confirmation)
Scope: `frontend-app/` only (Set 1 + HTML App Shell & Parallel Boot). Zero `localStorage` persistence of sensor telemetry or `currentUser`; zero new dependencies; Keep-Alive `<Activity>` tabs are explicitly deferred to a separate follow-up if still needed.

## Goal

Eliminate remaining screen-switch jank, brief `กำลังโหลด…` flashes on route navigation, redundant history/WS churn when returning to the pond view, 1-second chart re-render overhead, and blank/white flashes on hard reload — while preserving:
- `src/pwa.ts` invariant: `/api` telemetry is never cached to disk / Service Worker.
- `src/arch.test.ts` layer boundaries: `src/ui/` stays pure presentation, Query keys live only in `src/app/queryKeys.ts`, `fetch`/`WebSocket` live only in `src/tb/` and `src/notify/client.ts`.
- Design-token invariant (`css.test.ts`, `fTokens.test.ts`): zero hardcoded colour literals in `src/ui/`, `src/screens/`, or `src/styles/f/*.css` outside `tokens.css`.
- Telemetry safety: `linkLost` (10 s without WS link) and `readNumber(v, fault)` masking are untouched.
- Bundle budget: `npm run size` initial entry JS remains under `250 KB` gzip.
- Onboarding safety: `HomeRedirect` still waits for `userSettings` before leaving `/` for new customer accounts.

## Non-Goals (Out of Scope)

- `<Activity>` Keep-Alive hidden tabs (deferred; requires solving duplicate `#main-content` IDs, `DetailHost` drawer lifecycle, and `vitest-axe`/E2E DOM queries).
- Persisting TanStack Query cache, `pondStore` snapshots, or `currentUser` to `localStorage`/`IndexedDB`.
- Skipping `userSettings` in `HomeRedirect` (avoids `/pond` → `/start` bounce for un-onboarded customers).
- Delaying `StateBody` API loading skeletons in `src/app/frames.tsx` (existing tests assert immediate `aria-busy`).

## Design

### 1. WebSocket Grace Timer (`frontend-app/src/pond/pondStore.ts`)

Override the previous immediate-close behaviour on `unsubscribe` so brief visits to Graph, Alerts, or Settings reuse the live WebSocket without dropping `linkUp` to `false` or redoing the handshake.

- **Constants:** `export const WS_GRACE_MS = 20_000` (20 s), `export const WS_GRACE_MAX = 2` (max concurrent ponds kept alive in grace state via LRU).
- **`PondEntry` fields:** add `graceTimer: ReturnType<typeof setTimeout> | null`, `graceAt: number | null`, and `linkDownAt: number | null`.
- **On `startSocket(tb, deviceId, entry)`:**
  - If `entry.stopWs` is already set, return.
  - Initialize `entry.linkDownAt = Date.now()` for the fresh socket (gives a newly opened socket its full 10 s connect window).
  - In the `onLink(up)` callback: when `up === true`, set `entry.linkDownAt = null`; when `up === false` and `entry.linkDownAt === null`, set `entry.linkDownAt = Date.now()`.
- **On `subscribePond(tb, deviceId, listener)`:**
  - If `entry.graceTimer !== null`: `clearTimeout(entry.graceTimer)`, set `entry.graceTimer = null`, and set `entry.graceAt = null`.
  - When `entry.refCount === 1` and `!entry.stopWs`: call `startSocket(tb, deviceId, entry)`. (If `entry.stopWs` is still open from the grace period, reuse it directly — `linkUp` and `linkDownAt` stay intact.)
- **On unsubscribe when `entry.refCount === 0`:**
  - Do **not** call `stopWs` immediately.
  - Clear any existing `graceTimer`, record `entry.graceAt = Date.now()`, then schedule `setTimeout` for `WS_GRACE_MS`.
  - Enforce `WS_GRACE_MAX` (LRU eviction): if more than `WS_GRACE_MAX` entries in the same `TbClient` map currently have `refCount === 0 && graceTimer !== null`, find the entry with the oldest `graceAt` and close it immediately (`clearTimeout`, `stopWs?.()`, `stopWs = null`, `linkUp = false`, `linkDownAt = null`, `graceTimer = null`, `graceAt = null`).
  - When a grace timer fires and `entry.refCount === 0`: clear `graceTimer`/`graceAt`, close `stopWs?.()`, set `entry.stopWs = null`, `entry.linkUp = false`, and `entry.linkDownAt = null`.
- **On `resetPondCache()`:**
  - Clear `entry.graceTimer` immediately, reset `graceAt`/`linkDownAt`, close `stopWs?.()` immediately, clear listeners, and wipe maps (logout and test `afterEach` never leak open sockets or pending timers).
- **On `usePond` (`linkLost` accuracy across grace period):**
  - Expose `linkDownAt` from `PondSnapshotState` / `getPondSnapshotState`.
  - When `!linkUp` and `deviceId` is non-empty: compute `elapsed = state.linkDownAt !== null ? Math.max(0, Date.now() - state.linkDownAt) : 0`; if `elapsed >= LINK_LOST_AFTER_MS`, set `linkLost = true` immediately, else schedule `setTimeout(() => setLinkLost(true), LINK_LOST_AFTER_MS - elapsed)`.
  - Result: if a socket genuinely dropped for ≥10 s during the 20 s grace window, returning to the pond immediately shows `"ค่าเก่า ยังไม่รู้สถานะตอนนี้"` instead of resetting a fresh 10 s delay.
- **On `usePond` pond switch (`d1` → `d2`):**
  - `d1` enters its 20 s grace window (subject to `WS_GRACE_MAX = 2`), while `d2` opens/reuses its own socket cleanly.
  - `d1`'s state never leaks into `d2` because `getPondSnapshotState(tb, deviceId)` reads by `deviceId`.

### 2. Direct Pond Tab Link (`frontend-app/src/app/shells/CustomerF.tsx`)

- Leave the `/pond` route (`PondIndex.tsx`) unchanged so direct visits to `/`, bookmarks, and initial sign-in still run danger-first pond selection (`choosePond`).
- In `CustomerF.tsx`, for customer sessions (`!staff`), read `usePonds().ponds` (shares the cached `qk.ponds(user?.id)` query — zero extra network requests) and `lastPond()`.
- When `lastPond()` matches an ID present in `ponds`, rewrite the `บ่อ` tab entry from `CUSTOMER_TABS` to:
  ```ts
  { ...t, to: `/pond/${saved}`, also: ['/pond'] }
  ```
- Existing `currentTab()` logic in `AppShell.tsx` (`pathname === to || pathname.startsWith(`${to}/`)` across `[t.to, ...(t.also ?? [])]`) continues matching `/pond`, `/pond/:saved`, and any other `/pond/:otherId` cleanly.
- Pressing the `บ่อ` tab always jumps straight into `lastPond` via `PondRoute` (even if another pond has a danger alarm — `AlertStrip` on the pond page already alerts the user without unexpectedly switching ponds away from what they were viewing). Initial `/` and `/pond` navigation keep danger-first selection.

### 3. History & Power `staleTime` Alignment

Add a centralized constant in `frontend-app/src/app/queryKeys.ts`:

```ts
export const STALE_TIME = {
  /** Structural data that rarely changes and is invalidated explicitly on mutations */
  static: 5 * 60_000,
  /** Summary and alarm data that already polls on a 30–60 s interval */
  summary: 30_000,
  /** Historical time-series and energy rollups that poll on a 1–5 min interval */
  history: 60_000,
} as const
```

Apply `staleTime: STALE_TIME.history` (instead of falling through to `App.tsx`'s global `10_000` default) to:
- `frontend-app/src/screens/pond/PondScreen.parts.tsx` → `TempChart` (`qk.history(pondId, key)`)
- `frontend-app/src/pond/useRuns.ts` → `useRuns` (`qk.today(pondId, 'runs24', 0)`)
- `frontend-app/src/pond/usePower.ts` → `hist` (`qk.today(pondId, 'energy', midnight)`) and `monthHist` (replaces inline `60_000`)
- `frontend-app/src/pond/useGraphData.ts` → replace existing inline `60_000` literals with `STALE_TIME.history` for single-source consistency.

### 4. Intent Prefetching & Faster Idle Preload

- **`frontend-app/src/app/routes.tsx`:**
  - Extract loaders for frequently entered secondary routes alongside the existing 4 main loaders (keeping lazy boundaries intact so initial bundle size stays flat):
    - Existing: `loadAlertsScreen`, `loadGraphScreen`, `loadSettingsShell`, `loadSettingsScreen`, `loadShopRoutes`.
    - Secondary map for intent prefetching: `/alerts/:id` (`AlertDetailScreen`), `/alerts/rules` (`RuleEditScreen`), `/alerts/telegram` (`TelegramLinkScreen`), `/graph/full` (`GraphFullScreen`), `/settings/*/safe` (`SafeRangeScreen`), `/settings/*/pump` (`PumpTimerScreen`), `/settings/*/wash` (`WashTimerScreen`), `/settings/*/guard` (`GuardScreen`), `/settings/*/wifi` (`WifiScreen`), `/settings/*/people` (`PeopleScreen`), `/settings/contact` (`ShopInfoScreen`), `/settings/phone` (`PhoneScreen`), `/settings/display` (`DisplayScreen`), `/settings/password` (`PasswordScreen`), `/settings/unit-price` (`UnitPriceScreen`).
  - Export `preloadRouteForPath(pathname: string): void`:
    - No-op when `!shouldPreloadRoutes()` (respects `navigator.connection?.saveData === true`).
    - Matches normalized pathname prefix/pattern and invokes the corresponding loader(s) with `.catch(() => {})`.
  - Shorten the idle preload fallback in `SignedInShell`:
    - `requestIdleCallback(run, { timeout: 600 })` (down from `2000`).
    - `setTimeout(run, 250)` fallback (down from `800`).
- **Pure UI intent hooks:**
  - `frontend-app/src/ui/BottomNav.tsx`: add optional `onIntent?: (key: string) => void`, called from `onPointerEnter`, `onPointerDown`, and `onFocus` on each tab button.
  - `frontend-app/src/ui/SideNav.tsx`: add optional `onIntent?: () => void` on `NavItemProps`, called from `onPointerEnter`, `onPointerDown`, and `onFocus` on each nav button.
  - `frontend-app/src/app/shells/AppShell.tsx`: pass `onIntent` callbacks calling `preloadRouteForPath(t.to)`. (No data-layer imports in `src/ui/`.)

### 5. `startTransition` Navigation & Delayed Route Fallback

- **`frontend-app/src/app/shells/AppShell.tsx`:**
  - Use React 19's `useTransition()` around `navigate(t.to)` inside `go(t)` (`startTransition(() => navigate(t.to))`).
  - Keep `aria-current` tied strictly to the actual URL (`currentTab(tabs, pathname)`).
  - Show a subtle thin top progress bar (`2–3px`, coloured with `var(--primary)`, token-only CSS under `.f`) only when `isPending` remains true for more than `150 ms` (avoids any flash on fast switches while giving clear feedback on slow 4G).
  - Result: when switching to a tab whose lazy chunk is still loading, React keeps the current screen visible and interactive instead of immediately tearing it down to show `กำลังโหลด…`.
- **`frontend-app/src/app/routes.tsx`:**
  - Add a tiny `DelayedFallback({ delayMs = 180, children })` component:
    - Starts hidden (`null`), schedules a timer for `delayMs`, renders `children` only if the lazy chunk has not resolved in time, and clears the timer on unmount.
  - Use `<DelayedFallback delayMs={180}>{paneLoading}</DelayedFallback>` as the default fallback in `lazyRoute(...)` and for `/graph/full` and `LazyShopF`.
  - Keep `Splash` fallbacks on `/login`, `/login/createPassword`, and `/login/resetPassword` unchanged.
  - Do **not** wrap `StateBody` in `src/app/frames.tsx`.

### 6. Isolate 1-Second Ticker Re-Renders (Non-Breaking)

Keep `live.now` (1 s tick) on `PondLive` so `WashCard`, `useWash`, `heroText`, `WifiScreen`, `BoardPanel`, and `ShopPondScreen` continue working with zero breaking changes, while eliminating per-second recomputation and SVG re-renders for minute-level widgets:

- Add a helper constant/expression `const clockMin = Math.floor(now / 60_000) * 60_000` (updates once per minute).
- **`frontend-app/src/screens/pond/PondScreen.tsx` & `PondScreen.parts.tsx`:**
  - Pass `clockMin` to `TempChartCard` and inside `PowerCardPond` (to `usePower(live.pondId, Math.floor(live.now / 60_000) * 60_000)`).
  - Quantize `now` inside `TempChart` as well (`const winNow = Math.floor(now / 60_000) * 60_000`) so `ShopPondScreen` also benefits automatically.
  - Wrap `TempChart` and `TempChartCard` in `React.memo` (effective because their inputs change once per minute or when `view.temp.range` / `view.tempKey` changes).
  - Do **not** wrap `TempCard`, `PhCard`, or `CoolCard` in `React.memo` in this change: `derivePond(snapshot, alarms, now, ...)` returns a fresh `view` object every second, so memoizing those cards would add boilerplate without preventing re-renders. (Also `PowerCardPond` reads `usePondLive()` directly; quantizing `now` stops `usePower` from recomputing `energyTodayWh` / `monthToDateEnergy` every second.)
- **`frontend-app/src/screens/pond/PondDesk.tsx`:**
  - Pass `clockMin` to `PowerWidget`, `ChartWidget`, and `RunsWidget` (stops `useGraphData` from rerunning `seriesStats`, `outOfRange`, `energyBars`, `computePowerPeak`, and `<LineChart>` every second).
  - Keep exact 1-second `now` for `OtherDevices` (wash countdown).
  - *(Note: `ChartWidget`, `PowerWidget`, and `RunsWidget` receive `view` only where needed; `RunsWidget` does not receive `view`, so wrapping `RunsWidget` in `React.memo` prevents per-second re-renders directly.)*

### 7. HTML App Shell & Parallel Boot

- **`frontend-app/index.html`:**
  - Add a tiny inline `<script>` inside `<head>` that sets `document.documentElement.dataset.bootTheme`:
    - If `window.location.pathname.startsWith('/login')`: force `'light'` (matches `routes.tsx`'s hardcoded `theme="light"` on login routes even when an expired session left `fp.display.theme = 'dark'` in `localStorage`).
    - Otherwise read `localStorage.getItem('fp.display')` inside `try/catch`, parse `theme` (`'dark' | 'light' | 'system'`, defaulting to `'light'`), resolve `'system'` via `matchMedia('(prefers-color-scheme: dark)').matches`, and set `'dark' | 'light'`.
  - Add minimal inline `<style>` scoped solely to `.boot-shell` and `html[data-boot-theme="dark"]` using the exact `page` token colours from `src/styles/tokens.ts` (`#FFFFFF` light, `#0E131C` dark) + centred subtle spinner inside `<div id="root">`.
  - Zero `#hex` additions in `src/styles/f/*.css`, `src/ui/`, or `src/screens/`.
  - React's `createRoot(...).render(...)` replaces `<div id="root">` contents on commit; remove `document.documentElement.dataset.bootTheme` inside a mount `useEffect` in `src/app/App.tsx` (after `FRoot`/initial tree commits) so there is zero white flash between boot shell and first React paint.
- **`frontend-app/src/main.tsx`:**
  - Parallel boot: before/alongside `createRoot(...).render(...)`, if `shouldPreloadRoutes()` is true, preload chunks only when `window.location.pathname` explicitly identifies the role side (so owners landing on `/` never download customer chunks):
    - If `pathname.startsWith('/shop')`: call `preloadRouteForPath('/shop')` (`shopRoutes`).
    - Else if `pathname` matches `/pond/`, `/graph`, `/alerts`, or `/settings` (prefix match): call `preloadRouteForPath('/graph')`, `preloadRouteForPath('/alerts')`, and `preloadRouteForPath('/settings')` in parallel with `tb.currentUser()`.
    - On `/` (root) or `/login*`: skip speculative cross-role preloading and wait for `tb.currentUser()` (then `SignedInShell`'s `preloadMainRoutes(role)` handles it).

## Edge Cases & Safety Checks

- **Logout during WS grace period:** `resetPondCache()` cancels `graceTimer` and calls `stopWs()` synchronously — zero cross-account sockets or stale telemetry.
- **Un-onboarded customer on `/`:** `HomeRedirect` still waits for `userSettings`; no bounce to `/pond` before `/start`.
- **Save-Data mode (`navigator.connection.saveData === true`):** both parallel boot preloading and `onIntent` / idle preloading are skipped cleanly.
- **Dark-mode hard reload:** `data-boot-theme="dark"` sets dark background before first paint; removed right after React mounts.
- **Corrupted `fp.display` JSON in `localStorage`:** inline `<head>` script wraps read/parse in `try/catch` and falls back to `'light'`.
- **Offline / slow chunk load:** `startTransition` keeps the previous screen visible; if a direct route load takes longer than `180 ms`, `DelayedFallback` displays `กำลังโหลด…`.
- **Shop staff previewing `/pond/:pondId?preview=1`:** `CustomerF.tsx` only rewrites the `บ่อ` tab link for `!staff`, leaving `SHOP_TABS` and `STAFF_TABS` untouched.
- **Initial bundle size:** no eager imports of lazy screens added to `routes.tsx`; only small loader maps, `DelayedFallback`, `onIntent` props, and `WS_GRACE_MS`. Expected delta is well under `2 KB` gzip (well within the `250 KB` budget from the current `233.35 KB`).

## Testing Strategy

1. **`src/pond/pondStore.test.ts`** (update + add):
   - Update immediate-unsubscribe expectations (`subscribers('d1') === 0`, `linkUp === false`) to assert socket stays open during `WS_GRACE_MS` and closes after `vi.advanceTimersByTime(WS_GRACE_MS)`.
   - Add test: re-subscribing before `WS_GRACE_MS` cancels the grace timer, avoids opening a second WS, and preserves `linkUp === true`.
   - Add test: LRU cap (`WS_GRACE_MAX = 2`) evicts the oldest grace socket immediately when a third pond enters grace.
   - Add test: `linkDownAt` records when the socket dropped so returning after ≥10 s reports `linkDownAt` elapsed accurately.
   - Add test: `resetPondCache()` cancels a pending grace timer and closes WS immediately.
2. **`src/pond/usePond.test.tsx`** (update + add):
   - Update pond-switch test (`d1` → `d2`) to verify `d2` subscribes cleanly while `d1` closes once `WS_GRACE_MS` elapses (or via `resetPondCache()`).
   - Add test: if `d1`'s socket drops for ≥10 s while unsubscribed within the grace window, remounting `usePond('d1')` immediately shows `"ค่าเก่า ยังไม่รู้สถานะตอนนี้"`.
3. **`src/app/routes.test.tsx`** (add):
   - `preloadRouteForPath` respects `saveData: true` and matches primary + secondary route prefixes safely without throwing.
   - `DelayedFallback` renders nothing initially and shows fallback only after `delayMs`.
4. **`src/app/shells/` or `src/screens/pond/route.test.tsx`** (add):
   - When `lastPond()` matches a loaded pond for a customer, the `บ่อ` nav tab links to `/pond/<lastPond>` and stays marked current on `/pond/<lastPond>`.
   - `BottomNav` / `SideNav` invoke `onIntent` on pointerenter / pointerdown / focus.
5. **Existing guard & regression tests:**
   - Run `npm run typecheck`, `npm run lint`, `npm run guard`, targeted Vitest on touched suites, `npm run build`, and `npm run size`.
   - Verify `TempChart`, `useRuns`, `usePower`, and `PondDesk` tests stay green after 1-minute `clockMin` quantization.
