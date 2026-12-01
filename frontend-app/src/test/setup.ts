import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, expect } from 'vitest'
import * as axeMatchers from 'vitest-axe/matchers'
import { resetJobs } from '@/pond/jobs'

expect.extend(axeMatchers)

// The full suite runs many jsdom files in parallel; a slow machine needs more than the 1 s default.
configure({ asyncUtilTimeout: 5000 })

// jsdom has no matchMedia; tests switch "reduce motion" with setReducedMotion().
let reduced = false
export function setReducedMotion(on: boolean) {
  reduced = on
}
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: (query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? reduced : false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
})

// jsdom has no canvas; axe probes it. Answer "no context" quietly, as a browser without WebGL would.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  reduced = false
  resetJobs()
})
