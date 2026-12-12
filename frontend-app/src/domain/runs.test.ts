import { runSpans, spanSeconds, washingPoints } from './runs'

const p = (ts: number, value: unknown) => ({ ts, value }) as never

describe('runSpans', () => {
  test('a state before the window starts it; a span still open ends at the window end; the ends are clipped', () => {
    expect(runSpans([p(50, true), p(300, false), p(500, true)], 100, 900)).toEqual([[100, 300], [500, 900]])
  })
  test('nothing reported means no span', () => {
    expect(runSpans([], 0, 1000)).toEqual([])
    expect(runSpans([p(10, false)], 0, 1000)).toEqual([])
  })
  test('readings after the window are ignored; seconds add up', () => {
    const s = runSpans([p(0, true), p(2000, false), p(5000, true)], 0, 4000)
    expect(s).toEqual([[0, 2000]])
    expect(spanSeconds([[0, 2000], [3000, 4000]])).toBe(3)
  })
  test('the wash phase on is washing; off and idle are not', () => {
    expect(runSpans(washingPoints([p(0, 'OFF'), p(1000, 'ON'), p(3000, 'OFF')]), 0, 5000)).toEqual([[1000, 3000]])
  })
})
