import { useEffect, useState, type ReactNode } from 'react'
import { LoginIcon as Icon } from './LoginIcon'

/** A field on the glass sheet (board ก2–ก3): the message shows under it after the button is pressed. */
export function LoginField({ id, label, error, disabled, trailing, ...input }: {
  id: string
  label: string
  error?: string
  disabled?: boolean
  trailing?: ReactNode
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'>) {
  return (
    <div className={disabled ? 'lf dis' : 'lf'}>
      <label htmlFor={id}>{label}</label>
      <div className={error ? 'lc err' : 'lc'}>
        <input id={id} disabled={disabled} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `${id}-err` : undefined} {...input} />
        {trailing}
      </div>
      {error && (
        <p className="lerr" id={`${id}-err`}>
          <Icon name="calert" size={18} />
          {error}
        </p>
      )}
    </div>
  )
}

export function Banner({ children }: { children: ReactNode }) {
  return (
    <div className="lbanner" role="alert">
      <Icon name="calert" size={22} />
      <p>{children}</p>
    </div>
  )
}

/** The brand block; the letters rise one by one only the first time the app opens. */
let lettersShown = false
export function Brand({ small, animate }: { small: boolean; animate: boolean }) {
  // decided once per mount; the flag is set in an effect, because StrictMode renders twice
  const [rise] = useState(() => animate && !lettersShown)
  useEffect(() => {
    if (rise) lettersShown = true
  }, [rise])
  return (
    <div className={small ? 'brand sm' : 'brand'}>
      <h1 className="mark" aria-label="fishpump">
        {[...'fishpump'].map((c, i) => (
          <span key={i} aria-hidden="true" className={rise ? 'ch' : undefined} style={rise ? { animationDelay: `${0.4 + i * 0.07}s` } : undefined}>
            {c}
          </span>
        ))}
      </h1>
      <p>ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่</p>
      <span className="rule" />
    </div>
  )
}
