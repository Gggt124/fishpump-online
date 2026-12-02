import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { HttpError } from '@/tb/http'
import type { AppUser } from '@/tb/client'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()

const original = window.matchMedia
function width(wide: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('min-width') ? wide : false,
      media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }),
  })
}
afterEach(() => Object.defineProperty(window, 'matchMedia', { configurable: true, value: original }))
beforeEach(() => width(true))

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
    c1: [user({ id: 'u1', email: 'somchai@gmail.com', lastLoginTs: NOW - 3 * 3_600_000 })],
    c2: [user({ id: 'u2', email: 'a@hotel.example', lastLoginTs: NOW - 2 * 86_400_000 }), user({ id: 'u3', email: 'b@hotel.example', lastLoginTs: NOW - 5 * 86_400_000 })],
    c3: [user({ id: 'u4', email: 'wilai@example.com', activated: false })],
    c4: [],
  }
  tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: '02-000-0000', server: null }
  return tb
}

const open = async (tb: FakeTb) => {
  const r = renderApp(tb, '/shop/customers')
  await screen.findByRole('heading', { level: 1, name: 'ลูกค้า' })
  await screen.findByRole('table')
  return r
}
const rowOf = (name: string) => screen.getByText(name, { selector: 'b' }).closest('tr')!
const openDrawer = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มลูกค้า' }))
  return screen.getByRole('region', { name: 'เพิ่มลูกค้า' })
}

test('customers list shows ponds, the worst status and last sign in', async () => {
  await open(setup())
  await waitFor(() => expect(rowOf('คุณสมชาย')).toHaveTextContent('1 ต้องแก้'))
  expect(screen.getByText('4 ราย · 2 บ่อ')).toBeInTheDocument()
  const a = rowOf('คุณสมชาย')
  expect(a).toHaveTextContent('somchai@gmail.com · 081-234-5678')
  expect(a).toHaveTextContent('1 บ่อ')
  await waitFor(() => expect(a).toHaveTextContent('3 ชม. ที่แล้ว'))
  const hotel = rowOf('โรงแรมริมน้ำ')
  expect(hotel).toHaveTextContent('2 บัญชี')
  expect(hotel).toHaveTextContent('ปกติ')
  expect(hotel).toHaveTextContent('2 วันที่แล้ว')
  expect(rowOf('ร้านกาแฟ')).toHaveTextContent('ยังไม่มีบ่อ')
})

test('a pond that cannot be read counts as offline', async () => {
  const tb = setup()
  tb.snapshot = async (id: string) => {
    if (id === 'd3') throw new Error('boom')
    return tb.snapshots[id]
  }
  await open(tb)
  await waitFor(() => expect(rowOf('โรงแรมริมน้ำ')).toHaveTextContent('ติดต่อไม่ได้'))
})

test('a pond still loading is not called offline', async () => {
  const slow = setup()
  slow.snapshot = () => new Promise(() => {})
  await open(slow)
  expect(rowOf('โรงแรมริมน้ำ')).toHaveTextContent('กำลังอ่านสถานะ')
  expect(rowOf('โรงแรมริมน้ำ')).not.toHaveTextContent('ติดต่อไม่ได้')
})

test('a customer still waiting on the invite says so and can be sent the link again', async () => {
  const tb = setup()
  await open(tb)
  const row = rowOf('คุณวิไล')
  await waitFor(() => expect(row).toHaveTextContent('รอเปิดลิงก์เชิญ'))
  expect(row).toHaveTextContent('ยังไม่เคยเข้า')
  expect(within(rowOf('คุณสมชาย')).queryByRole('button', { name: /ส่งลิงก์อีกครั้ง/ })).toBeNull()
  await userEvent.click(within(row).getByRole('button', { name: /ส่งลิงก์อีกครั้ง/ }))
  await waitFor(() => expect(tb.resent).toEqual(['wilai@example.com']))
  expect(await screen.findByText('ส่งลิงก์ไปที่ wilai@example.com แล้ว')).toBeInTheDocument()
})

