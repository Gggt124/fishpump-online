import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { AppUser } from '@/tb/client'
import { HttpError } from '@/tb/http'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { renderApp } from '@/test/renderApp'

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
  tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: '02-000-0000', server: 'fish.example.com' }
  return tb
}

test('roles screen counts accounts by role and renders the ROLE_ROWS capability table', async () => {
  renderApp(setup(), '/shop/settings/roles', { layout: 'desk' })

  expect(await screen.findByRole('heading', { name: 'ใครทำอะไรได้บ้าง' })).toBeInTheDocument()
  expect(screen.getByText('แบ่งตามบัญชีของแต่ละคน ช่างทุกคนได้สิทธิ์เท่ากัน')).toBeInTheDocument()

  await waitFor(() => expect(screen.getByText('1 คน')).toBeInTheDocument())
  expect(screen.getByText('2 คน')).toBeInTheDocument()
  expect(screen.getByText('3 ราย · 1 บ่อ')).toBeInTheDocument()

  const table = screen.getByRole('table', { name: 'สิทธิ์ของแต่ละคน' })
  const row = within(table).getByText('กันปั๊มเดินแห้งและกราฟความเย็น').closest('tr')!
  expect(row).toHaveTextContent('ไม่ได้')
  expect(row.querySelectorAll('svg')).toHaveLength(3)

  expect(screen.getByText(/คนในบ้าน/)).toBeInTheDocument()
  expect(screen.getByText(/ค่าที่อันตรายส่งถึงบอร์ดได้ทางเดียว/)).toBeInTheDocument()
})

test('more than four people in a role card show four avatars and a +n count', async () => {
  const tb = setup()
  tb.customers = Array.from({ length: 7 }, (_, i) => ({ id: `c${i + 1}`, title: `ลูกค้า${i + 1}`, phone: null, email: null }))
  renderApp(tb, '/shop/settings/roles', { layout: 'desk' })

  await screen.findByText('7 ราย · 1 บ่อ')
  const card = screen.getByText('ลูกค้า', { selector: 'b' }).closest('.shop-role-count')!
  expect(card.querySelectorAll('.av')).toHaveLength(4)
  expect(card).toHaveTextContent('+3')
})

test('unreadable role counts show อ่านไม่ได้ with a retry button', async () => {
  const tb = setup()
  let failAdmins = true
  tb.tenantAdmins = async () => {
    if (failAdmins) throw new HttpError(500, null)
    return [account({ id: 'u2', email: 'owner@example.com', firstName: 'ปลา', role: 'owner' })]
  }
  tb.listShopDevices = async () => {
    throw new HttpError(500, null)
  }

  renderApp(tb, '/shop/settings/roles', { layout: 'desk' })
  await waitFor(() => expect(screen.getAllByText('อ่านไม่ได้').length).toBeGreaterThanOrEqual(2))

  failAdmins = false
  await userEvent.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
  await waitFor(() => expect(screen.getByText('1 คน')).toBeInTheDocument())
})

test.each(['phone', 'desk'] as const)('roles screen has no axe violations on %s', async (layout) => {
  const { container } = renderApp(setup(), '/shop/settings/roles', { layout })
  await screen.findByRole('table', { name: 'สิทธิ์ของแต่ละคน' })
  await waitFor(() => expect(screen.queryByText('กำลังโหลด…')).toBeNull())
  expect(await axe(container)).toHaveNoViolations()
})
