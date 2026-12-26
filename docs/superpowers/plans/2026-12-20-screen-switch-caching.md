# Screen-Switch Performance & In-Memory Caching Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate loading flashes, duplicate WebSocket connections, and redundant REST requests during screen switches and app startup using an in-memory ref-counted pond store, tuned TanStack Query `staleTime` values, bounded `PondIndex` waiting, and role-based idle route chunk preloading.

**Architecture:** A `WeakMap<TbClient, Map<string, PondEntry>>` hub (`src/pond/pondStore.ts`) owns one WebSocket and newest-`ts` merged snapshot per `(TbClient, deviceId)` in memory for the session, cleared on logout and between tests. `usePond` reads cached state synchronously on mount and subscribes with ref-counting; `usePonds` seeds snapshots into the store and applies centralized `STALE_TIME` constants from `src/app/queryKeys.ts`. `PondIndex` skips waiting for single-pond accounts and caps multi-pond waits at `2_000 ms`, while `SignedInShell` preloads primary tab chunks during browser idle time unless Data Saver is enabled.

**Tech Stack:** React 19, TypeScript, TanStack Query v5, React Router v8, Vitest, Testing Library, Vite.

**Spec:** [`docs/superpowers/specs/2026-12-20-screen-switch-caching-design.md`](../specs/2026-12-20-screen-switch-caching-design.md)

## Global Constraints

- Scope: `frontend-app/` only (do not touch `firmware/`, `thingsboard/`, or `notify/`).
- Stay on the current branch — do not create a new branch or worktree, and do not push/merge/open a PR.
- Zero `localStorage` persistence of sensor telemetry or `currentUser` (`src/pwa.ts` invariant preserved).
- Zero new npm dependencies; initial entry JS must remain `< 250 KB` gzip (`npm run size`).
- Preserve `src/arch.test.ts` invariants: TanStack Query keys built only in `src/app/queryKeys.ts`, `fetch`/`WebSocket` only in `src/tb/` and `src/notify/client.ts`.
- Preserve telemetry integrity: `readNumber(v, fault)` untouched; existing 10 s `linkLost` behavior in `usePond` preserved; cached values shown normally during brief reconnect (no forced `"ค่าเก่า"` flash).
- Exact constants: `SNAPSHOT_STALE_MS = 30_000`, `STALE_TIME.static = 5 * 60_000`, `STALE_TIME.summary = 30_000`, `MULTI_POND_WAIT_MS = 2_000`.
- All `npm`/`npx` commands run inside `frontend-app/`.

---

## File Structure

- **Create:** `frontend-app/src/pond/pondStore.ts` — ref-counted WebSocket & in-memory snapshot cache keyed by `(TbClient, deviceId)`.
- **Create:** `frontend-app/src/pond/pondStore.test.ts` — unit tests covering ref-counting, caching, newest-`ts` merge, dedupe, stale refresh, empty `deviceId`, reset, and client isolation.
- **Modify:** `frontend-app/src/app/session.tsx` — call `resetPondCache()` inside `tb.onLogout(...)`.
- **Modify:** `frontend-app/src/test/setup.ts` — call `resetPondCache()` inside `afterEach(...)`.
- **Modify:** `frontend-app/src/pond/usePond.ts` — read/subscribe through `pondStore`, guard `deviceId === ''` on both `subscribePond` and `useQuery(qk.alarms)`.
- **Modify:** `frontend-app/src/pond/usePond.test.tsx` — add cache reuse across unmount/remount, duplicate consumer sharing, and empty `deviceId` tests.
- **Modify:** `frontend-app/src/app/queryKeys.ts` — export `STALE_TIME`.
- **Modify:** `frontend-app/src/pond/usePonds.ts` — apply `STALE_TIME.static` / `STALE_TIME.summary` and call `seedPondSnapshot(tb, p.id, s)`.
- **Modify:** `frontend-app/src/alerts/useAlerts.ts`, `frontend-app/src/settings/useDisplay.tsx`, `frontend-app/src/shop/useShopPonds.ts`, `frontend-app/src/shop/useShopProfile.ts`, `frontend-app/src/app/shells/shopChrome.tsx`, `frontend-app/src/screens/shop/ShopPondsScreen.tsx`, `frontend-app/src/screens/shop/ShopPondScreen.tsx` — apply `STALE_TIME.static` / `STALE_TIME.summary`.
- **Modify:** `frontend-app/src/screens/pond/PondIndex.tsx` — immediate redirect when `ponds.length === 1`; `2_000 ms` cap when `ponds.length > 1`.
- **Modify:** `frontend-app/src/screens/pond/route.test.tsx` — update stale-list refetch clock offset from `11_000` to `5 * 60_000 + 1_000`, and add `PondIndex` single-pond + multi-pond cap tests.
- **Modify:** `frontend-app/src/app/routes.tsx` — shared dynamic-import loaders, exported `preloadMainRoutes(role)` with `saveData` guard, scheduled in `SignedInShell` on idle.
- **Modify:** `frontend-app/src/app/routes.test.tsx` — tests for `preloadMainRoutes` (`saveData` skip, rejected import swallowing).

---

### Task 1: Shared In-Memory Pond Store (`pondStore.ts`) & Cleanup Hooks

**Files:**
- Create: `frontend-app/src/pond/pondStore.ts`
- Create: `frontend-app/src/pond/pondStore.test.ts`
- Modify: `frontend-app/src/app/session.tsx:1-68`
- Modify: `frontend-app/src/test/setup.ts:1-79`

