import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { derivePond, type PondView } from '@/domain/pond'
import { str } from '@/domain/values'
import type { DeviceSnapshot, TbAlarm } from '@/tb/client'
import { useTb } from '@/tb/context'
import { emptySnapshot } from '@/tb/live'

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
  reloadAlarms(): void
}

/** Live values of one pond (WebSocket), its active alarms (every 30 s and when the dry-run state changes), and the derived view. */
export function usePond(deviceId: string): PondLive {
  const tb = useTb()
  const [snap, setSnap] = useState<{ id: string; s: DeviceSnapshot } | null>(null)
  const [linkUp, setLinkUp] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [linkLost, setLinkLost] = useState(false)
  const wasUp = useRef(false)

  useEffect(() => {
    let live = true
    setSnap(null)
    setLinkUp(false)
    setLinkLost(false)
    wasUp.current = false
    const stop = tb.subscribe(deviceId, (s) => setSnap({ id: deviceId, s }), setLinkUp)
    // the REST read fills the page at once, and keeps it filled if the socket cannot connect
    void tb.snapshot(deviceId).then(
      (s) => {
        if (live) setSnap((prev) => (prev && prev.id === deviceId ? prev : { id: deviceId, s }))
      },
      () => {},
    )
    return () => {
      live = false
      stop()
    }
  }, [tb, deviceId])

  // a link that was up and has been down for 10 s: the page stops saying it is live
  useEffect(() => {
    if (linkUp) {
      wasUp.current = true
      setLinkLost(false)
      return
    }
    if (!wasUp.current) return
    const t = setTimeout(() => setLinkLost(true), LINK_LOST_AFTER_MS)
    return () => clearTimeout(t)
  }, [linkUp, deviceId])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const snapshot = useMemo(() => (snap && snap.id === deviceId ? snap.s : emptySnapshot()), [snap, deviceId])

  const alarmsQ = useQuery({
    queryKey: ['alarms', deviceId],
    queryFn: () => tb.activeAlarms(deviceId),
    refetchInterval: 30_000,
  })
  const { refetch } = alarmsQ

  const dryState = str(snapshot.telemetry.dry_run_state)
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
    reloadAlarms: () => void refetch(),
  }
}
