import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { AppUser } from '@/tb/client'
import { HttpError } from '@/tb/http'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const TECH_USER = { ...OWNER, id: 'u3', fishpumpRole: 'technician' as const }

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

const account = (over: Partial<AppUser>): AppUser => ({
  id: 'a', email: 'a@example.com', firstName: null, authority: 'TENANT_ADMIN', role: 'technician', lastLoginTs: null, activated: true, ...over,
})

function setup(): FakeTb {
  const tb = createFakeTb({
    user: OWNER,
    ponds: [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน' }],
    snapshots: { d1: makeSnapshot({ telemetry: { relay1_on: true }, server: { active: true } }, Date.now()) },
  })
  tb.devices = [{ id: 'd1', name: 'fishpump-aa', label: null, customerId: 'c1', customerTitle: 'คุณสมชาย', firmwareId: null, createdTime: 1 }]
  tb.customers = [
    { id: 'c1', title: 'คุณสมชาย', phone: null, email: null },
    { id: 'c2', title: 'โรงแรมริมน้ำ', phone: null, email: null },
    { id: 'c3', title: 'คุณวิไล', phone: null, email: null },
  ]
  tb.admins = [
    account({ id: 'u2', email: 'owner@example.com', firstName: 'ปลา', role: 'owner', lastLoginTs: Date.now() - 3 * 3_600_000 }),
    account({ id: 't1', email: 'tanee@example.com', firstName: 'ธนี', lastLoginTs: Date.now() - 2 * 86_400_000 }),
    account({ id: 't2', email: 'wait@example.com', firstName: null, activated: false }),
  ]
  tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: '02-000-0000', server: 'fish.example.com' }
  return tb
}

const open = async (tb: FakeTb) => {
  const r = renderApp(tb, '/shop/settings')
  await screen.findByLabelText('ชื่อร้าน')
  return r
}
const save = () => userEvent.click(screen.getByRole('button', { name: 'บันทึก' }))
const replace = async (label: string, text: string) => {
  const box = screen.getByLabelText(label)
  await userEvent.clear(box)
  if (text) await userEvent.type(box, text)
}

test('the shop details fill in from the shop profile', async () => {
  await open(setup())
  expect(screen.getByLabelText('ชื่อร้าน')).toHaveValue('ร้านปลาสวย')
  expect(screen.getByLabelText('เบอร์ช่าง')).toHaveValue('02-000-0000')
  expect(screen.getByLabelText('เบอร์ช่าง')).toHaveAttribute('inputmode', 'tel')
  expect(screen.getByLabelText('ที่อยู่เซิร์ฟเวอร์สำหรับบอร์ด')).toHaveValue('fish.example.com')
  expect(screen.getByText('ใส่ในหน้าเว็บของบอร์ดตอนผูกบอร์ด เช่น ชื่อโดเมนหรือ IP')).toBeInTheDocument()
})

test('a profile that cannot be read blocks the form instead of showing blanks', async () => {
  const tb = setup()
  tb.shopProfile = async () => {
    throw new HttpError(500, null)
  }
  renderApp(tb, '/shop/settings')
  expect(await screen.findByRole('heading', { name: 'โหลดข้อมูลร้านไม่สำเร็จ' })).toBeInTheDocument()
  expect(screen.queryByLabelText('ชื่อร้าน')).toBeNull()
})

test('the phone takes digits, dashes and spaces only', async () => {
  const tb = setup()
  await open(tb)
  await replace('เบอร์ช่าง', '02-abc')
  await save()
  expect(await screen.findByText(phrase(/ตัวเลข ขีด และช่องว่าง/))).toBeInTheDocument()
  expect(tb.shopProfileValue.phone).toBe('02-000-0000')
  expect(tb.log).toEqual([])
})

