import type { ReactNode } from 'react'
import { FRoot } from '@/app/FRoot'
import { readGuestThemeChoice } from '@/app/guestTheme'
import { useResolvedTheme } from '@/app/resolvedTheme'
import type { ThemeChoice } from '@/settings/display'
import { BrandLogo } from '@/ui/BrandLogo'
import { Empty } from '@/ui/Feedback'

/** Full-viewport centered F status wrapper (usable before DisplayProvider is mounted). */
export function AppStatus({ theme, children }: { theme?: ThemeChoice; children: ReactNode }) {
  const resolved = useResolvedTheme(theme ?? readGuestThemeChoice())
  return (
    <FRoot theme={resolved} motion>
      <div className="f-app-status">{children}</div>
    </FRoot>
  )
}

export function Splash({ theme, label = 'กำลังโหลด…' }: { theme?: ThemeChoice; label?: string }) {
  const resolved = useResolvedTheme(theme ?? readGuestThemeChoice())
  return (
    <FRoot theme={resolved} motion>
      <div className="f-splash" role="status">
        <BrandLogo className="f-splash-logo" alt="Magic drum Filter" />
        <div className="f-splash-bar" aria-hidden="true"><span /></div>
        <b className="f-splash-label">{label}</b>
      </div>
    </FRoot>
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
