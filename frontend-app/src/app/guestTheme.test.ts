import { act, renderHook } from '@testing-library/react'
import { GUEST_THEME_KEY, readGuestThemeChoice, useGuestTheme, writeGuestTheme } from './guestTheme'

beforeEach(() => {
  localStorage.clear()
})

test('readGuestThemeChoice defaults to system when nothing is stored', () => {
  expect(readGuestThemeChoice()).toBe('system')
})

test('readGuestThemeChoice falls back to fp.display.theme before system', () => {
  localStorage.setItem('fp.display', JSON.stringify({ theme: 'dark' }))
  expect(readGuestThemeChoice()).toBe('dark')
})

test('fp.guest.theme overrides fp.display.theme', () => {
  localStorage.setItem('fp.display', JSON.stringify({ theme: 'dark' }))
  writeGuestTheme('light')
  expect(localStorage.getItem(GUEST_THEME_KEY)).toBe('light')
  expect(readGuestThemeChoice()).toBe('light')
})

test('useGuestTheme toggles between light and dark without overwriting fp.display', () => {
  localStorage.setItem('fp.display', JSON.stringify({ theme: 'dark', textSize: 'large' }))
  const { result } = renderHook(() => useGuestTheme())
  expect(result.current.theme).toBe('dark')
  act(() => result.current.toggle())
  expect(result.current.theme).toBe('light')
  expect(localStorage.getItem(GUEST_THEME_KEY)).toBe('light')
  expect(JSON.parse(localStorage.getItem('fp.display')!)).toEqual({ theme: 'dark', textSize: 'large' })
})

test('readGuestThemeChoice handles malformed JSON safely', () => {
  localStorage.setItem('fp.display', '{not-json')
  expect(readGuestThemeChoice()).toBe('system')
})
