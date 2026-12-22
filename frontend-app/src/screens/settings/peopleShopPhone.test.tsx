import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { NotifyUnavailableError } from '@/notify/client'
import { createFakeNotify } from '@/test/fakeNotify'
import { createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { okSnapshot } from '@/test/snapshots'

vi.mock('@/app/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/features')>()
  return {
    ...actual,
    archived: (k: Parameters<typeof actual.archived>[0]) => (k === 'pondPeople' ? false : actual.archived(k)),
  }
})

const NOW = Date.now()

function baseTb(extraServer: Record<string, unknown> = { tech: { name: 'ช่างเอก', phone: 'tel:0891112222' } }) {
  const base = okSnapshot(NOW)
  const extra = makeSnapshot({ server: { active: true, ...extraServer } }, NOW)
  return createFakeTb({
    shop: {
      name: 'ร้านปลาสวย',
      phone: '02-123-4567',
      since: '12 พ.ย. 2569',
      hours: '08:00–18:00',
      afterHours: 'ช่างรับสาย',
      contact: 'เปิดทุกวัน 09:00–18:00\nฝากข้อความได้ตลอด',
      facebook: 'https://facebook.com/pondshop',
      line: '@pondshop',
    },
    snapshots: {
      d1: {
        telemetry: base.telemetry,
        client: base.client,
        server: { ...base.server, ...extra.server },
      },
    },
  })
}

