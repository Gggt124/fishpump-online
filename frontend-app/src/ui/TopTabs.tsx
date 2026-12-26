import type { CSSProperties } from 'react'
import type { BottomTab } from './BottomNav'
import { Icon } from './Icon'

/** Horizontal 4-tab strip placed directly under AppBar when mobile navStyle is 'top'. */
export function TopTabs({ tabs, current, onChange, onIntent }: {
  tabs: BottomTab[]
  current: string
  onChange: (key: string) => void
  onIntent?: (key: string) => void
}) {
  return (
    <nav className="ttabs" aria-label="เมนู" style={{ '--n': tabs.length } as CSSProperties}>
      {tabs.map((t) => {
        const on = t.key === current
        return (
          <button
            key={t.key}
            type="button"
            className="ttab"
            aria-current={on ? 'page' : undefined}
            onPointerEnter={() => onIntent?.(t.key)}
            onPointerDown={() => onIntent?.(t.key)}
            onFocus={() => onIntent?.(t.key)}
            onClick={() => onChange(t.key)}
          >
            <span className="ttw">{t.text}</span>
            {!!t.count && <span className="tcnt num" aria-hidden="true">{t.count}</span>}
            {t.locked && <span className="tlk" aria-hidden="true"><Icon name="lock" size={16} /></span>}
            {!!t.count && <span className="sr-only"> {t.count}</span>}
            {t.locked && <span className="sr-only">, เฉพาะเจ้าของร้าน</span>}
          </button>
        )
      })}
    </nav>
  )
}
