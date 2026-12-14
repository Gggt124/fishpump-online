import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { derivePond, type PondView } from '@/domain/pond'
import { dryRunState } from '@/domain/values'
import type { DeviceSnapshot, TbAlarm } from '@/tb/client'
import { useTb } from '@/tb/context'
import { emptySnapshot } from '@/tb/live'
import { qk } from '@/app/queryKeys'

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

function mergeSnap(base: DeviceSnapshot, top: DeviceSnapshot): DeviceSnapshot {
  return {
    telemetry: { ...base.telemetry, ...top.telemetry },
    client: { ...base.client, ...top.client },
    server: { ...base.server, ...top.server },
  }
}

/** Live values of one pond (WebSocket), its active alarms (every 30 s and when the dry-run state changes), and the derived view. */
export function usePond(deviceId: string): PondLive {
  const tb = useTb()
  const [snap, setSnap] = useState<{ id: string; s: DeviceSnapshot } | null>(null)
  const [linkUp, setLinkUp] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [linkLost, setLinkLost] = useState(false)
  const [readFailed, setReadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const latest = useRef<DeviceSnapshot>(emptySnapshot())

  useEffect(() => {
    let live = true
    latest.current = emptySnapshot()
    setSnap(null)
    setReadFailed(false)
    setLinkUp(false)
    setLinkLost(false)
    const stop = tb.subscribe(deviceId, (s) => {
      setSnap((prev) => {
        const next = prev && prev.id === deviceId ? mergeSnap(prev.s, s) : s
        latest.current = next
        return { id: deviceId, s: next }
      })
    }, setLinkUp)
    // the REST read fills the page at once, and keeps it filled if the socket cannot connect; merge keeps server attrs (tech, rule_meta)
    void tb.snapshot(deviceId).then(
      (s) => {
        if (!live) return
        setSnap((prev) => {
          const next = prev && prev.id === deviceId ? mergeSnap(s, prev.s) : s
          latest.current = next
          return { id: deviceId, s: next }
        })
      },
      () => {
        if (live) setReadFailed(true)
      },
    )
    return () => {
      live = false
      stop()
    }
  }, [tb, deviceId, attempt])

  // a link that is not up for 10 s (lost, or never came up): the page stops saying it is live
  useEffect(() => {
    if (linkUp) {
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

  const snapshot = useMemo(() => (snap && snap.id === deviceId ? snap.s : emptySnapshot()), [snap, deviceId])

  const alarmsQ = useQuery({
    queryKey: qk.alarms(deviceId),
    queryFn: () => tb.activeAlarms(deviceId),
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

  return {
    snapshot,
    alarms,
    view,
    now,
    linkUp,
    loading: !(snap && snap.id === deviceId),
    loadFailed: readFailed && !(snap && snap.id === deviceId),
    reload: () => setAttempt((a) => a + 1),
    reloadAlarms: () => void refetch(),
    latestSnapshot: () => latest.current,
  }
}