describe('PeopleScreen (/settings/:deviceId/people)', () => {
  test('renders household & shop people with Thai roles, Telegram state, note, and call shop link', async () => {
    const tb = baseTb()
    const notify = createFakeNotify({
      peopleByDevice: {
        d1: [
          { id: 'u1', name: 'สมชาย ใจดี', role: 'customer', telegram: 'linked' },
          { id: 'u2', name: 'สมศรี ใจดี', role: 'family', telegram: 'broken' },
          { id: 'u3', name: 'ร้านปลาสวย', role: 'owner', telegram: 'none' },
          { id: 'u4', name: 'ช่างเอก', role: 'technician', telegram: 'linked' },
        ],
      },
    })
    renderApp(tb, '/settings/d1/people', { layout: 'phone', notify })

    expect(await screen.findByText('สมชาย ใจดี')).toBeInTheDocument()
    expect(screen.getByText(/ลูกค้า · เชื่อม Telegram แล้ว/)).toBeInTheDocument()
    expect(screen.getByText('สมศรี ใจดี')).toBeInTheDocument()
    expect(screen.getByText(/ลูกค้า · Telegram ส่งไม่ได้/)).toBeInTheDocument()
    expect(screen.getByText('ร้านปลาสวย')).toBeInTheDocument()
    expect(screen.getByText(/เจ้าของธุรกิจ · ยังไม่เชื่อม Telegram/)).toBeInTheDocument()
    expect(screen.getByText('ช่างเอก')).toBeInTheDocument()
    expect(screen.getByText(/ช่าง · เชื่อม Telegram แล้ว/)).toBeInTheDocument()
    expect(screen.getByText(phrase('อยากเพิ่มหรือเอารายชื่อออก ให้ติดต่อร้านที่ดูแลจัดการให้ แต่ละคนตั้งการแจ้งเตือนของตัวเองได้'))).toBeInTheDocument()
    expect(screen.queryByText(/คนในบ้าน|เจ้าของบ่อ/)).toBeNull()
    expect(screen.getByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')
  })

  test('shows non-blocking fallback note when fp-notify is unavailable', async () => {
    const tb = baseTb()
    const notify = createFakeNotify()
    notify.people = async () => {
      throw new NotifyUnavailableError(503)
    }
    renderApp(tb, '/settings/d1/people', { layout: 'phone', notify })

    expect(await screen.findByText(phrase('ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')
  })

  test('passes axe across phone, narrow, and desk', async () => {
    for (const layout of ['phone', 'narrow', 'desk'] as const) {
      const { container, unmount } = renderApp(baseTb(), '/settings/d1/people', {
        layout,
        notify: createFakeNotify({
          peopleByDevice: { d1: [{ id: 'u1', name: 'สมชาย ใจดี', role: 'customer', telegram: 'linked' }] },
        }),
      })
      await screen.findByText('สมชาย ใจดี')
      expect((await axe(container)).violations).toEqual([])
      unmount()
    }
  })
})

describe('ShopInfoScreen (/settings/contact)', () => {
  test('shows the global contact page: message, phone, Facebook, Line, with no pond subtitle', async () => {
    const tb = baseTb()
    renderApp(tb, '/settings/contact', { layout: 'phone' })

    expect(await screen.findByRole('heading', { name: 'ช่องทางติดต่อ', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('ร้านปลาสวย')).toBeInTheDocument()
    const head = document.querySelector('.st-shophead') as HTMLElement
    expect(head.querySelectorAll('img.st-shoplogo')).toHaveLength(2)
    expect(head.querySelector('.st-shopic')).toBeNull()
    expect(screen.queryByText('บ่อหน้าบ้าน')).toBeNull()
    expect(screen.getByText(/เปิดทุกวัน 09:00–18:00/)).toBeInTheDocument()
    expect(screen.getByText(/ฝากข้อความได้ตลอด/)).toBeInTheDocument()

    expect(screen.getByRole('link', { name: /โทร 02-123-4567/ })).toHaveAttribute('href', 'tel:021234567')
    expect(screen.getByRole('link', { name: /Facebook/ })).toHaveAttribute('href', 'https://facebook.com/pondshop')
    expect(screen.getByRole('link', { name: /Line/ })).toHaveAttribute('href', 'https://line.me/R/ti/p/@pondshop')

    // the old per-pond shop details are gone from this page
    expect(screen.queryByText('ช่างประจำบ่อ')).toBeNull()
    expect(screen.queryByText('ช่างเอก')).toBeNull()
    expect(screen.queryByText('08:00–18:00')).toBeNull()
    expect(screen.queryByText('ช่างรับสาย')).toBeNull()
    expect(screen.queryByText(/ดูแลบ่อนี้ตั้งแต่/)).toBeNull()
    expect(screen.queryByText('ข้อมูลร้านและช่างประจำบ่อ')).toBeNull()
  })

  test('owner sees the shop profile they edit instead of an empty contact card', async () => {
    const tb = baseTb()
    tb.user = OWNER
    tb.shopProfileValue = {
      name: 'ร้านปลาสวย',
      phone: '02-123-4567',
      server: 'tb.example',
      contact: 'เปิดทุกวัน 09:00–18:00\nฝากข้อความได้ตลอด',
      facebook: 'pondshop',
      line: '@pondshop',
    }
    renderApp(tb, '/settings/contact', { layout: 'phone' })

    expect(await screen.findByText('ร้านปลาสวย')).toBeInTheDocument()
    expect(screen.getByText(/เปิดทุกวัน 09:00–18:00/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Facebook/ })).toHaveAttribute('href', 'https://www.facebook.com/pondshop')
    expect(screen.getByRole('link', { name: /Line/ })).toHaveAttribute('href', 'https://line.me/R/ti/p/@pondshop')
  })

  test('links handles to Facebook/Line and keeps a full URL as typed', async () => {
    const tb = baseTb()
    tb.shop = { name: 'ร้านปลาสวย', phone: null, facebook: 'pondshop', line: 'https://line.me/R/ti/p/@pondshop' }
    renderApp(tb, '/settings/contact', { layout: 'phone' })

    expect(await screen.findByRole('link', { name: /Facebook/ })).toHaveAttribute('href', 'https://www.facebook.com/pondshop')
    expect(screen.getByRole('link', { name: /Line/ })).toHaveAttribute('href', 'https://line.me/R/ti/p/@pondshop')
  })

  test('degrades cleanly when the shop name, channels, and phone are absent', async () => {
    const tb = baseTb({ tech: undefined })
    tb.shop = { name: null, phone: null }
    renderApp(tb, '/settings/contact', { layout: 'phone' })

    expect(await screen.findByText('ร้านค้า')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'ช่องทางติดต่อ', level: 1 })).toBeInTheDocument()
    expect(screen.queryByText('ร้านที่ดูแล')).toBeNull()
    expect(document.querySelector('a[href^="tel:"]')).toBeNull()
    expect(screen.queryByRole('link', { name: /โทร|Facebook|Line/ })).toBeNull()
  })

  test('the old /settings/:deviceId/shop link opens the one global contact page', async () => {
    const { router } = renderApp(baseTb(), '/settings/d1/shop', { layout: 'phone' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/contact'))
    expect(await screen.findByRole('heading', { name: 'ช่องทางติดต่อ', level: 1 })).toBeInTheDocument()
  })

  test('passes axe across phone, narrow, and desk', async () => {
    for (const layout of ['phone', 'narrow', 'desk'] as const) {
      const { container, unmount } = renderApp(baseTb(), '/settings/contact', { layout })
      await screen.findByText('ร้านปลาสวย')
      expect((await axe(container)).violations).toEqual([])
      unmount()
    }
  })
})

describe('PhoneScreen (/settings/phone)', () => {
  test('validates Thai phone format, saves via tb.savePhone updating session user, and sends zero RPCs', async () => {
    const tb = baseTb()
    tb.user = { ...tb.user!, phone: '0812345678' }
    renderApp(tb, '/settings/phone', { layout: 'phone' })

    const input = await screen.findByLabelText('เบอร์มือถือ')
    expect(input).toHaveValue('0812345678')

    await userEvent.clear(input)
    await userEvent.type(input, '12345')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(await screen.findByText(/กรอกเบอร์โทร 9–10 หลัก ขึ้นต้นด้วย 0/)).toBeInTheDocument()
    expect(tb.savedPhones).toHaveLength(0)

    await userEvent.clear(input)
    await userEvent.type(input, '089-876-5432')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึก' }))

    await screen.findByText(phrase('บันทึกเบอร์โทรแล้ว'))
    expect(tb.savedPhones).toEqual(['0898765432'])
    expect(tb.user?.phone).toBe('0898765432')
    expect(tb.rpcCalls).toHaveLength(0)
  })

  test('keeps edits on save failure and prompts unsaved guard when dirty', async () => {
    const tb = baseTb()
    tb.user = { ...OWNER, customerId: 'c1', authority: 'CUSTOMER_USER', fishpumpRole: null, phone: '0812345678' }
    tb.savePhone = async () => {
      throw new Error('denied')
    }
    renderApp(tb, '/settings/phone', { layout: 'phone' })

    const input = await screen.findByLabelText('เบอร์มือถือ')
    await userEvent.clear(input)
    await userEvent.type(input, '0898765432')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึก' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('บันทึกเบอร์โทรไม่สำเร็จ')
    expect(input).toHaveValue('0898765432')

    await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
    expect(await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })).toBeInTheDocument()
  })

  test('passes axe across phone, narrow, and desk', async () => {
    for (const layout of ['phone', 'narrow', 'desk'] as const) {
      const tb = baseTb()
      tb.user = { ...tb.user!, phone: '0812345678' }
      const { container, unmount } = renderApp(tb, '/settings/phone', { layout })
      await screen.findByLabelText('เบอร์มือถือ')
      await waitFor(async () => expect((await axe(container)).violations).toEqual([]))
      unmount()
    }
  })
})
