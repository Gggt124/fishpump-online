import { Button } from './Button'
import { Icon } from './Icon'
import { Skeleton } from './Feedback'
import { Phrases } from './Phrases'

/** Doc 2 5.4. Danger is always the `danger` fill: `bad` turns light in the dark theme and white text would fail on it. */
export function StatusHero({ level, title, detail, action, inline }: {
  level: 'ok' | 'warn' | 'bad' | 'off' | 'loading'
  title: string
  detail: string
  /** one line: the title bold, then " · detail" (the board's inspector hero) */
  inline?: boolean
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
    <div className={`status ${level}${inline ? ' inl' : ''}`} role="status" aria-live={level === 'bad' ? 'assertive' : undefined}>
      <Icon name={level === 'ok' ? 'ok' : level === 'bad' ? 'bad' : level === 'warn' ? 'warn' : 'cloudx'} size={20} style={level === 'off' ? 'line' : 'duo'} />
      <span className="sx">
        <b>{inline ? title : <Phrases text={title} />}</b>
        <span>{inline ? ` · ${detail}` : <Phrases text={detail} />}</span>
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
