import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { useState } from 'react'
import { axe } from 'vitest-axe'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from './Button'
import { Checkbox } from './Checkbox'
import { IconButton } from './IconButton'
import { Segmented } from './Segmented'
import { Stepper } from './Stepper'
import { StepSlider } from './StepSlider'
import { Switch } from './Switch'
import { Tabs } from './Tabs'
import { PasswordField, SearchField, TextField } from './TextField'

const css = readFileSync('src/styles/f/controls.css', 'utf8')
/** the declarations of every top-level rule (outside @media/@keyframes) whose selector list holds `sel` */
function rule(sel: string): string {
  const flat = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@(?:media|keyframes)[^{]*\{(?:[^{}]*\{[^}]*\})*\s*\}/g, '')
  let out = ''
  for (const m of flat.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (m[1].split(',').some((x) => x.trim() === sel)) out += m[2]
  }
  return out
}

afterEach(() => vi.useRealTimers())

describe('Button', () => {
  it('the icon keeps its size in a narrow button (it shrank to 12.6px once the label stopped wrapping)', () => {
    expect(rule('.f .btn svg')).toMatch(/flex:\s*none/)
  })

  it('every variant has a readable name and role', () => {
    render(
      <>
        <Button variant="primary">หลัก</Button>
        <Button variant="secondary">รอง</Button>
        <Button variant="danger">ลบ</Button>
        <Button variant="quiet">ลบเบา</Button>
        <Button variant="link">ลิงก์</Button>
        <Button variant="done">รับทราบแล้ว</Button>
      </>,
    )
    for (const n of ['หลัก', 'รอง', 'ลบ', 'ลบเบา', 'ลิงก์']) expect(screen.getByRole('button', { name: n })).toBeInTheDocument()
    // done is not a button: a status
    expect(screen.getByRole('status')).toHaveTextContent('รับทราบแล้ว')
    expect(screen.queryByRole('button', { name: 'รับทราบแล้ว' })).toBeNull()
  })

  it('disabled sets the disabled attribute', () => {
    render(<Button variant="primary" disabled>บันทึก</Button>)
    expect(screen.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
  })

  it('busy sets aria-busy, ignores a second press and shows busyText', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<Button variant="primary" busy onClick={onClick}>บันทึก</Button>)
    const b = screen.getByRole('button', { name: 'กำลังส่ง…' })
    expect(b).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(b)
    await userEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
    rerender(<Button variant="primary" busy busyText="กำลังบันทึก…" onClick={onClick}>บันทึก</Button>)
    expect(screen.getByRole('button', { name: 'กำลังบันทึก…' })).toBeInTheDocument()
  })

  it('busy is aria-disabled, not disabled: a focused button keeps focus when the save starts', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<Button variant="primary" onClick={onClick}>บันทึก</Button>)
    const b = screen.getByRole('button', { name: 'บันทึก' })
    b.focus()
    rerender(<Button variant="primary" busy onClick={onClick}>บันทึก</Button>)
    expect(b).not.toBeDisabled()
    expect(b).toHaveAttribute('aria-disabled', 'true')
    expect(document.activeElement).toBe(b)
    await userEvent.keyboard('{Enter}')
    expect(onClick).not.toHaveBeenCalled()
    rerender(<Button variant="primary" onClick={onClick}>บันทึก</Button>)
    expect(b).not.toHaveAttribute('aria-disabled')
  })

  it('a busy submit button does not submit its form', async () => {
    const onSubmit = vi.fn((e: { preventDefault(): void }) => e.preventDefault())
    render(<form onSubmit={onSubmit}><Button variant="primary" type="submit" busy>บันทึก</Button></form>)
    await userEvent.click(screen.getByRole('button'))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('a busy button gets no press or hover look', () => {
    for (const sel of ['.f .btn:active', '.f .btnp:active', '.f .btns:active']) expect(css).toContain(`${sel}:not(:disabled, [aria-busy="true"])`)
  })

  it('shows its icon and calls onClick', async () => {
    const onClick = vi.fn()
    const { container } = render(<Button variant="secondary" icon="phone" onClick={onClick}>โทร</Button>)
    expect(container.querySelector('svg')).not.toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'โทร' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('passes axe', async () => {
    const { container } = render(
      <div>
        <Button variant="primary" icon="ok">บันทึก</Button>
        <Button variant="secondary">รอง</Button>
        <Button variant="done">ทำแล้ว</Button>
        <Button variant="primary" busy>บันทึก</Button>
      </div>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('IconButton', () => {
  it('has the label as its name and fires onClick', async () => {
    const onClick = vi.fn()
    render(<IconButton icon="bell" label="การแจ้งเตือน" onClick={onClick} />)
    await userEvent.click(screen.getByRole('button', { name: 'การแจ้งเตือน' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('IconButton without label is a type error', () => {
    // @ts-expect-error label is required (doc 2 2.6)
    const el = <IconButton icon="bell" />
    expect(el).toBeTruthy()
  })

  it('expanded, dot and count', () => {
    render(<IconButton icon="bell" label="เตือน" expanded={false} dot count={3} />)
    const b = screen.getByRole('button', { name: /เตือน/ })
    expect(b).toHaveAttribute('aria-expanded', 'false')
    expect(b).toHaveAccessibleName('เตือน, 3')
  })

  it('disabled and busy', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<IconButton icon="bell" label="เตือน" disabled onClick={onClick} />)
    expect(screen.getByRole('button', { name: 'เตือน' })).toBeDisabled()
    rerender(<IconButton icon="bell" label="เตือน" busy onClick={onClick} />)
    const b = screen.getByRole('button', { name: 'เตือน' })
    expect(b).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('passes axe', async () => {
    const { container } = render(<IconButton icon="close" label="ปิด" lit tone="pump" dot />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('Switch', () => {
  it('is a switch with the label, toggles and reports the new value', async () => {
    const onChange = vi.fn()
    render(<Switch label="แจ้งเตือน" checked={false} onChange={onChange} />)
    const s = screen.getByRole('switch', { name: 'แจ้งเตือน' })
    expect(s).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(s)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('disabled sets the disabled attribute', () => {
    render(<Switch label="x" checked disabled onChange={() => {}} />)
    expect(screen.getByRole('switch', { name: 'x' })).toBeDisabled()
  })

  it('busy sets aria-busy, ignores presses and does not flip by itself', async () => {
    const onChange = vi.fn()
    render(<Switch label="x" checked={false} busy onChange={onChange} />)
    const s = screen.getByRole('switch', { name: 'x' })
    expect(s).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(s)
    expect(onChange).not.toHaveBeenCalled()
    expect(s).toHaveAttribute('aria-checked', 'false')
  })

  it('Switch locked does not toggle and says why', async () => {
    const onChange = vi.fn()
    render(<Switch label="กันเดินแห้ง" checked locked onChange={onChange} />)
    const s = screen.getByRole('switch', { name: 'กันเดินแห้ง' })
    expect(s).toHaveAttribute('aria-disabled', 'true')
    expect(s).toHaveAccessibleDescription('เปิดเสมอ')
    await userEvent.click(s)
    expect(onChange).not.toHaveBeenCalled()
    expect(s).toHaveAttribute('aria-checked', 'true')
  })

  it('passes axe', async () => {
    const { container } = render(
      <div>
        <Switch label="a" checked onChange={() => {}} />
        <Switch label="b" checked locked onChange={() => {}} />
        <Switch label="c" checked={false} busy onChange={() => {}} />
      </div>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('Checkbox', () => {
  it('is a checkbox with aria-checked and toggles', async () => {
    const onChange = vi.fn()
    render(<Checkbox label="จำฉันไว้" checked={false} onChange={onChange} />)
    const c = screen.getByRole('checkbox', { name: 'จำฉันไว้' })
    expect(c).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(c)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('disabled sets the disabled attribute and does not fire', async () => {
    const onChange = vi.fn()
    render(<Checkbox label="x" checked disabled onChange={onChange} />)
    const c = screen.getByRole('checkbox', { name: 'x' })
    expect(c).toBeDisabled()
    await userEvent.click(c)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('passes axe', async () => {
    const { container } = render(<Checkbox label="x" checked onChange={() => {}} />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

function SegHarness({ start = 'a' }: { start?: 'a' | 'b' | 'c' }) {
  const [v, setV] = useState<'a' | 'b' | 'c'>(start)
  return (
    <Segmented
      label="โหมด"
      value={v}
      onChange={setV}
      options={[
        { value: 'a', text: 'หนึ่ง' },
        { value: 'b', text: 'สอง', icon: 'pump', tone: 'pump' },
        { value: 'c', text: 'สาม' },
      ]}
    />
  )
}

describe('Segmented', () => {
  it('computer: as wide as its content, every option the width of the widest, so no label is cut ("24 …" once)', () => {
    expect(rule('.f.fd .seg')).toMatch(/display:\s*inline-grid/)
    expect(rule('.f.fd .seg')).toMatch(/grid-auto-columns:\s*1fr/)
    expect(rule('.f.fd .seg button')).toMatch(/padding:\s*0 1\.125rem/)
  })

  it('is a radiogroup of radios', async () => {
    render(<SegHarness />)
    expect(screen.getByRole('radiogroup', { name: 'โหมด' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'หนึ่ง' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(screen.getByRole('radio', { name: 'สอง' }))
    expect(screen.getByRole('radio', { name: 'สอง' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'หนึ่ง' })).toHaveAttribute('aria-checked', 'false')
  })

  it('Segmented and Tabs move with arrow keys and wrap', async () => {
    render(<SegHarness start="c" />)
    screen.getByRole('radio', { name: 'สาม' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'หนึ่ง' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'หนึ่ง' })).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('radio', { name: 'สาม' })).toHaveAttribute('aria-checked', 'true')
  })

  it('value null: nothing is checked, no plate, and both options can be chosen', async () => {
    const onChange = vi.fn()
    const { container } = render(<Segmented label="x" value={null} onChange={onChange} options={[{ value: 'a', text: 'ก' }, { value: 'b', text: 'ข' }]} />)
    for (const r of screen.getAllByRole('radio')) expect(r).toHaveAttribute('aria-checked', 'false')
    expect(container.querySelector('.spill')).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'ก' }))
    await userEvent.click(screen.getByRole('radio', { name: 'ข' }))
    expect(onChange.mock.calls).toEqual([['a'], ['b']])
    expect(await axe(container)).toHaveNoViolations()
  })

  it('disabled disables every radio', () => {
    render(<Segmented label="x" value="a" onChange={() => {}} disabled options={[{ value: 'a', text: 'ก' }, { value: 'b', text: 'ข' }]} />)
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  })

  it('passes axe', async () => {
    const { container } = render(<SegHarness />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

function TabsHarness({ start = 'a' }: { start?: string }) {
  const [v, setV] = useState(start)
  return (
    <Tabs
      label="ส่วนของหน้า"
      value={v}
      onChange={setV}
      tabs={[
        { value: 'a', text: 'ภาพรวม' },
        { value: 'b', text: 'ประวัติ', count: 4 },
        { value: 'c', text: 'ตั้งค่า' },
      ]}
    />
  )
}

describe('Tabs', () => {
  it('is a tablist of tabs with aria-selected', async () => {
    render(<TabsHarness />)
    expect(screen.getByRole('tablist', { name: 'ส่วนของหน้า' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'ภาพรวม' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(screen.getByRole('tab', { name: /ประวัติ/ }))
    expect(screen.getByRole('tab', { name: /ประวัติ/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('arrow keys wrap (Segmented and Tabs move with arrow keys and wrap)', async () => {
    render(<TabsHarness start="c" />)
    screen.getByRole('tab', { name: 'ตั้งค่า' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'ภาพรวม' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'ภาพรวม' })).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'ตั้งค่า' })).toHaveAttribute('aria-selected', 'true')
  })

  it('passes axe', async () => {
    const { container } = render(<TabsHarness />)
    expect(await axe(container)).toHaveNoViolations()
  })

  it('renders a sliding indicator element with fallback rule before measurement', () => {
    const { container } = render(<TabsHarness />)
    expect(container.querySelector('.tabs .tind')).not.toBeNull()
    expect(css).toMatch(/\.f \.tabs:not\(\[data-ready\]\) button\[aria-selected="true"\]::before/)
    expect(css).toMatch(/\.f \.tabs > \.tind/)
  })
})

const STEPS = [
  { value: 0, text: 'ทันที' },
  { value: 5, text: '5 นาที' },
  { value: 15, text: '15 นาที' },
]

function SliderHarness({ onValue }: { onValue?: (v: number) => void }) {
  const [v, setV] = useState(0)
  return (
    <StepSlider
      label="เป็นแบบนี้นาน"
      steps={STEPS}
      value={v}
      onChange={(n) => {
        setV(n)
        onValue?.(n)
      }}
    />
  )
}

describe('StepSlider', () => {
  it('is a slider with a worded value and moves one step per arrow', async () => {
    render(<SliderHarness />)
    const s = screen.getByRole('slider', { name: 'เป็นแบบนี้นาน' })
    expect(s).toHaveAttribute('aria-valuetext', 'ทันที')
    s.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(s).toHaveAttribute('aria-valuetext', '5 นาที')
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    expect(s).toHaveAttribute('aria-valuetext', '15 นาที')
    await userEvent.keyboard('{ArrowLeft}')
    expect(s).toHaveAttribute('aria-valuetext', '5 นาที')
  })

  it('the labels under the track can be pressed', async () => {
    const onValue = vi.fn()
    render(<SliderHarness onValue={onValue} />)
    await userEvent.click(screen.getByRole('button', { name: '15 นาที' }))
    expect(onValue).toHaveBeenCalledWith(15)
  })

  it('disabled', () => {
    render(<StepSlider label="x" steps={STEPS} value={0} onChange={() => {}} disabled />)
    expect(screen.getByRole('slider', { name: 'x' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('passes axe', async () => {
    const { container } = render(<SliderHarness />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

function StepHarness({ start = 3, min = 0, max = 5, onStep }: { start?: number; min?: number; max?: number; onStep?: (d: -1 | 1) => void }) {
  const [v, setV] = useState(start)
  return (
    <Stepper
      label="จำนวน"
      value={v}
      text={`${v} ครั้ง`}
      min={min}
      max={max}
      onStep={(d) => {
        onStep?.(d)
        setV((x) => x + d)
      }}
    />
  )
}

describe('Stepper', () => {
  it('is a spinbutton; the buttons step and the ends disable', async () => {
    render(<StepHarness start={4} />)
    const sb = screen.getByRole('spinbutton', { name: 'จำนวน' })
    expect(sb).toHaveAttribute('aria-valuenow', '4')
    expect(sb).toHaveAttribute('aria-valuetext', '4 ครั้ง')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มจำนวน' }))
    expect(sb).toHaveAttribute('aria-valuenow', '5')
    expect(screen.getByRole('button', { name: 'เพิ่มจำนวน' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'ลดจำนวน' })).toBeEnabled()
  })

  it('one tap is one step even when focus moves between the press and the click', () => {
    const onStep = vi.fn()
    render(<StepHarness start={2} max={10} onStep={onStep} />)
    const plus = screen.getByRole('button', { name: 'เพิ่มจำนวน' })
    fireEvent.pointerDown(plus)
    fireEvent.blur(plus)
    fireEvent.pointerUp(plus)
    fireEvent.click(plus)
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('touch order (down, up, leave, then the click) is one step', () => {
    const onStep = vi.fn()
    render(<StepHarness start={2} max={10} onStep={onStep} />)
    const plus = screen.getByRole('button', { name: 'เพิ่มจำนวน' })
    fireEvent.pointerDown(plus)
    fireEvent.pointerUp(plus)
    fireEvent.pointerLeave(plus)
    fireEvent.click(plus)
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('a press that slid off and never clicked does not swallow a later click (keyboard, screen reader)', () => {
    vi.useFakeTimers()
    const onStep = vi.fn()
    render(<StepHarness start={2} max={10} onStep={onStep} />)
    const plus = screen.getByRole('button', { name: 'เพิ่มจำนวน' })
    fireEvent.pointerDown(plus)
    fireEvent.pointerLeave(plus)
    expect(onStep).toHaveBeenCalledTimes(1)
    act(() => void vi.advanceTimersByTime(2000))
    fireEvent.click(plus)
    expect(onStep).toHaveBeenCalledTimes(2)
  })

  it('press, slide off, slide back, release after a pause: the click of that release is still the same tap', () => {
    vi.useFakeTimers()
    const onStep = vi.fn()
    render(<StepHarness start={2} max={10} onStep={onStep} />)
    const plus = screen.getByRole('button', { name: 'เพิ่มจำนวน' })
    fireEvent.pointerDown(plus)
    fireEvent.pointerLeave(plus)
    act(() => void vi.advanceTimersByTime(800))
    fireEvent.pointerUp(plus)
    fireEvent.click(plus)
    expect(onStep).toHaveBeenCalledTimes(1)
  })

  it('a press that was never released is forgotten after a few seconds', () => {
    vi.useFakeTimers()
    const onStep = vi.fn()
    render(<StepHarness start={2} max={10} onStep={onStep} />)
    const plus = screen.getByRole('button', { name: 'เพิ่มจำนวน' })
    fireEvent.pointerDown(plus)
    fireEvent.blur(plus) // the hold ends; the pointer is lost without a pointerup
    act(() => void vi.advanceTimersByTime(6000))
    fireEvent.click(plus)
    expect(onStep).toHaveBeenCalledTimes(2)
  })

  it('a press that ended at max leaves nothing behind for the next click', () => {
    vi.useFakeTimers()
    const onStep = vi.fn()
    render(<StepHarness start={4} max={5} onStep={onStep} />)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'เพิ่มจำนวน' }))
    fireEvent.pointerUp(screen.getByRole('button', { name: 'เพิ่มจำนวน' }))
    expect(onStep).toHaveBeenCalledTimes(1)
    // the button is disabled now, so no click arrives; the minus button works at once
    act(() => void vi.advanceTimersByTime(2000))
    fireEvent.click(screen.getByRole('button', { name: 'ลดจำนวน' }))
    expect(onStep).toHaveBeenCalledTimes(2)
  })

  it('arrow keys on the spinbutton step', async () => {
    render(<StepHarness />)
    const sb = screen.getByRole('spinbutton', { name: 'จำนวน' })
    sb.focus()
    await userEvent.keyboard('{ArrowUp}')
    expect(sb).toHaveAttribute('aria-valuenow', '4')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(sb).toHaveAttribute('aria-valuenow', '2')
  })

  it('Stepper repeats while held and stops at max', () => {
    vi.useFakeTimers()
    const onStep = vi.fn()
    render(<StepHarness start={0} max={5} onStep={onStep} />)
    const plus = screen.getByRole('button', { name: 'เพิ่มจำนวน' })
    fireEvent.pointerDown(plus)
    expect(onStep).toHaveBeenCalledTimes(1) // the press itself
    act(() => void vi.advanceTimersByTime(399))
    expect(onStep).toHaveBeenCalledTimes(1) // nothing before 400 ms
    act(() => void vi.advanceTimersByTime(1))
    expect(onStep).toHaveBeenCalledTimes(2) // then at 400 ms ...
    act(() => void vi.advanceTimersByTime(100))
    expect(onStep).toHaveBeenCalledTimes(3) // ... and every 100 ms
    for (let i = 0; i < 50; i++) act(() => void vi.advanceTimersByTime(100)) // runs into max (5) and stops
    expect(onStep).toHaveBeenCalledTimes(5)
    expect(screen.getByRole('spinbutton')).toHaveAttribute('aria-valuenow', '5')
    fireEvent.pointerUp(plus)
  })

  it('Stepper stops repeating at the end and ignores the right button', () => {
    vi.useFakeTimers()
    const onStep = vi.fn()
    render(<Stepper label="จำนวน" value={5} text="5" min={0} max={5} onStep={onStep} />)
    const plus = screen.getByRole('button', { name: 'เพิ่มจำนวน' })
    fireEvent.pointerDown(plus)
    act(() => void vi.advanceTimersByTime(1000))
    expect(onStep).not.toHaveBeenCalled()
    fireEvent.pointerUp(plus)
    // one step left, the parent does not follow (value stays 4): the hold must not run past max
    const again = vi.fn()
    const { unmount } = render(<Stepper label="อีกอัน" value={4} text="4" min={0} max={5} onStep={again} />)
    const plus2 = screen.getByRole('button', { name: 'เพิ่มอีกอัน' })
    fireEvent.pointerDown(plus2, { button: 2 })
    act(() => void vi.advanceTimersByTime(1000))
    expect(again).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    unmount()
  })

  it('stops when the press is released', () => {
    vi.useFakeTimers()
    const onStep = vi.fn()
    render(<StepHarness start={0} max={50} onStep={onStep} />)
    const plus = screen.getByRole('button', { name: 'เพิ่มจำนวน' })
    fireEvent.pointerDown(plus)
    act(() => void vi.advanceTimersByTime(600))
    fireEvent.pointerUp(plus)
    const n = onStep.mock.calls.length
    act(() => void vi.advanceTimersByTime(1000))
    expect(onStep).toHaveBeenCalledTimes(n)
  })

  it('busy sets aria-busy and ignores presses', async () => {
    const onStep = vi.fn()
    render(<Stepper label="จำนวน" value={3} text="3" min={0} max={9} busy onStep={onStep} />)
    expect(screen.getByRole('group', { name: 'จำนวน' })).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มจำนวน' }))
    expect(onStep).not.toHaveBeenCalled()
  })

  it('passes axe', async () => {
    const { container } = render(<StepHarness />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

function Field(p: Partial<React.ComponentProps<typeof TextField>>) {
  const [v, setV] = useState('abc')
  return <TextField label="ชื่อบ่อ" value={v} onChange={setV} {...p} />
}

describe('TextField', () => {
  it('has a label, takes typing and reports strings', async () => {
    const onChange = vi.fn()
    render(<TextField label="ชื่อบ่อ" value="" onChange={onChange} placeholder="เช่น บ่อ 1" />)
    await userEvent.type(screen.getByRole('textbox', { name: 'ชื่อบ่อ' }), 'ก')
    expect(onChange).toHaveBeenCalledWith('ก')
  })

  it('help is linked with aria-describedby', () => {
    render(<Field help="ไม่เกิน 20 ตัวอักษร" />)
    expect(screen.getByRole('textbox', { name: 'ชื่อบ่อ' })).toHaveAccessibleDescription('ไม่เกิน 20 ตัวอักษร')
  })

  it('TextField error sets aria-invalid and links the message with aria-describedby', () => {
    render(<Field help="ช่วย" error="ชื่อซ้ำ" />)
    const i = screen.getByRole('textbox', { name: 'ชื่อบ่อ' })
    expect(i).toHaveAttribute('aria-invalid', 'true')
    expect(i).toHaveAccessibleDescription('ชื่อซ้ำ') // the error stands in for the help
    expect(i).toHaveValue('abc') // what was typed stays
  })

  it('disabled sets the disabled attribute', () => {
    render(<Field disabled />)
    expect(screen.getByRole('textbox', { name: 'ชื่อบ่อ' })).toBeDisabled()
  })

  it('lockedReason is read out and the field cannot be changed', async () => {
    render(<Field lockedReason="ร้านล็อกค่านี้ไว้" />)
    const i = screen.getByRole('textbox', { name: 'ชื่อบ่อ' })
    expect(i).toHaveAccessibleDescription('ร้านล็อกค่านี้ไว้')
    expect(i).toHaveAttribute('aria-disabled', 'true')
    await userEvent.type(i, 'x')
    expect(i).toHaveValue('abc')
  })

  it('passes axe', async () => {
    const { container } = render(
      <div>
        <Field help="ช่วย" />
        <Field error="ผิด" />
        <Field disabled />
        <Field lockedReason="ล็อก" />
      </div>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('PasswordField', () => {
  function Pw() {
    const [v, setV] = useState('fixture-value')
    return <PasswordField label="รหัสผ่าน" value={v} onChange={setV} autoComplete="current-password" />
  }

  it('PasswordField eye button toggles type and keeps focus', async () => {
    render(<Pw />)
    const input = screen.getByLabelText('รหัสผ่าน')
    expect(input).toHaveAttribute('type', 'password')
    const eye = screen.getByRole('button', { name: 'แสดงรหัสผ่าน' })
    expect(eye).toHaveAttribute('aria-pressed', 'false')
    input.focus()
    await userEvent.click(eye)
    expect(input).toHaveAttribute('type', 'text')
    expect(input).toHaveFocus() // a mouse press on the eye does not steal focus from the field
    expect(screen.getByRole('button', { name: 'ซ่อนรหัสผ่าน' })).toHaveAttribute('aria-pressed', 'true')
    // from the keyboard the eye keeps focus
    screen.getByRole('button', { name: 'ซ่อนรหัสผ่าน' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(input).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'แสดงรหัสผ่าน' })).toHaveFocus()
  })

  it('error is linked and the field is invalid', () => {
    render(<PasswordField label="รหัสผ่าน" value="" onChange={() => {}} autoComplete="new-password" error="สั้นไป" />)
    const i = screen.getByLabelText('รหัสผ่าน')
    expect(i).toHaveAttribute('aria-invalid', 'true')
    expect(i).toHaveAccessibleDescription('สั้นไป')
    expect(i).toHaveAttribute('autocomplete', 'new-password')
  })

  it('passes axe', async () => {
    const { container } = render(<Pw />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('SearchField', () => {
  function Search({ shortcut }: { shortcut?: 'Ctrl K' }) {
    const [v, setV] = useState('')
    return <SearchField label="ค้นหาอุปกรณ์" value={v} onChange={setV} placeholder="ค้นหา" onClear={() => setV('')} shortcut={shortcut} />
  }

  it('has a name, shows the clear button only with text, and clears', async () => {
    render(<Search />)
    const i = screen.getByRole('searchbox', { name: 'ค้นหาอุปกรณ์' })
    expect(screen.queryByRole('button', { name: 'ล้างคำค้น' })).toBeNull()
    await userEvent.type(i, 'บ่อ')
    expect(i).toHaveValue('บ่อ')
    await userEvent.click(screen.getByRole('button', { name: 'ล้างคำค้น' }))
    expect(i).toHaveValue('')
  })

  it('shows the shortcut hint when given', () => {
    render(<Search shortcut="Ctrl K" />)
    expect(screen.getByText('Ctrl K')).toBeInTheDocument()
  })

  it('passes axe', async () => {
    const { container } = render(<Search shortcut="Ctrl K" />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('controls.css', () => {
  it('.fd makes the primary button 36px tall, phone 52px', () => {
    expect(rule('.f .btnp')).toMatch(/min-height:\s*3\.25rem/) // 52px
    expect(rule('.f.fd .btnp')).toMatch(/min-height:\s*2\.25rem/) // 36px
  })

  it('the phone keeps 44px tap areas and the computer 24px', () => {
    expect(rule('.f .abtn')).toMatch(/width:\s*2\.75rem/)
    expect(rule('.f.fd .abtn')).toMatch(/width:\s*2\.25rem/)
    expect(rule('.f .seg button')).toMatch(/min-height:\s*2\.75rem/)
    expect(rule('.f.fd .seg button')).toMatch(/min-height:\s*2rem/)
    expect(rule('.f .stp button')).toMatch(/width:\s*2\.75rem/)
    expect(rule('.f.fd .stp button')).toMatch(/width:\s*2\.5rem/)
  })

  it('phone press areas of the slider, eye and clear are at least 44px', () => {
    const rem = (v: string) => parseFloat(v)
    // slider track: the only drag target
    const sh = rem(rule('.f .sldw').match(/height:\s*([\d.]+)rem/)![1])
    expect(sh).toBe(1.875) // the drawn row does not move
    expect(sh + 2 * rem(rule('.f .sldw::after').match(/inset:\s*-([\d.]+)rem/)![1])).toBeGreaterThanOrEqual(2.75)
    // desk keeps its original sizes
    expect(rule('.f.fd .sldw::after')).toMatch(/inset:\s*0\b/)
    expect(rule('.f.fd .sldl button::after')).toMatch(/inset:\s*-\.3125rem -\.375rem/)
    // a slider label: its height plus the ::after growth on both sides
    const lab = rem(rule('.f .sldl button').match(/min-height:\s*([\d.]+)rem/)![1])
    const labGrow = rem(rule('.f .sldl button::after').match(/inset:\s*-([\d.]+)rem/)![1])
    expect(lab + 2 * labGrow).toBeGreaterThanOrEqual(2.75)
    // eye and clear: icon (20 / 18px) plus the ::after growth
    const eye = rem(rule('.f .eye::after').match(/inset:\s*-([\d.]+)rem/)![1])
    const clr = rem(rule('.f .srch .x::after').match(/inset:\s*-([\d.]+)rem/)![1])
    expect(20 / 16 + 2 * eye).toBeGreaterThanOrEqual(2.75)
    expect(18 / 16 + 2 * clr).toBeGreaterThanOrEqual(2.75)
  })

  it('a busy button stays readable, a disabled one fades (F-System board .wait)', () => {
    expect(rule('.f .btn:disabled')).toMatch(/opacity:\s*\.4/)
    expect(rule('.f .btn[aria-busy="true"]')).toMatch(/opacity:\s*\.85/)
  })

  it('the computer Segmented rail has the 10px corner of doc 2 4.5', () => {
    expect(rule('.f.fd .seg')).toMatch(/border-radius:\s*\.625rem/)
  })

  it('the computer Segmented words are 13px, as on the board', () => {
    expect(rule('.f.fd .seg button')).toMatch(/font-size:\s*\.8125rem/)
  })

  it('the small link button is a link, not a filled pill', () => {
    const r = rule('.f .btnsm.lnk')
    expect(r).toMatch(/background:\s*none/)
    expect(r).toMatch(/color:\s*var\(--primary-ink\)/)
  })

  it('hover only where hover exists', () => {
    expect(css).toMatch(/@media \(hover:\s*hover\)/)
    // take out the @media (hover:hover){...} blocks: no :hover may be left outside them
    const outside = css.replace(/@media \(hover:\s*hover\)\s*\{(?:[^{}]*\{[^}]*\})*\s*\}/g, '')
    expect(outside).not.toContain(':hover')
  })
})
