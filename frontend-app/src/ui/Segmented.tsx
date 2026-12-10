import type { CSSProperties } from 'react'
import { Icon, type IconName, type Tone } from './Icon'
import { useRoving } from './useRoving'

/** Doc 2 4.5. One choice out of 2 to 5; a radiogroup with a sliding plate under the picked one. */
export function Segmented<T extends string>({ label, value, options, onChange, disabled }: {
  label: string
  value: T
  options: Array<{ value: T; text: string; icon?: IconName; tone?: Tone }>
  onChange: (v: T) => void
  disabled?: boolean
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value))
  const { onKeyDown, ref } = useRoving<HTMLButtonElement>(options.length, index, (i) => onChange(options[i].value))
  return (
    <div
      className="seg"
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled ? 'true' : undefined}
      style={{ '--sn': options.length, '--si': index } as CSSProperties}
      onKeyDown={disabled ? undefined : onKeyDown}
    >
      <i className="spill" aria-hidden="true" />
      {options.map((o, i) => {
        const on = i === index
        const duo = on && !!o.icon && o.tone !== 'off'
        return (
          <button
            key={o.value}
            ref={ref(i)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={disabled}
            onClick={() => !on && onChange(o.value)}
          >
            {o.icon && <Icon name={o.icon} size={18} style={duo ? 'duo' : 'line'} tone={duo ? o.tone : undefined} />}
            <span>{o.text}</span>
          </button>
        )
      })}
    </div>
  )
}
