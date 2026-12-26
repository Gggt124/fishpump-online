# Smooth Transitions, WS Grace Timer, Ticker Isolation & Fast Boot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate screen-switch jank, brief `กำลังโหลด…` route flashes, redundant WS/history churn on returning to the pond view, 1-second chart/power/runs recomputation, and hard-reload blank/white flashes in `frontend-app/`.

**Architecture:** Extract route dynamic-import loaders into a cycle-free `src/app/routePreload.ts` shared by `routes.tsx`, `AppShell.tsx`, and `main.tsx`. Keep the ref-counted `pondStore` WebSocket open across brief tab switches (`WS_GRACE_MS = 20_000`, LRU cap `WS_GRACE_MAX = 2`) with accurate `linkDownAt` tracking, route customer `บ่อ` tab clicks directly to `/pond/${lastPond}`, wrap tab navigation in `useTransition` with a delayed top progress bar (`150 ms`) and `DelayedFallback` (`180 ms`) for lazy routes, align history/energy `staleTime` to `60_000`, quantize heavy pond widgets to 1-minute `clockMin` buckets, and add a theme-aware static boot shell in `index.html` plus role-safe parallel boot preloading in `main.tsx`.

**Tech Stack:** React 19.3.1, React Router 8.5.3, TanStack Query 5.108.4, Vite 8.3.6, TypeScript 7.0.2, Vitest 5.1.1, oxlint 1.90.0, Tailwind CSS 4.3.5 + `.f` token CSS.

## Global Constraints

- Edit only files under `frontend-app/` (and `docs/` if updating status); treat `firmware/`, `thingsboard/`, and `notify/` as read-only.
- Stay on the active branch (`feature/frontend-app-3a`); do not create a branch/worktree, push, merge, or open a PR.
- Zero `localStorage` persistence of sensor telemetry or `currentUser` (`src/pwa.ts` invariant preserved).
- Zero new npm dependencies.
- Keep `src/ui/` pure presentation (no imports from `@/tb`, `@/pond`, `@/alerts`, `@/settings`, `@/shop`, `@/notify`, or `@/app` other than allowed hooks).
- Build TanStack Query keys only in `src/app/queryKeys.ts`.
- All `.f` CSS rules stay scoped under `.f`, use design tokens only (zero `#hex`/`rgb`/`rgba`/`hsl` literals outside `tokens.css`), zero `!important`, and keep shell `z-index` below `--z-overlay` (30).
- Initial entry JS budget (`npm run size`) must remain under `250 KB` gzip.
- Keep `HomeRedirect` waiting for `userSettings` before leaving `/` for new customer accounts.
- Windows PowerShell 5.1: run `npm`/`npx` inside `frontend-app/`; do not use `&&` or `||` command chaining.
- Note on sandbox: if `git commit` or `npm run build` (`vite-plugin-pwa`) hits Windows sandbox `EPERM`, rerun that single command outside the sandbox.

## File Structure

- **Create:** `frontend-app/src/app/routePreload.ts` — shared dynamic-import loaders, `shouldPreloadRoutes()`, `preloadMainRoutes(role)`, and `preloadRouteForPath(pathname)`. (Prevents circular imports between `routes.tsx`, `AppShell.tsx`, and `main.tsx`.)
- **Modify:** `frontend-app/src/pond/pondStore.ts` — add `WS_GRACE_MS`, `WS_GRACE_MAX`, `graceTimer`, `graceAt`, `linkDownAt`, LRU eviction, and immediate cleanup in `resetPondCache()`.
- **Modify:** `frontend-app/src/pond/usePond.ts` — read `state.linkDownAt` so `linkLost` (10 s) stays accurate across WS grace windows.
- **Modify:** `frontend-app/src/app/shells/CustomerF.tsx` — rewrite customer `บ่อ` tab `to` directly to `/pond/${lastPond}` when `lastPond()` matches a loaded pond (`also: ['/pond']`).
- **Modify:** `frontend-app/src/app/queryKeys.ts` — add `STALE_TIME.history = 60_000`.
- **Modify:** `frontend-app/src/screens/pond/PondScreen.parts.tsx` — apply `STALE_TIME.history` to `TempChart`, quantize `now` inside `TempChart` and `PowerCardPond`, and memoize `TempChart` and `TempChartCard`.
- **Modify:** `frontend-app/src/pond/useRuns.ts` — apply `STALE_TIME.history`.
- **Modify:** `frontend-app/src/pond/usePower.ts` — apply `STALE_TIME.history` to `hist` and `monthHist`.
- **Modify:** `frontend-app/src/pond/useGraphData.ts` — reuse `STALE_TIME.history` instead of inline `60_000`.
- **Modify:** `frontend-app/src/ui/BottomNav.tsx` — add optional `onIntent?: (key: string) => void` triggered on `onPointerEnter`, `onPointerDown`, and `onFocus`.
- **Modify:** `frontend-app/src/ui/SideNav.tsx` — add optional `onIntent?: () => void` on `NavItemProps` triggered on `onPointerEnter`, `onPointerDown`, and `onFocus` in both `NavItem` and `SideRail`.
- **Modify:** `frontend-app/src/app/shells/AppShell.tsx` — pass `onIntent` calling `preloadRouteForPath(t.to)`, wrap `navigate(t.to)` in `useTransition()`, and show `.nav-progress` only when `isPending` exceeds `150 ms`.
- **Modify:** `frontend-app/src/styles/f/shell.css` — add `.f .nav-progress` token-based top progress bar rule.
- **Modify:** `frontend-app/src/app/routes.tsx` — reuse loaders from `./routePreload`, re-export `shouldPreloadRoutes`/`preloadMainRoutes`/`preloadRouteForPath`, add `DelayedFallback` (`180 ms`), shorten idle preload (`timeout: 600`, fallback `250 ms`).
- **Modify:** `frontend-app/src/screens/pond/PondScreen.tsx` — pass `clockMin` to `TempChartCard`.
- **Modify:** `frontend-app/src/screens/pond/PondDesk.tsx` — pass `clockMin` to `PowerWidget`, `ChartWidget`, and `RunsWidget`; memoize `RunsWidget`.
- **Modify:** `frontend-app/index.html` — add theme-aware inline `<script>`, scoped `.boot-shell` `<style>` (`#FFFFFF` / `#0E131C`), and static shell markup inside `<div id="root">`.
- **Modify:** `frontend-app/src/app/App.tsx` — remove `document.documentElement.dataset.bootTheme` in mount `useEffect` (after React commit).
- **Modify:** `frontend-app/src/main.tsx` — trigger role-safe parallel route preload before `createRoot(...).render(...)`.
- **Tests modified/extended:** `src/pond/pondStore.test.ts`, `src/pond/usePond.test.tsx`, `src/screens/pond/route.test.tsx`, `src/app/routes.test.tsx`.

