import { ageMs, isStale, STALE_MS } from './freshness'

const NOW = new Date(2026, 10, 25, 15, 0, 0).getTime()

test('STALE_MS is 90 s (3 rounds of 30 s)', () => expect(STALE_MS).toBe(90_000))

test('a value 91 s old is stale and 89 s old is not', () => {
  expect(isStale(NOW - 91_000, NOW)).toBe(true)
  expect(isStale(NOW - 89_000, NOW)).toBe(false)
  expect(isStale(NOW - 90_000, NOW)).toBe(false)
})

test('no value counts as stale', () => expect(isStale(undefined, NOW)).toBe(true))

test('future ts counts as fresh', () => {
  expect(ageMs(NOW + 5000, NOW)).toBe(0)
  expect(isStale(NOW + 5000, NOW)).toBe(false)
})
