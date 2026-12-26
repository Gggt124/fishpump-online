import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { clockText } from '@/domain/format'
import { barLabel, rangeWindow } from '@/domain/history'
import { lastPond, rememberPond } from '@/pond/usePonds'
import type { Bucket } from '@/tb/client'
import { createFakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { lockedSnapshot, okSnapshot } from '@/test/snapshots'
import { resolveKind, saveKind, savedKind } from './graphHelpers'

const NOW = new Date(2026, 10, 30, 15, 12, 0).getTime()
const MIN5 = 5 * 60_000
const HOUR = 3_600_000
const DAY = 24 * HOUR

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  sessionStorage.clear()
  localStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
})

/** buckets from `start`, one per interval; null leaves a hole */
function series(start: number, interval: number, values: Array<number | null>): Bucket[] {
  return values.flatMap((value, k) => (value === null ? [] : [{ ts: start + k * interval, value }]))
}

const START24 = rangeWindow('24h', NOW).start
const N24 = 288

/** a steady reading: `offsets` moves single buckets, `spread` is how far min and max sit from the average */
function steady(key: string, mid: number, spread = 0.2, offsets: Array<number | null> = Array(N24).fill(0)) {
  return {
    [key]: {
      AVG: series(START24, MIN5, offsets.map((v) => (v === null ? null : mid + v))),
      MIN: series(START24, MIN5, offsets.map((v) => (v === null ? null : mid + v - spread))),
      MAX: series(START24, MIN5, offsets.map((v) => (v === null ? null : mid + v + spread))),
    },
  }
}

function pondTb(buckets: Record<string, unknown> = {}, histories: Record<string, unknown> = {}) {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW) } })
  tb.buckets = { d1: buckets } as typeof tb.buckets
  tb.histories = { d1: histories } as typeof tb.histories
  return tb
}

/** cumulative meter: one Wh figure per bucket; the min of a bucket is where the last one ended */
function meter(start: number, perBucket: number[], step = HOUR) {
  const min: Bucket[] = []
  const max: Bucket[] = []
  let total = 1000
  perBucket.forEach((wh, k) => {
    min.push({ ts: start + k * step, value: total })
    total += wh
    max.push({ ts: start + k * step, value: total })
  })
  return { MIN: min, MAX: max }
}

function both(a: { MIN: Bucket[]; MAX: Bucket[] }, b: { MIN: Bucket[]; MAX: Bucket[] }) {
  return { MIN: [...a.MIN, ...b.MIN], MAX: [...a.MAX, ...b.MAX] }
}

const START_P24 = rangeWindow('24h', NOW).start
const PREV_P24 = START_P24 - 24 * HOUR

/** this 24 h: pump 100 Wh an hour (2.4 kWh), chiller 500 (1000 in hour 5, total 12.5 kWh); prior 24 h: 100 + 600 (16.8 kWh) */
function powerEnergyOnlyBuckets() {
  const chiller = Array(24).fill(500) as number[]
  chiller[5] = 1000
  const idle = (wh: number) => Array(24).fill(wh) as number[]
  return {
    pump_energy_wh: both(meter(START_P24, idle(100)), meter(PREV_P24, idle(100))),
    chiller_energy_wh: both(meter(START_P24, chiller), meter(PREV_P24, idle(600))),
  }
}

const PEAK_POWER_TS = START_P24 + 5 * HOUR

function powerBuckets() {
  const pumpW = Array.from({ length: N24 }, (_, k) => ({
    ts: START_P24 + k * MIN5,
    value: START_P24 + k * MIN5 === PEAK_POWER_TS ? 180 : 100,
  }))
  const chillerW = Array.from({ length: N24 }, (_, k) => ({
    ts: START_P24 + k * MIN5,
    value: START_P24 + k * MIN5 === PEAK_POWER_TS ? 1020 : 500,
  }))
  return {
    ...powerEnergyOnlyBuckets(),
    pump_power_w: { AVG: pumpW },
    chiller_power_w: { AVG: chillerW },
  }
}

