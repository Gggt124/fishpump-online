import type { ReactNode } from 'react'
import { Icon, type IconName, type Tone } from './Icon'

export type NavItemProps = {
  icon: IconName
  text: string
  current?: boolean
  count?: number
  tone?: Tone
  /** a settings category: its icon is always a coloured duo (doc 1 icon rule 2) */
  category?: boolean
  /** the second line of a pond row, in the colour of `tone` */
  detail?: ReactNode
  onClick: () => void
  /** shows a lock and says it is for the shop owner (doc 3 3.1); the caller decides what a press does */
  locked?: boolean
}

/** Doc 2 7.5. Current = selected fill, primary-ink text, duo icon. */
export function NavItem({ icon, text, current, count, tone = 'blue', category, detail, onClick, locked }: NavItemProps) {
  const lit = !!current || !!category || !!detail
  return (
    <button type="button" className={detail ? 'ni pd' : 'ni'} aria-current={current ? 'page' : undefined} onClick={onClick}>
      <Icon name={icon} size={20} style={lit ? 'duo' : 'line'} tone={lit ? tone : 'idle'} />
      {detail ? (
        <span className="rtx">
          <b>{text}</b>
          <span className={`t-${tone}`}>{detail}</span>
        </span>
      ) : (
        <span>{text}</span>
      )}
      {!!count && <span className="ncnt num" aria-hidden="true">{count}</span>}
      {!!count && <span className="sr-only"> {count}</span>}
      {locked && <span className="lk" aria-hidden="true"><Icon name="lock" size={16} /></span>}
      {locked && <span className="sr-only">, เฉพาะเจ้าของร้าน</span>}
    </button>
  )
}

function Brand({ name }: { name?: string }) {
  return (
    <div className="wmk">
      <i><Icon name="pond" size={18} style="duo" /></i>
      {name}
    </div>
  )
}

/** Doc 2 7.5, computer 1024 and up: 244 wide. */
export function SideNav({ brand, sections, footer }: {
  brand: string
  sections: Array<{ title?: string; count?: number; items: NavItemProps[] }>
  footer?: ReactNode
}) {
  return (
    <div className="sb">
      <Brand name={brand} />
      <nav className="sbn" aria-label="เมนู">
        {sections.map((s, i) => (
          <div key={s.title ?? i} className="nsg">
            {s.title && (
              <div className="nsec">
                <span>{s.title}</span>
                {s.count !== undefined && <span className="num">{s.count}</span>}
              </div>
            )}
            <div className="nlist">
              {s.items.map((item) => (
                <NavItem key={item.text} {...item} />
              ))}
            </div>
          </div>
        ))}
      </nav>
      {footer && <div className="sfoot">{footer}</div>}
    </div>
  )
}

export type RailPond = { name: string; level: 'ok' | 'warn' | 'bad' | 'off'; onClick: () => void }

const POND: Record<RailPond['level'], { icon: IconName; tone: Tone }> = {
  ok: { icon: 'ok', tone: 'guard' },
  warn: { icon: 'warn', tone: 'warn' },
  bad: { icon: 'bad', tone: 'bad' },
  off: { icon: 'off', tone: 'off' },
}

/** Doc 2 7.5, computer 768-1023: 72 wide, icons only. The name is in `aria-label` and in a tooltip on hover and focus. */
export function SideRail({ items, ponds }: { items: NavItemProps[]; ponds?: RailPond[] }) {
  return (
    <div className="rail">
      <Brand />
      <nav className="rln" aria-label="เมนู">
        {items.map((item) => {
          const label = [item.text, item.count ? String(item.count) : '', item.locked ? 'เฉพาะเจ้าของร้าน' : ''].filter(Boolean).join(', ')
          return (
            <button key={item.text} type="button" className="rbtn" aria-label={label} aria-current={item.current ? 'page' : undefined} onClick={item.onClick}>
              <Icon name={item.icon} size={22} style={item.current ? 'duo' : 'line'} tone={item.current ? (item.tone ?? 'blue') : 'idle'} />
              {!!item.count && <span className="rc num" aria-hidden="true">{item.count}</span>}
              {item.locked && <span className="rlk" aria-hidden="true"><Icon name="lock" size={16} /></span>}
              <span className="tip" aria-hidden="true">{item.text}</span>
            </button>
          )
        })}
      </nav>
      {ponds && ponds.length > 0 && (
        <>
          <span className="rsep" aria-hidden="true" />
          <div className="rpd">
            {ponds.map((p) => (
              <button key={p.name} type="button" className="rbtn" aria-label={p.name} onClick={p.onClick}>
                <Icon name={POND[p.level].icon} size={22} style="duo" tone={POND[p.level].tone} />
                <span className="tip" aria-hidden="true">{p.name}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
