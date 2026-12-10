import type { ReactNode } from 'react'
import { Skeleton } from './Feedback'
import { Icon, type IconName, type Tone } from './Icon'
import { useNoNestedControl } from './useNoNestedControl'

/** Doc 2 6.1. With `onOpen` the whole card is one button, so nothing inside it may be a button.
 *  A card with a head (title or icon) is a pond card (padding 14); one without is a plain box (16). */
export function Card({ title, icon, tone = 'blue', onOpen, alarm, loading, children }: {
  title?: string
  icon?: IconName
  tone?: Tone
  onOpen?: () => void
  alarm?: boolean
  loading?: boolean
  children?: ReactNode
}) {
  const track = useNoNestedControl('Card with onOpen', !!onOpen)
  const cls = ['card', onOpen ? 'open' : '', alarm ? 'alarm' : '', title || icon ? 'headed' : ''].filter(Boolean).join(' ')
  const head = (title || icon) && (
    <span className="chead">
      {icon && <Icon name={icon} size={20} style={tone === 'off' ? 'line' : 'duo'} tone={tone === 'off' ? undefined : tone} />}
      {title && <span className="ctitle">{title}</span>}
      {onOpen && (
        <span className="cgo">
          <Icon name="right" size={16} />
        </span>
      )}
    </span>
  )
  const body = loading ? (
    <span className="cload">
      <Skeleton w="60%" h={28} />
      <Skeleton w="40%" h={14} />
    </span>
  ) : (
    children
  )
  if (onOpen) {
    return (
      <button type="button" ref={track} className={cls} onClick={onOpen} aria-busy={loading ? 'true' : undefined}>
        {head}
        {body}
      </button>
    )
  }
  return (
    <div className={cls} role={title ? 'group' : undefined} aria-label={title} aria-busy={loading ? 'true' : undefined}>
      {head}
      {body}
    </div>
  )
}
