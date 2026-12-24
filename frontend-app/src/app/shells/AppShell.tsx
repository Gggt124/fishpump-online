import { useEffect, useState, useTransition, type ComponentProps, type ReactNode, type RefObject } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { Role } from '@/domain/permissions'
import { useLayout } from '@/app/layout'
import { preloadRouteForPath } from '@/app/routePreload'
import { useDisplay } from '@/settings/useDisplay'
import { AppBar } from '@/ui/AppBar'
import { Avatar } from '@/ui/Avatar'
import { BottomNav } from '@/ui/BottomNav'
import { Drawer } from '@/ui/Drawer'
import { IconButton } from '@/ui/IconButton'
import { NavItem, SideNav, SideRail, type NavItemProps, type RailPond } from '@/ui/SideNav'
import type { SearchField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { TopBar, type SearchResult } from '@/ui/TopBar'
import { TopTabs } from '@/ui/TopTabs'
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
  const { display } = useDisplay()
  const navStyle = display.navStyle
  const current = currentTab(tabs, pathname)
  const [drawerOpen, setDrawerOpen] = useState(false)
  useEffect(() => {
    setDrawerOpen(false)
  }, [pathname, layout, navStyle, form])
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

  const mobileTabs = tabs.map((t) => ({ key: t.to, text: t.label, icon: t.icon, count: t.badge, locked: locked(t) }))
  const onTabIntent = (key: string) => {
    const t = tabs.find((x) => x.to === key)
    if (t) intent(t)
  }
  const onTabChange = (key: string) => {
    const t = tabs.find((x) => x.to === key)
    if (t) {
      setDrawerOpen(false)
      go(t)
    }
  }
  const useMenuBtn = !form && navStyle === 'drawer' && !onBack
  const appBarLeft = onBack ? 'back' : useMenuBtn ? 'menu' : account ? 'account' : null

  return (
    <div className="shell" data-kind={kind} data-form={form ? '' : undefined} data-nav={layout === 'phone' ? navStyle : undefined}>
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
            left={appBarLeft}
            onBack={onBack}
            onMenu={() => setDrawerOpen(true)}
            menuOpen={drawerOpen}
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
          {!form && navStyle === 'top' && (
            <TopTabs tabs={mobileTabs} current={current?.to ?? ''} onIntent={onTabIntent} onChange={onTabChange} />
          )}
          {main}
          {!form && navStyle === 'floating' && (
            <BottomNav tabs={mobileTabs} current={current?.to ?? ''} onIntent={onTabIntent} onChange={onTabChange} />
          )}
          {useMenuBtn && (
            <Drawer side="left" open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Drum filter">
              <nav className="dnav" aria-label="เมนู">
                {tabs.map((t) => (
                  <NavItem
                    key={t.to}
                    icon={t.icon}
                    text={t.label}
                    current={t === current}
                    count={t.badge}
                    locked={locked(t)}
                    onIntent={() => intent(t)}
                    onClick={() => {
                      setDrawerOpen(false)
                      go(t)
                    }}
                  />
                ))}
              </nav>
              {account && (
                <div className="dnav-foot">
                  <button
                    type="button"
                    className="ub"
                    onClick={() => {
                      setDrawerOpen(false)
                      account.onClick()
                    }}
                  >
                    <Avatar name={account.name} size={32} />
                    <span className="rtx">
                      <b>{account.name}</b>
                      <span>บัญชีและการตั้งค่า</span>
                    </span>
                  </button>
                </div>
              )}
            </Drawer>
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
