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
