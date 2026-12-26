import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { derivePond, type PondView } from '@/domain/pond'
import { dryRunState } from '@/domain/values'
import type { DeviceSnapshot, TbAlarm } from '@/tb/client'
import { useTb } from '@/tb/context'
import { emptySnapshot } from '@/tb/live'
import { qk, STALE_TIME } from '@/app/queryKeys'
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
  /** increments on every direct REST snapshot or live WS frame (excludes usePonds summary seeding) */
  snapshotSeq?: number
  /** true when the latest direct snapshot read failed */
  snapshotFailed?: boolean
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

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const alarmsQ = useQuery({
    queryKey: qk.alarms(deviceId),
    queryFn: () => tb.activeAlarms(deviceId),
    enabled: !!deviceId,
    staleTime: STALE_TIME.summary,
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
    snapshotSeq: state.snapshotSeq,
    snapshotFailed: state.readFailed,
    loadFailed: state.readFailed && state.snapshot === null,
    reload,
    reloadAlarms,
    latestSnapshot: () => latest.current,
  }
}
