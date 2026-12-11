// The wait after the board said ok to a chiller mode, until it reports that mode (doc 3 3.4). Kept here, not in a
// screen, so leaving the page or a layout change (phone page <-> Drawer) neither ends the wait nor lets a second
// command out. The outcome (done / timeout) is handed to exactly one mounted screen, which shows its Toast.
import { useSyncExternalStore } from 'react'

export type CoolMode = 'auto' | 'force_off'
export interface CoolWait { mode: CoolMode; id: number }
export interface CoolOutcome { kind: 'done' | 'timeout'; mode: CoolMode; at: number }

/** an outcome nobody showed for longer than this is dropped: the page just shows the board's current mode */
export const OUTCOME_MAX_AGE_MS = 120_000

/** how long the board may take to report a mode it said ok to (a status comes every 2 s, or 30 s with the socket down) */
export const WAIT_MS = 35_000

const waits = new Map<string, CoolWait>()
const outcomes = new Map<string, CoolOutcome>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
let nextId = 1

function drop(pondId: string) {
  clearTimeout(timers.get(pondId))
  timers.delete(pondId)
  waits.delete(pondId)
}

export function beginWait(pondId: string, mode: CoolMode) {
  drop(pondId)
  const w = { mode, id: nextId++ }
  waits.set(pondId, w)
  timers.set(pondId, setTimeout(() => finishWait(pondId, 'timeout', w.id), WAIT_MS))
  emit()
}

/** the board reported the mode (done) or never did (timeout); nothing happens if the wait is already over */
export function finishWait(pondId: string, kind: CoolOutcome['kind'], id?: number) {
  const w = waits.get(pondId)
  if (!w || (id !== undefined && w.id !== id)) return
  drop(pondId)
  outcomes.set(pondId, { kind, mode: w.mode, at: Date.now() })
  emit()
}

/** the board went away: the wait ends and nothing is claimed */
export function cancelWait(pondId: string) {
  if (!waits.has(pondId)) return
  drop(pondId)
  emit()
}

/** the outcome nobody has shown yet; taking it removes it, so one Toast shows however many screens are mounted */
export function takeOutcome(pondId: string): CoolOutcome | null {
  const o = outcomes.get(pondId) ?? null
  if (o) outcomes.delete(pondId)
  return o && Date.now() - o.at <= OUTCOME_MAX_AGE_MS ? o : null
}

export function useCoolWait(pondId: string): CoolWait | undefined {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => waits.get(pondId),
  )
}

/** Forget every wait (on sign-out, and between tests). */
export function resetCoolWaits() {
  timers.forEach((t) => clearTimeout(t))
  timers.clear()
  waits.clear()
  outcomes.clear()
  emit()
}