---

### Task 1: WebSocket Grace Timer, LRU Cap (`WS_GRACE_MAX = 2`) & `linkDownAt` Tracking

**Files:**
- Modify: `frontend-app/src/pond/pondStore.ts`
- Modify: `frontend-app/src/pond/usePond.ts`
- Test: `frontend-app/src/pond/pondStore.test.ts`
- Test: `frontend-app/src/pond/usePond.test.tsx`

**Interfaces:**
- Produces (from `src/pond/pondStore.ts`):
  - `export const WS_GRACE_MS = 20_000`
  - `export const WS_GRACE_MAX = 2`
  - `export interface PondSnapshotState { snapshot: DeviceSnapshot | null; snapshotAt: number; linkUp: boolean; linkDownAt: number | null; readFailed: boolean }`
- Consumes (in `src/pond/usePond.ts`): `state.linkDownAt` from `getPondSnapshotState(tb, deviceId)`.

- [ ] **Step 1: Update and add failing tests in `src/pond/pondStore.test.ts` and `src/pond/usePond.test.tsx`**

Replace the first two tests in `frontend-app/src/pond/pondStore.test.ts` and append LRU + `linkDownAt` + grace-cancel tests:

```ts
import {
  getPondSnapshotState,
  refreshPondSnapshot,
  resetPondCache,
  seedPondSnapshot,
  SNAPSHOT_STALE_MS,
  subscribePond,
  WS_GRACE_MAX,
  WS_GRACE_MS,
} from './pondStore'

test('multiple subscribers share one WebSocket and close it after WS_GRACE_MS', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb({
      snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.4 }, server: { active: true } }, NOW) },
    })
    const subSpy = vi.spyOn(tb, 'subscribe')
    const stop1 = subscribePond(tb, 'd1', () => {})
    const stop2 = subscribePond(tb, 'd1', () => {})
    expect(subSpy).toHaveBeenCalledTimes(1)
    expect(tb.subscribers('d1')).toBe(1)

    stop1()
    expect(tb.subscribers('d1')).toBe(1)

    stop2()
    expect(tb.subscribers('d1')).toBe(1)

    vi.advanceTimersByTime(WS_GRACE_MS - 1)
    expect(tb.subscribers('d1')).toBe(1)

    vi.advanceTimersByTime(1)
    expect(tb.subscribers('d1')).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

test('resubscribing before WS_GRACE_MS cancels timer and keeps linkUp', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb({
      snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.4 }, server: { active: true } }, NOW) },
    })
    const subSpy = vi.spyOn(tb, 'subscribe')
    const stop1 = subscribePond(tb, 'd1', () => {})
    tb.setLink('d1', true)
    expect(getPondSnapshotState(tb, 'd1').linkUp).toBe(true)

    stop1()
    vi.advanceTimersByTime(WS_GRACE_MS - 5000)
    const stop2 = subscribePond(tb, 'd1', () => {})
    vi.advanceTimersByTime(WS_GRACE_MS)

    expect(subSpy).toHaveBeenCalledTimes(1)
    expect(tb.subscribers('d1')).toBe(1)
    expect(getPondSnapshotState(tb, 'd1').linkUp).toBe(true)
    stop2()
  } finally {
    vi.useRealTimers()
  }
})

test('grace pool enforces WS_GRACE_MAX LRU eviction', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    expect(WS_GRACE_MAX).toBe(2)
    const tb = createFakeTb()
    const stop1 = subscribePond(tb, 'd1', () => {})
    stop1()
    vi.setSystemTime(NOW + 100)
    const stop2 = subscribePond(tb, 'd2', () => {})
    stop2()
    vi.setSystemTime(NOW + 200)
    const stop3 = subscribePond(tb, 'd3', () => {})
    stop3()

    expect(tb.subscribers('d1')).toBe(0)
    expect(tb.subscribers('d2')).toBe(1)
    expect(tb.subscribers('d3')).toBe(1)
  } finally {
    vi.useRealTimers()
  }
})

test('linkDownAt tracks when socket dropped while unsubscribed in grace', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb()
    const stop = subscribePond(tb, 'd1', () => {})
    tb.setLink('d1', true)
    expect(getPondSnapshotState(tb, 'd1').linkDownAt).toBeNull()

    stop()
    vi.setSystemTime(NOW + 5_000)
    tb.setLink('d1', false)
    expect(getPondSnapshotState(tb, 'd1').linkDownAt).toBe(NOW + 5_000)
  } finally {
    vi.useRealTimers()
  }
})

test('resetPondCache cancels pending grace timer and closes socket immediately', () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb()
    const stop = subscribePond(tb, 'd1', () => {})
    stop()
    expect(tb.subscribers('d1')).toBe(1)

    resetPondCache()
    expect(tb.subscribers('d1')).toBe(0)
    expect(getPondSnapshotState(tb, 'd1').snapshot).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})
```

And update `'cached snapshot remains available after unsubscribe and skips fresh REST refetch'` in `src/pond/pondStore.test.ts`: advance timers past `WS_GRACE_MS` right after `stop1()` before asserting `linkUp === false`, and replace `vi.runAllTimersAsync()` on active grace timers with `await Promise.resolve()` so the grace timer does not prematurely close `d1` before testing `stop2`.

In `frontend-app/src/pond/usePond.test.tsx`, update `'usePond unsubscribes when the pond changes'` and add the grace-drop `linkLost` test:

```ts
test('usePond unsubscribes when the pond changes after WS_GRACE_MS', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = createFakeTb()
    const { rerender } = renderHook(({ id }) => usePond(id), { wrapper: wrapper(tb), initialProps: { id: 'd1' } })
    expect(tb.subscribers('d1')).toBe(1)
    rerender({ id: 'd2' })
    expect(tb.subscribers('d2')).toBe(1)
    expect(tb.subscribers('d1')).toBe(1)
    await act(async () => { vi.advanceTimersByTime(20_000) })
    expect(tb.subscribers('d1')).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

test('usePond marks linkLost immediately when socket was down >=10 s during grace period', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const start = Date.now()
    const tb = createFakeTb({
      snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.6, water_temp_c: 26 }, server: { active: true } }, start) },
    })
    const { result, unmount } = renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
    await waitFor(() => expect(result.current.linkUp).toBe(true))
    unmount()
    act(() => tb.setLink('d1', false))
    await act(async () => { vi.advanceTimersByTime(11_000) })

    const remount = renderHook(() => usePond('d1'), { wrapper: wrapper(tb) })
    await waitFor(() => expect(remount.result.current.view.title).toBe('ค่าเก่า ยังไม่รู้สถานะตอนนี้'))
  } finally {
    vi.useRealTimers()
  }
})
```

