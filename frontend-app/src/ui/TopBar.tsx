import { useEffect, useRef, type ComponentProps, type RefObject } from 'react'
import { Avatar } from './Avatar'
import { IconButton } from './IconButton'
import { SearchField } from './TextField'
import { Icon, type IconName } from './Icon'

/** Doc 2 7.6, computer: 60 high, opaque. Crumbs on the left (the last one is the page), search, bell and account on the right.
 *  `bell` and `account` are optional here (doc 2 lists them as required) so a shell with no alert or user data can leave them out. */
export type SearchResult = { key: string; icon: IconName; label: string; detail?: string; onSelect: () => void }

export function TopBar({ crumbs, search, bell, account }: {
  crumbs: Array<{ text: string; onClick?: () => void }>
  /** `results` are what the typed words found: pressed (or Enter for the first) they go there; none says so */
  search?: ComponentProps<typeof SearchField> & { results?: SearchResult[] }
  bell?: { count: number; onClick: () => void; expanded: boolean; anchor?: RefObject<HTMLButtonElement | null> }
  account?: { name: string; onClick: () => void }
}) {
  const box = useRef<HTMLDivElement>(null)
  const hasSearch = !!search
  useEffect(() => {
    if (!hasSearch) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        box.current?.querySelector('input')?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [hasSearch])

  return (
    <header className="top">
      <nav className="crumb" aria-label="ทางเดิน">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1
          return (
            <span key={`${i}-${c.text}`} className="crumbi">
              {last ? (
                <b aria-current="page">{c.text}</b>
              ) : c.onClick ? (
                <button type="button" onClick={c.onClick}>{c.text}</button>
              ) : (
                <span>{c.text}</span>
              )}
              {!last && <span className="sl" aria-hidden="true">/</span>}
            </span>
          )
        })}
      </nav>
      <span className="tfill" />
      {search && (
        <div
          ref={box}
          className="tbsrch"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && search.value && search.results?.[0]) search.results[0].onSelect()
          }}
        >
          <SearchField shortcut="Ctrl K" label={search.label} value={search.value} onChange={search.onChange} placeholder={search.placeholder} onClear={search.onClear} />
          {search.value && search.results && (
            <ul className="tbres" aria-label="ผลค้นหา">
              {search.results.length === 0 ? (
                <li className="tbnone">ไม่พบ · ลองค้นด้วยชื่อบ่อ ชื่อเรื่องแจ้ง หรือชื่อหน้า</li>
              ) : (
                search.results.map((r) => (
                  <li key={r.key}>
                    <button type="button" className="tbhit" onClick={r.onSelect}>
                      <Icon name={r.icon} size={20} />
                      <span className="rtx">
                        <span className="rt">{r.label}</span>
                        {r.detail && <span className="rd">{r.detail}</span>}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}
      {bell && (
        <IconButton
          icon="bell"
          label={bell.count > 0 ? `แจ้งเตือน ${bell.count} เรื่องใหม่` : 'แจ้งเตือน'}
          tone="blue"
          lit
          dot={bell.count > 0}
          expanded={bell.expanded}
          onClick={bell.onClick}
          ref={bell.anchor}
        />
      )}
      {account && (
        <button type="button" className="acct" aria-label={`บัญชีของฉัน (${account.name})`} onClick={account.onClick}>
          <Avatar name={account.name} size={32} />
        </button>
      )}
    </header>
  )
}
