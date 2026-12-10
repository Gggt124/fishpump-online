// Board จ5: the two questions of the update screen, asked in a sheet. Nothing is sent before the answer, and nothing is sent twice by itself.
import { useRef, useState } from 'react'
import { compareVersion } from '@/domain/ota'
import { failText } from '@/shop/failText'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Sheet } from '@/ui/legacy/Sheet'
import { Note } from './parts'

export interface Target {
  id: string
  name: string
  /** the version the board runs now, when known */
  running?: string | null
}

type Result = 'wait' | 'sending' | 'sent' | 'failed'
type Why = Record<string, string>

const RESULT_TEXT: Record<Result, string> = { wait: 'รอส่ง', sending: 'กำลังส่ง…', sent: 'ส่งงานแล้ว', failed: 'ส่งไม่ได้ ลองอีกครั้ง' }

/** Send one package to the chosen boards, one board at a time, and say how each went. */
export function SendSheet({ version, packageId, boards, onClose, onChanged, onSent }: {
  version: string
  packageId: string
  boards: Target[]
  onClose: (sentIds: string[]) => void
  /** the boards that were sent, with the moment each was sent */
  onSent?: (id: string, at: number) => void
  /** something was sent: the tables should read again */
  onChanged: () => void
}) {
  const tb = useTb()
  const [results, setResults] = useState<Record<string, Result>>({})
  const [why, setWhy] = useState<Why>({})
  const [running, setRunning] = useState(false)
  const lock = useRef(false)
  const asked = Object.keys(results).length > 0
  const failed = boards.filter((b) => results[b.id] === 'failed')
  const sentIds = boards.filter((b) => results[b.id] === 'sent').map((b) => b.id)
  const back = boards.filter((b) => b.running && compareVersion(b.running, version) > 0)

  const send = async (list: Target[]) => {
    if (lock.current) return
    lock.current = true
    setRunning(true)
    setResults((r) => ({ ...r, ...Object.fromEntries(list.map((b) => [b.id, 'wait' as Result])) }))
    for (const b of list) {
      setResults((r) => ({ ...r, [b.id]: 'sending' }))
      let result: Result = 'sent'
      const at = Date.now()
      try {
        await tb.assignFirmware(b.id, packageId)
        onSent?.(b.id, at)
      } catch (e) {
        result = 'failed'
        setWhy((w) => ({ ...w, [b.id]: failText(e) }))
      }
      setResults((r) => ({ ...r, [b.id]: result }))
    }
    onChanged()
    lock.current = false
    setRunning(false)
  }

  const close = () => {
    if (!running) onClose(sentIds)
  }

  return (
    <Sheet open onClose={close} labelledBy="fw-send-t">
      <div className="ahead">
        <span className="circ c48 bg-brand"><Icon name="download" size={26} /></span>
        <div>
          <h3 id="fw-send-t">ส่งรุ่น {version} ไปที่ {boards.length} บอร์ด?</h3>
          <p>บอร์ดจะดาวน์โหลดเอง ตรวจไฟล์ แล้วรีสตาร์ต 1 ครั้ง ลูกค้าไม่ต้องทำอะไร</p>
        </div>
      </div>
      <ul className="fwlist">
        {boards.map((b) => (
          <li key={b.id}>
            <span>{b.name}</span>
            {results[b.id] && <span className={`st ${results[b.id] === 'sent' ? 'ok' : results[b.id] === 'failed' ? 'bad' : 'warn'}`} role={results[b.id] === 'failed' ? 'alert' : undefined}>{RESULT_TEXT[results[b.id]]}</span>}
            {results[b.id] === 'failed' && why[b.id] && <span className="when">{why[b.id]}</span>}
          </li>
        ))}
      </ul>
      {back.map((b) => (
        <Note key={b.id} level="warn" text={`${b.name}ใช้รุ่น ${b.running} อยู่ ใหม่กว่า ${version} ส่งแล้วบอร์ดจะถอยรุ่น`} />
      ))}
      {!asked && (
        <>
          <Button variant="primary" onClick={() => void send(boards)}>ส่งรุ่น {version}</Button>
          <Button variant="secondary" onClick={close}>ไม่ส่ง</Button>
        </>
      )}
      {asked && (
        <>
          {failed.length > 0 && !running && (
            <Button variant="primary" onClick={() => void send(failed)}>ลองอีกครั้ง {failed.length} บอร์ด</Button>
          )}
          <Button variant={failed.length > 0 ? 'secondary' : 'primary'} busy={running} busyText="กำลังส่ง…" onClick={close}>
            {failed.length > 0 ? 'ปิด' : 'เสร็จ'}
          </Button>
        </>
      )}
    </Sheet>
  )
}

/** Take the offered version away from one board. A board that is already installing finishes. */
export function CancelSheet({ board, onClose, onChanged }: { board: Target; onClose: () => void; onChanged: () => void }) {
  const tb = useTb()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)

  const cancel = async () => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(null)
    try {
      await tb.assignFirmware(board.id, null)
      onChanged()
      onClose()
    } catch (e) {
      setError(`ยกเลิกไม่ได้ ${failText(e)}`)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={() => !busy && onClose()} labelledBy="fw-cancel-t">
      <div className="ahead">
        <span className="circ c48 bg-warn"><Icon name="alert" size={26} /></span>
        <div>
          <h3 id="fw-cancel-t">ยกเลิกงานอัปเดตของ {board.name}?</h3>
          <p>ถ้าบอร์ดกำลังติดตั้งอยู่ จะติดตั้งต่อจนเสร็จ</p>
        </div>
      </div>
      {error && <div className="note bad" role="alert"><Icon name="alert" size={22} /><span>{error}</span></div>}
      <Button variant="danger" busy={busy} busyText="กำลังยกเลิก…" onClick={() => void cancel()}>ยกเลิกงานอัปเดต</Button>
      <Button variant="secondary" disabled={busy} onClick={onClose}>ไม่ยกเลิก</Button>
    </Sheet>
  )
}