**Interfaces:**
- Consumes: `TbClient` (`@/tb/client`), `DeviceSnapshot`, `TsValue` (`@/tb/live`).
- Produces (consumed by Tasks 2 and 3):
  - `export const SNAPSHOT_STALE_MS = 30_000`
  - `export interface PondSnapshotState { snapshot: DeviceSnapshot | null; snapshotAt: number; linkUp: boolean; readFailed: boolean }`
  - `export function getPondSnapshotState(tb: TbClient, deviceId: string): PondSnapshotState`
  - `export function subscribePond(tb: TbClient, deviceId: string, listener: () => void): () => void`
  - `export function refreshPondSnapshot(tb: TbClient, deviceId: string, opts?: { force?: boolean }): Promise<void>`
  - `export function seedPondSnapshot(tb: TbClient, deviceId: string, snapshot: DeviceSnapshot, ts?: number): void`
  - `export function resetPondCache(): void`

- [ ] **Step 1: Write failing unit tests in `frontend-app/src/pond/pondStore.test.ts`**

```ts
import { vi } from 'vitest'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import {
  getPondSnapshotState,
  refreshPondSnapshot,
  resetPondCache,
  seedPondSnapshot,
  SNAPSHOT_STALE_MS,
  subscribePond,
} from './pondStore'

const NOW = 1_700_000_000_000

test('multiple subscribers share one WebSocket and close it when the last unsubscribes', () => {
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
  expect(tb.subscribers('d1')).toBe(0)
})

test('cached snapshot remains available after unsubscribe and skips fresh REST refetch', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  try {
    const tb = createFakeTb({
      snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.5 }, server: { active: true } }, NOW) },
    })
    const snapSpy = vi.spyOn(tb, 'snapshot')
    const stop1 = subscribePond(tb, 'd1', () => {})
    await vi.runAllTimersAsync()
    expect(snapSpy).toHaveBeenCalledTimes(1)
    expect(getPondSnapshotState(tb, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.5)

    stop1()
    expect(getPondSnapshotState(tb, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.5)
    expect(getPondSnapshotState(tb, 'd1').linkUp).toBe(false)

    // Within SNAPSHOT_STALE_MS: no REST refetch
    const stop2 = subscribePond(tb, 'd1', () => {})
    await vi.runAllTimersAsync()
    expect(snapSpy).toHaveBeenCalledTimes(1)
    stop2()

    // Past SNAPSHOT_STALE_MS: triggers background REST refetch
    vi.setSystemTime(NOW + SNAPSHOT_STALE_MS + 1)
    const stop3 = subscribePond(tb, 'd1', () => {})
    await vi.runAllTimersAsync()
    expect(snapSpy).toHaveBeenCalledTimes(2)
    stop3()
  } finally {
    vi.useRealTimers()
  }
})

test('refreshPondSnapshot deduplicates concurrent calls and honours force', async () => {
  let resolveSnap!: (s: ReturnType<typeof makeSnapshot>) => void
  const tb = createFakeTb()
  const snapSpy = vi.spyOn(tb, 'snapshot').mockImplementation(
    () => new Promise((r) => { resolveSnap = r }),
  )

  const p1 = refreshPondSnapshot(tb, 'd1')
  const p2 = refreshPondSnapshot(tb, 'd1')
  expect(snapSpy).toHaveBeenCalledTimes(1)

  resolveSnap(makeSnapshot({ telemetry: { water_ph: 7.2 } }, NOW))
  await Promise.all([p1, p2])
  expect(getPondSnapshotState(tb, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.2)

  // Non-forced refresh is skipped when fresh
  await refreshPondSnapshot(tb, 'd1')
  expect(snapSpy).toHaveBeenCalledTimes(1)

  // Forced refresh runs even when fresh
  const p3 = refreshPondSnapshot(tb, 'd1', { force: true })
  expect(snapSpy).toHaveBeenCalledTimes(2)
  resolveSnap(makeSnapshot({ telemetry: { water_ph: 7.3 } }, NOW + 1000))
  await p3
  expect(getPondSnapshotState(tb, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.3)
})

test('seedPondSnapshot preserves newer WS timestamps and keeps REST-only server attrs', () => {
  const tb = createFakeTb({
    snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.0 }, server: { active: true } }, NOW) },
  })
  const stop = subscribePond(tb, 'd1', () => {})
  tb.push('d1', makeSnapshot({ telemetry: { water_ph: 7.8 } }, NOW + 5000))

  // Older telemetry must not regress water_ph, while REST-only server.tech and server.rule_meta are added
  seedPondSnapshot(
    tb,
    'd1',
    makeSnapshot({ telemetry: { water_ph: 7.1 }, server: { tech: { name: 'เอก', phone: '081' }, rule_meta: {} } }, NOW + 1000),
    NOW + 1000,
  )
  const snap = getPondSnapshotState(tb, 'd1').snapshot
  expect(snap?.telemetry.water_ph?.value).toBe(7.8)
  expect(snap?.server.tech?.value).toEqual({ name: 'เอก', phone: '081' })
  expect(snap?.server.rule_meta).toBeDefined()
  stop()
})

test('empty deviceId never opens a WebSocket or calls tb.snapshot', async () => {
  const tb = createFakeTb()
  const subSpy = vi.spyOn(tb, 'subscribe')
  const snapSpy = vi.spyOn(tb, 'snapshot')
  const stop = subscribePond(tb, '', () => {})
  await refreshPondSnapshot(tb, '', { force: true })
  seedPondSnapshot(tb, '', makeSnapshot({ telemetry: { water_ph: 7 } }, NOW))
  expect(subSpy).not.toHaveBeenCalled()
  expect(snapSpy).not.toHaveBeenCalled()
  expect(getPondSnapshotState(tb, '').snapshot).toBeNull()
  stop()
})

test('resetPondCache closes active sockets and clears entries', () => {
  const tb = createFakeTb({
    snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.6 } }, NOW) },
  })
  subscribePond(tb, 'd1', () => {})
  expect(tb.subscribers('d1')).toBe(1)
  seedPondSnapshot(tb, 'd1', makeSnapshot({ telemetry: { water_ph: 7.6 } }, NOW), NOW)
  expect(getPondSnapshotState(tb, 'd1').snapshot).not.toBeNull()

  resetPondCache()
  expect(tb.subscribers('d1')).toBe(0)
  expect(getPondSnapshotState(tb, 'd1').snapshot).toBeNull()
})

test('distinct TbClient instances do not share cached snapshots', () => {
  const tb1 = createFakeTb()
  const tb2 = createFakeTb()
  seedPondSnapshot(tb1, 'd1', makeSnapshot({ telemetry: { water_ph: 7.1 } }, NOW), NOW)
  expect(getPondSnapshotState(tb1, 'd1').snapshot?.telemetry.water_ph?.value).toBe(7.1)
  expect(getPondSnapshotState(tb2, 'd1').snapshot).toBeNull()
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend-app/`): `npx vitest run src/pond/pondStore.test.ts`
Expected: FAIL with cannot resolve `./pondStore`.

