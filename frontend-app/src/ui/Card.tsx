import type { ReactNode } from 'react'
import { Skeleton } from './Feedback'
import { Icon, type IconName, type Tone } from './Icon'
import { useNoNestedControl } from './useNoNestedControl'

/** Doc 2 6.1. With `onOpen` the whole card is one button, so nothing inside it may be a button.
 *  The open action is a stretched button over the card (its ::after), so a pump Switch can sit in the card above it.
 *  A card with a head (title or icon) is a pond card (padding 14); one without is a plain box (16). */
export function Card({ title, icon, tone = 'blue', onOpen, alarm, loading, aside, children }: {
  title?: string
  icon?: IconName
  tone?: Tone
  onOpen?: () => void
  alarm?: boolean
  loading?: boolean
  /** a short note at the right of the head, before the arrow (the board's "วันนี้ 6.2 kWh") */
  aside?: ReactNode
  children?: ReactNode
}) {
  const track = useNoNestedControl('Card with onOpen', !!onOpen, true)
  const cls = ['card', onOpen ? 'open' : '', alarm ? 'alarm' : '', title || icon ? 'headed' : ''].filter(Boolean).join(' ')
  const head = (title || icon || onOpen || aside) && (
    <span className={aside ? 'chead ha' : 'chead'}>
      {icon && <Icon name={icon} size={20} style={tone === 'off' ? 'line' : 'duo'} tone={tone === 'off' ? undefined : tone} />}
      {onOpen ? (
        <button type="button" data-open className="ctitle ocover" onClick={onOpen}>
          <span className="ctext">{title ?? 'เปิด'}</span>
        </button>
      ) : (
        title && <span className="ctitle">{title}</span>
      )}
      {aside && <span className="caside">{aside}</span>}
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
  return (
    <div ref={onOpen ? track : undefined} className={cls} role={title && !onOpen ? 'group' : undefined} aria-label={onOpen ? undefined : title} aria-busy={loading ? 'true' : undefined}>
      {head}
      {body}
    </div>
  )
}
