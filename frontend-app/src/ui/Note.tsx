import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { Phrases } from './Phrases'

const ICON: Record<'info' | 'warn' | 'bad', IconName> = { info: 'info', warn: 'warn', bad: 'bad' }

/** Doc 2 5.6. `bad` stays until the user tries again, so it is an alert. */
export function Note({ level = 'info', children }: { level?: 'info' | 'warn' | 'bad'; children: ReactNode }) {
  return (
    <div className={`note ${level}`} role={level === 'bad' ? 'alert' : undefined}>
      <Icon name={ICON[level]} size={20} style="duo" />
      <span>{typeof children === 'string' ? <Phrases text={children} /> : children}</span>
    </div>
  )
}
