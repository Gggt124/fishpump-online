import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLayout } from '@/app/layout'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'
import { IconButton } from './IconButton'
import { OverlayPortal } from './overlayLayer'
import { Phrases } from './Phrases'
import { canAnimateMotion } from './usePresence'

type ToastLevel = 'info' | 'done' | 'bad'
type ToastAction = { label: string; onPress: () => void }

/** Doc 2 5.8: gone by itself after 4 seconds, except `bad`, which stays until it is closed. */
const LEAVE_MS = 4000
const EXIT_MS = 110

const ICON: Record<ToastLevel, IconName> = { info: 'info', done: 'ok', bad: 'bad' }

/** Doc 2 5.8. `onClose` is only for the `bad` one, which has to be closed by hand. */
export function Toast({ level = 'info', closing = false, children, action, onClose }: {
  level?: ToastLevel
  closing?: boolean
  children: ReactNode
  action?: ToastAction
  onClose?: () => void
}) {
  return (
    <div
      className={`toast ${level}`}
      role={level === 'bad' ? 'alert' : 'status'}
      data-closing={closing ? '' : undefined}
    >
      <Icon name={ICON[level]} size={20} style="duo" />
      <span className="tx">{typeof children === 'string' ? <Phrases text={children} /> : children}</span>
      {action && (
        <Button variant="link" size="sm" className="ta" onClick={action.onPress}>
          {action.label}
        </Button>
      )}
      {level === 'bad' && onClose && <IconButton icon="close" label="ปิด" onClick={onClose} />}
    </div>
  )
}

interface Shown {
  id: number
  msg: string
  level: ToastLevel
  action?: ToastAction
  closing?: boolean
}
type Show = (msg: string, opts?: { level?: ToastLevel; action?: ToastAction }) => void

const ToastContext = createContext<{ show: Show } | null>(null)

/** Render once, around the screens: ShellProvider (the route-level shell) does, so a toast outlives the page that
 *  showed it and any screen hook or Drawer child can show one. Phone: one at a time, a newer `show` replaces the older.
 *  Computer (narrow or wide): up to 3 stacked, the oldest drops when a 4th comes (doc 2 5.8). */
export function ToastHost({ children }: { children?: ReactNode }) {
  const [toasts, setToasts] = useState<Shown[]>([])
  const nextId = useRef(1)
  const max = useLayout() === 'phone' ? 1 : 3
  const hostRef = useRef<HTMLDivElement>(null)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  const exitTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const removeNow = useCallback((id: number) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    clearTimeout(exitTimers.current.get(id))
    exitTimers.current.delete(id)
    setToasts((l) => l.filter((x) => x.id !== id))
  }, [])

  const close = useCallback((id: number) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    const motionOff = Boolean(hostRef.current?.closest('.f[data-motion="off"]'))
    if (!canAnimateMotion() || motionOff) {
      removeNow(id)
      return
    }
    setToasts((l) => l.map((x) => (x.id === id ? { ...x, closing: true } : x)))
    if (!exitTimers.current.has(id)) {
      exitTimers.current.set(id, setTimeout(() => removeNow(id), EXIT_MS))
    }
  }, [removeNow])

  const maxRef = useRef(max)
  useEffect(() => {
    maxRef.current = max
  }, [max])
  const show = useCallback<Show>((msg, opts) => {
    const id = nextId.current++
    const level = opts?.level ?? 'info'
    // the updater stays pure (StrictMode runs it twice); the timers are started by the effect below
    setToasts((l) => [...l, { id, msg, level, action: opts?.action }].slice(-maxRef.current))
  }, [])
  const api = useMemo(() => ({ show }), [show])
  // each toast owns its timer, keyed by its id: a newer one never takes an older one away early or late, and one
  // that was dropped (or closed) loses its timer here
  useEffect(() => {
    const t = timers.current
    const ex = exitTimers.current
    for (const toast of toasts) {
      if (toast.level !== 'bad' && !toast.closing && !t.has(toast.id)) {
        t.set(toast.id, setTimeout(() => close(toast.id), LEAVE_MS))
      }
    }
    for (const [id, timer] of t) {
      if (!toasts.some((x) => x.id === id)) {
        clearTimeout(timer)
        t.delete(id)
      }
    }
    for (const [id, timer] of ex) {
      if (!toasts.some((x) => x.id === id)) {
        clearTimeout(timer)
        ex.delete(id)
      }
    }
  }, [toasts, close])
  useEffect(() => {
    const t = timers.current
    const ex = exitTimers.current
    return () => {
      t.forEach(clearTimeout)
      t.clear()
      ex.forEach(clearTimeout)
      ex.clear()
    }
  }, [])

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* always in the page, so a screen reader is already listening when the first toast arrives:
          polite for info and done; a bad toast is its own role=alert inside it. In FRoot's overlay layer. */}
      <OverlayPortal>
        <div ref={hostRef} className="toasts" aria-live="polite">
          {toasts.map((toast) => (
            <Toast
              key={toast.id}
              level={toast.level}
              closing={toast.closing}
              onClose={() => close(toast.id)}
              action={toast.action && { label: toast.action.label, onPress: () => { toast.action?.onPress(); close(toast.id) } }}
            >
              {toast.msg}
            </Toast>
          ))}
        </div>
      </OverlayPortal>
    </ToastContext.Provider>
  )
}

/** Throws outside a ToastHost: a toast nobody can see is a bug to find now, not a silent no-op. */
export function useToast(): { show: Show } {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast needs a <ToastHost> above it')
  return ctx
}
