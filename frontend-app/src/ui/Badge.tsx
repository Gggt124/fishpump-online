import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export type BadgeLevel = 'ok' | 'warn' | 'bad' | 'off' | 'blue' | 'lock'

const ICON: Record<BadgeLevel, IconName> = { ok: 'ok', warn: 'warn', bad: 'bad', off: 'off', blue: 'info', lock: 'lock' }

function Inner({ level, icon, children }: { level: BadgeLevel; icon?: IconName; children?: ReactNode }) {
  // off and lock are drawn without a fill, so their icons are lines (doc 1 section 9)
  const line = level === 'off' || level === 'lock'
  return (
    <>
      <Icon name={icon ?? ICON[level]} size={16} style={line ? 'line' : 'duo'} />
      {children ?? (level === 'lock' ? 'เปิดเสมอ' : null)}
    </>
  )
}

/** Doc 2 5.2, phone: 22 high. */
export function Badge({ level, icon, children }: { level: BadgeLevel; icon?: IconName; children?: ReactNode }) {
  return (
    <span className={`badge ${level}`}>
      <Inner level={level} icon={icon}>{children}</Inner>
    </span>
  )
}

/** Doc 2 5.2, computer: 24 high, left in its table cell. */
export function StatusChip({ level, icon, children }: { level: BadgeLevel; icon?: IconName; children?: ReactNode }) {
  return (
    <span className={`chp ${level}`}>
      <Inner level={level} icon={icon}>{children}</Inner>
    </span>
  )
}