- [ ] **Step 2: Run targeted tests to verify they fail**

Run (in `frontend-app/`): `npx vitest run src/pond/pondStore.test.ts src/pond/usePond.test.tsx`
Expected: FAIL (`WS_GRACE_MS` / `WS_GRACE_MAX` / `linkDownAt` missing; immediate close breaks grace expectations).

- [ ] **Step 3: Implement grace timer, LRU cap, and `linkDownAt` in `src/pond/pondStore.ts` and `src/pond/usePond.ts`**

Update `frontend-app/src/pond/pondStore.ts`:

```ts
/** Matches the board's 30 s heartbeat and STALE_TIME.summary. */
export const SNAPSHOT_STALE_MS = 30_000

/** Keep WebSocket open briefly after last consumer unmounts so tab hops avoid handshake churn. */
export const WS_GRACE_MS = 20_000

/** Cap concurrent unsubscribed ponds kept alive in grace state (LRU eviction). */
export const WS_GRACE_MAX = 2

export interface PondSnapshotState {
  snapshot: DeviceSnapshot | null
  snapshotAt: number
  linkUp: boolean
  linkDownAt: number | null
  readFailed: boolean
}

interface PondEntry extends PondSnapshotState {
  stopWs: (() => void) | null
  graceTimer: ReturnType<typeof setTimeout> | null
  graceAt: number | null
  refCount: number
  inflightSnapshot: Promise<void> | null
  listeners: Set<() => void>
}

const EMPTY_STATE: PondSnapshotState = {
  snapshot: null,
  snapshotAt: 0,
  linkUp: false,
  linkDownAt: null,
  readFailed: false,
}
```

In `entryFor`, initialize `linkDownAt: null`, `graceTimer: null`, `graceAt: null`.

Add helper `closeEntrySocket(e: PondEntry)`:

```ts
function closeEntrySocket(e: PondEntry) {
  if (e.graceTimer !== null) {
    clearTimeout(e.graceTimer)
    e.graceTimer = null
  }
  e.graceAt = null
  const stop = e.stopWs
  e.stopWs = null
  e.linkUp = false
  e.linkDownAt = null
  stop?.()
}

function evictGraceOverflow(m: Map<string, PondEntry>) {
  const grace: PondEntry[] = []
  for (const entry of m.values()) {
    if (entry.refCount === 0 && entry.graceTimer !== null) grace.push(entry)
  }
  if (grace.length <= WS_GRACE_MAX) return
  grace.sort((a, b) => (a.graceAt ?? 0) - (b.graceAt ?? 0))
  const overflow = grace.length - WS_GRACE_MAX
  for (let i = 0; i < overflow; i += 1) {
    closeEntrySocket(grace[i])
  }
}
```

In `startSocket(tb, deviceId, e)`:

```ts
function startSocket(tb: TbClient, deviceId: string, e: PondEntry) {
  if (e.stopWs) return
  e.linkDownAt = Date.now()
  e.stopWs = tb.subscribe(
    deviceId,
    (s) => {
      e.snapshot = mergeSnapshotNewest(e.snapshot, s)
      notify(e)
    },
    (up) => {
      if (up) {
        if (e.linkUp && e.linkDownAt === null) return
        e.linkUp = true
        e.linkDownAt = null
        notify(e)
        return
      }
      if (e.linkDownAt === null) e.linkDownAt = Date.now()
      if (!e.linkUp) return
      e.linkUp = false
      notify(e)
    },
  )
}
```

Update `getPondSnapshotState`, `subscribePond`, and `resetPondCache`:

```ts
export function getPondSnapshotState(tb: TbClient, deviceId: string): PondSnapshotState {
  if (!deviceId) return EMPTY_STATE
  const e = clientMaps.get(tb)?.get(deviceId)
  if (!e) return EMPTY_STATE
  return {
    snapshot: e.snapshot,
    snapshotAt: e.snapshotAt,
    linkUp: e.linkUp,
    linkDownAt: e.linkDownAt,
    readFailed: e.readFailed,
  }
}

export function subscribePond(tb: TbClient, deviceId: string, listener: () => void): () => void {
  if (!deviceId) return () => {}
  const m = mapFor(tb)
  const e = entryFor(tb, deviceId)
  if (e.graceTimer !== null) {
    clearTimeout(e.graceTimer)
    e.graceTimer = null
    e.graceAt = null
  }
  e.listeners.add(listener)
  e.refCount += 1
  if (e.refCount === 1 && !e.stopWs) startSocket(tb, deviceId, e)
  if (!e.snapshot || Date.now() - e.snapshotAt >= SNAPSHOT_STALE_MS) {
    void refreshPondSnapshot(tb, deviceId)
  }
  return () => {
    e.listeners.delete(listener)
    e.refCount = Math.max(0, e.refCount - 1)
    if (e.refCount === 0 && e.stopWs) {
      if (e.graceTimer !== null) clearTimeout(e.graceTimer)
      e.graceAt = Date.now()
      e.graceTimer = setTimeout(() => {
        if (e.refCount === 0) closeEntrySocket(e)
      }, WS_GRACE_MS)
      evictGraceOverflow(m)
    }
  }
}

export function resetPondCache(): void {
  for (const m of allMaps) {
    for (const e of m.values()) {
      e.refCount = 0
      e.listeners.clear()
      closeEntrySocket(e)
    }
    m.clear()
  }
  allMaps.clear()
}
```

Update `linkLost` effect in `frontend-app/src/pond/usePond.ts`:

```ts
  const linkDownAt = state.linkDownAt

  // a link that is not up for 10 s (lost, or never came up): the page stops saying it is live
  useEffect(() => {
    if (!deviceId || linkUp) {
      setLinkLost(false)
      return
    }
    const elapsed = linkDownAt !== null ? Math.max(0, Date.now() - linkDownAt) : 0
    if (elapsed >= LINK_LOST_AFTER_MS) {
      setLinkLost(true)
      return
    }
    setLinkLost(false)
    const t = setTimeout(() => setLinkLost(true), LINK_LOST_AFTER_MS - elapsed)
    return () => clearTimeout(t)
  }, [linkUp, linkDownAt, deviceId])
```

- [ ] **Step 4: Run targeted tests to verify they pass**

