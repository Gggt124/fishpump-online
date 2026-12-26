import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router'
import { DelayedFallback } from '@/app/DelayedFallback'
import { useLayout, type Layout } from '@/app/layout'
import { AppShell, type ShellProps } from './AppShell'
import { useShell } from './ShellContext'

export type ShellChrome = Pick<
  ShellProps,
  'form' | 'title' | 'subtitle' | 'onBack' | 'onTitle' | 'bell' | 'account' | 'crumbs'
>

interface ChromeHandlers {
  onBack?: () => void
  onTitle?: () => void
  bellClick?: () => void
  accountClick?: () => void
  crumbClicks: Array<(() => void) | undefined>
}

interface ChromeMeta {
  form: boolean
  title: string
  subtitle?: string
  hasBack: boolean
  hasTitle: boolean
  bellCount?: number
  bellExpanded?: boolean
  bellAnchor?: NonNullable<ShellProps['bell']>['anchor']
  accountName?: string
  crumbs?: Array<{ text: string; clickable: boolean }>
}

interface HostApi {
  register: (owner: symbol, meta: ChromeMeta, handlers: ChromeHandlers) => void
  unregister: (owner: symbol) => void
}

const ShellChromeHostContext = createContext<HostApi | null>(null)

const paneLoading = <div className="empty" role="status" aria-busy="true"><p>กำลังโหลด…</p></div>
const delayedPaneLoading = <DelayedFallback delayMs={180}>{paneLoading}</DelayedFallback>

function metaOf(chrome: ShellChrome): ChromeMeta {
  return {
    form: !!chrome.form,
    title: chrome.title,
    subtitle: chrome.subtitle,
    hasBack: !!chrome.onBack,
    hasTitle: !!chrome.onTitle,
    bellCount: chrome.bell?.count,
    bellExpanded: chrome.bell?.expanded,
    bellAnchor: chrome.bell?.anchor,
    accountName: chrome.account?.name,
    crumbs: chrome.crumbs?.map((c) => ({ text: c.text, clickable: !!c.onClick })),
  }
}

function handlersOf(chrome: ShellChrome): ChromeHandlers {
  return {
    onBack: chrome.onBack,
    onTitle: chrome.onTitle,
    bellClick: chrome.bell?.onClick,
    accountClick: chrome.account?.onClick,
    crumbClicks: chrome.crumbs?.map((c) => c.onClick) ?? [],
  }
}

function sameMeta(a: ChromeMeta | null, b: ChromeMeta): boolean {
  if (!a) return false
  if (
    a.form !== b.form ||
    a.title !== b.title ||
    a.subtitle !== b.subtitle ||
    a.hasBack !== b.hasBack ||
    a.hasTitle !== b.hasTitle ||
    a.bellCount !== b.bellCount ||
    a.bellExpanded !== b.bellExpanded ||
    a.bellAnchor !== b.bellAnchor ||
    a.accountName !== b.accountName
  ) {
    return false
  }
  if ((a.crumbs?.length ?? 0) !== (b.crumbs?.length ?? 0)) return false
  if (a.crumbs && b.crumbs) {
    for (let i = 0; i < a.crumbs.length; i += 1) {
      if (a.crumbs[i].text !== b.crumbs[i].text || a.crumbs[i].clickable !== b.crumbs[i].clickable) return false
    }
  }
  return true
}

function sectionOf(pathname: string): string {
  if (/^\/shop\/customers(\/|$)/.test(pathname)) return 'shop-customers'
  if (/^\/shop\/alerts(\/|$)/.test(pathname)) return 'shop-alerts'
  if (/^\/shop\/settings(\/|$)/.test(pathname)) return 'shop-settings'
  if (/^\/shop\/add(\/|$)/.test(pathname)) return 'shop-add'
  if (/^\/shop\/pond(\/|$)/.test(pathname)) return 'shop-ponds'
  if (/^\/shop(\/|$)/.test(pathname)) return 'shop-ponds'
  if (/^\/pond(\/|$)/.test(pathname)) return 'pond'
  if (/^\/graph(\/|$)/.test(pathname)) return 'graph'
  if (/^\/alerts(\/|$)/.test(pathname)) return 'alerts'
  if (/^\/settings(\/|$)/.test(pathname)) return 'settings'
  return pathname
}

