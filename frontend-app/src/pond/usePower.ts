import { useQuery } from '@tanstack/react-query'
import { qk, STALE_TIME } from '@/app/queryKeys'
import { costBaht, monthToDateEnergy, startOfLocalMonth, todayEnergy } from '@/domain/energy'
import { DAY } from '@/domain/history'
import { powerTotal, readNumber } from '@/domain/power'
import { BASELINE_MS, energyTodayWh, startOfToday } from '@/domain/today'
import { useDisplay } from '@/settings/useDisplay'
import { useTb } from '@/tb/context'
import { usePondLive } from './usePondLive'

const ENERGY_KEYS = ['pump_energy_wh', 'chiller_energy_wh']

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
  /** Month-to-date kWh across pump and chiller from local 1st of month through today */
  monthKwh: number | null
  /** true when one meter or day in the month is missing or a meter reports a fault */
  monthPartial: boolean
  /** month-to-date estimated cost at the unit price */
  monthBaht: number | null
  /** the house voltage the meters read (a broken meter's old voltage does not count) */
  volts: number | null
  unitPrice: number
}

/** The power page's numbers (doc 3 6.7): the watts now from the live link and today's + month-to-date energy from history.
 *  `now` is the page's clock, so a test with fake timers fixes it. A value is null until it can be known, and a total
 *  that has lost a meter says so (`partial`). */
export function usePower(pondId: string, now: number): Power {
  const tb = useTb()
  const { view, snapshot } = usePondLive()
  const { display } = useDisplay()
  const midnight = startOfToday(now)
  const monthStart = startOfLocalMonth(now)
  const hist = useQuery({
    queryKey: qk.today(pondId, 'energy', midnight),
    queryFn: () => tb.history(pondId, ENERGY_KEYS, midnight - BASELINE_MS, Math.max(Date.now(), now)),
    staleTime: STALE_TIME.history,
    refetchInterval: 60_000,
  })
  const monthHist = useQuery({
    queryKey: qk.monthEnergy(pondId, monthStart),
    queryFn: async () => {
      const end = Math.max(Date.now(), now)
      const [min, max] = await Promise.all([
        tb.aggHistory(pondId, ENERGY_KEYS, monthStart, end, DAY, 'MIN'),
        tb.aggHistory(pondId, ENERGY_KEYS, monthStart, end, DAY, 'MAX'),
      ])
      return { min, max }
    },
    staleTime: STALE_TIME.history,
    refetchInterval: 5 * 60_000,
  })
  const { pump: pumpW, chiller: chillerW } = view.powerW
  const { totalW, partial } = powerTotal(pumpW, chillerW)

  const used = [hist.data?.pump_energy_wh, hist.data?.chiller_energy_wh]
    .map((points) => energyTodayWh(points ?? [], midnight))
    .filter((wh): wh is number => wh !== null)

  const faultOpts = { now, pumpMeterFault: view.powerFault.pump, chillerMeterFault: view.powerFault.chiller }
  const aggToday = monthHist.data ? todayEnergy(monthHist.data.min, monthHist.data.max, faultOpts) : { kwh: null, partial: false }
  const todayKwh = used.length ? used.reduce((a, b) => a + b, 0) / 1000 : aggToday.kwh
  const todayPartial = used.length ? used.length === 1 : aggToday.partial

  const month = monthHist.data ? monthToDateEnergy(monthHist.data.min, monthHist.data.max, faultOpts) : { kwh: null, partial: false }

  const t = snapshot.telemetry
  return {
    totalW,
    partial,
    pumpW,
    chillerW,
    fault: view.powerFault,
    todayKwh,
    todayPartial,
    todayBaht: todayKwh === null ? null : costBaht(todayKwh, display.unitPrice),
    monthKwh: month.kwh,
    monthPartial: month.partial,
    monthBaht: month.kwh === null ? null : costBaht(month.kwh, display.unitPrice),
    volts: readNumber(t.pump_voltage_v, t.pump_meter_fault) ?? readNumber(t.chiller_voltage_v, t.chiller_meter_fault),
    unitPrice: display.unitPrice,
  }
}
