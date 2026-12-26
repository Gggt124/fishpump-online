// Pure energy calculations: today, month-to-date, range bars (24h/7d/30d), cost and period comparisons.
import type { Bucket } from '@/tb/queries'
import { clockText } from './format'
import type { RangeId } from './history'
import { startOfToday } from './today'

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** The most the PZEM can measure, in watts; no bucket can hold more energy than this running flat out. */
const METER_MAX_W = 23000

const DAY_NAMES = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']

export interface EnergyMeterBuckets {
  pump?: Bucket[]
  chiller?: Bucket[]
  pump_energy_wh?: Bucket[]
  chiller_energy_wh?: Bucket[]
}

export interface EnergySummaryOpts {
  now?: number
  pumpMeterFault?: boolean
  chillerMeterFault?: boolean
}

export interface EnergyTotal {
  kwh: number | null
  partial: boolean
}

export interface EnergyBar {
  ts: number
  pumpWh: number | null
  chillerWh: number | null
}

export interface RangeEnergySummary {
  pumpKwh: number | null
  chillerKwh: number | null
  totalKwh: number | null
  costBaht: number | null
  compare: { text: string; level: 'ok' | 'warn' } | null
  incompleteBefore: boolean
  hasGaps: boolean
}

/** Local midnight of the day `ts` falls on. */
export function startOfLocalDay(ts: number): number {
  return startOfToday(ts)
}

