// The shop screens (plan 3c) against the mock ThingsBoard: overview, one pond with the dry-run guard and the cooling curve
// through the shop path, customers and invites, adding a pond, firmware, shop settings, and a customer kept out.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import {
  accounts, allCalls, mainOf, mock, mockGet, openLogin, requestsOf, resetMock, seedShop, signInAny, signInShop, submitLogin, watchErrors,
} from './helpers'

test.use({ viewport: { width: 1280, height: 900 } })

const SAVED = 'บอร์ดใช้ค่าใหม่แล้ว'
const A = 'pond-a'
const guard = (page: Page) => page.getByRole('region', { name: 'กันปั๊มเดินแห้ง' })
const cooling = (page: Page) => page.getByRole('region', { name: 'กราฟความเย็น' })
const stepper = (scope: ReturnType<typeof guard>, label: string) => scope.getByRole('group', { name: label, exact: true })
const SEND = 'ส่งลิงก์เชิญทางอีเมล'

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  await seedShop(request)
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'uncaught page errors').toEqual([])
})

async function signOutShop(page: Page) {
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click()
  await expect(page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true })).toBeVisible()
}

/** the activation link the mock "mailed" to this address, as a path on the app */
async function mailedLink(request: APIRequestContext, to: string): Promise<string> {
  const mails = await mockGet<Array<{ to: string; link: string }>>(request, 'mails')
  const mail = mails.filter((m) => m.to === to).at(-1)
  expect(mail, `a mail to ${to}`).toBeTruthy()
  const u = new URL(mail!.link)
  return u.pathname + u.search
}

/** open the link, choose a password (a test value) and land on the app */
async function activate(page: Page, link: string, password: string) {
  await page.goto(link)
  await page.getByLabel('รหัสผ่านใหม่', { exact: true }).fill(password)
  await page.getByLabel('พิมพ์รหัสผ่านอีกครั้ง').fill(password)
  await page.getByRole('button', { name: 'ตั้งรหัสผ่านและเข้าสู่ระบบ' }).click()
}

test('O1 the owner lands on the shop, the locked pond is the first row, search finds by customer, a phone gets the phone layout', async ({ page, request }) => {
  // pond B belongs to a second customer and is the locked one
  await mock(request, 'addCustomer', { title: 'คุณวิไล', devices: ['pond-b'] })
  await mock(request, 'device', { id: 'pond-b', telemetry: { dry_run_state: 'locked', dry_run_trips: 3, flow_on: false, relay1_on: false } })
  await signInShop(page)
  await expect(page.getByRole('region', { name: 'บ่อที่ต้องดูก่อน' })).toBeVisible()
  const first = page.locator('table.tbl tbody tr').first()
  await expect(first).toContainText('บ่อหลังบ้าน')
  await expect(first).toContainText('คุณวิไล')

  await page.goto('/shop/ponds')
  await expect(page.locator('table.tbl tbody tr')).toHaveCount(2)
  await page.getByRole('searchbox').fill('สมชาย')
  await expect(page.locator('table.tbl tbody tr')).toHaveCount(1)
  await expect(page.locator('table.tbl tbody tr')).toContainText('บ่อหน้าบ้าน')
  await page.getByRole('searchbox').fill('วิไล')
  await expect(page.locator('table.tbl tbody tr')).toHaveCount(1)
  await expect(page.locator('table.tbl tbody tr')).toContainText('บ่อหลังบ้าน')
  await page.getByRole('searchbox').fill('ไม่มีคนนี้')
  await expect(page.getByText('ไม่พบบ่อที่ค้นหา')).toBeVisible()

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/shop')
  await expect(page.locator('nav.tabs')).toBeVisible()
  await expect(page.locator('.dk')).toHaveCount(0)
  await expect(page.locator('.list .row').first()).toContainText('บ่อหลังบ้าน')
})