- [ ] **Step 3: Implement `frontend-app/src/pond/pondStore.ts`**

```ts
import type { DeviceSnapshot, TbClient, TsValue } from '@/tb/client'

/** Matches the board's 30 s heartbeat and STALE_TIME.summary. */
export const SNAPSHOT_STALE_MS = 30_000

export interface PondSnapshotState {
  snapshot: DeviceSnapshot | null
  snapshotAt: number
  linkUp: boolean
  readFailed: boolean
}

interface PondEntry extends PondSnapshotState {
  stopWs: (() => void) | null
  refCount: number
  inflightSnapshot: Promise<void> | null
  listeners: Set<() => void>
}

const EMPTY_STATE: PondSnapshotState = {
  snapshot: null,
  snapshotAt: 0,
  linkUp: false,
  readFailed: false,
}

const clientMaps = new WeakMap<TbClient, Map<string, PondEntry>>()
const allMaps = new Set<Map<string, PondEntry>>()

function mapFor(tb: TbClient): Map<string, PondEntry> {
  let m = clientMaps.get(tb)
  if (!m) {
    m = new Map<string, PondEntry>()
    clientMaps.set(tb, m)
    allMaps.add(m)
  }
  return m
}

function entryFor(tb: TbClient, deviceId: string): PondEntry {
  const m = mapFor(tb)
  let e = m.get(deviceId)
  if (!e) {
    e = {
      snapshot: null,
      snapshotAt: 0,
      linkUp: false,
      readFailed: false,
      stopWs: null,
      refCount: 0,
      inflightSnapshot: null,
      listeners: new Set(),
    }
    m.set(deviceId, e)
  }
  return e
}

function notify(e: PondEntry) {
  e.listeners.forEach((cb) => cb())
}

function mergeBucket(base: Record<string, TsValue>, incoming: Record<string, TsValue>): Record<string, TsValue> {
  const out: Record<string, TsValue> = { ...base }
  for (const [k, v] of Object.entries(incoming)) {
    const prev = out[k]
    if (!prev || v.ts >= prev.ts) out[k] = v
  }
  return out
}

function mergeSnapshotNewest(base: DeviceSnapshot | null, incoming: DeviceSnapshot): DeviceSnapshot {
  if (!base) return incoming
  return {
    telemetry: mergeBucket(base.telemetry, incoming.telemetry),
    client: mergeBucket(base.client, incoming.client),
    server: mergeBucket(base.server, incoming.server),
  }
}

function startSocket(tb: TbClient, deviceId: string, e: PondEntry) {
  if (e.stopWs) return
  e.stopWs = tb.subscribe(
    deviceId,
    (s) => {
      e.snapshot = mergeSnapshotNewest(e.snapshot, s)
      notify(e)
    },
    (up) => {
      if (e.linkUp === up) return
      e.linkUp = up
      notify(e)
    },
  )
}

export function getPondSnapshotState(tb: TbClient, deviceId: string): PondSnapshotState {
  if (!deviceId) return EMPTY_STATE
  const e = clientMaps.get(tb)?.get(deviceId)
  if (!e) return EMPTY_STATE
  return {
    snapshot: e.snapshot,
    snapshotAt: e.snapshotAt,
    linkUp: e.linkUp,
    readFailed: e.readFailed,
  }
}

export function refreshPondSnapshot(tb: TbClient, deviceId: string, opts?: { force?: boolean }): Promise<void> {
  if (!deviceId) return Promise.resolve()
  const e = entryFor(tb, deviceId)
  if (opts?.force) {
    e.readFailed = false
    if (e.refCount > 0 && !e.stopWs) startSocket(tb, deviceId, e)
    notify(e)
  }
  if (!opts?.force && e.snapshot && Date.now() - e.snapshotAt < SNAPSHOT_STALE_MS) {
    return Promise.resolve()
  }
  if (e.inflightSnapshot) return e.inflightSnapshot
  const p = tb
    .snapshot(deviceId)
    .then(
      (s) => {
        e.snapshot = mergeSnapshotNewest(e.snapshot, s)
        e.snapshotAt = Date.now()
        e.readFailed = false
        notify(e)
      },
      () => {
        e.readFailed = true
        notify(e)
      },
    )
    .finally(() => {
      e.inflightSnapshot = null
    })
  e.inflightSnapshot = p
  return p
}

export function seedPondSnapshot(tb: TbClient, deviceId: string, snapshot: DeviceSnapshot, ts = Date.now()): void {
  if (!deviceId) return
  const e = entryFor(tb, deviceId)
  e.snapshot = mergeSnapshotNewest(e.snapshot, snapshot)
  e.snapshotAt = Math.max(e.snapshotAt, ts)
  e.readFailed = false
  notify(e)
}

export function subscribePond(tb: TbClient, deviceId: string, listener: () => void): () => void {
  if (!deviceId) return () => {}
  const e = entryFor(tb, deviceId)
  e.listeners.add(listener)
  e.refCount += 1
  if (e.refCount === 1) startSocket(tb, deviceId, e)
  if (!e.snapshot || Date.now() - e.snapshotAt >= SNAPSHOT_STALE_MS) {
    void refreshPondSnapshot(tb, deviceId)
  }
  return () => {
    e.listeners.delete(listener)
    e.refCount = Math.max(0, e.refCount - 1)
    if (e.refCount === 0) {
      const stop = e.stopWs
      e.stopWs = null
      e.linkUp = false
      stop?.()
    }
  }
}

export function resetPondCache(): void {
  for (const m of allMaps) {
    for (const e of m.values()) {
      const stop = e.stopWs
      e.stopWs = null
      e.refCount = 0
      e.listeners.clear()
      stop?.()
    }
    m.clear()
  }
  allMaps.clear()
}
```