Run (in `frontend-app/`): `npx vitest run src/pond/pondStore.test.ts src/pond/usePond.test.tsx`
Expected: PASS (all tests in both files green).

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/pond/pondStore.ts frontend-app/src/pond/pondStore.test.ts frontend-app/src/pond/usePond.ts frontend-app/src/pond/usePond.test.tsx
git commit -m "feat(frontend): add WS grace timer with LRU cap and linkDownAt tracking"
```

---

### Task 2: Direct Customer `บ่อ` Tab Link (`lastPond`)

**Files:**
- Modify: `frontend-app/src/app/shells/CustomerF.tsx`
- Test: `frontend-app/src/screens/pond/route.test.tsx`

**Interfaces:**
- Consumes: `lastPond`, `usePonds` from `@/pond/usePonds`.
- Produces: Customer `CUSTOMER_TABS` `บ่อ` item with `to: \`/pond/${saved}\`` and `also: ['/pond']` when `saved` exists in `ponds`.

- [ ] **Step 1: Add failing test in `frontend-app/src/screens/pond/route.test.tsx`**

```ts
test('customer pond tab links directly to lastPond when it is in the pond list', async () => {
  localStorage.setItem('fp.pond', 'p2')
  const tb = createFakeTb({
    user: CUSTOMER,
    ponds: [
      { id: 'p1', name: 'fishpump-1', label: 'บ่อ 1' },
      { id: 'p2', name: 'fishpump-2', label: 'บ่อ 2' },
    ],
    snapshots: {
      p1: makeSnapshot({ telemetry: { water_ph: 7.4 }, server: { active: true } }, NOW),
      p2: makeSnapshot({ telemetry: { water_ph: 7.5 }, server: { active: true } }, NOW),
    },
  })
  const { router } = renderApp(tb, '/settings', { layout: 'phone' })
  await screen.findByText(/ลูกค้า/)
  await userEvent.click(screen.getByRole('button', { name: 'บ่อ' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p2'))
})
```

*(Note: verify imports/helpers used in `src/screens/pond/route.test.tsx` — adapt `NOW` / `CUSTOMER` / `userEvent` / `waitFor` / `localStorage.removeItem('fp.pond')` cleanly in `afterEach` or `finally`.)*

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend-app/`): `npx vitest run src/screens/pond/route.test.tsx -t "customer pond tab links directly"`
Expected: FAIL (tab navigates to `/pond` before redirecting, or if multi-pond waits for `PondIndex`!).

- [ ] **Step 3: Rewrite customer `บ่อ` tab link in `frontend-app/src/app/shells/CustomerF.tsx`**

```ts
import { lastPond, usePonds } from '@/pond/usePonds'
```

Inside `CustomerF`:

```ts
  const { ponds } = usePonds()
  const savedPond = lastPond()
  const directPondId = !staff && savedPond && ponds.some((p) => p.id === savedPond) ? savedPond : null
  const tabs = preview
    ? SHOP_TABS
    : staff
      ? STAFF_TABS
      : CUSTOMER_TABS.map((t) => {
          if (t.to === '/alerts' && unacked > 0) return { ...t, badge: unacked }
          if (t.to === '/pond' && directPondId) return { ...t, to: `/pond/${directPondId}`, also: ['/pond'] }
          return t
        })
```

- [ ] **Step 4: Run `src/screens/pond/route.test.tsx` to verify pass**

Run (in `frontend-app/`): `npx vitest run src/screens/pond/route.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/app/shells/CustomerF.tsx frontend-app/src/screens/pond/route.test.tsx
git commit -m "feat(frontend): link customer pond tab directly to last viewed pond"
```

---

### Task 3: Align History & Energy `staleTime` (`STALE_TIME.history = 60_000`)

**Files:**
- Modify: `frontend-app/src/app/queryKeys.ts`
- Modify: `frontend-app/src/screens/pond/PondScreen.parts.tsx`
- Modify: `frontend-app/src/pond/useRuns.ts`
- Modify: `frontend-app/src/pond/usePower.ts`
- Modify: `frontend-app/src/pond/useGraphData.ts`

**Interfaces:**
- Produces: `STALE_TIME.history = 60_000` in `src/app/queryKeys.ts`.
- Consumes: `STALE_TIME.history` across `TempChart`, `useRuns`, `usePower`, and `useGraphData`.

- [ ] **Step 1: Add `STALE_TIME.history` in `frontend-app/src/app/queryKeys.ts`**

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

- [ ] **Step 2: Apply `STALE_TIME.history` to `TempChart`, `useRuns`, `usePower`, and `useGraphData`**

1. `frontend-app/src/screens/pond/PondScreen.parts.tsx`:
   - Import `{ qk, STALE_TIME } from '@/app/queryKeys'`
   - Add `staleTime: STALE_TIME.history,` to `TempChart`'s `useQuery`.
2. `frontend-app/src/pond/useRuns.ts`:
   - Import `{ qk, STALE_TIME } from '@/app/queryKeys'`
   - Add `staleTime: STALE_TIME.history,` to `useRuns`'s `useQuery`.
3. `frontend-app/src/pond/usePower.ts`:
   - Import `{ qk, STALE_TIME } from '@/app/queryKeys'`
   - Add `staleTime: STALE_TIME.history,` to `hist`'s `useQuery`.
   - Replace `staleTime: 60_000,` on `monthHist` with `staleTime: STALE_TIME.history,`.
4. `frontend-app/src/pond/useGraphData.ts`:
   - Import `{ qk, STALE_TIME } from '@/app/queryKeys'`
   - Replace all five `staleTime: 60_000,` lines (`waterQ`, `powerQ`, `powerLinesQ`, `runs24Q`, `runsDailyQ`) with `staleTime: STALE_TIME.history,`.

- [ ] **Step 3: Run typecheck & targeted tests**

Run (in `frontend-app/`): `npm run typecheck; npx vitest run src/pond/usePond.test.tsx src/screens/pond/route.test.tsx src/screens/graph/graph.test.tsx` (or check graph test filename if different; run `src/pond/usePond.test.tsx src/screens/pond/route.test.tsx src/screens/pond/pondPower.test.tsx` as applicable).
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend-app/src/app/queryKeys.ts frontend-app/src/screens/pond/PondScreen.parts.tsx frontend-app/src/pond/useRuns.ts frontend-app/src/pond/usePower.ts frontend-app/src/pond/useGraphData.ts
git commit -m "perf(frontend): align history and energy query staleTime to 60s"
```

---

### Task 4: Route Preload Module, Intent Prefetch (`onIntent`) & Faster Idle Preload

