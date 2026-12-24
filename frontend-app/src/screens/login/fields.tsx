import type { InputHTMLAttributes, ReactNode } from 'react'
import { FRoot } from '@/app/FRoot'
import { BrandLogo } from '@/ui/BrandLogo'
import { Icon } from '@/ui/Icon'

/** F-themed form field preserving exact id, focus, aria-invalid, aria-describedby, and disabled contracts. */
export function LoginField({
  id,
  label,
  labelAction,
  error,
  disabled,
  trailing,
  ...input
}: {
  id: string
  label: string
  labelAction?: ReactNode
  error?: string
  disabled?: boolean
  trailing?: ReactNode
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>) {
  return (
    <div className="fld lg-field-wrap">
      {labelAction ? (
        <div className="lg-flb-row">
          <label className="flb" htmlFor={id}>{label}</label>
          {labelAction}
        </div>
      ) : (
        <label className="flb" htmlFor={id}>{label}</label>
      )}
      <div className={['inp', error ? 'bad' : '', disabled ? 'locked' : ''].filter(Boolean).join(' ')}>
        <input
          id={id}
          disabled={disabled}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          {...input}
        />
        {trailing}
      </div>
      {error && (
        <p className="fmsg err" id={`${id}-err`}>
          <Icon name="bad" size={16} />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}

/** Concept B centered minimal shell shared by LoginScreen and SetPasswordScreen. */
export function AuthShell({
  theme,
  onToggleTheme,
  motion,
  screen,
  overlay,
  children,
}: {
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  motion: boolean
  screen: 'login' | 'set-password'
  overlay?: ReactNode
  children: ReactNode
}) {
  return (
    <FRoot theme={theme} motion={motion}>
      <button
        type="button"
        className="lg-theme-btn"
        aria-label={theme === 'dark' ? 'สลับเป็นธีมสว่าง' : 'สลับเป็นธีมมืด'}
        onClick={onToggleTheme}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} style="line" />
      </button>
      <main className="lg-shell" data-screen={screen}>
        <div className="lg-grid" aria-hidden="true" />
        <div className="lg-stack">
          <div className="lg-brand">
            <BrandLogo alt="Magic drum Filter" />
          </div>
          {children}
          <p className="lg-help">
            <span className="nb">บัญชีสร้างโดยผู้ติดตั้งบ่อของคุณ</span>
            <br />
            <span className="nb">หากยังไม่มีบัญชี กรุณาติดต่อผู้ติดตั้ง</span>
          </p>
        </div>
      </main>
      {overlay}
    </FRoot>
  )
}

export function EnteringOverlay({ label = 'กำลังเข้าสู่ระบบ…' }: { label?: string }) {
  return (
    <div className="lg-entering" role="status">
      <BrandLogo className="f-splash-logo" alt="Magic drum Filter" />
      <div className="f-splash-bar" aria-hidden="true"><span /></div>
      <b className="f-splash-label">{label}</b>
    </div>
  )
}
