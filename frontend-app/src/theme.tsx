import type { ReactNode } from 'react'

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
