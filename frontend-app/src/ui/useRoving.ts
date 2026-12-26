import { useRef, type KeyboardEvent } from 'react'

/** Arrow keys move through a row of options and wrap at the ends (Home and End jump). The moved-to option is picked and focused. */
export function useRoving<E extends HTMLElement>(count: number, current: number, pick: (i: number) => void) {
  const refs = useRef<Array<E | null>>([])
  const onKeyDown = (e: KeyboardEvent) => {
    let next = current
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (current + 1) % count
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (current - 1 + count) % count
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = count - 1
    else return
    e.preventDefault()
    pick(next)
    refs.current[next]?.focus()
  }
  const ref = (i: number) => (el: E | null) => {
    refs.current[i] = el
  }
  return { onKeyDown, ref }
}
