import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePresence } from './usePresence'

const origGetAnimations = Element.prototype.getAnimations

afterEach(() => {
  vi.useRealTimers()
  if (origGetAnimations) {
    Object.defineProperty(Element.prototype, 'getAnimations', { configurable: true, value: origGetAnimations })
  } else {
    Reflect.deleteProperty(Element.prototype, 'getAnimations')
  }
})

function enableAnimations() {
  Object.defineProperty(Element.prototype, 'getAnimations', { configurable: true, value: () => [] })
}

describe('usePresence', () => {
  it('unmounts immediately when Element.prototype.getAnimations is unavailable (jsdom)', () => {
    Reflect.deleteProperty(Element.prototype, 'getAnimations')
    const { result, rerender } = renderHook(({ open }) => usePresence(open, 180), { initialProps: { open: true } })
    expect(result.current).toEqual({ mounted: true, closing: false })
    rerender({ open: false })
    expect(result.current).toEqual({ mounted: false, closing: false })
  })

  it('unmounts immediately when prefers-reduced-motion is reduce', () => {
    enableAnimations()
    const orig = Object.getOwnPropertyDescriptor(window, 'matchMedia')
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockImplementation((q: string) => ({
        matches: q.includes('prefers-reduced-motion'),
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
        onchange: null,
      })),
    })
    try {
      const { result, rerender } = renderHook(({ open }) => usePresence(open, 180), { initialProps: { open: true } })
      rerender({ open: false })
      expect(result.current).toEqual({ mounted: false, closing: false })
    } finally {
      if (orig) Object.defineProperty(window, 'matchMedia', orig)
      else Reflect.deleteProperty(window, 'matchMedia')
    }
  })

  it('keeps mounted with closing=true during exitMs then unmounts', () => {
    vi.useFakeTimers()
    enableAnimations()
    const { result, rerender } = renderHook(({ open }) => usePresence(open, 180), { initialProps: { open: true } })
    rerender({ open: false })
    expect(result.current).toEqual({ mounted: true, closing: true })
    act(() => { vi.advanceTimersByTime(179) })
    expect(result.current).toEqual({ mounted: true, closing: true })
    act(() => { vi.advanceTimersByTime(1) })
    expect(result.current).toEqual({ mounted: false, closing: false })
  })

  it('cancels exit cleanly if reopened before exitMs finishes', () => {
    vi.useFakeTimers()
    enableAnimations()
    const { result, rerender } = renderHook(({ open }) => usePresence(open, 180), { initialProps: { open: true } })
    rerender({ open: false })
    expect(result.current).toEqual({ mounted: true, closing: true })
    act(() => { vi.advanceTimersByTime(80) })
    rerender({ open: true })
    expect(result.current).toEqual({ mounted: true, closing: false })
    act(() => { vi.advanceTimersByTime(300) })
    expect(result.current).toEqual({ mounted: true, closing: false })
  })
})