- [ ] **Step 4: Wire `resetPondCache()` into `frontend-app/src/app/session.tsx` and `frontend-app/src/test/setup.ts`**

In `frontend-app/src/app/session.tsx`:
```ts
import { resetPondCache } from '@/pond/pondStore'
```
Inside `tb.onLogout(() => { ... })`, add `resetPondCache()` right after `resetCommandWaits()`.

In `frontend-app/src/test/setup.ts`:
```ts
import { resetPondCache } from '@/pond/pondStore'
```
Inside `afterEach(() => { ... })`, add `resetPondCache()` right after `resetCommandWaits()`.

- [ ] **Step 5: Run tests to verify pass**

Run (in `frontend-app/`): `npx vitest run src/pond/pondStore.test.ts`
Expected: PASS (7/7 tests).

- [ ] **Step 6: Commit Task 1**

```bash
git add frontend-app/src/pond/pondStore.ts frontend-app/src/pond/pondStore.test.ts frontend-app/src/app/session.tsx frontend-app/src/test/setup.ts
git commit -m "feat(frontend): add shared in-memory pondStore with ref-counted sockets"
```

---

### Task 2: Migrate `usePond` to `pondStore` & Guard Empty `deviceId`

**Files:**
- Modify: `frontend-app/src/pond/usePond.ts:1-132`
- Modify: `frontend-app/src/pond/usePond.test.tsx:1-127`

**Interfaces:**
- Consumes: `getPondSnapshotState`, `subscribePond`, `refreshPondSnapshot` (`@/pond/pondStore`), `STALE_TIME` (Task 3 adds `STALE_TIME` to `@/app/queryKeys`; in Task 2 keep `staleTime: 30_000` inline and swap to `STALE_TIME.summary` in Task 3 so Task 2 compiles cleanly on its own!).
- Produces: existing `PondLive` interface and `usePond(deviceId: string): PondLive` signature unchanged.

- [ ] **Step 1: Add failing tests to `frontend-app/src/pond/usePond.test.tsx`**

Append these tests to `frontend-app/src/pond/usePond.test.tsx`:
```ts
test('usePond returns cached snapshot immediately when remounted for the same pond', async () => {
  const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.4 }, server: { active: true } }, NOW) } })
  const snapSpy = vi.spyOn(tb, 'snapshot')
  const wrap = wrapper(tb)
  const first = renderHook(() => usePond('d1'), { wrapper: wrap })
  await waitFor(() => expect(first.result.current.loading).toBe(false))
  expect(first.result.current.view.ph.value).toBe(7.4)
  first.unmount()

  const second = renderHook(() => usePond('d1'), { wrapper: wrap })
  expect(second.result.current.loading).toBe(false)
  expect(second.result.current.view.ph.value).toBe(7.4)
  expect(snapSpy).toHaveBeenCalledTimes(1)
})

test('usePond with empty deviceId does not open a socket or query alarms', async () => {
  const tb = createFakeTb()
  const subSpy = vi.spyOn(tb, 'subscribe')
  const snapSpy = vi.spyOn(tb, 'snapshot')
  const alarmSpy = vi.spyOn(tb, 'activeAlarms')
  const { result } = renderHook(() => usePond(''), { wrapper: wrapper(tb) })
  expect(result.current.loading).toBe(true)
  expect(subSpy).not.toHaveBeenCalled()
  expect(snapSpy).not.toHaveBeenCalled()
  expect(alarmSpy).not.toHaveBeenCalled()
})

test('two simultaneous usePond calls for the same pond share one WebSocket', () => {
  const tb = createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: { water_ph: 7.2 }, server: { active: true } }, NOW) } })
  const wrap = wrapper(tb)
  const a = renderHook(() => usePond('d1'), { wrapper: wrap })
  const b = renderHook(() => usePond('d1'), { wrapper: wrap })
  expect(tb.subscribers('d1')).toBe(1)
  a.unmount()
  expect(tb.subscribers('d1')).toBe(1)
  b.unmount()
  expect(tb.subscribers('d1')).toBe(0)
})
```

