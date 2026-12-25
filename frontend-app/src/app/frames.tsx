import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react'
import { Outlet, useLocation, useNavigate, useOutlet, useResolvedPath } from 'react-router'
import { AlertStrip } from '@/ui/AlertStrip'
import { PondPreviewBanner, usePondReadOnly } from '@/pond/preview'
import { Button } from '@/ui/Button'
import { Drawer } from '@/ui/Drawer'
import { useEmbedded } from '@/ui/embedded'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { Skeleton } from '@/ui/Feedback'
import { Note } from '@/ui/Note'
import { PageHeader } from '@/ui/PageHeader'
import { SaveBar } from '@/ui/SaveBar'
import { SettingsCard, SettingsLayout, SettingsNav, SettingsSplit } from '@/ui/SettingsLayout'
import { useInspectorDrawerOpen } from '@/ui/useInspectorDrawer'
import { usePresence } from '@/ui/usePresence'
import { useLayout } from './layout'
import { AppShell, type ShellProps } from './shells/AppShell'
import { useHasPersistentShell, useRegisterShellChrome, type ShellChrome } from './shells/ShellChromeContext'
import { useShell } from './shells/ShellContext'

/** Doc 3 3.1: what a page is waiting for or showing instead of its content. */
export type FrameState = 'loading' | 'loadError' | 'phoneOffline' | 'boardOffline' | 'ready'

/** The AppBar/TopBar slots a frame passes on to AppShell (doc 2 7.1, 7.6). */
type Chrome = Pick<ShellProps, 'subtitle' | 'onBack' | 'onTitle' | 'bell' | 'account' | 'crumbs'>

/** Set by DetailHost around the child route in its Drawer: a frame there drops its own AppBar and BottomNav
 *  and gives its title to the Drawer header. */
const InDrawerContext = createContext<{ setTitle: (t: string) => void } | null>(null)
export type SettingsPaneConfig = {
  mode: 'card' | 'split' | 'full'
  backTo: string
  backLabel: string
  backLabels?: Record<string, string>
  icon?: IconName
  tone?: Tone
  description?: string
  liveValue?: string
  actions?: ReactNode
}

const InSettingsPaneContext = createContext<SettingsPaneConfig | null>(null)

/** Wraps desktop settings child views so FormFrame and DetailFrame render inside the settings pane instead of nested AppShells. */
export function SettingsPane({
  config = { mode: 'card', backTo: '/settings', backLabel: 'กลับไปหน้าตั้งค่า' },
  children,
}: {
  config?: SettingsPaneConfig
  children: ReactNode
}) {
  return <InSettingsPaneContext.Provider value={config}>{children}</InSettingsPaneContext.Provider>
}

function renderSettingsPaneBody({
  config,
  title,
  subtitle,
  body,
  footer,
  backTo,
  navigate,
}: {
  config: SettingsPaneConfig
  title: string
  subtitle?: string
  body: ReactNode
  footer?: ReactNode
  backTo?: string
  navigate: ReturnType<typeof useNavigate>
}) {
  if (config.mode === 'card') {
    return (
      <SettingsCard title={title} description={subtitle} footer={footer}>
        {body}
      </SettingsCard>
    )
  }
  const target = backTo ?? config.backTo
  const backLabel = config.backLabels?.[target] ?? config.backLabel
  const desc = config.description ?? subtitle
  if (config.mode === 'full') {
    return (
      <div className="set-wrap">
        <div className="set-full">
          <header className="set-edhd">
            <div className="set-edtitle">
              <h1>
                {config.icon && (
                  <span className={`set-hico h-${config.tone ?? 'blue'}`}>
                    <Icon name={config.icon} size={22} style="duo" tone={config.tone ?? 'blue'} />
                  </span>
                )}
                <span>{title}</span>
              </h1>
              {desc && <p className="set-mdesc">{desc}</p>}
            </div>
            <div className="set-edacts">
              {config.actions}
              <button type="button" className="set-backbtn" onClick={() => navigate(target)}>
                <Icon name="back" size={18} style="line" />
                <span>{backLabel}</span>
              </button>
            </div>
          </header>
          <div className="set-body">
            <SettingsCard title={title} hideHeading footer={footer}>
              {body}
            </SettingsCard>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="set-wrap">
      <SettingsSplit
        icon={config.icon}
        tone={config.tone}
        title={title}
        description={desc}
        back={{ label: backLabel, onBack: () => navigate(target) }}
        actions={config.actions}
      >
        <SettingsCard title={title} hideHeading footer={footer}>
          {body}
        </SettingsCard>
      </SettingsSplit>
    </div>
  )
}

function useDrawerTitle(title: string) {
  const drawer = useContext(InDrawerContext)
  const set = drawer?.setTitle
  useLayoutEffect(() => set?.(title), [set, title])
  return !!drawer
}

/** Dev guard (doc 2 4.1): one primary button per area. The area is the frame: its content and its SaveBar or footer.
 *  A primary inside an overlay (Drawer, Dialog, Inspector pane) belongs to that overlay's own area. */
function Area({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const said = useRef(0)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const n = [...(ref.current?.querySelectorAll('.btnp') ?? [])].filter((b) => !b.closest('[role="dialog"], .drw, .insp')).length
    if (n > 1 && n !== said.current) console.error(`An area may hold only one primary button (doc 2 4.1); this one holds ${n}.`)
    said.current = n
  })
  return <div ref={ref}>{children}</div>
}

