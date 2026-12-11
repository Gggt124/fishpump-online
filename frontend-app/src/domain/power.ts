// The power numbers of the pond (doc 3 6.7): one place for "the total", so the page, the pond card and the desk widget cannot drift.
import type { TsValue } from '@/tb/live'
import { num } from './values'

/** The total of the meters that answer. One missing meter is never 0 W: the total is then the other one alone and `partial` says so. */
export function powerTotal(pumpW: number | null, chillerW: number | null): { totalW: number | null; partial: boolean } {
  const metered = [pumpW, chillerW].filter((w): w is number => w !== null)
  return {
    totalW: metered.length ? Math.round(metered.reduce((a, b) => a + b, 0)) : null,
    partial: metered.length === 1,
  }
}

/** A value from the board, or null when the board says its sensor is broken. ThingsBoard keeps the last good value of a key
 *  the board stopped sending, so a fault flag that is true and newer than the value means the value is old news. */
export function readNumber(v: TsValue | undefined, fault: TsValue | undefined): number | null {
  if (fault?.value === true && v !== undefined && v.ts < fault.ts) return null
  return num(v)
}