- [ ] **Step 2: Run test to verify new tests fail**

Run (in `frontend-app/`): `npx vitest run src/pond/usePond.test.tsx`
Expected: FAIL on the 3 new tests (`second.result.current.loading` is `true`, empty `deviceId` calls `tb.subscribe`/`tb.snapshot`/`tb.activeAlarms`, duplicate calls open 2 subscribers).

- [ ] **Step 3: Refactor `frontend-app/src/pond/usePond.ts` to use `pondStore`**

```ts
import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { derivePond, type PondView } from '@/domain/pond'
import { dryRunState } from '@/domain/values'
import type { DeviceSnapshot, TbAlarm } from '@/tb/client'
import { useTb } from '@/tb/context'
import { emptySnapshot } from '@/tb/live'
import { qk } from '@/app/queryKeys'
import { getPondSnapshotState, refreshPondSnapshot, subscribePond } from './pondStore'

/** the socket has been down this long: values that still look fresh may no longer be true */
const LINK_LOST_AFTER_MS = 10_000

export interface PondLive {
  snapshot: DeviceSnapshot
  alarms: TbAlarm[]
  view: PondView
  /** ticks every second so countdowns and "4 วินาทีที่แล้ว" stay true */
  now: number
  /** the live socket is up */
  linkUp: boolean
  /** nothing has arrived yet for this pond */
  loading: boolean
  /** nothing has arrived and the first read failed (socket down too): show an error with a retry, not the splash */
  loadFailed: boolean
  /** read the pond again after a failed first load */
  reload(): void
  reloadAlarms(): void
  /** live ref to the newest snapshot received for this pond, even across child route swaps */
  latestSnapshot(): DeviceSnapshot
}

/** Live values of one pond (shared ref-counted WebSocket + in-memory cache), its active alarms, and the derived view. */
export function usePond(deviceId: string): PondLive {
  const tb = useTb()
  const [, setTick] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [linkLost, setLinkLost] = useState(false)
  const latest = useRef<DeviceSnapshot>(emptySnapshot())

  useEffect(() => {
    setLinkLost(false)
    if (!deviceId) return
    const stop = subscribePond(tb, deviceId, () => setTick((n) => n + 1))
    return stop
  }, [tb, deviceId])

  const state = getPondSnapshotState(tb, deviceId)
  const snapshot = useMemo(() => state.snapshot ?? emptySnapshot(), [state.snapshot])
  latest.current = snapshot
  const linkUp = state.linkUp

  // a link that is not up for 10 s (lost, or never came up): the page stops saying it is live
  useEffect(() => {
    if (!deviceId || linkUp) {
      setLinkLost(false)
      return
    }
    const t = setTimeout(() => setLinkLost(true), LINK_LOST_AFTER_MS)
    return () => clearTimeout(t)
  }, [linkUp, deviceId])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const alarmsQ = useQuery({
    queryKey: qk.alarms(deviceId),
    queryFn: () => tb.activeAlarms(deviceId),
    enabled: !!deviceId,
    staleTime: 30_000,
    refetchInterval: 30_000,
  })
  const { refetch } = alarmsQ

  const dryState = dryRunState(snapshot.telemetry.dry_run_state)
  const prevDry = useRef<{ id: string; state: string | null }>({ id: deviceId, state: null })
  useEffect(() => {
    const prev = prevDry.current
    prevDry.current = { id: deviceId, state: dryState }
    if (prev.id === deviceId && prev.state !== null && dryState !== null && prev.state !== dryState) void refetch()
  }, [deviceId, dryState, refetch])

  const alarms = useMemo(() => alarmsQ.data ?? [], [alarmsQ.data])
  const view = useMemo(() => derivePond(snapshot, alarms, now, { linkUp, linkLost }), [snapshot, alarms, now, linkUp, linkLost])
  const reload = useCallback(() => {
    void refreshPondSnapshot(tb, deviceId, { force: true })
  }, [tb, deviceId])
  const reloadAlarms = useCallback(() => {
    if (deviceId) void refetch()
  }, [deviceId, refetch])

  return {
    snapshot,
    alarms,
    view,
    now,
    linkUp,
    loading: state.snapshot === null,
    loadFailed: state.readFailed && state.snapshot === null,
    reload,
    reloadAlarms,
    latestSnapshot: () => latest.current,
  }
}
```

