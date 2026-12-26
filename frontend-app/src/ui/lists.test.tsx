import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import type { ReactNode } from 'react'
import { axe } from 'vitest-axe'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Avatar } from './Avatar'
import { Card } from './Card'
import { DataTable } from './DataTable'
import { List, KeyValueRow, ListRow, OptionRow, SectionHeader } from './List'
import { PowerCard } from './PowerCard'
import { StatusChip } from './Badge'
import { Switch } from './Switch'
import { DeviceRow, Kpi, Widget } from './Widget'
import { Icon } from './Icon'

const css = readFileSync('src/styles/f/list.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
/** the declarations of every rule whose selector list holds `sel` (also inside @media), with the @media prelude it sits in ('' at top level) */
function rules(sel: string): Array<{ media: string; body: string }> {
  const out: Array<{ media: string; body: string }> = []
  const walk = (text: string, media: string) => {
    let i = 0
    while (i < text.length) {
      const open = text.indexOf('{', i)
      if (open < 0) break
      const head = text.slice(i, open).trim()
      let depth = 1
      let j = open + 1
      while (j < text.length && depth > 0) {
        if (text[j] === '{') depth++
        else if (text[j] === '}') depth--
        j++
      }
      const inner = text.slice(open + 1, j - 1)
      if (head.startsWith('@media')) walk(inner, head)
      else if (!head.startsWith('@')) {
        if (head.split(',').some((x) => x.trim() === sel)) out.push({ media: media.replace(/\s+/g, ' '), body: inner })
      }
      i = j
    }
  }
  walk(css, '')
  return out
}
const rule = (sel: string) => rules(sel).map((r) => r.body).join('')

afterEach(() => vi.restoreAllMocks())

describe('Card', () => {
  it('without onOpen is a plain group named by its title', () => {
    render(<Card title="บ่อ 1" icon="pond" tone="blue">เนื้อหา</Card>)
    const g = screen.getByRole('group', { name: 'บ่อ 1' })
    expect(g).toHaveTextContent('เนื้อหา')
    expect(screen.queryByRole('button')).toBeNull()
    expect(g.querySelector('svg')).not.toBeNull()
  })

  it('Card with onOpen puts no aria-label on its role-less box (the button carries the name), as Widget does', () => {
    const { container } = render(<Card title="บ่อ 1" onOpen={() => {}}>x</Card>)
    expect(container.firstElementChild).not.toHaveAttribute('aria-label')
    expect(container.firstElementChild).not.toHaveAttribute('role')
  })

  it('Card with onOpen is one button and holds no other button', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onOpen = vi.fn()
    const { container, rerender } = render(<Card title="บ่อ 1" icon="pond" tone="blue" onOpen={onOpen}>อุณหภูมิ 27</Card>)
    const b = screen.getByRole('button', { name: /บ่อ 1/ })
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(container.firstElementChild).toContainElement(b)
    expect(b).toHaveTextContent('บ่อ 1')
    expect(b).not.toHaveTextContent('อุณหภูมิ 27') // the button wraps no content
    await userEvent.click(b)
    expect(onOpen).toHaveBeenCalledOnce()
    expect(err).not.toHaveBeenCalled()

    // a button inside a card button is a mistake, and dev mode says so
    rerender(
      <Card title="บ่อ 1" onOpen={onOpen}>
        <button type="button">ปั๊ม</button>
      </Card>,
    )
    expect(err).toHaveBeenCalledWith(expect.stringContaining('one button'))
  })

  it('a pump Switch in an open card is allowed: it toggles and does not open', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onOpen = vi.fn()
    const onChange = vi.fn()
    render(
      <Card title="บ่อ 1" icon="pond" tone="blue" onOpen={onOpen}>
        <p>อุณหภูมิ 27</p>
        <Switch label="ปั๊ม" checked={false} onChange={onChange} />
      </Card>,
    )
    expect(err).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('switch', { name: 'ปั๊ม' }))
    expect(onChange).toHaveBeenCalledWith(true)
    expect(onOpen).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /บ่อ 1/ }))
    expect(onOpen).toHaveBeenCalledOnce()
    expect(rule('.f .ocover::after')).toMatch(/inset:\s*0/)
    expect(rule('.f .card.open [role="switch"]')).toMatch(/z-index:\s*1/)
  })

  it('alarm and loading', () => {
    const { container, rerender } = render(<Card title="น้ำ" icon="temp" tone="temp" alarm>x</Card>)
    expect(container.firstElementChild).toHaveClass('alarm')
    expect(rule('.f .card.alarm')).toMatch(/1\.5px var\(--bad\)/)
    rerender(<Card title="น้ำ" icon="temp" tone="temp" loading>x</Card>)
    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(container).not.toHaveTextContent('x')
    expect(container.querySelector('.skel')).not.toBeNull()
  })

  it('uses surface, ring-card and the hover ring only where hover exists', () => {
    expect(rule('.f .card')).toMatch(/background:\s*var\(--surface\)/)
    expect(rule('.f .card')).toMatch(/box-shadow:\s*var\(--shadow-ring-card\)/)
    const hover = rules('.f .card.open:not(.alarm):hover')
    expect(hover).toHaveLength(1)
    expect(hover[0].media).toBe('@media (hover: hover)')
    expect(hover[0].body).toMatch(/var\(--card-hover-ring\)/)
    expect(rule('.f.fd .card')).toMatch(/var\(--r-card-desk\)/)
  })

  it('passes axe, plain and as a button', async () => {
    const { container } = render(
      <>
        <Card title="บ่อ 1" icon="pond" tone="blue">x</Card>
        <Card title="บ่อ 2" icon="pond" tone="blue" onOpen={() => {}}>y</Card>
      </>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('PowerCard', () => {
  it('shows the total with the pump and chiller rows', () => {
    const { container } = render(<PowerCard pumpW={300} chillerW={450} stale={false} />)
    expect(screen.getByRole('group', { name: 'ไฟฟ้าตอนนี้' })).toBeInTheDocument()
    expect(container.querySelector('.pbig')).toHaveTextContent('750')
    expect(screen.getByText('ปั๊มน้ำ')).toBeInTheDocument()
    expect(screen.getByText('ชิลเลอร์')).toBeInTheDocument()
    expect(container).toHaveTextContent('300 W')
    expect(container).toHaveTextContent('450 W')
  })

  it('old values are named so, and say since when', () => {
    const { container } = render(<PowerCard pumpW={300} chillerW={null} stale since="15:12 น." />)
    expect(screen.getByRole('group', { name: 'ไฟฟ้าล่าสุด' })).toBeInTheDocument()
    expect(container).toHaveTextContent('15:12')
    expect(container.querySelector('.bar.off')).not.toBeNull()
  })

  it('a dead meter is StatusWord off, never a 0', () => {
    const { container } = render(<PowerCard pumpW={null} chillerW={200} stale={false} fault={{ pump: true, chiller: false }} />)
    expect(container.querySelector('.sword.off')).toHaveTextContent('มิเตอร์ไม่ตอบ')
    expect(container).toHaveTextContent('200')
    expect(container.querySelector('.pbig')).toHaveTextContent('200')
  })

  it("a cover-link card draws its focus ring on the card's curve", () => {
    const raw = readFileSync('src/styles/f/list.css', 'utf8')
    expect(raw).toMatch(/\.f \.ocover::after \{[^}]*border-radius: inherit/)
  })

  it('today kWh: in the head on the phone, under the total on the computer (as both boards)', () => {
    const css = readFileSync('src/styles/f/list.css', 'utf8')
    const { container } = render(<PowerCard pumpW={180} chillerW={620} stale={false} todayKwh={6.2} />)
    expect(container.querySelector('.caside .pkh')).toHaveTextContent('วันนี้ 6.2 kWh')
    expect(container.querySelector('.pbody ~ .pkwh')).toHaveTextContent('วันนี้ 6.2 kWh')
    expect(css).toMatch(/\.f \.pkwh \{[^}]*display:\s*none/)
    expect(css).toMatch(/\.f\.fd \.pkwh \{[^}]*display:\s*block/)
    expect(css).toMatch(/\.f\.fd \.caside:has\(> \.pkh\) \{[^}]*display:\s*none/)
  })

  it('in a narrow card the title is never cut by the head note: the note wraps to its own line instead', () => {
    const css = readFileSync('src/styles/f/list.css', 'utf8')
    const { container } = render(<PowerCard pumpW={180} chillerW={620} stale={false} todayKwh={6.2} onOpen={() => {}} />)
    expect(container.querySelector('.chead.ha')).not.toBeNull()
    expect(css).toMatch(/\.f \.chead\.ha \{[^}]*flex-wrap:\s*wrap/)
    expect(css).toMatch(/\.f \.chead\.ha \.ctitle \{[^}]*flex:\s*1 0 auto/)
  })

  it('as the board: each bar in its device tone (pump, chiller), name and value on one line above the bar; today kWh in the head', async () => {
    const onOpen = vi.fn()
    const { container } = render(<PowerCard pumpW={180} chillerW={620} stale={false} todayKwh={6.2} onOpen={onOpen} />)
    const rows = container.querySelectorAll('.prow')
    expect(rows[0].querySelector('.prl')).toHaveTextContent(/^ปั๊มน้ำ180 W$/)
    expect(rows[0].querySelector<HTMLElement>('.bar i')!.style.background).toBe('var(--tone-pump)')
    expect(rows[1].querySelector<HTMLElement>('.bar i')!.style.background).toBe('var(--tone-cool)')
    expect(container.querySelector('.caside')).toHaveTextContent('วันนี้ 6.2 kWh')
    await userEvent.click(screen.getByRole('button', { name: /ไฟฟ้าตอนนี้/ }))
    expect(onOpen).toHaveBeenCalledOnce()
  })

  it('no data at all is a dash', () => {
    const { container } = render(<PowerCard pumpW={null} chillerW={null} stale={false} />)
    expect(container.querySelector('.pbig')).toHaveTextContent('–')
  })

  it('passes axe', async () => {
    const { container } = render(<PowerCard pumpW={300} chillerW={450} stale={false} />)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('ListRow', () => {
  it('ListRow with onClick is a button; without, a plain row', async () => {
    const onClick = vi.fn()
    const { rerender, container } = render(<ListRow icon="gear" title="ตั้งค่า" detail="ปั๊มและเวลา" trailing="chevron" onClick={onClick} />)
    const b = screen.getByRole('button', { name: /ตั้งค่า/ })
    expect(b).toHaveTextContent('ปั๊มและเวลา')
    await userEvent.click(b)
    expect(onClick).toHaveBeenCalledOnce()
    rerender(<ListRow icon="gear" title="ตั้งค่า" detail="ปั๊มและเวลา" trailing="chevron" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(container.firstElementChild?.tagName).toBe('DIV')
  })

  it('trailing can be a Switch, but not on a row that is itself a button', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onChange = vi.fn()
    const { rerender } = render(
      <ListRow icon="pump" tone="pump" title="ปั๊ม" trailing={<Switch label="ปั๊ม" checked={false} onChange={onChange} />} />,
    )
    await userEvent.click(screen.getByRole('switch', { name: 'ปั๊ม' }))
    expect(onChange).toHaveBeenCalledWith(true)
    expect(err).not.toHaveBeenCalled()
    rerender(<ListRow icon="pump" tone="pump" title="ปั๊ม" onClick={() => {}} trailing={<Switch label="ปั๊ม" checked={false} onChange={onChange} />} />)
    expect(err).toHaveBeenCalledWith(expect.stringContaining('one button'))
  })

  it('unread: red dot with a word for it; read: a line icon in the idle colour', () => {
    const { container, rerender } = render(<ListRow icon="bell" tone="bad" title="น้ำร้อน" unread trailing="chevron" />)
    expect(container.querySelector('.dot')).not.toBeNull()
    expect(container).toHaveTextContent('ยังไม่ได้อ่าน')
    expect(container.querySelector('.rico svg')).toHaveClass('t-bad')
    rerender(<ListRow icon="bell" tone="bad" title="น้ำร้อน" unread={false} trailing="chevron" />)
    expect(container.querySelector('.dot')).toBeNull()
    expect(container.querySelector('.rico')).toHaveClass('idle')
    expect(container.querySelector('.rico svg')).not.toHaveClass('t-bad')
    expect(rule('.f .rico.idle')).toMatch(/var\(--tone-idle\)/)
  })

  it('lit=false draws the line icon; tone off is never a duo icon', () => {
    const { container, rerender } = render(<ListRow icon="pump" tone="pump" lit={false} title="ปั๊ม" />)
    expect(container.querySelector('.rico svg')).not.toHaveClass('t-pump')
    rerender(<ListRow icon="pump" tone="off" title="ปั๊ม" />)
    expect(container.querySelector('.rico svg')).not.toHaveClass('t-off')
  })

  it('sizes: 60 high on the phone, 64 on the computer, text wraps unless the row is a button', () => {
    expect(rule('.f .row')).toMatch(/min-height:\s*3\.75rem/)
    expect(rule('.f.fd .row')).toMatch(/min-height:\s*4rem/)
    expect(rule('.f .row.act .rd')).toMatch(/text-overflow:\s*ellipsis/)
  })

  it('on the computer a ringed list keeps rows 16px from the ring; plain rows keep 4px', () => {
    expect(rule('.f.fd .row')).toMatch(/padding:\s*\.625rem \.25rem/)
    expect(rule('.f.fd .lst > .row')).toMatch(/padding-inline:\s*1rem/)
    expect(rule('.f.fd .lst > .row + .row::before')).toMatch(/inset:\s*0 1rem auto 1rem/)
    expect(rule('.f.fd .kv')).toMatch(/padding:\s*0;/)
    expect(rule('.f.fd .lst > .kv')).toMatch(/padding-inline:\s*1rem/)
    expect(rule('.f.fd .lst > .kv + .kv::before')).toMatch(/inset:\s*0 0 auto 1rem/)
  })

  it('List is a surface with the card ring', () => {
    expect(rule('.f .lst')).toMatch(/var\(--shadow-ring-card\)/)
    expect(rule('.f .lst')).toMatch(/overflow:\s*hidden/)
  })

  it('passes axe', async () => {
    const { container } = render(
      <List>
        <ListRow icon="gear" title="ตั้งค่า" trailing="chevron" onClick={() => {}} />
        <ListRow icon="bell" tone="bad" title="แจ้งเตือน" detail="ยังไม่ได้อ่าน 2" unread trailing="chevron" onClick={() => {}} />
        <ListRow icon="pump" tone="pump" title="ปั๊ม" trailing={<Switch label="ปั๊ม" checked onChange={() => {}} />} />
      </List>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('KeyValueRow', () => {
  it('shows the label and the value, numbers in the number font', () => {
    const { container } = render(<KeyValueRow label="ล้างครั้งละ" value="3 นาที" numeric />)
    expect(container).toHaveTextContent('ล้างครั้งละ')
    expect(container.querySelector('.kvv')).toHaveClass('num')
    expect(rule('.f .kvv')).toMatch(/font-weight:\s*600/)
    expect(rule('.f .kv')).toMatch(/min-height:\s*3\.125rem/)
    const { container: c2 } = render(<KeyValueRow label="รุ่น" value="ABC" />)
    expect(c2.querySelector('.kvv')).not.toHaveClass('num')
  })
})

describe('OptionRow', () => {
  it('a pond detail is red when bad, amber when warn, grey otherwise (as the side menu)', () => {
    const { container } = render(
      <div role="radiogroup" aria-label="บ่อ">
        <OptionRow icon="bad" tone="bad" title="บ่อหลังบ้าน" detail="น้ำร้อน 31.2°" selected onSelect={() => {}} />
        <OptionRow icon="warn" tone="warn" title="บ่อกลาง" detail="pH ใกล้ขอบ" selected={false} onSelect={() => {}} />
        <OptionRow icon="ok" tone="guard" title="บ่อหน้าบ้าน" detail="ทุกค่าปกติ" selected={false} onSelect={() => {}} />
      </div>,
    )
    expect([...container.querySelectorAll('.opt .rd')].map((d) => d.className)).toEqual(['rd bad', 'rd warn', 'rd'])
  })

  const group = (sel: number, onSelect: (i: number) => void): ReactNode => (
    <div role="radiogroup" aria-label="เลือกบ่อ">
      {['บ่อ 1', 'บ่อ 2', 'บ่อ 3'].map((t, i) => (
        <OptionRow key={t} icon="pond" tone="blue" title={t} detail="2 เครื่อง" selected={sel === i} onSelect={() => onSelect(i)} />
      ))}
    </div>
  )

  it('is a radio in a radiogroup; the selected one is checked and ends in an ok icon', async () => {
    const onSelect = vi.fn()
    render(group(1, onSelect))
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
    expect(radios[1].querySelector('.opt-ok svg')).not.toBeNull()
    expect(radios[0].querySelector('.opt-ok')).toBeNull()
    await userEvent.click(radios[2])
    expect(onSelect).toHaveBeenCalledWith(2)
  })

  it('arrow keys move to the next option and pick it', async () => {
    const onSelect = vi.fn()
    render(group(0, onSelect))
    screen.getAllByRole('radio')[0].focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(onSelect).toHaveBeenLastCalledWith(1)
    expect(screen.getAllByRole('radio')[1]).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(onSelect).toHaveBeenLastCalledWith(2)
  })

  it('a state icon is duo and blue only on the chosen row, line idle on the others (board Wi-Fi list)', () => {
    render(group(1, () => {}))
    const svgs = screen.getAllByRole('radio').map((r) => r.querySelector('.rico svg')!)
    const duo = render(<Icon name="pond" style="duo" />).container.querySelector('svg')!.innerHTML
    const line = render(<Icon name="pond" style="line" />).container.querySelector('svg')!.innerHTML
    expect(svgs.map((s) => s.innerHTML)).toEqual([line, duo, line])
    expect(svgs.map((s) => s.getAttribute('class'))).toEqual(['t-idle', 't-blue', 't-idle'])
  })

  it('a status tone keeps its colour when not chosen (board pond sheet)', () => {
    render(<OptionRow icon="ok" tone="guard" title="บ่อหน้าบ้าน" selected={false} onSelect={() => {}} />)
    expect(document.querySelector('.rico svg')!.getAttribute('class')).toBe('t-guard')
  })

  it('is 58 high with radius 16 and no chevron', () => {
    expect(rule('.f .opt')).toMatch(/min-height:\s*3\.625rem/)
    expect(rule('.f .opt')).toMatch(/border-radius:\s*var\(--r-xl\)/)
  })

  it('passes axe', async () => {
    const { container } = render(group(1, () => {}))
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('SectionHeader', () => {
  it('is a heading, with a note under it and a link action', async () => {
    const onClick = vi.fn()
    const { container } = render(<SectionHeader title="อุปกรณ์" note="2 เครื่อง" action={{ label: 'ดูทั้งหมด', icon: 'right', onClick }} />)
    expect(screen.getByRole('heading', { name: 'อุปกรณ์' })).toBeInTheDocument()
    expect(container).toHaveTextContent('2 เครื่อง')
    const a = screen.getByRole('button', { name: 'ดูทั้งหมด' })
    expect(a).toHaveClass('lnk')
    await userEvent.click(a)
    expect(onClick).toHaveBeenCalledOnce()
    expect(rule('.f .sht')).toMatch(/color:\s*var\(--ink2\)/)
  })

  it('without an action has no button', () => {
    render(<SectionHeader title="อุปกรณ์" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('Avatar', () => {
  it('shows the first letter, 40 by default, 32 on request; hidden from readers (the name is beside it)', () => {
    const { container, rerender } = render(<Avatar name="somchai" />)
    const av = container.querySelector('.av')
    expect(av).toHaveTextContent('S')
    expect(av).toHaveAttribute('aria-hidden', 'true')
    expect(av).not.toHaveClass('s32')
    rerender(<Avatar name="สมชาย" size={32} />)
    expect(container.querySelector('.av')).toHaveClass('s32')
    expect(container.querySelector('.av')).toHaveTextContent('ส')
  })

  it('skips a Thai vowel that is written before its letter', () => {
    const { container } = render(<Avatar name="เกษม" />)
    expect(container.querySelector('.av')).toHaveTextContent('ก')
  })

  it('uses the selected fill, primary-ink, and radius 12 on both phone and computer', () => {
    expect(rule('.f .av')).toMatch(/background:\s*var\(--selected\)/)
    expect(rule('.f .av')).toMatch(/color:\s*var\(--primary-ink\)/)
    expect(rule('.f .av')).toMatch(/border-radius:\s*\.75rem/)
    expect(rule('.f.fd .av')).toMatch(/border-radius:\s*\.75rem/)
  })

  it('ListRow can render a rounded-square Avatar instead of an icon', () => {
    const { container } = render(<ListRow avatar="สมชาย" title="สมชาย" detail="ลูกค้า" />)
    expect(container.querySelector('.av.s32')).toHaveTextContent('ส')
    expect(container.querySelector('.rico')).toBeNull()
  })
})

describe('Widget, Kpi, DeviceRow', () => {
  it('Widget shows icon, title, note and a link; span picks the column class', async () => {
    const onClick = vi.fn()
    const { container } = render(
      <Widget title="น้ำ" icon="temp" tone="temp" note="บ่อ 1" link={{ label: 'ดูกราฟ', onClick }} span={4} rows={2}>
        เนื้อหา
      </Widget>,
    )
    const w = screen.getByRole('group', { name: 'น้ำ' })
    expect(w).toHaveClass('wg', 'c4', 'r2')
    expect(container).toHaveTextContent('บ่อ 1')
    await userEvent.click(screen.getByRole('button', { name: /ดูกราฟ/ }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('span above 6 is cut to 6 at 768 to 1023', () => {
    const narrow = rules('.f[data-layout="narrow"] .wg.c8')[0]
    expect(narrow?.body).toMatch(/grid-column:\s*span 6/)
    const cols = rules('.f[data-layout="narrow"] .bento')[0]
    expect(cols.media).toBe('')
    expect(cols.body).toMatch(/repeat\(6/)
    expect(rule('.f .bento')).toMatch(/repeat\(12/)
  })

  it('Widget with onOpen is one button with the hover ring; its head link is allowed above the cover, any other control is a mistake', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onOpen = vi.fn()
    const { rerender } = render(<Widget title="น้ำ" icon="temp" tone="temp" span={3} onOpen={onOpen}>x</Widget>)
    await userEvent.click(screen.getByRole('button', { name: 'น้ำ' }))
    expect(onOpen).toHaveBeenCalledOnce()
    expect(err).not.toHaveBeenCalled()
    expect(rules('.f.fd .wg.open:not(.alarm):hover')[0].media).toBe('@media (hover: hover)')
    expect(rule('.f.fd .wg.open:not(.alarm):hover')).toMatch(/var\(--card-hover-ring\)/)
    expect(rule('.f .wg .wlk')).toMatch(/position:\s*relative/)
    expect(rule('.f .wg .wlk')).toMatch(/z-index:\s*1/)
    rerender(<Widget title="น้ำ" icon="temp" tone="temp" span={3} onOpen={onOpen} link={{ label: 'ดู', onClick: () => {} }}>x</Widget>)
    expect(err).not.toHaveBeenCalled()
    rerender(<Widget title="น้ำ" icon="temp" tone="temp" span={3} onOpen={onOpen} link={{ label: 'ดู', onClick: () => {} }}><button type="button">อีกปุ่ม</button></Widget>)
    expect(err).toHaveBeenCalledWith(expect.stringContaining('one button'))
  })

  it('Widget alarm and loading', () => {
    const { container, rerender } = render(<Widget title="น้ำ" icon="temp" tone="temp" span={3} alarm>x</Widget>)
    expect(container.firstElementChild).toHaveClass('alarm')
    rerender(<Widget title="น้ำ" icon="temp" tone="temp" span={3} loading>x</Widget>)
    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true')
    expect(container.querySelector('.skel')).not.toBeNull()
  })

  it('Kpi is a number, a unit and a StatusWord; out of range the number is bad', () => {
    const { container, rerender } = render(<Kpi value="27.4" unit="°C" level="ok" status="ปกติ" />)
    expect(container.querySelector('.kn .num')).toHaveTextContent('27.4')
    expect(container.querySelector('.kn .u')).toHaveTextContent('°C')
    expect(container.querySelector('.kst .sword.ok')).toHaveTextContent('ปกติ')
    expect(container.firstElementChild).not.toHaveClass('bad')
    rerender(<Kpi value="31" unit="°C" level="bad" status="สูงเกิน" />)
    expect(container.firstElementChild).toHaveClass('bad')
    expect(rule('.f .kpi.bad .kn .num')).toMatch(/color:\s*var\(--bad\)/)
    expect(rule('.f .kn .num')).toMatch(/font-weight:\s*500/)
  })

  it('Kpi dial shows min and max labels under the arc when provided', () => {
    const { container, rerender } = render(
      <Kpi value="26.4" unit="°C" level="ok" status="ปกติ" dial={{ frac: 0.5, tone: 'temp', min: '20°', max: '32°' }} />,
    )
    expect(container.querySelector('.kdial-e')).toHaveTextContent(/^20°32°$/)
    expect(container.querySelector('.kdial-w')).toHaveAttribute('aria-hidden', 'true')
    rerender(<Kpi value="26.4" unit="°C" level="ok" status="ปกติ" dial={{ frac: 0.5, tone: 'temp' }} />)
    expect(container.querySelector('.kdial-e')).toBeNull()
  })

  it('DeviceRow: duo icon when on, line when off; the control sits at the end', async () => {
    const onChange = vi.fn()
    const sw = <Switch label="ปั๊ม" checked onChange={onChange} />
    const { container, rerender } = render(<DeviceRow icon="pump" tone="pump" on title="ปั๊มน้ำ" detail="ทำงาน" control={sw} />)
    expect(container.querySelector('.dv2 svg')).toHaveClass('t-pump')
    expect(container).toHaveTextContent('ทำงาน')
    await userEvent.click(screen.getByRole('switch'))
    expect(onChange).toHaveBeenCalledWith(false)
    rerender(<DeviceRow icon="pump" tone="pump" on={false} title="ปั๊มน้ำ" detail="หยุด" />)
    expect(container.querySelector('.dv2 svg')).not.toHaveClass('t-pump')
    expect(rule('.f.fd .dv2')).toMatch(/min-height:\s*4rem/)
  })

  it('pass axe', async () => {
    const { container } = render(
      <div className="bento">
        <Widget title="น้ำ" icon="temp" tone="temp" span={4} link={{ label: 'ดูกราฟ', onClick: () => {} }}>
          <Kpi value="27.4" unit="°C" level="ok" status="ปกติ" />
          <DeviceRow icon="pump" tone="pump" on title="ปั๊มน้ำ" detail="ทำงาน" control={<Switch label="ปั๊มน้ำ" checked onChange={() => {}} />} />
        </Widget>
        <Widget title="ไฟ" icon="power" tone="power" span={4} onOpen={() => {}}>x</Widget>
      </div>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })
})

interface Pond {
  id: string
  name: string
  state: string
  temp: number
}
const PONDS: Pond[] = [
  { id: 'a', name: 'บ่อ A', state: 'ปกติ', temp: 27.1 },
  { id: 'b', name: 'บ่อ B', state: 'ร้อน', temp: 31.2 },
  { id: 'c', name: 'บ่อ C', state: 'ปกติ', temp: 26.8 },
]
const COLS = [
  { key: 'name', header: 'ชื่อ', width: '2fr', render: (p: Pond) => p.name },
  { key: 'state', header: 'สถานะ', width: '1fr', hideNarrow: true, render: (p: Pond) => <StatusChip level={p.state === 'ปกติ' ? 'ok' : 'bad'}>{p.state}</StatusChip> },
  { key: 'temp', header: 'อุณหภูมิ', width: '6rem', align: 'end' as const, render: (p: Pond) => <span className="num">{p.temp}</span> },
]

describe('DataTable', () => {
  const table = (extra: Partial<Parameters<typeof DataTable<Pond>>[0]> = {}) => (
    <DataTable<Pond> title="บ่อ" count="3 บ่อ" columns={COLS} rows={PONDS} rowKey={(p) => p.id} {...extra} />
  )

  it('is a plain table without onRowClick and a grid with it', () => {
    const { rerender } = render(table())
    expect(screen.getByRole('table', { name: 'บ่อ' })).toBeInTheDocument()
    expect(screen.queryByRole('grid')).toBeNull()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['ชื่อ', 'สถานะ', 'อุณหภูมิ'])
    expect(screen.getAllByRole('row')).toHaveLength(4)
    rerender(table({ onRowClick: () => {} }))
    expect(screen.getByRole('grid', { name: 'บ่อ' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows the title, the count and the tools', () => {
    const { container } = render(table({ tools: <button type="button">ส่งออก</button> }))
    expect(container.querySelector('.twh')).toHaveTextContent('บ่อ')
    expect(container.querySelector('.twh')).toHaveTextContent('3 บ่อ')
    expect(screen.getByRole('button', { name: 'ส่งออก' })).toBeInTheDocument()
  })

  it('DataTable rows move with ArrowUp/ArrowDown and open with Enter', async () => {
    const onRowClick = vi.fn()
    render(table({ onRowClick }))
    const rows = screen.getAllByRole('row').slice(1)
    // one tab stop: only the active row is in the tab order
    expect(rows.map((r) => r.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
    await userEvent.tab()
    expect(rows[0]).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(rows[1]).toHaveFocus()
    expect(rows.map((r) => r.getAttribute('tabindex'))).toEqual(['-1', '0', '-1'])
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(rows[2]).toHaveFocus() // does not wrap
    await userEvent.keyboard('{ArrowUp}')
    expect(rows[1]).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(onRowClick).toHaveBeenCalledWith(PONDS[1])
    await userEvent.keyboard('{Home}')
    expect(rows[0]).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(rows[2]).toHaveFocus()
    await userEvent.tab()
    expect(document.body).toHaveFocus() // left the table in one Tab
  })

  it('clicking a row opens it; a button inside a row does not', async () => {
    const onRowClick = vi.fn()
    const onAck = vi.fn()
    render(
      <DataTable<Pond>
        columns={[...COLS, { key: 'ack', header: 'รับทราบ', width: '5rem', render: () => <button type="button" onClick={onAck}>รับทราบ</button> }]}
        rows={PONDS}
        rowKey={(p) => p.id}
        onRowClick={onRowClick}
      />,
    )
    await userEvent.click(screen.getAllByRole('row')[1])
    expect(onRowClick).toHaveBeenCalledWith(PONDS[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'รับทราบ' })[1])
    expect(onAck).toHaveBeenCalledOnce()
    expect(onRowClick).toHaveBeenCalledOnce()
  })

  it('DataTable group headers are not focusable rows', async () => {
    const onRowClick = vi.fn()
    const groups = [
      { title: 'ต้องดู', note: '1 บ่อ', keys: ['b'] },
      { title: 'ปกติ', keys: ['a', 'c'] },
    ]
    render(table({ onRowClick, groups }))
    const all = screen.getAllByRole('row')
    expect(all.map((r) => r.textContent)).toEqual([
      expect.stringContaining('ชื่อ'),
      expect.stringContaining('ต้องดู'),
      expect.stringContaining('บ่อ B'),
      expect.stringContaining('ปกติ'),
      expect.stringContaining('บ่อ A'),
      expect.stringContaining('บ่อ C'),
    ])
    const headers = [all[1], all[3]]
    for (const h of headers) {
      expect(h).toHaveClass('grp')
      expect(h).not.toHaveAttribute('tabindex')
    }
    expect(all[0]).not.toHaveAttribute('tabindex')
    // arrows run over the data rows in the order shown, and jump over the group header
    await userEvent.tab()
    expect(all[2]).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(all[4]).toHaveFocus()
    await userEvent.click(all[1])
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('the selected row says so and gets the accent bar', () => {
    render(table({ onRowClick: () => {}, selectedKey: 'b' }))
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows[1]).toHaveAttribute('aria-selected', 'true')
    expect(rows[1]).toHaveClass('selc')
    expect(rows[0]).not.toHaveAttribute('aria-selected', 'true')
    expect(rule('.f .tr.selc')).toMatch(/background:\s*var\(--selected\)/)
    expect(rule('.f .tr.selc::after')).toMatch(/width:\s*3px/)
    expect(rule('.f .tr.selc::after')).toMatch(/var\(--accent\)/)
  })

  it('loading shows 5 waiting rows; empty shows the empty state in the table', () => {
    const { container, rerender } = render(table({ loading: true, rows: [] }))
    expect(container.querySelectorAll('.tr.sk')).toHaveLength(5)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    rerender(table({ rows: [] }))
    expect(screen.getByRole('status')).toHaveTextContent('ไม่มีรายการ')
    rerender(table({ rows: [], empty: <p>ยังไม่มีบ่อ</p> }))
    expect(screen.getByText('ยังไม่มีบ่อ')).toBeInTheDocument()
  })

  it('columns marked hideNarrow are hidden at 768 to 1023; numbers sit at the end', () => {
    const { container } = render(table())
    expect(container.querySelectorAll('.hn')).toHaveLength(4) // header + 3 rows
    const narrow = rules('.f[data-layout="narrow"] .hn')[0]
    expect(narrow?.body).toMatch(/display:\s*none/)
    const tpl = rules('.f[data-layout="narrow"] .tr')[0]
    expect(tpl?.body).toMatch(/var\(--cols-n\)/)
    const grid = container.querySelector<HTMLElement>('[role="table"]')
    expect(grid?.style.getPropertyValue('--cols')).toBe('2fr 1fr 6rem')
    expect(grid?.style.getPropertyValue('--cols-n')).toBe('2fr 6rem')
    expect(container.querySelectorAll('.end')).toHaveLength(4)
  })

  it('head is 38, rows 52, group rows 36', () => {
    expect(rule('.f .tr.th')).toMatch(/min-height:\s*2\.375rem/)
    expect(rule('.f .tr.th')).toMatch(/background:\s*var\(--th-bg\)/)
    expect(rule('.f .tr')).toMatch(/min-height:\s*3\.25rem/)
    expect(rule('.f .grp')).toMatch(/min-height:\s*2\.25rem/)
    expect(within(document.body).queryAllByRole('row')).toHaveLength(0)
  })

  it('passes axe, as a table and as a grid with groups', async () => {
    const a = render(table())
    expect(await axe(a.container)).toHaveNoViolations()
    a.unmount()
    const b = render(table({ onRowClick: () => {}, selectedKey: 'a', groups: [{ title: 'ทั้งหมด', keys: ['a', 'b', 'c'] }] }))
    expect(await axe(b.container)).toHaveNoViolations()
  })

  it('passes axe when empty (both table and interactive grid)', async () => {
    const a = render(table({ rows: [] }))
    expect(await axe(a.container)).toHaveNoViolations()
    a.unmount()
    const b = render(table({ rows: [], onRowClick: () => {} }))
    expect(await axe(b.container)).toHaveNoViolations()
  })

  it('a row with Space opens too, and fireEvent on a row works', () => {
    const onRowClick = vi.fn()
    render(table({ onRowClick }))
    fireEvent.keyDown(screen.getAllByRole('row')[2], { key: ' ' })
    expect(onRowClick).toHaveBeenCalledWith(PONDS[1])
  })
})

describe('row and key-value divider', () => {
  it('a KeyValueRow after a ListRow gets the same divider as after another KeyValueRow (board .kv.dv)', () => {
    expect(rule('.f .row + .kv::before')).toBe(rule('.f .kv + .kv::before'))
    expect(rule('.f .row + .kv::before')).toMatch(/background:\s*var\(--line\)/)
    expect(rules('.f.fd .row + .kv::before').length).toBeGreaterThan(0)
  })
})

test('Widget with onOpen allows a button marked data-card-action without dev error', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <Widget title="ปั๊มน้ำ" icon="pump" tone="pump" span={3} onOpen={() => {}}>
      <button type="button" data-card-action>
        action
      </button>
    </Widget>,
  )
  expect(err).not.toHaveBeenCalled()
  err.mockRestore()
})
