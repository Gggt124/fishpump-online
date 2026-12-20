import type { CSSProperties } from 'react'
import { Icon, type IconName } from './Icon'

export type BottomTab = { key: string; text: string; icon: IconName; count?: number; locked?: boolean }

/** Doc 2 7.2, phone: 4 equal cells, 78 high, opaque. The current cell has a duo icon and a capsule that slides. */
export function BottomNav({ tabs, current, onChange, onIntent }: {
  tabs: BottomTab[]
  current: string
  onChange: (key: string) => void
  onIntent?: (key: string) => void
}) {
  const index = tabs.findIndex((t) => t.key === current)
  return (
    <nav className="nav" aria-label="เมนู" style={{ '--i': Math.max(index, 0), '--n': tabs.length } as CSSProperties}>
      <span className="pill" aria-hidden="true" hidden={index < 0} />
      {tabs.map((t) => {
        const on = t.key === current
        return (
          <button
            key={t.key}
            type="button"
            className="tab"
            aria-current={on ? 'page' : undefined}
            onPointerEnter={() => onIntent?.(t.key)}
            onPointerDown={() => onIntent?.(t.key)}
            onFocus={() => onIntent?.(t.key)}
            onClick={() => onChange(t.key)}
          >
            <span className="bti">
              <Icon name={t.icon} size={24} style={on ? 'duo' : 'line'} tone={on ? 'blue' : undefined} />
              {!!t.count && <span className="bcnt num" aria-hidden="true">{t.count}</span>}
              {t.locked && <span className="blk" aria-hidden="true"><Icon name="lock" size={16} /></span>}
            </span>
            <span className="btw">{t.text}</span>
            {!!t.count && <span className="sr-only"> {t.count}</span>}
            {t.locked && <span className="sr-only">, เฉพาะเจ้าของร้าน</span>}
          </button>
        )
      })}
    </nav>
  )
}
