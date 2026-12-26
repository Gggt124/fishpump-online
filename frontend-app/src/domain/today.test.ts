import { energyTodayWh, energyUsedWh, onSeconds, startOfToday, transitions } from './today'

const at = (h: number, m = 0) => new Date(2026, 10, 25, h, m).getTime()

test('startOfToday is local midnight', () => {
  expect(startOfToday(at(15, 12))).toBe(at(0, 0))
})

test('onSeconds sums the true spans inside the window', () => {
  const pts = [
    { ts: at(1), value: true }, { ts: at(2), value: false },
    { ts: at(3), value: true }, { ts: at(3, 30), value: false },
  ]
  expect(onSeconds(pts, at(0), at(4))).toBe(90 * 60)
})

test('onSeconds counts a span that started before the window from the window start', () => {
  const pts = [{ ts: at(0) - 3_600_000, value: true }, { ts: at(1), value: false }]
  expect(onSeconds(pts, at(0), at(4))).toBe(60 * 60)
})

test('onSeconds runs an open span to the end of the window', () => {
  expect(onSeconds([{ ts: at(3), value: true }], at(0), at(4))).toBe(60 * 60)
})

test('onSeconds ignores values that are not booleans', () => {
  expect(onSeconds([{ ts: at(1), value: 'x' }, { ts: at(2), value: false }], at(0), at(4))).toBe(0)
})

test('energyUsedWh ignores a reset to zero', () => {
  const pts = [100, 150, 0, 20].map((v, i) => ({ ts: i, value: v }))
  expect(energyUsedWh(pts)).toBe(70)
})

test('energyUsedWh is null with fewer than two points', () => {
  expect(energyUsedWh([])).toBeNull()
  expect(energyUsedWh([{ ts: 1, value: 5 }])).toBeNull()
})

test('transitions keeps only changes', () => {
  const pts = [true, true, false, false, true].map((v, i) => ({ ts: i, value: v }))
  expect(transitions(pts)).toEqual([{ ts: 2, on: false }, { ts: 4, on: true }])
})

test('energyTodayWh measures from the last reading just before midnight', () => {
  const mid = at(0, 0)
  const pts = [{ ts: mid - 60_000, value: 1000 }, { ts: mid + 30_000, value: 1100 }, { ts: mid + 90_000, value: 1150 }]
  expect(energyTodayWh(pts, mid)).toBe(150)
})

test('energyTodayWh ignores a baseline that is too old to belong to midnight', () => {
  const mid = at(0, 0)
  const pts = [{ ts: mid - 3_600_000, value: 1000 }, { ts: mid + 30_000, value: 1100 }, { ts: mid + 90_000, value: 1150 }]
  expect(energyTodayWh(pts, mid)).toBe(50)
})

test('energyTodayWh is null with one reading today and no baseline', () => {
  const mid = at(0, 0)
  expect(energyTodayWh([{ ts: mid + 1, value: 5 }], mid)).toBeNull()
})
