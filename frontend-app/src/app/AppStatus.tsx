import type { ReactNode } from 'react'
import { FRoot } from '@/app/FRoot'
import { useResolvedTheme } from '@/app/resolvedTheme'
import type { ThemeChoice } from '@/settings/display'
import { Empty, Spinner } from '@/ui/Feedback'

/** Full-viewport centered F status wrapper (usable before DisplayProvider is mounted). */
export function AppStatus({ theme = 'light', children }: { theme?: ThemeChoice; children: ReactNode }) {
  const resolved = useResolvedTheme(theme)
  return (
    <FRoot theme={resolved} motion>
      <div className="f-app-status">{children}</div>
    </FRoot>
  )
}

export function Splash({ theme }: { theme?: ThemeChoice }) {
  return (
    <AppStatus theme={theme}>
      <div className="empty" role="status">
        <Spinner size={22} />
        <b>กำลังโหลด…</b>
      </div>
    </AppStatus>
  )
}

/** Archived technician accounts: say plainly why they cannot come in and offer sign-out. */
export function BlockedScreen({ onSignOut, theme }: { onSignOut: () => void; theme?: ThemeChoice }) {
  return (
    <AppStatus theme={theme}>
      <Empty
        icon="lock"
        tone="bad"
        title="บัญชีช่างถูกปิดใช้งานชั่วคราว"
        detail="ตอนนี้ระบบรองรับเฉพาะบัญชีเจ้าของธุรกิจและลูกค้า กรุณาออกจากระบบหรือติดต่อเจ้าของธุรกิจ"
        action={{ label: 'ออกจากระบบ', onClick: onSignOut }}
      />
    </AppStatus>
  )
}

/** A load that failed: say so plainly and offer to try again (never present it as "nothing there"). */
export function LoadError({ title, onRetry, theme }: { title: string; onRetry: () => void; theme?: ThemeChoice }) {
  return (
    <AppStatus theme={theme}>
      <Empty
        icon="cloudx"
        tone="off"
        title={title}
        detail="ตรวจอินเทอร์เน็ตของมือถือ แล้วลองอีกครั้ง ถ้ายังไม่ได้ ระบบอาจกำลังปรับปรุงอยู่"
        action={{ label: 'ลองอีกครั้ง', onClick: onRetry }}
      />
    </AppStatus>
  )
}
