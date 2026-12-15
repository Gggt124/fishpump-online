import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { CUSTOMER, createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const SHOP_TABS = ['บ่อ', 'ลูกค้า', 'แจ้งเตือน', 'ร้าน']
const STAFF_TABS = ['ภาพรวม', 'บ่อ', 'ลูกค้า', 'แจ้งเตือน', 'ตั้งค่า']
const TECH = { ...OWNER, id: 'u3', firstName: 'ช่างเอก', fishpumpRole: 'technician' as const }
const snap = () => makeSnapshot({ telemetry: { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true }, server: { active: true } }, Date.now())

test('a shop account lands on the shop ponds overview and a customer on the pond', async () => {
  const shop = renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/', { layout: 'desk' })
  expect(await screen.findByRole('heading', { level: 1, name: 'บ่อทั้งหมด' })).toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()
  shop.unmount()

  renderApp(createFakeTb({ user: CUSTOMER, snapshots: { d1: snap() } }), '/', { layout: 'desk' })
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
})

test('a customer opening a shop address goes to the pond', async () => {
  renderApp(createFakeTb({ user: CUSTOMER, snapshots: { d1: snap() } }), '/shop/customers', { layout: 'desk' })
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
})

test('a technician opens /shop/settings with lock indicators on ช่างในร้าน and ข้อมูลร้าน and is redirected from owner-only URLs', async () => {
  const tb = createFakeTb({ user: TECH, snapshots: { d1: snap() } })
  const r = renderApp(tb, '/shop/settings', { layout: 'desk' })
  const nav = await screen.findByRole('navigation', { name: 'หมวดตั้งค่า' })

  const techsBtn = within(nav).getByRole('button', { name: /ช่างในร้าน/ })
  const infoBtn = within(nav).getByRole('button', { name: /ข้อมูลร้าน/ })
  expect(techsBtn).toHaveTextContent('เฉพาะเจ้าของร้าน')
  expect(infoBtn).toHaveTextContent('เฉพาะเจ้าของร้าน')

  await userEvent.click(techsBtn)
  expect(await screen.findByText('เฉพาะเจ้าของร้าน')).toBeInTheDocument()
  expect(r.router.state.location.pathname).toBe('/shop/settings')

  await userEvent.click(infoBtn)
  expect(r.router.state.location.pathname).toBe('/shop/settings')
  r.unmount()

  const directTechs = renderApp(createFakeTb({ user: TECH, snapshots: { d1: snap() } }), '/shop/settings/techs', { layout: 'desk' })
  await waitFor(() => expect(directTechs.router.state.location.pathname).toBe('/shop'))
  directTechs.unmount()

  const directInfo = renderApp(createFakeTb({ user: TECH, snapshots: { d1: snap() } }), '/shop/settings/info', { layout: 'desk' })
  await waitFor(() => expect(directInfo.router.state.location.pathname).toBe('/shop'))
  directInfo.unmount()

  const owner = renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/shop/settings/info', { layout: 'desk' })
  expect(await screen.findByLabelText('ชื่อร้าน')).toBeInTheDocument()
  owner.unmount()
})

test('desk gets SideNav with SHOP_TABS + งานของร้าน and phone gets BottomNav with SHOP_TABS', async () => {
  const desk = renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/shop', { layout: 'desk' })
  const side = await screen.findByRole('navigation', { name: 'เมนู' })
  for (const label of SHOP_TABS) {
    expect(within(side).getByRole('button', { name: new RegExp(`^${label}`) })).toBeInTheDocument()
  }
  expect(within(side).getByText('งานของร้าน')).toBeInTheDocument()
  expect(within(side).getByRole('button', { name: /อัปเดตบอร์ด/ })).toBeInTheDocument()
  expect(within(side).getByRole('button', { name: 'เพิ่มบ่อ' })).toBeInTheDocument()
  expect(within(side).getByRole('button', { name: 'การแจ้งเตือนของฉัน' })).toBeInTheDocument()
  desk.unmount()

  const phone = renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/shop', { layout: 'phone' })
  const tabs = await screen.findByRole('navigation', { name: 'เมนู' })
  expect(within(tabs).getAllByRole('button').map((b) => b.textContent)).toEqual(SHOP_TABS)
  expect(within(tabs).getByRole('button', { name: 'บ่อ' })).toHaveAttribute('aria-current', 'page')
  phone.unmount()
})

for (const [route, current] of [['/settings', 'ตั้งค่า'], ['/settings/display', 'ตั้งค่า']] as const) {
  test(`shop staff keep the staff tabs on ${route}`, async () => {
    renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), route, { layout: 'phone' })
    const nav = await screen.findByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getAllByRole('button').map((l) => l.textContent)).toEqual(STAFF_TABS)
    expect(within(nav).getByRole('button', { name: current })).toHaveAttribute('aria-current', 'page')
  })
}

test('a customer keeps the pond tab', async () => {
  renderApp(createFakeTb({ user: CUSTOMER, snapshots: { d1: snap() } }), '/settings', { layout: 'phone' })
  const nav = await screen.findByRole('navigation', { name: 'เมนู' })
  expect(within(nav).getByRole('button', { name: 'บ่อ' })).toBeInTheDocument()
  expect(within(nav).queryByRole('button', { name: 'ร้าน' })).toBeNull()
})

test('the F shop shell has no axe violations across phone, narrow, and desk', async () => {
  for (const layout of ['phone', 'narrow', 'desk'] as const) {
    const r = renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/shop', { layout })
    await screen.findByRole('navigation', { name: 'เมนู' })
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())
    expect(await axe(r.container)).toHaveNoViolations()
    r.unmount()
  }
})

test('shop staff keep the shop tabs on the F pond page, with บ่อ current', async () => {
  renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/pond/d1', { layout: 'phone' })
  await screen.findByRole('button', { name: /^ปั๊ม.*(ทำงานอยู่|หยุดอยู่|สั่งไม่ได้|ถูกล็อก)|กำลังส่งคำสั่งปั๊มน้ำ/ })
  const nav = screen.getByRole('navigation', { name: 'เมนู' })
  expect(within(nav).getAllByRole('button').map((l) => l.textContent)).toEqual(STAFF_TABS)
  expect(within(nav).getByRole('button', { name: 'บ่อ' })).toHaveAttribute('aria-current', 'page')
})

test('shop staff keep the shop tabs on the F alerts page, with แจ้งเตือน current', async () => {
  renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/alerts', { layout: 'phone' })
  await screen.findByRole('tablist', { name: 'หมวดแจ้งเตือน' })
  const nav = screen.getByRole('navigation', { name: 'เมนู' })
  expect(within(nav).getAllByRole('button').map((l) => l.textContent)).toEqual(STAFF_TABS)
  expect(within(nav).getByRole('button', { name: 'แจ้งเตือน' })).toHaveAttribute('aria-current', 'page')
})
