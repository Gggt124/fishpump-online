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

const text = (p: TsValue): string | null => (p.value === null || p.value === undefined ? null : String(p.value).toLowerCase())
const byTime = (points: TsValue[]): TsValue[] => [...points].sort((a, b) => a.ts - b.ts)
// the board reports about every 30 s: a quiet stretch longer than this means we did not see what happened
const HEARTBEAT_MS = 35_000
// a trip alarm this close to a pump switch is the same trip
const SAME_TRIP_MS = 60_000

/** the newest sample at (or just before) `ts`, and the one before it */
function around(points: TsValue[], ts: number): { at: string | null; before: string | null; atTs: number | null } {
  const sorted = byTime(points)
  let i = -1
  sorted.forEach((p, n) => {
    if (p.ts <= ts + SAME_MOMENT_MS) i = n
  })
  return {
    at: i >= 0 ? text(sorted[i]) : null,
    before: i > 0 ? text(sorted[i - 1]) : null,
    atTs: i >= 0 ? sorted[i].ts : null,
  }
}

/** When the guard last switched to locked (the start of the run of locked reports), or null when the history has none. */
function lockedSince(points: TsValue[]): number | null {
  let since: number | null = null
  for (const p of byTime(points)) {
    if (text(p) === 'locked') since ??= p.ts
    else since = null
  }
  return since
}

/** What the water pump did since midnight (doc 3 6.3): run time, energy in kWh, dry-run trips and the last switches
 *  with the reason where the history gives it. `now` is the page's clock, so a test with fake timers fixes it.
 *  `lock` is the live guard: a lock row shows only while the board says locked, at the time it switched to locked.
 *  A reason is shown only when the history proves it. Each number is null until it can be known. */
export function usePumpDay(pondId: string, now: number, lock: { locked: boolean; trips: number | null } = { locked: false, trips: null }): {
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

  const quiet = [...relay, ...phases]
  const switches: PumpEvent[] = transitions(relay)
    .filter((e) => e.ts >= midnight)
    .map((e): PumpEvent => {
      const phase = around(phases, e.ts)
      const guard = around(guards, e.ts).at
      // ON also follows an app start, a resume, an unlock and a guard retry: only a rest that ended is "by the cycle"
      if (e.on) return { ts: e.ts, kind: 'on', what: 'เปิด', why: phase.at === 'on' && phase.before === 'off' ? 'ตามรอบ' : null }
      // a guard stop is one row with its trip, not two
      if (guard === 'wait' || guard === 'locked') return { ts: e.ts, kind: 'trip', what: 'ตัดปั๊ม', why: 'น้ำไม่ไหลผ่านปั๊ม' }
      if (phase.at === 'off') return { ts: e.ts, kind: 'off', what: 'หยุด', why: 'พักตามรอบ' }
      // IDLE after a running pump is a stop from the app only if we watched it happen (a test end or a reboot ends in IDLE too)
      const watched = quiet.some((p) => p.ts >= e.ts - HEARTBEAT_MS && p.ts < e.ts - 1_000)
      const ran = phase.before === 'on' || phase.before === 'off'
      return { ts: e.ts, kind: 'off', what: 'หยุด', why: phase.at === 'idle' && ran && watched ? 'สั่งหยุด' : null }
    })
  const tripRows: PumpEvent[] = (dry.data ?? [])
    .filter((a) => !switches.some((e) => e.kind === 'trip' && Math.abs(e.ts - a.startTs) <= SAME_TRIP_MS))
    .map((a) => ({ ts: a.startTs, kind: 'trip', what: 'ตัดปั๊ม', why: 'น้ำไม่ไหลผ่านปั๊ม' }))
  const since = lock.locked ? lockedSince(guards) : null
  const lockRows: PumpEvent[] = since === null ? [] : [{ ts: since, kind: 'lock', what: 'ล็อกปั๊ม', why: lock.trips ? `ตัดครบ ${lock.trips} ครั้ง` : null }]
  return {
    onSec: relay.length ? onSeconds(relay, midnight, now) : null,
    kwh: wh === null ? null : wh / 1000,
    trips: trips.data ?? null,
    events: [...switches, ...tripRows, ...lockRows].sort((a, b) => b.ts - a.ts).slice(0, 5),
  }
}
