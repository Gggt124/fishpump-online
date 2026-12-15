import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { AppUser } from '@/tb/client'
import { HttpError } from '@/tb/http'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const TECH_USER = { ...OWNER, id: 'u3', firstName: 'ช่างเอก', fishpumpRole: 'technician' as const }

function setBrowserOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: online })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

afterEach(() => {
  setBrowserOnline(true)
})

const account = (over: Partial<AppUser>): AppUser => ({
  id: 'a',
  email: 'a@example.com',
  firstName: null,
  authority: 'TENANT_ADMIN',
  role: 'technician',
  lastLoginTs: null,
  activated: true,
  ...over,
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
  tb.shopProfileValue = {
    name: 'ร้านปลาสวย',
    phone: '02-000-0000',
    server: 'fish.example.com',
    hours: '08:30–17:30 น.',
    afterHours: 'โทรด่วน 24 ชม.',
  }
  tb.firmware = [{ id: 'p4', version: '0.4.0', createdTime: 2 }]
  return tb
}

const openInfo = async (tb: FakeTb, layout: 'phone' | 'desk' = 'desk') => {
  const r = renderApp(tb, '/shop/settings/info', { layout })
  await screen.findByLabelText('ชื่อร้าน')
  return r
}
const openTechs = async (tb: FakeTb, layout: 'phone' | 'desk' = 'desk') => {
  const r = renderApp(tb, '/shop/settings/techs', { layout })
  await screen.findByRole('list', { name: 'บัญชีช่าง' })
  return r
}
const save = () => userEvent.click(screen.getByRole('button', { name: 'บันทึก' }))
const replace = async (label: string, text: string) => {
  const box = screen.getByLabelText(label)
  await userEvent.clear(box)
  if (text) await userEvent.type(box, text)
}

describe('Shop Settings Hub & owner-only locks', () => {
  test('technician on phone hub sees lock indicators on ช่างในร้าน and ข้อมูลร้าน and clicking shows toast without navigating', async () => {
    const tb = setup()
    tb.user = TECH_USER
    const r = renderApp(tb, '/shop/settings', { layout: 'phone' })

    expect(await screen.findByText(phrase('เมนูที่มีกุญแจ เฉพาะเจ้าของร้านเปิดได้'))).toBeInTheDocument()
    const techsRow = screen.getByRole('button', { name: /ช่างในร้าน/ })
    const infoRow = screen.getByRole('button', { name: /ข้อมูลร้าน/ })
    expect(techsRow).toHaveTextContent('เฉพาะเจ้าของร้าน')
    expect(infoRow).toHaveTextContent('เฉพาะเจ้าของร้าน')

    await userEvent.click(techsRow)
    expect(await screen.findByRole('status')).toHaveTextContent('เฉพาะเจ้าของร้าน')
    expect(r.router.state.location.pathname).toBe('/shop/settings')

    await userEvent.click(infoRow)
    expect(r.router.state.location.pathname).toBe('/shop/settings')

    await userEvent.click(screen.getByRole('button', { name: /ใครทำอะไรได้บ้าง/ }))
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings/roles'))
  })

  test('owner opens ช่างในร้าน and ข้อมูลร้าน freely from phone hub', async () => {
    const tb = setup()
    const r = renderApp(tb, '/shop/settings', { layout: 'phone' })

    const techsRow = await screen.findByRole('button', { name: /ช่างในร้าน/ })
    expect(techsRow).not.toHaveTextContent('เฉพาะเจ้าของร้าน')
    expect(screen.queryByText('เมนูที่มีกุญแจ เฉพาะเจ้าของร้านเปิดได้')).toBeNull()

    await userEvent.click(techsRow)
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings/techs'))
    expect(await screen.findByRole('list', { name: 'บัญชีช่าง' })).toBeInTheDocument()
  })

  test('technician opening /shop/settings/techs or /shop/settings/info directly is redirected to /shop', async () => {
    const tb = setup()
    tb.user = TECH_USER
    const r = renderApp(tb, '/shop/settings/info', { layout: 'desk' })
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop'))
    expect(screen.queryByLabelText('ชื่อร้าน')).toBeNull()
  })
})

describe('ShopInfoEditPanel (/shop/settings/info)', () => {
  test('the shop details fill in from the shop profile including hours and afterHours', async () => {
    await openInfo(setup())
    expect(screen.getByLabelText('ชื่อร้าน')).toHaveValue('ร้านปลาสวย')
    expect(screen.getByLabelText('เบอร์ร้าน')).toHaveValue('02-000-0000')
    expect(screen.getByLabelText('เบอร์ร้าน')).toHaveAttribute('inputmode', 'tel')
    expect(screen.getByLabelText('เวลาเปิดร้าน')).toHaveValue('08:30–17:30 น.')
    expect(screen.getByLabelText('เรื่องอันตรายนอกเวลา')).toHaveValue('โทรด่วน 24 ชม.')
    expect(screen.getByLabelText('ที่อยู่เซิร์ฟเวอร์สำหรับบอร์ด')).toHaveValue('fish.example.com')
    expect(screen.getByText('ใส่ในหน้าเว็บของบอร์ดตอนผูกบอร์ด เช่น ชื่อโดเมนหรือ IP')).toBeInTheDocument()
  })

  test('a profile that cannot be read blocks the form instead of showing blanks', async () => {
    const tb = setup()
    tb.shopProfile = async () => {
      throw new HttpError(500, null)
    }
    renderApp(tb, '/shop/settings/info', { layout: 'desk' })
    expect(await screen.findByText('โหลดข้อมูลไม่สำเร็จ')).toBeInTheDocument()
    expect(screen.queryByLabelText('ชื่อร้าน')).toBeNull()
  })

  test('the phone takes digits, dashes and spaces only', async () => {
    const tb = setup()
    await openInfo(tb)
    await replace('เบอร์ร้าน', '02-abc')
    await save()
    expect(await screen.findByText(phrase(/ตัวเลข ขีด และช่องว่าง/))).toBeInTheDocument()
    expect(tb.shopProfileValue.phone).toBe('02-000-0000')
    expect(tb.log).toEqual([])
  })

  test('saving the shop profile saves hours/afterHours and copies shop_info to every customer', async () => {
    const tb = setup()
    await openInfo(tb)
    await replace('ชื่อร้าน', 'ร้านใหม่')
    await replace('เบอร์ร้าน', '081 111 2222')
    await replace('เวลาเปิดร้าน', '09:00–18:00 น.')
    await replace('เรื่องอันตรายนอกเวลา', 'รับสายตลอด')
    await save()

    expect(await screen.findByText(phrase('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่'))).toBeInTheDocument()
    expect(tb.shopProfileValue).toEqual({
      name: 'ร้านใหม่',
      phone: '081 111 2222',
      server: 'fish.example.com',
      hours: '09:00–18:00 น.',
      afterHours: 'รับสายตลอด',
    })
    expect(Object.keys(tb.customerShop).sort()).toEqual(['c1', 'c2', 'c3'])
    expect(tb.customerShop.c2).toEqual({
      name: 'ร้านใหม่',
      phone: '081 111 2222',
      info: { hours: '09:00–18:00 น.', afterHours: 'รับสายตลอด' },
    })
  })

  test('an empty name is sent as none, not as old text', async () => {
    const tb = setup()
    await openInfo(tb)
    await replace('ชื่อร้าน', '')
    await save()
    await screen.findByText(phrase('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่'))
    expect(tb.customerShop.c1).toEqual({
      name: null,
      phone: '02-000-0000',
      info: { hours: '08:30–17:30 น.', afterHours: 'โทรด่วน 24 ชม.' },
    })
  })

  test('a customer that failed is named and can be retried alone', async () => {
    const tb = setup()
    const write = tb.writeCustomerShop
    let fail = true
    tb.writeCustomerShop = async (id, p) => {
      if (id === 'c2' && fail) throw new HttpError(500, null)
      await write(id, p)
    }
    await openInfo(tb)
    await replace('ชื่อร้าน', 'ร้านใหม่')
    await save()
    expect(await screen.findByText(phrase('ยังคัดลอกไม่ได้ 1 ราย: โรงแรมริมน้ำ'))).toBeInTheDocument()
    expect(screen.getByText('คัดลอกไปที่ลูกค้า 2/3 ราย')).toBeInTheDocument()
    expect(screen.queryByText('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่')).toBeNull()

    fail = false
    tb.log.length = 0
    await userEvent.click(screen.getByRole('button', { name: 'ลองเฉพาะรายที่ยังไม่ได้' }))
    expect(await screen.findByText(phrase('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่'))).toBeInTheDocument()
    expect(tb.log).toEqual(['writeCustomerShop'])
    expect(tb.customerShop.c2).toEqual({
      name: 'ร้านใหม่',
      phone: '02-000-0000',
      info: { hours: '08:30–17:30 น.', afterHours: 'โทรด่วน 24 ชม.' },
    })
    expect(screen.queryByRole('button', { name: 'ลองเฉพาะรายที่ยังไม่ได้' })).toBeNull()
  })

  test('a failed profile save says so and copies nothing', async () => {
    const tb = setup()
    tb.saveShopProfile = async () => {
      throw new HttpError(500, null)
    }
    await openInfo(tb)
    await replace('ชื่อร้าน', 'ร้านใหม่')
    await save()
    expect(await screen.findByText(/บันทึกไม่สำเร็จ/)).toBeInTheDocument()
    expect(tb.log).toEqual([])
  })

  test('the save button cannot be pressed twice while it works', async () => {
    const tb = setup()
    let release: () => void = () => {}
    const write = tb.writeCustomerShop
    tb.writeCustomerShop = (id, p) =>
      new Promise((r) => {
        if (id === 'c1') release = () => void write(id, p).then(r)
        else void write(id, p).then(r)
      })
    await openInfo(tb)
    await replace('ชื่อร้าน', 'ร้านใหม่')
    await save()
    const busy = await screen.findByRole('button', { name: 'กำลังบันทึก…' })
    expect(busy).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(busy)
    release()
    await screen.findByText(phrase('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่'))
    expect(tb.log.filter((x) => x === 'writeCustomerShop')).toHaveLength(3)
  })

  test('customers still loading or unreadable block saving instead of being skipped', async () => {
    const tb = setup()
    tb.listCustomers = async () => {
      throw new HttpError(500, null)
    }
    await openInfo(tb)
    await replace('ชื่อร้าน', 'ร้านใหม่')
    expect(await screen.findByText(/โหลดรายชื่อลูกค้าไม่สำเร็จ/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'บันทึก' })).toBeDisabled()
    expect(tb.shopProfileValue.name).toBe('ร้านปลาสวย')
  })

  test('offline state disables saving shop info', async () => {
    await openInfo(setup())
    expect(screen.getByRole('button', { name: 'บันทึก' })).toBeEnabled()
    act(() => setBrowserOnline(false))
    await waitFor(() => expect(screen.getByRole('button', { name: 'บันทึก' })).toBeDisabled())
  })
})

