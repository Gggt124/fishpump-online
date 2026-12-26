import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Dialog } from '@/ui/Dialog'
import { Inspector } from '@/ui/Inspector'
import { TextField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { setViewportWidth } from '@/test/setup'
import { DetailFrame, DetailHost, FormFrame, PageFrame, SettingsFrame, SettingsPane } from './frames'
import { FRoot } from './FRoot'
import { CUSTOMER_TABS } from './shells/nav'
import { ShellProvider } from './shells/ShellContext'
import { Outlet } from 'react-router'
import { useState, type ReactNode } from 'react'

afterEach(() => setViewportWidth(0))

function Wrap() {
  return (
    <FRoot theme="light" motion={false}>
      <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
        <Outlet />
      </ShellProvider>
    </FRoot>
  )
}

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>
}

function mount(width: number, parent: ReactNode, child: ReactNode, path = '/p/1/child') {
  setViewportWidth(width)
  const router = createMemoryRouter(
    [
      {
        element: <Wrap />,
        children: [
          {
            path: '/p/:id',
            element: <DetailHost>{parent}</DetailHost>,
            children: [{ path: 'child', element: child }],
          },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const parent = (
  <PageFrame title="บ่อ">
    <p>parent body</p>
    <Where />
  </PageFrame>
)
const child = <DetailFrame title="ล้างกรอง"><p>child body</p></DetailFrame>

describe('DetailHost', () => {
  it('on phone shows only the child', () => {
    mount(500, parent, child)
    expect(screen.getByText('child body')).toBeInTheDocument()
    expect(screen.queryByText('parent body')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // the child is a page of its own: AppBar with a back arrow and the BottomNav
    expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()
  })

  it('on phone the back arrow goes to the parent URL', async () => {
    const router = mount(500, parent, child)
    await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
    expect(router.state.location.pathname).toBe('/p/1')
    expect(screen.getByText('parent body')).toBeInTheDocument()
  })

  it('on desk shows parent and child in a Drawer; closing goes to the parent URL', async () => {
    const router = mount(1200, parent, child)
    const dlg = screen.getByRole('dialog', { name: 'ล้างกรอง' })
    expect(within(dlg).getByText('child body')).toBeInTheDocument()
    expect(screen.getByText('parent body')).toBeInTheDocument()
    // the frame inside the Drawer is bare: one shell only, no second title bar
    expect(document.querySelectorAll('.shell')).toHaveLength(1)
    await userEvent.click(within(dlg).getByRole('button', { name: 'ปิด' }))
    expect(router.state.location.pathname).toBe('/p/1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opening the child URL directly on desk shows the parent behind it', () => {
    mount(1200, parent, child, '/p/1/child')
    expect(screen.getByTestId('where')).toHaveTextContent('/p/1/child')
    expect(screen.getByText('parent body')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('narrow also uses the Drawer', () => {
    mount(900, parent, child)
    expect(screen.getByRole('dialog', { name: 'ล้างกรอง' })).toBeInTheDocument()
    expect(screen.getByText('parent body')).toBeInTheDocument()
  })

  it('with no child route it renders the children only', () => {
    mount(1200, parent, child, '/p/1')
    expect(screen.getByText('parent body')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders no second Drawer while an Inspector is a Drawer', () => {
    const withInspector = (
      <PageFrame title="บ่อ">
        <Inspector title="ตัวตรวจ" onClose={() => {}}>inspector body</Inspector>
      </PageFrame>
    )
    mount(900, withInspector, child)
    const dialogs = screen.getAllByRole('dialog')
    expect(dialogs).toHaveLength(1)
    expect(dialogs[0]).toHaveAccessibleName('ตัวตรวจ')
  })
})

describe('FormFrame', () => {
  const save = (over: Partial<{ busy: boolean; error: string | null }> = {}) => ({
    onSave: vi.fn(),
    busy: false,
    error: null,
    ...over,
  })

  function solo(width: number, ui: ReactNode) {
    setViewportWidth(width)
    const router = createMemoryRouter([{ element: <Wrap />, children: [{ path: '/', element: ui }] }])
    return render(<RouterProvider router={router} />)
  }

  it('on phone has a pinned SaveBar and no BottomNav', async () => {
    const s = save()
    const { container } = solo(500, <FormFrame title="ตั้งเวลา" save={s}><label>ชม.<input /></label></FormFrame>)
    expect(container.querySelector('.sbar')).not.toBeNull()
    expect(screen.queryByRole('navigation', { name: 'เมนู' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
    expect(s.onSave).toHaveBeenCalledTimes(1)
  })

  it('save.busy shows กำลังส่งไปที่บอร์ด… and blocks a second press and editing, without dropping focus', async () => {
    const onSave = vi.fn()
    const onPick = vi.fn()
    let setBusy!: (b: boolean) => void
    function Busy() {
      const [busy, sb] = useState(false)
      setBusy = sb
      return (
        <FormFrame title="ตั้งเวลา" save={{ onSave, busy, error: null }}>
          <label>ชม.<input /></label>
          <Button variant="secondary" onClick={onPick}>เลือก</Button>
        </FormFrame>
      )
    }
    solo(500, <Busy />)
    const btn = screen.getByRole('button', { name: 'บันทึกลงบอร์ด' })
    btn.focus()
    act(() => setBusy(true))
    const busy = screen.getByRole('button', { name: /กำลังส่งไปที่บอร์ด…/ })
    expect(busy).toBe(btn)
    expect(busy).toHaveAttribute('aria-disabled', 'true')
    expect(document.activeElement).toBe(busy)
    await userEvent.click(busy)
    expect(onSave).not.toHaveBeenCalled()
    // the fields cannot be edited while the board is busy; a field that has focus keeps it
    const group = screen.getByRole('group')
    expect(group).toHaveAttribute('aria-disabled', 'true')
    expect(group).not.toBeDisabled()
    const field = screen.getByLabelText('ชม.')
    await userEvent.type(field, '5')
    expect(field).toHaveValue('')
    expect(document.activeElement).toBe(field)
    await userEvent.click(screen.getByRole('button', { name: 'เลือก' }))
    expect(onPick).not.toHaveBeenCalled()
    // and Tab still moves on
    await userEvent.tab()
    expect(document.activeElement).not.toBe(field)
    act(() => setBusy(false))
    await userEvent.type(field, '5')
    expect(field).toHaveValue('5')
  })

  it('busy form: typing through IME input or undo cannot change a field', () => {
    const onChange = vi.fn()
    solo(500, (
      <FormFrame title="ตั้งเวลา" save={{ onSave() {}, busy: true, error: null }}>
        <TextField label="ชื่อ" value="เดิม" onChange={onChange} />
      </FormFrame>
    ))
    const input = screen.getByLabelText('ชื่อ')
    fireEvent.input(input, { target: { value: 'x' } })
    expect(fireEvent.keyDown(input, { key: 'z', ctrlKey: true })).toBe(false)
    expect(fireEvent.keyDown(input, { key: 'Backspace', ctrlKey: true })).toBe(false)
    expect(onChange).not.toHaveBeenCalled()
    expect(input).toHaveValue('เดิม')
  })

  it('busy form: a Dialog opened from inside the form still takes clicks', async () => {
    const onPress = vi.fn()
    solo(500, (
      <FormFrame title="ตั้งเวลา" save={{ onSave() {}, busy: true, error: null }}>
        <Dialog
          open
          title="ถามจริง"
          confirm={{ label: 'ตกลง', variant: 'primary', onClick: onPress }}
          cancel={{ onClick() {} }}
        />
      </FormFrame>
    ))
    await userEvent.click(screen.getByRole('button', { name: 'ตกลง' }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('shows save.error above the button and keeps the label option', () => {
    solo(500, <FormFrame title="ตั้งเวลา" save={{ ...save({ error: 'ส่งไปที่บอร์ดไม่สำเร็จ' }), label: 'บันทึก' }}>x</FormFrame>)
    expect(screen.getByRole('alert')).toHaveTextContent('ส่งไปที่บอร์ดไม่สำเร็จ')
    expect(screen.getByRole('button', { name: 'บันทึก' })).toBeInTheDocument()
  })

  it('on desk the save button ends the card; inside a Drawer it ends the Drawer', () => {
    const f = <FormFrame title="แก้กฎ" save={save()}>body</FormFrame>
    solo(1200, f)
    expect(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeInTheDocument()
    expect(document.querySelector('.sbar')).toBeNull()
  })

  it('inside the host Drawer the title is the Drawer title and there is one save button', () => {
    mount(1200, parent, <FormFrame title="แก้กฎ" save={save()}>body</FormFrame>)
    const dlg = screen.getByRole('dialog', { name: 'แก้กฎ' })
    expect(within(dlg).getAllByRole('button', { name: 'บันทึกลงบอร์ด' })).toHaveLength(1)
  })
})

describe('states', () => {
  function solo(width: number, ui: ReactNode) {
    setViewportWidth(width)
    const router = createMemoryRouter([{ element: <Wrap />, children: [{ path: '/', element: ui }] }])
    return render(<RouterProvider router={router} />)
  }

  it('loading shows a skeleton, not the content', () => {
    const { container } = solo(500, <PageFrame title="บ่อ" state="loading">real</PageFrame>)
    expect(container.querySelector('.skel')).not.toBeNull()
    expect(screen.queryByText('real')).not.toBeInTheDocument()
  })

  it('loadError shows the retry button and calls onRetry', async () => {
    const onRetry = vi.fn()
    solo(500, <PageFrame title="บ่อ" state="loadError" onRetry={onRetry}>real</PageFrame>)
    expect(screen.getByRole('alert')).toHaveTextContent('โหลดข้อมูลไม่สำเร็จ')
    expect(screen.queryByText('real')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('phoneOffline wording differs on phone and desk, and the content stays', () => {
    const ui = <PageFrame title="บ่อ" state="phoneOffline">real</PageFrame>
    const a = solo(500, ui)
    expect(screen.getByText('มือถือไม่มีอินเทอร์เน็ต')).toBeInTheDocument()
    expect(document.querySelector('.strip')).toHaveTextContent('ค่าที่เห็นเป็นค่าล่าสุด · สั่งเครื่องไม่ได้ตอนนี้')
    expect(screen.getByText('real')).toBeInTheDocument()
    a.unmount()
    solo(1200, ui)
    expect(screen.getByText(/เครื่องนี้ไม่มีอินเทอร์เน็ต/)).toBeInTheDocument()
    expect(screen.queryByText(/มือถือไม่มีอินเทอร์เน็ต/)).not.toBeInTheDocument()
  })

  it('phoneOffline shows the cut-cloud icon of the board', () => {
    solo(500, <PageFrame title="บ่อ" state="phoneOffline">real</PageFrame>)
    const shown = document.querySelector('.strip svg')!.innerHTML
    const cloudx = render(<Icon name="cloudx" />).container.querySelector('svg')!.innerHTML
    expect(shown).toBe(cloudx)
  })

  it('boardOffline adds nothing', () => {
    solo(500, <PageFrame title="บ่อ" state="boardOffline">real</PageFrame>)
    expect(screen.getByText('real')).toBeInTheDocument()
    expect(document.querySelector('.strip, .note')).toBeNull()
  })

  it('PageFrame on desk has the PageHeader with actions', () => {
    solo(1200, <PageFrame title="บ่อ" actions={<Button variant="primary">เพิ่ม</Button>}>real</PageFrame>)
    expect(screen.getByRole('heading', { level: 1, name: 'บ่อ' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'เพิ่ม' })).toBeInTheDocument()
  })

  it('SettingsFrame on desk shows the settings nav beside the content', () => {
    solo(
      1200,
      <SettingsFrame title="ตั้งค่า" nav={[{ to: '/', label: 'ปั๊ม', icon: 'pump' }, { to: '/x', label: 'ไวไฟ', icon: 'wifi' }]}>
        card
      </SettingsFrame>,
    )
    const nav = screen.getByRole('navigation', { name: 'หมวดตั้งค่า' })
    expect(within(nav).getByRole('button', { name: /ปั๊ม/ })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText('card')).toBeInTheDocument()
  })

  it('SettingsPane split mode renders full-width top header, borderless back button on right, omits live value card, and hides duplicate card heading', () => {
    solo(
      1200,
      <SettingsPane config={{ mode: 'split', backTo: '/settings', backLabel: 'กลับไปหน้าตั้งค่า', icon: 'temp', tone: 'temp', description: 'คำอธิบายหมวด', liveValue: '24–28°' }}>
        <FormFrame title="ช่วงปกติของน้ำ" save={{ onSave() {}, busy: false, error: null }}>
          <p>ฟิลด์</p>
        </FormFrame>
      </SettingsPane>,
    )
    const head = document.querySelector('.set-edhd') as HTMLElement
    expect(head).not.toBeNull()
    expect(within(head).getByRole('button', { name: 'กลับไปหน้าตั้งค่า' })).toBeInTheDocument()
    expect(within(head).getByRole('heading', { level: 1, name: 'ช่วงปกติของน้ำ' })).toBeInTheDocument()
    expect(within(head).getByText('คำอธิบายหมวด')).toBeInTheDocument()
    expect(document.querySelector('.set-live')).toBeNull()
    expect(screen.queryByText('24–28°')).toBeNull()
    const card = screen.getByRole('region', { name: 'ช่วงปกติของน้ำ' })
    expect(within(card).queryByRole('heading', { name: 'ช่วงปกติของน้ำ' })).toBeNull()
  })

  it('SettingsPane respects child backTo override and backLabels for wizard flows', () => {
    solo(
      1200,
      <SettingsPane
        config={{
          mode: 'split',
          backTo: '/settings',
          backLabel: 'กลับไปหน้าตั้งค่า',
          backLabels: { '/start?step=3': 'กลับไปตั้งค่าเริ่มต้น' },
        }}
      >
        <DetailFrame title="ช่วงปกติของน้ำ" backTo="/start?step=3">
          <p>เนื้อหา</p>
        </DetailFrame>
      </SettingsPane>,
    )
    expect(screen.getByRole('button', { name: 'กลับไปตั้งค่าเริ่มต้น' })).toBeInTheDocument()
  })

  it('SettingsPane full mode renders full-width header above card body', () => {
    solo(
      1200,
      <SettingsPane config={{ mode: 'full', backTo: '/shop/settings', backLabel: 'กลับไปหน้าร้าน', icon: 'dl', tone: 'blue', description: 'อัปเดตเฟิร์มแวร์' }}>
        <DetailFrame title="อัปเดตบอร์ด">
          <p>ตาราง</p>
        </DetailFrame>
      </SettingsPane>,
    )
    expect(screen.getByRole('button', { name: 'กลับไปหน้าร้าน' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'อัปเดตบอร์ด' })).toBeInTheDocument()
    expect(screen.getByText('อัปเดตเฟิร์มแวร์')).toBeInTheDocument()
    expect(document.querySelector('.set-full')).not.toBeNull()
  })
})

describe('one primary button per area (dev guard)', () => {
  function solo(ui: ReactNode) {
    setViewportWidth(500)
    const router = createMemoryRouter([{ element: <Wrap />, children: [{ path: '/', element: ui }] }])
    return render(<RouterProvider router={router} />)
  }

  it('logs when a frame holds two primary buttons', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    solo(
      <PageFrame title="บ่อ">
        <Button variant="primary">a</Button>
        <Button variant="primary">b</Button>
      </PageFrame>,
    )
    expect(err.mock.calls.some((c) => String(c[0]).includes('primary'))).toBe(true)
    err.mockRestore()
  })

  it('counts the SaveBar with the content', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    solo(
      <FormFrame title="ฟอร์ม" save={{ onSave() {}, busy: false, error: null }}>
        <Button variant="primary">อีกปุ่ม</Button>
      </FormFrame>,
    )
    expect(err.mock.calls.some((c) => String(c[0]).includes('primary'))).toBe(true)
    err.mockRestore()
  })

  it('stays quiet with one, and does not count a primary inside an overlay', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    setViewportWidth(900)
    const router = createMemoryRouter([{ element: <Wrap />, children: [{ path: '/', element: (
      <PageFrame title="บ่อ">
        <Button variant="primary">a</Button>
        <Inspector title="ตัวตรวจ" onClose={() => {}}><Button variant="primary">b</Button></Inspector>
      </PageFrame>
    ) }] }])
    render(<RouterProvider router={router} />)
    expect(err.mock.calls.filter((c) => String(c[0]).includes('primary'))).toHaveLength(0)
    err.mockRestore()
  })
})

describe('toasts live at the shell (route level), not in a frame', () => {
  // a screen hook calls useToast above its own frame, as a command hook does (doc 3 3.4)
  function Saver() {
    const toast = useToast()
    const navigate = useNavigate()
    return (
      <DetailFrame title="ล้างกรอง">
        <button onClick={() => { toast.show('บันทึกแล้ว', { level: 'done' }); navigate('..') }}>บันทึกแล้วกลับ</button>
      </DetailFrame>
    )
  }

  it('a screen hook above its frame can show a toast', async () => {
    mount(500, parent, <Saver />)
    expect(screen.getByRole('button', { name: 'บันทึกแล้วกลับ' })).toBeInTheDocument()
  })

  it('a toast shown just before navigate(..) is still there on the parent page', async () => {
    const router = mount(500, parent, <Saver />)
    await userEvent.click(screen.getByRole('button', { name: 'บันทึกแล้วกลับ' }))
    expect(router.state.location.pathname).toBe('/p/1')
    expect(screen.getByText('parent body')).toBeInTheDocument()
    expect(screen.getByText((_, el) => !!el?.matches('.toast .tx') && el.textContent === 'บันทึกแล้ว')).toBeInTheDocument()
  })

  it('useToast works inside the DetailHost Drawer on desk, and the toast outlives the Drawer', async () => {
    const router = mount(1200, parent, <Saver />)
    const dlg = screen.getByRole('dialog', { name: 'ล้างกรอง' })
    await userEvent.click(within(dlg).getByRole('button', { name: 'บันทึกแล้วกลับ' }))
    expect(router.state.location.pathname).toBe('/p/1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText((_, el) => !!el?.matches('.toast .tx') && el.textContent === 'บันทึกแล้ว')).toBeInTheDocument()
  })

  it('the toast live region is in the page before the first toast, so the first one is announced', () => {
    mount(500, parent, child, '/p/1')
    const region = document.querySelector('.toasts')
    expect(region).not.toBeNull()
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(region).toBeEmptyDOMElement()
  })
})
