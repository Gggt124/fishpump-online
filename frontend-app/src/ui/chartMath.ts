// Small shared maths for the F charts. Not a component file, so it is not a "part".
import { clockText } from '@/domain/format'

export interface Pt { ts: number; value: number }

/** 24 -> "24", 24.5 -> "24.5" */
export function fmtNum(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}

/** Only the points that have a real number. */
export function finitePoints(points: Array<{ ts: number; value: unknown }>): Pt[] {
  return points.filter((p): p is Pt => typeof p.value === 'number' && Number.isFinite(p.value))
}

/** Runs of points no further apart than gapMs (copied from the legacy MiniChart: it is domain logic, not look). */
export function segmentsOf(pts: Pt[], gapMs: number): Pt[][] {
  const segments: Pt[][] = []
  for (const p of pts) {
    const seg = segments[segments.length - 1]
    if (seg && p.ts - seg[seg.length - 1].ts <= gapMs) seg.push(p)
    else segments.push([p])
  }
  return segments
}

/** "15:12 น." and, when the chart spans more than a day, "3/1 15:12 น." */
export function stampText(ts: number, spanMs: number): string {
  if (spanMs <= 24 * 3_600_000) return clockText(ts)
  const d = new Date(ts)
  return `${d.getDate()}/${d.getMonth() + 1} ${clockText(ts)}`
}