Note on `usePond.ts`: check `latestSnapshot()` safety and `subscribePond` re-render timing — when `stop` runs on `deviceId` change, `state` immediately reads `getPondSnapshotState(tb, deviceId)` for the new `deviceId` on that exact render (no flash of the previous pond's snapshot!).

- [ ] **Step 4: Run tests to verify pass**

Run (in `frontend-app/`): `npx vitest run src/pond/usePond.test.tsx src/pond/pondStore.test.ts`
Expected: PASS (all existing + new tests pass).

- [ ] **Step 5: Commit Task 2**

```bash
git add frontend-app/src/pond/usePond.ts frontend-app/src/pond/usePond.test.tsx
git commit -m "feat(frontend): back usePond with shared pondStore and guard empty deviceId"
```

---

### Task 3: Centralize `STALE_TIME` & Seed `pondStore` from `usePonds`

**Files:**
- Modify: `frontend-app/src/app/queryKeys.ts:40-51`
- Modify: `frontend-app/src/pond/usePonds.ts:1-60`
- Modify: `frontend-app/src/pond/usePond.ts` (switch inline `30_000` to `STALE_TIME.summary`)
- Modify: `frontend-app/src/alerts/useAlerts.ts:1-125`
- Modify: `frontend-app/src/settings/useDisplay.tsx:70-85`
- Modify: `frontend-app/src/shop/useShopPonds.ts:1-35`
- Modify: `frontend-app/src/shop/useShopProfile.ts:1-18`
- Modify: `frontend-app/src/app/shells/shopChrome.tsx:50-65`
- Modify: `frontend-app/src/screens/shop/ShopPondsScreen.tsx:285-300`
- Modify: `frontend-app/src/screens/shop/ShopPondScreen.tsx:675-690`
- Modify: `frontend-app/src/screens/pond/route.test.tsx:54-60`

**Interfaces:**
- Consumes: `seedPondSnapshot` from `@/pond/pondStore` (Task 1).
- Produces: `export const STALE_TIME = { static: 5 * 60_000, summary: 30_000 } as const` in `@/app/queryKeys`.

- [ ] **Step 1: Add `STALE_TIME` to `frontend-app/src/app/queryKeys.ts`**

Append after `qkRoot`:
```ts
export const STALE_TIME = {
  /** Structural data that rarely changes and is invalidated explicitly on mutations */
  static: 5 * 60_000,
  /** Summary and alarm data that already polls on a 30–60 s interval */
  summary: 30_000,
} as const
```

- [ ] **Step 2: Apply `STALE_TIME` and `seedPondSnapshot` across the listed hooks and screens**

- `frontend-app/src/pond/usePonds.ts`:
  - Import `STALE_TIME` from `@/app/queryKeys` and `seedPondSnapshot` from `./pondStore`.
  - Add `staleTime: STALE_TIME.static` to `qk.ponds(user?.id)`.
  - On `qk.pondSummary(p.id)`: add `staleTime: STALE_TIME.summary`, and right after `const [s, a] = await Promise.all(...)`, call `seedPondSnapshot(tb, p.id, s)`.
- `frontend-app/src/pond/usePond.ts`:
  - Import `STALE_TIME` from `@/app/queryKeys` and replace `staleTime: 30_000` with `staleTime: STALE_TIME.summary`.
- `frontend-app/src/alerts/useAlerts.ts`:
  - Import `STALE_TIME` from `@/app/queryKeys`.
  - Add `staleTime: STALE_TIME.summary` to `qk.alarms(p.id)` (`useActiveAlerts`), `qk.alarmsCleared(p.id)` (`useAlerts`), `qk.alarms(pondId)` and `qk.alarmsCleared(pondId)` (`usePondAlerts`).
- `frontend-app/src/settings/useDisplay.tsx`:
  - Import `STALE_TIME` from `@/app/queryKeys`.
  - Add `staleTime: STALE_TIME.static` to `qk.userSettings()`.
- `frontend-app/src/shop/useShopPonds.ts`:
  - Import `STALE_TIME` from `@/app/queryKeys`.
  - Add `staleTime: STALE_TIME.static` to `qk.shopDevices(user?.id)`.
- `frontend-app/src/shop/useShopProfile.ts`:
  - Import `STALE_TIME` from `@/app/queryKeys`.
  - Add `staleTime: STALE_TIME.static` to `qk.shopProfile()`.
- `frontend-app/src/app/shells/shopChrome.tsx`:
  - Import `STALE_TIME` from `@/app/queryKeys`.
  - Add `staleTime: STALE_TIME.static` to `qk.customers()` and `qk.fwPackages()`.
- `frontend-app/src/screens/shop/ShopPondsScreen.tsx`:
  - Import `STALE_TIME` from `@/app/queryKeys`.
  - Add `staleTime: STALE_TIME.static` to `qk.fwPackages()`.
- `frontend-app/src/screens/shop/ShopPondScreen.tsx`:
  - Import `STALE_TIME` from `@/app/queryKeys`.
  - Add `staleTime: STALE_TIME.static` to `qk.customers()`.

- [ ] **Step 3: Update stale-list test offset in `frontend-app/src/screens/pond/route.test.tsx:55-58`**

Change:
```ts
  // the cached list is past its 10 s staleTime, so opening the pond page refetches it in the background
  const realNow = Date.now.bind(Date)
  const later = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 11_000)
```
To:
```ts
  // the cached list is past its 5 m STALE_TIME.static, so opening the pond page refetches it in the background
  const realNow = Date.now.bind(Date)
  const later = vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 5 * 60_000 + 1_000)
```

- [ ] **Step 4: Run targeted tests**

Run (in `frontend-app/`):
`npx vitest run src/pond/usePond.test.tsx src/pond/pondStore.test.ts src/alerts/useAlerts.test.tsx src/settings/useDisplay.test.tsx src/screens/pond/route.test.tsx src/screens/shop/shopPond.test.tsx`
Expected: PASS across all 6 test files.

- [ ] **Step 5: Commit Task 3**

```bash
git add frontend-app/src/app/queryKeys.ts frontend-app/src/pond/usePonds.ts frontend-app/src/pond/usePond.ts frontend-app/src/alerts/useAlerts.ts frontend-app/src/settings/useDisplay.tsx frontend-app/src/shop/useShopPonds.ts frontend-app/src/shop/useShopProfile.ts frontend-app/src/app/shells/shopChrome.tsx frontend-app/src/screens/shop/ShopPondsScreen.tsx frontend-app/src/screens/shop/ShopPondScreen.tsx frontend-app/src/screens/pond/route.test.tsx
git commit -m "feat(frontend): tune query staleTime and seed pondStore from usePonds"
```

---

### Task 4: Reduce Cold-Start Waterfall in `PondIndex`

**Files:**
- Modify: `frontend-app/src/screens/pond/PondIndex.tsx:1-25`
- Modify: `frontend-app/src/screens/pond/route.test.tsx`

**Interfaces:**
- Consumes: `usePonds`, `choosePond`, `lastPond` (`@/pond/usePonds`).
- Produces: `export const MULTI_POND_WAIT_MS = 2_000` (exported or internal constant) and updated `PondIndex` behavior: immediate redirect when `ponds.length === 1`; wait for `settled` capped at `2_000 ms` when `ponds.length > 1`.

- [ ] **Step 1: Add failing tests to `frontend-app/src/screens/pond/route.test.tsx`**

Append to `frontend-app/src/screens/pond/route.test.tsx`:
```ts
test('PondIndex redirects immediately when the account has a single pond even before snapshot settles', async () => {
  const tb = createFakeTb({
    ponds: [{ id: 'p1', name: 'fishpump-000001', label: 'บ่อเดียว' }],
    snapshots: { p1: okSnapshot(NOW) },
  })
  tb.snapshot = () => new Promise(() => {}) // never resolves
  const { router } = renderApp(tb, '/pond')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
})

test('PondIndex caps waiting for settled summaries at 2 s when multiple ponds exist', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = twoPonds()
    tb.snapshot = () => new Promise(() => {}) // never resolves
    const { router } = renderApp(tb, '/pond')
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond'))
    await act(async () => {
      vi.advanceTimersByTime(1_500)
    })
    expect(router.state.location.pathname).toBe('/pond')
    await act(async () => {
      vi.advanceTimersByTime(600)
    })
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
  } finally {
    vi.useRealTimers()
  }
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend-app/`): `npx vitest run src/screens/pond/route.test.tsx`
Expected: FAIL on both new `PondIndex` tests (both remain stuck on `/pond`).

