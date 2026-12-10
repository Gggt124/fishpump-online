import type { CSSProperties } from 'react'
import { useRoving } from './useRoving'

/** Doc 2 4.6. Tabs split the parts of one page (they do not pick a value). The caller renders the panel. */
export function Tabs({ label, value, tabs, onChange }: {
  label: string
  value: string
  tabs: Array<{ value: string; text: string; count?: number }>
  onChange: (v: string) => void
}) {
  const index = Math.max(0, tabs.findIndex((t) => t.value === value))
  const { onKeyDown, ref } = useRoving<HTMLButtonElement>(tabs.length, index, (i) => onChange(tabs[i].value))
  return (
    <div className="tabs" role="tablist" aria-label={label} style={{ '--sn': tabs.length } as CSSProperties} onKeyDown={onKeyDown}>
      {tabs.map((t, i) => {
        const on = i === index
        return (
          <button
            key={t.value}
            ref={ref(i)}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => !on && onChange(t.value)}
          >
            {t.text}
            {t.count !== undefined && <span className="tcnt num">{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
