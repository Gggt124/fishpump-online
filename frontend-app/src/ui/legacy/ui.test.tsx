import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import type { GaugeView } from '@/domain/pond'
import { phrase } from '@/test/phrase'
import { setReducedMotion } from '@/test/setup'
import { BottomNavView } from './BottomNav'
import { BarChart } from './BarChart'
import { Button } from './Button'
import { Gauge } from './Gauge'
import { MiniChart } from './MiniChart'
import { PowerCard } from './PowerCard'
import { Segmented } from './Segmented'
import { Sheet } from './Sheet'
import { Stepper } from './Stepper'
import { Switch } from './Switch'
import { Tag } from './Tag'
import { Ticker } from '@/ui/Ticker'
import { Tile } from './Tile'

const temp: GaugeView = { value: 26.4, ts: 1, unit: '°C', range: [24, 28], rangeSet: true, scale: [20, 32], level: 'ok', stale: false, fault: false }

test.each([
  ['ok', 'ปกติ'],
  ['warn', 'สูง'],
  ['bad', 'อันตราย'],
  ['off', 'ค่าเก่า'],
] as const)('a %s Tag shows an icon and a word', (level, word) => {
  render(<Tag level={level}>{word}</Tag>)
  const tag = screen.getByText(word)
  expect(tag).toHaveClass('tag', level)
  expect(tag.querySelector('.i')).not.toBeNull()
})

test('Gauge says the value, the unit and the range', () => {
  render(<Gauge name="อุณหภูมิน้ำ" view={temp} />)
  expect(screen.getByRole('img', { name: 'อุณหภูมิน้ำ 26.4 องศา อยู่ในช่วงปกติ 24 ถึง 28' })).toBeInTheDocument()
  expect(screen.getByText('ปกติ 24–28°')).toBeInTheDocument()
  expect(screen.getByText('ปกติ', { selector: '.tag' })).toBeInTheDocument()
})

test('Gauge above the range says so with a warning tag', () => {
  render(<Gauge name="อุณหภูมิน้ำ" view={{ ...temp, value: 29.3, level: 'warn' }} />)
  expect(screen.getByRole('img', { name: 'อุณหภูมิน้ำ 29.3 องศา สูงกว่าช่วงปกติ 24 ถึง 28' })).toBeInTheDocument()
  expect(screen.getByText('สูง', { selector: '.tag' })).toHaveClass('warn')
})

test('Gauge for pH uses one decimal and no degree sign', () => {
  render(<Gauge name="ค่า pH" view={{ value: 7.64, ts: 1, unit: 'pH', range: [7, 8.2], rangeSet: true, scale: [6, 9], level: 'ok', stale: false, fault: false }} />)
  expect(screen.getByRole('img', { name: 'ค่า pH 7.6 อยู่ในช่วงปกติ 7.0 ถึง 8.2' })).toBeInTheDocument()
  expect(screen.getByText('ปกติ 7.0–8.2')).toBeInTheDocument()
})

test('Gauge says "ยังไม่ได้ตั้ง" when rangeSet is false', () => {
  render(<Gauge name="อุณหภูมิน้ำ" view={{ ...temp, rangeSet: false }} />)
  expect(screen.getByText(phrase('ปกติ 24–28° · ยังไม่ได้ตั้ง'))).toBeInTheDocument()
})

test('Gauge with no value says "ยังไม่มีข้อมูล" and never 0', () => {
  const { container } = render(<Gauge name="อุณหภูมิน้ำ" view={{ ...temp, value: null, ts: null, level: 'none', stale: true }} />)
  expect(screen.getByRole('img', { name: 'อุณหภูมิน้ำ ยังไม่มีข้อมูล' })).toBeInTheDocument()
  expect(container.textContent).not.toMatch(/\b0(\.0)?\b/)
  expect(container.textContent).toContain('ยังไม่มีข้อมูล')
})

test('Gauge with a sensor that does not answer says so instead of "ยังไม่มีข้อมูล"', () => {
  const { container } = render(<Gauge name="อุณหภูมิน้ำ" view={{ ...temp, value: null, ts: null, level: 'none', stale: true, fault: true }} />)
  expect(screen.getByRole('img', { name: 'อุณหภูมิน้ำ เซนเซอร์ไม่ตอบ' })).toBeInTheDocument()
  expect(container.textContent).toContain('เซนเซอร์ไม่ตอบ')
  expect(container.textContent).not.toContain('ยังไม่มีข้อมูล')
})

test('a gauge that shows the sensor fault in its centre has no fault chip in its head', () => {
  const { container } = render(<Gauge name="อุณหภูมิน้ำ" view={{ ...temp, value: null, ts: null, level: 'none', stale: true, fault: true }} />)
  expect(container.querySelector('.mtop .tag')).toBeNull()
  expect(container.querySelector('.mtop')!.textContent).toBe('อุณหภูมิน้ำ')
})

