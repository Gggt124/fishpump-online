import { useId, type ReactNode } from 'react'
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
export function SettingsCard({ title, description, footer, children }: {
  title: string
  description?: string
  footer?: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <section className="scard" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {description && <p className="scd">{description}</p>}
      <div className="scb">{children}</div>
      {footer && <div className="scft">{footer}</div>}
    </section>
  )
}