function StateBody({ state, onRetry, children }: { state: FrameState; onRetry?: () => void; children: ReactNode }) {
  const layout = useLayout()
  if (state === 'loading') {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton w="100%" h={96} r={16} />
        <Skeleton w="100%" h={64} r={16} />
        <Skeleton w="100%" h={64} r={16} />
      </div>
    )
  }
  if (state === 'loadError') {
    return (
      <div className="flex flex-col gap-3">
        <Note level="bad">โหลดข้อมูลไม่สำเร็จ</Note>
        <Button variant="secondary" onClick={onRetry}>ลองใหม่</Button>
      </div>
    )
  }
  return (
    <>
      {state === 'phoneOffline' && (
        <div className="mb-3">
          <AlertStrip
            level="off"
            icon="cloudx"
            title={layout === 'phone' ? 'มือถือไม่มีอินเทอร์เน็ต' : 'เครื่องนี้ไม่มีอินเทอร์เน็ต'}
            detail="ค่าที่เห็นเป็นค่าล่าสุด · สั่งเครื่องไม่ได้ตอนนี้"
          />
        </div>
      )}
      {children}
    </>
  )
}

type StateProps = { state?: FrameState; onRetry?: () => void }

/** Renders children inside the enclosing PersistentShellLayout when present, or mounts AppShell inline in standalone tests. */
export function ShellFrame({ children, ...chrome }: ShellChrome & { children: ReactNode }) {
  const shell = useShell()
  const persistent = useHasPersistentShell()
  useRegisterShellChrome(chrome, persistent)
  if (persistent) return <>{children}</>
  return <AppShell {...shell} {...chrome}>{children}</AppShell>
}

/** A tab's main page. Phone: AppBar + content + BottomNav. Computer: TopBar + PageHeader (title and actions) + content. */
export function PageFrame({ title, description, actions, state = 'ready', onRetry, children, ...chrome }: StateProps & Chrome & {
  title: string
  /** computer: the line under the title in the PageHeader (a pond's status) */
  description?: string
  actions?: ReactNode
  children: ReactNode
}) {
  const phone = useLayout() === 'phone'
  return (
    <ShellFrame {...chrome} title={title}>
      <Area>
        {phone ? actions && <div className="flex gap-2">{actions}</div> : <PageHeader title={title} description={description} actions={actions} />}
        <StateBody state={state} onRetry={onRetry}>{children}</StateBody>
      </Area>
    </ShellFrame>
  )
}

/** A read-only detail page. Phone: a page of its own with a back arrow to the parent. Inside DetailHost's Drawer: bare content. */
export function DetailFrame({ title, subtitle, backTo, backState, state = 'ready', onRetry, children }: StateProps & {
  title: string
  subtitle?: string
  backTo?: string
  backState?: unknown
  children: ReactNode
}) {
  const navigate = useNavigate()
  const inDrawer = useDrawerTitle(title)
  const inSettingsPane = useContext(InSettingsPaneContext)
  const embedded = useEmbedded()
  const { readOnly } = usePondReadOnly()
  const body = (
    <StateBody state={state} onRetry={onRetry}>
      {readOnly && !inDrawer && !inSettingsPane && !embedded && (
        <div className="mb-3"><PondPreviewBanner /></div>
      )}
      {children}
    </StateBody>
  )
  if (inDrawer || embedded) return <Area>{body}</Area>
  if (inSettingsPane) {
    return (
      <Area>
        {renderSettingsPaneBody({
          config: inSettingsPane,
          title,
          subtitle,
          body,
          backTo,
          navigate,
        })}
      </Area>
    )
  }
  const onBack = () => {
    const target = backTo ?? (readOnly ? { pathname: '..', search: '?preview=1' } : '..')
    if (backState !== undefined) navigate(target, { state: backState })
    else navigate(target)
  }
  return (
    <ShellFrame title={title} subtitle={subtitle} onBack={onBack}>
      <Area>{body}</Area>
    </ShellFrame>
  )
}

