// Change the signed-in user's own ThingsBoard password. The two checks run when the button is pressed, not while typing.
import { useId, useState } from 'react'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/legacy/Sheet'

const FAILED = {
  wrong_current: 'รหัสผ่านตอนนี้ไม่ถูกต้อง',
  rejected: 'ระบบไม่รับรหัสผ่านใหม่นี้ ลองรหัสที่ยาวขึ้นหรือต่างจากเดิม',
  network: 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง',
} as const

function Field({ label, value, onChange, autoComplete, error }: {
  label: string
  value: string
  onChange: (v: string) => void
  autoComplete: string
  error?: string
}) {
  const id = useId()
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="inp"
        type="password"
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
      />
      {error && <p className="ferr" id={`${id}-err`}><Icon name="calert" size={18} /><span><Phrases text={error} /></span></p>}
    </div>
  )
}

function Body({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const tb = useTb()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [errNext, setErrNext] = useState<string | null>(null)
  const [errAgain, setErrAgain] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const press = async () => {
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
      onChanged()
      onClose()
    } else setFailed(FAILED[r])
  }

  return (
    <>
      <div className="ahead">
        <span className="circ c48 bg-s2"><Icon name="lock" size={26} /></span>
        <div><h3 id="pw-t">เปลี่ยนรหัสผ่าน</h3></div>
      </div>
      <Field label="รหัสผ่านตอนนี้" value={current} onChange={setCurrent} autoComplete="current-password" />
      <Field label="รหัสผ่านใหม่" value={next} onChange={setNext} autoComplete="new-password" error={errNext ?? undefined} />
      <Field label="รหัสผ่านใหม่อีกครั้ง" value={again} onChange={setAgain} autoComplete="new-password" error={errAgain ?? undefined} />
      {failed && <div className="note bad" role="alert"><Icon name="alert" size={22} /><span><Phrases text={failed} /></span></div>}
      <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" onClick={press}>เปลี่ยนรหัสผ่าน</Button>
      <Button variant="secondary" disabled={busy} onClick={onClose}>ยกเลิก</Button>
    </>
  )
}

export function PasswordSheet({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} labelledBy="pw-t">
      <Body onClose={onClose} onChanged={onChanged} />
    </Sheet>
  )
}
