import { screen, within } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { CUSTOMER, createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const STAFF_TABS = ['ภาพรวม', 'บ่อ', 'ลูกค้า', 'แจ้งเตือน', 'ตั้งค่า']
const TECH = { ...OWNER, id: 'u3', fishpumpRole: 'technician' as const }
const snap = () => makeSnapshot({ telemetry: { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true }, server: { active: true } }, Date.now())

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

test('a shop account lands on the shop overview and a customer on the pond', async () => {
  width(true)
  const shop = renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/')
  expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'เมนูเจ้าของกิจการ' })).toBeInTheDocument()
  shop.unmount()
  renderApp(createFakeTb({ user: CUSTOMER, snapshots: { d1: snap() } }), '/')
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
})

test('a customer opening a shop address goes to the pond', async () => {
  width(true)
  renderApp(createFakeTb({ user: CUSTOMER, snapshots: { d1: snap() } }), '/shop/customers')
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
})

test('a technician has no shop settings in the menu and is sent back from its address', async () => {
  width(true)
  const a = renderApp(createFakeTb({ user: TECH, snapshots: { d1: snap() } }), '/shop')
  const menu = await screen.findByRole('navigation', { name: 'เมนูเจ้าของกิจการ' })
  expect(within(menu).queryByRole('link', { name: /ตั้งค่าร้าน/ })).toBeNull()
  a.unmount()
  const b = renderApp(createFakeTb({ user: TECH, snapshots: { d1: snap() } }), '/shop/settings')
  const menu2 = await screen.findByRole('navigation', { name: 'เมนูเจ้าของกิจการ' })
  expect(within(menu2).getByRole('link', { name: 'ภาพรวม' })).toHaveAttribute('aria-current', 'page')
  b.unmount()
  const owner = renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/shop/settings')
  const m3 = await screen.findByRole('navigation', { name: 'เมนูเจ้าของกิจการ' })
  expect(within(m3).getByRole('link', { name: /ตั้งค่าร้าน/ })).toHaveAttribute('href', '/shop/settings')
  owner.unmount()
})

test('wide screens get the side menu and narrow ones the bottom tabs', async () => {
  width(true)
  const wide = renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/shop')
  const side = await screen.findByRole('navigation', { name: 'เมนูเจ้าของกิจการ' })
  expect(side).toHaveClass('side')
  for (const n of ['ภาพรวม', 'บ่อทั้งหมด', 'ลูกค้า', 'แจ้งเตือน', 'อัปเดตบอร์ด', 'ตั้งค่าร้าน']) expect(within(side).getByRole('link', { name: new RegExp(n) })).toBeInTheDocument()
  expect(within(side).getByRole('button', { name: 'ออกจากระบบ' })).toBeInTheDocument()
  wide.unmount()
  width(false)
  renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/shop')
  const tabs = await screen.findByRole('navigation', { name: 'เมนูเจ้าของกิจการ' })
  expect(tabs).toHaveClass('tabs')
  expect(within(tabs).getAllByRole('link').map((l) => l.textContent)).toEqual(STAFF_TABS)
  expect(within(tabs).getByRole('link', { name: 'ตั้งค่า' })).toHaveAttribute('href', '/settings')
})

// bench 2026-12-04 on a real phone: tapping แจ้งเตือน swapped the shop tabs for the customer's, and the display
// settings were only reachable through that customer bar.
// /pond/d1, /alerts, /settings, and /settings/display moved to F and use AppShell's BottomNav.
for (const [route, current] of [['/settings', 'ตั้งค่า'], ['/settings/display', 'ตั้งค่า']] as const) {
  test(`shop staff keep the shop tabs on ${route}`, async () => {
    width(false)
    renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), route)
    const nav = await screen.findByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getAllByRole('button').map((l) => l.textContent)).toEqual(STAFF_TABS)
    expect(within(nav).getByRole('button', { name: current })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('navigation', { name: 'เมนูหลัก' })).toBeNull()
  })
}

test('a customer keeps the pond tab', async () => {
  width(false)
  renderApp(createFakeTb({ user: CUSTOMER, snapshots: { d1: snap() } }), '/settings')
  const nav = await screen.findByRole('navigation', { name: 'เมนู' })
  expect(within(nav).getByRole('button', { name: 'บ่อ' })).toBeInTheDocument()
  expect(within(nav).queryByRole('button', { name: 'ร้าน' })).toBeNull()
})

test('the shop menu has no axe violations', async () => {
  for (const wide of [true, false]) {
    width(wide)
    const r = renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/shop')
    await screen.findByRole('navigation', { name: 'เมนูเจ้าของกิจการ' })
    expect(await axe(r.container)).toHaveNoViolations()
    r.unmount()
  }
})


// a pond opened from the shop (ShopPondScreen's "ดูหน้าบ่อแบบที่ลูกค้าเห็น") is an F page: it keeps the staff's tabs
test('shop staff keep the shop tabs on the F pond page, with บ่อ current', async () => {
  width(false)
  renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/pond/d1')
  await screen.findByRole('button', { name: /^ปั๊ม.*(ทำงานอยู่|หยุดอยู่|สั่งไม่ได้|ถูกล็อก)|กำลังส่งคำสั่งปั๊มน้ำ/ })
  const nav = screen.getByRole('navigation', { name: 'เมนู' })
  expect(within(nav).getAllByRole('button').map((l) => l.textContent)).toEqual(STAFF_TABS)
  expect(within(nav).getByRole('button', { name: 'บ่อ' })).toHaveAttribute('aria-current', 'page')
})

test('shop staff keep the shop tabs on the F alerts page, with แจ้งเตือน current', async () => {
  width(false)
  renderApp(createFakeTb({ user: OWNER, snapshots: { d1: snap() } }), '/alerts')
  await screen.findByRole('tablist', { name: 'หมวดแจ้งเตือน' })
  const nav = screen.getByRole('navigation', { name: 'เมนู' })
  expect(within(nav).getAllByRole('button').map((l) => l.textContent)).toEqual(STAFF_TABS)
  expect(within(nav).getByRole('button', { name: 'แจ้งเตือน' })).toHaveAttribute('aria-current', 'page')
})
