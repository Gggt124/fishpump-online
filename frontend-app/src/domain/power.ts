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

/** A value from the board, or null when it is older than its fault flag. The board sends a value and its flag in the same
 *  uplink (one timestamp) and leaves the value out when the reading is not good; ThingsBoard then keeps the last good one.
 *  So a value older than its flag, whether the flag is true or has just cleared, is one the board could have sent and did not. */
export function readNumber(v: TsValue | undefined, fault: TsValue | undefined): number | null {
  if (fault !== undefined && v !== undefined && v.ts < fault.ts) return null
  return num(v)
}
