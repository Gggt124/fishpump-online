/** Values come every 30 s; three missed rounds make a value old (spec 7.1). */
export const STALE_MS = 90_000

/** Age of a value, never negative (a board clock ahead of ours counts as now). */
export function ageMs(ts: number, now: number): number {
  return Math.max(0, now - ts)
}

/** True when there is no value or it is older than 90 s. */
export function isStale(ts: number | undefined | null, now: number): boolean {
  if (ts === undefined || ts === null) return true
  return ageMs(ts, now) > STALE_MS
}
