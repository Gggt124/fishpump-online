// Pure maths for the history graphs: ranges, stats, out-of-range spans and energy per bucket.
import type { Bucket } from '@/tb/queries'
import { clockText } from './format'
import { startOfToday } from './today'

export const HOUR = 3_600_000
export const DAY = 24 * HOUR

export type RangeId = '24h' | '7d' | '30d'

export const RANGES: Record<RangeId, { label: string; spanMs: number; bucketMs: number; gapMs: number; energyBucketMs: number }> = {
  '24h': { label: '24 ชม.', spanMs: 24 * HOUR, bucketMs: 5 * 60_000, gapMs: 15 * 60_000, energyBucketMs: HOUR },
  '7d': { label: '7 วัน', spanMs: 7 * DAY, bucketMs: HOUR, gapMs: 3 * HOUR, energyBucketMs: DAY },
  '30d': { label: '30 วัน', spanMs: 30 * DAY, bucketMs: DAY, gapMs: 2 * DAY, energyBucketMs: DAY },
}

/** 24h looks back from now; 7d and 30d start at local midnight (6 or 29 days ago) so daily bars match real days. */
export function rangeWindow(id: RangeId, now: number): { start: number; end: number } {
  if (id === '7d' || id === '30d') {
    const daysBack = id === '7d' ? 6 : 29
    const d = new Date(startOfToday(now))
    d.setDate(d.getDate() - daysBack)
    return { start: d.getTime(), end: now }
  }
  return { start: now - RANGES[id].spanMs, end: now }
}

export interface SeriesStats { min: number; avg: number; max: number }

/** Min, average and max over the buckets that exist; null when there are none. */
export function seriesStats(avg: Bucket[], min: Bucket[], max: Bucket[]): SeriesStats | null {
  if (avg.length === 0 || min.length === 0 || max.length === 0) return null
  return {
    min: Math.min(...min.map((x) => x.value)),
    avg: avg.reduce((s, x) => s + x.value, 0) / avg.length,
    max: Math.max(...max.map((x) => x.value)),
  }
}

export interface Span { start: number; end: number; worst: number; side: 'high' | 'low' }

/** Runs of neighbouring buckets whose max is above, or min below, the range. A missing bucket is a gap, not a value. */
export function outOfRange(min: Bucket[], max: Bucket[], range: [number, number], bucketMs: number): Span[] {
  const [lo, hi] = range
  const minAt = new Map(min.map((x) => [x.ts, x.value]))
  const maxAt = new Map(max.map((x) => [x.ts, x.value]))
  const times = [...new Set([...minAt.keys(), ...maxAt.keys()])].sort((a, b) => a - b)
  const spans: Span[] = []
  let cur: Span | null = null
  for (const ts of times) {
    const mx = maxAt.get(ts)
    const mn = minAt.get(ts)
    let side: 'high' | 'low' | null = null
    let value = 0
    if (mx !== undefined && mx > hi) { side = 'high'; value = mx }
    else if (mn !== undefined && mn < lo) { side = 'low'; value = mn }
    if (!side) { cur = null; continue }
    if (cur && cur.side === side && cur.end === ts) {
      cur.end = ts + bucketMs
      cur.worst = side === 'high' ? Math.max(cur.worst, value) : Math.min(cur.worst, value)
    } else {
      cur = { start: ts, end: ts + bucketMs, worst: value, side }
      spans.push(cur)
    }
  }
  return spans
}

/** The most the PZEM can measure, in watts; no bucket can hold more energy than this running flat out. */
const METER_MAX_W = 23000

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

export interface EnergyBar { ts: number; pumpWh: number | null; chillerWh: number | null }

function meterWh(ts: number, bucketMs: number, m: { min: Bucket[]; max: Bucket[] }): number | null {
  const mn = m.min.find((x) => x.ts === ts)
  const mx = m.max.find((x) => x.ts === ts)
  if (!mn || !mx) return null
  const prev = m.max.find((x) => x.ts === ts - bucketMs)
  return bucketEnergyWh(prev ? prev.value : null, mn.value, mx.value, bucketMs)
}

/** One bar per bucket from start to end; null where that meter sent nothing. */
export function energyBars(
  start: number, end: number, bucketMs: number,
  pump: { min: Bucket[]; max: Bucket[] }, chiller: { min: Bucket[]; max: Bucket[] },
): EnergyBar[] {
  const bars: EnergyBar[] = []
  for (let ts = start; ts < end; ts += bucketMs) {
    bars.push({ ts, pumpWh: meterWh(ts, bucketMs, pump), chillerWh: meterWh(ts, bucketMs, chiller) })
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

export function totalKwh(bars: EnergyBar[]): number | null {
  let wh = 0
  let any = false
  for (const bar of bars) {
    for (const v of [bar.pumpWh, bar.chillerWh]) if (v !== null) { wh += v; any = true }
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

const DAY_NAMES = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']

/** Daily bars get a Thai day name, hourly bars the clock time. */
export function barLabel(ts: number, bucketMs: number): string {
  if (bucketMs >= DAY) return DAY_NAMES[new Date(ts).getDay()]
  return clockText(ts).replace(' น.', '')
}
