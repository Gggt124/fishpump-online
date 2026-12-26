import {
  barLabel,
  bucketEnergyWh,
  compareText,
  costBaht,
  energyBars,
  monthToDateEnergy,
  rangeEnergySummary,
  startOfLocalMonth,
  todayEnergy,
  totalKwh,
} from './energy'

const H = 3_600_000
const D = 24 * H
const dec = (day: number, hour = 0, min = 0) => new Date(2026, 11, day, hour, min).getTime()
const b = (ts: number, value: number) => ({ ts, value })

describe('startOfLocalMonth', () => {
  test('returns local 1st day of month at 00:00:00.000', () => {
    const ts = new Date(2026, 11, 14, 15, 42, 33, 500).getTime()
    const expected = new Date(2026, 11, 1, 0, 0, 0, 0).getTime()
    expect(startOfLocalMonth(ts)).toBe(expected)
  })

  test('works when ts is already the 1st of the month', () => {
    const expected = new Date(2026, 0, 1, 0, 0, 0, 0).getTime()
    expect(startOfLocalMonth(expected)).toBe(expected)
  })
})

describe('todayEnergy', () => {
  const now = dec(14, 15, 30)
  const dayStart = dec(14, 0, 0)

  test('computes (max - min) / 1000 across pump and chiller for today', () => {
    const res = todayEnergy(
      { pump: [b(dayStart, 1000)], chiller: [b(dayStart, 2000)] },
      { pump: [b(dayStart, 3500)], chiller: [b(dayStart, 6500)] },
      { now },
    )
    expect(res).toEqual({ kwh: 7, partial: false })
  })

  test('ignores buckets from previous days and clamps negative max - min (reset) to 0', () => {
    const yesterday = dec(13, 0, 0)
    const res = todayEnergy(
      {
        pump: [b(yesterday, 500), b(dayStart, 1200)],
        chiller: [b(dayStart, 5000)],
      },
      {
        pump: [b(yesterday, 9999), b(dayStart, 1800)],
        chiller: [b(dayStart, 300)],
      },
      { now },
    )
    expect(res).toEqual({ kwh: 0.6, partial: false })
  })

  test('returns partial: true when one meter is missing', () => {
    const res = todayEnergy(
      { pump: [b(dayStart, 1000)] },
      { pump: [b(dayStart, 3200)] },
      { now },
    )
    expect(res).toEqual({ kwh: 2.2, partial: true })
  })

  test('returns partial: true when pumpMeterFault or chillerMeterFault is set', () => {
    const res = todayEnergy(
      { pump: [b(dayStart, 1000)], chiller: [b(dayStart, 2000)] },
      { pump: [b(dayStart, 2000)], chiller: [b(dayStart, 4000)] },
      { now, chillerMeterFault: true },
    )
    expect(res).toEqual({ kwh: 3, partial: true })

    const res2 = todayEnergy(
      { chiller: [b(dayStart, 2000)] },
      { chiller: [b(dayStart, 4000)] },
      { now, pumpMeterFault: true },
    )
    expect(res2).toEqual({ kwh: 2, partial: true })
  })

  test('returns { kwh: null, partial: false } when no meter has data', () => {
    expect(todayEnergy({}, {}, { now })).toEqual({ kwh: null, partial: false })
    expect(todayEnergy({}, {}, { now, pumpMeterFault: true })).toEqual({ kwh: null, partial: false })
  })
})

describe('monthToDateEnergy', () => {
  const now = dec(5, 14, 0)

  test('sums daily max - min across every day from startOfLocalMonth(now) through today', () => {
    const days = [1, 2, 3, 4, 5].map((d) => dec(d))
    const res = monthToDateEnergy(
      {
        pump: days.map((ts, i) => b(ts, i * 1000)),
        chiller: days.map((ts, i) => b(ts, i * 2000)),
      },
      {
        pump: days.map((ts, i) => b(ts, i * 1000 + 500)),
        chiller: days.map((ts, i) => b(ts, i * 2000 + 1500)),
      },
      { now },
    )
    // 5 days * (500 + 1500) Wh = 10_000 Wh = 10 kWh
    expect(res).toEqual({ kwh: 10, partial: false })
  })

  test('clamps negative daily max - min to 0 and ignores days outside current month', () => {
    const prevMonth = new Date(2026, 10, 30).getTime()
    const days = [1, 2, 3, 4, 5].map((d) => dec(d))
    const res = monthToDateEnergy(
      {
        pump: [b(prevMonth, 0), b(days[0], 1000), b(days[1], 500), b(days[2], 100), b(days[3], 200), b(days[4], 300)],
        chiller: days.map((ts) => b(ts, 0)),
      },
      {
        pump: [b(prevMonth, 9000), b(days[0], 1500), b(days[1], 100), b(days[2], 600), b(days[3], 700), b(days[4], 800)],
        chiller: days.map((ts) => b(ts, 1000)),
      },
      { now },
    )
    // pump: 500 + 0 + 500 + 500 + 500 = 2000 Wh; chiller: 5 * 1000 = 5000 Wh -> 7 kWh
    expect(res).toEqual({ kwh: 7, partial: false })
  })

  test('returns partial: true when a middle day is missing or a single meter faults', () => {
    const present = [1, 2, 4, 5].map((d) => dec(d))
    const allDays = [1, 2, 3, 4, 5].map((d) => dec(d))
    const missingMiddle = monthToDateEnergy(
      {
        pump: present.map((ts) => b(ts, 100)),
        chiller: allDays.map((ts) => b(ts, 200)),
      },
      {
        pump: present.map((ts) => b(ts, 600)),
        chiller: allDays.map((ts) => b(ts, 700)),
      },
      { now },
    )
    // pump: 4 * 500 = 2000; chiller: 5 * 500 = 2500 -> 4.5 kWh
    expect(missingMiddle).toEqual({ kwh: 4.5, partial: true })

    const singleFault = monthToDateEnergy(
      {
        pump: allDays.map((ts) => b(ts, 100)),
        chiller: allDays.map((ts) => b(ts, 200)),
      },
      {
        pump: allDays.map((ts) => b(ts, 600)),
        chiller: allDays.map((ts) => b(ts, 700)),
      },
      { now, pumpMeterFault: true },
    )
    expect(singleFault).toEqual({ kwh: 5, partial: true })
  })

  test('returns { kwh: null, partial: false } when no readings exist', () => {
    expect(monthToDateEnergy({}, {}, { now })).toEqual({ kwh: null, partial: false })
  })
})

