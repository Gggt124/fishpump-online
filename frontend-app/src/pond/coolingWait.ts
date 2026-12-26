// The chiller mode's wait (doc 3 3.4, 6.5): commandWait.ts keyed by `${pondId}/cooling`, so the page, the Drawer and a
// layout change all share one wait and one Toast.
import * as w from './commandWait'
import { useCommandWait } from './commandWait'

export { OUTCOME_MAX_AGE_MS, WAIT_MS } from './commandWait'

export type CoolMode = 'auto' | 'force_off'
export interface CoolWait { mode: CoolMode; id: number }
export interface CoolOutcome { kind: 'done' | 'timeout'; mode: CoolMode; at: number }

const key = (pondId: string) => `${pondId}/cooling`

export const beginWait = (pondId: string, mode: CoolMode) => w.beginWait(key(pondId), mode)
export const finishWait = (pondId: string, kind: CoolOutcome['kind'], id?: number) => w.finishWait(key(pondId), kind, id)
export const cancelWait = (pondId: string) => w.cancelWait(key(pondId))

export function takeOutcome(pondId: string): CoolOutcome | null {
  const o = w.takeOutcome(key(pondId))
  return o && { kind: o.kind, mode: o.want as CoolMode, at: o.at }
}

export function useCoolWait(pondId: string): CoolWait | undefined {
  const x = useCommandWait(key(pondId))
  return x && { mode: x.want as CoolMode, id: x.id }
}
