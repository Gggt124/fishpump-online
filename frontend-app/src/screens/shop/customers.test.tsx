import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { Layout } from '@/app/layout'
import { HttpError } from '@/tb/http'
import type { AppUser } from '@/tb/client'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

let pondPeopleArchived = true
vi.mock('@/app/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/features')>()
  return {
    ...actual,
    archived: (k: Parameters<typeof actual.archived>[0]) => (k === 'pondPeople' ? pondPeopleArchived : actual.archived(k)),
  }
})
afterEach(() => {
  pondPeopleArchived = true
})

const NOW = Date.now()

const GOOD = { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true, pump_phase: 'ON' }
const link = { tb_link: { device_name: 'x', fw_version: '0.4.0' } }
const dev = (id: string, name: string, customerId: string | null, customerTitle: string | null) => ({
  id, name, label: null, customerId, customerTitle, firmwareId: null, createdTime: 1,
})
const user = (over: Partial<AppUser>): AppUser => ({
  id: 'u', email: 'a@example.com', firstName: null, authority: 'CUSTOMER_USER', role: null, lastLoginTs: null, activated: true, ...over,
})

function setup(): FakeTb {
  const tb = createFakeTb({
    user: OWNER,
    ponds: [
      { id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน' },
      { id: 'd2', name: 'fishpump-bb', label: 'บ่อว่างหนึ่ง' },
      { id: 'd3', name: 'fishpump-cc', label: 'บ่อโรงแรม' },
      { id: 'd4', name: 'fishpump-dd', label: 'บ่อว่างสอง' },
    ],
    snapshots: {
      d1: makeSnapshot({ telemetry: { ...GOOD, dry_run_state: 'locked', dry_run_trips: 3 }, client: link, server: { active: true } }, NOW - 5000),
      d2: makeSnapshot({ telemetry: GOOD, client: link, server: { active: true } }, NOW - 5000),
      d3: makeSnapshot({ telemetry: GOOD, client: link, server: { active: true } }, NOW - 5000),
      d4: makeSnapshot({ telemetry: GOOD, client: link, server: { active: true } }, NOW - 5000),
    },
  })
  tb.devices = [
    dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย'),
    dev('d2', 'fishpump-bb', null, null),
    dev('d3', 'fishpump-cc', 'c2', 'โรงแรมริมน้ำ'),
    dev('d4', 'fishpump-dd', null, null),
  ]
  tb.customers = [
    { id: 'c1', title: 'คุณสมชาย', phone: '081-234-5678', email: 'somchai@gmail.com' },
    { id: 'c2', title: 'โรงแรมริมน้ำ', phone: null, email: null },
    { id: 'c3', title: 'คุณวิไล', phone: '089-111-2222', email: 'wilai@example.com' },
    { id: 'c4', title: 'ร้านกาแฟ', phone: null, email: null },
  ]
  tb.users = {
    c1: [
      user({ id: 'u1', email: 'somchai@gmail.com', firstName: 'สมชาย', lastLoginTs: NOW - 3 * 3_600_000 - 120_000 }),
      user({ id: 'u1f', email: 'somying@gmail.com', firstName: 'สมหญิง', role: 'family', lastLoginTs: NOW - 2 * 3_600_000 - 120_000 }),
    ],
    c2: [user({ id: 'u2', email: 'a@hotel.example', lastLoginTs: NOW - 2 * 86_400_000 }), user({ id: 'u3', email: 'b@hotel.example', lastLoginTs: NOW - 5 * 86_400_000 })],
    c3: [user({ id: 'u4', email: 'wilai@example.com', activated: false })],
    c4: [],
  }
  tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: '02-000-0000', server: null }
  return tb
}

const open = async (tb: FakeTb, layout: Layout = 'desk', path = '/shop/customers') => {
  const r = renderApp(tb, path, { layout })
  await screen.findByRole('heading', { level: 1, name: 'ลูกค้า' })
  if (layout !== 'phone') {
    await screen.findByRole('grid')
  }
  return r
}

const gridRowOf = (name: string) => {
  const grid = screen.getByRole('grid')
  return within(grid).getByText(name).closest('[role="row"]')! as HTMLElement
}

const openAddDrawer = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มลูกค้า' }))
  return screen.findByRole('dialog', { name: 'เพิ่มลูกค้า' })
}

