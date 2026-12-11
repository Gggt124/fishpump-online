import { useQuery } from '@tanstack/react-query'
import { qk } from '@/app/queryKeys'
import { costBaht } from '@/domain/history'
import { energyUsedWh, startOfToday } from '@/domain/today'
import { num } from '@/domain/values'
import { useDisplay } from '@/settings/useDisplay'
import { useTb } from '@/tb/context'
import { usePondLive } from './usePondLive'

export interface Power {
  /** the sum of the meters that answer; null when none does. Check `partial` before reading it as "the whole". */
  totalW: number | null
  /** exactly one meter answers: the total is only that one (never the other as 0 W) */
  partial: boolean
  pumpW: number | null
  chillerW: number | null
  fault: { pump: boolean; chiller: boolean }
  /** Wh of both meters since midnight in kWh; null when neither meter has enough readings */
  todayKwh: number | null
  /** only one meter has readings today, so `todayKwh` (and the baht) are that one alone */
  todayPartial: boolean
  /** at the unit price; an estimate */
  todayBaht: number | null
  /** the house voltage the meters read */
  volts: number | null
  unitPrice: number
}

/** The power page's numbers (doc 3 6.7): the watts now from the live link and today's energy from the history.
 *  `now` is the page's clock, so a test with fake timers fixes it. A value is null until it can be known, and a total
 *  that has lost a meter says so (`partial`). */
export function usePower(pondId: string, now: number): Power {
  const tb = useTb()
  const { view, snapshot } = usePondLive()
  const { display } = useDisplay()
  const midnight = startOfToday(now)
  const hist = useQuery({
    queryKey: qk.today(pondId, 'energy', midnight),
    queryFn: () => tb.history(pondId, ['pump_energy_wh', 'chiller_energy_wh'], midnight, Date.now()),
    refetchInterval: 60_000,
  })
  const { pump: pumpW, chiller: chillerW } = view.powerW
  const metered = [pumpW, chillerW].filter((w): w is number => w !== null)

  const used = [hist.data?.pump_energy_wh, hist.data?.chiller_energy_wh]
    .map((points) => energyUsedWh((points ?? []).filter((p) => p.ts >= midnight)))
    .filter((wh): wh is number => wh !== null)
  const todayKwh = used.length ? used.reduce((a, b) => a + b, 0) / 1000 : null

  const t = snapshot.telemetry
  return {
    totalW: metered.length ? Math.round(metered.reduce((a, b) => a + b, 0)) : null,
    partial: metered.length === 1,
    pumpW,
    chillerW,
    fault: view.powerFault,
    todayKwh,
    todayPartial: used.length === 1,
    todayBaht: todayKwh === null ? null : costBaht(todayKwh, display.unitPrice),
    volts: num(t.pump_voltage_v) ?? num(t.chiller_voltage_v),
    unitPrice: display.unitPrice,
  }
}