describe('TechnicianAccounts (/shop/settings/techs)', () => {
  test('lists technicians with login status and invite state', async () => {
    await openTechs(setup())
    const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
    const a = within(list).getByText('ธนี').closest('.row')!
    expect(a).toHaveTextContent('tanee@example.com · เข้าแอปล่าสุด 2 วันที่แล้ว')
    const b = within(list).getByText('wait@example.com').closest('.row')!
    expect(b).toHaveTextContent('รอเปิดลิงก์เชิญ')
    expect(within(list).queryByRole('button', { name: /ลบ ปลา/ })).toBeNull()
  })

  test('deleting a technician asks first with Dialog', async () => {
    const tb = setup()
    await openTechs(tb)
    const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
    await userEvent.click(within(list).getByRole('button', { name: 'ลบ ธนี' }))
    const dialog = await screen.findByRole('dialog', { name: 'ลบบัญชีช่าง ธนี?' })
    expect(within(dialog).getByText(phrase('ช่างคนนี้จะเข้าแอปไม่ได้อีก บันทึกเก่าใน ThingsBoard ยังอยู่'))).toBeInTheDocument()
    expect(tb.deletedUsers).toEqual([])
    await userEvent.click(within(dialog).getByRole('button', { name: 'ยกเลิก' }))
    expect(tb.deletedUsers).toEqual([])

    await userEvent.click(within(list).getByRole('button', { name: 'ลบ ธนี' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ลบบัญชี' }))
    await waitFor(() => expect(tb.deletedUsers).toEqual(['t1']))
    await waitFor(() => expect(within(list).queryByText('ธนี')).toBeNull())
  })

  test('a failed delete shows alert and keeps the account', async () => {
    const tb = setup()
    tb.deleteUser = async () => {
      throw new HttpError(500, null)
    }
    await openTechs(tb)
    const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
    await userEvent.click(within(list).getByRole('button', { name: 'ลบ ธนี' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ลบบัญชี' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ลบไม่สำเร็จ')
    expect(screen.getByText('ธนี')).toBeInTheDocument()
  })

  test('the owner row has no delete button', async () => {
    const tb = setup()
    tb.admins = [account({ id: 'u2', email: 'owner@example.com', role: 'owner' }), account({ id: 't1', email: 'tanee@example.com', firstName: 'ธนี' })]
    await openTechs(tb)
    const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
    expect(within(list).getAllByRole('button', { name: /^ลบ/ })).toHaveLength(1)
  })

  test('adding a technician invites a tenant admin marked technician', async () => {
    const tb = setup()
    await openTechs(tb)
    await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มช่าง' }))
    const form = screen.getByRole('dialog', { name: 'เพิ่มช่าง' })
    await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
    expect(await within(form).findByText('กรอกชื่อช่าง')).toBeInTheDocument()
    expect(tb.invited).toEqual([])
    await userEvent.type(within(form).getByLabelText('ชื่อช่าง'), 'สมศักดิ์')
    await userEvent.type(within(form).getByLabelText('อีเมล'), 'somsak@example.com')
    await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
    expect(await screen.findByText(phrase('ส่งลิงก์เชิญไปที่ somsak@example.com แล้ว'))).toBeInTheDocument()
    expect(tb.invited).toEqual([{ email: 'somsak@example.com', firstName: 'สมศักดิ์', technician: true }])
    expect(await screen.findByText('สมศักดิ์')).toBeInTheDocument()
  })

  test('no mail server gives the technician a copy button without displaying raw URL on screen', async () => {
    const tb = setup()
    tb.mailServer = false
    const written: string[] = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
    await openTechs(tb)
    await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มช่าง' }))
    const form = screen.getByRole('dialog', { name: 'เพิ่มช่าง' })
    await userEvent.type(within(form).getByLabelText('ชื่อช่าง'), 'สมศักดิ์')
    await userEvent.type(within(form).getByLabelText('อีเมล'), 'somsak@example.com')
    await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
    const copyBtn = await within(form).findByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี' })
    expect(form.textContent).not.toContain('activateToken=')
    await userEvent.click(copyBtn)
    expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=u-somsak@example.com'])
    expect(tb.invited).toHaveLength(1)
  })

  test('a failed invite keeps the form and retries once', async () => {
    const tb = setup()
    const invite = tb.inviteUser
    let fail = true
    tb.inviteUser = async (u) => {
      if (fail) throw new HttpError(500, null)
      return invite(u)
    }
    await openTechs(tb)
    await userEvent.click(await screen.findByRole('button', { name: 'เพิ่มช่าง' }))
    const form = screen.getByRole('dialog', { name: 'เพิ่มช่าง' })
    await userEvent.type(within(form).getByLabelText('ชื่อช่าง'), 'สมศักดิ์')
    await userEvent.type(within(form).getByLabelText('อีเมล'), 'somsak@example.com')
    await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
    expect(await within(form).findByText(/ส่งลิงก์เชิญไม่สำเร็จ/)).toBeInTheDocument()
    expect(within(form).getByLabelText('อีเมล')).toHaveValue('somsak@example.com')
    fail = false
    await userEvent.click(within(form).getByRole('button', { name: 'ส่งลิงก์เชิญทางอีเมล' }))
    expect(await screen.findByText(phrase('ส่งลิงก์เชิญไปที่ somsak@example.com แล้ว'))).toBeInTheDocument()
    expect(tb.invited).toHaveLength(1)
  })

  test('a waiting technician can be sent the link again or copied on mail failure or reported already active', async () => {
    const tb = setup()
    await openTechs(tb)
    const list = await screen.findByRole('list', { name: 'บัญชีช่าง' })
    await userEvent.click(within(list).getByRole('button', { name: 'ส่งลิงก์อีกครั้ง wait@example.com' }))
    await waitFor(() => expect(tb.resent).toEqual(['wait@example.com']))
    expect(within(list).queryByRole('button', { name: 'ส่งลิงก์อีกครั้ง ธนี' })).toBeNull()

    tb.resendInvite = async () => {
      throw new HttpError(500, { message: 'Unable to send mail' })
    }
    const written: string[] = []
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
    await userEvent.click(within(list).getByRole('button', { name: 'ส่งลิงก์อีกครั้ง wait@example.com' }))
    await userEvent.click(await screen.findByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี wait@example.com' }))
    expect(written).toEqual(['https://fishpump.test/login/activate?activateToken=t2'])

    tb.resendInvite = async () => {
      throw new HttpError(400, { message: 'User is already activated' })
    }
    await userEvent.click(within(list).getByRole('button', { name: 'ส่งลิงก์อีกครั้ง wait@example.com' }))
    expect(await within(list).findByText(/บัญชีนี้เปิดใช้แล้ว/)).toBeInTheDocument()
  })

  test('offline state disables add, resend, and delete buttons', async () => {
    await openTechs(setup())
    expect(screen.getByRole('button', { name: 'เพิ่มช่าง' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'ส่งลิงก์อีกครั้ง wait@example.com' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'ลบ ธนี' })).toBeEnabled()

    act(() => setBrowserOnline(false))
    await waitFor(() => expect(screen.getByRole('button', { name: 'เพิ่มช่าง' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'ส่งลิงก์อีกครั้ง wait@example.com' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'ลบ ธนี' })).toBeDisabled()
  })
})

describe('ShopNotifySettingsScreen (/shop/settings/notify)', () => {
  test('renders personal notification channels inside SettingsCard on desktop', async () => {
    renderApp(setup(), '/shop/settings/notify', { layout: 'desk' })
    expect(await screen.findByRole('heading', { name: 'การแจ้งเตือนของฉัน' })).toBeInTheDocument()
    expect(await screen.findByText('Telegram · ช่องทางหลัก')).toBeInTheDocument()
  })
})

test.each([
  ['/shop/settings', 'phone'],
  ['/shop/settings', 'desk'],
  ['/shop/settings/info', 'phone'],
  ['/shop/settings/info', 'desk'],
  ['/shop/settings/techs', 'phone'],
  ['/shop/settings/techs', 'desk'],
] as const)('%s has no axe violations on %s', async (path, layout) => {
  const r = renderApp(setup(), path, { layout })
  if (path === '/shop/settings/info') {
    await screen.findByLabelText('ชื่อร้าน')
  } else if (path === '/shop/settings/techs') {
    await screen.findByRole('list', { name: 'บัญชีช่าง' })
  } else if (layout === 'phone') {
    await screen.findByText('ร้านปลาสวย')
  } else {
    await screen.findByText('บ่อหน้าบ้าน')
  }
  await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())
  await waitFor(() => expect(screen.queryByText(/กำลังโหลด|กำลังอ่านสถานะ/)).toBeNull())
  expect(await axe(r.container)).toHaveNoViolations()
  r.unmount()
})
