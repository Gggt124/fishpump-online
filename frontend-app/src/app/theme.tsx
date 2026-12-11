import { useSyncExternalStore, type ReactNode } from 'react'
import type { ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { Button } from '@/ui/legacy/Button'

const DARK = '(prefers-color-scheme: dark)'

function subscribeDark(cb: () => void) {
  const mq = window.matchMedia(DARK)
  mq.addEventListener?.('change', cb)
  return () => mq.removeEventListener?.('change', cb)
}

function usePhoneIsDark(): boolean {
  return useSyncExternalStore(subscribeDark, () => window.matchMedia(DARK).matches, () => false)
}

/** The theme to draw: `system` follows the phone (or computer) and changes with it. */
export function useResolvedTheme(choice: ThemeChoice): 'light' | 'dark' {
  const phoneDark = usePhoneIsDark()
  return choice === 'system' ? (phoneDark ? 'dark' : 'light') : choice
}

/** The old screens' themed root. Login sits outside it and keeps its one look (spec 4). The F screens use FRoot. */
export function ThemeProvider({ theme, children }: { theme: ThemeChoice; children: ReactNode }) {
  const { display } = useDisplay()
  const resolved = useResolvedTheme(theme)
  return (
    <div className="ph" data-theme={resolved} data-motion={display.motion ? undefined : 'off'}>
      <div className="wrap">{children}</div>
    </div>
  )
}

export function Splash() {
  return (
    <div className="empty" role="status">
      <p>กำลังโหลด…</p>
    </div>
  )
}

/** A load that failed: say so plainly and offer to try again (never present it as "nothing there"). */
export function LoadError({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div className="empty" role="alert">
      <h2>{title}</h2>
      <p>ตรวจอินเทอร์เน็ตของมือถือ แล้วลองอีกครั้ง ถ้ายังไม่ได้ ระบบอาจกำลังปรับปรุงอยู่</p>
      <Button variant="primary" onClick={onRetry}>ลองอีกครั้ง</Button>
    </div>
  )
}
