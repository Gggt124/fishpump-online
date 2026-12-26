import { hasGaps,
  RANGES, rangeWindow, seriesStats, outOfRange, bucketEnergyWh, energyBars, totalKwh, costBaht, compareText, barLabel,
} from './history'

const H = 3_600_000
const at = (d: number, h = 0, m = 0) => new Date(2026, 10, d, h, m).getTime()
const b = (ts: number, value: number) => ({ ts, value })

test('RANGES describe the three windows', () => {
  expect(RANGES['24h']).toEqual({ label: '24 ชม.', spanMs: 24 * H, bucketMs: 5 * 60_000, gapMs: 15 * 60_000, energyBucketMs: H })
  expect(RANGES['7d']).toEqual({ label: '7 วัน', spanMs: 7 * 24 * H, bucketMs: H, gapMs: 3 * H, energyBucketMs: 24 * H })
  expect(RANGES['30d']).toEqual({ label: '30 วัน', spanMs: 30 * 24 * H, bucketMs: 24 * H, gapMs: 2 * 24 * H, energyBucketMs: 24 * H })
})

test('24h window ends now', () => {
  const now = at(25, 15, 12)
  expect(rangeWindow('24h', now)).toEqual({ start: now - 24 * H, end: now })
})

test('7d and 30d windows start at local midnight 6 or 29 days ago', () => {
  const now = at(25, 15, 12)
  expect(rangeWindow('7d', now)).toEqual({ start: at(19), end: now })
  expect(rangeWindow('30d', at(30, 15, 12))).toEqual({ start: at(1), end: at(30, 15, 12) })
  expect(rangeWindow('30d', now)).toEqual({ start: new Date(2026, 9, 27, 0, 0).getTime(), end: now })
})

test('seriesStats is null with no buckets and ignores missing buckets', () => {
  expect(seriesStats([], [], [])).toBeNull()
  expect(seriesStats([b(0, 20), b(2 * H, 24)], [b(0, 19), b(2 * H, 22)], [b(0, 21), b(2 * H, 27)]))
    .toEqual({ min: 19, avg: 22, max: 27, minTs: 0, maxTs: 2 * H })
})

test('seriesStats tracks minTs and maxTs with latest tie-break and single-arg default', () => {
  const s = seriesStats([b(T1, 200), b(T1 + H, 150), b(T1 + 2 * H, 150), b(T1 + 3 * H, 300), b(T1 + 4 * H, 300)])
  expect(s).toEqual({
    min: 150,
    avg: 220,
    max: 300,
    minTs: T1 + 2 * H,
    maxTs: T1 + 4 * H,
  })
})

test('an empty bucket is a gap, not zero', () => {
  const MIN = [b(0, 25), b(2 * H, 25)]
  const MAX = [b(0, 26), b(2 * H, 26)]
  expect(outOfRange(MIN, MAX, [24, 28], H)).toEqual([])
  expect(seriesStats([b(0, 25.5), b(2 * H, 25.5)], MIN, MAX)?.min).toBe(25)
})

const T1 = at(25, 10)
const T3 = T1 + 2 * H
test('outOfRange joins neighbouring buckets and reports the worst value', () => {
  const MIN = [b(T1 - H, 25), b(T1, 25), b(T1 + H, 25), b(T3, 25), b(T3 + H, 25)]
  const MAX = [b(T1 - H, 27), b(T1, 28.5), b(T1 + H, 29.3), b(T3, 28.2), b(T3 + H, 27)]
  expect(outOfRange(MIN, MAX, [24, 28], H)).toEqual([{ start: T1, end: T3 + H, worst: 29.3, side: 'high' }])
})

test('outOfRange starts a new span when high flips to low, and low worst is the smallest min', () => {
  const MIN = [b(T1, 25), b(T1 + H, 22), b(T1 + 2 * H, 21)]
  const MAX = [b(T1, 29), b(T1 + H, 26), b(T1 + 2 * H, 26)]
  expect(outOfRange(MIN, MAX, [24, 28], H)).toEqual([
    { start: T1, end: T1 + H, worst: 29, side: 'high' },
    { start: T1 + H, end: T1 + 3 * H, worst: 21, side: 'low' },
  ])
})

