import { Icon } from './Icon'

/** Doc 2 5.3: opens a sheet to pick. `label` names the filter, `text` is the picked value (ทุกบ่อ ▾). */
export function FilterChip({ label, text, selected, onClick }: {
  label: string
  text: string
  selected?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={selected ? 'chip on' : 'chip'}
      aria-label={`${label}: ${text}`}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      {text}
      <Icon name="down" size={16} />
    </button>
  )
}

const TILE_ICON = { bad: 'bad', warn: 'warn', off: 'off', ok: 'ok' } as const

/** Doc 2 5.3: a count that filters a list. A zero count is dimmed but still presses. */
export function FilterTile({ level, count, text, selected, onClick }: {
  level: 'bad' | 'warn' | 'off' | 'ok'
  count: number
  text: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`tile ${level}${count === 0 ? ' zero' : ''}`}
      aria-pressed={selected}
      aria-label={`${text} ${count}`}
      onClick={onClick}
    >
      <span className="tn">
        <Icon name={TILE_ICON[level]} size={20} style={level === 'off' ? 'line' : 'duo'} />
        <span className="num">{count}</span>
      </span>
      <span className="tw">{text}</span>
    </button>
  )
}