function stageKeyOf(pathname: string, layout: Layout): string {
  if (layout === 'phone') return pathname
  const pond = pathname.match(/^(\/pond\/[^/]+)/)
  if (pond) return pond[1]
  if (/^\/alerts\/rules(\/|$)/.test(pathname)) return '/alerts/rules'
  if (/^\/alerts(\/|$)/.test(pathname)) return '/alerts'
  if (/^\/settings(\/|$)/.test(pathname)) return '/settings'
  const shopPond = pathname.match(/^(\/shop\/pond\/[^/]+)/)
  if (shopPond) return shopPond[1]
  if (/^\/shop\/customers(\/|$)/.test(pathname)) return '/shop/customers'
  if (/^\/shop\/alerts(\/|$)/.test(pathname)) return '/shop/alerts'
  if (/^\/shop\/settings(\/|$)/.test(pathname)) return '/shop/settings'
  return pathname
}

function depthOf(pathname: string): number {
  return pathname.split('/').filter(Boolean).length
}

function transitionClass(
  prevPath: string,
  nextPath: string,
  layout: Layout,
  navType: 'POP' | 'PUSH' | 'REPLACE',
): 'rm-fade' | 'rm-push' | 'rm-pop' {
  const prevSec = sectionOf(prevPath)
  const nextSec = sectionOf(nextPath)
  if (prevSec !== nextSec) return 'rm-fade'
  const prevPond = prevPath.match(/^\/(?:shop\/)?pond\/([^/]+)/)?.[1]
  const nextPond = nextPath.match(/^\/(?:shop\/)?pond\/([^/]+)/)?.[1]
  if (prevPond && nextPond && prevPond !== nextPond) return 'rm-fade'
  if (layout !== 'phone') return 'rm-fade'
  const prevDepth = depthOf(prevPath)
  const nextDepth = depthOf(nextPath)
  if (navType === 'POP' || nextDepth < prevDepth) return 'rm-pop'
  if (nextDepth > prevDepth) return 'rm-push'
  return 'rm-fade'
}

export function useHasPersistentShell(): boolean {
  return useContext(ShellChromeHostContext) !== null
}

/** Registers frame header/bar metadata with PersistentShellLayout when mounted under it. */
export function useRegisterShellChrome(chrome: ShellChrome, enabled = true): void {
  const host = useContext(ShellChromeHostContext)
  const ownerRef = useRef<symbol | null>(null)
  if (!ownerRef.current) ownerRef.current = Symbol('shell-chrome')
  const meta = metaOf(chrome)
  const handlers = handlersOf(chrome)

  useLayoutEffect(() => {
    if (!host || !enabled) return
    host.register(ownerRef.current!, meta, handlers)
  })

  useLayoutEffect(() => {
    if (!host || !enabled) return
    const owner = ownerRef.current!
    return () => host.unregister(owner)
  }, [host, enabled])
}