test('a resend where the mail cannot go gives the customer link to copy', async () => {
  const tb = setup()
  tb.resendInvite = async () => {
    throw new HttpError(500, { message: 'Unable to send mail' })
  }
  const written: string[] = []
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
  await open(tb)
  await userEvent.click(await within(rowOf('คุณวิไล')).findByRole('button', { name: /ส่งลิงก์อีกครั้ง/ }))
  expect(await screen.findByText(phrase('ระบบยังส่งอีเมลไม่ได้ ส่งลิงก์นี้ให้ลูกค้าเองทาง LINE'))).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี คุณวิไล' }))
  expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u4'])
  expect(await screen.findByText('คัดลอกลิงก์แล้ว')).toBeInTheDocument()
})

test('when the clipboard is refused the customer link is shown to select by hand', async () => {
  const tb = setup()
  tb.resendInvite = async () => {
    throw new HttpError(500, null)
  }
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied') } } })
  await open(tb)
  await userEvent.click(await within(rowOf('คุณวิไล')).findByRole('button', { name: /ส่งลิงก์อีกครั้ง/ }))
  await userEvent.click(await screen.findByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี คุณวิไล' }))
  expect(await screen.findByRole('textbox', { name: 'ลิงก์เปิดบัญชี' })).toHaveValue('https://fishpump.test/login/activate?activateToken=u4')
})

test('a failed resend with no link either is said in Thai', async () => {
  const tb = setup()
  tb.resendInvite = async () => {
    throw new HttpError(500, null)
  }
  tb.activationLink = async () => {
    throw new HttpError(500, null)
  }
  await open(tb)
  await userEvent.click(await within(rowOf('คุณวิไล')).findByRole('button', { name: /ส่งลิงก์อีกครั้ง/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('ระบบขัดข้อง')
})

test('a resend that ThingsBoard refuses because the account is active says so and reads the accounts again', async () => {
  const tb = setup()
  tb.resendInvite = async () => {
    throw new HttpError(400, { message: 'User is already activated' })
  }
  let links = 0
  tb.activationLink = async () => {
    links++
    return 'x'
  }
  await open(tb)
  const before = tb.users.c3
  tb.users.c3 = [{ ...before[0], activated: true }]
  await userEvent.click(await within(rowOf('คุณวิไล')).findByRole('button', { name: /ส่งลิงก์อีกครั้ง/ }))
  expect(await screen.findByRole('alert')).toHaveTextContent('บัญชีนี้เปิดใช้แล้ว')
  expect(links).toBe(0)
  await waitFor(() => expect(within(rowOf('คุณวิไล')).queryByRole('button', { name: /ส่งลิงก์อีกครั้ง/ })).toBeNull())
})

test('search finds a customer by name, phone or email', async () => {
  await open(setup())
  const box = screen.getByRole('searchbox', { name: 'ค้นหาชื่อ เบอร์ หรืออีเมล' })
  await userEvent.type(box, '089-111')
  expect(screen.queryByText('คุณสมชาย', { selector: 'b' })).toBeNull()
  expect(screen.getByText('คุณวิไล', { selector: 'b' })).toBeInTheDocument()
  await userEvent.clear(box)
  await userEvent.type(box, 'somchai@')
  expect(screen.getByText('คุณสมชาย', { selector: 'b' })).toBeInTheDocument()
  expect(screen.queryByText('คุณวิไล', { selector: 'b' })).toBeNull()
  await userEvent.type(box, 'zzz')
  expect(screen.getByText('ไม่พบลูกค้าที่ค้นหา')).toBeInTheDocument()
})

test('adding checks name and email only when pressing the button', async () => {
  const tb = setup()
  await open(tb)
  const d = within(await openDrawer())
  await userEvent.type(d.getByLabelText('อีเมล'), 'wilai')
  expect(d.queryByText(/กรอก/)).toBeNull()
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await d.findByText('กรอกชื่อลูกค้าหรือร้าน')).toBeInTheDocument()
  expect(d.getByText(/อีเมลนี้ดูไม่ถูกต้อง/)).toBeInTheDocument()
  expect(tb.log).toEqual([])
})

test('adding creates the customer, copies the shop contact, assigns the ponds, then invites', async () => {
  const tb = setup()
  await open(tb)
  const d = within(await openDrawer())
  await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
  await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
  await userEvent.type(d.getByLabelText('เบอร์โทร'), '080-000-1111')
  await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ }))
  await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างสอง/ }))
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await screen.findByText('ส่งลิงก์เชิญไปที่ mana@example.com แล้ว')).toBeInTheDocument()
  expect(tb.log).toEqual(['createCustomer', 'writeCustomerShop', 'assignDevice:d2', 'assignDevice:d4', 'inviteUser'])
  expect(tb.customerShop.c5).toEqual({ name: 'ร้านปลาสวย', phone: '02-000-0000' })
  expect(tb.customers[4]).toMatchObject({ title: 'คุณมานะ', email: 'mana@example.com', phone: '080-000-1111' })
  expect(tb.invited).toEqual([{ email: 'mana@example.com', firstName: 'คุณมานะ', customerId: 'c5' }])
  expect(screen.queryByRole('region', { name: 'เพิ่มลูกค้า' })).toBeNull()
})