test('O2 the guard is saved through the shop path only, and the screen shows the board\'s new value', async ({ page, request }) => {
  await signInShop(page)
  await page.goto(`/shop/pond/${A}`)
  const prime = stepper(guard(page), 'รอน้ำขึ้นหลังเปิดปั๊ม')
  await expect(prime).toContainText('15 วินาที')
  await prime.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }).click()
  await prime.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }).click()
  await expect(prime).toContainText('17 วินาที')
  await guard(page).getByRole('button', { name: 'บันทึก' }).click()
  await expect(page.getByText(SAVED)).toBeVisible({ timeout: 10_000 })
  const calls = (await allCalls(request)).filter((c) => c.method === 'protection.set')
  expect(calls.map((c) => c.via)).toEqual(['shop'])
  expect((calls[0].params as { pump: { prime_sec: number } }).pump.prime_sec).toBe(17)
  await expect(prime).toContainText('17 วินาที')
  // the board's own value moves the screen too
  await mock(request, 'push', { id: A, attributes: { cfg_protection: { config_source: 'stored', limits: { prime_sec: [5, 120], dry_trip_sec: [3, 30], retry_wait_min: [1, 60], max_retries: [0, 5] }, pump: { enabled: true, prime_sec: 25, dry_trip_sec: 10, retry_wait_min: 5, retry_backoff: true, max_retries: 3 } } } })
  await expect(prime).toContainText('25 วินาที')
})

test('O2b measure the water time, then use the suggested value', async ({ page, request }) => {
  await mock(request, 'measure', { id: A, suggested: 12 })
  await signInShop(page)
  await page.goto(`/shop/pond/${A}`)
  await guard(page).getByRole('button', { name: 'วัดเวลาน้ำขึ้นใหม่' }).click()
  await expect(guard(page).getByText(/กำลังวัด/)).toBeVisible({ timeout: 10_000 })
  await expect(guard(page).getByText(/ค่าแนะนำคือ 12 วินาที/)).toBeVisible({ timeout: 15_000 })
  await guard(page).getByRole('button', { name: 'ใช้ค่าแนะนำ' }).click()
  await expect(stepper(guard(page), 'รอน้ำขึ้นหลังเปิดปั๊ม')).toContainText('12 วินาที')
  await guard(page).getByRole('button', { name: 'บันทึก' }).click()
  await expect(page.getByText(SAVED)).toBeVisible({ timeout: 10_000 })
  const calls = await allCalls(request)
  expect(calls.filter((c) => c.method === 'protection.measure.set').map((c) => [c.via, (c.params as { action: string }).action])).toEqual([['shop', 'start']])
  expect(calls.filter((c) => c.method === 'protection.set' && c.via !== 'shop')).toEqual([])
})

test('O2c when the shop path never answers the screen says the result is not known and sends nothing twice', async ({ page, request }) => {
  test.setTimeout(75_000)
  await mock(request, 'shopNoReply', { on: true })
  await signInShop(page)
  await page.goto(`/shop/pond/${A}`)
  const prime = stepper(guard(page), 'รอน้ำขึ้นหลังเปิดปั๊ม')
  await expect(prime).toContainText('15 วินาที')
  await prime.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }).click()
  await guard(page).getByRole('button', { name: 'บันทึก' }).click()
  await expect(guard(page).getByRole('button', { name: 'กำลังส่งถึงบอร์ด…' })).toBeVisible()
  await expect(guard(page).getByRole('alert')).toContainText('ยังไม่รู้ผล', { timeout: 40_000 })
  await expect(guard(page).getByRole('alert')).not.toContainText('ยังไม่ได้บันทึก')
  await expect(guard(page).getByRole('button', { name: 'บันทึก' })).toBeEnabled()
  const writes = (await requestsOf(request)).filter((r) => r.method === 'POST' && /\/ASSET\/.+\/attributes\/SERVER_SCOPE/.test(r.path))
  expect(writes, 'apply_request writes').toHaveLength(1)
  expect((await allCalls(request)).filter((c) => c.method === 'protection.set')).toHaveLength(1)
})