function runs24History() {
  return {
    relay1_on: [
      { ts: START24 - HOUR, value: true },
      { ts: START24 + 3 * HOUR, value: false },
    ],
    cooling_on: [
      { ts: START24 + HOUR, value: true },
      { ts: START24 + 2 * HOUR, value: false },
    ],
    wash_phase: [
      { ts: START24 + 4 * HOUR, value: 'ON' },
      { ts: START24 + 4 * HOUR + 180_000, value: 'OFF' },
    ],
  }
}

describe('/graph phone F layout', () => {
  test('renders F PageFrame with metric and range Segmented pickers defaulted to temp/24h, LineChart table, full-screen link, and 24h runs', async () => {
    const offsets = Array(N24).fill(0) as number[]
    offsets[4] = -0.7
    offsets[20] = 0.9
    const tb = pondTb(steady('pt100_temp_c', 26, 0.2, offsets), runs24History())
    const { container } = renderApp(tb, '/graph')

    expect(await screen.findByRole('radiogroup', { name: 'เลือกค่าที่ดู' })).toBeInTheDocument()
    expect(container.querySelector('.f')).not.toBeNull()
    expect(container.querySelector('.ph')).toBeNull()

    const metricGroup = screen.getByRole('radiogroup', { name: 'เลือกค่าที่ดู' })
    expect(within(metricGroup).getAllByRole('radio').map((r) => r.textContent)).toEqual(['อุณหภูมิ', 'pH', 'ไฟฟ้า'])
    expect(within(metricGroup).getByRole('radio', { name: 'อุณหภูมิ' })).toHaveAttribute('aria-checked', 'true')

    const rangeGroup = screen.getByRole('radiogroup', { name: 'ช่วงเวลา' })
    expect(within(rangeGroup).getAllByRole('radio').map((r) => r.textContent)).toEqual(['24 ชม.', '7 วัน', '30 วัน'])
    expect(within(rangeGroup).getByRole('radio', { name: '24 ชม.' })).toHaveAttribute('aria-checked', 'true')

    const fullLink = await screen.findByRole('link', { name: /เต็มจอ/ })
    expect(fullLink).toHaveAttribute('href', '/graph/full?k=temp&r=24h')

    await waitFor(() => expect(container.querySelector('.lc .lc-plot')).not.toBeNull())
    expect(container.querySelector('details.lc-tbl')).not.toBeNull()
    expect(screen.getAllByText(/°C/).length).toBeGreaterThanOrEqual(1)
    const statsList = container.querySelector('dl.wsum') as HTMLElement
    expect(statsList).not.toBeNull()
    expect(await within(statsList).findByText('25.1°')).toBeInTheDocument()
    expect(within(statsList).getByText('26.0°')).toBeInTheDocument()
    expect(within(statsList).getByText('27.1°')).toBeInTheDocument()
    expect(within(statsList).getByText(clockText(START24 + 4 * MIN5))).toBeInTheDocument()
    expect(within(statsList).getByText(clockText(START24 + 20 * MIN5))).toBeInTheDocument()
    expect(screen.getByText(phrase('24 ชม. นี้ไม่มีช่วงไหนออกนอกช่วงปกติ'))).toBeInTheDocument()

    // 24h runs summary
    expect(screen.getByText('เครื่องทำงานช่วงนี้')).toBeInTheDocument()
    expect(screen.getByText('ปั๊มน้ำ')).toBeInTheDocument()
    expect(screen.getByText('3 ชม.')).toBeInTheDocument()
    expect(screen.getByText('ชิลเลอร์')).toBeInTheDocument()
    expect(screen.getByText('1 ชม.')).toBeInTheDocument()
    expect(screen.getByText('ล้างกรอง')).toBeInTheDocument()
    expect(screen.getByText('1 ครั้ง')).toBeInTheDocument()
  })

  test('uses PT100 when available in snapshot and falls back to water_temp_c when PT100 is absent', async () => {
    const first = renderApp(
      pondTb({ ...steady('pt100_temp_c', 26), ...steady('water_temp_c', 22) }),
      '/graph',
    )
    await screen.findByText('25.8°')
    expect(screen.queryByText('22.0°')).toBeNull()
    first.unmount()

    const tbNoPt100 = createFakeTb({
      snapshots: { d1: okSnapshot(NOW, { pt100_temp_c: null }) },
    })
    tbNoPt100.buckets = { d1: steady('water_temp_c', 22) } as typeof tbNoPt100.buckets
    renderApp(tbNoPt100, '/graph')
    expect(await screen.findByText('22.0°')).toBeInTheDocument()
  })

  test('lists out-of-range spans with worst value and time, and breaks line across gaps', async () => {
    const offsets = Array.from({ length: N24 }, (_, k) => (k >= 80 && k < 100 ? null : 0)) as Array<number | null>
    offsets[10] = 2.5
    offsets[11] = 3.1
    const tb = pondTb(steady('pt100_temp_c', 26, 0.2, offsets))
    const { container } = renderApp(tb, '/graph')

    const from = START24 + 10 * MIN5
    const to = START24 + 12 * MIN5
    expect(await screen.findByText(phrase('สูงกว่าปกติ · 29.3°'))).toBeInTheDocument()
    expect(screen.getByText(phrase(`${clockText(from)} – ${clockText(to)}`))).toBeInTheDocument()
    const outCard = screen.getByRole('group', { name: 'ช่วงที่ออกนอกปกติ' })
    expect(within(outCard).getByText(phrase('ออกนอกช่วง 1 ครั้ง'))).toBeInTheDocument()
    await waitFor(() => expect(container.querySelectorAll('.lc-line').length).toBeGreaterThanOrEqual(2))
  })

  test('switching metric to pH updates URL search params, queries water_ph, and renders pH unit', async () => {
    const tb = pondTb({ ...steady('pt100_temp_c', 26), ...steady('water_ph', 7.6, 0.1) })
    const { router } = renderApp(tb, '/graph')

    await userEvent.click(await screen.findByRole('radio', { name: 'pH' }))
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/graph?k=ph&r=24h')
    await waitFor(() => expect(tb.aggCalls.some((c) => c.keys.includes('water_ph'))).toBe(true))
    const statsList = await waitFor(() => {
      const dl = document.querySelector('dl.wsum')
      if (!dl) throw new Error('missing wsum')
      return dl as HTMLElement
    })
    expect(within(statsList).getByText('7.5')).toBeInTheDocument()
    expect(within(statsList).getByText('7.7')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /เต็มจอ/ })).toHaveAttribute('href', '/graph/full?k=ph&r=24h')
  })

  test('switching metric to ไฟฟ้า updates URL and displays dual-line Watt LineChart, kWh, peak W, and comparison without baht', async () => {
    const tb = pondTb(powerBuckets(), runs24History())
    tb.settings = { fishpump: { unitPrice: 4 } }
    const { container, router } = renderApp(tb, '/graph')

    await userEvent.click(await screen.findByRole('radio', { name: 'ไฟฟ้า' }))
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/graph?k=power&r=24h')

    await waitFor(() => expect(container.querySelector('.lc .lc-line.p1')).not.toBeNull())
    expect(container.querySelector('.lc .lc-line.p2')).not.toBeNull()
    expect(container.querySelector('details.lc-tbl')).not.toBeNull()
    expect(screen.getAllByText(/ปั๊มน้ำ \(W\)/).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText(/ชิลเลอร์ \(W\)/).length).toBeGreaterThanOrEqual(1)

    // pump 2.4 kWh + chiller 12.5 kWh = 14.9 kWh (cost hidden while powerCost is archived)
    expect(await screen.findAllByText('14.9 kWh')).not.toHaveLength(0)
    expect(screen.queryByText(/บาท/)).toBeNull()
    expect(screen.queryByText('ค่าไฟช่วงนี้ประมาณ')).toBeNull()
    expect(screen.getAllByText(/12\.5 kWh/).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText(/2\.4 kWh/).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('รวมทั้งหมด')).toBeInTheDocument()
    expect(screen.getByText('กำลังไฟสูงสุด')).toBeInTheDocument()
    expect(screen.getByText(`${clockText(PEAK_POWER_TS)} · 1200 W`)).toBeInTheDocument()
    // prior 24h: 24 * (100 + 600) = 16.8 kWh vs 14.9 -> น้อยลง 11%
    expect(screen.getByText(phrase('เทียบ 24 ชม. ก่อน'))).toBeInTheDocument()
    expect(screen.getByText(phrase('น้อยลง 11%'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /เต็มจอ/ })).toHaveAttribute('href', '/graph/full?k=power&r=24h')
  })

  test('switching range to 7 วัน and 30 วัน updates URL, persists session range, and shows daily run hours + intensity strips', async () => {
    const { start: start7 } = rangeWindow('7d', NOW)
    const days7 = Array.from({ length: 7 }, (_, i) => start7 + i * DAY)
    const { start: start30 } = rangeWindow('30d', NOW)
    const days30 = Array.from({ length: 30 }, (_, i) => start30 + i * DAY)

    const tb = pondTb({
      ...steady('pt100_temp_c', 26),
      relay1_on: { AVG: days30.map((ts) => ({ ts, value: 0.5 })) },
      cooling_on: { AVG: days30.map((ts) => ({ ts, value: 0.25 })) },
      wash_running: { AVG: days30.map((ts) => ({ ts, value: 0.1 })) },
    })

    const { container, router, unmount } = renderApp(tb, '/graph')
    await userEvent.click(await screen.findByRole('radio', { name: '7 วัน' }))
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/graph?k=temp&r=7d')
    expect(sessionStorage.getItem('fp.range')).toBe('7d')

    await waitFor(() => expect(screen.getAllByText(/ชม\.\/วัน/).length).toBe(3))
    await waitFor(() => expect(container.querySelectorAll('.lc-rb.hcc')).toHaveLength(3))
    expect(container.querySelectorAll('.lc-rb.hcc.sm')).toHaveLength(0)
    expect(tb.aggCalls.some((c) => c.keys.includes('relay1_on') && c.intervalMs === DAY && c.agg === 'AVG')).toBe(true)

    await userEvent.click(screen.getByRole('radio', { name: '30 วัน' }))
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/graph?k=temp&r=30d')
    expect(sessionStorage.getItem('fp.range')).toBe('30d')
    await waitFor(() => expect(container.querySelectorAll('.lc-rb.hcc.sm')).toHaveLength(3))
    expect(days7).toHaveLength(7)

    // Omitting ?r= remembers the saved session range; explicit ?r= overrides it
    unmount()
    renderApp(tb, '/graph?k=ph')
    expect(await screen.findByRole('radio', { name: '30 วัน' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'pH' })).toHaveAttribute('aria-checked', 'true')
  })

  test('URL ?r= takes precedence over saved session range', async () => {
    sessionStorage.setItem('fp.range', '30d')
    renderApp(pondTb(steady('pt100_temp_c', 26)), '/graph?k=temp&r=24h')
    expect(await screen.findByRole('radio', { name: '24 ชม.' })).toHaveAttribute('aria-checked', 'true')
  })

  test('/graph/power redirects to /graph?k=power', async () => {
    const tb = pondTb(powerBuckets())
    const { router } = renderApp(tb, '/graph/power')
    expect(await screen.findByRole('radio', { name: 'ไฟฟ้า' })).toHaveAttribute('aria-checked', 'true')
    expect(router.state.location.pathname).toBe('/graph')
    expect(router.state.location.search).toContain('k=power')
  })
})

