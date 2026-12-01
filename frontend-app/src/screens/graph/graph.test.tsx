import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { clockText } from '@/domain/format'
import { barLabel, rangeWindow } from '@/domain/history'
import type { Bucket } from '@/tb/client'
import { createFakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { lockedSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = new Date(2026, 10, 30, 15, 12, 0).getTime()
const MIN15 = 900_000
const HOUR = 3_600_000

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.useRealTimers()
})

/** buckets from `start`, one per interval; null leaves a hole */
function series(start: number, interval: number, values: Array<number | null>): Bucket[] {
  return values.flatMap((value, k) => (value === null ? [] : [{ ts: start + k * interval, value }]))
}

const START24 = rangeWindow('24h', NOW).start
const N24 = 96

/** a steady reading: `offsets` moves single buckets, `spread` is how far min and max sit from the average */
function steady(key: string, mid: number, spread = 0.2, offsets: Array<number | null> = Array(N24).fill(0)) {
  return {
    [key]: {
      AVG: series(START24, MIN15, offsets.map((v) => (v === null ? null : mid + v))),
      MIN: series(START24, MIN15, offsets.map((v) => (v === null ? null : mid + v - spread))),
      MAX: series(START24, MIN15, offsets.map((v) => (v === null ? null : mid + v + spread))),
    },
  }
}

function pondTb(buckets: Record<string, unknown> = {}) {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  tb.buckets = { d1: buckets } as typeof tb.buckets
  return tb
}

/** cumulative meter: one Wh figure per hour; the min of an hour is where the last one ended */
function meter(start: number, perHour: number[], step = HOUR) {
  const min: Bucket[] = []
  const max: Bucket[] = []
  let total = 1000
  perHour.forEach((wh, k) => {
    min.push({ ts: start + k * step, value: total })
    total += wh
    max.push({ ts: start + k * step, value: total })
  })
  return { MIN: min, MAX: max }
}

function both(a: { MIN: Bucket[]; MAX: Bucket[] }, b: { MIN: Bucket[]; MAX: Bucket[] }) {
  return { MIN: [...a.MIN, ...b.MIN], MAX: [...a.MAX, ...b.MAX] }
}

/** the power screen's hourly window starts on the hour; the 24 h before is as long as this window */
const START_H = Math.floor((NOW - 24 * HOUR) / HOUR) * HOUR
const PREV_H = START_H - (NOW - START_H)

/** this 24 h: pump 100 Wh an hour, chiller 500 (1000 in hour 5); the 24 h before: 100 and 600 */
/** the window is 24 h and a bit, so it has 25 hourly bars: the last, running one has used nothing yet */
function powerBuckets() {
  const chiller = [...Array(24).fill(500), 0] as number[]
  chiller[5] = 1000
  const idle = (wh: number) => [...Array(24).fill(wh), 0] as number[]
  return {
    pump_energy_wh: both(meter(START_H, idle(100)), meter(PREV_H, idle(100))),
    chiller_energy_wh: both(meter(START_H, chiller), meter(PREV_H, idle(600))),
  }
}

test('water graph asks for average, min and max with the range bucket', async () => {
  const tb = pondTb(steady('pt100_temp_c', 26))
  renderApp(tb, '/graph')
  await waitFor(() => expect(new Set(tb.aggCalls.map((c) => c.agg))).toEqual(new Set(['AVG', 'MIN', 'MAX'])))
  for (const c of tb.aggCalls) {
    expect(c.intervalMs).toBe(MIN15)
    expect(c.startTs).toBe(START24)
    expect(c.endTs).toBe(NOW)
    expect(c.keys).toEqual(expect.arrayContaining(['pt100_temp_c', 'water_temp_c', 'water_ph']))
  }
})

test('water graph uses the PT100 when it has data and the pH head otherwise', async () => {
  const first = renderApp(pondTb({ ...steady('pt100_temp_c', 26), ...steady('water_temp_c', 22) }), '/graph')
  const warm = await screen.findByRole('region', { name: 'อุณหภูมิน้ำ' })
  await within(warm).findByText('25.8°')
  expect(within(warm).getByText('26.0°')).toBeInTheDocument()
  expect(within(warm).queryByText('22.0°')).toBeNull()
  first.unmount()

  renderApp(pondTb(steady('water_temp_c', 22)), '/graph')
  const other = await screen.findByRole('region', { name: 'อุณหภูมิน้ำ' })
  await within(other).findByText('22.0°')
})

