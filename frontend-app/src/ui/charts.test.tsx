import { fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { axe } from 'vitest-axe'
import { describe, expect, it } from 'vitest'
import type { GaugeView } from '@/domain/pond'
import { BarChart } from './BarChart'
import { areAllMidnight, axisTickText, selectVisibleTickIndices, tickAnchorPct } from './chartMath'
import { Gauge } from './Gauge'
import { LineChart } from './LineChart'
import { MiniChart } from './MiniChart'

const css = readFileSync('src/styles/f/chart.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
function rule(sel: string): string {
  let out = ''
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (m[1].split(',').some((x) => x.trim() === sel)) out += m[2]
  }
  return out
}

const view = (over: Partial<GaugeView> = {}): GaugeView => ({
  value: 26.4, ts: 1, unit: '°C', range: [24, 28], rangeSet: true, scale: [20, 34], level: 'ok', stale: false, fault: false, ...over,
})
const T0 = Date.UTC(2026, 0, 1, 0, 0)
const MIN = 60_000
const pts = [0, 1, 2, 3].map((i) => ({ ts: T0 + i * 5 * MIN, value: 25 + i }))
const series = pts.map((p) => ({ ts: p.ts, value: p.value as number }))
const bars = [
  { ts: T0, pumpWh: 1000, chillerWh: 2000 },
  { ts: T0 + 3_600_000, pumpWh: null, chillerWh: 500 },
  { ts: T0 + 7_200_000, pumpWh: null, chillerWh: null },
]

describe('Gauge', () => {
  it('Gauge with a zero-width scale draws no NaN', () => {
    const { container } = render(<Gauge name="pH" view={view({ value: 7, scale: [7, 7], unit: 'pH', range: [6.5, 8] })} />)
    expect(container.innerHTML).not.toContain('NaN')
    expect(container.querySelector('.gf')).not.toBeNull() // the needle sits in the middle
  })

  it('is an image with name, value, unit and status word; in range is ok, no dot', () => {
    const { container } = render(<Gauge name="อุณหภูมิ" view={view()} />)
    const img = screen.getByRole('img')
    expect(img).toHaveAccessibleName(/อุณหภูมิ.*26\.4.*°C.*ปกติ/)
    expect(container.querySelector('.sword.ok')).not.toBeNull()
    expect(container.querySelector('circle')).toBeNull()
    expect(container.querySelector('.gr')).toHaveTextContent(/^ปกติช่วง 24–28°$/)
  })

  it('is the board ticked half ring: dashed track and value arc, the value arc in the value tone', () => {
    const { container } = render(<Gauge name="อุณหภูมิ" view={view()} />)
    expect(rule('.f .gauge .gf')).toMatch(/stroke-dasharray:\s*2\.4 3\.8032/)
    expect(rule('.f .gauge .gt')).toMatch(/stroke-width:\s*12/)
    expect(rule('.f .gauge .gt')).toMatch(/stroke:\s*var\(--tick-off\)/)
    expect(container.querySelector<SVGPathElement>('.gf')!.style.stroke).toBe('var(--tone-temp)')
  })

  it('pH shows no unit under the number and writes its range with one decimal', () => {
    const { container } = render(<Gauge name="ค่า pH" view={view({ value: 7.6, unit: 'pH', range: [7, 8.2], scale: [6, 9] })} />)
    expect(container.querySelector('.gv small')).toBeNull()
    expect(container.querySelector('.gr')).toHaveTextContent('ช่วง 7.0–8.2')
    expect(container.querySelector('.ge')).toHaveTextContent(/^69$/)
  })

  it('goes bad all over when out of range, with a word', () => {
    const { container } = render(<Gauge name="pH" view={view({ value: 9.1, unit: 'pH', range: [7, 8.2], scale: [6, 9], level: 'warn' })} />)
    expect(container.querySelector('.gauge')).toHaveClass('bad')
    expect(container.querySelector('.sword.bad')).toHaveTextContent('สูง')
    expect(screen.getByRole('img')).toHaveAccessibleName(/สูง/)
  })

  it('stale is off and says so with the clock icon; no value shows an empty state, not a 0', () => {
    const { container, rerender } = render(<Gauge name="อุณหภูมิ" view={view({ stale: true })} />)
    const sword = container.querySelector('.sword.off')!
    expect(sword).toHaveTextContent('ค่าเก่า')
    expect(sword.querySelector('svg circle[cx="12"][cy="12"][r="10"]')).not.toBeNull()
    expect(sword.querySelector('svg path[d="M12 8V12L14.5 14.5"]')).not.toBeNull()
    rerender(<Gauge name="อุณหภูมิ" view={view({ value: null, ts: null, fault: true })} />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('เซนเซอร์ไม่ตอบ')
    expect(container).not.toHaveTextContent(/\b0\.0\b/)
  })
})

describe('MiniChart', () => {
  const props = { points: pts, range: [25, 28] as [number, number], gapMs: 10 * MIN, start: T0, end: T0 + 15 * MIN, label: 'อุณหภูมิ', unit: '°C' }

  it('draws a 2px accent line over the chart-band, with time labels', () => {
    const { container } = render(<MiniChart {...props} />)
    expect(container.querySelector('polyline')).not.toBeNull()
    expect(rule('.f .mc .ln')).toMatch(/stroke:\s*var\(--accent\)/)
    expect(rule('.f .mc .ln')).toMatch(/stroke-width:\s*2px/)
    expect(rule('.f .mc .bd')).toMatch(/var\(--chart-band\)/)
    expect(container.querySelectorAll('.mc-t > span.num')).toHaveLength(2)
  })

  it('names its two ends: the clock of the start (with เมื่อวาน across midnight) and ตอนนี้, never the same clock twice', () => {
    const end = new Date(2026, 11, 12, 12, 10).getTime()
    const { container } = render(<MiniChart {...props} start={end - 24 * 60 * MIN} end={end} />)
    const ends = [...container.querySelectorAll('.mc-t > span.num')].map((e) => e.textContent)
    expect(ends).toEqual(['เมื่อวาน 12:10', 'ตอนนี้'])
  })

  it('dashes a gap and does not draw across it', () => {
    const gapped = [pts[0], pts[1], { ts: T0 + 20 * MIN, value: 30 }]
    const { container } = render(<MiniChart {...props} points={gapped} />)
    expect(container.querySelectorAll('[data-gap]')).toHaveLength(1)
  })

  it('shows an empty state, not a flat line, with no data', () => {
    const { container } = render(<MiniChart {...props} points={[]} />)
    expect(container.querySelector('polyline')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('ยังไม่มีข้อมูล')
  })

  it('draws a red clipped line outside the normal range and none when all points are inside', () => {
    const hot = [...pts, { ts: T0 + 20 * MIN, value: 30 }]
    const { container, rerender } = render(<MiniChart {...props} points={hot} />)
    const hotLine = container.querySelector('[data-hot]')
    expect(hotLine).toHaveClass('ln', 'hot')
    expect(hotLine?.getAttribute('clip-path')).toMatch(/^url\(#.+hot\)$/)
    expect(container.querySelectorAll('clipPath rect')).toHaveLength(2)
    expect(rule('.f .mc .ln.hot')).toMatch(/stroke:\s*var\(--bad\)/)
    rerender(<MiniChart {...props} points={pts} />)
    expect(container.querySelector('[data-hot]')).toBeNull()
  })
})

describe('BarChart', () => {
  it('stacks chiller and pump; a meter that sent nothing leaves its part out', () => {
    const { container } = render(<BarChart bars={bars} label="ไฟฟ้า" />)
    expect(container.querySelectorAll('[data-bar="chiller"]')).toHaveLength(2)
    expect(container.querySelectorAll('[data-bar="pump"]')).toHaveLength(1)
    expect(container).toHaveTextContent('ชิลเลอร์')
    expect(container).toHaveTextContent('ปั๊มน้ำ')
  })

  it('shows an empty state when no bucket has data', () => {
    const { container } = render(<BarChart bars={[bars[2]]} label="ไฟฟ้า" />)
    expect(container.querySelector('[data-bar]')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('ยังไม่มีข้อมูล')
  })

  it('shows all 7 X-axis labels for 7d bars', () => {
    const DAY = 24 * 3_600_000
    const bars7 = Array.from({ length: 7 }, (_, i) => ({ ts: T0 + i * DAY, pumpWh: 800, chillerWh: 1200 }))
    const { container } = render(<BarChart bars={bars7} label="ไฟฟ้า 7 วัน" rangeId="7d" />)
    expect(container.querySelectorAll('svg g[data-bar-col]')).toHaveLength(7)
    const labels = [...container.querySelectorAll('.bc-lbl')].map((el) => el.textContent)
    expect(labels).toHaveLength(7)
    const svg = container.querySelector('svg')!
    const [, , , vbH] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number)
    const firstLblY = Number(container.querySelector('.bc-lbl')?.getAttribute('y'))
    expect(vbH - firstLblY).toBeGreaterThanOrEqual(6)
  })

  it('renders all 24 bar groups and thins crowded X-axis labels for 24h', () => {
    const HOUR = 3_600_000
    const bars24 = Array.from({ length: 24 }, (_, i) => ({ ts: T0 + i * HOUR, pumpWh: 500, chillerWh: 900 }))
    const { container } = render(<BarChart bars={bars24} label="ไฟฟ้า 24 ชม." rangeId="24h" />)
    expect(container.querySelectorAll('svg g[data-bar-col]')).toHaveLength(24)
    const labels = container.querySelectorAll('.bc-lbl')
    expect(labels.length).toBeGreaterThanOrEqual(4)
    expect(labels.length).toBeLessThanOrEqual(8)
    expect(labels[0]).toHaveAttribute('text-anchor', 'start')
    expect(labels[labels.length - 1]).toHaveAttribute('text-anchor', 'end')
  })

  it('renders all 30 bar groups and thins crowded X-axis labels for 30d without clipping', () => {
    const DAY = 24 * 3_600_000
    const bars30 = Array.from({ length: 30 }, (_, i) => ({ ts: T0 + i * DAY, pumpWh: 900, chillerWh: 1500 }))
    const { container } = render(<BarChart bars={bars30} label="ไฟฟ้า 30 วัน" rangeId="30d" />)
    expect(container.querySelectorAll('svg g[data-bar-col]')).toHaveLength(30)
    const labels = [...container.querySelectorAll('.bc-lbl')]
    expect(labels.length).toBeGreaterThanOrEqual(4)
    expect(labels.length).toBeLessThanOrEqual(8)
    expect(labels[0]).toHaveAttribute('text-anchor', 'start')
    expect(labels[labels.length - 1]).toHaveAttribute('text-anchor', 'end')
    expect(labels[0].textContent).toMatch(/^\d+\/\d+$/)
    expect(labels[labels.length - 1].textContent).toMatch(/^\d+\/\d+$/)
  })
})

describe('LineChart', () => {
  it('LineChart draws the normal band from chart-band', () => {
    const { container } = render(<LineChart series={series} band={[26, 27]} unit="°C" label="อุณหภูมิ" />)
    expect(container.querySelector('.lc-band')).not.toBeNull()
    expect(rule('.f .lc .lc-band')).toMatch(/var\(--chart-band\)/)
    expect(container).toHaveTextContent('ช่วงปกติ 26–27')
  })

  it('has no band element without a band', () => {
    const { container } = render(<LineChart series={series} unit="°C" label="อุณหภูมิ" />)
    expect(container.querySelector('.lc-band')).toBeNull()
  })

  it('reads a value with the arrow buttons and always has a value table', () => {
    const { container } = render(<LineChart series={series} unit="°C" label="อุณหภูมิ" />)
    expect(container.querySelector('.lc-cross')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'ก่อนหน้า' }))
    expect(container.querySelector('.lc-cross')).not.toBeNull()
    expect(container.querySelector('.lc-read')).toHaveTextContent('27')
    fireEvent.click(screen.getByRole('button', { name: 'ก่อนหน้า' }))
    expect(container.querySelector('.lc-read')).toHaveTextContent('26')
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(container.querySelector('.lc-read')).toHaveTextContent('27')
    const table = within(container).getByRole('table', { hidden: true })
    expect(within(table).getAllByRole('row', { hidden: true })).toHaveLength(series.length + 1)
  })

  it('draws run bars under the chart on the same axis', () => {
    const { container } = render(
      <LineChart series={series} unit="°C" label="อุณหภูมิ" runs={[{ label: 'ปั๊มน้ำ', spans: [[T0, T0 + 5 * MIN]] }]} />,
    )
    expect(container.querySelectorAll('.lc-run i')).toHaveLength(1)
    expect(screen.getByRole('img', { name: /ปั๊มน้ำ/ })).toBeInTheDocument()
  })

  it('as the board: lanes carry the device icon (no word to break), wash is ticks, lanes sit above the time labels', () => {
    const { container } = render(
      <LineChart series={series} unit="°C" label="อุณหภูมิ" runs={[
        { label: 'ปั๊มน้ำ', icon: 'pump', tone: 'pump', spans: [[T0, T0 + 5 * MIN]] },
        { label: 'ล้างกรอง', icon: 'wash', tone: 'wash', ticks: true, spans: [[T0 + 5 * MIN, T0 + 5 * MIN]] },
      ]} />,
    )
    const lanes = container.querySelectorAll('.lc-run')
    expect(lanes[0].querySelector('.lc-ri svg')).not.toBeNull()
    expect(lanes[0]).not.toHaveTextContent('ปั๊มน้ำ')
    expect(lanes[1].querySelectorAll('.lc-rb.tk b')).toHaveLength(1)
    const order = [...container.querySelector('.lc')!.children].map((e) => e.className)
    expect(order.indexOf('lc-runs')).toBeLessThan(order.indexOf('lc-x num'))
  })

  it('as the board: a soft area under the line and a vertical guide at each time tick', () => {
    const { container } = render(<LineChart series={series} unit="°C" label="อุณหภูมิ" />)
    expect(container.querySelector('.lc-area')).not.toBeNull()
    expect(container.querySelectorAll('.lc-vg')).toHaveLength(container.querySelectorAll('.lc-x span').length)
  })

  it('as the board: the value axis is round numbers on an even step (30 28 26 24), not the data ends', () => {
    const day = Array.from({ length: 25 }, (_, i) => ({ ts: T0 + i * 3_600_000, value: 24.6 + Math.sin(i / 4) * 1.6 }))
    const { container } = render(<LineChart series={day} band={[24, 28]} unit="°C" label="อุณหภูมิ" />)
    const ys = [...container.querySelectorAll('.lc-y span')].map((s) => Number(s.textContent))
    expect(ys.length).toBeGreaterThanOrEqual(3)
    expect(ys.length).toBeLessThanOrEqual(6)
    const steps = ys.slice(1).map((v, i) => Math.abs(+(ys[i] - v).toFixed(6)))
    expect(new Set(steps).size).toBe(1)
    expect([1, 2, 2.5, 5, 10, 0.5, 0.2, 0.25, 0.1]).toContain(steps[0])
    ys.forEach((v) => expect(+(v / steps[0]).toFixed(6) % 1).toBe(0))
  })

  it('as the board: 24 hours has time ticks on round hours (every 6 h), each placed at its time', () => {
    const day = Array.from({ length: 25 }, (_, i) => ({ ts: T0 + 30 * MIN + i * 3_600_000, value: 25 }))
    const { container } = render(<LineChart series={day} unit="°C" label="อุณหภูมิ" />)
    const xs = [...container.querySelectorAll<HTMLElement>('.lc-x span')]
    expect(xs.length).toBeGreaterThanOrEqual(3)
    expect(xs.length).toBeLessThanOrEqual(6)
    xs.forEach((s) => expect(s.textContent).toMatch(/^(00|06|12|18):00/))
    expect(xs[0].style.left).not.toBe('')
  })

  it('breaks the line over a gap when gapMs is given', () => {
    const gapped = [...series, { ts: T0 + 120 * MIN, value: 30 }, { ts: T0 + 125 * MIN, value: 31 }]
    const a = render(<LineChart series={gapped} unit="°C" label="อุณหภูมิ" gapMs={10 * MIN} />)
    expect(a.container.querySelectorAll('polyline')).toHaveLength(2)
    a.unmount()
    const b = render(<LineChart series={gapped} unit="°C" label="อุณหภูมิ" />)
    expect(b.container.querySelectorAll('polyline')).toHaveLength(1)
  })

  it('shows an empty state, not a flat line, with no data', () => {
    const { container } = render(<LineChart series={[]} unit="°C" label="อุณหภูมิ" />)
    expect(container.querySelector('polyline')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('ยังไม่มีข้อมูล')
  })

  it('turns the out-of-range line and reading red (bad), and clears b.bad when stepping into range', () => {
    const hot = [...series, { ts: T0 + 20 * MIN, value: 31.2 }]
    const { container, rerender } = render(<LineChart series={hot} band={[24, 28]} unit="°C" label="อุณหภูมิ" />)
    expect(container.querySelector('.lc-rv b')).toHaveClass('bad')
    expect(container.querySelector('.lc-rv b')).toHaveTextContent('31.2')
    const hotLine = container.querySelector('.lc-line.hot')
    expect(hotLine).not.toBeNull()
    expect(hotLine?.getAttribute('clip-path')).toMatch(/^url\(#lchot/)
    expect(container.querySelectorAll('clipPath rect')).toHaveLength(2)
    expect(rule('.f .lc .lc-line.hot')).toMatch(/stroke:\s*var\(--bad\)/)
    expect(rule('.f .lc .lc-rv b.bad')).toMatch(/color:\s*var\(--bad\)/)
    fireEvent.click(screen.getByRole('button', { name: 'ก่อนหน้า' }))
    expect(container.querySelector('.lc-rv b')).toHaveTextContent('28')
    expect(container.querySelector('.lc-rv b')).not.toHaveClass('bad')
    rerender(<LineChart series={series} band={[24, 28]} unit="°C" label="อุณหภูมิ" />)
    expect(container.querySelector('.lc-line.hot')).toBeNull()
    expect(container.querySelector('.lc-rv b')).not.toHaveClass('bad')
  })

  it('collapses table beyond 12 rows and expands/collapses on button click', () => {
    const pts25 = Array.from({ length: 25 }, (_, i) => ({ ts: T0 + i * 5 * MIN, value: 25 + (i % 4) }))
    const { container } = render(<LineChart series={pts25} unit="°C" label="อุณหภูมิ" />)
    const details = container.querySelector('details.lc-tbl')!
    expect(details).not.toBeNull()
    expect(details.querySelectorAll('tbody tr')).toHaveLength(12)

    fireEvent.click(details.querySelector('summary')!)
    const btn = screen.getByRole('button', { name: 'ดูทั้งหมด (25 แถว)' })
    expect(btn).toHaveClass('lc-more')
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    const tableId = details.querySelector('table')?.getAttribute('id')
    expect(tableId).toBeTruthy()
    expect(btn).toHaveAttribute('aria-controls', tableId!)
    fireEvent.click(btn)
    expect(details.querySelectorAll('tbody tr')).toHaveLength(25)
    const collapseBtn = screen.getByRole('button', { name: 'ย่อตาราง' })
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(collapseBtn)
    expect(details.querySelectorAll('tbody tr')).toHaveLength(12)
  })

  it('preserves expanded table on same-span telemetry refetch and collapses when switching span or metric', () => {
    const pts25 = Array.from({ length: 25 }, (_, i) => ({ ts: T0 + i * 5 * MIN, value: 25 + (i % 4) }))
    const { container, rerender } = render(<LineChart series={pts25} unit="°C" label="อุณหภูมิ" />)
    const details = container.querySelector('details.lc-tbl')!
    fireEvent.click(details.querySelector('summary')!)
    fireEvent.click(screen.getByRole('button', { name: 'ดูทั้งหมด (25 แถว)' }))
    expect(details.querySelectorAll('tbody tr')).toHaveLength(25)

    // Same metric & similar span (e.g. background refetch adds 1 point) preserves expanded state
    const pts26 = [...pts25, { ts: T0 + 25 * 5 * MIN, value: 26 }]
    rerender(<LineChart series={pts26} unit="°C" label="อุณหภูมิ" />)
    expect(details.querySelectorAll('tbody tr')).toHaveLength(26)
    expect(screen.getByRole('button', { name: 'ย่อตาราง' })).toHaveAttribute('aria-expanded', 'true')

    // Switching range (span changes significantly, e.g. 24h -> 7d) collapses back to 12 rows
    const HOUR = 3_600_000
    const pts7d = Array.from({ length: 25 }, (_, i) => ({ ts: T0 + i * 7 * HOUR, value: 26 }))
    rerender(<LineChart series={pts7d} unit="°C" label="อุณหภูมิ" />)
    expect(details.querySelectorAll('tbody tr')).toHaveLength(12)
    expect(screen.getByRole('button', { name: 'ดูทั้งหมด (25 แถว)' })).toHaveAttribute('aria-expanded', 'false')

    // Expand again, then switch metric/label -> collapses back to 12 rows
    fireEvent.click(screen.getByRole('button', { name: 'ดูทั้งหมด (25 แถว)' }))
    expect(details.querySelectorAll('tbody tr')).toHaveLength(25)
    rerender(<LineChart series={pts7d} unit="pH" label="ค่า pH" />)
    expect(details.querySelectorAll('tbody tr')).toHaveLength(12)
  })

  it('omits the value table when table={false}', () => {
    const { container } = render(<LineChart series={series} unit="°C" label="อุณหภูมิ" table={false} />)
    expect(container.querySelector('details.lc-tbl')).toBeNull()
  })

  it('renders all rows without a toggle button when points <= 12', () => {
    const pts12 = Array.from({ length: 12 }, (_, i) => ({ ts: T0 + i * 5 * MIN, value: 26 }))
    const { container } = render(<LineChart series={pts12} unit="°C" label="อุณหภูมิ" />)
    expect(container.querySelectorAll('details.lc-tbl tbody tr')).toHaveLength(12)
    expect(container.querySelector('.lc-more')).toBeNull()
  })

  it('formats dates cleanly on axis (date-only for midnight ticks) and full timestamp in table when spanning > 48h', () => {
    const HOUR = 3_600_000
    const pts72h = Array.from({ length: 10 }, (_, i) => ({ ts: T0 + i * 8 * HOUR, value: 26 + (i % 2) }))
    const { container } = render(<LineChart series={pts72h} unit="°C" label="อุณหภูมิ" />)
    const axisLabels = [...container.querySelectorAll('.lc-x span')].map((el) => el.textContent ?? '')
    expect(axisLabels.length).toBeGreaterThanOrEqual(2)
    axisLabels.forEach((txt) => expect(txt).toMatch(/^\d+\/\d+$/))
    const firstCell = container.querySelector('details.lc-tbl tbody tr td')?.textContent ?? ''
    expect(firstCell).toMatch(/^\d+\/\d+ \d{2}:\d{2} น\.$/)
    expect(container.querySelector('.lc-rt')?.textContent ?? '').toMatch(/ล่าสุด \d+\/\d+ \d{2}:\d{2} น\.$/)
  })

  it('uses compact HH:MM labels on the 24h axis while keeping น. in table and readout', () => {
    const HOUR = 3_600_000
    const day = Array.from({ length: 25 }, (_, i) => ({ ts: T0 + 30 * MIN + i * HOUR, value: 25 }))
    const { container } = render(<LineChart series={day} unit="°C" label="อุณหภูมิ" />)
    const axisLabels = [...container.querySelectorAll('.lc-x span')].map((el) => el.textContent ?? '')
    expect(axisLabels.length).toBeGreaterThanOrEqual(3)
    axisLabels.forEach((txt) => expect(txt).toMatch(/^\d{2}:\d{2}$/))
    expect(container.querySelector('details.lc-tbl tbody tr td')?.textContent ?? '').toMatch(/^\d{2}:\d{2} น\.$/)
  })

  it('uses date-only labels on 7d and 30d axes for temp, pH, and dual-series power charts', () => {
    const HOUR = 3_600_000
    const DAY = 24 * HOUR
    const start7 = new Date(2026, 11, 13, 0, 0).getTime()
    const pts7 = Array.from({ length: 7 * 24 }, (_, i) => ({ ts: start7 + i * HOUR, value: 26 }))
    const r7 = render(<LineChart series={pts7} unit="°C" label="อุณหภูมิ" />)
    const l7 = [...r7.container.querySelectorAll('.lc-x span')].map((el) => el.textContent ?? '')
    expect(l7.length).toBeGreaterThanOrEqual(3)
    l7.forEach((txt) => expect(txt).toMatch(/^\d+\/\d+$/))
    r7.unmount()

    const start30 = new Date(2026, 10, 20, 0, 0).getTime()
    const p1 = Array.from({ length: 30 }, (_, i) => ({ ts: start30 + i * DAY, value: 160 }))
    const p2 = Array.from({ length: 30 }, (_, i) => ({ ts: start30 + i * DAY, value: 440 }))
    const r30 = render(
      <LineChart series={p1} primaryLabel="ปั๊มน้ำ" secondary={{ label: 'ชิลเลอร์', series: p2 }} unit="W" label="ไฟฟ้า" />,
    )
    const l30 = [...r30.container.querySelectorAll('.lc-x span')].map((el) => el.textContent ?? '')
    expect(l30.length).toBeGreaterThanOrEqual(3)
    l30.forEach((txt) => expect(txt).toMatch(/^\d+\/\d+$/))
  })

  it('renders dual-series mode with unified Y-axis, distinct lines, legend, and dual readout', () => {
    const primary = [
      { ts: T0, value: 100 },
      { ts: T0 + 5 * MIN, value: 180 },
    ]
    const secondary = {
      label: 'ชิลเลอร์',
      series: [
        { ts: T0, value: 500 },
        { ts: T0 + 5 * MIN, value: 640 },
      ],
    }
    const { container } = render(
      <LineChart series={primary} primaryLabel="ปั๊มน้ำ" secondary={secondary} unit="W" label="กำลังไฟ" />,
    )
    expect(container.querySelectorAll('.lc-line.p1')).toHaveLength(1)
    expect(container.querySelectorAll('.lc-line.p2')).toHaveLength(1)
    expect(container.querySelector('.lc-area')).toBeNull()
    expect(rule('.f .lc .lc-line.p1')).toMatch(/stroke:\s*var\(--tone-pump\)/)
    expect(rule('.f .lc .lc-line.p2')).toMatch(/stroke:\s*var\(--tone-power\)/)

    const ys = [...container.querySelectorAll('.lc-y span')].map((s) => Number(s.textContent))
    expect(Math.min(...ys)).toBeLessThanOrEqual(100)
    expect(Math.max(...ys)).toBeGreaterThanOrEqual(640)

    const keys = container.querySelector('.lc-keys')
    expect(keys).toHaveTextContent('ปั๊มน้ำ')
    expect(keys).toHaveTextContent('ชิลเลอร์')

    const read = container.querySelector('.lc-read')
    expect(read).toHaveTextContent('ปั๊มน้ำ: 180 W')
    expect(read).toHaveTextContent('ชิลเลอร์: 640 W')
  })

  it('renders 3-column table in dual-series mode and collapses beyond 12 rows', () => {
    const p1 = Array.from({ length: 15 }, (_, i) => ({ ts: T0 + i * 5 * MIN, value: 150 + i }))
    const p2 = Array.from({ length: 15 }, (_, i) => ({ ts: T0 + i * 5 * MIN, value: 600 + i }))
    const { container } = render(
      <LineChart
        series={p1}
        primaryLabel="ปั๊มน้ำ"
        secondary={{ label: 'ชิลเลอร์', series: p2 }}
        unit="W"
        label="กำลังไฟ"
      />,
    )
    const table = within(container).getByRole('table', { hidden: true })
    const headers = [...table.querySelectorAll('thead th')].map((th) => th.textContent)
    expect(headers).toEqual(['เวลา', 'ปั๊มน้ำ (W)', 'ชิลเลอร์ (W)'])
    expect(table.querySelectorAll('tbody tr')).toHaveLength(12)
    fireEvent.click(container.querySelector('details.lc-tbl summary')!)
    fireEvent.click(screen.getByRole('button', { name: 'ดูทั้งหมด (15 แถว)' }))
    expect(table.querySelectorAll('tbody tr')).toHaveLength(15)
  })

  it('steps through dual-series points with crosshair dots on both lines and handles partial/empty series', () => {
    const primary = [
      { ts: T0, value: 100 },
      { ts: T0 + 5 * MIN, value: 180 },
    ]
    const secondary = {
      label: 'ชิลเลอร์',
      series: [
        { ts: T0, value: 500 },
        { ts: T0 + 5 * MIN, value: 640 },
      ],
    }
    const { container, rerender } = render(
      <LineChart series={primary} primaryLabel="ปั๊มน้ำ" secondary={secondary} unit="W" label="กำลังไฟ" />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'ก่อนหน้า' }))
    expect(container.querySelector('.lc-cross')).not.toBeNull()
    expect(container.querySelector('.lc-dot.p1')).not.toBeNull()
    expect(container.querySelector('.lc-dot.p2')).not.toBeNull()
    expect(container.querySelector('.lc-read')).toHaveTextContent('ปั๊มน้ำ: 100 W')
    expect(container.querySelector('.lc-read')).toHaveTextContent('ชิลเลอร์: 500 W')

    rerender(<LineChart series={[]} primaryLabel="ปั๊มน้ำ" secondary={secondary} unit="W" label="กำลังไฟ" />)
    expect(container.querySelectorAll('.lc-line.p2')).toHaveLength(1)
    expect(container.querySelector('.lc-read')).toHaveTextContent('ปั๊มน้ำ: –')
    expect(container.querySelector('.lc-read')).toHaveTextContent('ชิลเลอร์: 500 W')

    rerender(<LineChart series={[]} primaryLabel="ปั๊มน้ำ" secondary={{ label: 'ชิลเลอร์', series: [] }} unit="W" label="กำลังไฟ" />)
    expect(screen.getByRole('status')).toHaveTextContent('ยังไม่มีข้อมูล')
  })

  it('prevents right-edge svg clipping via overflow visible on lc-plot svg', () => {
    expect(rule('.f .lc .lc-plot svg')).toMatch(/overflow:\s*visible/)
  })

  it('renders normalized daily intensity cells on runs and adds sm class beyond 10 days', () => {
    const { container } = render(
      <LineChart
        series={series}
        unit="°C"
        label="อุณหภูมิ"
        runs={[
          { label: 'ปั๊มน้ำ', icon: 'pump', tone: 'pump', cells: [0.2, 0.8, 0.5] },
          { label: 'ชิลเลอร์', icon: 'cool', tone: 'cool', cells: Array.from({ length: 30 }, () => 0.4) },
        ]}
      />,
    )
    const lanes = container.querySelectorAll('.lc-run')
    expect(lanes[0].querySelector('.lc-rb.hcc')).not.toBeNull()
    expect(lanes[0].querySelector('.lc-rb.hcc.sm')).toBeNull()
    const cells0 = lanes[0].querySelectorAll<HTMLElement>('.lc-rb.hcc i')
    expect(cells0).toHaveLength(3)
    expect(cells0[0].style.getPropertyValue('--a')).toBe('0.2')
    expect(lanes[1].querySelector('.lc-rb.hcc.sm')).not.toBeNull()
    expect(lanes[1].querySelectorAll('.lc-rb.hcc.sm i')).toHaveLength(30)
  })
})

describe('chartMath axis tick layout', () => {
  const HOUR = 3_600_000
  const DAY = 24 * HOUR

  it('axisTickText omits น. on 24h and omits 00:00 น. when dateOnly is true', () => {
    const mid = new Date(2026, 11, 13, 0, 0).getTime()
    const noon = new Date(2026, 11, 13, 12, 30).getTime()
    expect(axisTickText(mid, 24 * HOUR, false)).toBe('00:00')
    expect(axisTickText(noon, 24 * HOUR, false)).toBe('12:30')
    expect(axisTickText(mid, 7 * DAY, true)).toBe('13/12')
    expect(axisTickText(noon, 48 * HOUR, false)).toBe('13/12 12:30')
  })

  it('areAllMidnight detects whether every tick lands at 00:00 local time', () => {
    const m1 = new Date(2026, 11, 13, 0, 0).getTime()
    const m2 = new Date(2026, 11, 15, 0, 0).getTime()
    const m3 = new Date(2026, 11, 15, 12, 0).getTime()
    expect(areAllMidnight([m1, m2])).toBe(true)
    expect(areAllMidnight([m1, m3])).toBe(false)
    expect(areAllMidnight([])).toBe(false)
  })

  it('tickAnchorPct pulls edge labels inwards when they would overflow either plot boundary', () => {
    expect(tickAnchorPct(0.0, 40, 260)).toBe(0)
    expect(tickAnchorPct(0.08, 60, 260)).toBe(0)
    expect(tickAnchorPct(0.5, 40, 260)).toBe(-50)
    expect(tickAnchorPct(0.92, 60, 260)).toBe(-100)
    expect(tickAnchorPct(1.0, 40, 260)).toBe(-100)
  })

  it('selectVisibleTickIndices keeps all ticks when they fit and thins evenly when crowded', () => {
    const ticks5 = [0, 0.24, 0.48, 0.72, 0.96].map((fx) => ({ fx, widthPx: 40 }))
    expect(selectVisibleTickIndices(ticks5, 300, 8)).toEqual([0, 1, 2, 3, 4])
    // Larger text (e.g. 130% on a narrow phone): 5 labels collide, so evenly spaced 3 stay
    const crowded = [0, 0.24, 0.48, 0.72, 0.96].map((fx) => ({ fx, widthPx: 54 }))
    expect(selectVisibleTickIndices(crowded, 250, 8)).toEqual([0, 2, 4])
    // Extreme crowding: falls back to outer pair when they fit
    const tight = [0, 0.24, 0.48, 0.72, 0.96].map((fx) => ({ fx, widthPx: 95 }))
    expect(selectVisibleTickIndices(tight, 220, 8)).toEqual([0, 4])
    // Narrower than two labels: keeps only the first tick
    expect(selectVisibleTickIndices(tight, 150, 8)).toEqual([0])
    // Zero width (jsdom initial render): keeps all ticks
    expect(selectVisibleTickIndices(tight, 0, 8)).toEqual([0, 1, 2, 3, 4])
  })
})

describe('all charts', () => {
  it('every chart has an accessible summary (role=img + aria-label with latest value and unit)', () => {
    render(
      <>
        <Gauge name="อุณหภูมิ" view={view()} />
        <MiniChart points={pts} range={[25, 28]} gapMs={10 * MIN} start={T0} end={T0 + 15 * MIN} label="กราฟเล็ก" unit="°C" />
        <BarChart bars={bars} label="ไฟฟ้า" />
        <LineChart series={series} unit="°C" label="กราฟเต็ม" />
      </>,
    )
    const imgs = screen.getAllByRole('img')
    expect(imgs).toHaveLength(4)
    expect(imgs[0]).toHaveAccessibleName(/26\.4.*°C.*ปกติ/)
    expect(imgs[1]).toHaveAccessibleName(/กราฟเล็ก.*28.*°C/)
    expect(imgs[2]).toHaveAccessibleName(/ไฟฟ้า.*kWh/)
    expect(imgs[3]).toHaveAccessibleName(/กราฟเต็ม.*28.*°C/)
  })

  it('charts render an empty state, not a flat line, for no data', () => {
    const { container } = render(
      <>
        <Gauge name="อุณหภูมิ" view={view({ value: null })} />
        <MiniChart points={[]} range={[25, 28]} gapMs={MIN} start={T0} end={T0 + MIN} label="a" unit="°C" />
        <BarChart bars={[]} label="b" />
        <LineChart series={[]} unit="°C" label="c" />
      </>,
    )
    expect(screen.getAllByRole('status')).toHaveLength(4)
    expect(container.querySelector('svg polyline, svg rect')).toBeNull()
  })

  it('passes axe', async () => {
    const { container } = render(
      <>
        <Gauge name="อุณหภูมิ" view={view()} />
        <MiniChart points={pts} range={[25, 28]} gapMs={10 * MIN} start={T0} end={T0 + 15 * MIN} label="กราฟเล็ก" unit="°C" />
        <BarChart bars={bars} label="ไฟฟ้า" />
        <LineChart series={series} band={[26, 27]} unit="°C" label="กราฟเต็ม" runs={[{ label: 'ปั๊มน้ำ', spans: [[T0, T0 + 5 * MIN]] }]} />
      </>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })

  it('draws with currentColor or tokens only', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/)
  })
})