test('outOfRange does not join across a missing bucket', () => {
  const MIN = [b(T1, 25), b(T1 + 2 * H, 25)]
  const MAX = [b(T1, 29), b(T1 + 2 * H, 30)]
  expect(outOfRange(MIN, MAX, [24, 28], H)).toHaveLength(2)
})

test('energy across a counter reset is never negative', () => {
  expect(bucketEnergyWh(1200, 1210, 1300, H)).toBe(100)
  expect(bucketEnergyWh(1300, 0, 40, H)).toBe(40)
  expect(bucketEnergyWh(null, 500, 520, H)).toBe(20)
  expect(bucketEnergyWh(null, 520, 500, H)).toBe(0)
})

test('a reset inside the bucket, or a swapped meter, is missing rather than a jump', () => {
  expect(bucketEnergyWh(1000, 0, 1300, H)).toBeNull()
  expect(bucketEnergyWh(1300, 5_000_000, 5_000_100, H)).toBeNull()
})

test('energyBars shows a bucket with a reset inside as a null bar and keeps its neighbours', () => {
  const s = at(25, 10)
  const pump = {
    min: [b(s, 100), b(s + H, 0), b(s + 2 * H, 10)],
    max: [b(s, 140), b(s + H, 150), b(s + 2 * H, 50)],
  }
  const bars = energyBars(s, s + 3 * H, H, pump, { min: [], max: [] })
  expect(bars.map((x) => x.pumpWh)).toEqual([40, null, 40])
})

test('energyBars has one bar per bucket and null where the meter sent nothing', () => {
  const s = at(25, 10)
  const pump = { min: [b(s, 100), b(s + 2 * H, 160)], max: [b(s, 130), b(s + 2 * H, 190)] }
  const chiller = { min: [], max: [] }
  const bars = energyBars(s, s + 3 * H, H, pump, chiller)
  expect(bars).toEqual([
    { ts: s, pumpWh: 30, chillerWh: null },
    { ts: s + H, pumpWh: null, chillerWh: null },
    { ts: s + 2 * H, pumpWh: 30, chillerWh: null },
  ])
})

test('energyBars counts energy crossing the bucket seam', () => {
  const s = at(25, 10)
  const pump = { min: [b(s, 100), b(s + H, 150)], max: [b(s, 140), b(s + H, 180)] }
  const bars = energyBars(s, s + 2 * H, H, pump, { min: [], max: [] })
  expect(bars.map((x) => x.pumpWh)).toEqual([40, 40])
})

test('totalKwh sums both meters and is null with no data', () => {
  expect(totalKwh([{ ts: 0, pumpWh: null, chillerWh: null }])).toBeNull()
  expect(totalKwh([{ ts: 0, pumpWh: 1500, chillerWh: null }, { ts: 1, pumpWh: 500, chillerWh: 2000 }])).toBe(4)
})

test('costBaht rounds to whole baht', () => {
  expect(costBaht(10, 4.2)).toBe(42)
  expect(costBaht(10.3, 4)).toBe(41)
})

test('compareText says less, more or the same', () => {
  expect(compareText(94, 100)).toEqual({ text: 'น้อยลง 6%', level: 'ok' })
  expect(compareText(112, 100)).toEqual({ text: 'มากขึ้น 12%', level: 'warn' })
  expect(compareText(100.5, 100)).toEqual({ text: 'เท่าเดิม', level: 'ok' })
  expect(compareText(null, 100)).toBeNull()
  expect(compareText(5, null)).toBeNull()
  expect(compareText(5, 0)).toBeNull()
})

test('barLabel uses Thai day names for daily bars and clock for hourly', () => {
  expect(barLabel(at(23), 24 * H)).toBe('จ.')
  expect(barLabel(at(24), 24 * H)).toBe('อ.')
  expect(barLabel(at(29), 24 * H)).toBe('อา.')
  expect(barLabel(at(25, 14), H)).toBe('14:00')
})

test('hasGaps sees a hole in a meter that otherwise has data, not a meter that is absent', () => {
  const bar = (pumpWh: number | null, chillerWh: number | null) => ({ ts: 0, pumpWh, chillerWh })
  expect(hasGaps([bar(1, null), bar(2, null)], [bar(3, null)])).toBe(false)
  expect(hasGaps([bar(1, null), bar(null, null)], [bar(3, null)])).toBe(true)
  expect(hasGaps([bar(1, 1)], [bar(1, null)])).toBe(true)
})