test('a range with no spans says normal all through', async () => {
  renderApp(pondTb({ ...steady('pt100_temp_c', 26), ...steady('water_ph', 7.6, 0.1) }), '/graph')
  expect(await screen.findAllByText(phrase('ปกติตลอด 24 ชม.'))).toHaveLength(2)
  expect(screen.getByText(phrase('24 ชม. นี้ไม่มีช่วงไหนออกนอกช่วงปกติ'))).toBeInTheDocument()
})

test('spans are listed with their worst value and times', async () => {
  const offsets = Array(N24).fill(0) as number[]
  offsets[10] = 2.5
  offsets[11] = 3.1
  renderApp(pondTb(steady('pt100_temp_c', 26, 0.2, offsets)), '/graph')
  const from = START24 + 10 * MIN15
  const to = START24 + 12 * MIN15
  expect(await screen.findByText(phrase('สูงกว่าปกติ · 29.3°'))).toBeInTheDocument()
  expect(screen.getByText(phrase(`${clockText(from)} – ${clockText(to)}`))).toBeInTheDocument()
  expect(screen.getByText(phrase('ออกนอกช่วง 1 ครั้ง'))).toBeInTheDocument()
  expect(screen.queryByText(/นี้ไม่มีช่วงไหนออกนอกช่วงปกติ/)).toBeNull()
})

test('graph with a gap draws a dashed line', async () => {
  const offsets = Array.from({ length: N24 }, (_, k) => (k >= 40 && k < 60 ? null : 0))
  const { container } = renderApp(pondTb(steady('pt100_temp_c', 26, 0.2, offsets)), '/graph')
  await waitFor(() => expect(container.querySelector('[data-gap]')).not.toBeNull())
  expect((container.querySelector('[data-gap]') as SVGElement).getAttribute('style')).toMatch(/stroke-dasharray/)
  expect(container.querySelectorAll('[data-line]').length).toBeGreaterThanOrEqual(2)
})

test('a card with no data in the range says so, not normal', async () => {
  renderApp(pondTb(steady('pt100_temp_c', 26)), '/graph')
  const ph = await screen.findByRole('region', { name: 'ค่า pH' })
  expect(await within(ph).findByText(phrase('ยังไม่มีข้อมูลช่วงนี้'))).toBeInTheDocument()
  expect(within(ph).queryByText(/ปกติตลอด/)).toBeNull()
  expect(within(ph).getAllByText('–')).toHaveLength(3)
})

test('power graph shows kWh, cost from the unit price and the comparison', async () => {
  const tb = pondTb(powerBuckets())
  tb.settings = { fishpump: { unitPrice: 4 } }
  renderApp(tb, '/graph/power')
  // pump 2.4 kWh + chiller 12.5 kWh
  expect(await screen.findByText('14.9')).toBeInTheDocument()
  expect(screen.getByText(phrase('ไฟที่ใช้ 24 ชม.'))).toBeInTheDocument()
  await waitFor(() => expect(screen.getByText('60')).toBeInTheDocument())
  expect(screen.getByText(phrase(/^ค่าไฟคิดจาก 4\.00 บาทต่อหน่วย แก้ได้ที่ ตั้งค่า › ค่าไฟต่อหน่วย/))).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'ไฟที่ใช้รายชั่วโมง' })).toBeInTheDocument()
  expect(screen.getByText(phrase('Chiller 12.5 kWh'))).toBeInTheDocument()
  expect(screen.getByText(phrase('ปั๊มน้ำ 2.4 kWh'))).toBeInTheDocument()
  expect(screen.getByText('ใช้มากที่สุด').closest('.kv')).toHaveTextContent(`${barLabel(START_H + 5 * HOUR, HOUR)} 1.1 kWh`)
  expect(screen.getByText('ใช้น้อยที่สุด').closest('.kv')).toHaveTextContent(`${barLabel(START_H + 24 * HOUR, HOUR)} 0.0 kWh`)
  // the 24 h before: 24 * (100 + 600) = 16.8 kWh, now 14.9
  expect(screen.getByText(phrase('เทียบ 24 ชม. ก่อน')).closest('.kv')).toHaveTextContent('น้อยลง 11%')
  const calls = tb.aggCalls.filter((c) => c.keys.includes('pump_energy_wh'))
  expect(calls.map((c) => c.startTs).sort()).toEqual([PREV_H, PREV_H, START_H, START_H])
  expect(calls.every((c) => c.intervalMs === HOUR && (c.agg === 'MIN' || c.agg === 'MAX'))).toBe(true)
})

