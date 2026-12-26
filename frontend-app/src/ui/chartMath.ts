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

const pad2 = (n: number) => String(n).padStart(2, '0')

/** True when every tick falls on local midnight (00:00). */
export function areAllMidnight(ticks: number[]): boolean {
  return ticks.length > 0 && ticks.every((t) => {
    const d = new Date(t)
    return d.getHours() === 0 && d.getMinutes() === 0
  })
}

/** Compact label for chart X-axis ticks: "00:00" for 24h, "13/12" for daily midnight ticks, "13/12 12:30" otherwise. */
export function axisTickText(ts: number, spanMs: number, dateOnly = false): string {
  const d = new Date(ts)
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  if (spanMs <= 24 * 3_600_000) return hm
  const dm = `${d.getDate()}/${d.getMonth() + 1}`
  return dateOnly ? dm : `${dm} ${hm}`
}

/** Horizontal translateX% for a tick label so it leans inwards instead of clipping past either plot edge. */
export function tickAnchorPct(fx: number, labelWidthPx = 0, axisWidthPx = 0): 0 | -50 | -100 {
  if (axisWidthPx <= 0 || labelWidthPx <= 0) return fx < 0.06 ? 0 : fx > 0.94 ? -100 : -50
  const x = fx * axisWidthPx
  if (fx < 0.06 || x - labelWidthPx / 2 < 0) return 0
  if (fx > 0.94 || x + labelWidthPx / 2 > axisWidthPx) return -100
  return -50
}

/** Picks the largest evenly spaced subset of X-axis tick indices whose rendered labels do not overlap. */
export function selectVisibleTickIndices(
  ticks: Array<{ fx: number; widthPx: number }>,
  axisWidthPx: number,
  gapPx = 8,
): number[] {
  const n = ticks.length
  if (axisWidthPx <= 0 || n <= 1) return ticks.map((_, i) => i)
  const boxes = ticks.map((t) => {
    const x = t.fx * axisWidthPx
    const anchor = tickAnchorPct(t.fx, t.widthPx, axisWidthPx)
    const left = anchor === 0 ? x : anchor === -100 ? x - t.widthPx : x - t.widthPx / 2
    return { left, right: left + t.widthPx }
  })
  const fits = (a: number, b: number) => boxes[a].right + gapPx <= boxes[b].left
  const allFit = (indices: number[]) => indices.every((idx, i) => i === 0 || fits(indices[i - 1], idx))

  // Only test strides that keep at least 3 ticks; for 2 ticks, prefer the outer pair [0, n - 1].
  for (let step = 1; step <= Math.floor((n - 1) / 2); step++) {
    const cand: number[] = []
    for (let i = 0; i < n; i += step) cand.push(i)
    const last = n - 1
    if (cand[cand.length - 1] !== last && fits(cand[cand.length - 1], last)) cand.push(last)
    if (allFit(cand)) return cand
  }
  if (fits(0, n - 1)) return [0, n - 1]
  return [0]
}

/** A value axis on round numbers (the board: 30 28 26 24): a step of 1, 2, 2.5 or 5 times a power of ten that gives at most
 *  `max` ticks, and the axis ends on the ticks around [lo, hi]. */
export function niceAxis(lo: number, hi: number, max = 5): { lo: number; hi: number; ticks: number[] } {
  if (hi - lo < 1e-9) {
    lo -= 1
    hi += 1
  }
  const raw = (hi - lo) / (max - 1)
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw - 1e-9) ?? 10 * mag
  const a = Math.floor(lo / step + 1e-9) * step
  const b = Math.ceil(hi / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = a; v <= b + step / 2; v += step) ticks.push(+v.toFixed(6))
  return { lo: a, hi: b, ticks }
}

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const TIME_STEPS = [5 * MIN, 10 * MIN, 15 * MIN, 30 * MIN, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY]

/** Time ticks on round local times inside [t0, t1] (the board: 00:00 06:00 12:00 18:00 for 24 hours): the smallest step
 *  that gives at most `max`; a span too short for any round time keeps its two ends. */
export function timeTicks(t0: number, t1: number, max = 5): number[] {
  const span = t1 - t0
  const step = TIME_STEPS.find((s) => span / s <= max)
  if (!step) return [t0, t1]
  const d = new Date(t0)
  if (step < HOUR) {
    const m = step / MIN
    d.setSeconds(0, 0)
    d.setMinutes(Math.ceil((d.getMinutes() + (d.getTime() < t0 ? 1 : 0)) / m) * m)
  } else if (step < DAY) {
    const h = step / HOUR
    d.setMinutes(0, 0, 0)
    if (d.getTime() < t0) d.setHours(d.getHours() + 1)
    while (d.getHours() % h) d.setHours(d.getHours() + 1)
  } else {
    d.setHours(0, 0, 0, 0)
    if (d.getTime() < t0) d.setDate(d.getDate() + 1)
  }
  const out: number[] = []
  for (let t = d.getTime(); t <= t1; ) {
    out.push(t)
    const n = new Date(t)
    if (step < DAY) n.setTime(t + step)
    else n.setDate(n.getDate() + step / DAY)
    t = n.getTime()
  }
  return out.length >= 2 ? out : [t0, t1]
}
