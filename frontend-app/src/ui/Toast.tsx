import type { ReactNode } from 'react'
import { Icon } from './Icon'

/** A short confirmation at the bottom (board ข6), with one optional action. */
export function Toast({ children, action }: { children: ReactNode; action?: { label: string; onPress: () => void } }) {
  return (
    <div className="toast" role="status">
      <Icon name="ccheck" />
      <span style={{ flex: 1 }}>{children}</span>
      {action && (
        <button type="button" onClick={action.onPress} style={{ fontWeight: 700, color: 'var(--color-ok-bg)', minHeight: 48 }}>
          {action.label}
        </button>
      )}
    </div>
  )
}