test('saving the shop profile copies name and phone to every customer', async () => {
  const tb = setup()
  await open(tb)
  await replace('ชื่อร้าน', 'ร้านใหม่')
  await replace('เบอร์ช่าง', '081 111 2222')
  await save()
  expect(await screen.findByText('บันทึกแล้ว ลูกค้าทุกรายเห็นชื่อร้านและเบอร์ใหม่')).toBeInTheDocument()
  expect(tb.shopProfileValue).toEqual({ name: 'ร้านใหม่', phone: '081 111 2222', server: 'fish.example.com' })
  expect(Object.keys(tb.customerShop).sort()).toEqual(['c1', 'c2', 'c3'])
  expect(tb.customerShop.c2).toEqual({ name: 'ร้านใหม่', phone: '081 111 2222' })
})

test('an empty name is sent as none, not as old text', async () => {
  const tb = setup()
  await open(tb)
  await replace('ชื่อร้าน', '')
  await save()
  await screen.findByText('บันทึกแล้ว ลูกค้าทุกรายเห็นชื่อร้านและเบอร์ใหม่')
  expect(tb.customerShop.c1).toEqual({ name: null, phone: '02-000-0000' })
})

test('a customer that failed is named and can be retried alone', async () => {
  const tb = setup()
  const write = tb.writeCustomerShop
  let fail = true
  tb.writeCustomerShop = async (id, p) => {
    if (id === 'c2' && fail) throw new HttpError(500, null)
    await write(id, p)
  }
  await open(tb)
  await replace('ชื่อร้าน', 'ร้านใหม่')
  await save()
  const warn = await screen.findByText(phrase('ยังคัดลอกไม่ได้ 1 ราย: โรงแรมริมน้ำ'))
  expect(warn).toBeInTheDocument()
  expect(screen.getByText('คัดลอกไปที่ลูกค้า 2/3 ราย')).toBeInTheDocument()
  expect(screen.queryByText('บันทึกแล้ว ลูกค้าทุกรายเห็นชื่อร้านและเบอร์ใหม่')).toBeNull()
  fail = false
  tb.log.length = 0
  await userEvent.click(screen.getByRole('button', { name: 'ลองเฉพาะรายที่ยังไม่ได้' }))
  expect(await screen.findByText('บันทึกแล้ว ลูกค้าทุกรายเห็นชื่อร้านและเบอร์ใหม่')).toBeInTheDocument()
  expect(tb.log).toEqual(['writeCustomerShop'])
  expect(tb.customerShop.c2).toEqual({ name: 'ร้านใหม่', phone: '02-000-0000' })
  expect(screen.queryByRole('button', { name: 'ลองเฉพาะรายที่ยังไม่ได้' })).toBeNull()
})

test('a failed profile save says so and copies nothing', async () => {
  const tb = setup()
  tb.saveShopProfile = async () => {
    throw new HttpError(500, null)
  }
  await open(tb)
  await replace('ชื่อร้าน', 'ร้านใหม่')
  await save()
  expect(await screen.findByRole('alert')).toHaveTextContent('บันทึกไม่สำเร็จ')
  expect(tb.log).toEqual([])
})

test('the save button cannot be pressed twice while it works', async () => {
  const tb = setup()
  let release: () => void = () => {}
  const write = tb.writeCustomerShop
  tb.writeCustomerShop = (id, p) => new Promise((r) => { if (id === 'c1') release = () => void write(id, p).then(r); else void write(id, p).then(r) })
  await open(tb)
  await replace('ชื่อร้าน', 'ร้านใหม่')
  await save()
  const busy = await screen.findByRole('button', { name: 'กำลังบันทึก…' })
  expect(busy).toBeDisabled()
  await userEvent.click(busy)
  release()
  await screen.findByText('บันทึกแล้ว ลูกค้าทุกรายเห็นชื่อร้านและเบอร์ใหม่')
  expect(tb.log.filter((x) => x === 'writeCustomerShop')).toHaveLength(3)
})

