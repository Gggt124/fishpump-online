import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { StrictMode, useRef, useState, type ReactNode } from 'react'
import { axe } from 'vitest-axe'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FRoot } from '@/app/FRoot'
import { setViewportWidth } from '@/test/setup'
import { Dialog } from './Dialog'
import { Drawer } from './Drawer'
import { Inspector } from './Inspector'
import { Popover } from './Popover'
import { Sheet } from './Sheet'
import { ToastHost, useToast } from './Toast'

afterEach(() => setViewportWidth(0))

type Kind = 'Sheet' | 'Dialog' | 'Drawer' | 'Popover'

/** an opener button and one overlay of `kind`, with two buttons inside, closed by its own onClose */
function Harness({ kind, onClosed }: { kind: Kind; onClosed?: () => void }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    onClosed?.()
  }
  const body: ReactNode = (
    <>
      <button>first</button>
      <button>last</button>
    </>
  )
  return (
    <div className="f">
      <button ref={anchor} onClick={() => setOpen(true)}>opener</button>
      {kind === 'Sheet' && <Sheet open={open} onClose={close} title="ชื่อแผ่น">{body}</Sheet>}
      {kind === 'Drawer' && <Drawer open={open} onClose={close} title="ชื่อลิ้นชัก">{body}</Drawer>}
      {kind === 'Popover' && <Popover open={open} onClose={close} anchor={anchor} title="ชื่อกล่อง">{body}</Popover>}
      {kind === 'Dialog' && (
        <Dialog
          open={open}
          title="ชื่อหน้าต่าง"
          confirm={{ label: 'ตกลง', variant: 'primary', onClick: close }}
          cancel={{ onClick: close }}
        />
      )}
    </div>
  )
}

const NAME: Record<Kind, string> = { Sheet: 'ชื่อแผ่น', Dialog: 'ชื่อหน้าต่าง', Drawer: 'ชื่อลิ้นชัก', Popover: 'ชื่อกล่อง' }
/** the last control in DOM order inside the overlay, and the first the trap should land on after it */
const LAST: Record<Kind, string> = { Sheet: 'last', Dialog: 'ตกลง', Drawer: 'last', Popover: 'last' }
const FIRST: Record<Kind, string> = { Sheet: 'first', Dialog: 'ยกเลิก', Drawer: 'ปิด', Popover: 'first' }

async function open(kind: Kind) {
  const user = userEvent.setup()
  const utils = render(<Harness kind={kind} />)
  const opener = screen.getByRole('button', { name: 'opener' })
  await user.click(opener)
  return { user, opener, ...utils }
}

