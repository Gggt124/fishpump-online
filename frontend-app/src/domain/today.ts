// "วันนี้" on the pump and cooling pages: sums over today's history.
import type { TsValue } from '@/tb/live'

/** Local midnight of the day `now` falls on. */
export function startOfToday(now: number): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Seconds a boolean signal was true between from and to. A value before `from` sets the state at `from`. */
export function onSeconds(points: TsValue[], from: number, to: number): number {
  let total = 0
  let state: boolean | null = null
  let since = from
  for (const p of points) {
    if (typeof p.value !== 'boolean') continue
    if (p.ts <= from) {
      state = p.value
      continue
    }
    if (p.ts >= to) break
    if (state === true) total += p.ts - Math.max(since, from)
    state = p.value
    since = p.ts
  }
  if (state === true) total += to - Math.max(since, from)
  return Math.round(total / 1000)
}

/** Wh used across a run of energy meter readings. A drop means the counter restarted near 0: the new reading counts as
 *  used since the restart (only the gap before it is lost). */
export function energyUsedWh(points: TsValue[]): number | null {
  const v = points.map((p) => p.value).filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
  if (v.length < 2) return null
  let sum = 0
  for (let i = 1; i < v.length; i++) sum += v[i] >= v[i - 1] ? v[i] - v[i - 1] : v[i]
  return sum
}

// a reading this close before midnight is the baseline the day's first reading is measured against
export const BASELINE_MS = 5 * 60_000

/** Wh used since `midnight`: the readings of today, measured from the last reading just before midnight when there is one
 *  (so the stretch from midnight to the first reading counts). null while there are fewer than two readings. */
export function energyTodayWh(points: TsValue[], midnight: number): number | null {
  const sorted = [...points].sort((a, b) => a.ts - b.ts)
  const before = sorted.filter((p) => p.ts < midnight && p.ts >= midnight - BASELINE_MS).at(-1)
  const today = sorted.filter((p) => p.ts >= midnight)
  return energyUsedWh(before ? [before, ...today] : today)
}

/** Where a boolean signal changed. The first value has nothing to compare with and is not a change. */
export function transitions(points: TsValue[]): Array<{ ts: number; on: boolean }> {
  const out: Array<{ ts: number; on: boolean }> = []
  let prev: boolean | null = null
  for (const p of points) {
    if (typeof p.value !== 'boolean') continue
    if (prev !== null && p.value !== prev) out.push({ ts: p.ts, on: p.value })
    prev = p.value
  }
  return out
}