test('only ponds without a customer can be chosen', async () => {
  const tb = setup()
  await open(tb)
  const d = within(await openDrawer())
  const boxes = d.getAllByRole('checkbox')
  expect(boxes).toHaveLength(2)
  expect(d.queryByRole('checkbox', { name: /บ่อหน้าบ้าน/ })).toBeNull()
  expect(d.queryByRole('checkbox', { name: /บ่อโรงแรม/ })).toBeNull()
})

test('with no free pond the drawer says so', async () => {
  const tb = setup()
  tb.devices = tb.devices.map((x) => ({ ...x, customerId: 'c1', customerTitle: 'คุณสมชาย' }))
  await open(tb)
  const d = within(await openDrawer())
  expect(d.getByText('ไม่มีบ่อที่ยังว่าง เพิ่มบ่อก่อนหรือเพิ่มทีหลังได้')).toBeInTheDocument()
})

test('a failed assignment is reported and pressing again does not create a second customer', async () => {
  const tb = setup()
  const assign = tb.assignDevice
  let fail = true
  tb.assignDevice = async (c, id) => {
    if (id === 'd4' && fail) throw new HttpError(500, null)
    await assign(c, id)
  }
  await open(tb)
  const d = within(await openDrawer())
  await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
  await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
  await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ }))
  await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างสอง/ }))
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  const alert = await d.findByRole('alert')
  expect(alert).toHaveTextContent('มอบบ่อ บ่อว่างสอง ไม่สำเร็จ กด "ส่งลิงก์เชิญทางอีเมล" อีกครั้งเพื่อทำต่อ ลูกค้าถูกเพิ่มแล้ว')
  expect(tb.invited).toEqual([])
  fail = false
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await screen.findByText('ส่งลิงก์เชิญไปที่ mana@example.com แล้ว')).toBeInTheDocument()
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
  await open(tb)
  const d = within(await openDrawer())
  await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
  await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  const busy = await d.findByRole('button', { name: 'กำลังสร้าง…' })
  expect(busy).toBeDisabled()
  await userEvent.click(busy)
  release()
  await screen.findByText('ส่งลิงก์เชิญไปที่ mana@example.com แล้ว')
  expect(tb.log.filter((x) => x === 'createCustomer')).toHaveLength(1)
})

test('no mail server gives a link to copy instead', async () => {
  const tb = setup()
  tb.mailServer = false
  const written: string[] = []
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
  await open(tb)
  const d = within(await openDrawer())
  await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
  await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await d.findByText(phrase('ระบบยังส่งอีเมลไม่ได้ ลูกค้าถูกสร้างแล้ว ส่งลิงก์นี้ให้ลูกค้าเองทาง LINE'))).toBeInTheDocument()
  expect(screen.queryByText(/ส่งลิงก์เชิญไปที่/)).toBeNull()
  await userEvent.click(d.getByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี' }))
  expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u-mana@example.com'])
  expect(await screen.findByText('คัดลอกลิงก์แล้ว')).toBeInTheDocument()
})

test('when copying is refused the link is shown to select by hand', async () => {
  const tb = setup()
  tb.mailServer = false
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied') } } })
  await open(tb)
  const d = within(await openDrawer())
  await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
  await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  await userEvent.click(await d.findByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี' }))
  expect(await d.findByDisplayValue('https://fishpump.test/login/activate?activateToken=u-mana@example.com')).toHaveAttribute('readonly')
})

test('an email that already has an account says so', async () => {
  const tb = setup()
  tb.inviteUser = async () => {
    throw new HttpError(400, { message: 'User with email mana@example.com already present in database!' })
  }
  await open(tb)
  const d = within(await openDrawer())
  await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
  await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await d.findByRole('alert')).toHaveTextContent('อีเมลนี้มีบัญชีอยู่แล้ว ลูกค้าถูกเพิ่มแล้ว แก้อีเมลแล้วกด "ส่งลิงก์เชิญทางอีเมล" อีกครั้ง')
})