test('customers still loading or unreadable block saving instead of being skipped', async () => {
  const tb = setup()
  tb.listCustomers = async () => {
    throw new HttpError(500, null)
  }
  await open(tb)
  await replace('ชื่อร้าน', 'ร้านใหม่')
  expect(await screen.findByText(/โหลดรายชื่อลูกค้าไม่สำเร็จ/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
  expect(tb.shopProfileValue.name).toBe('ร้านปลาสวย')
})

test('the who-can-do-what part counts the people and shows the table with icons and words', async () => {
  await open(setup())
  expect(screen.getByRole('heading', { name: 'ใครทำอะไรได้บ้าง' })).toBeInTheDocument()
  expect(screen.getByText('แบ่งตามบัญชีของแต่ละคน ช่างทุกคนได้สิทธิ์เท่ากัน')).toBeInTheDocument()
  const card = (title: string) => screen.getByText(title, { selector: 'b' }).closest('.kpi')!
  await waitFor(() => expect(card('เจ้าของร้าน')).toHaveTextContent('เจ้าของร้าน1 คน'))
  expect(card('ช่าง')).toHaveTextContent('ช่าง2 คน')
  expect(card('ลูกค้า')).toHaveTextContent('ลูกค้า3 ราย · 1 บ่อ')
  const table = screen.getByRole('table', { name: 'สิทธิ์ของแต่ละคน' })
  const row = within(table).getByText('กันปั๊มเดินแห้ง กราฟความเย็น และขาบอร์ด').closest('tr')!
  expect(row).toHaveTextContent('ไม่ได้')
  expect(row.querySelectorAll('.i-x').length).toBe(1)
  expect(row.querySelectorAll('.i-check').length).toBe(2)
  expect(screen.getByText(/ค่าที่อันตรายส่งถึงบอร์ดได้ทางเดียว/)).toBeInTheDocument()
})

test('more than four people in a card show four circles and a count', async () => {
  const tb = setup()
  tb.customers = Array.from({ length: 7 }, (_, i) => ({ id: `c${i + 1}`, title: `ลูกค้า${i + 1}`, phone: null, email: null }))
  await open(tb)
  await screen.findByText('7 ราย · 1 บ่อ')
  const card = screen.getByText('ลูกค้า', { selector: 'b' }).closest('.kpi')!
  expect(card.querySelectorAll('.av span').length).toBe(5)
  expect(card.querySelector('.av .more')).toHaveTextContent('+3')
})

test('the technician list says who has signed in and who has not opened the invite', async () => {
  await open(setup())
  const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
  const a = within(list).getByText('ธนี').closest('li')!
  expect(a).toHaveTextContent('tanee@example.com · เข้าแอปล่าสุด 2 วันที่แล้ว')
  const b = within(list).getByText('wait@example.com', { selector: 'b' }).closest('li')!
  expect(b).toHaveTextContent('รอเปิดลิงก์เชิญ')
  expect(within(list).queryByText('ปลา')).toBeNull()
})

test('deleting a technician asks first', async () => {
  const tb = setup()
  await open(tb)
  const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
  await userEvent.click(within(list).getByRole('button', { name: 'ลบ ธนี' }))
  const sheet = await screen.findByRole('dialog', { name: 'ลบบัญชีช่าง ธนี?' })
  expect(within(sheet).getByText('ช่างคนนี้จะเข้าแอปไม่ได้อีก บันทึกเก่าใน ThingsBoard ยังอยู่')).toBeInTheDocument()
  expect(tb.deletedUsers).toEqual([])
  await userEvent.click(within(sheet).getByRole('button', { name: 'ยกเลิก' }))
  expect(tb.deletedUsers).toEqual([])
  await userEvent.click(within(list).getByRole('button', { name: 'ลบ ธนี' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ลบบัญชี' }))
  await waitFor(() => expect(tb.deletedUsers).toEqual(['t1']))
  await waitFor(() => expect(screen.queryByText('ธนี')).toBeNull())
})

test('a failed delete is said and the account stays', async () => {
  const tb = setup()
  tb.deleteUser = async () => {
    throw new HttpError(500, null)
  }
  await open(tb)
  const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
  await userEvent.click(within(list).getByRole('button', { name: 'ลบ ธนี' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ลบบัญชี' }))
  expect(await within(await screen.findByRole('dialog')).findByRole('alert')).toHaveTextContent('ลบไม่สำเร็จ')
  expect(screen.getByText('ธนี')).toBeInTheDocument()
})

test('the owner row has no delete button, and neither does a technician list for the last owner', async () => {
  const tb = setup()
  tb.admins = [account({ id: 'u2', email: 'owner@example.com', role: 'owner' }), account({ id: 't1', email: 'tanee@example.com', firstName: 'ธนี' })]
  await open(tb)
  const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
  expect(within(list).getAllByRole('button', { name: /^ลบ/ })).toHaveLength(1)
})

test('adding a technician invites a tenant admin marked technician', async () => {
  const tb = setup()
  await open(tb)
  await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มช่าง' }))
  const form = screen.getByRole('dialog', { name: 'เพิ่มช่าง' })
  await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await within(form).findByText('กรอกชื่อช่าง')).toBeInTheDocument()
  expect(tb.invited).toEqual([])
  await userEvent.type(within(form).getByLabelText('ชื่อช่าง'), 'สมศักดิ์')
  await userEvent.type(within(form).getByLabelText('อีเมล'), 'somsak@example.com')
  await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await screen.findByText('ส่งลิงก์เชิญไปที่ somsak@example.com แล้ว')).toBeInTheDocument()
  expect(tb.invited).toEqual([{ email: 'somsak@example.com', firstName: 'สมศักดิ์', technician: true }])
  expect(await screen.findByText('สมศักดิ์')).toBeInTheDocument()
})

test('no mail server gives the technician a link to copy and the invite is sent once', async () => {
  const tb = setup()
  tb.mailServer = false
  const written: string[] = []
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
  await open(tb)
  await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มช่าง' }))
  const form = screen.getByRole('dialog', { name: 'เพิ่มช่าง' })
  await userEvent.type(within(form).getByLabelText('ชื่อช่าง'), 'สมศักดิ์')
  await userEvent.type(within(form).getByLabelText('อีเมล'), 'somsak@example.com')
  await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  await userEvent.click(await within(form).findByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี' }))
  expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u-somsak@example.com'])
  expect(tb.invited).toHaveLength(1)
})

test('a failed invite is said, keeps the form and the same press sends only once more', async () => {
  const tb = setup()
  const invite = tb.inviteUser
  let fail = true
  tb.inviteUser = async (u) => {
    if (fail) throw new HttpError(500, null)
    return invite(u)
  }
  await open(tb)
  await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มช่าง' }))
  const form = screen.getByRole('dialog', { name: 'เพิ่มช่าง' })
  await userEvent.type(within(form).getByLabelText('ชื่อช่าง'), 'สมศักดิ์')
  await userEvent.type(within(form).getByLabelText('อีเมล'), 'somsak@example.com')
  await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await within(form).findByRole('alert')).toHaveTextContent('ส่งลิงก์เชิญไม่สำเร็จ')
  expect(within(form).getByLabelText('อีเมล')).toHaveValue('somsak@example.com')
  fail = false
  await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  expect(await screen.findByText('ส่งลิงก์เชิญไปที่ somsak@example.com แล้ว')).toBeInTheDocument()
  expect(tb.invited).toHaveLength(1)
})

test('a technician opening the shop settings is sent to the overview', async () => {
  renderApp(createFakeTb({ user: TECH_USER, snapshots: { d1: makeSnapshot({ telemetry: { relay1_on: true }, server: { active: true } }, Date.now()) } }), '/shop/settings')
  expect(await screen.findByRole('heading', { level: 1, name: 'ภาพรวมทุกบ่อ' })).toBeInTheDocument()
  expect(screen.queryByLabelText('ชื่อร้าน')).toBeNull()
})

test.each([[true], [false]])('shop settings screen has no axe violations (wide: %s)', async (wide) => {
  width(wide)
  const { container } = await open(setup())
  await screen.findByRole('list', { name: 'บัญชีช่าง' })
  expect(await axe(container)).toHaveNoViolations()
})

test('the add-technician sheet cannot be closed while the invite is on its way', async () => {
  const tb = setup()
  let release: () => void = () => {}
  const invite = tb.inviteUser
  tb.inviteUser = (u) => new Promise((r) => (release = () => void invite(u).then(r)))
  await open(tb)
  await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มช่าง' }))
  const form = screen.getByRole('dialog', { name: 'เพิ่มช่าง' })
  await userEvent.type(within(form).getByLabelText('ชื่อช่าง'), 'สมศักดิ์')
  await userEvent.type(within(form).getByLabelText('อีเมล'), 'somsak@example.com')
  await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
  await within(form).findByRole('button', { name: 'กำลังสร้าง…' })
  expect(within(form).getByRole('button', { name: 'ปิด' })).toBeDisabled()
  await userEvent.keyboard('{Escape}')
  expect(screen.getByRole('dialog', { name: 'เพิ่มช่าง' })).toBeInTheDocument()
  release()
  await screen.findByText('ส่งลิงก์เชิญไปที่ somsak@example.com แล้ว')
})

test('a technician still waiting on the invite can be sent the link again', async () => {
  const tb = setup()
  await open(tb)
  const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
  await userEvent.click(within(list).getByRole('button', { name: 'ส่งลิงก์อีกครั้ง wait@example.com' }))
  await waitFor(() => expect(tb.resent).toEqual(['wait@example.com']))
  expect(within(list).queryByRole('button', { name: 'ส่งลิงก์อีกครั้ง ธนี' })).toBeNull()
})

test('when the mail cannot be sent the waiting technician gets the link to copy', async () => {
  const tb = setup()
  tb.resendInvite = async () => {
    throw new HttpError(500, { message: 'Unable to send mail' })
  }
  const written: string[] = []
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
  await open(tb)
  const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
  await userEvent.click(within(list).getByRole('button', { name: 'ส่งลิงก์อีกครั้ง wait@example.com' }))
  await userEvent.click(await screen.findByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี wait@example.com' }))
  expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=t2'])
})

test('a waiting technician that ThingsBoard says is already active gets that said', async () => {
  const tb = setup()
  tb.resendInvite = async () => {
    throw new HttpError(400, { message: 'User is already activated' })
  }
  await open(tb)
  const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
  await userEvent.click(within(list).getByRole('button', { name: 'ส่งลิงก์อีกครั้ง wait@example.com' }))
  expect(await within(list).findByRole('alert')).toHaveTextContent('บัญชีนี้เปิดใช้แล้ว')
})

test('counts that could not be read say so and can be retried, not "loading" forever', async () => {
  const tb = setup()
  tb.tenantAdmins = async () => {
    throw new HttpError(500, null)
  }
  tb.listShopDevices = async () => {
    throw new HttpError(500, null)
  }
  await open(tb)
  await waitFor(() => expect(screen.getByText('เจ้าของร้าน', { selector: 'b' }).closest('.kpi')).toHaveTextContent('อ่านไม่ได้'))
  expect(screen.getByText('ช่าง', { selector: 'b' }).closest('.kpi')).toHaveTextContent('อ่านไม่ได้')
  expect(screen.getByText('ลูกค้า', { selector: 'b' }).closest('.kpi')).toHaveTextContent('อ่านไม่ได้')
  expect(screen.getAllByRole('button', { name: 'ลองอีกครั้ง' }).length).toBeGreaterThan(0)
})
