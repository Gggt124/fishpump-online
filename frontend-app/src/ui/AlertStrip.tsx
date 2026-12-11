import { Button } from './Button'
import { Icon, type IconName } from './Icon'
import { Phrases } from './Phrases'

/** Doc 2 5.5. The action is `quiet` (only a sign for the strip, which presses as a whole), so a page with a StatusHero
 *  beside it still has one primary button (doc 2 4.1).
 * The whole strip presses when there is an action: the button's ::after covers the strip,
 *  so there is no button inside a button and the role stays on the strip. */
export function AlertStrip({ level, icon, title, detail, action }: {
  level: 'bad' | 'warn' | 'off'
  icon: IconName
  title: string
  detail: string
  action?: { label: string; onClick: () => void }
}) {
  const press = level === 'off' ? undefined : action
  return (
    <div
      className={press ? `strip ${level} act` : `strip ${level}`}
      role={level === 'bad' ? 'alert' : level === 'warn' ? 'status' : undefined}
    >
      <Icon name={icon} size={22} style={level === 'off' ? 'line' : 'duo'} />
      <span className="sx">
        <b><Phrases text={title} /></b>
        <span><Phrases text={detail} /></span>
      </span>
      {press && (
        <Button variant="quiet" size="sm" className="go" onClick={press.onClick}>
          {press.label}
          <Icon name="right" size={16} />
        </Button>
      )}
    </div>
  )
}
