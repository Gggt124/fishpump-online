import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { axe } from 'vitest-axe'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AlertStrip } from './AlertStrip'
import { Badge, StatusChip } from './Badge'
import { Empty, Progress, Skeleton, Spinner } from './Feedback'
import { FilterChip, FilterTile } from './FilterChip'
import { Icon } from './Icon'
import { Note } from './Note'
import { StatusHero } from './StatusHero'
import { StatusWord } from './StatusWord'
import { setViewportWidth } from '@/test/setup'
import { ToastHost, useToast } from './Toast'

const css = readFileSync('src/styles/f/status.css', 'utf8')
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

describe('StatusWord', () => {
  it('always renders icon + word', () => {
    for (const level of ['ok', 'warn', 'bad', 'off'] as const) {
      const { container, unmount } = render(<StatusWord level={level}>คำ {level}</StatusWord>)
      expect(container.querySelector('svg')).not.toBeNull()
      expect(container).toHaveTextContent(`คำ ${level}`)
      unmount()
    }
  })

  it('takes another icon, and warn uses the warn colour, not the icon tone', () => {
    const { container } = render(<StatusWord level="warn" icon="temp">ร้อน</StatusWord>)
    expect(container.querySelector('.sword')).toHaveClass('warn')
    expect(rule('.f .sword.warn')).toMatch(/color:\s*var\(--warn\)/)
  })
})

