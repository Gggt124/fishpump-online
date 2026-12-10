import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export type StatusLevel = 'ok' | 'warn' | 'bad' | 'off'

const ICON: Record<StatusLevel, IconName> = { ok: 'ok', warn: 'warn', bad: 'bad', off: 'off' }

/** Doc 2 5.1. Always icon + word + colour, never colour alone. */
export function StatusWord({ level, children, icon }: { level: StatusLevel; children: ReactNode; icon?: IconName }) {
  return (
    <span className={`sword ${level}`}>
      {/* doc 1 section 9: no duo icon in the off tone */}
      <Icon name={icon ?? ICON[level]} size={16} style={level === 'off' ? 'line' : 'duo'} />
      {children}
    </span>
  )
}