describe('/graph/full lazy full-screen view', () => {
  test('on phone uses centered AppBar with back arrow (no close button), moves icon beside reading, switches range, and navigates back', async () => {
    const tb = pondTb(steady('pt100_temp_c', 26), runs24History())
    const { container, router } = renderApp(tb, '/graph/full?k=temp&r=24h')

    await waitFor(() => expect(container.querySelector('.lc .lc-plot')).not.toBeNull())
    expect(container.querySelector('details.lc-tbl')).toBeNull()
    expect(container.querySelector('.abar')).not.toBeNull()
    expect(container.querySelector('.abar svg.t-temp')).toBeNull()
    expect(container.querySelector('.gfull-hd')).toBeNull()
    expect(screen.queryByRole('button', { name: /ปิด/ })).toBeNull()
    expect(screen.getByRole('heading', { name: /อุณหภูมิน้ำ/ })).toBeInTheDocument()
    expect(container.querySelector('.lc-rv .lc-rv-ico svg.t-temp')).not.toBeNull()

    await userEvent.click(screen.getByRole('radio', { name: '7 วัน' }))
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/graph/full?k=temp&r=7d')

    await userEvent.click(screen.getByRole('button', { name: /กลับ/ }))
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/graph?k=temp&r=7d')
  })

  test('on desktop keeps close button header without header icon and shows icon beside reading', async () => {
    const tb = pondTb(steady('pt100_temp_c', 26), runs24History())
    const { container, router } = renderApp(tb, '/graph/full?k=temp&r=24h', { layout: 'desk' })

    await waitFor(() => expect(container.querySelector('.lc .lc-plot')).not.toBeNull())
    expect(container.querySelector('.abar')).toBeNull()
    expect(container.querySelector('.gfull-hd')).not.toBeNull()
    expect(container.querySelector('.gfull-hd svg.t-temp')).toBeNull()
    expect(container.querySelector('.lc-rv .lc-rv-ico svg.t-temp')).not.toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /ปิด/ }))
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/graph?k=temp&r=24h')
  })

  test('renders dual-line Watt LineChart on /graph/full?k=power&r=24h with icon before kWh and clean Empty when missing meters', async () => {
    const first = renderApp(pondTb(powerBuckets()), '/graph/full?k=power&r=24h')
    await waitFor(() => expect(first.container.querySelector('.lc .lc-line.p1')).not.toBeNull())
    expect(first.container.querySelector('.lc .lc-line.p2')).not.toBeNull()
    expect(first.container.querySelector('details.lc-tbl')).toBeNull()
    expect(first.container.querySelector('.gpwr')).toHaveTextContent('14.9 kWh')
    expect(first.container.querySelector('.gpwr .gpwr-ico svg.t-power')).not.toBeNull()
    expect(first.container.querySelector('.lc-rv .lc-rv-ico')).toBeNull()
    first.unmount()

    const empty = renderApp(pondTb({}), '/graph/full?k=power&r=24h')
    expect(await screen.findByText(phrase('ยังไม่มีข้อมูลไฟฟ้าช่วงนี้ ตรวจว่ามิเตอร์ไฟต่ออยู่'))).toBeInTheDocument()
    expect(empty.container.textContent).not.toMatch(/0\.0|บาท|kWh/)
  })

  test('does not show value icon on regular /graph view (Option A)', async () => {
    const tb = pondTb(steady('pt100_temp_c', 26), runs24History())
    const { container } = renderApp(tb, '/graph?k=temp&r=24h')
    await waitFor(() => expect(container.querySelector('.lc .lc-plot')).not.toBeNull())
    expect(container.querySelector('.lc-rv .lc-rv-ico')).toBeNull()
  })
})

