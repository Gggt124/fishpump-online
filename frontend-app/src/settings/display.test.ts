import { DEFAULT_DISPLAY, parseDisplay } from './display'

test('parseDisplay keeps good fields and defaults the bad ones', () =>
  expect(parseDisplay({ theme: 'dark', textSize: 'huge', unitPrice: 99 })).toEqual({ ...DEFAULT_DISPLAY, theme: 'dark' }))

test('parseDisplay of nothing or junk is the defaults', () => {
  expect(parseDisplay(undefined)).toEqual(DEFAULT_DISPLAY)
  expect(parseDisplay('dark')).toEqual(DEFAULT_DISPLAY)
  expect(parseDisplay({ motion: 'no', vibrate: 0, unitPrice: '5' })).toEqual(DEFAULT_DISPLAY)
})

test('unit price accepts 1 to 15 and nothing outside', () => {
  expect(parseDisplay({ unitPrice: 1 }).unitPrice).toBe(1)
  expect(parseDisplay({ unitPrice: 15 }).unitPrice).toBe(15)
  expect(parseDisplay({ unitPrice: 0.5 }).unitPrice).toBe(5)
  expect(parseDisplay({ unitPrice: 16 }).unitPrice).toBe(5)
  expect(parseDisplay({ unitPrice: NaN }).unitPrice).toBe(5)
})

test('motion and vibrate keep an explicit false', () =>
  expect(parseDisplay({ motion: false, vibrate: false })).toMatchObject({ motion: false, vibrate: false }))