test('a gauge with no data and no fault keeps its head chip', () => {
  const { container } = render(<Gauge name="อุณหภูมิน้ำ" view={{ ...temp, value: null, ts: null, level: 'none', stale: true }} />)
  expect(container.querySelector('.mtop .tag')).toHaveTextContent('ไม่มีข้อมูล')
})

test('a gauge head wraps instead of overflowing, and its title never breaks', () => {
  const { container } = render(<Gauge name="ค่า pH" view={temp} />)
  expect(container.querySelector('.mtop')).toHaveClass('canwrap')
  expect(container.querySelector('.mname')).toHaveClass('nb')
})

test('the gauge range line breaks only at the dot', () => {
  const { container } = render(<Gauge name="อุณหภูมิน้ำ" view={{ ...temp, rangeSet: false }} />)
  expect([...container.querySelectorAll('.glbl .nb')].map((e) => e.textContent)).toEqual(['ปกติ 24–28°', 'ยังไม่ได้ตั้ง'])
})

test('a power row with a meter fault has no bar and the words on one line', () => {
  const { container } = render(<PowerCard pumpW={null} chillerW={620} stale={false} fault={{ pump: true, chiller: false }} />)
  const [pump, chiller] = [...container.querySelectorAll('.prow')]
  expect(pump.querySelector('.bar')).toBeNull()
  expect(pump.querySelector('.pfault')).toHaveTextContent('มิเตอร์ไม่ตอบ')
  expect(pump.querySelector('.pfault .nb')).not.toBeNull()
  expect(chiller.querySelector('.bar')).not.toBeNull()
  expect(chiller.querySelector('.pfault')).toBeNull()
})

test('PowerCard says the meter does not answer where watts would be', () => {
  render(<PowerCard pumpW={null} chillerW={null} stale={false} fault={{ pump: true, chiller: false }} />)
  expect(screen.getByText('มิเตอร์ไม่ตอบ')).toBeInTheDocument()
  expect(screen.getAllByText('–').length).toBeGreaterThanOrEqual(1)
})

test('a stale Gauge carries the old-value tag', () => {
  render(<Gauge name="อุณหภูมิน้ำ" view={{ ...temp, stale: true }} />)
  expect(screen.getByText('ค่าเก่า', { selector: '.tag' })).toHaveClass('off')
})

test('a pump Tile that runs has the ripple and says what a tap does', async () => {
  const onPress = vi.fn()
  render(<Tile kind="pump" view={{ level: 'ok', state: 'ทำงาน', sub: 'พักในอีก 12:40 นาที', action: 'stop' }} onPress={onPress} />)
  const btn = screen.getByRole('button', { name: 'ปั๊มน้ำ ทำงาน พักในอีก 12:40 นาที แตะเพื่อหยุด' })
  expect(btn.querySelector('.rp')).not.toBeNull()
  await userEvent.click(btn)
  expect(onPress).toHaveBeenCalledTimes(1)
})

test('a disabled Tile is not a button', () => {
  render(<Tile kind="pump" view={{ level: 'off', state: 'ไม่ทราบ', sub: 'ล่าสุด: ทำงาน', action: null }} disabled />)
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.getByText('ปั๊มน้ำ').closest('.tile')).toHaveAttribute('aria-disabled', 'true')
})

test('reduced motion stops the ripple, the pulse and the ticker', () => {
  setReducedMotion(true)
  render(
    <>
      <Tile kind="pump" view={{ level: 'ok', state: 'ทำงาน', sub: '', action: 'stop' }} onPress={() => {}} />
      <Button variant="danger" pulse>ปลดล็อก</Button>
      <Ticker value={800} from={780} />
    </>,
  )
  expect(document.querySelector('.rp')).toBeNull()
  expect(screen.getByRole('button', { name: 'ปลดล็อก' })).not.toHaveClass('pulse')
  expect(screen.getByText('800')).toBeInTheDocument()
})

test('only one pulsing button may render per screen', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <>
      <Button variant="danger" pulse>หนึ่ง</Button>
      <Button variant="danger" pulse>สอง</Button>
    </>,
  )
  expect(screen.getByRole('button', { name: 'หนึ่ง' })).toHaveClass('pulse')
  expect(screen.getByRole('button', { name: 'สอง' })).not.toHaveClass('pulse')
  expect(err).toHaveBeenCalled()
  err.mockRestore()
})

test('a busy Button cannot be pressed and says it is working', () => {
  render(<Button variant="primary" busy>หยุดปั๊ม</Button>)
  const b = screen.getByRole('button')
  expect(b).toBeDisabled()
  expect(b).toHaveAttribute('aria-busy', 'true')
  expect(b).toHaveTextContent('กำลังส่ง…')
})