test('a missing hour says the data is incomplete and drops the comparison', async () => {
  const b = powerBuckets()
  // no pump reading for hour 10 of this window
  const drop = (list: Bucket[]) => list.filter((x) => x.ts !== START_H + 10 * HOUR)
  const tb = pondTb({ ...b, pump_energy_wh: { MIN: drop(b.pump_energy_wh.MIN), MAX: drop(b.pump_energy_wh.MAX) } })
  renderApp(tb, '/graph/power')
  expect(await screen.findByText(phrase('ข้อมูลไม่ครบบางช่วง'))).toBeInTheDocument()
  expect(screen.queryByText(phrase('เทียบ 24 ชม. ก่อน'))).toBeNull()
})

test('a missing hour in the stretch before drops the comparison too', async () => {
  const b = powerBuckets()
  const drop = (list: Bucket[]) => list.filter((x) => x.ts !== PREV_H + 3 * HOUR)
  const tb = pondTb({ ...b, chiller_energy_wh: { MIN: drop(b.chiller_energy_wh.MIN), MAX: drop(b.chiller_energy_wh.MAX) } })
  renderApp(tb, '/graph/power')
  expect(await screen.findByText(phrase('ข้อมูลไม่ครบบางช่วง'))).toBeInTheDocument()
  expect(screen.queryByText(phrase('เทียบ 24 ชม. ก่อน'))).toBeNull()
})

test('complete data shows no incomplete note', async () => {
  renderApp(pondTb(powerBuckets()), '/graph/power')
  await screen.findByText(phrase('เทียบ 24 ชม. ก่อน'))
  expect(screen.queryByText(phrase('ข้อมูลไม่ครบบางช่วง'))).toBeNull()
})

test('hourly bars start on the whole hour', async () => {
  const { container } = renderApp(pondTb(powerBuckets()), '/graph/power')
  await screen.findByRole('heading', { name: 'ไฟที่ใช้รายชั่วโมง' })
  const marks = [...container.querySelectorAll('.axis span')].map((m) => m.textContent)
  expect(marks[0]).toBe('15:00')
  expect(marks.every((m) => m!.endsWith(':00'))).toBe(true)
})

test('the 7 day comparison uses a window as long as the range', async () => {
  const { start, end } = rangeWindow('7d', NOW)
  const prevStart = start - (end - start)
  const DAY = 24 * HOUR
  const day = Array(7).fill(1000) as number[]
  const tb = pondTb({
    pump_energy_wh: both(meter(start, day, DAY), meter(prevStart, day, DAY)),
    chiller_energy_wh: both(meter(start, day, DAY), meter(prevStart, day, DAY)),
  })
  renderApp(tb, '/graph/power')
  await userEvent.click(await screen.findByRole('radio', { name: '7 วัน' }))
  expect((await screen.findByText(phrase('เทียบ 7 วัน ก่อน'))).closest('.kv')).toHaveTextContent('เท่าเดิม')
  expect(tb.aggCalls.some((c) => c.startTs === prevStart && c.endTs === start)).toBe(true)
})

test('power graph with no meter data says so instead of zero', async () => {
  const { container } = renderApp(pondTb({}), '/graph/power')
  expect(await screen.findByText(phrase('ยังไม่มีข้อมูลไฟฟ้าช่วงนี้ ตรวจว่ามิเตอร์ไฟต่ออยู่'))).toBeInTheDocument()
  expect(container.textContent).not.toMatch(/0\.0/)
  expect(screen.queryByText('kWh')).toBeNull()
})

