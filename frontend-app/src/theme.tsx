import type { ReactNode } from 'react'
import { Button } from '@/ui/Button'

/** The app's themed root. Login sits outside it and keeps its one look (spec 4). Plan 3b reads the theme from user settings. */
export function ThemeProvider({ theme, children }: { theme: 'light' | 'dark'; children: ReactNode }) {
  return (
    <div className="ph" data-theme={theme}>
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
