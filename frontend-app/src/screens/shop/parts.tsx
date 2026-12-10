// Small pieces the pond panels of the shop share.
import { useEffect, useId, useState, type ReactNode } from 'react'
import { Icon, type IconName } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'

export const NO_VALUE = 'ยังไม่ได้ค่าจากบอร์ด'

/** a value the board has not sent: said in words, never filled with a default */
export const None = () => <span className="none">{NO_VALUE}</span>

export function Note({ text, level = 'info', alert, icon }: { text: string; level?: 'info' | 'warn' | 'bad' | 'ok'; alert?: boolean; icon?: IconName }) {
  const cls = level === 'info' ? 'note' : `note ${level}`
  return (
    <div className={cls} role={alert ? 'alert' : undefined}>
      <Icon name={icon ?? (level === 'warn' || level === 'bad' ? 'alert' : 'info')} size={22} />
      <span><Phrases text={text} /></span>
    </div>
  )
}

/** true for a while after `flash()`: the "board uses the new values" toast */
export function useFlash(ms = 8000): [boolean, () => void] {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => setOn(false), ms)
    return () => clearTimeout(t)
  }, [on, ms])
  return [on, () => setOn(true)]
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fld">
      <span className="lb">{label}</span>
      {children}
    </div>
  )
}

/** A labelled field with an optional hint and an error shown under it (checked when a button is pressed). */
export function Input({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (a: { id: string; describedBy?: string; invalid?: 'true' }) => React.ReactNode }) {
  const id = useId()
  const describedBy = [hint ? `${id}-h` : '', error ? `${id}-e` : ''].filter(Boolean).join(' ') || undefined
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy, invalid: error ? 'true' : undefined })}
      {hint && <span className="hint" id={`${id}-h`}>{hint}</span>}
      {error && <p className="ferr" id={`${id}-e`}><Icon name="calert" size={18} /><span><Phrases text={error} /></span></p>}
    </div>
  )
}
