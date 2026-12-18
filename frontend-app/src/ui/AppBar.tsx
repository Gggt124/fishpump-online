import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { IconButton } from './IconButton'

/** Doc 2 7.1, phone: 96 high with the status bar, opaque, stuck to the top. `onTitle` makes the title the pond switcher. */
export function AppBar({ title, subtitle, left = null, onBack, onAccount, right, onTitle }: {
  title: string
  subtitle?: string
  left?: 'back' | 'account' | null
  onBack?: () => void
  /** the press of the `account` left button (doc 2 gives it no handler of its own) */
  onAccount?: () => void
  /** usually the bell IconButton */
  right?: ReactNode
  /** opens the pond sheet; the title then shows a down arrow */
  onTitle?: () => void
}) {
  const text = (
    <>
      {title}
      {onTitle && <Icon name="down" size={16} />}
      {subtitle && <span className="asub">{subtitle}</span>}
    </>
  )
  return (
    <header className="abar">
      <div className="abl">
        {left === 'back' && <IconButton icon="back" label="กลับ" onClick={onBack} />}
        {left === 'account' && <IconButton icon="user" size={30} label="บัญชีของฉัน" tone="blue" lit onClick={onAccount} />}
      </div>
      <h1 className="atitle" aria-label={subtitle && !onTitle ? title : undefined}>
        {onTitle ? (
          <button type="button" className="atbtn" aria-haspopup="dialog" onClick={onTitle}>
            {text}
          </button>
        ) : (
          text
        )}
      </h1>
      <div className="abr">{right}</div>
    </header>
  )
}