describe('CustomersScreen & CustomerDetailPanel', () => {
  test('desk renders DataTable + Inspector, shows ponds, worst status, and last sign in', async () => {
    await open(setup(), 'desk')
    await waitFor(() => expect(gridRowOf('คุณสมชาย')).toHaveTextContent('1 ต้องแก้'))
    expect(screen.getByText('4 ราย · 2 บ่อ')).toBeInTheDocument()

    const somchai = gridRowOf('คุณสมชาย')
    expect(somchai).toHaveTextContent('somchai@gmail.com')
    expect(somchai).not.toHaveTextContent('2 บัญชี')
    expect(somchai).toHaveTextContent('1 บ่อ')
    await waitFor(() => expect(somchai).toHaveTextContent('3 ชม. ที่แล้ว'))

    const hotel = gridRowOf('โรงแรมริมน้ำ')
    expect(hotel).toHaveTextContent('a@hotel.example')
    expect(hotel).not.toHaveTextContent('2 บัญชี')
    expect(hotel).toHaveTextContent('ปกติ')
    expect(hotel).toHaveTextContent('2 วันที่แล้ว')

    expect(gridRowOf('ร้านกาแฟ')).toHaveTextContent('ยังไม่มีบ่อ')

    // Desk auto-opens Inspector pane for selected customer
    const inspector = screen.getByRole('complementary', { name: 'คุณสมชาย' })
    expect(within(inspector).getByText('บ่อของลูกค้า · 1')).toBeInTheDocument()
    expect(within(inspector).queryByText('คนที่ดูบ่อได้')).toBeNull()
    expect(within(inspector).queryByRole('button', { name: 'เชิญคนเพิ่ม' })).toBeNull()
  })

  test('narrow renders DataTable and opens customer detail in a Drawer', async () => {
    const { router } = await open(setup(), 'narrow')
    expect(screen.queryByRole('complementary')).toBeNull()
    await userEvent.click(gridRowOf('คุณสมชาย'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/customers/c1'))
    const drawer = await screen.findByRole('dialog', { name: 'คุณสมชาย' })
    expect(within(drawer).getByText('บ่อของลูกค้า · 1')).toBeInTheDocument()
    expect(within(drawer).queryByText('คนที่ดูบ่อได้')).toBeNull()
    expect(within(drawer).queryByRole('button', { name: 'เชิญคนเพิ่ม' })).toBeNull()
  })

  test('phone renders ListRow items and navigates to /shop/customers/:userId DetailFrame', async () => {
    const tb = setup()
    const { router } = await open(tb, 'phone')
    expect(screen.queryByRole('grid')).toBeNull()
    expect(await screen.findByText('4 ราย · 2 บ่อ')).toBeInTheDocument()

    const somchaiRow = await screen.findByRole('button', { name: /คุณสมชาย/ })
    await userEvent.click(somchaiRow)
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/customers/c1'))

    expect(await screen.findByRole('heading', { level: 1, name: 'คุณสมชาย' })).toBeInTheDocument()
    expect(screen.getByText('บ่อของลูกค้า · 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^บ่อหน้าบ้าน/ })).toBeInTheDocument()
    expect(screen.queryByText('คนที่ดูบ่อได้')).toBeNull()
    expect(screen.queryByRole('button', { name: 'เชิญคนเพิ่ม' })).toBeNull()
  })

  test('archived pondPeople hides คนที่ดูบ่อได้, uses primary account silently on >1 users, updates edit help copy, and offers เชิญบัญชีลูกค้า for 0-account customer', async () => {
    const tb = setup()
    tb.customers[3] = { id: 'c4', title: 'ร้านกาแฟ', phone: '082-222-3333', email: 'cafe@example.com' }
    tb.users.c1 = [
      user({ id: 'u1p', email: 'pending@gmail.com', firstName: 'รอเปิด', activated: false }),
      user({ id: 'u1a', email: 'active@gmail.com', firstName: 'ตัวจริง', activated: true, lastLoginTs: NOW - 60_000 }),
    ]

    await open(tb, 'desk')
    const somchaiRow = gridRowOf('คุณสมชาย')
    await waitFor(() => expect(somchaiRow).toHaveTextContent('active@gmail.com'))
    expect(somchaiRow).not.toHaveTextContent('2 บัญชี')
    expect(somchaiRow).not.toHaveTextContent('รอเปิดลิงก์เชิญ')

    const inspector = screen.getByRole('complementary', { name: 'คุณสมชาย' })
    expect(within(inspector).getByText(/active@gmail\.com/)).toBeInTheDocument()
    expect(within(inspector).queryByText('คนที่ดูบ่อได้')).toBeNull()
    expect(within(inspector).queryByRole('button', { name: 'เชิญคนเพิ่ม' })).toBeNull()
    expect(within(inspector).queryByRole('alert')).toBeNull()

    await userEvent.click(within(inspector).getByRole('button', { name: 'แก้ไข' }))
    const editDialog = await screen.findByRole('dialog', { name: 'แก้ไขข้อมูลลูกค้า' })
    expect(within(editDialog).getByText(phrase('ใช้ติดต่อเท่านั้น หากต้องการเปลี่ยนอีเมลล็อกอินให้ติดต่อผู้ดูแลระบบ'))).toBeInTheDocument()
    await userEvent.click(within(editDialog).getByRole('button', { name: 'ปิด' }))

    // Zero-account customer offers enabled เชิญบัญชีลูกค้า with pre-filled name/email
    await userEvent.click(gridRowOf('ร้านกาแฟ'))
    const cafeInspector = await screen.findByRole('complementary', { name: 'ร้านกาแฟ' })
    const inviteBtn = within(cafeInspector).getByRole('button', { name: 'เชิญบัญชีลูกค้า' })
    expect(inviteBtn).toBeEnabled()
    await userEvent.click(inviteBtn)
    const invDialog = await screen.findByRole('dialog', { name: 'เชิญบัญชีลูกค้า' })
    expect(within(invDialog).getByLabelText('ชื่อ')).toHaveValue('ร้านกาแฟ')
    expect(within(invDialog).getByLabelText('อีเมล')).toHaveValue('cafe@example.com')
    expect(within(invDialog).queryByRole('radio')).toBeNull()
  })

  test('a pond that cannot be read counts as offline', async () => {
    const tb = setup()
    tb.snapshot = async (id: string) => {
      if (id === 'd3') throw new Error('boom')
      return tb.snapshots[id]
    }
    await open(tb, 'desk')
    await waitFor(() => expect(gridRowOf('โรงแรมริมน้ำ')).toHaveTextContent('ติดต่อไม่ได้'))
  })

  test('a pond still loading is not called offline', async () => {
    const slow = setup()
    slow.snapshot = () => new Promise(() => {})
    await open(slow, 'desk')
    expect(gridRowOf('โรงแรมริมน้ำ')).toHaveTextContent('กำลังอ่านสถานะ')
    expect(gridRowOf('โรงแรมริมน้ำ')).not.toHaveTextContent('ติดต่อไม่ได้')
  })

  test('a customer still waiting on the invite shows ลิงก์เชิญ and copies the raw URL in one click with real TTL toast', async () => {
    const tb = setup()
    const written: string[] = []
    const origClipboard = navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
    try {
      await open(tb, 'desk')
      expect(within(screen.getByRole('grid')).getByText('ลิงก์เชิญ')).toBeInTheDocument()
      const row = gridRowOf('คุณวิไล')
      await waitFor(() => expect(row).toHaveTextContent('รอเปิดลิงก์เชิญ'))
      expect(row).toHaveTextContent('ยังไม่เคยเข้า')
      expect(within(gridRowOf('คุณสมชาย')).queryByRole('button', { name: /คัดลอกลิงก์เชิญ/ })).toBeNull()
      await userEvent.click(within(row).getByRole('button', { name: 'คัดลอกลิงก์เชิญ คุณวิไล' }))
      await waitFor(() => expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u4']))
      expect(tb.resent).toEqual([])
      expect(await screen.findByText(phrase('คัดลอกลิงก์เชิญแล้ว · ใช้ได้ 24 ชั่วโมง'))).toBeInTheDocument()
      expect(screen.queryByText(/ระบบยังส่งอีเมลไม่ได้/)).toBeNull()
      expect(screen.queryByText(/activateToken=/)).toBeNull()
      expect(screen.queryByDisplayValue(/activateToken=/)).toBeNull()
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClipboard })
    }
  })

  test('one-click copy omits TTL when activationLinkInfo returns ttlMs null', async () => {
    const tb = setup()
    tb.activationLinkInfo = async (id) => ({
      url: `https://fishpump.test/login/activate?activateToken=${id}`,
      ttlMs: null,
    })
    const written: string[] = []
    const origClipboard = navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
    try {
      await open(tb, 'desk')
      await userEvent.click(await within(gridRowOf('คุณวิไล')).findByRole('button', { name: 'คัดลอกลิงก์เชิญ คุณวิไล' }))
      await waitFor(() => expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u4']))
      expect(await screen.findByText(phrase('คัดลอกลิงก์เชิญแล้ว'))).toBeInTheDocument()
      expect(screen.queryByText(/7 วัน/)).toBeNull()
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClipboard })
    }
  })

  test('copying over HTTP LAN without navigator.clipboard falls back to execCommand copy without exposing raw URL', async () => {
    const tb = setup()
    const origClipboard = navigator.clipboard
    const origExec = document.execCommand
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    const execSpy = vi.fn().mockReturnValue(true)
    document.execCommand = execSpy

    try {
      await open(tb, 'desk')
      const d = within(await openAddDrawer())
      await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
      await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
      await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
      expect(await d.findByRole('button', { name: 'คัดลอกลิงก์เชิญ' })).toBeInTheDocument()
      expect(d.queryByText(/https:\/\/fishpump\.test/)).toBeNull()
      expect(d.queryByDisplayValue(/activateToken=/)).toBeNull()

      await userEvent.click(d.getByRole('button', { name: 'คัดลอกลิงก์เชิญ' }))
      expect(execSpy).toHaveBeenCalledWith('copy')
      expect(await screen.findByText(phrase('คัดลอกแล้ว'))).toBeInTheDocument()
      expect(d.queryByDisplayValue(/activateToken=/)).toBeNull()
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClipboard })
      document.execCommand = origExec
    }
  })

  test('when the clipboard is refused after fetch, retry button copies from memory without refetching or exposing raw URL', async () => {
    const tb = setup()
    let infoCalls = 0
    tb.activationLinkInfo = async (id) => {
      infoCalls++
      return { url: `https://fishpump.test/login/activate?activateToken=${id}`, ttlMs: 86_400_000 }
    }
    let deny = true
    const written: string[] = []
    const origClipboard = navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (t: string) => {
          if (deny) throw new Error('denied')
          written.push(t)
        },
      },
    })
    const origExec = document.execCommand
    document.execCommand = vi.fn().mockReturnValue(false)
    try {
      await open(tb, 'desk')
      await userEvent.click(await within(gridRowOf('คุณวิไล')).findByRole('button', { name: 'คัดลอกลิงก์เชิญ คุณวิไล' }))
      expect(await screen.findByText(phrase('เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ กดปุ่มด้านล่างเพื่อคัดลอกอีกครั้ง'))).toBeInTheDocument()
      expect(screen.queryByRole('textbox', { name: 'ลิงก์เปิดบัญชี' })).toBeNull()
      expect(screen.queryByText(/activateToken=/)).toBeNull()
      expect(infoCalls).toBe(1)

      deny = false
      await userEvent.click(screen.getByRole('button', { name: 'กดคัดลอกอีกครั้ง คุณวิไล' }))
      await waitFor(() => expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u4']))
      expect(infoCalls).toBe(1)
      expect(await screen.findByText(phrase('คัดลอกลิงก์เชิญแล้ว · ใช้ได้ 24 ชั่วโมง'))).toBeInTheDocument()
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClipboard })
      document.execCommand = origExec
    }
  })

  test('a failed activationLinkInfo fetch is reported in Thai', async () => {
    const tb = setup()
    tb.activationLinkInfo = async () => {
      throw new HttpError(500, null)
    }
    await open(tb, 'desk')
    await userEvent.click(await within(gridRowOf('คุณวิไล')).findByRole('button', { name: 'คัดลอกลิงก์เชิญ คุณวิไล' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('ขอลิงก์เชิญไม่สำเร็จ')
    expect(alert).toHaveTextContent('ระบบขัดข้อง')
  })

  test('when ThingsBoard says the account is already active it reports that and refreshes the list', async () => {
    const tb = setup()
    tb.activationLinkInfo = async () => {
      throw new HttpError(400, { message: 'User is already activated' })
    }
    await open(tb, 'desk')
    const before = tb.users.c3
    tb.users.c3 = [{ ...before[0], activated: true }]
    await userEvent.click(await within(gridRowOf('คุณวิไล')).findByRole('button', { name: 'คัดลอกลิงก์เชิญ คุณวิไล' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('บัญชีนี้เปิดใช้แล้ว')
    await waitFor(() => expect(within(gridRowOf('คุณวิไล')).queryByRole('button', { name: /คัดลอกลิงก์เชิญ/ })).toBeNull())
  })

  test('search finds a customer by name, phone or email', async () => {
    await open(setup(), 'desk')
    const box = screen.getByRole('searchbox', { name: 'ค้นหาชื่อ เบอร์ หรืออีเมล' })
    await userEvent.type(box, '089-111')
    const grid = screen.getByRole('grid')
    expect(within(grid).queryByText('คุณสมชาย')).toBeNull()
    expect(within(grid).getByText('คุณวิไล')).toBeInTheDocument()

    await userEvent.clear(box)
    await userEvent.type(box, 'somchai@')
    expect(within(grid).getByText('คุณสมชาย')).toBeInTheDocument()
    expect(within(grid).queryByText('คุณวิไล')).toBeNull()

    await userEvent.type(box, 'zzz')
    expect(screen.getByText(phrase('ไม่พบลูกค้าที่ค้นหา'))).toBeInTheDocument()
  })

  test('adding checks name and email only when pressing the button', async () => {
    const tb = setup()
    await open(tb, 'desk')
    const d = within(await openAddDrawer())
    expect(d.getByText(phrase('ใช้เข้าสู่ระบบ ร้านคัดลอกลิงก์เปิดบัญชีส่งให้ลูกค้าเอง ร้านไม่เห็นรหัสผ่าน'))).toBeInTheDocument()
    await userEvent.type(d.getByLabelText('อีเมล'), 'wilai')
    expect(d.queryByText(/กรอก/)).toBeNull()
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    expect(await d.findByText('กรอกชื่อลูกค้าหรือร้าน')).toBeInTheDocument()
    expect(d.getByText(/อีเมลนี้ดูไม่ถูกต้อง/)).toBeInTheDocument()
    expect(tb.log).toEqual([])
  })

  test('adding creates the customer, copies the shop contact, assigns the ponds, invites with sendMail false, and shows real TTL copy action', async () => {
    const tb = setup()
    const written: string[] = []
    const origClipboard = navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
    try {
      await open(tb, 'desk')
      const d = within(await openAddDrawer())
      await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
      await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
      await userEvent.type(d.getByLabelText('เบอร์โทร'), '080-000-1111')
      await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ }))
      await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างสอง/ }))
      await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
      expect(await d.findByText(phrase('สร้างบัญชีแล้ว ส่งลิงก์นี้ให้ลูกค้าตัวจริงเท่านั้น · ใช้ได้ครั้งเดียว (24 ชั่วโมง)'))).toBeInTheDocument()
      expect(d.queryByText(/ระบบยังส่งอีเมลไม่ได้/)).toBeNull()
      expect(d.queryByText(/7 วัน/)).toBeNull()
      expect(d.queryByText(/activateToken=/)).toBeNull()
      expect(tb.log).toEqual(['createCustomer', 'writeCustomerShop', 'assignDevice:d2', 'assignDevice:d4', 'inviteUser'])
      expect(tb.customerShop.c5).toEqual({ name: 'ร้านปลาสวย', phone: '02-000-0000' })
      expect(tb.customers[4]).toMatchObject({ title: 'คุณมานะ', email: 'mana@example.com', phone: '080-000-1111' })
      expect(tb.invited).toEqual([{ email: 'mana@example.com', firstName: 'คุณมานะ', customerId: 'c5', sendMail: false }])
      await userEvent.click(d.getByRole('button', { name: 'คัดลอกลิงก์เชิญ' }))
      expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u-mana@example.com'])
      expect(await screen.findByText(phrase('คัดลอกแล้ว'))).toBeInTheDocument()
      await userEvent.click(d.getByRole('button', { name: 'เสร็จแล้ว' }))
      expect(screen.queryByRole('dialog', { name: 'เพิ่มลูกค้า' })).toBeNull()
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClipboard })
    }
  })

  test('adding also copies shop hours and afterHours into shop_info when configured', async () => {
    const tb = setup()
    tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: '02-000-0000', server: null, hours: '09:00–18:00', afterHours: '24 ชม.' }
    await open(tb, 'desk')
    const d = within(await openAddDrawer())
    await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
    await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    expect(await d.findByRole('button', { name: 'คัดลอกลิงก์เชิญ' })).toBeInTheDocument()
    expect(tb.customerShop.c5).toEqual({
      name: 'ร้านปลาสวย',
      phone: '02-000-0000',
      info: { hours: '09:00–18:00', afterHours: '24 ชม.' },
    })
  })

  test('only ponds without a customer can be chosen', async () => {
    const tb = setup()
    await open(tb, 'desk')
    const d = within(await openAddDrawer())
    const boxes = d.getAllByRole('checkbox')
    expect(boxes).toHaveLength(2)
    expect(d.queryByRole('checkbox', { name: /บ่อหน้าบ้าน/ })).toBeNull()
    expect(d.queryByRole('checkbox', { name: /บ่อโรงแรม/ })).toBeNull()
  })

  test('with no free pond the drawer says so', async () => {
    const tb = setup()
    tb.devices = tb.devices.map((x) => ({ ...x, customerId: 'c1', customerTitle: 'คุณสมชาย' }))
    await open(tb, 'desk')
    const d = within(await openAddDrawer())
    expect(d.getByText(phrase('ไม่มีบ่อที่ยังว่าง เพิ่มบ่อก่อนหรือเพิ่มทีหลังได้'))).toBeInTheDocument()
  })

  test('a failed assignment is reported and pressing again does not create a second customer', async () => {
    const tb = setup()
    const assign = tb.assignDevice
    let fail = true
    tb.assignDevice = async (c, id) => {
      if (id === 'd4' && fail) throw new HttpError(500, null)
      await assign(c, id)
    }
    await open(tb, 'desk')
    const d = within(await openAddDrawer())
    await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
    await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
    await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ }))
    await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างสอง/ }))
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    const alert = await d.findByRole('alert')
    expect(alert).toHaveTextContent('มอบบ่อ บ่อว่างสอง ไม่สำเร็จ กด "สร้างบัญชีและรับลิงก์" อีกครั้งเพื่อทำต่อ ลูกค้าถูกเพิ่มแล้ว')
    expect(tb.invited).toEqual([])
    fail = false
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    expect(await d.findByRole('button', { name: 'คัดลอกลิงก์เชิญ' })).toBeInTheDocument()
    expect(tb.log.filter((x) => x === 'createCustomer')).toHaveLength(1)
    expect(tb.log.filter((x) => x === 'writeCustomerShop')).toHaveLength(1)
    expect(tb.log.filter((x) => x === 'assignDevice:d2')).toHaveLength(1)
    expect(tb.log.filter((x) => x === 'assignDevice:d4')).toHaveLength(1)
    expect(tb.customers).toHaveLength(5)
  })

  test('the button says it is creating and cannot be pressed twice', async () => {
    const tb = setup()
    let release: () => void = () => {}
    const create = tb.createCustomer
    tb.createCustomer = (c) => new Promise((r) => (release = () => void create(c).then(r)))
    await open(tb, 'desk')
    const d = within(await openAddDrawer())
    await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
    await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    const busy = await d.findByRole('button', { name: 'กำลังสร้าง…' })
    expect(busy).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(busy)
    release()
    await d.findByRole('button', { name: 'คัดลอกลิงก์เชิญ' })
    expect(tb.log.filter((x) => x === 'createCustomer')).toHaveLength(1)
  })

  test('an email that already has an account says so', async () => {
    const tb = setup()
    tb.inviteUser = async () => {
      throw new HttpError(400, { message: 'User with email mana@example.com already present in database!' })
    }
    await open(tb, 'desk')
    const d = within(await openAddDrawer())
    await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
    await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    expect(await d.findByRole('alert')).toHaveTextContent('อีเมลนี้มีบัญชีอยู่แล้ว ลูกค้าถูกเพิ่มแล้ว แก้อีเมลแล้วกด "สร้างบัญชีและรับลิงก์" อีกครั้ง')
  })

  test('closing the drawer after a failure and opening it again resumes without a second customer', async () => {
    const tb = setup()
    const assign = tb.assignDevice
    let fail = true
    tb.assignDevice = async (c, id) => {
      if (fail) throw new HttpError(500, null)
      await assign(c, id)
    }
    await open(tb, 'desk')
    let d = within(await openAddDrawer())
    await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
    await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
    await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ }))
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    await d.findByRole('alert')
    await userEvent.click(d.getByRole('button', { name: 'ปิด' }))
    expect(screen.queryByRole('dialog', { name: 'เพิ่มลูกค้า' })).toBeNull()
    d = within(await openAddDrawer())
    expect(d.getByLabelText('อีเมล')).toHaveValue('mana@example.com')
    expect(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ })).toBeDisabled()
    fail = false
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    expect(await d.findByRole('button', { name: 'คัดลอกลิงก์เชิญ' })).toBeInTheDocument()
    expect(tb.log.filter((x) => x === 'createCustomer')).toHaveLength(1)
    expect(tb.log).toContain('assignDevice:d2')
    await userEvent.click(d.getByRole('button', { name: 'เสร็จแล้ว' }))
    d = within(await openAddDrawer())
    expect(d.getByLabelText('อีเมล')).toHaveValue('')
  })

  test('start over clears the form and the next press makes a new customer', async () => {
    const tb = setup()
    tb.assignDevice = async () => {
      throw new HttpError(500, null)
    }
    await open(tb, 'desk')
    const d = within(await openAddDrawer())
    expect(d.queryByRole('button', { name: 'เริ่มใหม่' })).toBeNull()
    await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
    await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
    await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ }))
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    await d.findByRole('alert')
    await userEvent.click(d.getByRole('button', { name: 'เริ่มใหม่' }))
    expect(d.getByLabelText('อีเมล')).toHaveValue('')
    expect(d.getByLabelText('ชื่อลูกค้าหรือร้าน')).toBeEnabled()
    expect(d.queryByRole('alert')).toBeNull()
    await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณสอง')
    await userEvent.type(d.getByLabelText('อีเมล'), 'two@example.com')
    await userEvent.click(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    await waitFor(() => expect(tb.log.filter((x) => x === 'createCustomer')).toHaveLength(2))
    expect(tb.deletedUsers).toEqual([])
  })

  test('when the shop details cannot be read the press is blocked until they load', async () => {
    const tb = setup()
    let broken = true
    tb.shopProfile = async () => {
      if (broken) throw new HttpError(500, null)
      return { name: 'ร้านปลาสวย', phone: '02-000-0000', server: null }
    }
    await open(tb, 'desk')
    const d = within(await openAddDrawer())
    expect(await d.findByText('โหลดข้อมูลร้านไม่สำเร็จ')).toBeInTheDocument()
    expect(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' })).toBeDisabled()
    broken = false
    await userEvent.click(d.getByRole('button', { name: 'ลองอีกครั้ง' }))
    await waitFor(() => expect(d.getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' })).toBeEnabled())
    expect(d.queryByText('โหลดข้อมูลร้านไม่สำเร็จ')).toBeNull()
  })

  test('last sign in says loading while the accounts are still being read', async () => {
    const tb = setup()
    tb.customerUsers = () => new Promise(() => {})
    await open(tb, 'desk')
    const row = gridRowOf('คุณสมชาย')
    expect(row).toHaveTextContent('กำลังโหลด…')
    expect(row).not.toHaveTextContent('ยังไม่เคยเข้า')
  })

  test('the phone layout opens add customer as a bottom sheet', async () => {
    const tb = setup()
    await open(tb, 'phone')
    await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มลูกค้า' }))
    const sheet = await screen.findByRole('dialog', { name: 'เพิ่มลูกค้า' })
    expect(sheet).toHaveAttribute('data-form', 'sheet')
    expect(within(sheet).getByLabelText('ชื่อลูกค้าหรือร้าน')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' })).toBeInTheDocument()
  })

  test('Customer Detail (/shop/customers/:userId) links assigned ponds to /shop/pond/:id, lists คนที่ดูบ่อได้, and invites family', async () => {
    pondPeopleArchived = false
    const tb = setup()
    const { router } = renderApp(tb, '/shop/customers/c1', { layout: 'desk' })

    const inspector = await screen.findByRole('complementary', { name: 'คุณสมชาย' })
    expect(within(inspector).getByRole('link', { name: 'โทร' })).toHaveAttribute('href', 'tel:0812345678')
    expect(within(inspector).getByRole('button', { name: 'ส่งลิงก์ตั้งรหัสใหม่' })).toBeInTheDocument()

    // Assigned ponds navigate to /shop/pond/:id
    const pondBtn = within(inspector).getByRole('button', { name: /^บ่อหน้าบ้าน/ })
    expect(within(inspector).getByText('บ่อของลูกค้า · 1')).toBeInTheDocument()

    // People who can view ponds: every account is shown uniformly as a customer
    expect(within(inspector).getByText('คนที่ดูบ่อได้')).toBeInTheDocument()
    expect(within(inspector).getByText('สมชาย')).toBeInTheDocument()
    expect(within(inspector).getByText('สมชาย').closest('.rtx')).toHaveTextContent(/ลูกค้า ·/)
    expect(within(inspector).getByText('สมหญิง')).toBeInTheDocument()
    expect(within(inspector).getByText('สมหญิง').closest('.rtx')).toHaveTextContent(/ลูกค้า ·/)
    expect(within(inspector).queryByText(/คนในบ้าน|เจ้าของบ่อ/)).toBeNull()

    // Invite member flow invites a plain customer account with no role choice
    await userEvent.click(within(inspector).getByRole('button', { name: 'เชิญคนเพิ่ม' }))
    const dialog = await screen.findByRole('dialog', { name: 'เชิญคนเพิ่ม' })
    expect(within(dialog).queryByRole('radio')).toBeNull()
    expect(within(dialog).queryByText(/คนในบ้าน|เจ้าของบ่อ|บทบาท/)).toBeNull()

    await userEvent.type(within(dialog).getByLabelText('ชื่อ'), 'คุณแม่')
    await userEvent.type(within(dialog).getByLabelText('อีเมล'), 'mom@gmail.com')
    await userEvent.click(within(dialog).getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))

    await waitFor(() => expect(tb.invited).toEqual([{ email: 'mom@gmail.com', firstName: 'คุณแม่', customerId: 'c1', sendMail: false }]))
    expect(await within(dialog).findByRole('button', { name: 'คัดลอกลิงก์เชิญ' })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'เสร็จแล้ว' }))
    expect(await within(inspector).findByText('คุณแม่')).toBeInTheDocument()

    // Clicking pond navigates to /shop/pond/d1
    await userEvent.click(pondBtn)
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/pond/d1'))
  })

  test('family invite gives LAN copy-link button with real TTL without displaying raw URL', async () => {
    pondPeopleArchived = false
    const tb = setup()
    const written: string[] = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })

    renderApp(tb, '/shop/customers/c1', { layout: 'phone' })
    await screen.findByRole('heading', { level: 1, name: 'คุณสมชาย' })

    await userEvent.click(screen.getByRole('button', { name: 'เชิญคนเพิ่ม' }))
    const sheet = await screen.findByRole('dialog', { name: 'เชิญคนเพิ่ม' })
    expect(sheet).toHaveAttribute('data-form', 'sheet')
    await userEvent.type(within(sheet).getByLabelText('ชื่อ'), 'ลูกชาย')
    await userEvent.type(within(sheet).getByLabelText('อีเมล'), 'son@gmail.com')
    await userEvent.click(within(sheet).getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))

    expect(await within(sheet).findByText(phrase('สร้างบัญชีแล้ว ส่งลิงก์นี้ให้ลูกค้าตัวจริงเท่านั้น · ใช้ได้ครั้งเดียว (24 ชั่วโมง)'))).toBeInTheDocument()
    expect(within(sheet).queryByText(/ระบบยังส่งอีเมลไม่ได้/)).toBeNull()
    expect(within(sheet).queryByText(/7 วัน/)).toBeNull()
    expect(await within(sheet).findByRole('button', { name: 'คัดลอกลิงก์เชิญ' })).toBeInTheDocument()
    expect(within(sheet).queryByText(/activateToken=/)).toBeNull()
    await userEvent.click(within(sheet).getByRole('button', { name: 'คัดลอกลิงก์เชิญ' }))
    expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u-son@gmail.com'])
    expect(await screen.findByText(phrase('คัดลอกแล้ว'))).toBeInTheDocument()
  })

  test('active customer with pending family member keeps reset action in header and shows one-click copy on family row', async () => {
    pondPeopleArchived = false
    const tb = setup()
    tb.users.c1 = [
      user({ id: 'u1', email: 'somchai@gmail.com', firstName: 'สมชาย', lastLoginTs: NOW - 3 * 3_600_000 - 120_000 }),
      user({ id: 'u1f', email: 'somying@gmail.com', firstName: 'สมหญิง', role: 'family', activated: false }),
    ]
    const written: string[] = []
    const origClipboard = navigator.clipboard
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })

    try {
      renderApp(tb, '/shop/customers/c1', { layout: 'desk' })
      const inspector = await screen.findByRole('complementary', { name: 'คุณสมชาย' })

      // Header keeps password reset button for active owner
      expect(within(inspector).getByRole('button', { name: 'ส่งลิงก์ตั้งรหัสใหม่' })).toBeInTheDocument()

      // Pending family member inside คนที่ดูบ่อได้ keeps its own one-click copy button
      const peopleSection = within(inspector).getByRole('region', { name: 'คนที่ดูบ่อได้ คุณสมชาย' })
      const familyCopy = within(peopleSection).getByRole('button', { name: 'คัดลอกลิงก์เชิญ somying@gmail.com' })
      await userEvent.click(familyCopy)

      await waitFor(() => expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u1f']))
      expect(within(peopleSection).queryByText(/activateToken=/)).toBeNull()
      expect(await screen.findByText(phrase('คัดลอกลิงก์เชิญแล้ว · ใช้ได้ 24 ชั่วโมง'))).toBeInTheDocument()
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: origClipboard })
    }
  })

  test('customers screen has no axe violations across phone, narrow, and desk layouts', async () => {
    for (const layout of ['phone', 'narrow', 'desk'] as const) {
      const r = renderApp(setup(), '/shop/customers', { layout })
      await screen.findByText('4 ราย · 2 บ่อ')
      await waitFor(() => expect(screen.getAllByText(/คุณสมชาย/).length).toBeGreaterThan(0))
      await waitFor(() => expect(screen.getAllByText(/รอเปิดลิงก์เชิญ/).length).toBeGreaterThan(0))
      expect(await axe(r.container)).toHaveNoViolations()
      await userEvent.click(screen.getByRole('button', { name: 'เพิ่มลูกค้า' }))
      await screen.findByRole('dialog', { name: 'เพิ่มลูกค้า' })
      expect(await axe(r.container)).toHaveNoViolations()
      r.unmount()
    }
  })

  test('existing customer can only add free ponds (never other customers’ ponds), and unassign a pond with confirmation', async () => {
    const tb = setup()
    renderApp(tb, '/shop/customers/c1', { layout: 'desk' })
    const inspector = await screen.findByRole('complementary', { name: 'คุณสมชาย' })

    // Add free pond (d2) only; d3 owned by โรงแรมริมน้ำ must not appear
    await userEvent.click(within(inspector).getByRole('button', { name: 'เพิ่มบ่อ' }))
    const addDialog = await screen.findByRole('dialog', { name: 'เพิ่มบ่อให้ คุณสมชาย' })
    expect(within(addDialog).getByText(/บ่อว่าง \(ยังไม่มีลูกค้า\)/)).toBeInTheDocument()
    expect(within(addDialog).queryByText(/ย้ายบ่อจากลูกค้ารายอื่น/)).not.toBeInTheDocument()
    expect(within(addDialog).queryByRole('checkbox', { name: /บ่อโรงแรม/ })).not.toBeInTheDocument()

    await userEvent.click(within(addDialog).getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ }))
    await userEvent.click(within(addDialog).getByRole('checkbox', { name: /บ่อว่างสอง/ }))
    await userEvent.click(within(addDialog).getByRole('button', { name: 'บันทึก (2 บ่อ)' }))
    await waitFor(() => expect(tb.assigned.d2).toBe('c1'))
    expect(tb.assigned.d4).toBe('c1')
    expect(tb.assigned.d3).toBeUndefined()
    expect(await within(inspector).findByText('บ่อของลูกค้า · 3')).toBeInTheDocument()

    // No remaining free ponds -> opening เพิ่มบ่อ again shows empty guidance without showing other customers' ponds
    await userEvent.click(within(inspector).getByRole('button', { name: 'เพิ่มบ่อ' }))
    const emptyAddDialog = await screen.findByRole('dialog', { name: 'เพิ่มบ่อให้ คุณสมชาย' })
    expect(within(emptyAddDialog).getByText(phrase('ไม่มีบ่อว่างให้เพิ่ม'))).toBeInTheDocument()
    expect(within(emptyAddDialog).queryByRole('checkbox', { name: /บ่อโรงแรม/ })).not.toBeInTheDocument()
    await userEvent.click(within(emptyAddDialog).getByRole('button', { name: 'ปิด' }))

    // Unassign a pond with high-impact red danger confirm dialog
    await userEvent.click(within(inspector).getByRole('button', { name: 'ถอดบ่อ บ่อหน้าบ้าน' }))
    const confirm = await screen.findByRole('dialog', { name: /ถอดบ่อ บ่อหน้าบ้าน ออกจาก คุณสมชาย/ })
    expect(confirm.querySelector('.micon')).toHaveClass('t-bad')
    expect(within(confirm).getByText(/จะถูกตัดสิทธิ์/)).toBeInTheDocument()
    const confirmBtn = within(confirm).getByRole('button', { name: 'ยืนยันถอดบ่อ' })
    expect(confirmBtn).toHaveClass('btnr')
    await userEvent.click(confirmBtn)
    await waitFor(() => expect(tb.unassignedDevices).toContain('d1'))
    expect(await within(inspector).findByText('บ่อของลูกค้า · 2')).toBeInTheDocument()
    expect(await screen.findByText(phrase('ถอดบ่อ บ่อหน้าบ้าน แล้ว'))).toBeInTheDocument()
  })

  test('edits existing customer, blocks delete while ponds exist, and deletes customer with zero ponds', async () => {
    const tb = setup()
    const { router } = renderApp(tb, '/shop/customers/c1', { layout: 'desk' })
    const inspector = await screen.findByRole('complementary', { name: 'คุณสมชาย' })

    // Edit customer
    await userEvent.click(within(inspector).getByRole('button', { name: 'แก้ไข' }))
    const editDialog = await screen.findByRole('dialog', { name: 'แก้ไขข้อมูลลูกค้า' })
    expect(within(editDialog).getByText(phrase(/ใช้ติดต่อเท่านั้น/))).toBeInTheDocument()
    const nameInput = within(editDialog).getByLabelText('ชื่อลูกค้าหรือร้าน')
    await userEvent.clear(nameInput)
    await userEvent.type(nameInput, 'คุณสมชาย ฟาร์ม')
    const phoneInput = within(editDialog).getByLabelText('เบอร์โทร')
    await userEvent.clear(phoneInput)
    await userEvent.type(phoneInput, '0899998888')
    await userEvent.click(within(editDialog).getByRole('button', { name: 'บันทึกข้อมูลลูกค้า' }))

    await waitFor(() => expect(tb.updatedCustomers).toEqual([
      { id: 'c1', title: 'คุณสมชาย ฟาร์ม', phone: '0899998888', email: 'somchai@gmail.com' },
    ]))
    expect(await screen.findByRole('complementary', { name: 'คุณสมชาย ฟาร์ม' })).toBeInTheDocument()

    // Delete customer is blocked while ponds > 0
    await userEvent.click(within(screen.getByRole('complementary', { name: 'คุณสมชาย ฟาร์ม' })).getByRole('button', { name: 'ลบลูกค้า' }))
    const blocked = await screen.findByRole('dialog', { name: 'ยังลบลูกค้าไม่ได้' })
    expect(within(blocked).getByText(phrase(/ยังมีบ่อผูกอยู่ 1 บ่อ/))).toBeInTheDocument()
    await userEvent.click(within(blocked).getByRole('button', { name: 'ปิด' }))
    expect(tb.deletedCustomers).toEqual([])

    // Select zero-pond customer (ร้านกาแฟ) and delete
    await userEvent.click(gridRowOf('ร้านกาแฟ'))
    const cafeInspector = await screen.findByRole('complementary', { name: 'ร้านกาแฟ' })
    await userEvent.click(within(cafeInspector).getByRole('button', { name: 'ลบลูกค้า' }))
    const confirmDelete = await screen.findByRole('dialog', { name: 'ลบลูกค้า ร้านกาแฟ?' })
    await userEvent.click(within(confirmDelete).getByRole('button', { name: 'ลบลูกค้า' }))

    await waitFor(() => expect(tb.deletedCustomers).toEqual(['c4']))
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/customers'))
  })

  test('invites primary owner when customer has no users, and deletes family or owner with danger confirmation', async () => {
    pondPeopleArchived = false
    const tb = setup()
    renderApp(tb, '/shop/customers/c4', { layout: 'desk' })
    const cafe = await screen.findByRole('complementary', { name: 'ร้านกาแฟ' })

    // Zero users invites a plain customer account with no role choice
    await userEvent.click(within(cafe).getByRole('button', { name: 'เชิญคนเพิ่ม' }))
    const inv = await screen.findByRole('dialog', { name: 'เชิญคนเพิ่ม' })
    expect(within(inv).queryByRole('radio')).toBeNull()
    expect(within(inv).queryByText(/คนในบ้าน|เจ้าของบ่อ/)).toBeNull()
    await userEvent.type(within(inv).getByLabelText('ชื่อ'), 'เจ้าร้าน')
    await userEvent.type(within(inv).getByLabelText('อีเมล'), 'cafe@example.com')
    await userEvent.click(within(inv).getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
    await waitFor(() => expect(tb.invited).toEqual([{ email: 'cafe@example.com', firstName: 'เจ้าร้าน', customerId: 'c4', sendMail: false }]))

    // Switch to คุณสมชาย: delete family then delete owner (shows danger warning)
    await userEvent.click(gridRowOf('คุณสมชาย'))
    const somchai = await screen.findByRole('complementary', { name: 'คุณสมชาย' })
    await userEvent.click(within(somchai).getByRole('button', { name: 'ลบบัญชี สมหญิง' }))
    const delFam = await screen.findByRole('dialog', { name: 'ลบบัญชี สมหญิง?' })
    await userEvent.click(within(delFam).getByRole('button', { name: 'ลบบัญชี' }))
    await waitFor(() => expect(tb.deletedUsers).toContain('u1f'))

    await userEvent.click(within(somchai).getByRole('button', { name: 'ลบบัญชี สมชาย' }))
    const delOwner = await screen.findByRole('dialog', { name: 'ลบบัญชี สมชาย?' })
    expect(within(delOwner).getByText(phrase(/ลูกค้าจะเข้าแอปดูบ่อไม่ได้จนกว่าจะเชิญบัญชีใหม่/))).toBeInTheDocument()
    await userEvent.click(within(delOwner).getByRole('button', { name: 'ลบบัญชี' }))
    await waitFor(() => expect(tb.deletedUsers).toContain('u1'))
  })
})

