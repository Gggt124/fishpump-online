import { vi } from 'vitest'
import { act, render, renderHook } from '@testing-library/react'
import { setViewportWidth } from '@/test/setup'
import { FRoot } from './FRoot'
import { useLayout } from './layout'

test.each([
  [767, 'phone'],
  [768, 'narrow'],
  [1023, 'narrow'],
  [1024, 'desk'],
])('width %i is %s', (w, want) => {
  setViewportWidth(w)
  expect(renderHook(() => useLayout()).result.current).toBe(want)
})

test('the layout follows a resize', () => {
  setViewportWidth(500)
  const { result } = renderHook(() => useLayout())
  expect(result.current).toBe('phone')
  act(() => setViewportWidth(1200))
  expect(result.current).toBe('desk')
})

test('FRoot has fd on narrow and desk only', () => {
  setViewportWidth(767)
  const a = render(<FRoot theme="light" motion>x</FRoot>)
  expect(a.container.firstElementChild).not.toHaveClass('fd')
  expect(a.container.firstElementChild).toHaveClass('f')
  a.unmount()
  setViewportWidth(768)
  const b = render(<FRoot theme="dark" motion={false}>x</FRoot>)
  const root = b.container.firstElementChild
  expect(root).toHaveClass('f', 'fd')
  expect(root).toHaveAttribute('data-theme', 'dark')
  expect(root).toHaveAttribute('data-motion', 'off')
})

test('forceLayout wins over the viewport', () => {
  setViewportWidth(1400)
  const { container } = render(<FRoot theme="light" motion forceLayout="phone">x</FRoot>)
  expect(container.firstElementChild).not.toHaveClass('fd')
})

test('data-layout on the root follows forceLayout, else the viewport', () => {
  setViewportWidth(1400)
  const a = render(<FRoot theme="light" motion forceLayout="narrow">x</FRoot>)
  expect(a.container.firstElementChild).toHaveAttribute('data-layout', 'narrow')
  a.unmount()
  const b = render(<FRoot theme="light" motion>x</FRoot>)
  expect(b.container.firstElementChild).toHaveAttribute('data-layout', 'desk')
})

test('FRoot says so in dev when it sits inside the old .ph or .lg wrapper', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {})
  render(<div className="ph"><FRoot theme="light" motion>x</FRoot></div>)
  expect(err.mock.calls.some((c) => String(c[0]).includes('.ph'))).toBe(true)
  err.mockClear()
  render(<FRoot theme="light" motion>x</FRoot>)
  expect(err).not.toHaveBeenCalled()
  err.mockRestore()
})
