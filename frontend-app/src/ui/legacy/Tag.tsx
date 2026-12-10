import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export type TagLevel = 'ok' | 'warn' | 'bad' | 'off'

const ICON: Record<TagLevel, IconName> = { ok: 'check', warn: 'alert', bad: 'alert', off: 'wifioff' }

/** A status word: always icon + word + colour (spec 4). */
export function Tag({ level, children, icon }: { level: TagLevel; children: ReactNode; icon?: IconName }) {
  return (
    <span className={`tag ${level}`}>
      <Icon name={icon ?? ICON[level]} size={15} />
      {children}
    </span>
  )
}
