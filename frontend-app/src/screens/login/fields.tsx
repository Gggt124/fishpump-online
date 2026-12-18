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

/** The brand block; the logo rises once only the first time the app opens. */
let brandShown = false
export function Brand({ small, animate }: { small: boolean; animate: boolean }) {
  // decided once per mount; the flag is set in an effect, because StrictMode renders twice
  const [rise] = useState(() => animate && !brandShown)
  useEffect(() => {
    if (rise) brandShown = true
  }, [rise])
  return (
    <div className={small ? 'brand sm' : 'brand'}>
      <h1 className="mark">
        <img
          src="/icons/brand-dark.png"
          alt="Magic drum Filter"
          width={256}
          height={198}
          className={rise ? 'logo-rise' : undefined}
        />
      </h1>
      <p>ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่</p>
      <span className="rule" />
    </div>
  )
}
