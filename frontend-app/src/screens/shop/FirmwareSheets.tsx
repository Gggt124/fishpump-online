import { useRef, useState } from 'react'
import { compareVersion } from '@/domain/ota'
import { failText } from '@/shop/failText'
import { useTb } from '@/tb/context'
import { Dialog } from '@/ui/Dialog'
import { useToast } from '@/ui/Toast'

export interface Target {
  id: string
  name: string
  /** the version the board runs now, when known */
  running?: string | null
}

/** Confirm and send one package to chosen boards sequentially; retries only failed boards. */
export function SendDialog({
  version,
  packageId,
  boards,
  onClose,
  onChanged,
  onSent,
}: {
  version: string
  packageId: string
  boards: Target[]
  onClose: (sentIds: string[]) => void
  onSent?: (id: string, at: number) => void
  onChanged: () => void
}) {
  const tb = useTb()
  const toast = useToast()
  const [running, setRunning] = useState(false)
  const [sentIds, setSentIds] = useState<string[]>([])
  const [failed, setFailed] = useState<Target[]>([])
  const [why, setWhy] = useState<Record<string, string>>({})
  const lock = useRef(false)

  const downgrades = boards.filter((b) => b.running && compareVersion(b.running, version) > 0)
  const baseDetail =
    'บอร์ดจะดาวน์โหลดเอง ตรวจไฟล์ แล้วรีสตาร์ต 1 ครั้ง ปั๊มหยุดราว 30 วินาที ลูกค้าไม่ต้องทำอะไร' +
    (downgrades.length > 0
      ? ` · คำเตือน: ${downgrades.map((b) => `${b.name}ใช้รุ่น ${b.running} อยู่ ใหม่กว่า ${version} ส่งแล้วบอร์ดจะถอยรุ่น`).join(', ')}`
      : '')

  const send = async (list: Target[]) => {
    if (lock.current) return
    lock.current = true
    setRunning(true)
    const nextSent = [...sentIds]
    const nextFailed: Target[] = []
    const nextWhy: Record<string, string> = {}

    for (const b of list) {
      const at = Date.now()
      try {
        await tb.assignFirmware(b.id, packageId)
        if (!nextSent.includes(b.id)) nextSent.push(b.id)
        onSent?.(b.id, at)
      } catch (e) {
        nextFailed.push(b)
        nextWhy[b.id] = failText(e)
      }
    }

    onChanged()
    setSentIds(nextSent)
    setFailed(nextFailed)
    setWhy(nextWhy)
    lock.current = false
    setRunning(false)

    if (nextFailed.length === 0) {
      toast.show('ส่งงานอัปเดตแล้ว', { level: 'done' })
      onClose(nextSent)
    }
  }

  const inRetry = failed.length > 0

  return (
    <Dialog
      open
      tone={inRetry ? 'bad' : 'info'}
      title={inRetry ? `ส่งไม่สำเร็จ ${failed.length} บอร์ด` : `อัปเดต ${boards.length} บอร์ดเป็นรุ่น ${version}?`}
      detail={
        inRetry
          ? failed.map((b) => `${b.name}${why[b.id] ? ` (${why[b.id]})` : ''}`).join(', ')
          : baseDetail
      }
      confirm={{
        label: inRetry ? `ลองอีกครั้ง ${failed.length} บอร์ด` : 'ส่งอัปเดต',
        variant: 'primary',
        busy: running,
        onClick: () => void send(inRetry ? failed : boards),
      }}
      cancel={{
        label: inRetry ? 'ปิด' : 'ไม่ส่ง',
        disabled: running,
        onClick: () => {
          if (!running) onClose(sentIds)
        },
      }}
    />
  )
}

/** Take the offered version away from one board. A board that is already installing finishes. */
export function CancelDialog({
  board,
  onClose,
  onChanged,
}: {
  board: Target
  onClose: () => void
  onChanged: () => void
}) {
  const tb = useTb()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)

  const cancel = async () => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await tb.assignFirmware(board.id, null)
      onChanged()
      toast.show(`ยกเลิกงานอัปเดตของ ${board.name} แล้ว`, { level: 'info' })
      onClose()
    } catch (e) {
      toast.show(`ยกเลิกไม่ได้ ${failText(e)}`, { level: 'bad' })
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      tone="info"
      title={`ยกเลิกงานอัปเดตของ ${board.name}?`}
      detail="ถ้าบอร์ดกำลังติดตั้งอยู่ จะติดตั้งต่อจนเสร็จ"
      confirm={{
        label: 'ยกเลิกงานอัปเดต',
        variant: 'danger',
        busy,
        onClick: () => void cancel(),
      }}
      cancel={{
        label: 'ไม่ยกเลิก',
        disabled: busy,
        onClick: () => {
          if (!busy) onClose()
        },
      }}
    />
  )
}