test('O3 the cooling curve gets a point, and the relay polarity in the request is the stored one', async ({ page, request }) => {
  await signInShop(page)
  await page.goto(`/shop/pond/${A}`)
  await expect(cooling(page).locator('.cpts tbody tr')).toHaveCount(3)
  await cooling(page).getByRole('button', { name: 'เพิ่มจุด' }).click()
  await expect(cooling(page).locator('.cpts tbody tr')).toHaveCount(4)
  await cooling(page).getByRole('button', { name: 'บันทึก' }).click()
  await expect(page.getByText(SAVED)).toBeVisible({ timeout: 10_000 })
  const sent = (await allCalls(request)).filter((c) => c.method === 'cooling.config.set')
  expect(sent.map((c) => c.via)).toEqual(['shop'])
  const p = sent[0].params as { points: unknown[]; cooling_relay_polarity: string; mode?: string }
  expect(p.points).toHaveLength(4)
  expect(p.cooling_relay_polarity).toBe('active_low')
  expect(p.mode).not.toBe('test_on')
  await expect(cooling(page).locator('.cpts tbody tr')).toHaveCount(4)
})

test('O4 a customer is added with a pond, sets a password from the mailed link and sees the pond and the shop contact', async ({ page, request }) => {
  test.setTimeout(75_000)
  await mock(request, 'register', { name: 'fp-free1' })
  await signInShop(page)
  await page.goto('/shop/customers')
  await page.getByRole('button', { name: 'เพิ่มลูกค้า' }).click()
  const drawer = page.getByRole('region', { name: 'เพิ่มลูกค้า' })
  await drawer.getByLabel('ชื่อลูกค้าหรือร้าน').fill('คุณมานี')
  await drawer.getByLabel('อีเมล').fill('mani@e2e.test')
  await drawer.getByLabel('เบอร์โทร').fill('0855555555')
  await drawer.getByRole('checkbox', { name: /fp-free1/ }).check()
  await drawer.getByRole('button', { name: SEND }).click()
  await expect(page.getByText('ส่งลิงก์เชิญไปที่ mani@e2e.test แล้ว')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText('รอเปิดลิงก์เชิญ')).toBeVisible()
  const link = await mailedLink(request, 'mani@e2e.test')

  await signOutShop(page)
  await activate(page, link, 'e2e-mani-pass')
  await expect(page).toHaveURL(/\/start$/, { timeout: 15_000 })
  await page.getByRole('button', { name: 'ข้ามไปก่อน' }).click()
  await page.getByRole('button', { name: 'ข้ามไปก่อน' }).click()
  await page.getByRole('button', { name: 'ใช้ช่วงนี้' }).click()
  await page.getByRole('button', { name: 'ไปหน้าบ่อ' }).click()
  await expect(page).toHaveURL(/\/pond\/fp-free1/, { timeout: 15_000 })
  await page.goto('/settings')
  await page.getByRole('button', { name: 'ร้านที่ดูแล' }).click()
  await expect(page).toHaveURL(/\/settings\/fp-free1\/shop$/)
  await expect(page.getByText('ร้านปลาคราฟ')).toBeVisible()
  await expect(page.getByText('0812345678')).toBeVisible()
})