describe('customer impersonation entry point', () => {
  test('activated customer with 1 pond enters impersonation and navigates to /pond/:id, showing SMTP note', async () => {
    const tb = setup()
    const { router } = renderApp(tb, '/shop/customers/c1', { layout: 'desk' })
    const inspector = await screen.findByRole('complementary', { name: 'คุณสมชาย' })
    expect(within(inspector).getByText(phrase('การส่งลิงก์ตั้งรหัสใหม่ต้องเปิดระบบอีเมล (SMTP) บนเซิร์ฟเวอร์ก่อน'))).toBeInTheDocument()

    await userEvent.click(within(inspector).getByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d1'))
    expect(tb.impersonatedCalls).toEqual([
      {
        userId: 'u1',
        meta: {
          customerId: 'c1',
          label: 'คุณสมชาย',
          email: 'somchai@gmail.com',
          returnTo: '/shop/customers/c1',
        },
      },
    ])
    expect(await screen.findByRole('region', { name: 'โหมดเข้าใช้งานในนามลูกค้า' })).toBeInTheDocument()
  })

  test('activated customer with 0 ponds navigates to /pond', async () => {
    const tb = setup()
    tb.listPonds = async (u) => (u.customerId === 'c4' ? [] : tb.ponds)
    tb.users.c4 = [user({ id: 'u-cafe', email: 'cafe@example.com', firstName: 'เจ้าร้าน', activated: true })]
    const { router } = renderApp(tb, '/shop/customers/c4', { layout: 'desk' })
    const inspector = await screen.findByRole('complementary', { name: 'ร้านกาแฟ' })
    await userEvent.click(within(inspector).getByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond'))
    expect(await screen.findByText(phrase('ยังไม่มีบ่อในบัญชีนี้'))).toBeInTheDocument()
  })

  test('waiting unactivated customer hides impersonation button and shows waiting-owner note', async () => {
    const tb = setup()
    renderApp(tb, '/shop/customers/c3', { layout: 'desk' })
    const inspector = await screen.findByRole('complementary', { name: 'คุณวิไล' })
    expect(within(inspector).queryByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' })).toBeNull()
    expect(within(inspector).getByText(phrase('ลูกค้าต้องเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้'))).toBeInTheDocument()
  })

  test('shows helpful error notes for 403 and 400 failures', async () => {
    const tb403 = setup()
    tb403.impersonateError = new HttpError(403, { message: 'forbidden' })
    const r1 = renderApp(tb403, '/shop/customers/c1', { layout: 'desk' })
    await userEvent.click(within(await screen.findByRole('complementary', { name: 'คุณสมชาย' })).getByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' }))
    expect(await screen.findByText(phrase(/security\.user_token_access_enabled/))).toBeInTheDocument()
    r1.unmount()

    const tb400 = setup()
    tb400.impersonateError = new HttpError(400, { message: 'not active' })
    renderApp(tb400, '/shop/customers/c1', { layout: 'desk' })
    await userEvent.click(within(await screen.findByRole('complementary', { name: 'คุณสมชาย' })).getByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' }))
    expect(await screen.findByText(phrase('บัญชีลูกค้านี้ยังไม่ได้เปิดใช้งานหรือถูกปิดอยู่'))).toBeInTheDocument()
  })
})