test('buttons use the tall button class', () => {
  render(<Button variant="secondary">ไม่หยุด</Button>)
  expect(screen.getByRole('button')).toHaveClass('btn', 'sec')
})

test('Ticker starts from the old value, not from 0', () => {
  render(<Ticker value={800} from={780} />)
  expect(screen.getByText(/^(780|800)$/)).toBeInTheDocument()
  expect(screen.queryByText('0')).toBeNull()
})

test('PowerCard shows the total and both meters, and a dash for a missing one', () => {
  setReducedMotion(true)
  render(<PowerCard pumpW={180} chillerW={null} stale={false} />)
  expect(screen.getByText('ไฟฟ้าตอนนี้')).toBeInTheDocument()
  expect(screen.getByText('180 W')).toBeInTheDocument()
  expect(screen.getByText('–')).toBeInTheDocument()
})

test('MiniChart draws a dashed line over a gap', () => {
  const pts = [
    { ts: 0, value: 26 }, { ts: 60_000, value: 26.2 },
    { ts: 600_000, value: 26.4 }, { ts: 660_000, value: 26.3 },
  ]
  const { container } = render(<MiniChart points={pts} range={[24, 28]} gapMs={120_000} start={0} end={660_000} label="กราฟ" unit="°" />)
  expect(screen.getByRole('img', { name: 'กราฟ' })).toBeInTheDocument()
  expect(container.querySelectorAll('[data-gap]')).toHaveLength(1)
  expect(container.querySelectorAll('[data-line]')).toHaveLength(2)
})

test('MiniChart draws a dashed line to the end when data stopped', () => {
  const pts = [{ ts: 0, value: 26 }, { ts: 60_000, value: 26.2 }]
  const { container } = render(<MiniChart points={pts} range={[24, 28]} gapMs={120_000} start={0} end={3_600_000} label="กราฟ" unit="°" />)
  expect(container.querySelectorAll('[data-gap]')).toHaveLength(1)
})

test('Sheet is a modal dialog that closes on Escape', async () => {
  const onClose = vi.fn()
  render(<Sheet open labelledBy="t" onClose={onClose}><h3 id="t">หยุดปั๊มน้ำไหม?</h3><button>ไม่หยุด</button></Sheet>)
  expect(screen.getByRole('dialog', { name: 'หยุดปั๊มน้ำไหม?' })).toHaveAttribute('aria-modal', 'true')
  await userEvent.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalled()
})

test('BottomNav marks the current tab and shows the badge', () => {
  render(<MemoryRouter><BottomNavView current="pond" badge={2} /></MemoryRouter>)
  expect(screen.getByRole('link', { name: 'บ่อ' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: /แจ้งเตือน/ })).toHaveTextContent('2')
})


test('a stale pump tile has no ripple', () => {
  render(<Tile kind="pump" view={{ level: 'ok', state: 'ทำงาน', sub: 'ค่าเก่า · 14:58 น.', action: 'stop', stale: true }} onPress={() => {}} />)
  expect(document.querySelector('.rp')).toBeNull()
  expect(screen.getByRole('button', { name: /ค่าเก่า · 14:58 น\./ })).toBeInTheDocument()
})

test('Sheet keeps focus where the user put it when the parent re-renders with a new onClose', async () => {
  const { rerender } = render(
    <Sheet open labelledBy="t" onClose={() => {}}><h3 id="t">x</h3><button>หนึ่ง</button><button>สอง</button></Sheet>,
  )
  expect(screen.getByRole('button', { name: 'หนึ่ง' })).toHaveFocus()
  screen.getByRole('button', { name: 'สอง' }).focus()
  rerender(<Sheet open labelledBy="t" onClose={() => {}}><h3 id="t">x</h3><button>หนึ่ง</button><button>สอง</button></Sheet>)
  expect(screen.getByRole('button', { name: 'สอง' })).toHaveFocus()
})

test('Sheet Escape calls the latest onClose', async () => {
  const first = vi.fn()
  const second = vi.fn()
  const { rerender } = render(<Sheet open labelledBy="t" onClose={first}><h3 id="t">x</h3><button>หนึ่ง</button></Sheet>)
  rerender(<Sheet open labelledBy="t" onClose={second}><h3 id="t">x</h3><button>หนึ่ง</button></Sheet>)
  await userEvent.keyboard('{Escape}')
  expect(first).not.toHaveBeenCalled()
  expect(second).toHaveBeenCalledTimes(1)
})

test('a gauge card carries the class that aligns its arc with its neighbour', () => {
  const { container } = render(<Gauge name="อุณหภูมิน้ำ" view={temp} />)
  expect(container.firstElementChild).toHaveClass('card', 'gcard')
})