describe.each<Kind>(['Sheet', 'Dialog', 'Drawer', 'Popover'])('%s', (kind) => {
  it('role=dialog with a name', async () => {
    await open(kind)
    expect(screen.getByRole('dialog', { name: NAME[kind] })).toBeInTheDocument()
  })

  it('focus moves inside on open', async () => {
    await open(kind)
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
    expect(document.activeElement).not.toBe(document.body)
  })

  it('Tab from the last control goes to the first', async () => {
    const { user } = await open(kind)
    screen.getByRole('button', { name: LAST[kind] }).focus()
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: FIRST[kind] }))
  })

  it('Shift+Tab from the first control goes to the last', async () => {
    const { user } = await open(kind)
    screen.getByRole('button', { name: FIRST[kind] }).focus()
    await user.tab({ shift: true })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: LAST[kind] }))
  })

  it('Esc closes', async () => {
    const onClosed = vi.fn()
    const user = userEvent.setup()
    render(<Harness kind={kind} onClosed={onClosed} />)
    await user.click(screen.getByRole('button', { name: 'opener' }))
    await user.keyboard('{Escape}')
    expect(onClosed).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('focus returns to the opener', async () => {
    const { user, opener } = await open(kind)
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(opener)
  })

  it('passes axe', async () => {
    const { container } = await open(kind)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('the overlay layer (inside FRoot)', () => {
  // doc 3 2: a Dialog or Sheet opened from content inside a Drawer is a window over the whole screen, so it must not
  // sit inside the Drawer's box (a transform or a scroll box there would place and clip it)
  function InDrawer() {
    const [dlg, setDlg] = useState(false)
    const [sheet, setSheet] = useState(false)
    return (
      <FRoot theme="dark" motion={false}>
        <p>page</p>
        <Drawer open onClose={() => {}} title="ลิ้นชัก">
          <button onClick={() => setDlg(true)}>ถาม</button>
          <button onClick={() => setSheet(true)}>แผ่น</button>
          <Dialog open={dlg} title="ถามจริง" confirm={{ label: 'ตกลง', variant: 'primary', onClick: () => setDlg(false) }} cancel={{ onClick: () => setDlg(false) }} />
          <Sheet open={sheet} onClose={() => setSheet(false)} title="แผ่นจริง"><button>ในแผ่น</button></Sheet>
        </Drawer>
      </FRoot>
    )
  }

  it('Drawer, and a Dialog and a Sheet opened inside it, render in the layer inside .f, not inside the Drawer', async () => {
    setViewportWidth(1200)
    const { container } = render(<InDrawer />)
    const user = userEvent.setup()
    const root = container.querySelector('.f')!
    const layer = root.querySelector(':scope > .flayer')!
    expect(layer).not.toBeNull()
    expect(root).toHaveAttribute('data-theme', 'dark')
    const drawer = screen.getByRole('dialog', { name: 'ลิ้นชัก' })
    expect(layer.contains(drawer)).toBe(true)
    await user.click(screen.getByRole('button', { name: 'ถาม' }))
    const dlg = screen.getByRole('dialog', { name: 'ถามจริง' })
    expect(layer.contains(dlg)).toBe(true)
    expect(drawer.contains(dlg)).toBe(false)
    await user.click(within(dlg).getByRole('button', { name: 'ยกเลิก' }))
    await user.click(screen.getByRole('button', { name: 'แผ่น' }))
    const sheet = screen.getByRole('dialog', { name: 'แผ่นจริง' })
    expect(layer.contains(sheet)).toBe(true)
    expect(drawer.contains(sheet)).toBe(false)
  })

  it('the keys still go to the top overlay, and focus returns to the opener inside the Drawer', async () => {
    setViewportWidth(1200)
    render(<InDrawer />)
    const user = userEvent.setup()
    const opener = screen.getByRole('button', { name: 'ถาม' })
    await user.click(opener)
    const dlg = screen.getByRole('dialog', { name: 'ถามจริง' })
    expect(document.activeElement).toBe(within(dlg).getByRole('button', { name: 'ยกเลิก' }))
    for (let i = 0; i < 4; i++) {
      await user.tab()
      expect(dlg.contains(document.activeElement)).toBe(true)
    }
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'ถามจริง' })).toBeNull()
    // the Drawer is still open: Esc went to the Dialog only
    expect(screen.getByRole('dialog', { name: 'ลิ้นชัก' })).toBeInTheDocument()
    expect(document.activeElement).toBe(opener)
  })

  it('the Popover and the toasts portal into the layer too', async () => {
    function Page() {
      const anchor = useRef<HTMLButtonElement>(null)
      const toast = useToast()
      return (
        <div className="box">
          <button ref={anchor} onClick={() => toast.show('สวัสดี')}>ping</button>
          <Popover open onClose={() => {}} anchor={anchor} title="กล่อง"><p>x</p></Popover>
        </div>
      )
    }
    const { container } = render(<FRoot theme="light" motion={false}><ToastHost><Page /></ToastHost></FRoot>)
    const layer = container.querySelector('.f > .flayer')!
    expect(container.querySelector('.box .pop')).toBeNull()
    expect(layer.querySelector('.pop')).not.toBeNull()
    expect(layer.querySelector('.toasts')).not.toBeNull()
  })

  it('without FRoot the overlay renders where it stands', async () => {
    render(<Harness kind="Dialog" />)
    await userEvent.click(screen.getByRole('button', { name: 'opener' }))
    expect(screen.getByRole('dialog').closest('.f')).not.toBeNull()
  })
})

describe('the focus trap', () => {
  it('skips a control that is not shown (display:none), so Tab cannot leave through it', async () => {
    const user = userEvent.setup()
    render(
      <Drawer open onClose={() => {}} title="t">
        <button>first</button>
        <button>last</button>
        <button style={{ display: 'none' }}>hidden</button>
      </Drawer>,
    )
    screen.getByRole('button', { name: 'last' }).focus()
    await user.tab()
    // the header close button comes first in the Drawer
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'ปิด' }))
  })

  it('Esc that a control inside already handled (defaultPrevented) does not close the overlay', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(
      <Drawer open onClose={onClose} title="t">
        <input aria-label="ค้นหา" onKeyDown={(e) => { if (e.key === 'Escape') e.preventDefault() }} />
        <button>x</button>
      </Drawer>,
    )
    screen.getByRole('textbox', { name: 'ค้นหา' }).focus()
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
    screen.getByRole('button', { name: 'x' }).focus()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('the page behind', () => {
  it.each<Kind>(['Sheet', 'Dialog'])('cannot scroll while a %s is open', async (kind) => {
    document.body.style.overflow = 'auto'
    const { user } = await open(kind)
    expect(document.body.style.overflow).toBe('hidden')
    await user.keyboard('{Escape}')
    expect(document.body.style.overflow).toBe('auto')
    document.body.style.overflow = ''
  })

  it('stays locked until the last of two nested overlays closes', async () => {
    const user = userEvent.setup()
    function Both() {
      const [a, setA] = useState(true)
      const [b, setB] = useState(true)
      return (
        <div className="f">
          <Sheet open={a} onClose={() => setA(false)} title="a"><button>x</button></Sheet>
          <Dialog open={b} title="b" confirm={{ label: 'ok', variant: 'primary', onClick: () => setB(false) }} cancel={{ onClick: () => setB(false) }} />
        </div>
      )
    }
    render(<Both />)
    expect(document.body.style.overflow).toBe('hidden')
    await user.keyboard('{Escape}') // the dialog, on top
    expect(document.body.style.overflow).toBe('hidden')
    await user.keyboard('{Escape}') // the sheet
    expect(document.body.style.overflow).toBe('')
  })
})

describe('Sheet', () => {
  it('is a bottom sheet on the phone, with a handle', async () => {
    await open('Sheet')
    expect(document.querySelector('.f .sheet .grab')).not.toBeNull()
  })

  it('is a window (Dialog look) on narrow and desk: no handle', async () => {
    setViewportWidth(800)
    await open('Sheet')
    expect(document.querySelector('.f .sheet .grab')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'ชื่อแผ่น' })).toHaveAttribute('data-form', 'dialog')
  })

  it('closes on the scrim, and on a swipe down on the handle', async () => {
    const onClose = vi.fn()
    const { rerender } = render(<Sheet open onClose={onClose} title="t"><button>x</button></Sheet>)
    fireEvent.click(document.querySelector('.sheetbg')!)
    expect(onClose).toHaveBeenCalledTimes(1)
    rerender(<Sheet open onClose={onClose} title="t"><button>x</button></Sheet>)
    const head = document.querySelector('.shhd')!
    fireEvent.pointerDown(head, { clientY: 100, pointerId: 1 })
    fireEvent.pointerUp(head, { clientY: 130, pointerId: 1 })
    expect(onClose).toHaveBeenCalledTimes(1) // too short
    fireEvent.pointerDown(head, { clientY: 100, pointerId: 1 })
    fireEvent.pointerUp(head, { clientY: 200, pointerId: 1 })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('shows the footer', async () => {
    render(<Sheet open onClose={() => {}} title="t" footer={<span>ท้ายแผ่น</span>}><button>x</button></Sheet>)
    expect(screen.getByText('ท้ายแผ่น')).toBeInTheDocument()
  })

  it('renders nothing while closed', () => {
    render(<Sheet open={false} onClose={() => {}} title="t">x</Sheet>)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Dialog', () => {
  const base = { open: true, title: 'ลบกฎนี้?', confirm: { label: 'ลบกฎ', variant: 'danger' as const, onClick: () => {} }, cancel: { onClick: () => {} } }

  it('the confirm button can carry an icon (the board: trash on ลบกฎ)', () => {
    render(<Dialog {...base} confirm={{ ...base.confirm, icon: 'trash' }} />)
    expect(screen.getByRole('button', { name: 'ลบกฎ' }).querySelector('svg')).not.toBeNull()
  })

  it('first focus is on cancel, whose label defaults to ยกเลิก', () => {
    render(<Dialog {...base} />)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'ยกเลิก' }))
  })

  it('a given cancel label is used', () => {
    render(<Dialog {...base} cancel={{ label: 'แก้ต่อ', onClick: () => {} }} />)
    expect(screen.getByRole('button', { name: 'แก้ต่อ' })).toBeInTheDocument()
  })

  it('detail is the description; tone picks the icon colour (default bad for danger, info for primary)', () => {
    const { rerender } = render(<Dialog {...base} detail="กู้คืนไม่ได้" />)
    const d = screen.getByRole('dialog')
    expect(d).toHaveAccessibleDescription('กู้คืนไม่ได้')
    expect(d.querySelector('.micon')).toHaveClass('t-bad')
    rerender(<Dialog {...base} confirm={{ ...base.confirm, variant: 'primary' }} />)
    expect(screen.getByRole('dialog').querySelector('.micon')).toHaveClass('t-blue')
    rerender(<Dialog {...base} tone="info" />)
    expect(screen.getByRole('dialog').querySelector('.micon')).toHaveClass('t-blue')
  })

  it('confirm and cancel call their handlers', async () => {
    const yes = vi.fn()
    const no = vi.fn()
    const user = userEvent.setup()
    render(<Dialog {...base} confirm={{ ...base.confirm, onClick: yes }} cancel={{ onClick: no }} />)
    await user.click(screen.getByRole('button', { name: 'ลบกฎ' }))
    expect(yes).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'ยกเลิก' }))
    expect(no).toHaveBeenCalledTimes(1)
  })

  it('confirm busy: aria-busy, ignores a second press, shows its busyText', async () => {
    const yes = vi.fn()
    const user = userEvent.setup()
    render(<Dialog {...base} confirm={{ ...base.confirm, onClick: yes, busy: true }} />)
    const b = screen.getByRole('button', { name: /กำลังส่ง/ })
    expect(b).toHaveAttribute('aria-busy', 'true')
    await user.click(b)
    expect(yes).not.toHaveBeenCalled()
  })

  it('extra: a plain button between confirm and cancel (DOM order = phone order; desk reverses by CSS), axe clean', async () => {
    const other = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<Dialog {...base} extra={{ label: 'ทิ้งที่แก้', onClick: other }} />)
    const names = Array.from(screen.getByRole('dialog').querySelectorAll('.mbtns button')).map((b) => b.textContent)
    expect(names).toEqual(['ลบกฎ', 'ทิ้งที่แก้', 'ยกเลิก'])
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'ยกเลิก' }))
    await user.click(screen.getByRole('button', { name: 'ทิ้งที่แก้' }))
    expect(other).toHaveBeenCalledTimes(1)
    expect(await axe(container)).toHaveNoViolations()
  })

  it('on the computer the DOM order is the visual order: cancel, extra, confirm (Tab goes left to right)', () => {
    setViewportWidth(1200)
    render(<Dialog {...base} extra={{ label: 'ทิ้งที่แก้', onClick: () => {} }} />)
    const names = Array.from(screen.getByRole('dialog').querySelectorAll('.mbtns button')).map((b) => b.textContent)
    expect(names).toEqual(['ยกเลิก', 'ทิ้งที่แก้', 'ลบกฎ'])
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'ยกเลิก' }))
    const css = readFileSync('src/styles/f/overlay.css', 'utf8')
    expect(css).not.toMatch(/row-reverse/)
  })

  it('a click on the dark backdrop does not close it (it is for things that cannot be undone)', () => {
    const no = vi.fn()
    render(<Dialog {...base} cancel={{ onClick: no }} />)
    fireEvent.click(document.querySelector('.modalbg')!)
    expect(no).not.toHaveBeenCalled()
  })
})

