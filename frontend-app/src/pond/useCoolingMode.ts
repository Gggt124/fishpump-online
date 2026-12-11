// The chiller's mode (doc 3 3.4, 6.5): one command at a time; the mode shown is only ever what the board reports.
import { explainError } from '@/domain/errors'
import { coolingMode } from '@/domain/values'
import { useToast } from '@/ui/Toast'
import { useCommand } from './commands'
import { usePondLive } from './usePondLive'

export type CoolMode = 'auto' | 'force_off'

export function useCoolingMode(pondId: string): { mode: CoolMode | null; testing: boolean; busy: boolean; set: (m: CoolMode) => Promise<void> } {
  const live = usePondLive()
  const toast = useToast()
  const { send, busy } = useCommand(pondId)
  const reported = coolingMode(live.snapshot.telemetry.cooling_mode_name)
  const mode = reported === 'auto' || reported === 'force_off' ? reported : null

  const set = async (m: CoolMode) => {
    if (m === mode) return
    const r = await send('cooling.mode.set', { mode: m })
    // null: a command was already out, so this tap sent nothing
    if (!r || r.ok) return
    toast.show(r.error === 'no_reply' ? 'บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง' : explainError(r.error).text, { level: 'bad' })
  }

  return { mode, testing: reported === 'test', busy, set }
}