**Files:**
- Create: `frontend-app/src/app/routePreload.ts`
- Modify: `frontend-app/src/app/routes.tsx`
- Modify: `frontend-app/src/ui/BottomNav.tsx`
- Modify: `frontend-app/src/ui/SideNav.tsx`
- Test: `frontend-app/src/app/routes.test.tsx`

**Interfaces:**
- Produces (from `src/app/routePreload.ts`):
  - `loadAlertsScreen`, `loadGraphScreen`, `loadSettingsShell`, `loadSettingsScreen`, `loadShopRoutes`
  - `shouldPreloadRoutes(): boolean`
  - `preloadMainRoutes(role: Role | null): void`
  - `preloadRouteForPath(pathname: string): void`
- Re-exported from `src/app/routes.tsx`: `shouldPreloadRoutes`, `preloadMainRoutes`, `preloadRouteForPath`.
- Optional UI props:
  - `BottomNav`: `onIntent?: (key: string) => void`
  - `NavItemProps`: `onIntent?: () => void` (wired in `NavItem` and `SideRail`)

- [ ] **Step 1: Write failing tests in `frontend-app/src/app/routes.test.tsx`**

```ts
import { preloadMainRoutes, preloadRouteForPath, RootLayout, shouldPreloadRoutes } from '@/app/routes'

test('preloadRouteForPath respects saveData and accepts primary and secondary paths', () => {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  const prev = nav.connection
  Object.defineProperty(nav, 'connection', { configurable: true, value: { saveData: true } })
  try {
    expect(() => preloadRouteForPath('/graph')).not.toThrow()
    expect(() => preloadRouteForPath('/settings/d1/safe')).not.toThrow()
    expect(() => preloadRouteForPath('/alerts/rules/new')).not.toThrow()
    expect(() => preloadRouteForPath('/shop/customers')).not.toThrow()
  } finally {
    Object.defineProperty(nav, 'connection', { configurable: true, value: prev })
  }
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend-app/`): `npx vitest run src/app/routes.test.tsx -t "preloadRouteForPath"`
Expected: FAIL (`preloadRouteForPath` is not exported).

- [ ] **Step 3: Create `frontend-app/src/app/routePreload.ts`**

```ts
import { archived } from '@/app/features'
import type { Role } from '@/domain/permissions'

export const loadAlertsScreen = () => import('@/screens/alerts/AlertsScreen').then((m) => m.AlertsScreen)
export const loadAlertDetailScreen = () => import('@/screens/alerts/AlertDetailScreen').then((m) => m.AlertDetailScreen)
export const loadRuleEditScreen = () => import('@/screens/alerts/RuleEditScreen').then((m) => m.RuleEditScreen)
export const loadTelegramLinkScreen = () => import('@/screens/alerts/TelegramLinkScreen').then((m) => m.TelegramLinkScreen)
export const loadGraphScreen = () => import('@/screens/graph/GraphScreen').then((m) => m.GraphScreen)
export const loadGraphFullScreen = () => import('@/screens/graph/GraphFullScreen')
export const loadSettingsShell = () => import('@/screens/settings/SettingsShell').then((m) => m.SettingsShell)
export const loadSettingsScreen = () => import('@/screens/settings/SettingsScreen').then((m) => m.SettingsScreen)
export const loadSafeRangeScreen = () => import('@/screens/settings/SafeRangeScreen').then((m) => m.SafeRangeScreen)
export const loadPumpTimerScreen = () => import('@/screens/settings/PumpTimerScreen').then((m) => m.PumpTimerScreen)
export const loadWashTimerScreen = () => import('@/screens/settings/WashTimerScreen').then((m) => m.WashTimerScreen)
export const loadGuardScreen = () => import('@/screens/settings/GuardScreen').then((m) => m.GuardScreen)
export const loadWifiScreen = () => import('@/screens/settings/WifiScreen').then((m) => m.WifiScreen)
export const loadPeopleScreen = () => import('@/screens/settings/PeopleScreen').then((m) => m.PeopleScreen)
export const loadShopInfoScreen = () => import('@/screens/settings/ShopInfoScreen').then((m) => m.ShopInfoScreen)
export const loadPhoneScreen = () => import('@/screens/settings/PhoneScreen').then((m) => m.PhoneScreen)
export const loadDisplayScreen = () => import('@/screens/settings/DisplayScreen').then((m) => m.DisplayScreen)
export const loadPasswordScreen = () => import('@/screens/settings/PasswordPanel').then((m) => m.PasswordScreen)
export const loadUnitPriceScreen = () => import('@/screens/settings/UnitPricePanel').then((m) => m.UnitPriceScreen)
export const loadShopRoutes = () => import('./shopRoutes')

type Loader = () => Promise<unknown>

const PATH_LOADERS: Array<[RegExp, Loader[]]> = [
  [/^\/shop(\/|$)/, [loadShopRoutes]],
  [/^\/graph\/full(\/|$)/, [loadGraphFullScreen]],
  [/^\/graph(\/|$)/, [loadGraphScreen]],
  [/^\/alerts\/telegram(\/|$)/, [loadAlertsScreen, loadTelegramLinkScreen]],
  [/^\/alerts\/rules(\/|$)/, [loadAlertsScreen, loadRuleEditScreen]],
  [/^\/alerts\/[^/]+/, [loadAlertsScreen, loadAlertDetailScreen]],
  [/^\/alerts(\/|$)/, [loadAlertsScreen]],
  [/^\/settings\/[^/]+\/safe(\/|$)/, [loadSettingsShell, loadSafeRangeScreen]],
  [/^\/settings\/[^/]+\/pump(\/|$)/, [loadSettingsShell, loadPumpTimerScreen]],
  [/^\/settings\/[^/]+\/wash(\/|$)/, [loadSettingsShell, loadWashTimerScreen]],
  [/^\/settings\/[^/]+\/guard(\/|$)/, [loadSettingsShell, loadGuardScreen]],
  [/^\/settings\/[^/]+\/wifi(\/|$)/, [loadSettingsShell, loadWifiScreen]],
  [/^\/settings\/[^/]+\/people(\/|$)/, [loadSettingsShell, loadPeopleScreen]],
  [/^\/settings\/contact(\/|$)/, [loadSettingsShell, loadShopInfoScreen]],
  [/^\/settings\/phone(\/|$)/, [loadSettingsShell, loadPhoneScreen]],
  [/^\/settings\/display(\/|$)/, [loadSettingsShell, loadDisplayScreen]],
  [/^\/settings\/password(\/|$)/, [loadSettingsShell, loadPasswordScreen]],
  [/^\/settings\/unit-price(\/|$)/, archived('powerCost') ? [loadSettingsShell] : [loadSettingsShell, loadUnitPriceScreen]],
  [/^\/settings(\/|$)/, [loadSettingsShell, loadSettingsScreen]],
]

export function shouldPreloadRoutes(): boolean {
  if (typeof navigator === 'undefined') return false
  return (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData !== true
}

function fireLoaders(loaders: Loader[]): void {
  for (const load of loaders) {
    void load().catch(() => {})
  }
}

export function preloadMainRoutes(role: Role | null): void {
  if (!role || !shouldPreloadRoutes()) return
  const loaders: Loader[] =
    role === 'owner' || (!archived('shopStaff') && role === 'technician')
      ? [loadShopRoutes, loadGraphScreen, loadAlertsScreen, loadSettingsShell]
      : [loadGraphScreen, loadAlertsScreen, loadSettingsShell, loadSettingsScreen]
  fireLoaders(loaders)
}

export function preloadRouteForPath(pathname: string): void {
  if (!shouldPreloadRoutes()) return
  const clean = pathname.split('?')[0].split('#')[0]
  for (const [pattern, loaders] of PATH_LOADERS) {
    if (pattern.test(clean)) {
      fireLoaders(loaders)
      return
    }
  }
}
```

