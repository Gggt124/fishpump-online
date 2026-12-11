import { useQuery } from '@tanstack/react-query'
import { qk } from '@/app/queryKeys'
import { energyUsedWh, onSeconds, startOfToday, transitions } from '@/domain/today'
import { useTb } from '@/tb/context'

// the relay state at midnight comes from before it, so read a few hours back
const BEFORE_MIDNIGHT_MS = 6 * 3_600_000

/** What the water pump did since midnight (doc 3 6.3): run time, energy in kWh, dry-run trips and the last switches.
 *  `now` is the page's clock, so a test with fake timers fixes it. Each value is null until it can be known
 *  (no relay history yet, no answer yet). */
export function usePumpDay(pondId: string, now: number): {
  onSec: number | null
  kwh: number | null
  trips: number | null
  events: Array<{ ts: number; on: boolean }>
} {
  const tb = useTb()
  const midnight = startOfToday(now)
  const hist = useQuery({
    queryKey: qk.today(pondId, 'pump', midnight),
    queryFn: () => tb.history(pondId, ['relay1_on', 'pump_energy_wh'], midnight - BEFORE_MIDNIGHT_MS, Date.now()),
    refetchInterval: 60_000,
  })
  const trips = useQuery({
    queryKey: qk.today(pondId, 'dry', midnight),
    queryFn: () => tb.alarmCountSince(pondId, 'rule_65001', midnight),
    refetchInterval: 60_000,
  })
  const relay = hist.data?.relay1_on ?? []
  const wh = energyUsedWh((hist.data?.pump_energy_wh ?? []).filter((p) => p.ts >= midnight))
  return {
    onSec: relay.length ? onSeconds(relay, midnight, now) : null,
    kwh: wh === null ? null : wh / 1000,
    trips: trips.data ?? null,
    events: transitions(relay).filter((e) => e.ts >= midnight).reverse().slice(0, 5),
  }
}