test('closing the drawer after a failure and opening it again resumes without a second customer', async () => {
  const tb = setup()
  const assign = tb.assignDevice
  let fail = true
  tb.assignDevice = async (c, id) => {
    if (fail) throw new HttpError(500, null)
    await assign(c, id)
  }
  await open(tb)
  let d = within(await openDrawer())
  await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
  await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
  await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ }))
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  await d.findByRole('alert')
  await userEvent.click(d.getByRole('button', { name: 'ปิด' }))
  expect(screen.queryByRole('region', { name: 'เพิ่มลูกค้า' })).toBeNull()
  d = within(await openDrawer())
  expect(d.getByLabelText('อีเมล')).toHaveValue('mana@example.com')
  expect(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ })).toBeDisabled()
  fail = false
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await screen.findByText('ส่งลิงก์เชิญไปที่ mana@example.com แล้ว')).toBeInTheDocument()
  expect(tb.log.filter((x) => x === 'createCustomer')).toHaveLength(1)
  expect(tb.log).toContain('assignDevice:d2')
  d = within(await openDrawer())
  expect(d.getByLabelText('อีเมล')).toHaveValue('')
})

test('start over clears the form and the next press makes a new customer', async () => {
  const tb = setup()
  tb.assignDevice = async () => {
    throw new HttpError(500, null)
  }
  await open(tb)
  const d = within(await openDrawer())
  expect(d.queryByRole('button', { name: 'เริ่มใหม่' })).toBeNull()
  await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณมานะ')
  await userEvent.type(d.getByLabelText('อีเมล'), 'mana@example.com')
  await userEvent.click(d.getByRole('checkbox', { name: /บ่อว่างหนึ่ง/ }))
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  await d.findByRole('alert')
  await userEvent.click(d.getByRole('button', { name: 'เริ่มใหม่' }))
  expect(d.getByLabelText('อีเมล')).toHaveValue('')
  expect(d.getByLabelText('ชื่อลูกค้าหรือร้าน')).toBeEnabled()
  expect(d.queryByRole('alert')).toBeNull()
  await userEvent.type(d.getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณสอง')
  await userEvent.type(d.getByLabelText('อีเมล'), 'two@example.com')
  await userEvent.click(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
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
  await open(tb)
  const d = within(await openDrawer())
  expect(await d.findByText('โหลดข้อมูลร้านไม่สำเร็จ')).toBeInTheDocument()
  expect(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' })).toBeDisabled()
  broken = false
  await userEvent.click(d.getByRole('button', { name: 'ลองอีกครั้ง' }))
  await waitFor(() => expect(d.getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' })).toBeEnabled())
  expect(d.queryByText('โหลดข้อมูลร้านไม่สำเร็จ')).toBeNull()
})

test('last sign in says loading while the accounts are still being read', async () => {
  const tb = setup()
  tb.customerUsers = () => new Promise(() => {})
  await open(tb)
  const row = rowOf('คุณสมชาย')
  expect(row).toHaveTextContent('กำลังโหลด…')
  expect(row).not.toHaveTextContent('ยังไม่เคยเข้า')
})

test('the phone layout opens the drawer as a sheet', async () => {
  width(false)
  const tb = setup()
  renderApp(tb, '/shop/customers')
  await screen.findByText('4 ราย · 2 บ่อ')
  await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มลูกค้า' }))
  const sheet = await screen.findByRole('dialog')
  expect(within(sheet).getByLabelText('ชื่อลูกค้าหรือร้าน')).toBeInTheDocument()
  expect(within(sheet).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' })).toBeInTheDocument()
})

test('customers screen has no axe violations at 1280 and 360 px', async () => {
  for (const wide of [true, false]) {
    width(wide)
    const r = renderApp(setup(), '/shop/customers')
    await screen.findByText('4 ราย · 2 บ่อ')
    await waitFor(() => expect(screen.getByText('คุณสมชาย', { selector: 'b' })).toBeInTheDocument())
    await waitFor(() => expect(screen.getByText('รอเปิดลิงก์เชิญ')).toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'เพิ่มลูกค้า' }))
    expect(await axe(r.container)).toHaveNoViolations()
    r.unmount()
  }
})
