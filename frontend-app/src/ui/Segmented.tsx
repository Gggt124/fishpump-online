import { Icon } from './Icon'

/** One choice out of a few, side by side (board ข9, ง6). The chosen one has a tick as well as the fill. */
export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: Array<{ value: T; text: string }>
  onChange: (v: T) => void
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'on' : undefined}
          onClick={() => o.value !== value && onChange(o.value)}
        >
          {value === o.value && <Icon name="ccheck" size={20} />}
          {o.text}
        </button>
      ))}
    </div>
  )
}
