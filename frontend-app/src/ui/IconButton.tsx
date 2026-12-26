import type { ComponentProps, Ref } from 'react'
import { Icon, type IconName, type Tone } from './Icon'

/** Doc 2 4.2. The label is the accessible name, so it is required. */
export function IconButton({ icon, size = 22, label, tone, lit, dot, count, onClick, expanded, disabled, busy, ref }: {
  icon: IconName
  size?: ComponentProps<typeof Icon>['size']
  label: string
  tone?: Tone
  /** the icon is duo in `tone`; without it the icon is a line */
  lit?: boolean
  /** a red dot at the top right */
  dot?: boolean
  count?: number
  onClick?: () => void
  /** for the button that opens a box */
  expanded?: boolean
  disabled?: boolean
  busy?: boolean
  /** the button itself, e.g. the anchor of the Popover it opens */
  ref?: Ref<HTMLButtonElement>
}) {
  // doc 1 section 9: no duo icon in the "off" tone
  const duo = !!lit && tone !== 'off'
  return (
    <button
      ref={ref}
      type="button"
      className={icon === 'close' ? 'abtn xb' : 'abtn'}
      aria-label={count ? `${label}, ${count}` : label}
      aria-expanded={expanded}
      aria-busy={busy ? 'true' : undefined}
      disabled={disabled}
      onClick={busy ? undefined : onClick}
    >
      {busy ? <span className="spin" aria-hidden="true" /> : <Icon name={icon} size={size} style={duo ? 'duo' : 'line'} tone={duo ? tone : undefined} />}
      {dot && !count && <span className="abdot" aria-hidden="true" />}
      {!!count && (
        <span className="abcnt num" aria-hidden="true">
          {count}
        </span>
      )}
    </button>
  )
}
