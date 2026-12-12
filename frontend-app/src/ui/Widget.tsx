import type { ReactNode } from 'react'
import { Skeleton } from './Feedback'
import { Icon, type IconName, type Tone } from './Icon'
import { StatusWord, type StatusLevel } from './StatusWord'
import { useNoNestedControl } from './useNoNestedControl'

/** Doc 2 6.5: a card of the computer bento. Put it in a `.bento` grid: 12 columns, 6 at 768-1023px (c4, c8 and c12 become 6 there; c3 and c6 keep their span). */
export function Widget({ title, icon, tone, note, link, alarm, onOpen, loading, span, rows, children }: {
  title: string
  icon: IconName
  tone: Tone
  note?: string
  link?: { label: string; onClick: () => void }
  alarm?: boolean
  onOpen?: () => void
  loading?: boolean
  span: 3 | 4 | 6 | 8 | 12
  rows?: 1 | 2
  children?: ReactNode
}) {
  const track = useNoNestedControl('Widget with onOpen', !!onOpen)
  const cls = ['wg', `c${span}`, rows === 2 ? 'r2' : '', onOpen ? 'open' : '', alarm ? 'alarm' : ''].filter(Boolean).join(' ')
  const head = (
    <span className="wh">
      <Icon name={icon} size={20} style={tone === 'off' ? 'line' : 'duo'} tone={tone === 'off' ? undefined : tone} />
      {onOpen ? (
        <button type="button" data-open className="wt ocover" onClick={onOpen}>
          <span className="ctext">{title}</span>
        </button>
      ) : (
        <span className="wt">{title}</span>
      )}
      {note && <span className="mut">{note}</span>}
      {link && (
        <button type="button" data-link className="wlk" onClick={link.onClick}>
          {link.label}
          <Icon name="right" size={16} />
        </button>
      )}
    </span>
  )
  const body = loading ? (
    <span className="cload">
      <Skeleton w="50%" h={34} />
      <Skeleton w="35%" h={14} />
    </span>
  ) : (
    children
  )
  return (
    <div ref={onOpen ? track : undefined} className={cls} role={onOpen ? undefined : 'group'} aria-label={onOpen ? undefined : title} aria-busy={loading ? 'true' : undefined}>
      {head}
      {body}
    </div>
  )
}

/** Doc 2 6.5: a big number, its unit, and below it a StatusWord. Out of range, the number turns bad. */
export function Kpi({ value, unit, level, status }: { value: string; unit?: string; level: StatusLevel; status: string }) {
  return (
    <div className={`kpi ${level}`}>
      <span className="kn">
        <span className="num">{value}</span>
        {unit && <span className="u">{unit}</span>}
      </span>
      <span className="kst">
        <StatusWord level={level}>{status}</StatusWord>
      </span>
    </div>
  )
}

/** Doc 2 6.5: 64 high; the icon is duo while the device is on and a line while it is off. The switch goes in `control`. */
export function DeviceRow({ icon, tone, on, title, detail, control }: {
  icon: IconName
  tone: Tone
  on: boolean
  title: string
  detail: string
  control?: ReactNode
}) {
  const duo = on && tone !== 'off'
  return (
    <div className="dv2">
      <span className={duo ? 'rico' : 'rico idle'}>
        <Icon name={icon} size={22} style={duo ? 'duo' : 'line'} tone={duo ? tone : undefined} />
      </span>
      <span className="rtx">
        <span className="rt">{title}</span>
        <span className="rd">{detail}</span>
      </span>
      {control && <span className="rtail">{control}</span>}
    </div>
  )
}