- [ ] **Step 3: Update `frontend-app/src/screens/pond/PondIndex.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
// ...existing imports unchanged...

const MULTI_POND_WAIT_MS = 2_000

/** /pond: open the pond in danger, else the last one chosen, else the first by name (board ข7); doc 3 5 "ยังไม่มีบ่อ" when there is none. */
export function PondIndex() {
  const { ponds, loading, settled, error, retry } = usePonds()
  const [waited, setWaited] = useState(false)

  useEffect(() => {
    if (loading || settled || ponds.length <= 1) return
    const id = window.setTimeout(() => setWaited(true), MULTI_POND_WAIT_MS)
    return () => window.clearTimeout(id)
  }, [loading, settled, ponds.length])

  if (error) return <PageFrame title="บ่อ" state="loadError" onRetry={retry}>{null}</PageFrame>
  if (loading) return <PageFrame title="บ่อ" state="loading">{null}</PageFrame>
  if (ponds.length === 1) return <Navigate to={`/pond/${ponds[0].id}`} replace />
  if (!settled && !waited) return <PageFrame title="บ่อ" state="loading">{null}</PageFrame>
  const pick = choosePond(ponds, lastPond())
  if (pick) return <Navigate to={`/pond/${pick.id}`} replace />
  return <NoPond onRetry={retry} />
}
```

- [ ] **Step 4: Run tests to verify pass**

Run (in `frontend-app/`): `npx vitest run src/screens/pond/route.test.tsx`
Expected: PASS (all tests including both new `PondIndex` tests).

- [ ] **Step 5: Commit Task 4**

```bash
git add frontend-app/src/screens/pond/PondIndex.tsx frontend-app/src/screens/pond/route.test.tsx
git commit -m "feat(frontend): skip single-pond wait and cap multi-pond wait in PondIndex"
```

---

### Task 5: Role-Based Idle Route Chunk Preloading & Final Fast Gate

**Files:**
- Modify: `frontend-app/src/app/routes.tsx:18-125`
- Modify: `frontend-app/src/app/routes.test.tsx`

**Interfaces:**
- Consumes: `useSession` (`@/app/session`), `archived` (`@/app/features`), `Role` (`@/domain/permissions`).
- Produces: `export function preloadMainRoutes(role: Role | null): void` (called from `SignedInShell` on idle unless `navigator.connection?.saveData === true`).

- [ ] **Step 1: Add failing test for `preloadMainRoutes` to `frontend-app/src/app/routes.test.tsx`**

Append to `frontend-app/src/app/routes.test.tsx`:
```ts
import { preloadMainRoutes, shouldPreloadRoutes } from '@/app/routes'

test('shouldPreloadRoutes returns false when navigator.connection.saveData is true', () => {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  const prev = nav.connection
  Object.defineProperty(nav, 'connection', { configurable: true, value: { saveData: true } })
  try {
    expect(shouldPreloadRoutes()).toBe(false)
    expect(() => preloadMainRoutes('customer')).not.toThrow()
  } finally {
    Object.defineProperty(nav, 'connection', { configurable: true, value: prev })
  }
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend-app/`): `npx vitest run src/app/routes.test.tsx`
Expected: FAIL with `preloadMainRoutes` / `shouldPreloadRoutes` not exported.

- [ ] **Step 3: Implement shared loaders, `shouldPreloadRoutes`, `preloadMainRoutes`, and idle scheduling in `frontend-app/src/app/routes.tsx`**

