import { dailyRunHours, runSpans, spanSeconds, washingPoints, type DailyRunHours } from './runs'

const p = (ts: number, value: unknown) => ({ ts, value }) as never
const H = 3_600_000
const DAY = 24 * H
const dayAt = (d: number, h = 0) => new Date(2026, 10, d, h, 0, 0, 0).getTime()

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

describe('dailyRunHours', () => {
  test('converts AVG fractions to daily hours and caps current partial day by elapsed hours', () => {
    const start = dayAt(20)
    const now = dayAt(22, 6) // 6 hours into Nov 22
    const rows: DailyRunHours[] = dailyRunHours(
      {
        pump: [{ ts: dayAt(20), value: 0.5 }, { ts: dayAt(21) + DAY / 2, value: 1 }, { ts: dayAt(22), value: 1 }],
        chiller: [{ ts: dayAt(20), value: 0.25 }, { ts: dayAt(22), value: 0.5 }],
        wash: [{ ts: dayAt(21), value: 0.05 }],
      },
      start,
      now,
      now,
    )
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ ts: dayAt(20), pumpHrs: 12, chillerHrs: 6, washHrs: null })
    expect(rows[1]).toMatchObject({ ts: dayAt(21), pumpHrs: 24, chillerHrs: null })
    expect(rows[1].washHrs).toBeCloseTo(1.2, 5)
    expect(rows[2]).toMatchObject({ ts: dayAt(22), pumpHrs: 6, chillerHrs: 3, washHrs: null })
    expect(rows[0].label).toBe('20/11')
  })

  test('clamps out-of-range fractions and returns null when a day has no samples', () => {
    const start = dayAt(20)
    const now = dayAt(21, 8)
    const rows = dailyRunHours(
      {
        pump: [{ ts: dayAt(20), value: -0.2 }, { ts: dayAt(21), value: 1.5 }],
        chiller: [],
        wash: [],
      },
      start,
      now,
      now,
    )
    expect(rows.map((r) => ({ pumpHrs: r.pumpHrs, chillerHrs: r.chillerHrs, washHrs: r.washHrs }))).toEqual([
      { pumpHrs: 0, chillerHrs: null, washHrs: null },
      { pumpHrs: 8, chillerHrs: null, washHrs: null },
    ])
  })
})