/** Local 1st day of the month `ts` falls in, at 00:00:00.000. */
export function startOfLocalMonth(ts: number): number {
  const d = new Date(ts)
  d.setDate(1)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function pickBuckets(buckets: EnergyMeterBuckets, meter: 'pump' | 'chiller'): Bucket[] {
  return (meter === 'pump' ? (buckets.pump ?? buckets.pump_energy_wh) : (buckets.chiller ?? buckets.chiller_energy_wh)) ?? []
}

function sumMeterDaysWh(
  minBuckets: Bucket[],
  maxBuckets: Bucket[],
  dayStarts: number[],
): { wh: number; gotDays: number } {
  const minByDay = new Map<number, number>()
  for (const b of minBuckets) {
    if (!Number.isFinite(b.value)) continue
    const day = startOfToday(b.ts)
    const prev = minByDay.get(day)
    minByDay.set(day, prev === undefined ? b.value : Math.min(prev, b.value))
  }
  const maxByDay = new Map<number, number>()
  for (const b of maxBuckets) {
    if (!Number.isFinite(b.value)) continue
    const day = startOfToday(b.ts)
    const prev = maxByDay.get(day)
    maxByDay.set(day, prev === undefined ? b.value : Math.max(prev, b.value))
  }

  let wh = 0
  let gotDays = 0
  for (const day of dayStarts) {
    const mn = minByDay.get(day)
    const mx = maxByDay.get(day)
    if (mn === undefined || mx === undefined) continue
    wh += Math.max(0, mx - mn)
    gotDays += 1
  }
  return { wh, gotDays }
}

function sumDaysEnergy(
  minBuckets: EnergyMeterBuckets,
  maxBuckets: EnergyMeterBuckets,
  dayStarts: number[],
  opts?: EnergySummaryOpts,
): EnergyTotal {
  const pump = sumMeterDaysWh(pickBuckets(minBuckets, 'pump'), pickBuckets(maxBuckets, 'pump'), dayStarts)
  const chiller = sumMeterDaysWh(pickBuckets(minBuckets, 'chiller'), pickBuckets(maxBuckets, 'chiller'), dayStarts)

  if (pump.gotDays === 0 && chiller.gotDays === 0) {
    return { kwh: null, partial: false }
  }

  const missingMeter = pump.gotDays === 0 || chiller.gotDays === 0
  const missingDays =
    (pump.gotDays > 0 && pump.gotDays < dayStarts.length) ||
    (chiller.gotDays > 0 && chiller.gotDays < dayStarts.length)
  const fault = opts?.pumpMeterFault === true || opts?.chillerMeterFault === true

  return {
    kwh: (pump.wh + chiller.wh) / 1000,
    partial: missingMeter || missingDays || fault,
  }
}

/** Energy used today across pump + chiller in kWh, clamping negative resets to 0. */
export function todayEnergy(
  minBuckets: EnergyMeterBuckets,
  maxBuckets: EnergyMeterBuckets,
  opts?: EnergySummaryOpts,
): EnergyTotal {
  const now = opts?.now ?? Date.now()
  return sumDaysEnergy(minBuckets, maxBuckets, [startOfToday(now)], opts)
}

/** Month-to-date energy across pump + chiller by summing daily (max - min) from the 1st through today. */
export function monthToDateEnergy(
  minBuckets: EnergyMeterBuckets,
  maxBuckets: EnergyMeterBuckets,
  opts?: EnergySummaryOpts,
): EnergyTotal {
  const now = opts?.now ?? Date.now()
  const dayStarts: number[] = []
  const d = new Date(startOfLocalMonth(now))
  const today = startOfToday(now)
  while (d.getTime() <= today) {
    dayStarts.push(d.getTime())
    d.setDate(d.getDate() + 1)
  }
  return sumDaysEnergy(minBuckets, maxBuckets, dayStarts, opts)
}

/**
 * Wh used in one bucket of a cumulative meter, or null when it cannot be told.
 * min >= prevMax: no reset, the seam is counted. max < prevMax: reset before the bucket's first point.
 * min < prevMax <= max: reset inside the bucket, energy cannot be split. Beyond what the meter can measure: a swap.
 */
export function bucketEnergyWh(prevMax: number | null, min: number, max: number, bucketMs: number): number | null {
  let wh: number
  if (prevMax === null) wh = max - min
  else if (min >= prevMax) wh = max - prevMax
  else if (max < prevMax) wh = max - min
  else return null
  if (wh > (METER_MAX_W * bucketMs) / 3_600_000) return null
  return Math.max(0, wh)
}

function indexBuckets(buckets: Bucket[]): Map<number, number> {
  const map = new Map<number, number>()
  for (const b of buckets) {
    if (!map.has(b.ts)) map.set(b.ts, b.value)
  }
  return map
}

function meterWh(
  ts: number,
  bucketMs: number,
  minMap: Map<number, number>,
  maxMap: Map<number, number>,
): number | null {
  const mn = minMap.get(ts)
  const mx = maxMap.get(ts)
  if (mn === undefined || mx === undefined) return null
  const prev = maxMap.get(ts - bucketMs) ?? null
  return bucketEnergyWh(prev, mn, mx, bucketMs)
}

/** One bar per bucket from start to end; null where that meter sent nothing. */
export function energyBars(
  start: number,
  end: number,
  bucketMs: number,
  pump: { min: Bucket[]; max: Bucket[] },
  chiller: { min: Bucket[]; max: Bucket[] },
): EnergyBar[] {
  const pumpMin = indexBuckets(pump.min)
  const pumpMax = indexBuckets(pump.max)
  const chillerMin = indexBuckets(chiller.min)
  const chillerMax = indexBuckets(chiller.max)
  const bars: EnergyBar[] = []
  for (let ts = start; ts < end; ts += bucketMs) {
    bars.push({
      ts,
      pumpWh: meterWh(ts, bucketMs, pumpMin, pumpMax),
      chillerWh: meterWh(ts, bucketMs, chillerMin, chillerMax),
    })
  }
  return bars
}

/**
 * True when a meter that sent data in either window has an empty bar in either window. A meter with no data at all
 * (no chiller on this pond) is not a hole.
 */
export function hasGaps(...windows: EnergyBar[][]): boolean {
  const all = windows.flat()
  return (['pumpWh', 'chillerWh'] as const).some((part) => {
    const got = all.filter((b) => b[part] !== null).length
    return got > 0 && got < all.length
  })
}

function sumMeterKwh(bars: EnergyBar[], part: 'pumpWh' | 'chillerWh'): number | null {
  let wh = 0
  let any = false
  for (const b of bars) {
    const v = b[part]
    if (v !== null) {
      wh += v
      any = true
    }
  }
  return any ? wh / 1000 : null
}

export function totalKwh(bars: EnergyBar[]): number | null {
  let wh = 0
  let any = false
  for (const bar of bars) {
    for (const v of [bar.pumpWh, bar.chillerWh]) {
      if (v !== null) {
        wh += v
        any = true
      }
    }
  }
  return any ? wh / 1000 : null
}

export function costBaht(kwh: number, unitPrice: number): number {
  return Math.round(kwh * unitPrice)
}

export function compareText(now: number | null, before: number | null): { text: string; level: 'ok' | 'warn' } | null {
  if (now === null || before === null || before === 0) return null
  const pct = (Math.abs(now - before) / before) * 100
  if (pct < 1) return { text: 'เท่าเดิม', level: 'ok' }
  const whole = Math.round(pct)
  return now < before ? { text: `น้อยลง ${whole}%`, level: 'ok' } : { text: `มากขึ้น ${whole}%`, level: 'warn' }
}

/** Pump/chiller split, total kWh, estimated cost, and comparison vs prior window. */
export function rangeEnergySummary(
  bars: EnergyBar[],
  beforeBars: EnergyBar[],
  unitPrice: number,
): RangeEnergySummary {
  const pumpKwh = sumMeterKwh(bars, 'pumpWh')
  const chillerKwh = sumMeterKwh(bars, 'chillerWh')
  const total = totalKwh(bars)
  const beforeTotal = totalKwh(beforeBars)
  const gaps = hasGaps(bars, beforeBars)
  const incompleteBefore =
    beforeTotal === null ||
    hasGaps(beforeBars) ||
    (pumpKwh !== null && sumMeterKwh(beforeBars, 'pumpWh') === null) ||
    (chillerKwh !== null && sumMeterKwh(beforeBars, 'chillerWh') === null)

  return {
    pumpKwh,
    chillerKwh,
    totalKwh: total,
    costBaht: total === null ? null : costBaht(total, unitPrice),
    compare: gaps || incompleteBefore ? null : compareText(total, beforeTotal),
    incompleteBefore,
    hasGaps: gaps,
  }
}

/** Formats a bar label: clock time for 24h, Thai weekday for 7d, or d/M for 30d. */
export function barLabel(ts: number, bucketMs: number, rangeId?: RangeId): string {
  if (rangeId === '30d') {
    const d = new Date(ts)
    return `${d.getDate()}/${d.getMonth() + 1}`
  }
  if (rangeId === '7d' || (rangeId === undefined && bucketMs >= DAY)) {
    return DAY_NAMES[new Date(ts).getDay()]
  }
  return clockText(ts).replace(' น.', '')
}
