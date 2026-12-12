// "เครื่องทำงานช่วงนี้" (the computer overview): when each machine ran in a window, from the board's own history.
import type { TsValue } from '@/tb/live'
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