describe('Popover', () => {
  it('shows title, children and footer, and closes on a press outside', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    const anchor = { current: document.createElement('button') }
    document.body.append(anchor.current)
    render(<Popover open onClose={onClose} anchor={anchor} title="แจ้งเตือน" footer={<a href="/alerts">ดูทั้งหมด</a>}><button>one</button></Popover>)
    expect(screen.getByRole('dialog', { name: 'แจ้งเตือน' })).toBeInTheDocument()
    expect(screen.getByText('ดูทั้งหมด')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'one' }))
    expect(onClose).not.toHaveBeenCalled()
    await user.click(document.querySelector('.popbg')!)
    expect(onClose).toHaveBeenCalledTimes(1)
    anchor.current.remove()
  })

  it('does not lock the page scroll', () => {
    const anchor = { current: document.createElement('button') }
    render(<Popover open onClose={() => {}} anchor={anchor} title="t"><button>x</button></Popover>)
    expect(document.body.style.overflow).toBe('')
  })
})

describe('Drawer', () => {
  it('has a close button in the header and the footer at the end of the content', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<Drawer open onClose={onClose} title="ปั๊ม" footer={<button>บันทึก</button>}><p>เนื้อหา</p></Drawer>)
    const d = screen.getByRole('dialog', { name: 'ปั๊ม' })
    expect(d.querySelector('.ib2')!.lastElementChild).toContainElement(screen.getByRole('button', { name: 'บันทึก' }))
    await user.click(screen.getByRole('button', { name: 'ปิด' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes on the scrim', () => {
    const onClose = vi.fn()
    render(<Drawer open onClose={onClose} title="t">x</Drawer>)
    fireEvent.click(document.querySelector('.drwbg')!)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('dirty: asks first. แก้ต่อ keeps it open (focus there first), ทิ้งที่แก้ closes', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<Drawer open dirty onClose={onClose} title="กฎ">x</Drawer>)
    await user.click(screen.getByRole('button', { name: 'ปิด' }))
    expect(onClose).not.toHaveBeenCalled()
    const ask = screen.getByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })
    expect(ask).toHaveAccessibleDescription('ที่แก้ไว้ยังไม่ได้ส่งไปที่บอร์ด')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'แก้ต่อ' }))
    await user.keyboard('{Escape}') // Esc closes only the top one: the question
    expect(screen.queryByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'กฎ' })).toBeInTheDocument()
    await user.keyboard('{Escape}') // now the drawer asks again
    await user.click(screen.getByRole('button', { name: 'ทิ้งที่แก้' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('save: the question also offers บันทึก; ok closes, a failed save stays open', async () => {
    const onClose = vi.fn()
    const save = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true })
    const user = userEvent.setup()
    render(<Drawer open dirty save={save} onClose={onClose} title="กฎ">x</Drawer>)
    await user.click(screen.getByRole('button', { name: 'ปิด' }))
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(save).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'กฎ' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'ปิด' }))
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })

  it('a rejecting save closes the question and stays open; ทิ้งที่แก้ does nothing while saving', async () => {
    const onClose = vi.fn()
    let fail!: (e: Error) => void
    const save = vi.fn(() => new Promise<{ ok: boolean }>((_, rej) => { fail = rej }))
    const user = userEvent.setup()
    render(<Drawer open dirty save={save} onClose={onClose} title="กฎ">x</Drawer>)
    await user.click(screen.getByRole('button', { name: 'ปิด' }))
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    await user.click(screen.getByRole('button', { name: 'ทิ้งที่แก้' }))
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => { fail(new Error('boom')) })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })).toBeNull())
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'กฎ' })).toBeInTheDocument()
  })

  it('without save the question has no บันทึก button', async () => {
    const user = userEvent.setup()
    render(<Drawer open dirty onClose={() => {}} title="กฎ">x</Drawer>)
    await user.click(screen.getByRole('button', { name: 'ปิด' }))
    expect(screen.queryByRole('button', { name: 'บันทึก' })).toBeNull()
  })

  it('not dirty: closes at once', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<Drawer open onClose={onClose} title="กฎ">x</Drawer>)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('Inspector', () => {
  it('on desk: a pane beside the list, with a titled heading and a close button', async () => {
    setViewportWidth(1200)
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<div className="f fd"><Inspector title="น้ำร้อน" onClose={onClose} footer={<span>ท้าย</span>}><p>เนื้อหา</p></Inspector></div>)
    const pane = screen.getByRole('complementary', { name: 'น้ำร้อน' })
    expect(pane).toHaveClass('insp')
    expect(screen.getByRole('heading', { name: 'น้ำร้อน' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'ปิด' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('at 768 to 1023 it opens as a Drawer', () => {
    setViewportWidth(800)
    render(<div className="f fd"><Inspector title="น้ำร้อน" onClose={() => {}}><p>เนื้อหา</p></Inspector></div>)
    expect(screen.getByRole('dialog', { name: 'น้ำร้อน' })).toHaveClass('drw')
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('passes axe on desk', async () => {
    setViewportWidth(1200)
    const { container } = render(<div className="f fd"><Inspector title="น้ำร้อน" onClose={() => {}}><p>x</p></Inspector></div>)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('stacking and toasts', () => {
  it('a Popover opened inside an open Drawer is above it', async () => {
    function Page() {
      const anchor = useRef<HTMLButtonElement>(null)
      const [pop, setPop] = useState(false)
      return (
        <Drawer open onClose={() => {}} title="ลิ้นชัก">
          <button ref={anchor} onClick={() => setPop(true)}>bell</button>
          <Popover open={pop} onClose={() => setPop(false)} anchor={anchor} title="กล่อง"><p>x</p></Popover>
        </Drawer>
      )
    }
    const { container } = render(<FRoot theme="light" motion={false}><Page /></FRoot>)
    await userEvent.click(screen.getByRole('button', { name: 'bell' }))
    const kids = [...container.querySelector('.f > .flayer')!.children]
    const drw = kids.findIndex((k) => k.classList.contains('drw'))
    const pop = kids.findIndex((k) => k.classList.contains('pop'))
    expect(drw).toBeGreaterThanOrEqual(0)
    expect(pop).toBeGreaterThan(drw)
    const css = readFileSync('src/styles/f/overlay.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const zOf = (sel: string) =>
      [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1].split(',').some((x) => x.trim() === `.f .${sel}`)).map((m) => m[2]).join('')
    for (const sel of ['sheetbg', 'drwbg', 'modalbg', 'popbg', 'sheet', 'modal', 'pop', 'drw'])
      expect(zOf(sel), sel).toMatch(/z-index:\s*var\(--z-overlay\)/)
    const status = readFileSync('src/styles/f/status.css', 'utf8')
    expect(status.match(/\.f \.toasts \{([^}]*)\}/)![1]).toMatch(/z-index:\s*var\(--z-toast\)/)
  })

  function Shower() {
    const t = useToast()
    return <button onClick={() => t.show('ครั้งเดียว')}>go</button>
  }

  it('a toast survives the window going from computer to phone', async () => {
    const tree = (l: 'desk' | 'phone') => (
      <FRoot theme="light" motion={false} forceLayout={l}><ToastHost><Shower /></ToastHost></FRoot>
    )
    const { rerender } = render(tree('desk'))
    await userEvent.click(screen.getByRole('button', { name: 'go' }))
    await userEvent.click(screen.getByRole('button', { name: 'go' }))
    expect(screen.getAllByText('ครั้งเดียว')).toHaveLength(2)
    rerender(tree('phone'))
    expect(screen.getAllByText('ครั้งเดียว').length).toBeGreaterThan(0)
    expect(screen.getAllByText('ครั้งเดียว')).toHaveLength(2)
  })

  it('under StrictMode a toast still closes once, after its time', () => {
    vi.useFakeTimers()
    try {
      render(<StrictMode><FRoot theme="light" motion={false}><ToastHost><Shower /></ToastHost></FRoot></StrictMode>)
      fireEvent.click(screen.getByRole('button', { name: 'go' }))
      expect(screen.getAllByText('ครั้งเดียว')).toHaveLength(1)
      act(() => void vi.advanceTimersByTime(3999))
      expect(screen.getAllByText('ครั้งเดียว')).toHaveLength(1)
      act(() => void vi.advanceTimersByTime(2))
      expect(screen.queryByText('ครั้งเดียว')).toBeNull()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('overlay.css', () => {
  const css = readFileSync('src/styles/f/overlay.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  it('every rule starts with .f, nothing is a media query for layout, no hex', () => {
    const heads = css.split('}').map((s) => s.slice(0, s.indexOf('{')).trim()).filter((h) => h && !h.startsWith('@') && !/^(from|to|\d+%)/.test(h))
    for (const h of heads) for (const sel of h.split(',')) expect(sel.trim().startsWith('.f')).toBe(true)
    expect(css).not.toMatch(/@media[^{]*max-width/)
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })
  it('the computer drawer footer starts at the left, save first (F-System board)', () => {
    const ft = css.match(/\.f\.fd \.drwft\s*\{([^}]*)\}/)![1]
    expect(ft).toMatch(/flex-direction:\s*row/)
    expect(ft).not.toMatch(/flex-end/)
  })
  it('motion is multiplied by --m', () => {
    for (const m of css.matchAll(/animation:[^;]*/g)) expect(m[0]).toMatch(/--m|--t-/)
  })
  it('the phone sheet keeps its footer above the home indicator (safe area)', () => {
    const sheet = css.match(/\.f \.sheet\s*\{([^}]*)\}/)![1]
    expect(sheet).toMatch(/padding:[^;]*calc\(1\.625rem \+ env\(safe-area-inset-bottom/)
  })
})

describe('Popover footer', () => {
  it('a line sits above the footer link (board .popdiv), none without a footer', () => {
    const anchor = { current: document.body }
    const { unmount } = render(
      <Popover open onClose={() => {}} anchor={anchor} title="แจ้งเตือน" footer={<button className="popft">ดูทั้งหมด</button>}>x</Popover>,
    )
    const div = document.querySelector('.pop .popdiv')!
    expect(div).not.toBeNull()
    expect(div.nextElementSibling).toHaveClass('popft')
    unmount()
    render(<Popover open onClose={() => {}} anchor={anchor} title="แจ้งเตือน">x</Popover>)
    expect(document.querySelector('.popdiv')).toBeNull()
  })
  it('.popdiv is a 1px line in --line', () => {
    const css = readFileSync('src/styles/f/overlay.css', 'utf8')
    expect(css).toMatch(/\.f \.popdiv\s*\{[^}]*height:\s*1px[^}]*background:\s*var\(--line\)/)
  })
})
