import type { ReactNode } from 'react'
import { Skeleton } from './Feedback'
import { arc } from './Gauge'
import { Icon, type IconName, type Tone } from './Icon'
import { Phrases } from './Phrases'
import { StatusWord, type StatusLevel } from './StatusWord'
import { useNoNestedControl } from './useNoNestedControl'

/** Doc 2 6.5: a card of the computer bento. Put it in a `.bento` grid: 12 columns, 6 at 768-1023px (c4, c8 and c12 become 6 there; c3 and c6 keep their span). */
export function Widget({ title, icon, tone = 'blue', note, link, alarm, onOpen, loading, span, rows, children }: {
  title: string
  icon?: IconName
  tone?: Tone
  note?: string
  link?: { label: string; onClick: () => void }
  alarm?: boolean
  onOpen?: () => void
  loading?: boolean
  span: 3 | 4 | 6 | 8 | 12
  rows?: 1 | 2
  children?: ReactNode
}) {
  const track = useNoNestedControl('Widget with onOpen', !!onOpen, true)
  const cls = ['wg', `c${span}`, rows === 2 ? 'r2' : '', onOpen ? 'open' : '', alarm ? 'alarm' : ''].filter(Boolean).join(' ')
  const head = (
    <span className="wh">
      {icon && <Icon name={icon} size={20} style={tone === 'off' ? 'line' : 'duo'} tone={tone === 'off' ? undefined : tone} />}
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

/** Doc 2 6.5: a big number, its unit, and below it a StatusWord. Out of range, the number turns bad.
 *  `dial` draws the board's small half ring beside it, lit to `frac` (0..1) in the Kpi's own tone, with optional scale ends under it. */
export function Kpi({ value, unit, level, status, statusIcon, caption, dial }: {
  value: string
  unit?: string
  level: StatusLevel
  status: string
  statusIcon?: IconName
  /** a quiet line under the word, e.g. the normal range */
  caption?: string
  dial?: { frac: number | null; tone: 'temp' | 'ph'; min?: string; max?: string }
}) {
  const f = dial?.frac ?? null
  const lit = dial && f !== null && f > 0.004 ? (level === 'bad' ? 'var(--tone-bad)' : level === 'off' ? 'var(--tone-off)' : `var(--tone-${dial.tone})`) : null
  const text = (
    <>
      <span className="kn">
        <span className="num">{value}</span>
        {unit && <span className="u">{unit}</span>}
      </span>
      <span className="kst">
        <StatusWord level={level} icon={statusIcon}><Phrases text={status} /></StatusWord>
      </span>
      {caption && <span className="kcap"><Phrases text={caption} /></span>}
    </>
  )
  if (!dial) return <div className={`kpi ${level}`}>{text}</div>
  return (
    <div className={`kpi kd ${level}`}>
      <div className="kl">{text}</div>
      <div className="kdial-w" aria-hidden="true">
        <svg className="kdial" viewBox="0 -4 140 86" focusable="false">
          <path className="gt" d={arc(1)} />
          {f !== null && lit && <path className="gf" d={arc(f)} style={{ stroke: lit }} />}
        </svg>
        {dial.min !== undefined && dial.max !== undefined && (
          <div className="kdial-e">
            <span className="num">{dial.min}</span>
            <span className="num">{dial.max}</span>
          </div>
        )}
      </div>
    </div>
  )
}

/** Doc 2 6.5: 64 high; the icon is duo while the device is on and a line while it is off. The switch goes in `control`. */
export function DeviceRow({ icon, tone, on, title, detail, control, onOpen }: {
  icon: IconName
  tone: Tone
  on: boolean
  title: string
  detail: string
  /** what sits at the right of the row: a value, a ring, a switch */
  control?: ReactNode
  /** the whole row opens the device's page; a chevron ends it when there is no `control` */
  onOpen?: () => void
}) {
  const duo = on && tone !== 'off'
  const Root = onOpen ? 'button' : 'div'
  return (
    <Root className={onOpen ? 'dv2 act' : 'dv2'} {...(onOpen ? { type: 'button' as const, onClick: onOpen } : {})}>
      <span className={duo ? 'rico' : 'rico idle'}>
        <Icon name={icon} size={22} style={duo ? 'duo' : 'line'} tone={duo ? tone : undefined} />
      </span>
      <span className="rtx">
        <span className="rt">{title}</span>
        <span className="rd">{detail}</span>
      </span>
      {control ? <span className="rtail">{control}</span> : onOpen && <span className="rtail"><Icon name="right" size={16} /></span>}
    </Root>
  )
}