- [ ] **Step 4: Wire loaders in `frontend-app/src/app/routes.tsx` and shorten idle preload timers**

- Import and re-export `{ loadAlertDetailScreen, loadAlertsScreen, loadDisplayScreen, loadGraphFullScreen, loadGraphScreen, loadGuardScreen, loadPasswordScreen, loadPeopleScreen, loadPhoneScreen, loadPumpTimerScreen, loadRuleEditScreen, loadSafeRangeScreen, loadSettingsScreen, loadSettingsShell, loadShopInfoScreen, loadShopRoutes, loadTelegramLinkScreen, loadUnitPriceScreen, loadWashTimerScreen, loadWifiScreen, preloadMainRoutes, preloadRouteForPath, shouldPreloadRoutes } from './routePreload'`.
- Replace inline `() => import(...)` calls for those routes with the shared `load*` functions.
- In `SignedInShell`:
  - `w.requestIdleCallback(run, { timeout: 600 })`
  - `window.setTimeout(run, 250)`

- [ ] **Step 5: Add optional `onIntent` prop to `BottomNav.tsx` and `SideNav.tsx`**

In `frontend-app/src/ui/BottomNav.tsx`:

```tsx
export function BottomNav({ tabs, current, onChange, onIntent }: {
  tabs: BottomTab[]
  current: string
  onChange: (key: string) => void
  onIntent?: (key: string) => void
}) {
```

On the `<button>` inside `tabs.map(...)`:

```tsx
          <button
            key={t.key}
            type="button"
            className="tab"
            aria-current={on ? 'page' : undefined}
            onPointerEnter={() => onIntent?.(t.key)}
            onPointerDown={() => onIntent?.(t.key)}
            onFocus={() => onIntent?.(t.key)}
            onClick={() => onChange(t.key)}
          >
```

In `frontend-app/src/ui/SideNav.tsx`:
- Add `onIntent?: () => void` to `NavItemProps`.
- In `NavItem` `<button>`: add `onPointerEnter={onIntent}`, `onPointerDown={onIntent}`, `onFocus={onIntent}`.
- In `SideRail` `<button>`: add `onPointerEnter={item.onIntent}`, `onPointerDown={item.onIntent}`, `onFocus={item.onIntent}`.

- [ ] **Step 6: Run targeted tests and guard**

Run (in `frontend-app/`): `npx vitest run src/app/routes.test.tsx; npm run guard`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add frontend-app/src/app/routePreload.ts frontend-app/src/app/routes.tsx frontend-app/src/ui/BottomNav.tsx frontend-app/src/ui/SideNav.tsx frontend-app/src/app/routes.test.tsx
git commit -m "feat(frontend): extract routePreload, add onIntent hooks and faster idle preload"
```

---

### Task 5: `startTransition` Navigation, Delayed Pending Progress Bar & `DelayedFallback`

**Files:**
- Modify: `frontend-app/src/app/shells/AppShell.tsx`
- Modify: `frontend-app/src/styles/f/shell.css`
- Modify: `frontend-app/src/app/routes.tsx`
- Test: `frontend-app/src/app/routes.test.tsx`

**Interfaces:**
- Consumes: `preloadRouteForPath` from `@/app/routePreload`.
- Produces: exported `DelayedFallback({ delayMs = 180, children }: { delayMs?: number; children: ReactNode })` in `src/app/routes.tsx`.

- [ ] **Step 1: Add failing tests for `DelayedFallback` and `BottomNav` `onIntent` in `src/app/routes.test.tsx`**

```tsx
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DelayedFallback, preloadMainRoutes, preloadRouteForPath, RootLayout, shouldPreloadRoutes } from '@/app/routes'
import { BottomNav } from '@/ui/BottomNav'

test('DelayedFallback stays hidden until delayMs elapses', () => {
  vi.useFakeTimers()
  try {
    render(<DelayedFallback delayMs={180}><p>กำลังโหลด…</p></DelayedFallback>)
    expect(screen.queryByText('กำลังโหลด…')).toBeNull()

    act(() => { vi.advanceTimersByTime(179) })
    expect(screen.queryByText('กำลังโหลด…')).toBeNull()

    act(() => { vi.advanceTimersByTime(1) })
    expect(screen.getByText('กำลังโหลด…')).toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

test('BottomNav invokes onIntent on pointerenter, pointerdown, and focus', () => {
  const onIntent = vi.fn()
  render(
    <BottomNav
      tabs={[{ key: '/graph', text: 'กราฟ', icon: 'chart' }]}
      current=""
      onChange={() => {}}
      onIntent={onIntent}
    />,
  )
  const btn = screen.getByRole('button', { name: 'กราฟ' })
  fireEvent.pointerEnter(btn)
  fireEvent.pointerDown(btn)
  fireEvent.focus(btn)
  expect(onIntent).toHaveBeenCalledTimes(3)
  expect(onIntent).toHaveBeenCalledWith('/graph')
})
```

- [ ] **Step 2: Run targeted tests to verify they fail**

Run (in `frontend-app/`): `npx vitest run src/app/routes.test.tsx -t "DelayedFallback|BottomNav invokes onIntent"`
Expected: FAIL (`DelayedFallback` not exported, `onIntent` not called).

- [ ] **Step 3: Add `DelayedFallback` in `frontend-app/src/app/routes.tsx`**

```tsx
export function DelayedFallback({ delayMs = 180, children }: { delayMs?: number; children: ReactNode }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setShow(true), delayMs)
    return () => window.clearTimeout(id)
  }, [delayMs])
  return show ? <>{children}</> : null
}