test('a load error is not shown as no data', async () => {
  const tb = pondTb({})
  tb.aggHistory = async () => {
    throw new Error('offline')
  }
  renderApp(tb, '/graph')
  expect(await screen.findByRole('heading', { name: 'โหลดกราฟไม่สำเร็จ' })).toBeInTheDocument()
  expect(screen.queryByText(/ยังไม่มีข้อมูล/)).toBeNull()
  expect(screen.queryByText(/ปกติตลอด/)).toBeNull()
})

test('a slow load says it is loading', async () => {
  const tb = pondTb({})
  tb.aggHistory = () => new Promise(() => {})
  renderApp(tb, '/graph')
  expect(await screen.findByText('กำลังโหลดกราฟ…')).toBeInTheDocument()
})

test('choosing a range is kept while the app is open', async () => {
  renderApp(pondTb(steady('pt100_temp_c', 26)), '/graph')
  const chips = await screen.findByRole('radiogroup', { name: 'ช่วงเวลา' })
  expect(within(chips).getAllByRole('radio').map((r) => r.textContent)).toEqual(['6 ชม.', '24 ชม.', '7 วัน'])
  expect(within(chips).getByRole('radio', { name: '24 ชม.' })).toHaveAttribute('aria-checked', 'true')
  await userEvent.click(within(chips).getByRole('radio', { name: '7 วัน' }))
  expect(sessionStorage.getItem('fp.range')).toBe('7d')
  await userEvent.click(screen.getByRole('tab', { name: 'ไฟฟ้า' }))
  const again = await screen.findByRole('radiogroup', { name: 'ช่วงเวลา' })
  expect(within(again).getByRole('radio', { name: '7 วัน' })).toHaveAttribute('aria-checked', 'true')
  expect(await screen.findByRole('tab', { name: 'ไฟฟ้า', selected: true })).toBeInTheDocument()
})

const TWO_PONDS = [{ id: 'd1', name: 'a', label: 'บ่อหน้าบ้าน' }, { id: 'd2', name: 'b', label: 'บ่อหลังบ้าน' }]

test('with two ponds the name opens the switcher and the graph follows the choice', async () => {
  const tb = createFakeTb({ ponds: TWO_PONDS, snapshots: { d1: okSnapshot(NOW), d2: okSnapshot(NOW) } })
  renderApp(tb, '/graph')
  await userEvent.click(await screen.findByRole('button', { name: /บ่อหน้าบ้าน.*เลือกบ่อ/ }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('link', { name: /บ่อหลังบ้าน/ }))
  await waitFor(() => expect(tb.aggCalls.some((c) => c.deviceId === 'd2')).toBe(true))
  expect(screen.getByRole('heading', { name: 'กราฟ' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /บ่อหลังบ้าน.*เลือกบ่อ/ })).toBeInTheDocument()
})

test('a pond in danger is the one shown', async () => {
  const tb = createFakeTb({ ponds: TWO_PONDS, snapshots: { d1: okSnapshot(NOW), d2: lockedSnapshot(NOW) } })
  renderApp(tb, '/graph')
  await waitFor(() => expect(tb.aggCalls.length).toBeGreaterThan(0))
  expect(tb.aggCalls.every((c) => c.deviceId === 'd2')).toBe(true)
})

test('graph screens have no axe violations at 360 px', async () => {
  const tb = pondTb({ ...steady('pt100_temp_c', 26), ...steady('water_ph', 7.6, 0.1), ...powerBuckets() })
  const first = renderApp(tb, '/graph')
  await screen.findAllByText(phrase('ปกติตลอด 24 ชม.'))
  expect(await axe(first.container)).toHaveNoViolations()
  first.unmount()
  const second = renderApp(tb, '/graph/power')
  await screen.findByText(phrase('ไฟที่ใช้ 24 ชม.'))
  expect(await axe(second.container)).toHaveNoViolations()
})
