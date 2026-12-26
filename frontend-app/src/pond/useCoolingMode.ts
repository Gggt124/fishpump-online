// The chiller's mode (doc 3 3.4, 6.5): one command at a time; the mode shown is only ever what the board reports.
// After an ok reply the page stays busy until the board reports the new mode (coolingWait.ts holds that wait).
import { useEffect } from 'react'
import { explainError } from '@/domain/errors'
import { coolingMode } from '@/domain/values'
import { useToast } from '@/ui/Toast'
import { useCommand } from './commands'
import { beginWait, cancelWait, finishWait, takeOutcome, useCoolWait, type CoolMode } from './coolingWait'
import { usePondLive } from './usePondLive'

export type { CoolMode }
export { WAIT_MS } from './coolingWait'

const DONE = { force_off: 'ปิดความเย็นแล้ว', auto: 'เปิดความเย็นอัตโนมัติแล้ว' } as const

export function useCoolingMode(pondId: string): { mode: CoolMode | null; testing: boolean; busy: boolean; set: (m: CoolMode) => Promise<void> } {
  const live = usePondLive()
  const toast = useToast()
  const { send, busy: sending } = useCommand(pondId)
  const online = live.view.online
  const reported = coolingMode(live.snapshot.telemetry.cooling_mode_name)
  const mode = reported === 'auto' || reported === 'force_off' ? reported : null
  const wait = useCoolWait(pondId)
  const waitMode = wait?.mode
  const waiting = !!wait

  // the board went away, or reported the mode: the wait ends
  useEffect(() => {
    if (!waitMode) return
    if (!online) cancelWait(pondId)
    else if (mode === waitMode) finishWait(pondId, 'done')
  }, [pondId, waitMode, online, mode])

  // the outcome of a wait is shown once, by whichever screen is mounted
  useEffect(() => {
    if (waiting) return
    const o = takeOutcome(pondId)
    if (!o) return
    // a timeout that ran out while no page was open proves nothing if the board has reported the mode since
    if (o.kind === 'done' || mode === o.mode) toast.show(DONE[o.mode], { level: 'done' })
    else toast.show('บอร์ดยังไม่ยืนยัน ลองดูอีกครั้ง', { level: 'bad' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shown when a wait ends, not on every mode change
  }, [pondId, waiting])

  const set = async (m: CoolMode) => {
    if (m === mode || waiting) return
    const r = await send('cooling.mode.set', { mode: m })
    // null: a command was already out, so this tap sent nothing
    if (!r) return
    if (r.ok) {
      beginWait(pondId, m)
      return
    }
    toast.show(r.error === 'no_reply' ? 'บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง' : explainError(r.error).text, { level: 'bad' })
  }

  return { mode, testing: reported === 'test', busy: sending || waiting, set }
}
