import { useState } from 'react'
import { useNavigate } from 'react-router'
import { DetailFrame } from '@/app/frames'
import { useSession } from '@/app/session'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { Note } from '@/ui/Note'
import { Sheet } from '@/ui/Sheet'
import { PasswordField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'

const FAILED = {
  wrong_current: 'รหัสผ่านตอนนี้ไม่ถูกต้อง',
  rejected: 'ระบบไม่รับรหัสผ่านใหม่นี้ ลองรหัสที่ยาวขึ้นหรือต่างจากเดิม',
  network: 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง',
} as const

export function PasswordPanel({ onDone, onCancel }: { onDone?: () => void; onCancel?: () => void }) {
  const tb = useTb()
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [errNext, setErrNext] = useState<string | null>(null)
  const [errAgain, setErrAgain] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setFailed(null)
    setBusy(true)
    const { minimumLength } = await tb.passwordPolicy().catch(() => ({ minimumLength: 6 }))
    const tooShort = next.length < minimumLength
    setErrNext(tooShort ? `รหัสผ่านใหม่ต้องยาวอย่างน้อย ${minimumLength} ตัว` : null)
    setErrAgain(!tooShort && next !== again ? 'รหัสผ่านใหม่สองช่องไม่ตรงกัน' : null)
    if (tooShort || next !== again) {
      setBusy(false)
      return
    }
    const r = await tb.changePassword(current, next)
    setBusy(false)
    if (r === 'ok') {
      setCurrent('')
      setNext('')
      setAgain('')
      toast.show('เปลี่ยนรหัสผ่านแล้ว', { level: 'done' })
      onDone?.()
    } else {
      setFailed(FAILED[r])
    }
  }

  return (
    <div className="st-stack">
      <PasswordField
        label="รหัสผ่านตอนนี้"
        value={current}
        onChange={setCurrent}
        autoComplete="current-password"
      />
      <PasswordField
        label="รหัสผ่านใหม่"
        value={next}
        onChange={setNext}
        autoComplete="new-password"
        error={errNext ?? undefined}
      />
      <PasswordField
        label="รหัสผ่านใหม่อีกครั้ง"
        value={again}
        onChange={setAgain}
        autoComplete="new-password"
        error={errAgain ?? undefined}
      />
      {failed && <Note level="bad">{failed}</Note>}
      <div className={onCancel ? 'st-sheetft' : 'st-acts'}>
        <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" onClick={() => void submit()}>
          เปลี่ยนรหัสผ่าน
        </Button>
        {onCancel && (
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            ยกเลิก
          </Button>
        )}
      </div>
    </div>
  )
}

export function PasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="เปลี่ยนรหัสผ่าน">
      <PasswordPanel onDone={onClose} onCancel={onClose} />
    </Sheet>
  )
}

export function PasswordScreen({ backTo = '/settings' }: { backTo?: string }) {
  const { impersonation } = useSession()
  const navigate = useNavigate()
  if (impersonation) {
    return (
      <DetailFrame title="เปลี่ยนรหัสผ่าน" backTo={backTo}>
        <div className="st-stack">
          <Note level="info">
            เปลี่ยนรหัสผ่านลูกค้าจากโหมดนี้ไม่ได้ ให้ลูกค้าเปลี่ยนเองหรือส่งลิงก์ตั้งรหัสใหม่จากหน้ารายละเอียดลูกค้า
          </Note>
          <div className="st-acts">
            <Button variant="secondary" onClick={() => navigate(backTo)}>
              กลับ
            </Button>
          </div>
        </div>
      </DetailFrame>
    )
  }
  return (
    <DetailFrame title="เปลี่ยนรหัสผ่าน" subtitle="ใช้รหัสผ่านใหม่อย่างน้อย 8 ตัว เพื่อความปลอดภัยของบัญชี" backTo={backTo}>
      <PasswordPanel />
    </DetailFrame>
  )
}
