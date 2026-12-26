# Screen-Switch Performance & In-Memory Caching

Date: 2026-12-20
Status: Draft (updated after `/grill-me`, awaiting final approval)
Scope: `frontend-app/` only (shared in-memory pond snapshot/WebSocket hub, TanStack Query `staleTime` tuning, single-pond redirect waterfall fix, and role-based idle route chunk preloading). Zero `localStorage` persistence of sensor telemetry; zero new dependencies.

## Goal

Eliminate loading flashes, duplicate WebSocket connections, and redundant REST requests when switching screens or opening the app, while preserving:
- `src/pwa.ts` invariant: `/api` telemetry is never cached to disk / Service Worker, so reopening the app never presents old readings as live.
- Telemetry safety: `linkLost` (10 s without WS link) still transitions to `ค่าเก่า ยังไม่รู้สถานะตอนนี้`, and `readNumber(v, fault)` masking is untouched.
- Existing `usePond.test.tsx` contract: switching a pond unsubscribes the old pond's WebSocket immediately once no consumer listens to it.
- Bundle budget: `npm run size` initial entry JS remains under `250 KB` gzip.

## Design

### 1. Shared In-Memory Pond Store (`frontend-app/src/pond/pondStore.ts`)

An in-memory cache and ref-counted WebSocket hub scoped by `TbClient` instance:

- **Storage structure:** `WeakMap<TbClient, Map<string, PondEntry>>` plus a `Set<Map<string, PondEntry>>` registry so `resetPondCache()` can iterate and clean up every active socket and entry.
  - Scoping by `TbClient` isolates tests automatically when distinct `createFakeTb()` instances are used.
  - `PondEntry`:
    ```ts
    interface PondEntry {
      snapshot: DeviceSnapshot | null
      snapshotAt: number
      linkUp: boolean
      readFailed: boolean
      stopWs: (() => void) | null
      refCount: number
      inflightSnapshot: Promise<void> | null
      listeners: Set<() => void>
    }
    ```
