import { useId, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

type Mode = 'none' | 'text' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search'

/** The label above, the box, and the help or error below. Shared by the three fields. */
function Shell({ id, label, help, error, reason, locked, area, children }: {
  id: string
  label: string
  help?: string
  error?: string
  reason?: string
  locked?: boolean
  area?: boolean
  children: ReactNode
}) {
  return (
    <div className="fld">
      <label className="flb" htmlFor={id}>
        {label}
      </label>
      <div className={['inp', area ? 'area' : '', error ? 'bad' : '', locked ? 'locked' : ''].filter(Boolean).join(' ')}>{children}</div>
      {error ? (
        <div className="fmsg err" id={`${id}-d`}>
          <Icon name="bad" size={16} />
          <span>{error}</span>
        </div>
      ) : help ? (
        <div className="fmsg" id={`${id}-d`}>
          {help}
        </div>
      ) : null}
      {reason && (
        <span className="sr-only" id={`${id}-r`}>
          {reason}
        </span>
      )}
    </div>
  )
}

const describedBy = (id: string, has: boolean, reason?: string) => [has ? `${id}-d` : '', reason ? `${id}-r` : ''].filter(Boolean).join(' ') || undefined

/** Doc 2 4.9. Disabled shuts the field; lockedReason keeps it focusable so the reason is heard. */
export function TextField({ label, value, onChange, placeholder, help, error, disabled, lockedReason, maxLength, inputMode, autoComplete }: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  help?: string
  error?: string
  disabled?: boolean
  /** the shop locked this value: why, read aloud */
  lockedReason?: string
  maxLength?: number
  inputMode?: Mode
  autoComplete?: string
}) {
  const id = useId()
  const locked = !!lockedReason
  return (
    <Shell id={id} label={label} help={help} error={error} reason={lockedReason} locked={locked || disabled}>
      <input
        id={id}
        type="text"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        inputMode={inputMode}
        autoComplete={autoComplete}
        disabled={disabled}
        readOnly={locked}
        aria-disabled={locked ? 'true' : undefined}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy(id, !!(error || help), lockedReason)}
        onChange={(e) => !locked && onChange(e.target.value)}
      />
      {(locked || disabled) && <Icon name="lock" size={18} />}
    </Shell>
  )
}

/** A multi-line field for free text. New lines are kept; phones/desktops get a resizable box. */
export function TextArea({ label, value, onChange, placeholder, help, error, disabled, maxLength, rows = 4 }: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  help?: string
  error?: string
  disabled?: boolean
  maxLength?: number
  rows?: number
}) {
  const id = useId()
  return (
    <Shell id={id} label={label} help={help} error={error} locked={disabled} area>
      <textarea
        id={id}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        rows={rows}
        disabled={disabled}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy(id, !!(error || help))}
        onChange={(e) => onChange(e.target.value)}
      />
      {disabled && <Icon name="lock" size={18} />}
    </Shell>
  )
}

/** Hidden always; the eye shows it only while the user has pressed it. The value is never kept anywhere but the caller's state. */
export function PasswordField({ label, value, onChange, autoComplete, error }: {
  label: string
  value: string
  onChange: (v: string) => void
  autoComplete: 'current-password' | 'new-password'
  error?: string
}) {
  const id = useId()
  const [shown, setShown] = useState(false)
  return (
    <Shell id={id} label={label} error={error}>
      <input
        id={id}
        type={shown ? 'text' : 'password'}
        value={value}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy(id, !!error)}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="eye"
        aria-label={shown ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
        aria-pressed={shown}
        // a mouse press must not pull focus off the field the user is typing in
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setShown((s) => !s)}
      >
        <Icon name="eye" size={20} style={shown ? 'duo' : 'line'} tone={shown ? 'blue' : undefined} />
      </button>
    </Shell>
  )
}

export function SearchField({ label, value, onChange, placeholder, onClear, shortcut }: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder: string
  onClear: () => void
  shortcut?: 'Ctrl K'
}) {
  const id = useId()
  return (
    <div className="fld">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <div className="srch">
        <Icon name="search" size={20} />
        <input id={id} type="search" value={value} placeholder={placeholder} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
        {value && (
          <button type="button" className="x" aria-label="ล้างคำค้น" onClick={onClear}>
            <Icon name="close" size={18} />
          </button>
        )}
        {shortcut && !value && (
          <kbd className="kbd" aria-hidden="true">
            {shortcut}
          </kbd>
        )}
      </div>
    </div>
  )
}
