import { useCallback, useEffect, useRef } from 'react'

const CONTROLS = 'button, a[href], input, select, textarea, [role="button"], [role="switch"], [role="link"], [role="checkbox"], [role="radio"], [role="tab"]'

/**
 * Doc 2 6.1 and section 9: a part that is itself one button (Card/Widget onOpen, ListRow onClick) holds no other control.
 * Dev only: after mount it looks for one and says so once. Returns a callback ref for the part's root.
 */
export function useNoNestedControl(who: string, enabled: boolean) {
  const el = useRef<HTMLElement | null>(null)
  const said = useRef(false)
  useEffect(() => {
    if (!import.meta.env.DEV || !enabled || said.current) return
    if (el.current?.querySelector(CONTROLS)) {
      said.current = true
      console.error(`${who} is one button: it must not hold another button, link or control inside it (doc 2 section 9).`)
    }
  })
  return useCallback((node: HTMLElement | null) => {
    el.current = node
  }, [])
}
