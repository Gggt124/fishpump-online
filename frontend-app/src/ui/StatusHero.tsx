import { Button } from './Button'
import { Icon } from './Icon'
import { Skeleton } from './Feedback'

/** Doc 2 5.4. Danger is always the `danger` fill: `bad` turns light in the dark theme and white text would fail on it. */
export function StatusHero({ level, title, detail, action }: {
  level: 'ok' | 'bad' | 'off' | 'loading'
  title: string
  detail: string
  action?: { label: string; onClick: () => void }
}) {
  if (level === 'loading') {
    return (
      <div className="status loading" role="status" aria-busy="true">
        <span className="sr-only">{title}</span>
        <Skeleton w="100%" h="100%" r={0} />
      </div>
    )
  }
  return (
    <div className={`status ${level}`} role="status" aria-live={level === 'bad' ? 'assertive' : undefined}>
      <Icon name={level === 'ok' ? 'ok' : level === 'bad' ? 'bad' : 'cloudx'} size={20} style={level === 'off' ? 'line' : 'duo'} />
      <span className="sx">
        <b>{title}</b>
        <span>{detail}</span>
      </span>
      {action && (
        <Button variant="primary" size="sm" className="go" onClick={action.onClick}>
          {action.label}
          <Icon name="right" size={16} />
        </Button>
      )}
    </div>
  )
}