describe('energyBars, totals, cost, compareText, and rangeEnergySummary', () => {
  test('supports 24h (24 hourly bars), 7d (7 daily bars), and 30d (30 daily bars)', () => {
    const s24 = dec(14, 0)
    const pump24 = {
      min: Array.from({ length: 24 }, (_, i) => b(s24 + i * H, i * 100)),
      max: Array.from({ length: 24 }, (_, i) => b(s24 + i * H, (i + 1) * 100)),
    }
    const bars24 = energyBars(s24, s24 + 24 * H, H, pump24, { min: [], max: [] })
    expect(bars24).toHaveLength(24)
    expect(totalKwh(bars24)).toBe(2.4)

    const s7 = dec(8)
    const pump7 = {
      min: Array.from({ length: 7 }, (_, i) => b(s7 + i * D, i * 1000)),
      max: Array.from({ length: 7 }, (_, i) => b(s7 + i * D, (i + 1) * 1000)),
    }
    const bars7 = energyBars(s7, s7 + 7 * D, D, pump7, { min: [], max: [] })
    expect(bars7).toHaveLength(7)
    expect(totalKwh(bars7)).toBe(7)

    const s30 = new Date(2026, 10, 15).getTime()
    const pump30 = {
      min: Array.from({ length: 30 }, (_, i) => b(s30 + i * D, i * 500)),
      max: Array.from({ length: 30 }, (_, i) => b(s30 + i * D, (i + 1) * 500)),
    }
    const chiller30 = {
      min: Array.from({ length: 30 }, (_, i) => b(s30 + i * D, i * 1000)),
      max: Array.from({ length: 30 }, (_, i) => b(s30 + i * D, (i + 1) * 1000)),
    }
    const bars30 = energyBars(s30, s30 + 30 * D, D, pump30, chiller30)
    expect(bars30).toHaveLength(30)
    expect(totalKwh(bars30)).toBe(45)
  })

  test('bucketEnergyWh, costBaht, compareText match expected energy math', () => {
    expect(bucketEnergyWh(1000, 1020, 1100, H)).toBe(100)
    expect(bucketEnergyWh(1100, 0, 30, H)).toBe(30)
    expect(bucketEnergyWh(null, 300, 200, H)).toBe(0)
    expect(costBaht(12.4, 5)).toBe(62)
    expect(compareText(90, 100)).toEqual({ text: 'น้อยลง 10%', level: 'ok' })
    expect(compareText(120, 100)).toEqual({ text: 'มากขึ้น 20%', level: 'warn' })
  })

  test('rangeEnergySummary computes pumpKwh, chillerKwh, totalKwh, costBaht, and compare vs prior window', () => {
    const current = [
      { ts: 0, pumpWh: 2000, chillerWh: 4000 },
      { ts: D, pumpWh: 3000, chillerWh: 3000 },
    ]
    const before = [
      { ts: -2 * D, pumpWh: 1500, chillerWh: 3500 },
      { ts: -D, pumpWh: 2500, chillerWh: 2500 },
    ]
    expect(rangeEnergySummary(current, before, 5)).toEqual({
      pumpKwh: 5,
      chillerKwh: 7,
      totalKwh: 12,
      costBaht: 60,
      compare: { text: 'มากขึ้น 20%', level: 'warn' },
      incompleteBefore: false,
      hasGaps: false,
    })
  })

  test('rangeEnergySummary sets incompleteBefore when previous window has no data', () => {
    const current = [
      { ts: 0, pumpWh: 2000, chillerWh: 4000 },
      { ts: D, pumpWh: 3000, chillerWh: 3000 },
    ]
    const emptyBefore = [
      { ts: -2 * D, pumpWh: null, chillerWh: null },
      { ts: -D, pumpWh: null, chillerWh: null },
    ]
    expect(rangeEnergySummary(current, emptyBefore, 4.5)).toEqual({
      pumpKwh: 5,
      chillerKwh: 7,
      totalKwh: 12,
      costBaht: 54,
      compare: null,
      incompleteBefore: true,
      hasGaps: true,
    })
  })
})

describe('barLabel', () => {
  test('formats 24h as clock time, 7d as Thai weekday, and 30d as d/M', () => {
    const sample = dec(14, 8, 0) // Monday Dec 14, 2026 08:00
    expect(barLabel(sample, H, '24h')).toBe('08:00')
    expect(barLabel(sample, D, '7d')).toBe('จ.')
    expect(barLabel(sample, D, '30d')).toBe('14/12')
    expect(barLabel(dec(1, 0, 0), D, '30d')).toBe('1/12')
  })

  test('keeps backward-compatible defaults when rangeId is omitted', () => {
    expect(barLabel(dec(13, 0, 0), D)).toBe('อา.')
    expect(barLabel(dec(14, 0, 0), D)).toBe('จ.')
    expect(barLabel(dec(14, 8, 0), H)).toBe('08:00')
  })
})
