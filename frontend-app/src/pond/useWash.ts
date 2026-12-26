// The filter wash cycle's start and stop (doc 3 3.4, 6.6): one command at a time; the state shown is only ever what the
// board reports. After an ok reply the page stays busy until `wash_running` flips to what was asked (commandWait.ts
// holds that wait, so it survives leaving the page and a layout change).
import { useEffect } from 'react'
import { explainError } from '@/domain/errors'
import { washView, type WashView } from '@/domain/wash'
import { bool } from '@/domain/values'
import { useToast } from '@/ui/Toast'
import { beginWait, cancelWait, finishWait, takeOutcome, useCommandWait } from './commandWait'
import { useCommand } from './commands'
import { usePondLive } from './usePondLive'

export { WAIT_MS } from './commandWait'

type Action = 'start' | 'stop'
const DONE: Record<Action, string> = { stop: 'หยุดรอบล้างกรองแล้ว', start: 'เริ่มรอบล้างกรองแล้ว' }
const RUNNING: Record<Action, boolean> = { start: true, stop: false }

export function useWash(pondId: string): { view: WashView; busy: boolean; start: () => Promise<void>; stop: () => Promise<void> } {
  const live = usePondLive()
  const toast = useToast()
  const { send, busy: sending } = useCommand(pondId)
  const online = live.view.online
  const t = live.snapshot.telemetry
  const view = washView(t, live.snapshot.client.cfg_pump?.value, live.now)
  const running = bool(t.wash_running)
  const key = `${pondId}/wash`
  const wait = useCommandWait(key)
  const want = wait?.want as Action | undefined
  const waiting = !!wait

  // the board went away, or reported what was asked: the wait ends
  useEffect(() => {
    if (!want) return
    if (!online) cancelWait(key)
    else if (running === RUNNING[want]) finishWait(key, 'done')
  }, [key, want, online, running])

  // the outcome of a wait is shown once, by whichever screen is mounted
  useEffect(() => {
    if (waiting) return
    const o = takeOutcome(key)
    if (!o) return
    const a = o.want as Action
    // a timeout that ran out while no page was open proves nothing if the board has reported the change since
    if (o.kind === 'done' || running === RUNNING[a]) toast.show(DONE[a], { level: 'done' })
    else toast.show('บอร์ดยังไม่ยืนยัน ลองดูอีกครั้ง', { level: 'bad' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shown when a wait ends, not on every report
  }, [key, waiting])

  const act = async (action: Action) => {
    // nothing to send while one is out, while the board is not known to be in the other state, or while it is away
    if (waiting || !online || running === null || running === RUNNING[action]) return
    const r = await send('pump.control', { system: 'wash', action })
    // null: a command was already out, so this tap sent nothing
    if (!r) return
    if (r.ok) {
      beginWait(key, action)
      return
    }
    toast.show(r.error === 'no_reply' ? 'บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง' : explainError(r.error).text, { level: 'bad' })
  }

  return { view, busy: sending || waiting, start: () => act('start'), stop: () => act('stop') }
}
