import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { NotifyUnavailableError } from '@/notify/client'
import { createFakeNotify } from '@/test/fakeNotify'
import { createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { okSnapshot } from '@/test/snapshots'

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
    expect(screen.getByText(/เจ้าของบ่อ · เชื่อม Telegram แล้ว/)).toBeInTheDocument()
    expect(screen.getByText('สมศรี ใจดี')).toBeInTheDocument()
    expect(screen.getByText(/คนในบ้าน · Telegram ส่งไม่ได้/)).toBeInTheDocument()
    expect(screen.getByText('ร้านปลาสวย')).toBeInTheDocument()
    expect(screen.getByText(/เจ้าของร้าน · ยังไม่เชื่อม Telegram/)).toBeInTheDocument()
    expect(screen.getByText('ช่างเอก')).toBeInTheDocument()
    expect(screen.getByText(/ช่าง · เชื่อม Telegram แล้ว/)).toBeInTheDocument()
    expect(screen.getByText(phrase('อยากเพิ่มคนในบ้านหรือเอาใครออก ให้ร้านที่ดูแลจัดการให้ แต่ละคนตั้งการแจ้งเตือนของตัวเองได้'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'โทรหาร้านปลาสวย' })).toHaveAttribute('href', 'tel:021234567')
  })

  test('shows non-blocking fallback note when fp-notify is unavailable', async () => {
    const tb = baseTb()
    const notify = createFakeNotify()
    notify.people = async () => {
      throw new NotifyUnavailableError(503)
    }
    renderApp(tb, '/settings/d1/people', { layout: 'phone', notify })

    expect(await screen.findByText(phrase('ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง'))).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'โทรหาร้านปลาสวย' })).toHaveAttribute('href', 'tel:021234567')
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

describe('ShopInfoScreen (/settings/:deviceId/shop)', () => {
  test('renders full shop profile, assigned technician, hours, and call button', async () => {
    const tb = baseTb()
    renderApp(tb, '/settings/d1/shop', { layout: 'phone' })

    expect(await screen.findByText('ร้านปลาสวย')).toBeInTheDocument()
    expect(screen.getByText(/ดูแลบ่อนี้ตั้งแต่ 12 พ\.ย\. 2569/)).toBeInTheDocument()
    expect(screen.getByText('ช่างประจำบ่อ')).toBeInTheDocument()
    expect(screen.getByText('ช่างเอก')).toBeInTheDocument()
    expect(screen.getByText('02-123-4567')).toBeInTheDocument()
    expect(screen.getByText('08:00–18:00')).toBeInTheDocument()
    expect(screen.getByText('ช่างรับสาย')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'โทรหาร้าน' })).toHaveAttribute('href', 'tel:021234567')
  })

  test('degrades cleanly when optional shop_info, tech, or shop phone are absent', async () => {
    const tb = baseTb({ tech: undefined })
    tb.shop = { name: null, phone: null }
    renderApp(tb, '/settings/d1/shop', { layout: 'phone' })

    expect(await screen.findByText('ร้านที่ดูแล')).toBeInTheDocument()
    expect(document.querySelector('a[href="tel:"]')).toBeNull()
    expect(screen.queryByRole('link', { name: /โทร/ })).toBeNull()
  })

  test('passes axe across phone, narrow, and desk', async () => {
    for (const layout of ['phone', 'narrow', 'desk'] as const) {
      const { container, unmount } = renderApp(baseTb(), '/settings/d1/shop', { layout })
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
