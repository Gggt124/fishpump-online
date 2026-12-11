// The wait after the board said ok to a command, until it reports the change (doc 3 3.4). Kept here, not in a screen,
// so leaving the page or a layout change (phone page <-> Drawer) neither ends the wait nor lets a second command out.
// One wait per key (`${pondId}/${system}`); its outcome (done / timeout) is handed to exactly one mounted screen,
// which shows its Toast. Used by the chiller mode (coolingWait.ts) and the filter wash (useWash.ts).
import { useSyncExternalStore } from 'react'

export interface CommandWait { want: string; id: number }
export interface CommandOutcome { kind: 'done' | 'timeout'; want: string; at: number }

/** an outcome nobody showed for longer than this is dropped: the page just shows what the board reports */
export const OUTCOME_MAX_AGE_MS = 120_000

/** how long the board may take to report what it said ok to (a status comes every 2 s, or 30 s with the socket down) */
export const WAIT_MS = 35_000

const waits = new Map<string, CommandWait>()
const outcomes = new Map<string, CommandOutcome>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
let nextId = 1

function drop(key: string) {
  clearTimeout(timers.get(key))
  timers.delete(key)
  waits.delete(key)
}

export function beginWait(key: string, want: string) {
  drop(key)
  const w = { want, id: nextId++ }
  waits.set(key, w)
  timers.set(key, setTimeout(() => finishWait(key, 'timeout', w.id), WAIT_MS))
  emit()
}

/** the board reported the change (done) or never did (timeout); nothing happens if the wait is already over */
export function finishWait(key: string, kind: CommandOutcome['kind'], id?: number) {
  const w = waits.get(key)
  if (!w || (id !== undefined && w.id !== id)) return
  drop(key)
  outcomes.set(key, { kind, want: w.want, at: Date.now() })
  emit()
}

/** the board went away: the wait ends and nothing is claimed */
export function cancelWait(key: string) {
  if (!waits.has(key)) return
  drop(key)
  emit()
}

/** the outcome nobody has shown yet; taking it removes it, so one Toast shows however many screens are mounted */
export function takeOutcome(key: string): CommandOutcome | null {
  const o = outcomes.get(key) ?? null
  if (o) outcomes.delete(key)
  return o && Date.now() - o.at <= OUTCOME_MAX_AGE_MS ? o : null
}

export function useCommandWait(key: string): CommandWait | undefined {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => waits.get(key),
  )
}

/** Forget every wait (on sign-out, and between tests). */
export function resetCommandWaits() {
  timers.forEach((t) => clearTimeout(t))
  timers.clear()
  waits.clear()
  outcomes.clear()
  emit()
}
