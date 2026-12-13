// "เครื่องทำงานช่วงนี้" (the computer overview): when each machine ran in a window, from the board's own history.
import type { TsValue } from '@/tb/live'
import type { Bucket } from '@/tb/queries'
import { phaseOf } from './values'

export type Span = [number, number]

/** The stretches where a boolean signal was true inside [from, to], clipped to the window. A value before `from` sets the
 *  state at `from`; a signal that was never reported inside the window has no spans (we do not guess). */
export function runSpans(points: TsValue[], from: number, to: number): Span[] {
  const sorted = [...points].filter((p) => typeof p.value === 'boolean').sort((a, b) => a.ts - b.ts)
  const out: Span[] = []
  let start: number | null = null
  for (const p of sorted) {
    const on = p.value === true
    if (p.ts <= from) {
      start = on ? from : null
      continue
    }
    if (p.ts >= to) break
    if (on && start === null) start = p.ts
    if (!on && start !== null) {
      out.push([start, p.ts])
      start = null
    }
  }
  if (start !== null) out.push([start, to])
  return out
}

/** A wash phase series (ON, OFF, IDLE) as the boolean "washing" series runSpans reads. */
export function washingPoints(phases: TsValue[]): TsValue[] {
  return phases.map((p) => ({ ts: p.ts, value: phaseOf(p) === 'on' }))
}

export const spanSeconds = (spans: Span[]): number => Math.round(spans.reduce((s, [a, b]) => s + (b - a), 0) / 1000)

export interface DailyRunHours {
  ts: number
  label: string
  pumpHrs: number | null
  chillerHrs: number | null
  washHrs: number | null
}

const HOUR_MS = 3_600_000

function nextLocalDay(ts: number): number {
  const d = new Date(ts)
  d.setDate(d.getDate() + 1)
  return d.getTime()
}

function dayLabel(ts: number): string {
  const d = new Date(ts)
  return `${d.getDate()}/${d.getMonth() + 1}`
}

function hoursInDay(buckets: Bucket[], dayStart: number, dayEnd: number, now: number): number | null {
  const samples = buckets.filter((b) => b.ts >= dayStart && b.ts < dayEnd && Number.isFinite(b.value))
  if (samples.length === 0) return null
  const avgFraction = samples.reduce((sum, b) => sum + b.value, 0) / samples.length
  const fraction = Math.max(0, Math.min(1, avgFraction))
  const dayHours = (dayEnd - dayStart) / HOUR_MS
  const elapsedHours = dayStart <= now && now < dayEnd
    ? Math.max(0, (now - dayStart) / HOUR_MS)
    : now <= dayStart
      ? 0
      : dayHours
  return fraction * elapsedHours
}

/** Daily run hours per machine from agg=AVG fractional buckets (0..1), capped at elapsed hours on the current partial day. */
export function dailyRunHours(
  series: { pump: Bucket[]; chiller: Bucket[]; wash: Bucket[] },
  fromDayStartMs: number,
  toMs: number,
  now: number,
): DailyRunHours[] {
  const out: DailyRunHours[] = []
  for (let dayStart = fromDayStartMs; dayStart < toMs;) {
    const dayEnd = nextLocalDay(dayStart)
    out.push({
      ts: dayStart,
      label: dayLabel(dayStart),
      pumpHrs: hoursInDay(series.pump, dayStart, dayEnd, now),
      chillerHrs: hoursInDay(series.chiller, dayStart, dayEnd, now),
      washHrs: hoursInDay(series.wash, dayStart, dayEnd, now),
    })
    dayStart = dayEnd
  }
  return out
}
