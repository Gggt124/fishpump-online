import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { PumpButton } from './PumpButton'

describe('PumpButton', () => {
  test('renders on state with aria-pressed="true", ripple rings, and fires onClick', async () => {
    const onClick = vi.fn()
    const { container } = render(
      <div className="f">
        <PumpButton state="on" label="ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด" onClick={onClick} />
      </div>,
    )
    const btn = screen.getByRole('button', { name: 'ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด' })
    expect(btn).toHaveClass('pbtn', 'on')
    expect(btn).toHaveAttribute('aria-pressed', 'true')
    expect(btn).toHaveAttribute('data-card-action')
    expect(container.querySelectorAll('.rip i')).toHaveLength(3)
    await userEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  test('renders off state with aria-pressed="false" and no ripple or spinner', () => {
    const { container } = render(<PumpButton state="off" label="ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด" onClick={() => {}} />)
    const btn = screen.getByRole('button', { name: 'ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด' })
    expect(btn).toHaveClass('pbtn', 'off')
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    expect(container.querySelector('.rip')).toBeNull()
    expect(container.querySelector('.pbtn-spin')).toBeNull()
  })

  test('busy state keeps button focusable with aria-busy="true" and ignores clicks', async () => {
    const onClick = vi.fn()
    const { container } = render(<PumpButton state="busy" label="กำลังส่งคำสั่งปั๊มน้ำ" onClick={onClick} />)
    const btn = screen.getByRole('button', { name: 'กำลังส่งคำสั่งปั๊มน้ำ' })
    expect(btn).toBeEnabled()
    expect(btn).toHaveAttribute('aria-busy', 'true')
    expect(btn).toHaveAttribute('aria-disabled', 'true')
    expect(container.querySelector('.pbtn-spin')).not.toBeNull()
    await userEvent.click(btn)
    expect(onClick).not.toHaveBeenCalled()
  })

  test('locked state still allows click (opens pump details) and shows lock state', async () => {
    const onClick = vi.fn()
    render(<PumpButton state="locked" label="ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก" onClick={onClick} />)
    const btn = screen.getByRole('button', { name: 'ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก' })
    expect(btn).toHaveClass('pbtn', 'locked')
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  test('dead state disables the button and has no axe violations across all states', async () => {
    const r = render(
      <div className="f">
        <PumpButton state="on" label="เปิด" onClick={() => {}} />
        <PumpButton state="off" label="ปิด" onClick={() => {}} />
        <PumpButton state="busy" label="รอ" onClick={() => {}} />
        <PumpButton state="locked" label="ล็อก" onClick={() => {}} />
        <PumpButton state="dead" label="ออฟไลน์" onClick={() => {}} />
      </div>,
    )
    expect(screen.getByRole('button', { name: 'ออฟไลน์' })).toBeDisabled()
    expect(await axe(r.container)).toHaveNoViolations()
  })
})
