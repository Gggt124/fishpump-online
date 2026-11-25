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

/** Wh used across a run of energy meter readings; a drop (meter reset) starts counting again from the new value. */
export function energyUsedWh(points: TsValue[]): number | null {
  const v = points.map((p) => p.value).filter((x): x is number => typeof x === 'number' && Number.isFinite(x))
  if (v.length < 2) return null
  let sum = 0
  for (let i = 1; i < v.length; i++) if (v[i] >= v[i - 1]) sum += v[i] - v[i - 1]
  return sum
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
