import { useQuery } from '@tanstack/react-query'
import { qk } from '@/app/queryKeys'
import { DRY_RUN_ALARM_TYPE } from '@/domain/pond'
import { energyUsedWh, onSeconds, startOfToday, transitions } from '@/domain/today'
import { useTb } from '@/tb/context'
import type { TsValue } from '@/tb/live'

// the relay state at midnight comes from before it, so read a few hours back
const BEFORE_MIDNIGHT_MS = 6 * 3_600_000
// the board sends the phase and the guard state in the same breath as the relay; allow a little clock slack
const SAME_MOMENT_MS = 2_000

export interface PumpEvent {
  ts: number
  kind: 'on' | 'off' | 'trip' | 'lock'
  what: string
  /** null when the board's history does not say (never a guess) */
  why: string | null
}

/** the text value of a series at (or just before) `ts` */
function at(points: TsValue[], ts: number): string | null {
  let best: TsValue | null = null
  for (const p of points) if (p.ts <= ts + SAME_MOMENT_MS && (best === null || p.ts >= best.ts)) best = p
  return best === null || best.value === null || best.value === undefined ? null : String(best.value).toLowerCase()
}

/** What the water pump did since midnight (doc 3 6.3): run time, energy in kWh, dry-run trips and the last switches
 *  with the reason where the history gives it. `now` is the page's clock, so a test with fake timers fixes it.
 *  `lockTrips` is the live count behind an open lock. Each number is null until it can be known. */
export function usePumpDay(pondId: string, now: number, lockTrips: number | null = null): {
  onSec: number | null
  kwh: number | null
  trips: number | null
  events: PumpEvent[]
} {
  const tb = useTb()
  const midnight = startOfToday(now)
  const hist = useQuery({
    queryKey: qk.today(pondId, 'pump', midnight),
    queryFn: () => tb.history(pondId, ['relay1_on', 'pump_energy_wh', 'pump_phase', 'dry_run_state'], midnight - BEFORE_MIDNIGHT_MS, Date.now()),
    refetchInterval: 60_000,
  })
  const trips = useQuery({
    queryKey: qk.today(pondId, 'dry', midnight),
    queryFn: () => tb.alarmCountSince(pondId, DRY_RUN_ALARM_TYPE, midnight),
    refetchInterval: 60_000,
  })
  const dry = useQuery({
    queryKey: qk.today(pondId, 'dryAlarms', midnight),
    queryFn: async () => {
      const [open, cleared] = await Promise.all([tb.activeAlarms(pondId), tb.clearedAlarms(pondId, midnight)])
      return [...open, ...cleared].filter((a) => a.type === DRY_RUN_ALARM_TYPE && a.startTs >= midnight)
    },
    refetchInterval: 60_000,
  })
  const relay = hist.data?.relay1_on ?? []
  const phases = hist.data?.pump_phase ?? []
  const guards = hist.data?.dry_run_state ?? []
  const wh = energyUsedWh((hist.data?.pump_energy_wh ?? []).filter((p) => p.ts >= midnight))

  const switches: PumpEvent[] = transitions(relay)
    .filter((e) => e.ts >= midnight)
    .map((e) => {
      const phase = at(phases, e.ts)
      const guard = at(guards, e.ts)
      if (e.on) return { ts: e.ts, kind: 'on', what: 'เปิด', why: phase === 'on' ? 'ตามรอบ' : null }
      const why = guard === 'wait' || guard === 'locked' ? 'กันเดินแห้งตัดปั๊ม' : phase === 'off' ? 'พักตามรอบ' : phase === 'idle' ? 'สั่งหยุด' : null
      return { ts: e.ts, kind: 'off', what: 'หยุด', why }
    })
  const lockOpen = (dry.data ?? []).filter((a) => a.status !== 'CLEARED')
  const tripRows: PumpEvent[] = (dry.data ?? []).map((a) =>
    lockOpen.includes(a) && lockTrips
      ? { ts: a.startTs, kind: 'lock', what: 'ล็อกปั๊ม', why: `ตัดครบ ${lockTrips} ครั้ง` }
      : { ts: a.startTs, kind: 'trip', what: 'ตัดปั๊ม', why: 'น้ำไม่ไหลผ่านปั๊ม' },
  )
  return {
    onSec: relay.length ? onSeconds(relay, midnight, now) : null,
    kwh: wh === null ? null : wh / 1000,
    trips: trips.data ?? null,
    events: [...switches, ...tripRows].sort((a, b) => b.ts - a.ts).slice(0, 5),
  }
}
