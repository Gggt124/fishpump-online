import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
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
  const listRef = useRef<HTMLDivElement>(null)
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [ind, setInd] = useState<{ left: number; width: number; ready: boolean }>({ left: 0, width: 0, ready: false })

  const measure = useCallback(() => {
    const btn = btnRefs.current[index]
    if (!btn || btn.offsetWidth === 0) return
    setInd((prev) => {
      if (prev.ready && prev.left === btn.offsetLeft && prev.width === btn.offsetWidth) return prev
      return { left: btn.offsetLeft, width: btn.offsetWidth, ready: true }
    })
  }, [index])

  useLayoutEffect(() => {
    measure()
  }, [measure, tabs])

  useEffect(() => {
    const el = listRef.current
    if (!el || typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure])

  const rovingRef = (i: number) => {
    const setRoving = ref(i)
    return (node: HTMLButtonElement | null) => {
      btnRefs.current[i] = node
      setRoving(node)
    }
  }

  return (
    <div
      ref={listRef}
      className="tabs"
      role="tablist"
      aria-label={label}
      data-ready={ind.ready ? '' : undefined}
      style={{ '--sn': tabs.length, '--tx': `${ind.left}px`, '--tw': `${ind.width}px` } as CSSProperties}
      onKeyDown={onKeyDown}
    >
      <span className="tind" aria-hidden="true" />
      {tabs.map((t, i) => {
        const on = i === index
        return (
          <button
            key={t.value}
            ref={rovingRef(i)}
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
