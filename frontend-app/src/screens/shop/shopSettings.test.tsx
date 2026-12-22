import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { AppUser } from '@/tb/client'
import { HttpError } from '@/tb/http'
import { createFakeNotify, defaultNotifyMe } from '@/test/fakeNotify'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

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
    contact: 'เปิดทุกวัน 09:00–18:00\nฝากข้อความไว้ได้',
    facebook: 'https://facebook.com/pondshop',
    line: '@pondshop',
  }
  tb.firmware = [{ id: 'p4', version: '0.4.0', createdTime: 2 }]
  return tb
}

const openInfo = async (tb: FakeTb, layout: 'phone' | 'desk' = 'desk') => {
  const r = renderApp(tb, '/shop/settings/info', { layout })
  await screen.findByLabelText('ชื่อร้าน')
  return r
}
const save = () => userEvent.click(screen.getByRole('button', { name: 'บันทึก' }))
const replace = async (label: string, text: string) => {
  const box = screen.getByLabelText(label)
  await userEvent.clear(box)
  if (text) await userEvent.type(box, text)
}

describe('Shop Settings Hub & archived staff routes', () => {
  test('owner on phone hub sees only อัปเดตบอร์ด and ข้อมูลร้าน without staff or role entries', async () => {
    const tb = setup()
    const r = renderApp(tb, '/shop/settings', { layout: 'phone' })

    const infoRow = await screen.findByRole('button', { name: /ข้อมูลร้าน/ })
    expect(infoRow).toHaveTextContent('ร้านปลาสวย')
    expect(screen.getByRole('button', { name: /อัปเดตบอร์ด/ })).toBeInTheDocument()
    expect(screen.getByText(/เจ้าของธุรกิจ · ร้านปลาสวย/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ช่างในร้าน/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /ใครทำอะไรได้บ้าง/ })).toBeNull()
    expect(screen.queryByText('เมนูที่มีกุญแจ เฉพาะเจ้าของร้านเปิดได้')).toBeNull()
    expect(screen.queryByText('เฉพาะเจ้าของร้าน')).toBeNull()

    await userEvent.click(infoRow)
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings/info'))
    expect(await screen.findByLabelText('ชื่อร้าน')).toBeInTheDocument()
  })

  test('owner on desktop settings hub sees 3 card groups with only the two shop work entries and no lock notes', async () => {
    const u = userEvent.setup()
    const r = renderApp(setup(), '/shop/settings', { layout: 'desk' })

    expect(await screen.findByRole('heading', { level: 1, name: 'ตั้งค่า' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'หมวดตั้งค่า' })).toBeNull()
    const work = screen.getByRole('region', { name: 'งานของร้าน' })
    expect(within(work).getByRole('button', { name: /อัปเดตบอร์ด/ })).toBeInTheDocument()
    expect(within(work).getByRole('button', { name: /ข้อมูลร้าน/ })).toBeInTheDocument()
    expect(within(work).queryByRole('button', { name: /ช่างในร้าน/ })).toBeNull()
    expect(within(work).queryByRole('button', { name: /ใครทำอะไรได้บ้าง/ })).toBeNull()
    expect(screen.queryByText(/กุญแจ/)).toBeNull()
    expect(screen.queryByText(/เฉพาะเจ้าของร้าน/)).toBeNull()

    await u.click(within(work).getByRole('button', { name: /อัปเดตบอร์ด/ }))
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings/firmware'))
    expect(await screen.findByRole('heading', { level: 1, name: 'อัปเดตบอร์ด' })).toBeInTheDocument()
    expect(document.querySelector('.set-full')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' }))
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings'))

    await u.click(screen.getByRole('button', { name: /ข้อมูลร้าน/ }))
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings/info'))
    expect(await screen.findByRole('heading', { level: 1, name: 'ข้อมูลร้าน' })).toBeInTheDocument()
    expect(document.querySelector('.set-split')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' })).toBeInTheDocument()
  })

  test('archived technician routes redirect to /shop/settings', async () => {
    for (const path of ['/shop/settings/techs', '/shop/settings/roles']) {
      const r = renderApp(setup(), path, { layout: 'desk' })
      await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings'))
      expect(screen.queryByRole('list', { name: 'บัญชีช่าง' })).toBeNull()
      expect(screen.queryByRole('table', { name: 'สิทธิ์ของแต่ละคน' })).toBeNull()
      r.unmount()
    }
  })
})

describe('ShopInfoEditPanel (/shop/settings/info)', () => {
  test('the shop details show name, phone, free-text contact, Facebook, Line, and server fields', async () => {
    await openInfo(setup())
    expect(screen.getByLabelText('ชื่อร้าน')).toHaveValue('ร้านปลาสวย')
    expect(screen.getByLabelText('เบอร์ร้าน')).toHaveValue('02-000-0000')
    expect(screen.getByLabelText('เบอร์ร้าน')).toHaveAttribute('inputmode', 'tel')
    const contact = screen.getByLabelText('ข้อความถึงลูกค้า')
    expect(contact.tagName).toBe('TEXTAREA')
    expect(contact).toHaveValue('เปิดทุกวัน 09:00–18:00\nฝากข้อความไว้ได้')
    expect(screen.getByText('พิมพ์ได้หลายบรรทัด ขึ้นบรรทัดใหม่ได้ตามต้องการ')).toBeInTheDocument()
    expect(screen.getByLabelText('Facebook')).toHaveValue('https://facebook.com/pondshop')
    expect(screen.getByLabelText('Facebook')).toHaveAttribute('placeholder', 'ลิงก์เพจ เช่น https://facebook.com/...')
    expect(screen.getByLabelText('Line')).toHaveValue('@pondshop')
    expect(screen.getByLabelText('ที่อยู่เซิร์ฟเวอร์สำหรับบอร์ด')).toHaveValue('fish.example.com')
    expect(screen.getByText('ใส่ในหน้าเว็บของบอร์ดตอนผูกบอร์ด เช่น ชื่อโดเมนหรือ IP')).toBeInTheDocument()
    expect(screen.queryByLabelText('เวลาเปิดร้าน')).toBeNull()
    expect(screen.queryByLabelText('เรื่องอันตรายนอกเวลา')).toBeNull()
    expect(screen.getByText(phrase('ลูกค้าทุกรายเห็นชื่อร้าน เบอร์ และช่องทางติดต่อนี้ในแอป (ไม่ส่งคำสั่งไปที่บอร์ด)'))).toBeInTheDocument()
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

  test('saving the shop profile saves name/phone/contact channels/server and copies them to every customer', async () => {
    const tb = setup()
    await openInfo(tb)
    await replace('ชื่อร้าน', 'ร้านใหม่')
    await replace('เบอร์ร้าน', '081 111 2222')
    await replace('ข้อความถึงลูกค้า', 'เปิดทุกวัน โทรได้เลย')
    await replace('Facebook', 'pondshop2')
    await replace('Line', '@pondshop2')
    await save()

    expect(await screen.findByText(phrase('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่'))).toBeInTheDocument()
    expect(tb.shopProfileValue).toEqual({
      name: 'ร้านใหม่',
      phone: '081 111 2222',
      server: 'fish.example.com',
      contact: 'เปิดทุกวัน โทรได้เลย',
      facebook: 'pondshop2',
      line: '@pondshop2',
    })
    expect(Object.keys(tb.customerShop).sort()).toEqual(['c1', 'c2', 'c3'])
    expect(tb.customerShop.c2).toEqual({
      name: 'ร้านใหม่',
      phone: '081 111 2222',
      info: {
        contact: 'เปิดทุกวัน โทรได้เลย',
        facebook: 'pondshop2',
        line: '@pondshop2',
      },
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
      info: {
        contact: 'เปิดทุกวัน 09:00–18:00\nฝากข้อความไว้ได้',
        facebook: 'https://facebook.com/pondshop',
        line: '@pondshop',
      },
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
    expect(tb.customerShop.c2).toMatchObject({
      name: 'ร้านใหม่',
      phone: '02-000-0000',
      info: {
        contact: 'เปิดทุกวัน 09:00–18:00\nฝากข้อความไว้ได้',
        facebook: 'https://facebook.com/pondshop',
        line: '@pondshop',
      },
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

test('archived /shop/settings/techs redirects to /shop/settings instead of listing technicians', async () => {
  const r = renderApp(setup(), '/shop/settings/techs', { layout: 'desk' })
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings'))
  expect(screen.queryByRole('list', { name: 'บัญชีช่าง' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'เพิ่มช่าง' })).toBeNull()
})

describe('ShopNotifySettingsScreen (/shop/settings/notify)', () => {
  test('renders personal notification channels inside SettingsCard on desktop', async () => {
    renderApp(setup(), '/shop/settings/notify', { layout: 'desk' })
    expect(await screen.findByRole('heading', { name: 'การแจ้งเตือนของฉัน' })).toBeInTheDocument()
    expect(screen.getByText('Telegram, อีเมล, ช่วงเงียบ')).toBeInTheDocument()
    expect(screen.queryByText('แต่ละคนตั้งช่องทางของตัวเอง')).toBeNull()
    expect(await screen.findByText('ยังไม่ได้เชื่อม Telegram')).toBeInTheDocument()
  })

  test('phone Telegram link navigates to /shop/settings/notify/telegram and back returns to /shop/settings/notify', async () => {
    const user = userEvent.setup()
    const notify = createFakeNotify({
      state: defaultNotifyMe({ email: 'owner@shop.test' }),
    })
    const { router } = renderApp(setup(), '/shop/settings/notify', { layout: 'phone', notify })

    await user.click(await screen.findByRole('button', { name: 'เชื่อม Telegram' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/settings/notify/telegram'))
    expect(await screen.findByRole('heading', { level: 1, name: 'เชื่อม Telegram' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'กลับ' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/shop/settings/notify'))
  })
})

test.each([
  ['/shop/settings', 'phone'],
  ['/shop/settings', 'desk'],
  ['/shop/settings/info', 'phone'],
  ['/shop/settings/info', 'desk'],
] as const)('%s has no axe violations on %s', async (path, layout) => {
  const r = renderApp(setup(), path, { layout })
  if (path === '/shop/settings/info') {
    await screen.findByLabelText('ชื่อร้าน')
  } else {
    await screen.findByText('ร้านปลาสวย')
  }
  await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())
  await waitFor(() => expect(screen.queryByText(/กำลังโหลด|กำลังอ่านสถานะ/)).toBeNull())
  expect(await axe(r.container)).toHaveNoViolations()
  r.unmount()
})
