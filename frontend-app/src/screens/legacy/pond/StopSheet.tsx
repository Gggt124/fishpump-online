// Board ข5: confirm before stopping the pump, with a time after which it starts again (spec F3).
import { useState } from 'react'
import { explainError } from '@/domain/errors'
import { stopRequest, useCommand, type StopChoice } from '@/pond/commands'
import { buzz, useDisplay } from '@/settings/useDisplay'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Sheet } from '@/ui/legacy/Sheet'

const LABEL: Record<Exclude<StopChoice, 'until_started'>, string> = { 15: '15 นาที', 30: '30 นาที', 60: '1 ชั่วโมง' }

export function StopSheet({ open, onClose, deviceId, contractVersion, onStopped }: {
  open: boolean
  onClose: () => void
  deviceId: string
  contractVersion: number | null
  /** resumeAt: when the board starts the pump again, or null for an open-ended stop */
  onStopped: (resumeAt: number | null) => void
}) {
  const timed = contractVersion !== null && contractVersion >= 2
  const choices: StopChoice[] = timed ? [15, 30, 60, 'until_started'] : ['until_started']
  const [choice, setChoice] = useState<StopChoice>(timed ? 30 : 'until_started')
  const [error, setError] = useState<string | null>(null)
  const { send, busy } = useCommand(deviceId)
  const { display } = useDisplay()

  const close = () => {
    if (busy) return
    setError(null)
    onClose()
  }

  const stop = async () => {
    setError(null)
    buzz(display)
    const req = stopRequest(choice, contractVersion)
    const r = await send(req.method, req.params)
    if (!r) return
    if (!r.ok) {
      setError(explainError(r.error).text)
      return
    }
    onStopped(choice === 'until_started' ? null : Date.now() + choice * 60_000)
    onClose()
  }

  const action = choice === 'until_started' ? 'หยุดปั๊มจนกว่าจะเปิดเอง' : `หยุดปั๊ม ${LABEL[choice]}`

  return (
    <Sheet open={open} onClose={close} labelledBy="stop-t">
      <div className="ahead">
        <span className="circ c48 bg-warn"><Icon name="alert" size={26} /></span>
        <div>
          <h3 id="stop-t">หยุดปั๊มน้ำไหม?</h3>
          <p>น้ำจะหยุดหมุนเวียนและหยุดผ่านกรอง ถ้าหยุดนาน ปลาอาจขาดออกซิเจน</p>
        </div>
      </div>
      <div className="fld">
        <span className="lb" id="stop-when">เปิดกลับเองหลังจาก</span>
        {timed ? (
          <div className="chips" role="radiogroup" aria-labelledby="stop-when">
            {choices.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={choice === c}
                className={choice === c ? 'chip2 on' : 'chip2'}
                disabled={busy}
                onClick={() => setChoice(c)}
              >
                {c === 'until_started' ? 'หยุดจนกว่าจะเปิดเอง' : LABEL[c]}
              </button>
            ))}
          </div>
        ) : (
          <span className="hint">บอร์ดรุ่นนี้ยังตั้งเวลาเปิดกลับไม่ได้</span>
        )}
        <span className="hint">
          {choice === 'until_started' ? 'ปั๊มจะหยุดจนกว่าคุณจะกดเปิด ใช้ตอนซ่อมหรือล้างบ่อ' : 'ครบเวลาแล้วปั๊มเปิดเอง ไม่ต้องจำ'}
        </span>
      </div>
      {error && <div className="note bad" role="alert"><Icon name="alert" size={22} /><span>{error}</span></div>}
      <Button variant="danger" busy={busy} onClick={stop}>{action}</Button>
      <Button variant="secondary" disabled={busy} onClick={close}>ไม่หยุด</Button>
    </Sheet>
  )
}
