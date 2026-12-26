import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, expect } from 'vitest'
import * as axeMatchers from 'vitest-axe/matchers'
import { resetCommandWaits } from '@/pond/commandWait'
import { resetJobs } from '@/pond/jobs'
import { resetPondCache } from '@/pond/pondStore'
import { setImpersonatingSession } from '@/tb/impersonateStorage'

expect.extend(axeMatchers)

// The full suite runs many jsdom files in parallel; a slow machine needs more than the 1 s default.
configure({ asyncUtilTimeout: 5000 })

// jsdom has no matchMedia; tests switch "reduce motion" with setReducedMotion() and the viewport with setViewportWidth().
// Default width 0 answers every min-width query false, as the old stub did.
let reduced = false
let viewportWidth = 0
type Listener = () => void
const lists = new Set<{ query: string; matches: () => boolean; listeners: Set<Listener> }>()
export function setReducedMotion(on: boolean) {
  reduced = on
  notify()
}
export function setViewportWidth(w: number) {
  viewportWidth = w
  notify()
}
function notify() {
  lists.forEach((l) => l.listeners.forEach((cb) => cb()))
}
function answer(query: string): boolean {
  if (query.includes('prefers-reduced-motion')) return reduced
  const min = query.match(/\(min-width:\s*(\d+(?:\.\d+)?)px\)/)
  if (min) return viewportWidth >= Number(min[1])
  const max = query.match(/\(max-width:\s*(\d+(?:\.\d+)?)px\)/)
  if (max) return viewportWidth <= Number(max[1])
  return false
}
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: (query: string) => {
    const entry = { query, matches: () => answer(query), listeners: new Set<Listener>() }
    lists.add(entry)
    return {
      get matches() {
        return answer(query)
      },
      media: query,
      onchange: null,
      addEventListener: (_: string, cb: Listener) => entry.listeners.add(cb),
      removeEventListener: (_: string, cb: Listener) => entry.listeners.delete(cb),
      addListener: (cb: Listener) => entry.listeners.add(cb),
      removeListener: (cb: Listener) => entry.listeners.delete(cb),
      dispatchEvent: () => false,
    }
  },
})

// jsdom does no layout, so getClientRects() is always empty. Answer as a browser does: no box for display:none (or
// inside it), one box otherwise, so "is it shown?" checks (the focus trap's) work in tests.
const noRects = Element.prototype.getClientRects
const notShown = (el: Element): boolean =>
  getComputedStyle(el).display === 'none' || (!!el.parentElement && notShown(el.parentElement))
Element.prototype.getClientRects = function getClientRects(this: Element) {
  return notShown(this) ? noRects.call(this) : ([new DOMRect(0, 0, 1, 1)] as unknown as DOMRectList)
}

// jsdom has no canvas; axe probes it. Answer "no context" quietly, as a browser without WebGL would.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  reduced = false
  viewportWidth = 0
  lists.clear()
  resetJobs()
  resetCommandWaits()
  resetPondCache()
  setImpersonatingSession(false)
})
