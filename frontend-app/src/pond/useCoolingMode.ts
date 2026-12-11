// The chiller's mode (doc 3 3.4, 6.5): one command at a time; the mode shown is only ever what the board reports.
// After an ok reply the page stays busy until the board reports the new mode (or gives up after WAIT_MS).
import { useEffect, useState } from 'react'
import { explainError } from '@/domain/errors'
import { coolingMode } from '@/domain/values'
import { useToast } from '@/ui/Toast'
import { useCommand } from './commands'
import { usePondLive } from './usePondLive'

export type CoolMode = 'auto' | 'force_off'

/** how long the board may take to report a mode it said ok to (a status comes every 2 s, or 30 s with the socket down) */
export const WAIT_MS = 35_000

export function useCoolingMode(pondId: string): { mode: CoolMode | null; testing: boolean; busy: boolean; set: (m: CoolMode) => Promise<void> } {
  const live = usePondLive()
  const toast = useToast()
  const { send, busy: sending } = useCommand(pondId)
  const online = live.view.online
  const reported = coolingMode(live.snapshot.telemetry.cooling_mode_name)
  const mode = reported === 'auto' || reported === 'force_off' ? reported : null
  // the mode the board said ok to and has not reported yet
  const [pending, setPending] = useState<{ mode: CoolMode; id: number } | null>(null)
  const [done, setDone] = useState<{ mode: CoolMode; id: number } | null>(null)

  // derived from props, so set during render: offline drops the wait, a report of the mode ends it
  if (pending && !online) setPending(null)
  else if (pending && mode === pending.mode) {
    setPending(null)
    setDone(pending)
  }
  const waiting = pending !== null

  useEffect(() => {
    if (done) toast.show(done.mode === 'force_off' ? 'ปิดความเย็นแล้ว' : 'เปิดความเย็นอัตโนมัติแล้ว', { level: 'done' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one toast per answered command
  }, [done])

  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => {
      setPending(null)
      toast.show('บอร์ดยังไม่ยืนยัน ลองดูอีกครั้ง', { level: 'bad' })
    }, WAIT_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the timer belongs to one pending command
  }, [pending])

  const set = async (m: CoolMode) => {
    if (m === mode || waiting) return
    const r = await send('cooling.mode.set', { mode: m })
    // null: a command was already out, so this tap sent nothing
    if (!r) return
    if (r.ok) {
      setPending({ mode: m, id: Date.now() })
      return
    }
    toast.show(r.error === 'no_reply' ? 'บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง' : explainError(r.error).text, { level: 'bad' })
  }

  return { mode, testing: reported === 'test', busy: sending || waiting, set }
}