Extract loaders right above the `lazyRoute` declarations:
```ts
const loadAlertsScreen = () => import('@/screens/alerts/AlertsScreen').then((m) => m.AlertsScreen)
const loadGraphScreen = () => import('@/screens/graph/GraphScreen').then((m) => m.GraphScreen)
const loadSettingsShell = () => import('@/screens/settings/SettingsShell').then((m) => m.SettingsShell)
const loadSettingsScreen = () => import('@/screens/settings/SettingsScreen').then((m) => m.SettingsScreen)
const loadShopRoutes = () => import('./shopRoutes')
```
Reuse them in the route definitions:
```ts
const AlertsScreen = lazyRoute(loadAlertsScreen)
const GraphScreen = lazyRoute(loadGraphScreen)
const SettingsShell = lazyRoute(loadSettingsShell)
const SettingsScreen = lazyRoute(loadSettingsScreen)
```
and for `LazyShop*`:
```ts
const LazyShopF = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopF })))
const LazyRequireShop = lazy(() => loadShopRoutes().then((m) => ({ default: m.RequireShop })))
const LazyShopOverview = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopOverviewRoute })))
const LazyShopPond = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopPondRoute })))
const LazyShopGuard = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopGuardRoute })))
const LazyShopCooling = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopCoolingRoute })))
const LazyShopRules = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopRulesRoute })))
const LazyShopRuleEdit = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopRuleEditRoute })))
const LazyShopCustomers = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopCustomersRoute })))
const LazyShopAdd = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopAddRoute })))
const LazyShopFirmware = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopFirmwareRoute })))
const LazyShopSettings = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopSettingsRoute })))
const LazyShopSettingsIndex = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopSettingsIndexRoute })))
const LazyShopTechs = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopTechsRoute })))
const LazyShopInfo = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopInfoRoute })))
const LazyShopRoles = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopRolesRoute })))
const LazyShopNotify = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopNotifyRoute })))
const LazyShopDisplay = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopDisplayRoute })))
const LazyShopPassword = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopPasswordRoute })))
const LazyShopAlerts = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopAlertsRoute })))
```
Add helpers and schedule inside `SignedInShell`:
```ts
export function shouldPreloadRoutes(): boolean {
  if (typeof navigator === 'undefined') return false
  return (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData !== true
}

export function preloadMainRoutes(role: Role | null): void {
  if (!role || !shouldPreloadRoutes()) return
  const loaders: Array<() => Promise<unknown>> =
    role === 'owner' || (!archived('shopStaff') && role === 'technician')
      ? [loadShopRoutes, loadGraphScreen, loadAlertsScreen, loadSettingsShell]
      : [loadGraphScreen, loadAlertsScreen, loadSettingsShell, loadSettingsScreen]
  for (const load of loaders) {
    void load().catch(() => {})
  }
}
```
Inside `SignedInShell`:
```ts
function SignedInShell() {
  const { display } = useDisplay()
  const { role } = useSession()
  useEffect(() => {
    document.documentElement.style.fontSize = TEXT_SCALE[display.textSize]
    return () => {
      document.documentElement.style.fontSize = ''
    }
  }, [display.textSize])
  useEffect(() => {
    if (!role || !shouldPreloadRoutes()) return
    const run = () => preloadMainRoutes(role)
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, { timeout: 2000 })
      return () => w.cancelIdleCallback?.(id)
    }
    const id = window.setTimeout(run, 800)
    return () => window.clearTimeout(id)
  }, [role])
  return <Outlet />
}
```

- [ ] **Step 4: Run `routes.test.tsx`**

Run (in `frontend-app/`): `npx vitest run src/app/routes.test.tsx`
Expected: PASS.

- [ ] **Step 5: Run full Fast Gate verification**

Run sequentially in `frontend-app/`:
1. `npm run typecheck`
2. `npm run lint`
3. `npm run guard`
4. `npx vitest run src/pond/pondStore.test.ts src/pond/usePond.test.tsx src/alerts/useAlerts.test.tsx src/settings/useDisplay.test.tsx src/screens/pond/route.test.tsx src/screens/shop/shopPond.test.tsx src/app/routes.test.tsx`
5. `npm run build`
6. `npm run size`

Expected: All pass with 0 errors and initial JS `< 250 KB` gzip.

- [ ] **Step 6: Commit Task 5**

```bash
git add frontend-app/src/app/routes.tsx frontend-app/src/app/routes.test.tsx
git commit -m "feat(frontend): preload primary tab route chunks on idle with saveData guard"
```

---

## Self-Review Checklist

- **Spec coverage:**
  - `pondStore.ts` (`WeakMap` + registry, ref-counted WS, `SNAPSHOT_STALE_MS = 30_000`, `mergeSnapshotNewest`, `seedPondSnapshot`, `refreshPondSnapshot` dedupe/`force`, empty `deviceId`, `resetPondCache`): Task 1.
  - `session.tsx` & `test/setup.ts` cleanup: Task 1.
  - `usePond.ts` synchronous cache read, `linkLost` 10 s preserved, `enabled: !!deviceId` on alarms: Task 2.
  - `STALE_TIME` in `queryKeys.ts` + applied to all 10 listed query sites + `seedPondSnapshot` in `usePonds`: Task 3.
  - `PondIndex` single-pond immediate redirect + multi-pond `2_000 ms` cap: Task 4.
  - Role-based idle preload in `routes.tsx` with `saveData` guard: Task 5.
  - Fast Gate verification: Task 5 Step 5.
- **No placeholders:** Every code block, signature, path, and test command is written verbatim.
- **Type consistency:** `PondSnapshotState`, `getPondSnapshotState`, `subscribePond`, `refreshPondSnapshot`, `seedPondSnapshot`, `resetPondCache`, `SNAPSHOT_STALE_MS`, `STALE_TIME`, `shouldPreloadRoutes`, `preloadMainRoutes` match identically across every task.