test('O4b with the mail server off the invite gives a link to copy', async ({ page, request }) => {
  await mock(request, 'mailServer', { mode: 'off' })
  await signInShop(page)
  await page.goto('/shop/customers')
  await page.getByRole('button', { name: 'เพิ่มลูกค้า' }).click()
  const drawer = page.getByRole('region', { name: 'เพิ่มลูกค้า' })
  await drawer.getByLabel('ชื่อลูกค้าหรือร้าน').fill('คุณไม่มีเมล')
  await drawer.getByLabel('อีเมล').fill('nomail@e2e.test')
  await drawer.getByRole('button', { name: SEND }).click()
  await expect(drawer.getByText(/ระบบยังส่งอีเมลไม่ได้/)).toBeVisible({ timeout: 10_000 })
  await expect(drawer.getByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี' })).toBeVisible()
  const users = await mockGet<Array<{ email: string; activated: boolean }>>(request, 'users')
  expect(users.find((u) => u.email === 'nomail@e2e.test')?.activated).toBe(false)
  expect(await mockGet<unknown[]>(request, 'mails')).toEqual([])
  await drawer.getByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี' }).click()
  // the link is either copied or, when the browser refuses, shown to copy by hand
  await expect(drawer.getByText('คัดลอกลิงก์แล้ว').or(drawer.getByLabel('ลิงก์เปิดบัญชี'))).toBeVisible()
})

test('O5 a board that registers itself appears in the list, is bound, and the customer sees the pond', async ({ page, request }) => {
  test.setTimeout(90_000)
  await signInShop(page)
  await page.goto('/shop/add')
  await page.getByRole('textbox', { name: 'ชื่อบ่อ', exact: true }).fill('บ่อทดสอบ')
  await page.getByRole('combobox', { name: 'ลูกค้า', exact: true }).selectOption({ label: 'คุณสมชาย' })
  await page.getByRole('button', { name: 'ถัดไป: ผูกบอร์ด' }).click()
  await expect(page.getByText('ยังไม่เห็นบอร์ดใหม่')).toBeVisible({ timeout: 10_000 })
  await mock(request, 'register', { name: 'fp-new5' })
  const radio = page.getByRole('radio', { name: /fp-new5/ })
  await expect(radio).toBeVisible({ timeout: 10_000 })
  await radio.check()
  const list = page.getByRole('list', { name: 'ความคืบหน้าของบอร์ด' })
  await expect(list.locator('li.done')).toHaveCount(3, { timeout: 20_000 })
  await page.getByRole('button', { name: 'ผูกบอร์ดนี้กับ บ่อทดสอบ' }).click()
  await page.getByRole('button', { name: 'ข้ามไปก่อน' }).click()
  await expect(page.getByText('ผูกบอร์ดแล้ว ลูกค้าเห็นบ่อนี้ทันทีที่เข้าสู่ระบบ')).toBeVisible({ timeout: 15_000 })

  const assets = await mockGet<Array<{ id: string; name: string; customerId: string | null }>>(request, 'assets')
  expect(assets.filter((a) => a.name === 'shop-fp-new5')).toHaveLength(1)
  const asset = assets.find((a) => a.name === 'shop-fp-new5')!
  expect(asset.customerId).toBeNull()
  const rels = await mockGet<Array<{ from: { id: string }; to: { id: string } }>>(request, 'relations')
  expect(rels.filter((r) => r.from.id === asset.id)).toHaveLength(1)
  const dev = (await mockGet<Array<{ id: string; label: string; customerId: string }>>(request, 'devices')).find((d) => d.id === 'fp-new5')!
  expect(dev.label).toBe('บ่อทดสอบ')
  expect(dev.customerId).toBeTruthy()

  await page.getByRole('link', { name: 'เปิดหน้าบ่อนี้' }).click()
  await expect(page).toHaveURL(/\/shop\/pond\/fp-new5/)
  await expect(page.getByRole('heading', { name: 'บ่อทดสอบ' })).toBeVisible()
  await forgetSession(page)
  await openLogin(page)
  await submitLogin(page, accounts.customer.email, accounts.customer.password)
  await expect(page).toHaveURL(/\/pond\//, { timeout: 10_000 })
  await page.goto('/pond/fp-new5')
  await expect(page.locator('header.top')).toContainText('บ่อทดสอบ')
})

/** forget the stored session so the next sign-in is a customer's */
async function forgetSession(page: Page) {
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear() })
}