describe('/graph desktop layout', () => {
  const desk = { layout: 'desk' as const }

  test('renders PageHeader with pickers, KPI summary strip with min/max timestamps, 8-col chart widget, and 4-col side panel', async () => {
    const offsets = Array(N24).fill(0) as number[]
    offsets[3] = -0.6
    offsets[18] = 0.8
    const tb = pondTb(steady('pt100_temp_c', 26, 0.2, offsets), runs24History())
    const { container } = renderApp(tb, '/graph?k=temp&r=24h', desk)

    expect(await screen.findByRole('heading', { name: 'กราฟ · บ่อหน้าบ้าน' })).toBeInTheDocument()
    const header = container.querySelector('.phd') as HTMLElement
    expect(within(header).getByRole('radiogroup', { name: 'เลือกค่าที่ดู' })).toBeInTheDocument()
    expect(within(header).getByRole('radiogroup', { name: 'ช่วงเวลา' })).toBeInTheDocument()

    await waitFor(() => expect(container.querySelector('.lc .lc-plot')).not.toBeNull())
    expect(container.querySelectorAll('.kpi').length).toBeGreaterThanOrEqual(3)
    expect(container.querySelector('.wg.c8')).not.toBeNull()
    expect(screen.getByText(new RegExp(clockText(START24 + 3 * MIN5)))).toBeInTheDocument()
    expect(screen.getByText(new RegExp(clockText(START24 + 18 * MIN5)))).toBeInTheDocument()

    const side = container.querySelector('.gr-side') as HTMLElement
    expect(side).not.toBeNull()
    expect(within(side).getByText('เครื่องทำงานช่วงนี้')).toBeInTheDocument()
    expect(within(side).getByText('ช่วงที่ออกนอกปกติ')).toBeInTheDocument()
  })

  test('desktop power view renders dual-line Watt LineChart, KPI strip, and meter details side widget', async () => {
    const tb = pondTb(powerBuckets(), runs24History())
    tb.settings = { fishpump: { unitPrice: 4 } }
    const { container } = renderApp(tb, '/graph?k=power&r=24h', desk)

    await waitFor(() => expect(container.querySelector('.lc .lc-line.p1')).not.toBeNull())
    expect(container.querySelector('.lc .lc-line.p2')).not.toBeNull()
    expect(container.querySelectorAll('.kpi').length).toBeGreaterThanOrEqual(3)
    const side = container.querySelector('.gr-side') as HTMLElement
    expect(within(side).getByText('เครื่องทำงานช่วงนี้')).toBeInTheDocument()
    expect(within(side).getByText('รายละเอียดมิเตอร์')).toBeInTheDocument()
    expect(within(side).getByText('รวมทั้งหมด')).toBeInTheDocument()
    expect(within(side).getByText('กำลังไฟสูงสุด')).toBeInTheDocument()
    expect(within(side).getByText(`${clockText(PEAK_POWER_TS)} · 1200 W`)).toBeInTheDocument()
    expect(screen.queryByText(/ค่าไฟช่วงนี้ประมาณ/)).toBeNull()
    expect(screen.queryByText(/บาท/)).toBeNull()
    expect(within(side).getByText(phrase('น้อยลง 11%'))).toBeInTheDocument()
  })
})

