import { useId, type ReactNode } from 'react'
import { Icon, type IconName, type Tone } from './Icon'
import { NavItem, type NavItemProps } from './SideNav'

/** Doc 2 7.8, computer: the settings nav on the left (220, sticky) and the cards on the right (up to 680). */
export function SettingsLayout({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className="setl">
      <div className="setn">{nav}</div>
      <div className="setc">{children}</div>
    </div>
  )
}

export function SettingsNav({ sections }: { sections: Array<{ title: string; items: NavItemProps[] }> }) {
  return (
    <nav className="setnav" aria-label="หมวดตั้งค่า">
      {sections.map((s) => (
        <div key={s.title} className="nsg">
          <div className="nsec"><span>{s.title}</span></div>
          <div className="nlist">
            {s.items.map((item) => (
              <NavItem key={item.text} category {...item} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  )
}

/** Doc 2 7.8: the form card. `footer` is the save button and then cancel. */
export function SettingsCard({ title, description, footer, hideHeading = false, children }: {
  title: string
  description?: string
  footer?: ReactNode
  hideHeading?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      className={hideHeading ? 'scard scard-bare' : 'scard'}
      aria-labelledby={hideHeading ? undefined : id}
      aria-label={hideHeading ? title : undefined}
    >
      {!hideHeading && <h2 id={id}>{title}</h2>}
      {!hideHeading && description && <p className="scd">{description}</p>}
      <div className="scb">{children}</div>
      {footer && <div className="scft">{footer}</div>}
    </section>
  )
}

export function SettingsHubSection({ title, cols = 3, children }: {
  title: string
  cols?: 2 | 3
  children: ReactNode
}) {
  const id = useId()
  return (
    <section className="set-hubsec" aria-labelledby={id}>
      <h2 id={id} className="set-grpt">{title}</h2>
      <div className={cols === 2 ? 'set-grid c2' : 'set-grid c3'}>{children}</div>
    </section>
  )
}

export function SettingsHubCard({ icon, tone, title, detail, trailing, danger = false, onClick }: {
  icon: IconName
  tone: Tone
  title: string
  detail: string
  trailing?: ReactNode
  danger?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={danger ? 'set-hcard danger' : 'set-hcard'}
      onClick={onClick}
    >
      <span className="set-htop">
        <span className={`set-hico h-${tone}`}>
          <Icon name={icon} size={22} style="duo" tone={tone} />
        </span>
        {trailing ? (
          <span className="set-htrail">{trailing}</span>
        ) : (
          <span className="set-hgo" aria-hidden="true">
            <Icon name="right" size={16} style="line" />
          </span>
        )}
      </span>
      <b className="set-htitle">{title}</b>
      <span className="set-hval">{detail}</span>
    </button>
  )
}

export function SettingsBackBar({ label, onBack, actions }: {
  label: string
  onBack: () => void
  actions?: ReactNode
}) {
  return (
    <div className="set-backbar">
      <button type="button" className="set-backbtn" onClick={onBack}>
        <Icon name="back" size={18} style="line" />
        <span>{label}</span>
      </button>
      {actions && <div className="set-backacts">{actions}</div>}
    </div>
  )
}

export function SettingsSplit({ icon, tone, title, description, back, actions, children }: {
  icon?: IconName
  tone?: Tone
  title: string
  description?: string
  back?: { label: string; onBack: () => void }
  actions?: ReactNode
  liveValue?: string
  children: ReactNode
}) {
  return (
    <div className="set-split">
      <header className="set-edhd">
        <div className="set-edtitle">
          <h1>
            {icon && (
              <span className={`set-hico h-${tone ?? 'blue'}`}>
                <Icon name={icon} size={22} style="duo" tone={tone ?? 'blue'} />
              </span>
            )}
            <span>{title}</span>
          </h1>
          {description && <p className="set-mdesc">{description}</p>}
        </div>
        {(actions || back) && (
          <div className="set-edacts">
            {actions}
            {back && (
              <button type="button" className="set-backbtn" onClick={back.onBack}>
                <Icon name="back" size={18} style="line" />
                <span>{back.label}</span>
              </button>
            )}
          </div>
        )}
      </header>
      <div className="set-body">{children}</div>
    </div>
  )
}
