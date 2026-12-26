import { useId } from 'react'

/** Doc 2 4.3. A switch that commands the board never flips itself: the caller turns `busy` on and waits. */
export function Switch({ label, checked, onChange, disabled, locked, busy }: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  /** held on (the dry-run guard): cannot be pressed, says why */
  locked?: boolean
  busy?: boolean
}) {
  const why = useId()
  const cls = ['tog', locked ? 'lock' : '', busy ? 'busy' : ''].filter(Boolean).join(' ')
  return (
    <>
      <button
        type="button"
        role="switch"
        className={cls}
        aria-checked={checked}
        aria-label={label}
        aria-disabled={locked ? 'true' : undefined}
        aria-describedby={locked ? why : undefined}
        aria-busy={busy ? 'true' : undefined}
        disabled={disabled}
        onClick={() => {
          if (locked || busy) return
          onChange(!checked)
        }}
      >
        <i>{busy && <span className="spin" aria-hidden="true" />}</i>
      </button>
      {locked && (
        <span id={why} className="sr-only">
          เปิดเสมอ
        </span>
      )}
    </>
  )
}
