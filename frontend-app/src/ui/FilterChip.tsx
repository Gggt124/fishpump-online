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

const TILE_ICON = { bad: 'bad', warn: 'warn', off: 'cloudx', ok: 'ok' } as const

/** Doc 2 5.3: a count that filters a list. A zero count is dimmed but still presses.
 *  As the real boards draw it: phone = the number on top, the level icon + word under it;
 *  desk (`.kt`) = the icon + word on top, the number (and `unit`, e.g. "บ่อ") under it. */
export function FilterTile({ level, count, text, unit, selected, onClick }: {
  level: 'bad' | 'warn' | 'off' | 'ok'
  count: number
  text: string
  unit?: string
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`tile ${level}${count === 0 ? ' zero' : ''}`}
      aria-pressed={selected}
      aria-label={unit ? `${text} ${count} ${unit}` : `${text} ${count}`}
      onClick={onClick}
    >
      <span className="num">
        {count}
        {unit && <small className="u">{unit}</small>}
      </span>
      <span className="tw">
        <Icon name={TILE_ICON[level]} size={18} style="duo" />
        {text}
      </span>
    </button>
  )
}