describe('empty, incomplete, and error states', () => {
  test('missing water sensor renders Empty message, omits เต็มจอ link, and never 0.0', async () => {
    const { container } = renderApp(pondTb({}), '/graph?k=temp&r=24h')
    expect(await screen.findByText(phrase('ยังไม่มีข้อมูลช่วงนี้ จึงยังบอกไม่ได้ว่ามีช่วงไหนออกนอกช่วงปกติ'))).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /เต็มจอ/ })).toBeNull()
    expect(container.textContent).not.toMatch(/\b0\.0\b/)
  })

  test('empty 7d/30d runs omit daily breakdown details', async () => {
    const { container } = renderApp(pondTb(steady('pt100_temp_c', 26)), '/graph?k=temp&r=7d')
    await waitFor(() => expect(screen.getByText('เครื่องทำงานช่วงนี้')).toBeInTheDocument())
    expect(container.querySelector('details.gr-days')).toBeNull()
  })

  test('missing power meters renders Empty message and never 0.0, บาท, or kWh', async () => {
    const { container } = renderApp(pondTb({}), '/graph?k=power&r=24h')
    expect(await screen.findByText(phrase('ยังไม่มีข้อมูลไฟฟ้าช่วงนี้ ตรวจว่ามิเตอร์ไฟต่ออยู่'))).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/0\.0|บาท|kWh/)
  })

  test('energy-only fixture shows fallback notice above energy summary without crashing', async () => {
    const { container } = renderApp(pondTb(powerEnergyOnlyBuckets()), '/graph?k=power&r=24h')
    expect(await screen.findByText(phrase('ยังไม่มีประวัติกำลังไฟ (W) ช่วงนี้ · ดูสรุปหน่วยไฟด้านล่าง'))).toBeInTheDocument()
    expect(screen.getAllByText('14.9 kWh').length).toBeGreaterThanOrEqual(1)
    expect(container.querySelector('.lc')).toBeNull()
  })

  test('missing prior power window shows ข้อมูลไม่ครบบางช่วง with no comparison line', async () => {
    const b = powerBuckets()
    const drop = (list: Bucket[]) => list.filter((x) => x.ts !== PREV_P24 + 3 * HOUR)
    const tb = pondTb({ ...b, chiller_energy_wh: { MIN: drop(b.chiller_energy_wh.MIN), MAX: drop(b.chiller_energy_wh.MAX) } })
    renderApp(tb, '/graph?k=power&r=24h')
    expect(await screen.findByText(phrase('ข้อมูลไม่ครบบางช่วง'))).toBeInTheDocument()
    expect(screen.queryByText(phrase('เทียบ 24 ชม. ก่อน'))).toBeNull()
  })

  test('missing hour in current power window shows ข้อมูลไม่ครบบางช่วง with no comparison line', async () => {
    const b = powerBuckets()
    const drop = (list: Bucket[]) => list.filter((x) => x.ts !== START_P24 + 10 * HOUR)
    const tb = pondTb({ ...b, pump_energy_wh: { MIN: drop(b.pump_energy_wh.MIN), MAX: drop(b.pump_energy_wh.MAX) } })
    renderApp(tb, '/graph?k=power&r=24h')
    expect(await screen.findByText(phrase('ข้อมูลไม่ครบบางช่วง'))).toBeInTheDocument()
    expect(screen.queryByText(phrase('เทียบ 24 ชม. ก่อน'))).toBeNull()
  })

  test('complete power data shows comparison and no incomplete note', async () => {
    renderApp(pondTb(powerBuckets()), '/graph?k=power&r=24h')
    expect(await screen.findByText(phrase('เทียบ 24 ชม. ก่อน'))).toBeInTheDocument()
    expect(screen.queryByText(phrase('ข้อมูลไม่ครบบางช่วง'))).toBeNull()
  })

  test('load error shows โหลดกราฟไม่สำเร็จ instead of empty state', async () => {
    const tb = pondTb({})
    tb.aggHistory = async () => {
      throw new Error('offline')
    }
    renderApp(tb, '/graph')
    expect(await screen.findByText('โหลดกราฟไม่สำเร็จ')).toBeInTheDocument()
    expect(screen.queryByText(/ยังไม่มีข้อมูล/)).toBeNull()
    expect(screen.queryByText(/ปกติตลอด/)).toBeNull()
  })

  test('bar labels match 24h, 7d, and 30d formats', () => {
    expect(barLabel(START_P24, HOUR, '24h')).toMatch(/^\d{2}:\d{2}$/)
    expect(barLabel(START_P24, DAY, '7d')).toMatch(/^(อา\.|จ\.|อ\.|พ\.|พฤ\.|ศ\.|ส\.)$/)
    expect(barLabel(START_P24, DAY, '30d')).toMatch(/^\d+\/\d+$/)
  })
})