test('the power card is a container the rows can query', () => {
  const { container } = render(<PowerCard pumpW={1} chillerW={1} stale={false} />)
  expect(container.querySelector('section')).toHaveClass('pwrc')
})

test('BarChart skips null bars and names its range', () => {
  const bars = [
    { ts: 0, pumpWh: 100, chillerWh: 500 },
    { ts: 3_600_000, pumpWh: null, chillerWh: null },
    { ts: 7_200_000, pumpWh: 200, chillerWh: null },
  ]
  const { container } = render(<BarChart bars={bars} label="กราฟแท่งไฟที่ใช้" />)
  expect(screen.getByRole('img', { name: 'กราฟแท่งไฟที่ใช้ ต่ำสุด 0.2 ถึงสูงสุด 0.6 kWh ต่อแท่ง' })).toBeInTheDocument()
  expect(container.querySelectorAll('[data-bar="chiller"]')).toHaveLength(1)
  expect(container.querySelectorAll('[data-bar="pump"]')).toHaveLength(2)
})

test('BarChart with nothing to draw says there is no data', () => {
  const { container } = render(<BarChart bars={[{ ts: 0, pumpWh: null, chillerWh: null }]} label="กราฟแท่งไฟที่ใช้" />)
  expect(screen.getByRole('img', { name: 'กราฟแท่งไฟที่ใช้ ยังไม่มีข้อมูล' })).toBeInTheDocument()
  expect(container.querySelectorAll('rect')).toHaveLength(0)
})

test('MiniChart takes a height and labels for the ends of the normal band', () => {
  const { container } = render(<MiniChart points={[{ ts: 0, value: 7.6 }, { ts: 60_000, value: 7.7 }]} range={[7, 8.2]} gapMs={120_000} start={0} end={60_000} label="กราฟ" unit="" height={100} bandLabels={['7.0', '8.2']} />)
  expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 -6 326 112')
  expect(screen.getByText('7.0')).toBeInTheDocument()
  expect(screen.getByText('8.2')).toBeInTheDocument()
})

test('Stepper buttons are 48 px, named, and disabled at the ends', async () => {
  const onStep = vi.fn()
  const { rerender } = render(<Stepper label="ค่าไฟ" value={5} text="5.00 บาท" onStep={onStep} min={false} max={false} />)
  const less = screen.getByRole('button', { name: 'ลดค่าไฟ' })
  const more = screen.getByRole('button', { name: 'เพิ่มค่าไฟ' })
  for (const b of [less, more]) {
    expect(b).toHaveStyle({ minHeight: '48px', minWidth: '48px' })
    expect(b).toBeEnabled()
  }
  expect(screen.getByText('5.00 บาท')).toHaveAttribute('aria-live', 'polite')
  await userEvent.click(more)
  await userEvent.click(less)
  expect(onStep.mock.calls).toEqual([[1], [-1]])
  rerender(<Stepper label="ค่าไฟ" value={1} text="1.00 บาท" onStep={onStep} min max={false} />)
  expect(screen.getByRole('button', { name: 'ลดค่าไฟ' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'เพิ่มค่าไฟ' })).toBeEnabled()
  rerender(<Stepper label="ค่าไฟ" value={15} text="15.00 บาท" onStep={onStep} min={false} max />)
  expect(screen.getByRole('button', { name: 'เพิ่มค่าไฟ' })).toBeDisabled()
})

test('Switch and Segmented expose their roles and checked state', async () => {
  const onSwitch = vi.fn()
  const onSeg = vi.fn()
  render(
    <>
      <Switch label="ให้ภาพขยับ" checked onChange={onSwitch} />
      <Segmented label="ธีม" value="a" options={[{ value: 'a', text: 'สว่าง' }, { value: 'b', text: 'มืด' }]} onChange={onSeg} />
    </>,
  )
  const sw = screen.getByRole('switch', { name: 'ให้ภาพขยับ' })
  expect(sw).toHaveAttribute('aria-checked', 'true')
  await userEvent.click(sw)
  expect(onSwitch).toHaveBeenCalledWith(false)
  const group = screen.getByRole('radiogroup', { name: 'ธีม' })
  expect(within(group).getByRole('radio', { name: 'สว่าง' })).toBeChecked()
  expect(within(group).getByRole('radio', { name: 'มืด' })).not.toBeChecked()
  await userEvent.click(within(group).getByRole('radio', { name: 'มืด' }))
  expect(onSeg).toHaveBeenCalledWith('b')
})

test('a disabled Switch does not change', async () => {
  const onChange = vi.fn()
  render(<Switch label="x" checked={false} onChange={onChange} disabled />)
  await userEvent.click(screen.getByRole('switch', { name: 'x' }))
  expect(onChange).not.toHaveBeenCalled()
})
