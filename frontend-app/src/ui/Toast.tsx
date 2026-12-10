import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'
import { IconButton } from './IconButton'

type ToastLevel = 'info' | 'done' | 'bad'
type ToastAction = { label: string; onPress: () => void }

/** Doc 2 5.8: gone by itself after 4 seconds, except `bad`, which stays until it is closed. */
const LEAVE_MS = 4000

const ICON: Record<ToastLevel, IconName> = { info: 'info', done: 'ok', bad: 'bad' }

/** Doc 2 5.8. `onClose` is only for the `bad` one, which has to be closed by hand. */
export function Toast({ level = 'info', children, action, onClose }: {
  level?: ToastLevel
  children: ReactNode
  action?: ToastAction
  onClose?: () => void
}) {
  return (
    <div className={`toast ${level}`} role={level === 'bad' ? 'alert' : 'status'}>
      <Icon name={ICON[level]} size={20} style="duo" />
      <span className="tx">{children}</span>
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
}
type Show = (msg: string, opts?: { level?: ToastLevel; action?: ToastAction }) => void

const ToastContext = createContext<{ show: Show } | null>(null)

/** Render once, around the screens (the shells do). One toast at a time: a newer `show` replaces the older. */
export function ToastHost({ children }: { children?: ReactNode }) {
  const [toast, setToast] = useState<Shown | null>(null)
  const nextId = useRef(1)
  const show = useCallback<Show>((msg, opts) => {
    setToast({ id: nextId.current++, msg, level: opts?.level ?? 'info', action: opts?.action })
  }, [])
  const api = useMemo(() => ({ show }), [show])

  // keyed on id: a replacing toast clears the old timer and starts its own
  useEffect(() => {
    if (!toast || toast.level === 'bad') return
    const t = setTimeout(() => setToast(null), LEAVE_MS)
    return () => clearTimeout(t)
  }, [toast])

  const close = () => setToast(null)
  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast && (
        <div className="toasts">
          <Toast
            key={toast.id}
            level={toast.level}
            onClose={close}
            action={toast.action && { label: toast.action.label, onPress: () => { toast.action?.onPress(); close() } }}
          >
            {toast.msg}
          </Toast>
        </div>
      )}
    </ToastContext.Provider>
  )
}

/** Throws outside a ToastHost: a toast nobody can see is a bug to find now, not a silent no-op. */
export function useToast(): { show: Show } {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast needs a <ToastHost> above it')
  return ctx
}
