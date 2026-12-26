import { useState } from 'react'
import { FormFrame } from '@/app/frames'
import { useSession } from '@/app/session'
import { useUnsavedGuard } from '@/app/unsaved'
import { useOnline } from '@/app/useOnline'
import { useTb } from '@/tb/context'
import { TextField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'

const normalizePhone = (raw: string) => raw.replace(/[\s-]/g, '').trim()
const isValidThaiPhone = (digits: string) => /^0\d{8,9}$/.test(digits)

export function PhoneScreen() {
  const tb = useTb()
  const { user, updateUser } = useSession()
  const phoneOnline = useOnline()
  const toast = useToast()

  const stored = user?.phone ?? ''
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const value = draft ?? stored
  const dirty = normalizePhone(value) !== normalizePhone(stored)

  const handleSave = async (): Promise<{ ok: boolean }> => {
    if (busy || !dirty) return { ok: false }
    const digits = normalizePhone(value)
    if (!isValidThaiPhone(digits)) {
      setFieldError('กรอกเบอร์โทร 9–10 หลัก ขึ้นต้นด้วย 0')
      return { ok: false }
    }
    setFieldError(null)
    setSaveError(null)
    setBusy(true)
    try {
      const updated = await tb.savePhone(digits)
      updateUser(updated)
      setDraft(null)
      toast.show('บันทึกเบอร์โทรแล้ว', { level: 'done' })
      return { ok: true }
    } catch {
      setSaveError('บันทึกเบอร์โทรไม่สำเร็จ ลองอีกครั้ง')
      return { ok: false }
    } finally {
      setBusy(false)
    }
  }

  const guard = useUnsavedGuard(dirty, handleSave)

  return (
    <FormFrame
      title="เบอร์โทร"
      backTo="/settings"
      state={!phoneOnline ? 'phoneOffline' : 'ready'}
      save={{
        label: 'บันทึก',
        busy,
        error: saveError,
        disabled: !dirty || !phoneOnline,
        onSave: () => void handleSave(),
      }}
    >
      <div className="st-stack">
        <section className="st-box">
          <TextField
            label="เบอร์มือถือ"
            value={value}
            onChange={(v) => {
              setDraft(v)
              setFieldError(null)
              setSaveError(null)
            }}
            placeholder="08x-xxx-xxxx"
            help="ร้านใช้เบอร์นี้โทรหาคุณตอนบ่อมีเรื่องอันตราย"
            error={fieldError ?? undefined}
            inputMode="tel"
            autoComplete="tel"
            maxLength={20}
            disabled={busy}
          />
        </section>
        {guard.dialog}
      </div>
    </FormFrame>
  )
}
