import type { ReactNode } from 'react'
import { Avatar } from './Avatar'
import { Icon } from './Icon'
import { IconButton } from './IconButton'

/** Doc 2 7.1, phone: 96 high with the status bar, opaque, stuck to the top. `onTitle` makes the title the pond switcher. */
export function AppBar({ title, subtitle, left = null, onBack, onAccount, onMenu, menuOpen, accountName, right, onTitle }: {
  title: string
  subtitle?: string
  left?: 'back' | 'account' | 'menu' | null
  onBack?: () => void
  /** the press of the `account` left button (doc 2 gives it no handler of its own) */
  onAccount?: () => void
  /** the press of the `menu` left button (drawer navigation mode) */
  onMenu?: () => void
  /** whether the navigation drawer opened by `menu` is currently open */
  menuOpen?: boolean
  /** name shown as an initial Avatar for the `account` left button */
  accountName?: string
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
        {left === 'menu' && <IconButton icon="menu" label="เปิดเมนู" expanded={menuOpen} onClick={onMenu} />}
        {left === 'account' &&
          (accountName?.trim() ? (
            <button type="button" className="acct" aria-label={`บัญชีของฉัน (${accountName})`} onClick={onAccount}>
              <Avatar name={accountName} size={32} />
            </button>
          ) : (
            <IconButton icon="user" size={22} label="บัญชีของฉัน" onClick={onAccount} />
          ))}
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