test('O6 two boards are updated: one reaches the new version, the other falls back', async ({ page, request }) => {
  test.setTimeout(90_000)
  await mock(request, 'otaOutcome', { id: 'pond-b', mode: 'rollback' })
  await signInShop(page)
  await page.goto('/shop/firmware')
  await page.getByRole('checkbox', { name: 'เลือก บ่อหน้าบ้าน' }).check()
  await page.getByRole('checkbox', { name: 'เลือก บ่อหลังบ้าน' }).check()
  await page.getByRole('button', { name: 'อัปเดตบอร์ดที่เลือก' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText('ส่งรุ่น 0.6.0 ไปที่ 2 บอร์ด?')
  expect((await mockGet<Array<{ firmwareId: string | null }>>(request, 'devices')).every((d) => d.firmwareId === null), 'nothing sent before the answer').toBe(true)
  await sheet.getByRole('button', { name: 'ส่งรุ่น 0.6.0' }).click()
  await expect(sheet.getByRole('button', { name: 'เสร็จ' })).toBeVisible({ timeout: 10_000 })
  await sheet.getByRole('button', { name: 'เสร็จ' }).click()
  const row = (name: string) => page.locator('table.fw tbody tr', { hasText: name })
  await expect(row('บ่อหน้าบ้าน')).toContainText('อัปเดตแล้ว', { timeout: 40_000 })
  await expect(row('บ่อหลังบ้าน')).toContainText('กลับไปรุ่นเดิม', { timeout: 40_000 })
})

test('O7 shop settings: a new phone reaches every customer, a technician is added and signs in without the settings menu', async ({ page, request }) => {
  test.setTimeout(90_000)
  await signInShop(page)
  await page.goto('/shop/settings')
  await page.getByLabel('เบอร์ช่าง').fill('0899998888')
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click()
  await expect(page.getByText('บันทึกแล้ว ลูกค้าทุกรายเห็นชื่อร้านและเบอร์ใหม่')).toBeVisible({ timeout: 15_000 })
  const customers = await mockGet<Array<{ attrs: Record<string, string> }>>(request, 'customers')
  expect(customers.length).toBeGreaterThan(0)
  // the mock stores digits-only text as a number like CE 4.3.1, so the phone goes as tel: text
  for (const c of customers) expect(c.attrs.shop_phone).toBe('tel:0899998888')
  expect((await mockGet<Record<string, string>>(request, 'tenant')).shop_phone).toBe('tel:0899998888')
  await page.reload()
  await expect(page.getByLabel('เบอร์ช่าง')).toHaveValue('0899998888')

  await page.getByRole('button', { name: 'เพิ่มช่าง' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('ชื่อช่าง').fill('ช่างใหม่')
  await sheet.getByLabel('อีเมล').fill('tech2@e2e.test')
  await sheet.getByRole('button', { name: SEND }).click()
  await expect(page.getByText('ส่งลิงก์เชิญไปที่ tech2@e2e.test แล้ว')).toBeVisible({ timeout: 10_000 })
  const link = await mailedLink(request, 'tech2@e2e.test')
  await signOutShop(page)
  await activate(page, link, 'e2e-tech2-pass')
  await expect(page).toHaveURL(/\/shop$/, { timeout: 15_000 })
  await expect(page.getByRole('link', { name: 'อัปเดตบอร์ด' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'ตั้งค่าร้าน' })).toHaveCount(0)
  await page.goto('/shop/settings')
  await expect(page).toHaveURL(/\/shop$/)
  await expect(page.getByRole('heading', { name: 'ภาพรวมทุกบ่อ' })).toBeVisible()
})

test('O7b a technician has no shop settings menu, is sent back from its address, and can still change the guard', async ({ page, request }) => {
  await signInShop(page, accounts.technician)
  await expect(page.getByRole('link', { name: 'ตั้งค่าร้าน' })).toHaveCount(0)
  await page.goto('/shop/settings')
  await expect(page).toHaveURL(/\/shop$/)
  await page.goto(`/shop/pond/${A}`)
  const prime = stepper(guard(page), 'รอน้ำขึ้นหลังเปิดปั๊ม')
  await prime.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }).click()
  await guard(page).getByRole('button', { name: 'บันทึก' }).click()
  await expect(page.getByText(SAVED)).toBeVisible({ timeout: 10_000 })
  expect((await allCalls(request)).filter((c) => c.method === 'protection.set').map((c) => c.via)).toEqual(['shop'])
})

test('O8 a customer cannot open the shop screens and the server never sees them ask for shop data', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  for (const route of ['/shop', `/shop/pond/${A}`, '/shop/settings']) {
    await page.goto(route)
    await expect(page, route).toHaveURL(/\/pond(\/|$)/, { timeout: 10_000 })
    await expect(mainOf(page)).toBeVisible()
  }
  const asked = (await requestsOf(request))
    .filter((r) => r.authority === 'CUSTOMER_USER')
    .filter((r) => /\/api\/(tenant\/assets|asset|assets|assetProfiles|customers|users|relation|tenant\/deviceInfos|device\/|otaPackages)|\/(ASSET|TENANT)\//.test(r.path))
  expect(asked).toEqual([])
})
