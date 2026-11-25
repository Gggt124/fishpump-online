import type { TsValue } from '@/tb/live'

/** A finite number, or null for anything else (missing, text, NaN). */
export function num(v: TsValue | undefined): number | null {
  const x = v?.value
  return typeof x === 'number' && Number.isFinite(x) ? x : null
}

export function bool(v: TsValue | undefined): boolean | null {
  const x = v?.value
  return typeof x === 'boolean' ? x : null
}

export function str(v: TsValue | undefined): string | null {
  const x = v?.value
  return typeof x === 'string' ? x : null
}

/** Seconds left on a countdown sent at v.ts, as of now. */
export function remainingSec(v: TsValue | undefined, now: number): number | null {
  const s = num(v)
  if (s === null || !v) return null
  return Math.max(0, s - Math.max(0, now - v.ts) / 1000)
}