/** Keeps AppShell mounted across route changes, restores per-route scroll, and animates inner content. */
export function PersistentShellLayout({ children }: { children?: ReactNode }) {
  const shell = useShell()
  const layout = useLayout()
  const { pathname } = useLocation()
  const navType = useNavigationType()
  const mainRef = useRef<HTMLElement>(null)
  const scrollMapRef = useRef<Map<string, number>>(new Map())
  const activePathRef = useRef(pathname)
  const ownerRef = useRef<symbol | null>(null)
  const handlersRef = useRef<ChromeHandlers>({ crumbClicks: [] })
  const [meta, setMeta] = useState<ChromeMeta>({ form: false, title: '', hasBack: false, hasTitle: false })

  const stageKey = stageKeyOf(pathname, layout)
  const prevRef = useRef({ pathname, stageKey, anim: '' })
  if (prevRef.current.stageKey !== stageKey) {
    const anim = transitionClass(prevRef.current.pathname, pathname, layout, navType)
    prevRef.current = { pathname, stageKey, anim }
  } else {
    prevRef.current.pathname = pathname
  }

  useEffect(() => {
    const el = mainRef.current
    if (!el) return
    const onScroll = () => {
      scrollMapRef.current.set(activePathRef.current, el.scrollTop)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  const prevStageRef = useRef(stageKey)
  useLayoutEffect(() => {
    const el = mainRef.current
    const prevStage = prevStageRef.current
    const prevPath = activePathRef.current
    prevStageRef.current = stageKey
    activePathRef.current = pathname
    if (!el || prevStage === stageKey) return

    const prevSec = sectionOf(prevPath)
    const nextSec = sectionOf(pathname)
    const prevPond = prevPath.match(/^\/(?:shop\/)?pond\/([^/]+)/)?.[1]
    const nextPond = pathname.match(/^\/(?:shop\/)?pond\/([^/]+)/)?.[1]
    const isDrillPush =
      layout === 'phone' &&
      prevSec === nextSec &&
      !(prevPond && nextPond && prevPond !== nextPond) &&
      navType === 'PUSH' &&
      depthOf(pathname) > depthOf(prevPath)

    el.scrollTop = isDrillPush ? 0 : (scrollMapRef.current.get(pathname) ?? 0)
  }, [pathname, stageKey, layout, navType])

  const host = useMemo<HostApi>(
    () => ({
      register(owner, nextMeta, nextHandlers) {
        ownerRef.current = owner
        handlersRef.current = nextHandlers
        setMeta((prev) => (sameMeta(prev, nextMeta) ? prev : nextMeta))
      },
      unregister(owner) {
        if (ownerRef.current !== owner) return
        ownerRef.current = null
      },
    }),
    [],
  )

  const onBack = useCallback(() => handlersRef.current.onBack?.(), [])
  const onTitle = useCallback(() => handlersRef.current.onTitle?.(), [])
  const onBellClick = useCallback(() => handlersRef.current.bellClick?.(), [])
  const onAccountClick = useCallback(() => handlersRef.current.accountClick?.(), [])

  const bell = meta.bellCount !== undefined && meta.bellExpanded !== undefined
    ? { count: meta.bellCount, expanded: meta.bellExpanded, anchor: meta.bellAnchor, onClick: onBellClick }
    : undefined
  const account = meta.accountName !== undefined
    ? { name: meta.accountName, onClick: onAccountClick }
    : undefined
  const crumbs = meta.crumbs?.map((c, i) => ({
    text: c.text,
    onClick: c.clickable ? () => handlersRef.current.crumbClicks[i]?.() : undefined,
  }))

  const stageAnim = prevRef.current.anim

  return (
    <ShellChromeHostContext.Provider value={host}>
      <AppShell
        kind={shell.kind}
        tabs={shell.tabs}
        role={shell.role}
        navHeader={shell.navHeader}
        navSections={shell.navSections}
        navFooter={shell.navFooter}
        railPonds={shell.railPonds}
        search={shell.search}
        onIntentData={shell.onIntentData}
        mainRef={mainRef}
        form={meta.form}
        title={meta.title}
        subtitle={meta.subtitle}
        onBack={meta.hasBack ? onBack : undefined}
        onTitle={meta.hasTitle ? onTitle : undefined}
        bell={bell}
        account={account}
        crumbs={crumbs}
      >
        <div key={stageKey} className={stageAnim || undefined}>
          <Suspense fallback={delayedPaneLoading}>
            {children ?? <Outlet />}
          </Suspense>
        </div>
      </AppShell>
    </ShellChromeHostContext.Provider>
  )
}