- **Constants:**
  - `SNAPSHOT_STALE_MS = 30_000` (matches the board's 30 s heartbeat and `STALE_TIME.summary`)
- **Newest-wins merge:** `mergeSnapshotNewest(base, incoming)` merges `telemetry`, `client`, and `server` buckets key-by-key, keeping whichever `TsValue` has the higher `ts` (on equal `ts`, incoming wins). This guarantees:
  - `server.tech` and `server.rule_meta` from REST snapshots are preserved alongside live WS updates.
  - A slower REST response from `usePonds()` never overwrites newer telemetry already received over WS.
- **Public API:**
  - `getPondSnapshotState(tb, deviceId)`: returns `{ snapshot, snapshotAt, linkUp, readFailed }` synchronously (safe empty defaults when `deviceId` is empty or uncached).
  - `subscribePond(tb, deviceId, listener)`:
    - No-op unsubscribe when `!deviceId`.
    - Adds `listener`, increments `refCount`.
    - When `refCount === 1`, opens `tb.subscribe(deviceId, ...)` immediately.
    - Triggers `refreshPondSnapshot(tb, deviceId)` if no snapshot exists or `Date.now() - snapshotAt >= SNAPSHOT_STALE_MS`.
    - Unsubscribe removes `listener`, decrements `refCount`, and when `refCount === 0` closes `stopWs?.()`, sets `stopWs = null`, and sets `linkUp = false`. **The cached `snapshot` and `snapshotAt` stay in memory for the session.**
  - `refreshPondSnapshot(tb, deviceId, opts?: { force?: boolean })`:
    - No-op when `!deviceId`.
    - Skips if `!opts?.force && entry.snapshot && Date.now() - entry.snapshotAt < SNAPSHOT_STALE_MS`.
    - Deduplicates concurrent fetches via `entry.inflightSnapshot`.
    - On success: merges into `entry.snapshot` with `mergeSnapshotNewest`, sets `snapshotAt = Date.now()`, `readFailed = false`, notifies listeners.
    - On error: sets `readFailed = true`, notifies listeners.
    - When `opts?.force` is true and `entry.refCount > 0 && !entry.stopWs`, restarts `tb.subscribe`.
  - `seedPondSnapshot(tb, deviceId, snapshot, ts = Date.now())`:
    - No-op when `!deviceId`.
    - Merges `snapshot` with `mergeSnapshotNewest`, updates `snapshotAt = Math.max(entry.snapshotAt, ts)`, clears `readFailed = false`, and notifies listeners if present.
  - `resetPondCache()`:
    - Calls `stopWs?.()` on every entry in every registered map, clears all maps, and removes them from the registry.
- **Logout & test cleanup:**
  - `frontend-app/src/app/session.tsx`: call `resetPondCache()` inside `tb.onLogout(...)` alongside `qc.clear()`, `resetJobs()`, `resetCommandWaits()`, and `clearDisplayCache()`.
  - `frontend-app/src/test/setup.ts`: call `resetPondCache()` inside `afterEach(...)`.

### 2. `usePond(deviceId)` Integration (`frontend-app/src/pond/usePond.ts`)

- Reads initial state synchronously from `getPondSnapshotState(tb, deviceId)` so remounting a previously viewed pond renders with `loading: false` on the very first frame.
- Displays cached values normally during the brief reconnect window using real `ts` timestamps and the existing 10 s `linkLost` timer (no forced `"ค่าเก่า"` flash on tab switch).
- Subscribes via `subscribePond(tb, deviceId, onChange)` inside `useEffect([tb, deviceId])`.
- Handles `deviceId` changes cleanly without stale state leakage from the previous pond.
- When `deviceId === ''` (e.g. `SettingsScreen` `BoardVersionFoot` before pond resolves), neither opens a WebSocket, fires `tb.snapshot('')`, nor runs `useQuery(qk.alarms(''))` (`enabled: !!deviceId`).
- Keeps `now` (1 s tick), `linkLost` (10 s timer while `!linkUp`), `useQuery(qk.alarms(deviceId))`, and `dry_run_state` alarm refetch behavior unchanged.
- `reload()` calls `refreshPondSnapshot(tb, deviceId, { force: true })`.
- `latestSnapshot()` continues returning a ref to the newest snapshot received for `deviceId`.

### 3. TanStack Query `staleTime` Tuning & Waterfall Reduction

Add centralized constants to `frontend-app/src/app/queryKeys.ts`:

```ts
export const STALE_TIME = {
  /** Structural data that rarely changes and is invalidated explicitly on mutations */
  static: 5 * 60_000,
  /** Summary and alarm data that already polls on a 30–60 s interval */
  summary: 30_000,
} as const
```

Apply `staleTime` across existing queries (leaving `App.tsx` global fallback `staleTime: 10_000` untouched):
- `STALE_TIME.static` (`5 min`):
  - `src/pond/usePonds.ts` → `qk.ponds(user?.id)`
  - `src/settings/useDisplay.tsx` → `qk.userSettings()`
  - `src/shop/useShopPonds.ts` → `qk.shopDevices(user?.id)`
  - `src/shop/useShopProfile.ts` → `qk.shopProfile()`
  - `src/app/shells/shopChrome.tsx` → `qk.customers()`, `qk.fwPackages()`
  - `src/screens/shop/ShopPondsScreen.tsx` → `qk.fwPackages()`
  - `src/screens/shop/ShopPondScreen.tsx` → `qk.customers()`
- `STALE_TIME.summary` (`30 s`):
  - `src/pond/usePonds.ts` → `qk.pondSummary(p.id)` (also calls `seedPondSnapshot(tb, p.id, s)` immediately after `tb.snapshot(p.id)` resolves)
  - `src/pond/usePond.ts` → `qk.alarms(deviceId)`
  - `src/alerts/useAlerts.ts` → `qk.alarms(p.id)` (`useActiveAlerts`, `usePondAlerts`) and `qk.alarmsCleared(p.id)` (`useAlerts`, `usePondAlerts`)

Waterfall reduction in `frontend-app/src/screens/pond/PondIndex.tsx`:
- When `!loading && ponds.length === 1`, redirect immediately to `/pond/${ponds[0].id}` without waiting for `settled` (no other pond can be in danger).
- When `!loading && ponds.length > 1`, wait for `settled` **capped at `MULTI_POND_WAIT_MS = 2_000`** so `choosePond()` still prioritizes a `bad` pond first per board ข7 in normal latency without stalling for the 20 s HTTP timeout if one board is slow. If the 2 s cap elapses before `settled`, navigate via `choosePond(ponds, lastPond())`; `PondScreen`'s existing `AlertStrip` warns if another pond reports danger once summaries finish. Subsequent visits read warm `pondSummary` cache immediately.

### 4. Role-Based Idle Route Preloading (`frontend-app/src/app/routes.tsx`)

- Extract shared dynamic import functions so `lazyRoute` / `lazy` and `preloadMainRoutes` reference the exact same loaders:
  - `loadGraphScreen`, `loadAlertsScreen`, `loadSettingsShell`, `loadSettingsScreen`, `loadShopRoutes`.
- Export `preloadMainRoutes(role: Role | null): void`:
  - `owner` (or `technician` when `!archived('shopStaff')`): preload `loadShopRoutes()`, `loadGraphScreen()`, `loadAlertsScreen()`, `loadSettingsShell()`.
  - `customer` (and `family`): preload `loadGraphScreen()`, `loadAlertsScreen()`, `loadSettingsShell()`, `loadSettingsScreen()`.
  - Swallow rejected imports (`.catch(() => {})`) so transient network failures never trigger unhandled rejections.
- Inside `SignedInShell`, schedule `preloadMainRoutes(role)` on idle using `window.requestIdleCallback(cb, { timeout: 2000 })` when available, else `window.setTimeout(cb, 800)`. Cancel the scheduled handle on unmount (`cancelIdleCallback` / `clearTimeout`).
- Skip idle preloading when the browser reports Data Saver (`(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true`).
- Only main tab hubs are preloaded (not individual settings/alert sub-pages). All routes remain lazy-loaded, preserving initial entry bundle size.

## Error Handling & Edge Cases

- REST snapshot failure with **no** cached snapshot → `loadFailed: true` (shows retry UI as before).
- REST snapshot failure **with** cached snapshot → cached values stay displayed; if WS does not connect within 10 s, `linkLost` marks values stale (`ค่าเก่า ยังไม่รู้สถานะตอนนี้`).
- Duplicate `usePond(deviceId)` mounts on the same screen (`SettingsScreen` ×2, `StartScreen` ×2) share a single WS and a single inflight REST snapshot.
- `tb.snapshot()` returning from `usePonds()` after a newer WS frame merges cleanly without regressing timestamps.
- `onLogout()` wipes all cached pond snapshots and closes every open WS immediately so the next account on the same device never sees previous data.
- Route preload failure is silently ignored; navigating to that route retries the import normally via React `lazy`.

## Out of Scope

- Persisting `currentUser`, pond lists, or sensor snapshots in `localStorage` / IndexedDB (user selected in-memory only).
- WebSocket disconnect grace period on unmount (Approach B deferred unless needed later).
- Keep-alive hidden tabs (Approach C rejected).
- Isolating the 1 s `now` ticker from `PondLiveProvider` re-renders (can be addressed separately if profiling shows frame jank).

## Testing & Verification

1. **New unit tests (`frontend-app/src/pond/pondStore.test.ts`):**
   - Multiple consumers for the same `deviceId` open only 1 WS and close it only when the last consumer unsubscribes.
   - Switching away and back serves the cached snapshot synchronously without clearing it.
   - `refreshPondSnapshot` skips duplicate requests inside `SNAPSHOT_STALE_MS` unless `force: true`, and deduplicates concurrent inflight calls.
   - `seedPondSnapshot` preserves newer WS timestamps and keeps REST-only `server` keys (`tech`, `rule_meta`).
   - Empty `deviceId` never opens a WS or calls `tb.snapshot`.
   - `resetPondCache()` closes active WS connections and empties cached snapshots.
   - Distinct `TbClient` instances do not share cached snapshots.
2. **Existing & targeted tests:**
   - `src/pond/usePond.test.tsx` (verify all existing link/unsubscribe/alarm cases still pass + add cache-reuse and empty-`deviceId` cases).
   - `src/alerts/useAlerts.test.tsx`, `src/settings/useDisplay.test.tsx`.
   - `src/screens/pond/` targeted tests covering `PondIndex` single-pond immediate redirect and multi-pond 2 s wait cap.
- `routes.tsx` test (or unit check) confirming `preloadMainRoutes` skips when `navigator.connection.saveData` is `true` and ignores rejected imports.
3. **Fast Gate (`frontend-app/`):**
   - `npm run typecheck`
   - `npm run lint`
   - `npm run guard` (`arch.test.ts`, `fTokens.test.ts`, `css.test.ts`)
   - Targeted Vitest run on touched files
   - `npm run build` + `npm run size` (confirm initial entry JS `< 250 KB` gzip)