describe('Badge and StatusChip', () => {
  it('Badge shows an icon and the word at every level; lock says เปิดเสมอ', () => {
    const { container } = render(
      <>
        <Badge level="ok">ปกติ</Badge>
        <Badge level="warn">เฝ้า</Badge>
        <Badge level="bad">อันตราย</Badge>
        <Badge level="blue">ใหม่</Badge>
        <Badge level="off">ไม่เด้ง</Badge>
        <Badge level="lock" />
      </>,
    )
    const all = container.querySelectorAll('.badge')
    expect(all).toHaveLength(6)
    all.forEach((b) => expect(b.querySelector('svg')).not.toBeNull())
    expect(all[5]).toHaveTextContent('เปิดเสมอ')
  })

  it('StatusChip is the desk chip; off and lock have a border instead of a fill', () => {
    const { container } = render(<StatusChip level="off">ไม่เด้ง</StatusChip>)
    expect(container.querySelector('.chp')).toHaveClass('off')
    expect(rule('.f .badge.off')).toMatch(/box-shadow/)
    expect(rule('.f .badge.off')).not.toMatch(/background:\s*var\(--(?!surface)/)
  })

  it('passes axe', async () => {
    const { container } = render(<Badge level="ok">ปกติ</Badge>)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('FilterChip', () => {
  it('is a button named after its label and value, and presses', async () => {
    const onClick = vi.fn()
    render(<FilterChip label="บ่อ" text="ทุกบ่อ" onClick={onClick} />)
    const b = screen.getByRole('button', { name: 'บ่อ: ทุกบ่อ' })
    expect(b).toHaveAttribute('aria-haspopup', 'dialog')
    await userEvent.click(b)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('selected is drawn with the primary ink border', () => {
    render(<FilterChip label="บ่อ" text="บ่อ 1" selected onClick={() => {}} />)
    expect(screen.getByRole('button')).toHaveClass('on')
    expect(rule('.f .chip.on')).toMatch(/var\(--primary-ink\)/)
  })

  it('passes axe', async () => {
    const { container } = render(<FilterChip label="บ่อ" text="ทุกบ่อ" onClick={() => {}} />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('FilterTile', () => {
  it('is a toggle named "<word> <count>", aria-pressed follows selected', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<FilterTile level="bad" count={2} text="อันตราย" selected={false} onClick={onClick} />)
    const b = screen.getByRole('button', { name: 'อันตราย 2' })
    expect(b).toHaveAttribute('aria-pressed', 'false')
    expect(b.querySelector('svg')).not.toBeNull()
    await userEvent.click(b)
    expect(onClick).toHaveBeenCalledOnce()
    rerender(<FilterTile level="bad" count={2} text="อันตราย" selected onClick={onClick} />)
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  })

  it('sizes as the boards: phone padding 10, number 24/400, word 12 on one line; computer number 32', () => {
    expect(rule('.f .tile')).toMatch(/padding:\s*\.625rem \.625rem \.5625rem/)
    expect(rule('.f .tile .num')).toMatch(/font-size:\s*1\.5rem/)
    expect(rule('.f .tile .num')).toMatch(/font-weight:\s*400/)
    expect(rule('.f .tile .tw')).toMatch(/font-size:\s*var\(--fs-caption\)/)
    expect(rule('.f .tile .tw')).toMatch(/white-space:\s*nowrap/)
    expect(rule('.f.fd .tile .num')).toMatch(/font-size:\s*2rem/)
  })

  it('a tile too narrow for icon + word (375 phone, large text) moves the icon to the top corner, never cutting the word', () => {
    const css = readFileSync('src/styles/f/status.css', 'utf8')
    expect(rule('.f .tile')).toMatch(/container-type:\s*inline-size/)
    expect(css).toMatch(/@container \(max-width: 5rem\) \{\s*\.f \.tile \.tw svg \{ position: absolute; top: \.625rem; right: \.625rem; \}/)
  })

  it('the word carries the level icon; the unit is read and shown only when given (the real boards: phone number on top, desk word on top)', () => {
    const { container, rerender } = render(<FilterTile level="off" count={3} text="ไม่ตอบ" unit="บ่อ" selected={false} onClick={() => {}} />)
    const word = container.querySelector('.tw')!
    expect(word.textContent).toBe('ไม่ตอบ')
    expect(word.querySelector('svg')!.innerHTML).toBe(render(<Icon name="cloudx" />).container.querySelector('svg')!.innerHTML)
    expect(container.querySelector('.num')!.textContent).toBe('3บ่อ')
    expect(screen.getByRole('button', { name: 'ไม่ตอบ 3 บ่อ' })).toBeInTheDocument()
    rerender(<FilterTile level="off" count={3} text="ไม่ตอบ" selected={false} onClick={() => {}} />)
    expect(container.querySelector('.u')).toBeNull()
    expect(rule('.f.fd .tile .tw')).toMatch(/order:\s*-1/)
  })

  it('a zero count is dimmed but still pressable', async () => {
    const onClick = vi.fn()
    render(<FilterTile level="ok" count={0} text="ปกติ" selected={false} onClick={onClick} />)
    const b = screen.getByRole('button')
    expect(b).toHaveClass('zero')
    expect(b).toBeEnabled()
    expect(rule('.f .tile.zero')).toMatch(/opacity:\s*\.6/)
    await userEvent.click(b)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('selected uses the tile-selected token and an accent ring', () => {
    expect(rule('.f .tile[aria-pressed="true"]')).toMatch(/var\(--tile-selected\)/)
    expect(rule('.f .tile[aria-pressed="true"]')).toMatch(/var\(--accent\)/)
  })

  it('passes axe', async () => {
    const { container } = render(<FilterTile level="warn" count={1} text="เฝ้าระวัง" selected onClick={() => {}} />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('StatusHero', () => {
  it('inline: one line, the title bold then " · detail" (the board inspector hero)', () => {
    const { container } = render(<div className="f fd"><StatusHero level="bad" title="อันตราย" detail="เริ่ม 21:44 · 10 นาที" inline /></div>)
    const sx = container.querySelector('.status.inl .sx')!
    expect(sx).toHaveTextContent(/^อันตราย · เริ่ม 21:44 · 10 นาที$/)
    expect(rule('.f .status.inl .sx')).toMatch(/display:\s*block/)
  })

  it('bad uses the danger background class', () => {
    const { container } = render(<StatusHero level="bad" title="น้ำร้อน" detail="เกินมา 10 นาที" />)
    expect(container.firstElementChild).toHaveClass('status', 'bad')
    expect(rule('.f .status.bad')).toMatch(/background:\s*var\(--danger\)/)
    expect(rule('.f .status.bad')).not.toMatch(/var\(--bad\)/)
  })

  it('has role=status, and announces assertively only when bad', () => {
    const { rerender } = render(<StatusHero level="ok" title="ปลอดภัย" detail="ปกติ" />)
    expect(screen.getByRole('status')).not.toHaveAttribute('aria-live', 'assertive')
    rerender(<StatusHero level="bad" title="น้ำร้อน" detail="x" />)
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'assertive')
  })

  it('ok, bad and off all show an icon, the title and the detail', () => {
    for (const level of ['ok', 'bad', 'off'] as const) {
      const { container, unmount } = render(<StatusHero level={level} title={`หัว ${level}`} detail="รอง" />)
      expect(container.querySelector('svg')).not.toBeNull()
      expect(container).toHaveTextContent(`หัว ${level}`)
      unmount()
    }
  })

  it('warn: its own background, the warn icon, title and detail, and a button in the warn colour', () => {
    const { container } = render(<StatusHero level="warn" title="ต้องดู" detail="เซนเซอร์ไม่ตอบ" action={{ label: 'ดู', onClick: () => {} }} />)
    expect(container.firstElementChild).toHaveClass('status', 'warn')
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container).toHaveTextContent('ต้องดูเซนเซอร์ไม่ตอบ')
    expect(rule('.f .status.warn')).toMatch(/background:\s*var\(--warn-bg\)/)
    expect(rule('.f .status.warn .go')).toMatch(/background:\s*var\(--warn\)/)
  })

  it('the action is a real button and presses', async () => {
    const onClick = vi.fn()
    render(<StatusHero level="bad" title="น้ำร้อน" detail="x" action={{ label: 'ดู', onClick }} />)
    await userEvent.click(screen.getByRole('button', { name: 'ดู' }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('loading is a busy box of the same shape, still named for a screen reader', () => {
    const { container } = render(<StatusHero level="loading" title="กำลังโหลดสถานะ" detail="" />)
    const hero = container.firstElementChild!
    expect(hero).toHaveAttribute('aria-busy', 'true')
    expect(hero).toHaveTextContent('กำลังโหลดสถานะ')
    expect(hero.querySelector('.skel')).not.toBeNull()
  })

  it('passes axe at every level', async () => {
    for (const level of ['ok', 'bad', 'off', 'loading'] as const) {
      const { container, unmount } = render(<StatusHero level={level} title="หัว" detail="รอง" action={level === 'bad' ? { label: 'ดู', onClick: () => {} } : undefined} />)
      expect(await axe(container)).toHaveNoViolations()
      unmount()
    }
  })
})

describe('AlertStrip', () => {
  it('has role=alert only for bad', () => {
    const { rerender } = render(<AlertStrip level="bad" icon="bad" title="ร้อน" detail="x" />)
    expect(screen.getByRole('alert')).toHaveTextContent('ร้อน')
    rerender(<AlertStrip level="warn" icon="warn" title="เฝ้า" detail="x" />)
    expect(screen.queryByRole('alert')).toBeNull()
    rerender(<AlertStrip level="off" icon="cloudx" title="ขาด" detail="x" />)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('with an action the button presses; without one there is no button', async () => {
    const onClick = vi.fn()
    const { rerender } = render(<AlertStrip level="warn" icon="warn" title="เฝ้า" detail="x" action={{ label: 'ดู', onClick }} />)
    await userEvent.click(screen.getByRole('button', { name: 'ดู' }))
    expect(onClick).toHaveBeenCalledOnce()
    rerender(<AlertStrip level="off" icon="cloudx" title="ขาด" detail="x" />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('the whole strip is the press area of its button', () => {
    expect(rule('.f .strip .go::after')).toMatch(/inset:\s*0/)
    expect(rule('.f .strip.act')).toMatch(/position:\s*relative/)
  })

  it('passes axe', async () => {
    const { container } = render(<AlertStrip level="bad" icon="bad" title="ร้อน" detail="x" action={{ label: 'ดู', onClick: () => {} }} />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('Note', () => {
  it('shows an icon and its children at every level', () => {
    for (const level of [undefined, 'info', 'warn', 'bad'] as const) {
      const { container, unmount } = render(<Note level={level}>ข้อความ</Note>)
      expect(container.querySelector('svg')).not.toBeNull()
      expect(container).toHaveTextContent('ข้อความ')
      unmount()
    }
  })

  it('bad is an alert, the others are plain', () => {
    render(<Note level="bad">ส่งไม่สำเร็จ</Note>)
    expect(screen.getByRole('alert')).toHaveTextContent('ส่งไม่สำเร็จ')
  })

  it('passes axe', async () => {
    const { container } = render(<Note level="warn">ระวัง</Note>)
    expect(await axe(container)).toHaveNoViolations()
  })
})

function Pusher({ msg, opts }: { msg: string; opts?: Parameters<ReturnType<typeof useToast>['show']>[1] }) {
  const { show } = useToast()
  return <button onClick={() => show(msg, opts)}>{msg}</button>
}

describe('Toast', () => {
  it('replaces the previous one and leaves after its time', () => {
    vi.useFakeTimers()
    render(
      <ToastHost>
        <Pusher msg="หนึ่ง" />
        <Pusher msg="สอง" />
      </ToastHost>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'หนึ่ง' }))
    expect(screen.getByRole('status')).toHaveTextContent('หนึ่ง')
    act(() => void vi.advanceTimersByTime(2000))
    fireEvent.click(screen.getByRole('button', { name: 'สอง' }))
    // one at a time
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('สอง')
    // the first one's timer must not take the second away early (2 s + 3 s > 4 s after the first)
    act(() => void vi.advanceTimersByTime(3000))
    expect(screen.getByRole('status')).toHaveTextContent('สอง')
    // doc 2 5.8: gone 4 s after it showed
    act(() => void vi.advanceTimersByTime(1100))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('on the computer up to 3 stack, the oldest drops for a 4th, each with its own 4 s timer', () => {
    vi.useFakeTimers()
    setViewportWidth(1280)
    try {
      render(
        <ToastHost>
          {['a', 'b', 'c', 'd'].map((m) => (
            <Pusher key={m} msg={m} />
          ))}
        </ToastHost>,
      )
      const press = (m: string) => fireEvent.click(screen.getByRole('button', { name: m }))
      press('a')
      act(() => void vi.advanceTimersByTime(1000))
      press('b')
      act(() => void vi.advanceTimersByTime(1000))
      press('c')
      expect(screen.getAllByRole('status')).toHaveLength(3)
      press('d')
      const now = screen.getAllByRole('status')
      expect(now).toHaveLength(3)
      expect(now.map((n) => n.textContent)).toEqual(['b', 'c', 'd'])
      // b showed at 1 s (leaves at 5 s), c and d at 2 s (leave at 6 s); now it is 2 s
      act(() => void vi.advanceTimersByTime(3100))
      expect(screen.getAllByRole('status').map((n) => n.textContent)).toEqual(['c', 'd'])
      act(() => void vi.advanceTimersByTime(1000))
      expect(screen.queryByRole('status')).toBeNull()
    } finally {
      setViewportWidth(0)
    }
  })

  it('bad is an alert that stays until it is closed', async () => {
    vi.useFakeTimers()
    render(
      <ToastHost>
        <Pusher msg="พัง" opts={{ level: 'bad' }} />
      </ToastHost>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'พัง' }))
    expect(screen.getByRole('alert')).toHaveTextContent('พัง')
    act(() => void vi.advanceTimersByTime(60_000))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'ปิด' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('the action runs and takes the toast away', () => {
    const onPress = vi.fn()
    render(
      <ToastHost>
        <Pusher msg="ลบแล้ว" opts={{ level: 'done', action: { label: 'เลิกทำ', onPress } }} />
      </ToastHost>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'ลบแล้ว' }))
    fireEvent.click(screen.getByRole('button', { name: 'เลิกทำ' }))
    expect(onPress).toHaveBeenCalledOnce()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('bad uses the toast-bad-bg token and the others toast-bg', () => {
    expect(rule('.f .toast')).toMatch(/var\(--toast-bg\)/)
    expect(rule('.f .toast.bad')).toMatch(/var\(--toast-bad-bg\)/)
  })

  it('the bad toast close button keeps the 44px phone size: only the desk may shrink it', () => {
    expect(rule('.f .toast .abtn')).not.toMatch(/width|height/)
    expect(css).not.toMatch(/\.f \.toast \.abtn\s*\{[^}]*(width|height)/)
  })

  it('the toast action is not given a fill of its own', () => {
    expect(rule('.f .toast .ta')).not.toMatch(/background/)
  })

  it('toast icon tints come from tokens', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(rule('.f .toast.done > svg')).toMatch(/var\(--toast-ic-done\)/)
  })

  it('useToast outside the host fails loudly', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<Pusher msg="x" />)).toThrow(/ToastHost/)
    spy.mockRestore()
  })

  it('passes axe while showing', async () => {
    const { container } = render(
      <ToastHost>
        <Pusher msg="เสร็จ" opts={{ level: 'done' }} />
      </ToastHost>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'เสร็จ' }))
    expect(await axe(container)).toHaveNoViolations()
  })

  it('status.css defines toast enter/exit animations and diagonal 2s shimmer scaled by --m', () => {
    expect(css).toMatch(/@keyframes f-toast-in/)
    expect(css).toMatch(/@keyframes f-toast-out/)
    expect(css).toMatch(/\.f \.toast\[data-closing\]/)
    expect(css).toMatch(/linear-gradient\(-65deg,/)
    expect(css).toMatch(/fshimmer calc\(var\(--m\) \* 2s\)/)
  })
})

describe('Feedback', () => {
  it('Skeleton is aria-hidden and Empty has role=status', () => {
    const { container } = render(
      <>
        <Skeleton w={120} h={16} />
        <Empty icon="pond" tone="guard" title="ยังไม่มีบ่อ" detail="เพิ่มบ่อแรกได้เลย" />
      </>,
    )
    expect(container.querySelector('.skel')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('ยังไม่มีบ่อ')
    expect(screen.getByRole('status')).toHaveTextContent('เพิ่มบ่อแรกได้เลย')
  })

  it('Empty action is a button and presses', async () => {
    const onClick = vi.fn()
    render(<Empty icon="pond" tone="guard" title="ว่าง" action={{ label: 'เพิ่มบ่อ', onClick }} />)
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มบ่อ' }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('Skeleton takes px numbers as rem and strings as they are', () => {
    const { container } = render(
      <>
        <Skeleton w={160} h={32} r={8} />
        <Skeleton w="100%" h={20} />
      </>,
    )
    const [a, b] = Array.from(container.querySelectorAll<HTMLElement>('.skel'))
    expect(a.style.width).toBe('10rem')
    expect(a.style.height).toBe('2rem')
    expect(a.style.borderRadius).toBe('0.5rem')
    expect(b.style.width).toBe('100%')
  })

  it('Skeleton is flat when motion is off', () => {
    expect(css).toMatch(/\[data-motion="off"\][^{]*\.skel\s*\{[^}]*animation:\s*none/)
  })

  it('Spinner is hidden from a screen reader and sized', () => {
    const { container } = render(<Spinner size={22} onDark />)
    const s = container.querySelector('.spin') as HTMLElement
    expect(s).toHaveAttribute('aria-hidden', 'true')
    expect(s.style.width).toBe('1.375rem')
    expect(s).toHaveClass('dark')
  })

  it('Progress reports done of steps and colours the passed steps', () => {
    const { container } = render(<Progress steps={4} done={2} />)
    const p = screen.getByRole('progressbar')
    expect(p).toHaveAttribute('aria-valuemax', '4')
    expect(p).toHaveAttribute('aria-valuenow', '2')
    expect(container.querySelectorAll('i')).toHaveLength(4)
    expect(container.querySelectorAll('i.on')).toHaveLength(2)
    expect(rule('.f .prog i.on')).toMatch(/var\(--accent\)/)
  })

  it('pass axe', async () => {
    const { container } = render(
      <>
        <Empty icon="pond" tone="guard" title="ว่าง" detail="รอง" />
        <Skeleton w={100} h={10} />
        <Progress steps={3} done={1} />
        <Spinner />
      </>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })
})
