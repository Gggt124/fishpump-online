import type { KeyboardEvent, ReactNode } from 'react'
import { Avatar } from './Avatar'
import { Button } from './Button'
import { Icon, type IconName, type Tone } from './Icon'
import { useNoNestedControl } from './useNoNestedControl'

/** Doc 2 6.3: surface, card ring, radius 16, overflow hidden. */
export function List({ children }: { children: ReactNode }) {
  return <div className="lst">{children}</div>
}

/** Doc 2 6.3. A coloured duo icon when lit; a line icon in the idle colour when cleared, read, or off. */
export function ListRow({ icon, avatar, tone = 'blue', lit = true, title, detail, trailing, unread, href, external, wrap, onClick }: {
  icon?: IconName
  /** when set, shows a rounded-square initial Avatar instead of an icon */
  avatar?: string
  tone?: Tone
  lit?: boolean
  title: string
  detail?: ReactNode
  trailing?: 'chevron' | ReactNode
  unread?: boolean
  /** when set the whole row is a link instead of a button */
  href?: string
  /** open the link outside the app (Facebook, Line) */
  external?: boolean
  /** let a long title/detail wrap instead of ending with … */
  wrap?: boolean
  onClick?: () => void
}) {
  const track = useNoNestedControl('ListRow with onClick', !!onClick && !href)
  const duo = lit && unread !== false && tone !== 'off'
  const body = (
    <>
      {avatar !== undefined ? (
        <Avatar name={avatar} size={32} />
      ) : icon ? (
        <span className={duo ? 'rico' : tone === 'off' ? 'rico off' : 'rico idle'}>
          <Icon name={icon} size={22} style={duo ? 'duo' : 'line'} tone={duo ? tone : undefined} />
        </span>
      ) : null}
      <span className="rtx">
        <span className="rt">{title}</span>{' '}
        {detail !== undefined && detail !== null && <span className="rd">{detail}</span>}
      </span>
      {unread && (
        <>
          <span className="dot" aria-hidden="true" />
          <span className="sr-only">ยังไม่ได้อ่าน</span>
        </>
      )}
      {trailing === 'chevron' ? (
        <span className="chev">
          <Icon name="right" size={16} />
        </span>
      ) : (
        trailing !== undefined && trailing !== null && <span className="rtail">{trailing}</span>
      )}
    </>
  )
  const cls = `row${wrap ? ' wrap' : ''}`
  if (href) {
    return (
      <a className={`${cls} act`} href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>
        {body}
      </a>
    )
  }
  if (onClick) {
    return (
      <button type="button" ref={track} className={`${cls} act`} onClick={onClick}>
        {body}
      </button>
    )
  }
  return <div className={cls}>{body}</div>
}

/** Doc 2 6.3: label left, value right; a number sits at the end in the number font. */
export function KeyValueRow({ label, value, numeric }: { label: string; value: ReactNode; numeric?: boolean }) {
  return (
    <div className="kv">
      <span className="kl">{label}</span>
      <b className={numeric ? 'kvv num' : 'kvv'}>{value}</b>
    </div>
  )
}

const STEP: Record<string, 1 | -1> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }

/** Doc 2 6.3: put these in a `role="radiogroup"` with a name. Arrow keys move to the next option and pick it. */
export function OptionRow({ icon, tone = 'blue', title, detail, selected, onSelect }: {
  icon?: IconName
  tone?: Tone
  title: string
  detail?: string
  selected: boolean
  onSelect: () => void
}) {
  const move = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = STEP[e.key]
    const group = e.currentTarget.closest('[role="radiogroup"]')
    if (!step || !group) return
    const all = Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]:not(:disabled)'))
    const next = all[(all.indexOf(e.currentTarget) + step + all.length) % all.length]
    e.preventDefault()
    next.focus()
    next.click()
  }
  // board: a state icon (the default blue, e.g. Wi-Fi) is duo only on the chosen row, line idle elsewhere;
  // a status tone (a pond's level) keeps its colour on every row
  const lit = tone !== 'off' && (selected || tone !== 'blue')
  return (
    <button type="button" role="radio" aria-checked={selected} className="opt" onClick={onSelect} onKeyDown={move}>
      {icon && (
        <span className="rico">
          <Icon name={icon} size={22} style={lit ? 'duo' : 'line'} tone={lit ? tone : tone === 'off' ? undefined : 'idle'} />
        </span>
      )}
      <span className="rtx">
        <span className="rt">{title}</span>
        {detail && <span className={tone === 'bad' ? 'rd bad' : tone === 'warn' ? 'rd warn' : 'rd'}>{detail}</span>}
      </span>
      {selected && (
        <span className="opt-ok">
          <Icon name="ok" size={22} style="duo" tone="blue" />
        </span>
      )}
    </button>
  )
}

/** Doc 2 6.3: replaces SecH. The note (a second line under the title) came over from SecH. */
export function SectionHeader({ title, note, action }: {
  title: string
  note?: string
  action?: { label: string; icon?: IconName; onClick: () => void }
}) {
  return (
    <div className={action ? 'sh has-act' : 'sh'}>
      <div className="shl">
        <h2 className="sht">{title}</h2>
        {note && <span className="shn">{note}</span>}
      </div>
      {action && (
        <Button variant="link" icon={action.icon} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  )
}
