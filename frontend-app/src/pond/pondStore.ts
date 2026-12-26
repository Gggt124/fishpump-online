import type { DeviceSnapshot, TbClient, TsValue } from '@/tb/client'

/** Matches the board's 30 s heartbeat and STALE_TIME.summary. */
export const SNAPSHOT_STALE_MS = 30_000

/** Keep WebSocket open briefly after last consumer unmounts so tab hops avoid handshake churn. */
export const WS_GRACE_MS = 20_000

/** Cap concurrent unsubscribed ponds kept alive in grace state (LRU eviction). */
export const WS_GRACE_MAX = 2

export interface PondSnapshotState {
  snapshot: DeviceSnapshot | null
  snapshotAt: number
  snapshotSeq: number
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
  snapshotSeq: 0,
  linkUp: false,
  linkDownAt: null,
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
      snapshotSeq: 0,
      linkUp: false,
      linkDownAt: null,
      readFailed: false,
      stopWs: null,
      graceTimer: null,
      graceAt: null,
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

function startSocket(tb: TbClient, deviceId: string, e: PondEntry) {
  if (e.stopWs) return
  e.linkDownAt = Date.now()
  e.stopWs = tb.subscribe(
    deviceId,
    (s) => {
      e.snapshot = mergeSnapshotNewest(e.snapshot, s)
      e.snapshotAt = Date.now()
      e.snapshotSeq += 1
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

export function getPondSnapshotState(tb: TbClient, deviceId: string): PondSnapshotState {
  if (!deviceId) return EMPTY_STATE
  const e = clientMaps.get(tb)?.get(deviceId)
  if (!e) return EMPTY_STATE
  return {
    snapshot: e.snapshot,
    snapshotAt: e.snapshotAt,
    snapshotSeq: e.snapshotSeq,
    linkUp: e.linkUp,
    linkDownAt: e.linkDownAt,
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
        e.snapshotSeq += 1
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
