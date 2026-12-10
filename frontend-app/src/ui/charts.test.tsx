import { fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { axe } from 'vitest-axe'
import { describe, expect, it } from 'vitest'
import type { GaugeView } from '@/domain/pond'
import { BarChart } from './BarChart'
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
  it('is an image with name, value, unit and status word; in range is ok, no dot', () => {
    const { container } = render(<Gauge name="อุณหภูมิ" view={view()} />)
    const img = screen.getByRole('img')
    expect(img).toHaveAccessibleName(/อุณหภูมิ.*26\.4.*°C.*ปกติ/)
    expect(container.querySelector('.sword.ok')).not.toBeNull()
    expect(container.querySelector('circle')).toBeNull()
    expect(container).toHaveTextContent('ช่วงปกติ 24–28')
  })

  it('goes bad all over when out of range, with a word', () => {
    const { container } = render(<Gauge name="pH" view={view({ value: 9.1, unit: 'pH', range: [7, 8.2], scale: [6, 9], level: 'warn' })} />)
    expect(container.querySelector('.gauge')).toHaveClass('bad')
    expect(container.querySelector('.sword.bad')).toHaveTextContent('สูง')
    expect(screen.getByRole('img')).toHaveAccessibleName(/สูง/)
  })

  it('stale is off and says so; no value shows an empty state, not a 0', () => {
    const { container, rerender } = render(<Gauge name="อุณหภูมิ" view={view({ stale: true })} />)
    expect(container.querySelector('.sword.off')).toHaveTextContent('ค่าเก่า')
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
    expect(container).toHaveTextContent('ปั๊มน้ำ')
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
