import { useCallback, useEffect, useRef } from 'react'

const CONTROLS = 'button, a[href], input, select, textarea, [role="button"], [role="switch"], [role="link"], [role="checkbox"], [role="radio"], [role="tab"]'

/**
 * Doc 2 6.1 and section 9: a part that is itself one button (Card/Widget onOpen, ListRow onClick) holds no other control.
 * The open control itself (`data-open`) is allowed, so is a Widget's head link (`data-link`, it sits above the cover), and so is a card action (`[data-card-action]` or `role="switch"`) when `allowCardAction` (Card/Widget). Dev only: after mount it looks for one and says so once. Returns a callback ref for the part's root.
 */
export function useNoNestedControl(who: string, enabled: boolean, allowCardAction = false) {
  const el = useRef<HTMLElement | null>(null)
  const said = useRef(false)
  useEffect(() => {
    if (!import.meta.env.DEV || !enabled || said.current) return
    const bad = Array.from(el.current?.querySelectorAll(CONTROLS) ?? []).filter(
      (c) => !c.hasAttribute('data-open') && !c.hasAttribute('data-link') && !(allowCardAction && (c.hasAttribute('data-card-action') || c.getAttribute('role') === 'switch')),
    )
    if (bad.length) {
      said.current = true
      console.error(`${who} is one button: it must not hold another button, link or control inside it (doc 2 section 9).`)
    }
  })
  return useCallback((node: HTMLElement | null) => {
    el.current = node
  }, [])
}