const delayedPaneLoading = <DelayedFallback delayMs={180}>{paneLoading}</DelayedFallback>
```

(Add `useState` to the React import in `routes.tsx`.)

Use `delayedPaneLoading` as the default `fallback` in `lazyRoute(...)`, on `/graph/full` (`<DelayedFallback delayMs={180}><div className="empty" role="status"><p>กำลังโหลดกราฟ…</p></div></DelayedFallback>`), and on `LazyShopF` (`<DelayedFallback delayMs={180}><div className="f p-4" role="status" aria-busy="true">กำลังโหลด…</div></DelayedFallback>`). Leave `Splash` fallbacks on `/login`, `/login/createPassword`, and `/login/resetPassword` unchanged.

- [ ] **Step 4: Add `useTransition`, delayed top progress bar, and `onIntent` wiring in `frontend-app/src/app/shells/AppShell.tsx` and `frontend-app/src/styles/f/shell.css`**

In `frontend-app/src/app/shells/AppShell.tsx`:

```tsx
import { useEffect, useState, useTransition, type ComponentProps, type ReactNode, type RefObject } from 'react'
import { preloadRouteForPath } from '@/app/routePreload'
```

Inside `AppShell`:

```tsx
  const [isPending, startTransition] = useTransition()
  const [showProgress, setShowProgress] = useState(false)
  useEffect(() => {
    if (!isPending) {
      setShowProgress(false)
      return
    }
    const id = window.setTimeout(() => setShowProgress(true), 150)
    return () => window.clearTimeout(id)
  }, [isPending])

  const locked = (t: NavTab) => !!t.ownerOnly && role === 'technician'
  const go = (t: NavTab) => {
    if (locked(t)) {
      toast.show('เฉพาะเจ้าของร้าน')
      return
    }
    startTransition(() => {
      navigate(t.to)
    })
  }
  const intent = (t: NavTab) => {
    if (!locked(t)) preloadRouteForPath(t.to)
  }
  const items: NavItemProps[] = tabs.map((t) => ({
    icon: t.icon,
    text: layout === 'desk' && t.deskLabel ? t.deskLabel : t.label,
    current: t === current,
    count: t.badge,
    locked: locked(t),
    onClick: () => go(t),
    onIntent: () => intent(t),
  }))
```

Render `{showProgress && <div className="nav-progress" aria-hidden="true" />}` as the first child of `<div className="shell" ...>`.

Pass `onIntent={(key) => { const t = tabs.find((x) => x.to === key); if (t) intent(t) }}` to `<BottomNav ... />`.

In `frontend-app/src/styles/f/shell.css` (right after `.f .shmain:focus`):

```css
/* thin top progress bar shown only when a route transition stays pending > 150 ms */
.f .nav-progress {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  z-index: 9;
  background: var(--primary);
  transform-origin: left center;
  animation: nav-progress-indeterminate 1.1s ease-in-out infinite;
  pointer-events: none;
}
@keyframes nav-progress-indeterminate {
  0% { transform: scaleX(0.08) translateX(0); }
  50% { transform: scaleX(0.45) translateX(70%); }
  100% { transform: scaleX(0.12) translateX(800%); }
}
```

- [ ] **Step 5: Run targeted tests, css guard, and typecheck**

Run (in `frontend-app/`): `npm run typecheck; npm run guard; npx vitest run src/app/routes.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend-app/src/app/routes.tsx frontend-app/src/app/shells/AppShell.tsx frontend-app/src/styles/f/shell.css frontend-app/src/app/routes.test.tsx
git commit -m "feat(frontend): wrap tab nav in startTransition with delayed progress bar and route fallback"
```

---

### Task 6: Quantize `clockMin` (1-Minute Bucket) for Heavy Pond Charts, Power & Runs Widgets

**Files:**
- Modify: `frontend-app/src/screens/pond/PondScreen.tsx`
- Modify: `frontend-app/src/screens/pond/PondScreen.parts.tsx`
- Modify: `frontend-app/src/screens/pond/PondDesk.tsx`

**Interfaces:**
- Consumes: `live.now` / `now` (unchanged 1 s tick on `PondLive`).
- Produces: `clockMin = Math.floor(now / 60_000) * 60_000` passed to minute-level chart/power/runs widgets; `React.memo` on `TempChart`, `TempChartCard`, and `RunsWidget`.

- [ ] **Step 1: Quantize `now` and memoize `TempChart` / `TempChartCard` in `PondScreen.tsx` and `PondScreen.parts.tsx`**

In `frontend-app/src/screens/pond/PondScreen.tsx`:
```tsx
  const clockMin = Math.floor(live.now / 60_000) * 60_000
```
Pass `now={clockMin}` to `<TempChartCard pondId={pondId} view={view} now={clockMin} />`.

In `frontend-app/src/screens/pond/PondScreen.parts.tsx`:
- Add `memo` import from `'react'`.
- In `PowerCardPond`:
  ```tsx
  const power = usePower(live.pondId, Math.floor(live.now / 60_000) * 60_000)
  ```
- Wrap `TempChart` with `memo(...)` and quantize `now` internally (`const winNow = Math.floor(now / 60_000) * 60_000`), passing `start={winNow - DAY_MS}` and `end={winNow}` to `<MiniChart>`.
- Wrap `TempChartCard` with `memo(...)`.

- [ ] **Step 2: Quantize `clockMin` in `PondDesk.tsx` and memoize `RunsWidget`**

In `frontend-app/src/screens/pond/PondDesk.tsx`:
- Import `memo` from `'react'`.
- Wrap `RunsWidget` with `const RunsWidget = memo(function RunsWidget({ pondId, now }: { pondId: string; now: number }) { ... })`.
- Inside `PondDesk`:
  ```tsx
  const clockMin = Math.floor(now / 60_000) * 60_000
  ```
  Pass `now={clockMin}` to `<PowerWidget ... />`, `<ChartWidget ... />`, and `<RunsWidget ... />`. Keep exact 1-second `now` on `<OtherDevices ... />` (wash countdown).

- [ ] **Step 3: Run typecheck and pond tests**

Run (in `frontend-app/`): `npm run typecheck; npx vitest run src/screens/pond/route.test.tsx src/pond/usePond.test.tsx`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend-app/src/screens/pond/PondScreen.tsx frontend-app/src/screens/pond/PondScreen.parts.tsx frontend-app/src/screens/pond/PondDesk.tsx
git commit -m "perf(frontend): quantize chart, power, and runs widgets to 1-minute clockMin"
```

