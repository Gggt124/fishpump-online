import { Icon } from './Icon'

export type PumpButtonState = 'on' | 'off' | 'busy' | 'locked' | 'dead'

/** Round pump power control matching the F board `.pbtn` (78px phone, 64px computer).
 *  Busy keeps focus with aria-busy / aria-disabled; dead disables input when offline or waiting. */
export function PumpButton({ state, label, disabled, onClick }: {
  state: PumpButtonState
  label: string
  disabled?: boolean
  onClick: () => void
}) {
  const busy = state === 'busy'
  const dead = state === 'dead'
  const locked = state === 'locked'
  const off = dead || !!disabled
  return (
    <button
      type="button"
      data-card-action
      className={`pbtn ${state}`}
      aria-label={label}
      aria-pressed={state === 'on'}
      aria-busy={busy ? 'true' : undefined}
      aria-disabled={busy ? 'true' : undefined}
      disabled={off}
      onClick={() => {
        if (busy || off) return
        onClick()
      }}
    >
      {state === 'on' && (
        <span className="rip" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
      {busy && <span className="pbtn-spin" aria-hidden="true" />}
      <Icon name={locked ? 'lock' : 'powerbtn'} size={30} />
    </button>
  )
}
