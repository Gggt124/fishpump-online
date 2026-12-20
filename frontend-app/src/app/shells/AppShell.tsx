import { useEffect, useState, useTransition, type ComponentProps, type ReactNode, type RefObject } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { Role } from '@/domain/permissions'
import { useLayout } from '@/app/layout'
import { preloadRouteForPath } from '@/app/routePreload'
import { AppBar } from '@/ui/AppBar'
import { BottomNav } from '@/ui/BottomNav'
import { IconButton } from '@/ui/IconButton'
import { SideNav, SideRail, type NavItemProps, type RailPond } from '@/ui/SideNav'
import type { SearchField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { TopBar, type SearchResult } from '@/ui/TopBar'
import type { NavTab } from './nav'

const MAIN_ID = 'main-content'

/** The tab the path belongs to: the longest `to` that is the path or one of its parents, so /shop is not current on /shop/customers. */
function currentTab(tabs: NavTab[], pathname: string): NavTab | undefined {
  return tabs
    .filter((t) => [t.to, ...(t.also ?? [])].some((to) => pathname === to || pathname.startsWith(`${to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0]
}

/** The optional slots the frames fill (doc 2 7.1, 7.6). `onBack` shows the back arrow on the phone AppBar, `onTitle` makes
 *  its title the pond switcher, `bell` is the AppBar bell on the phone and the TopBar bell elsewhere, `account` is the
 *  TopBar avatar (and the phone AppBar's left button when there is no `onBack`). */
export type ShellProps = {
  kind: 'customer' | 'shop'
  tabs: NavTab[]
  form?: boolean
  title: string
  role?: Role
  subtitle?: string
  onBack?: () => void
  onTitle?: () => void
  /** `anchor` gets the bell button, for the Popover it opens */
  bell?: { count: number; onClick: () => void; expanded: boolean; anchor?: RefObject<HTMLButtonElement | null> }
  account?: { name: string; onClick: () => void }
  /** computer TopBar crumbs (the last is the page); default: just the title */
  crumbs?: Array<{ text: string; onClick?: () => void }>
  /** computer TopBar search (Ctrl K) */
  search?: ComponentProps<typeof SearchField> & { results?: SearchResult[] }
  /** computer sidebar header directly under brand (e.g. shop identity card) */
  navHeader?: ReactNode
  /** computer sidebar sections under เมนู, e.g. บ่อของฉัน with each pond's state */
  navSections?: ComponentProps<typeof SideNav>['sections']
  /** computer sidebar footer, e.g. the shop card and the account */
  navFooter?: ReactNode
  /** narrow computer: each pond as a state icon under the rail's menu */
  railPonds?: RailPond[]
  /** optional ref forwarded to the scrollable <main> area */
  mainRef?: RefObject<HTMLElement | null>
  /** optional data prefetch hook fired on nav tab hover/focus intent */
  onIntentData?: (path: string) => void
}

/** Doc 2 7.4. Phone: AppBar + content + BottomNav (a `form` page has no BottomNav; its SaveBar is in the content).
 *  Narrow (768-1023): SideRail + TopBar. Desk: SideNav + TopBar. Its main area is the only scroll area on the page.
 *  An `ownerOnly` tab is locked for a technician: a lock, and a press shows a toast instead of going there (doc 3 3.1).
 *  Layout only: the ToastHost is above it, in ShellProvider (the route-level shell). */
export function AppShell({ kind, tabs, form = false, title, role, subtitle, onBack, onTitle, bell, account, crumbs, search, navHeader, navSections, navFooter, railPonds, mainRef, onIntentData, children }: ShellProps & { children: ReactNode }) {
  const layout = useLayout()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const toast = useToast()
  const current = currentTab(tabs, pathname)
  const [isPending, startTransition] = useTransition()
  const [showProgress, setShowProgress] = useState(false)
  useEffect(() => {
    if (!isPending) {
      setShowProgress(false)
      return
    }
    const id = window.setTimeout(() => setShowProgress(true), 150)
    return () => window.clearTimeout(id)
  }, [isPending])

  const locked = (t: NavTab) => !!t.ownerOnly && role === 'technician'
  const go = (t: NavTab) => {
    if (locked(t)) {
      toast.show('เฉพาะเจ้าของร้าน')
      return
    }
    startTransition(() => {
      navigate(t.to)
    })
  }
  const intent = (t: NavTab) => {
    if (locked(t)) return
    preloadRouteForPath(t.to)
    onIntentData?.(t.to)
  }
  const items: NavItemProps[] = tabs.map((t) => ({
    icon: t.icon,
    text: layout === 'desk' && t.deskLabel ? t.deskLabel : t.label,
    current: t === current,
    count: t.badge,
    locked: locked(t),
    onClick: () => go(t),
    onIntent: () => intent(t),
  }))

  const main = (
    <main id={MAIN_ID} ref={mainRef} className="shmain" tabIndex={-1}>
      {children}
    </main>
  )

  return (
    <div className="shell" data-kind={kind} data-form={form ? '' : undefined}>
      {showProgress && <div className="nav-progress" aria-hidden="true" />}
      <a
        className="skip"
        href={`#${MAIN_ID}`}
        onClick={(e) => {
          // focus moves even when the address does not change
          e.preventDefault()
          document.getElementById(MAIN_ID)?.focus()
        }}
      >
        ข้ามไปเนื้อหา
      </a>
      {layout === 'phone' ? (
        <>
          <AppBar
            title={title}
            subtitle={subtitle}
            left={onBack ? 'back' : account ? 'account' : null}
            onBack={onBack}
            onAccount={account?.onClick}
            accountName={account?.name}
            onTitle={onTitle}
            right={
              bell && (
                <IconButton
                  icon="bell"
                  label={bell.count > 0 ? `แจ้งเตือน ${bell.count} เรื่องใหม่` : 'แจ้งเตือน'}
                  dot={bell.count > 0}
                  expanded={bell.expanded}
                  onClick={bell.onClick}
                  ref={bell.anchor}
                />
              )
            }
          />
          {main}
          {!form && (
            <BottomNav
              tabs={tabs.map((t) => ({ key: t.to, text: t.label, icon: t.icon, count: t.badge, locked: locked(t) }))}
              current={current?.to ?? ''}
              onIntent={(key) => {
                const t = tabs.find((x) => x.to === key)
                if (t) intent(t)
              }}
              onChange={(key) => {
                const t = tabs.find((x) => x.to === key)
                if (t) go(t)
              }}
            />
          )}
        </>
      ) : (
        <>
          {layout === 'desk' ? (
            <SideNav brand="Drum filter" header={navHeader} sections={[{ title: 'เมนู', items }, ...(navSections ?? [])]} footer={navFooter} />
          ) : (
            <SideRail items={items} ponds={railPonds} />
          )}
          <div className="shcol">
            <TopBar crumbs={crumbs ?? [{ text: title }]} search={search} bell={bell} account={account} />
            {main}
          </div>
        </>
      )}
    </div>
  )
}
