// Pure maths for the history graphs: ranges, stats, out-of-range spans and energy re-exports.
import type { Bucket } from '@/tb/queries'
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

export {
  barLabel,
  bucketEnergyWh,
  compareText,
  costBaht,
  energyBars,
  hasGaps,
  totalKwh,
  type EnergyBar,
} from './energy'
