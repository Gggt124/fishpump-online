import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Empty, Skeleton } from './Feedback'
import { Icon } from './Icon'

export interface DataTableColumn<Row> {
  key: string
  header: string
  /** a CSS grid track: `2fr`, `minmax(0,1fr)`, `6rem` */
  width: string
  align?: 'start' | 'end'
  /** hidden at 768-1023px */
  hideNarrow?: boolean
  render(row: Row): ReactNode
}

const INNER = 'button, a[href], input, select, textarea, [role="button"], [role="switch"], [role="link"], [role="checkbox"]'
const WAITING_ROWS = 5

/** Doc 2 6.6. Without `onRowClick` it is a plain table; with it, a grid whose rows are one tab stop (arrows move, Enter or Space opens). */
export function DataTable<Row>({ title, count, tools, columns, rows, rowKey, onRowClick, selectedKey, groups, empty, loading }: {
  title?: string
  count?: string
  tools?: ReactNode
  columns: Array<DataTableColumn<Row>>
  rows: Row[]
  rowKey(row: Row): string
  onRowClick?(row: Row): void
  selectedKey?: string
  groups?: Array<{ title: string; note?: string; keys: string[] }>
  empty?: ReactNode
  loading?: boolean
}) {
  const clickable = !!onRowClick
  const refs = useRef<Array<HTMLElement | null>>([])
  const [active, setActive] = useState(0)

  // the order shown: group by group, then whatever no group names
  const items: Array<{ group: { title: string; note?: string } } | { row: Row }> = []
  if (groups) {
    const byKey = new Map(rows.map((r) => [rowKey(r), r]))
    const used = new Set<string>()
    for (const g of groups) {
      const mine = g.keys.flatMap((k) => (byKey.has(k) && !used.has(k) ? [byKey.get(k) as Row] : []))
      mine.forEach((r) => used.add(rowKey(r)))
      if (mine.length) items.push({ group: g }, ...mine.map((row) => ({ row })))
    }
    rows.filter((r) => !used.has(rowKey(r))).forEach((row) => items.push({ row }))
  } else {
    rows.forEach((row) => items.push({ row }))
  }
  const data = items.flatMap((i) => ('row' in i ? [i.row] : []))
  const cur = Math.min(active, Math.max(0, data.length - 1))

  const cols = columns.map((c) => c.width)
  const style = {
    '--cols': [...cols, ...(clickable ? ['1rem'] : [])].join(' '),
    '--cols-n': [...columns.filter((c) => !c.hideNarrow).map((c) => c.width), ...(clickable ? ['1rem'] : [])].join(' '),
  } as CSSProperties
  const cell = (c: DataTableColumn<Row>) => ['cell', c.align === 'end' ? 'end' : '', c.hideNarrow ? 'hn' : ''].filter(Boolean).join(' ')

  const go = (i: number) => {
    const next = Math.max(0, Math.min(data.length - 1, i))
    refs.current[next]?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLElement>, i: number) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(data.length - 1)
    else if (e.key === 'Enter' || e.key === ' ') onRowClick?.(data[i])
    else return
    e.preventDefault()
  }
  // a button inside a row (รับทราบ) does its own job
  const onClick = (e: MouseEvent<HTMLElement>, row: Row) => {
    if ((e.target as Element).closest(INNER)) return
    onRowClick?.(row)
  }

  let n = 0
  const emptyBox = !loading && data.length === 0 ? (
    <div className="tempty">{empty ?? <Empty icon="list" tone="off" title="ไม่มีรายการ" />}</div>
  ) : null

  const body = loading ? (
    Array.from({ length: WAITING_ROWS }, (_, i) => (
      <div key={i} role="row" className="tr sk">
        {columns.map((c) => (
          <div key={c.key} role={clickable ? 'gridcell' : 'cell'} className={cell(c)}>
            <Skeleton w="70%" h={14} />
          </div>
        ))}
      </div>
    ))
  ) : data.length === 0 ? null : (
    items.map((it) => {
      if ('group' in it) {
        return (
          <div key={`g:${it.group.title}`} role="row" className="grp">
            <span role="rowheader" aria-colspan={columns.length}>
              {it.group.title}
              {it.group.note && <span className="cap"> · {it.group.note}</span>}
            </span>
          </div>
        )
      }
      const i = n++
      const key = rowKey(it.row)
      const selected = clickable && key === selectedKey
      const cells = columns.map((c) => (
        <div key={c.key} role={clickable ? 'gridcell' : 'cell'} className={cell(c)}>
          {c.render(it.row)}
        </div>
      ))
      if (!clickable) {
        return (
          <div key={key} role="row" className="tr">
            {cells}
          </div>
        )
      }
      return (
        <div
          key={key}
          ref={(el) => {
            refs.current[i] = el
          }}
          role="row"
          className={selected ? 'tr act selc' : 'tr act'}
          tabIndex={i === cur ? 0 : -1}
          aria-selected={selected ? 'true' : undefined}
          onFocus={() => setActive(i)}
          onKeyDown={(e) => onKey(e, i)}
          onClick={(e) => onClick(e, it.row)}
        >
          {cells}
          <span className="tgo" aria-hidden="true">
            <Icon name="right" size={16} />
          </span>
        </div>
      )
    })
  )

  return (
    <div className="tbx">
      {(title || count || tools) && (
        <div className="twh">
          {title && <span>{title}</span>}
          {count && <span className="tcount">{count}</span>}
          {tools && <span className="ttools">{tools}</span>}
        </div>
      )}
      <div role={clickable ? 'grid' : 'table'} aria-label={title} aria-busy={loading ? 'true' : undefined} style={style}>
        <div role="row" className="tr th">
          {columns.map((c) => (
            <div key={c.key} role="columnheader" className={cell(c)}>
              {c.header}
            </div>
          ))}
          {clickable && <span className="tgo" aria-hidden="true" />}
        </div>
        {body}
      </div>
      {emptyBox}
    </div>
  )
}