describe('multi-pond support and accessibility', () => {
  const TWO_PONDS = [
    { id: 'd1', name: 'a', label: 'บ่อหน้าบ้าน' },
    { id: 'd2', name: 'b', label: 'บ่อหลังบ้าน' },
  ]

  test('respects lastPond() and allows switching ponds on /graph', async () => {
    rememberPond('d2')
    const tb = createFakeTb({ ponds: TWO_PONDS, snapshots: { d1: okSnapshot(NOW), d2: okSnapshot(NOW) } })
    renderApp(tb, '/graph')

    await waitFor(() => expect(tb.aggCalls.some((c) => c.deviceId === 'd2')).toBe(true))
    const switcher = await screen.findByRole('button', { name: /กราฟ.*บ่อหลังบ้าน/ })
    await userEvent.click(switcher)

    const dialog = await screen.findByRole('dialog', { name: 'เลือกบ่อ' })
    await userEvent.click(within(dialog).getByRole('radio', { name: /บ่อหน้าบ้าน/ }))
    await waitFor(() => expect(tb.aggCalls.some((c) => c.deviceId === 'd1')).toBe(true))
    expect(lastPond()).toBe('d1')
    expect(screen.getByRole('button', { name: /กราฟ.*บ่อหน้าบ้าน/ })).toBeInTheDocument()
  })

  test('a pond in danger is chosen first', async () => {
    const tb = createFakeTb({ ponds: TWO_PONDS, snapshots: { d1: okSnapshot(NOW), d2: lockedSnapshot(NOW) } })
    renderApp(tb, '/graph')
    await waitFor(() => expect(tb.aggCalls.length).toBeGreaterThan(0))
    expect(tb.aggCalls.every((c) => c.deviceId === 'd2')).toBe(true)
  })

  test('navigating /graph -> /graph/full -> /graph preserves selected pondId in route state', async () => {
    const tb = createFakeTb({
      ponds: TWO_PONDS,
      snapshots: { d1: okSnapshot(NOW), d2: okSnapshot(NOW) },
    })
    tb.buckets = {
      d1: steady('pt100_temp_c', 26),
      d2: steady('pt100_temp_c', 25),
    } as typeof tb.buckets
    rememberPond('d1')
    const { router } = renderApp(tb, '/graph?k=temp&r=24h')

    const switcher = await screen.findByRole('button', { name: /กราฟ.*บ่อหน้าบ้าน/ })
    await userEvent.click(switcher)
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'เลือกบ่อ' })).getByRole('radio', { name: /บ่อหลังบ้าน/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: /กราฟ.*บ่อหลังบ้าน/ })).toBeInTheDocument())

    const fullLink = await screen.findByRole('link', { name: /เต็มจอ/ })
    await userEvent.click(fullLink)
    await waitFor(() => expect(router.state.location.pathname).toBe('/graph/full'))
    expect(router.state.location.state).toEqual({ pondId: 'd2' })
    expect(await screen.findByText(/บ่อหลังบ้าน/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /กลับ/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/graph'))
    expect(router.state.location.state).toEqual({ pondId: 'd2' })
    expect(await screen.findByRole('button', { name: /กราฟ.*บ่อหลังบ้าน/ })).toBeInTheDocument()
  })

  test('graph screens have no axe violations on phone and desktop', async () => {
    const tb = pondTb({ ...steady('pt100_temp_c', 26), ...steady('water_ph', 7.6, 0.1), ...powerBuckets() }, runs24History())
    const phoneTemp = renderApp(tb, '/graph?k=temp&r=24h')
    await waitFor(() => expect(phoneTemp.container.querySelector('.lc .lc-plot')).not.toBeNull())
    expect(await axe(phoneTemp.container)).toHaveNoViolations()
    phoneTemp.unmount()

    const phonePower = renderApp(tb, '/graph?k=power&r=24h')
    await waitFor(() => expect(screen.getAllByText('14.9 kWh').length).toBeGreaterThanOrEqual(1))
    expect(await axe(phonePower.container)).toHaveNoViolations()
    phonePower.unmount()

    const deskTemp = renderApp(tb, '/graph?k=temp&r=24h', { layout: 'desk' })
    await waitFor(() => expect(deskTemp.container.querySelector('.lc .lc-plot')).not.toBeNull())
    expect(await axe(deskTemp.container)).toHaveNoViolations()
  })
})

describe('graph kind preference memory', () => {
  test('defaults to temp, persists chosen kind in sessionStorage, and lets explicit ?k win', () => {
    expect(savedKind()).toBe('temp')
    expect(resolveKind(null)).toBe('temp')
    saveKind('ph')
    expect(savedKind()).toBe('ph')
    expect(resolveKind(null)).toBe('ph')
    expect(resolveKind('power')).toBe('power')
    expect(resolveKind('invalid')).toBe('ph')
  })

  test('returning to /graph restores last picked metric', async () => {
    const tb = pondTb(
      { ...steady('pt100_temp_c', 26), ...steady('water_ph', 7.4) },
      runs24History(),
    )
    const first = renderApp(tb, '/graph', { layout: 'phone' })
    await screen.findByRole('radio', { name: 'pH' })
    await userEvent.click(screen.getByRole('radio', { name: 'pH' }))
    expect(savedKind()).toBe('ph')
    first.unmount()

    renderApp(tb, '/graph', { layout: 'phone' })
    await waitFor(() => expect(screen.getByRole('radio', { name: 'pH' })).toHaveAttribute('aria-checked', 'true'))
  })
})