/** Keys that never change a value: moving on and closing still work while the board is busy. */
const PASS_KEYS = new Set(['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta'])

/** The form's fields while a save is on its way (doc 3 3.2): nothing inside can change, but nothing is `disabled`
 *  either, so a focused field or button keeps focus (a disabled fieldset drops it to <body>). It says so with
 *  aria-disabled + aria-busy, and swallows presses, edit keys and text input in the capture phase. */
function BusyFields({ busy, style, children }: { busy: boolean; style: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLFieldSetElement>(null)
  // a React portal (a Dialog opened from inside the form) bubbles synthetic events through the tree, not the DOM:
  // only what is really inside the fieldset is cut off
  const stop = (e: SyntheticEvent) => {
    if (!busy || !ref.current?.contains(e.target as Node)) return
    e.preventDefault()
    e.stopPropagation()
  }
  // Stopping an input event in the capture phase keeps React from seeing it, so React never snaps a controlled field
  // back by itself. React keeps the `value` attribute (defaultValue) equal to the live controlled value, so put that back.
  const stopInput = (e: SyntheticEvent) => {
    stop(e)
    const t = e.target as HTMLInputElement | HTMLTextAreaElement
    if (busy && ref.current?.contains(t) && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) t.value = t.defaultValue
  }
  return (
    <fieldset
      ref={ref}
      style={style}
      aria-disabled={busy ? 'true' : undefined}
      aria-busy={busy ? 'true' : undefined}
      onClickCapture={stop}
      // a press may still focus a field (to read or select it); only the part's own handlers are cut off
      onPointerDownCapture={(e) => busy && ref.current?.contains(e.target as Node) && e.stopPropagation()}
      onBeforeInputCapture={stop}
      onInputCapture={stopInput}
      onChangeCapture={stopInput}
      onPasteCapture={stop}
      onCutCapture={stop}
      onDropCapture={stop}
      onKeyDownCapture={(e) => {
        const undo = (e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'y' || e.key === 'Z' || e.key === 'Y' || (e.ctrlKey && e.key === 'Backspace'))
        if (!PASS_KEYS.has(e.key) && (undo || (!e.ctrlKey && !e.metaKey))) stop(e)
      }}
    >
      {children}
    </fieldset>
  )
}

/** A page that ends in a save button. Phone: no BottomNav and a pinned SaveBar. In a Drawer: the button ends the Drawer.
 *  Otherwise on a computer: a SettingsCard with the button at its end. The values cannot be edited while `busy` (doc 3 3.2). */
export function FormFrame({ title, subtitle, backTo, backState, state = 'ready', onRetry, save, children }: StateProps & {
  title: string
  subtitle?: string
  backTo?: string
  backState?: unknown
  save: { onSave(): void; busy: boolean; error: string | null; label?: string; busyText?: string; disabled?: boolean }
  children: ReactNode
}) {
  const layout = useLayout()
  const navigate = useNavigate()
  const inDrawer = useDrawerTitle(title)
  const inSettingsPane = useContext(InSettingsPaneContext)
  const embedded = useEmbedded()
  const hasForm = state !== 'loading' && state !== 'loadError'
  const fields = (
    // the reset keeps the fieldset from drawing a box
    <BusyFields busy={save.busy} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      {children}
    </BusyFields>
  )
  const error = save.error ? <Note level="bad">{save.error}</Note> : null
  const button = (
    <Button variant="primary" busy={save.busy} busyText={save.busyText ?? 'กำลังส่งไปที่บอร์ด…'} disabled={save.disabled} onClick={save.onSave}>
      {save.label ?? 'บันทึกลงบอร์ด'}
    </Button>
  )

  if (inDrawer || embedded) {
    return (
      <Area>
        <StateBody state={state} onRetry={onRetry}>{fields}</StateBody>
        {hasForm && (
          <>
            {error}
            <div className="drwft">{button}</div>
          </>
        )}
      </Area>
    )
  }
  if (layout === 'phone') {
    const onBack = () => {
      if (backState !== undefined) navigate(backTo ?? '..', { state: backState })
      else navigate(backTo ?? '..')
    }
    return (
      <ShellFrame form title={title} subtitle={subtitle} onBack={onBack}>
        <Area>
          <StateBody state={state} onRetry={onRetry}>{fields}</StateBody>
          {hasForm && <SaveBar>{error}{button}</SaveBar>}
        </Area>
      </ShellFrame>
    )
  }
  if (inSettingsPane) {
    const body = (
      <StateBody state={state} onRetry={onRetry}>
        {fields}
        {error}
      </StateBody>
    )
    if (inSettingsPane.mode === 'card' && !hasForm) {
      return <Area><StateBody state={state} onRetry={onRetry}>{null}</StateBody></Area>
    }
    return (
      <Area>
        {renderSettingsPaneBody({
          config: inSettingsPane,
          title,
          subtitle,
          body,
          footer: hasForm ? button : undefined,
          backTo,
          navigate,
        })}
      </Area>
    )
  }
  const card = hasForm ? (
    <StateBody state={state} onRetry={onRetry}>
      <SettingsCard title={title} description={subtitle} footer={button}>
        {fields}
        {error}
      </SettingsCard>
    </StateBody>
  ) : (
    <StateBody state={state} onRetry={onRetry}>{null}</StateBody>
  )
  return (
    <ShellFrame form title={title}>
      <Area>{card}</Area>
    </ShellFrame>
  )
}

/** A settings category page. Computer: the settings nav on the left and the cards on the right. Phone: a page of its own. */
export function SettingsFrame({ title, nav, children }: {
  title: string
  nav: { to: string; label: string; icon: IconName }[]
  children: ReactNode
}) {
  const layout = useLayout()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  if (layout === 'phone') {
    return (
      <ShellFrame title={title} onBack={() => navigate('..')}>
        <Area>{children}</Area>
      </ShellFrame>
    )
  }
  const items = nav.map((n) => ({ icon: n.icon, text: n.label, current: pathname === n.to, onClick: () => navigate(n.to) }))
  return (
    <ShellFrame title={title}>
      <Area>
        <SettingsLayout nav={<SettingsNav sections={[{ title, items }]} />}>{children}</SettingsLayout>
      </Area>
    </ShellFrame>
  )
}

/** For a screen whose child routes are details (doc 3 2). No child: the screen alone. Phone: the child alone, as a page.
 *  Narrow and desk: the screen with the child in a Drawer; closing goes to the screen's own URL, so a deep link and
 *  the browser's Back both work. While an Inspector is a Drawer, no second Drawer opens. */
export function DetailHost({ children }: { children: ReactNode }) {
  const layout = useLayout()
  const outlet = useOutlet()
  const navigate = useNavigate()
  const here = useResolvedPath('.').pathname
  const { search } = useLocation()
  const { readOnly } = usePondReadOnly()
  const inspectorOpen = useInspectorDrawerOpen()
  const [title, setTitle] = useState('')
  const desktopDrawer = layout !== 'phone' && !inspectorOpen
  const presence = usePresence(desktopDrawer && Boolean(outlet), 180)
  const lastOutletRef = useRef<ReactNode>(null)
  if (outlet) lastOutletRef.current = outlet
  useEffect(() => {
    if (!presence.mounted && !outlet) lastOutletRef.current = null
  }, [presence.mounted, outlet])

  if (layout === 'phone') return outlet ? <Outlet /> : <>{children}</>
  if (inspectorOpen) return <>{children}</>
  const shown = outlet ?? (presence.mounted ? lastOutletRef.current : null)
  if (!presence.mounted && !outlet) return <>{children}</>
  return (
    <>
      {children}
      <Drawer open={Boolean(outlet)} onClose={() => navigate(readOnly ? `${here}?preview=1` : `${here}${search}`)} title={title}>
        <InDrawerContext.Provider value={{ setTitle }}>{shown}</InDrawerContext.Provider>
      </Drawer>
    </>
  )
}