---

### Task 7: Theme-Aware HTML App Shell (`index.html`), Cleanup in `App.tsx`, and Role-Safe Parallel Boot (`main.tsx`)

**Files:**
- Modify: `frontend-app/index.html`
- Modify: `frontend-app/src/app/App.tsx`
- Modify: `frontend-app/src/main.tsx`

**Interfaces:**
- Consumes: `fp.display` JSON in `localStorage` (theme only; never telemetry or user data), `shouldPreloadRoutes()` and `preloadRouteForPath()` from `./app/routePreload`.
- Produces: instant light (`#FFFFFF`) / dark (`#0E131C`) boot shell matching `src/styles/tokens.ts` (`page` token), cleaned up via `delete document.documentElement.dataset.bootTheme` on `App` commit.

- [ ] **Step 1: Add theme-aware inline `<script>`, scoped `<style>`, and `.boot-shell` markup in `frontend-app/index.html`**

Insert inside `<head>` before `<title>`:

```html
    <script>
      (function () {
        var theme = 'light';
        try {
          if (!window.location.pathname.startsWith('/login')) {
            var raw = localStorage.getItem('fp.display');
            var parsed = raw ? JSON.parse(raw) : null;
            var t = parsed && parsed.theme;
            if (t === 'dark') theme = 'dark';
            else if (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches) theme = 'dark';
          }
        } catch (e) {}
        document.documentElement.dataset.bootTheme = theme;
      })();
    </script>
    <style>
      html[data-boot-theme="light"], html[data-boot-theme="light"] body { background: #FFFFFF; color: #13213D; }
      html[data-boot-theme="dark"], html[data-boot-theme="dark"] body { background: #0E131C; color: #E9EEF6; }
      .boot-shell { min-height: 100vh; min-height: 100dvh; display: flex; align-items: center; justify-content: center; }
      .boot-spin { width: 22px; height: 22px; border-radius: 50%; border: 2px solid currentColor; border-top-color: transparent; opacity: 0.45; animation: boot-rot 0.7s linear infinite; }
      @keyframes boot-rot { to { transform: rotate(360deg); } }
    </style>
```

Update `<body>`:

```html
    <div id="root"><div class="boot-shell" aria-hidden="true"><div class="boot-spin"></div></div></div>
```

- [ ] **Step 2: Clean up `data-boot-theme` inside `App.tsx` mount effect**

In `frontend-app/src/app/App.tsx`, import `useEffect` and add:

```tsx
  useEffect(() => {
    delete document.documentElement.dataset.bootTheme
  }, [])
```

- [ ] **Step 3: Add role-safe parallel boot preloading in `frontend-app/src/main.tsx`**

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './app/App'
import { preloadRouteForPath, shouldPreloadRoutes } from './app/routePreload'
import { createAppRouter } from './app/routes'
import { createBrowserNotifyClient } from './notify/client'
import { createBrowserTbClient } from './tb/browser'

if (shouldPreloadRoutes()) {
  const path = window.location.pathname
  if (path.startsWith('/shop')) {
    preloadRouteForPath('/shop')
  } else if (
    path.startsWith('/pond/') ||
    path.startsWith('/graph') ||
    path.startsWith('/alerts') ||
    path.startsWith('/settings')
  ) {
    preloadRouteForPath('/graph')
    preloadRouteForPath('/alerts')
    preloadRouteForPath('/settings')
  }
}

const tb = createBrowserTbClient()
const notify = createBrowserNotifyClient(tb)
const router = createAppRouter({})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App tb={tb} notify={notify} router={router} />
  </StrictMode>,
)
```

- [ ] **Step 4: Run Full Fast Gate verification**

Run (in `frontend-app/`):
1. `npm run typecheck`
2. `npm run lint`
3. `npm run guard`
4. `npx vitest run src/pond/pondStore.test.ts src/pond/usePond.test.tsx src/screens/pond/route.test.tsx src/app/routes.test.tsx`
5. `npm run build` (with `BypassSandbox: true` if Windows sandbox hits `vite-plugin-pwa` `EPERM`)
6. `npm run size`

Expected: typecheck exit 0, lint 0 errors, guard all pass, targeted Vitest all pass, build exit 0, size Initial JS < `250 KB` gzip.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/index.html frontend-app/src/app/App.tsx frontend-app/src/main.tsx
git commit -m "feat(frontend): add theme-aware boot shell and role-safe parallel route preload"
```

---

## Self-Review Check

1. **Spec coverage:**
   - §1 WS Grace Timer (`WS_GRACE_MS = 20_000`), LRU cap (`WS_GRACE_MAX = 2`), `linkDownAt` tracking, `usePond` `linkLost` accuracy → Task 1.
   - §2 Direct customer `บ่อ` tab link (`lastPond`, `also: ['/pond']`) → Task 2.
   - §3 `STALE_TIME.history = 60_000` applied to `TempChart`, `useRuns`, `usePower`, `useGraphData` → Task 3.
   - §4 `preloadRouteForPath`, secondary loader map, `onIntent` (`BottomNav` + `SideNav`/`SideRail`), faster idle preload (`600ms` / `250ms`) → Task 4.
   - §5 `useTransition` + thin top progress bar (`150 ms`, `var(--primary)`) + `DelayedFallback` (`180 ms`) → Task 5.
   - §6 `clockMin` quantization for `TempChart`, `TempChartCard`, `PowerCardPond`/`usePower`, `PowerWidget`, `ChartWidget`, `RunsWidget`; no ineffective `React.memo` on `TempCard`/`PhCard`/`CoolCard` → Task 6.
   - §7 Theme-aware `index.html` boot shell (`/login` forced `'light'`, `#FFFFFF`/`#0E131C` matching `tokens.ts`), `data-boot-theme` cleanup in `App.tsx`, role-safe parallel preload in `main.tsx` → Task 7.
2. **Placeholder scan:** No TBD/TODO, no missing code blocks, no hand-wavy test descriptions.
3. **Type consistency:** `WS_GRACE_MS`, `WS_GRACE_MAX`, `linkDownAt`, `STALE_TIME.history`, `preloadRouteForPath`, `shouldPreloadRoutes`, `preloadMainRoutes`, `DelayedFallback`, and `onIntent` match identically across all tasks.
4. **Cycle check:** `routePreload.ts` sits cleanly below `routes.tsx`, `AppShell.tsx`, and `main.tsx` — zero circular dependencies.
