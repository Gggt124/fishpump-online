import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/** Only what is shown: a control with no box (display:none, or inside it) cannot take focus, and as the "last" one
 *  it would let Tab leave the overlay. */
function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.closest('[inert],[hidden]') && el.getClientRects().length > 0,
  )
}

// Every open overlay is on this stack. Only the top one answers Tab and Esc, so a Dialog opened from a Drawer
// takes the keys and gives them back when it closes.
interface Trap {
  root: () => HTMLElement | null
  escape: () => void
}
const stack: Trap[] = []

function onKeyDown(e: KeyboardEvent) {
  const top = stack[stack.length - 1]
  const root = top?.root()
  if (!top || !root) return
  if (e.key === 'Escape') {
    // a control inside already used this Esc (a search field clearing itself, an open list closing)
    if (e.defaultPrevented) return
    e.preventDefault()
    top.escape()
    return
  }
  if (e.key !== 'Tab') return
  const list = focusables(root)
  if (list.length === 0) {
    e.preventDefault()
    root.focus()
    return
  }
  const first = list[0]
  const last = list[list.length - 1]
  const at = document.activeElement
  if (!root.contains(at)) {
    e.preventDefault()
    first.focus()
  } else if (e.shiftKey && (at === first || at === root)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && at === last) {
    e.preventDefault()
    first.focus()
  }
}

// How the person last touched the page: the first focus of an overlay shows its ring only after a key (doc 2 2.6)
let byKey = false
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => { byKey = true }, true)
  document.addEventListener('pointerdown', () => { byKey = false }, true)
}

/** Doc 2 2.6, for everything that floats over the page. While `active`: focus moves inside (to the element marked
 *  `data-autofocus`, else the first focusable, else the box itself), Tab and Shift+Tab stay inside, Esc calls
 *  `onEscape`, and when it stops being active or unmounts, focus goes back to the element that had it before.
 *  The box should have tabIndex={-1} so it can hold focus when it holds no control. */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean, onEscape: () => void): void {
  const escape = useRef(onEscape)
  useEffect(() => {
    escape.current = onEscape
  })

  useEffect(() => {
    if (!active) return
    const root = ref.current
    if (!root) return
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const target = root.querySelector<HTMLElement>('[data-autofocus]') ?? focusables(root)[0] ?? root
    target.focus({ focusVisible: byKey } as FocusOptions)
    const trap: Trap = { root: () => ref.current, escape: () => escape.current() }
    if (stack.length === 0) document.addEventListener('keydown', onKeyDown)
    stack.push(trap)
    return () => {
      stack.splice(stack.indexOf(trap), 1)
      if (stack.length === 0) document.removeEventListener('keydown', onKeyDown)
      if (before && before.isConnected) before.focus()
    }
  }, [active, ref])
}

// Page scroll lock: nested overlays share one lock, undone when the last one closes.
let locks = 0
let saved = ''

/** `document.body.style.overflow = 'hidden'` while `active`; the previous value comes back with the last overlay. */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return
    if (locks++ === 0) {
      saved = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    return () => {
      if (--locks === 0) document.body.style.overflow = saved
    }
  }, [active])
}
