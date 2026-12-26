import type { CSSProperties } from 'react'
import { Icon, type IconName, type Tone } from './Icon'
import { useRoving } from './useRoving'

/** Doc 2 4.5. One choice out of 2 to 5; a radiogroup with a sliding plate under the picked one.
 *  `value` null means nothing is picked (the value is unknown): no radio is checked, no plate, and every option can be chosen. */
export function Segmented<T extends string>({ label, value, options, onChange, disabled }: {
  label: string
  value: T | null
  options: Array<{ value: T; text: string; icon?: IconName; tone?: Tone }>
  onChange: (v: T) => void
  disabled?: boolean
}) {
  const found = options.findIndex((o) => o.value === value)
  const index = Math.max(0, found)
  const none = found < 0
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
      {!none && <i className="spill" aria-hidden="true" />}
      {options.map((o, i) => {
        const on = !none && i === index
        const duo = on && !!o.icon && o.tone !== 'off'
        return (
          <button
            key={o.value}
            ref={ref(i)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={i === index ? 0 : -1}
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
