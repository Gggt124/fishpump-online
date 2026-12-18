// Phase 5 Shop App (<ShopF>) E2E specs against mock-tb across phone (390x844), narrow (768x1024), and desk (1440x900).
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import {
  accounts, allCalls, mainOf, mock, mockGet, openLogin, requestsOf, resetMock, seedShop, signInAny, signInShop, submitLogin, tabOf, watchErrors,
} from './helpers'

test.use({ viewport: { width: 1440, height: 900 } })

const SAVED = 'บอร์ดใช้ค่าใหม่แล้ว'
const A = 'pond-a'
const SEND = 'ส่งลิงก์เชิญทางอีเมล'
const SAVE_BOARD = 'บันทึกลงบอร์ด'

const stepper = (scope: Page | ReturnType<Page['getByRole']>, label: string) =>
  scope.getByRole('group', { name: label, exact: true })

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
  await page.goto('/shop/settings')
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'ออกจากระบบ' }).click()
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

async function forgetSession(page: Page) {
  await page.evaluate(() => {
    localStorage.clear()
    sessionStorage.clear()
  })
}

test('O1 owner lands on /shop, locked pond first, filter tiles & customer search work across desk, narrow, and phone 390x844', async ({ page, request }) => {
  await mock(request, 'addCustomer', { title: 'คุณวิไล', devices: ['pond-b'] })
  await mock(request, 'device', { id: 'pond-b', telemetry: { dry_run_state: 'locked', dry_run_trips: 3, flow_on: false, relay1_on: false } })
  await signInShop(page)

  // Desk 1440x900: DataTable grid, locked pond sorted first
  const grid = page.getByRole('grid', { name: 'ทุกบ่อ' })
  await expect(grid).toBeVisible()
  const rows = grid.locator('[role="row"].act')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('บ่อหลังบ้าน')
  await expect(rows.first()).toContainText('คุณวิไล')

  // FilterTile toggle
  const filterGroup = page.getByRole('group', { name: 'กรองตามสถานะ' })
  await filterGroup.getByRole('button', { name: /อันตราย 1 บ่อ/ }).click()
  await expect(page.getByRole('grid', { name: 'อันตราย' }).locator('[role="row"].act')).toHaveCount(1)
  await filterGroup.getByRole('button', { name: /อันตราย 1 บ่อ/ }).click()
  await expect(grid.locator('[role="row"].act')).toHaveCount(2)

  // TopBar global search finds pond by customer name
  const topSearch = page.getByRole('searchbox', { name: 'ค้นหา' })
  await topSearch.fill('สมชาย')
  const results = page.getByRole('list', { name: 'ผลค้นหา' })
  await expect(results).toContainText('บ่อหน้าบ้าน')
  await expect(results).toContainText('คุณสมชาย')
  await topSearch.fill('วิไล')
  await expect(results).toContainText('บ่อหลังบ้าน')
  await topSearch.fill('ไม่มีคนนี้')
  await expect(results).toContainText('ไม่พบ')
  await page.getByRole('button', { name: 'ล้างคำค้น' }).click()

  // Narrow 768x1024: DataTable hides hideNarrow columns
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect(page.locator('.f[data-layout="narrow"]')).toBeVisible()
  await expect(grid.getByRole('columnheader', { name: 'ติดต่อล่าสุด' })).toBeHidden()
  await expect(grid.getByRole('columnheader', { name: 'รุ่นบอร์ด' })).toBeHidden()

  // Phone 390x844: BottomNav + compact ListRow + in-page SearchField
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.f[data-layout="phone"]')).toBeVisible()
  await expect(page.locator('nav.nav')).toBeVisible()
  await expect(tabOf(page, 'บ่อ')).toBeVisible()
  await expect(tabOf(page, 'ลูกค้า')).toBeVisible()
  await expect(tabOf(page, 'แจ้งเตือน')).toBeVisible()
  await expect(tabOf(page, 'ร้าน')).toBeVisible()
  await expect(page.locator('.sb')).toHaveCount(0)

  const phoneRows = page.locator('section[aria-label="ต้องดูก่อน"] .lst .row')
  await expect(phoneRows.first()).toContainText('บ่อหลังบ้าน')
  await expect(phoneRows.first()).toContainText('คุณวิไล')

  const phoneSearch = page.getByRole('searchbox', { name: /ค้นหาบ่อ/ })
  await phoneSearch.fill('สมชาย')
  await expect(page.locator('.lst .row')).toHaveCount(1)
  await expect(page.locator('.lst .row')).toContainText('บ่อหน้าบ้าน')
  await phoneSearch.fill('วิไล')
  await expect(page.locator('.lst .row')).toHaveCount(1)
  await expect(page.locator('.lst .row')).toContainText('บ่อหลังบ้าน')
  await phoneSearch.fill('ไม่มีคนนี้')
  await expect(page.getByText('ไม่พบบ่อที่ค้นหา')).toBeVisible()
})

test('O2 guard is saved through the shop path only, and the screen shows the board\'s new value', async ({ page, request }) => {
  await signInShop(page)
  await page.goto(`/shop/pond/${A}`)
  await page.getByRole('tab', { name: 'ตั้งค่าช่าง' }).click()
  await page.getByRole('button', { name: /กันปั๊มเดินแห้ง/ }).click()

  const drawer = page.getByRole('dialog', { name: 'กันปั๊มเดินแห้ง' })
  await expect(drawer).toBeVisible()
  const prime = stepper(drawer, 'รอน้ำขึ้นหลังเปิดปั๊ม')
  await expect(prime).toContainText('15 วินาที')
  await prime.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }).click()
  await prime.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }).click()
  await expect(prime).toContainText('17 วินาที')
  await drawer.getByRole('button', { name: SAVE_BOARD }).click()
  await expect(page.getByText(SAVED)).toBeVisible({ timeout: 10_000 })

  const calls = (await allCalls(request)).filter((c) => c.method === 'protection.set')
  expect(calls.map((c) => c.via)).toEqual(['shop'])
  expect((calls[0].params as { pump: { prime_sec: number } }).pump.prime_sec).toBe(17)
  await expect(prime).toContainText('17 วินาที')

  await mock(request, 'push', {
    id: A,
    attributes: {
      cfg_protection: {
        config_source: 'stored',
        limits: { prime_sec: [5, 120], dry_trip_sec: [3, 30], retry_wait_min: [1, 60], max_retries: [0, 5] },
        pump: { enabled: true, prime_sec: 25, dry_trip_sec: 10, retry_wait_min: 5, retry_backoff: true, max_retries: 3 },
      },
    },
  })
  await expect(prime).toContainText('25 วินาที')
})

test('O2b measure the water time, then use the suggested value', async ({ page, request }) => {
  await mock(request, 'measure', { id: A, suggested: 12 })
  await signInShop(page)
  await page.goto(`/shop/pond/${A}/guard`)

  const drawer = page.getByRole('dialog', { name: 'กันปั๊มเดินแห้ง' })
  const meas = drawer.getByRole('group', { name: 'วัดเวลาน้ำขึ้นจริง' })
  await meas.getByRole('button', { name: 'เริ่มวัด' }).click()
  await expect(meas.getByText(/กำลังวัด/)).toBeVisible({ timeout: 10_000 })
  await expect(meas.getByText(/ค่าแนะนำคือ 12 วินาที/)).toBeVisible({ timeout: 15_000 })
  await meas.getByRole('button', { name: 'ใช้ค่าแนะนำ' }).click()
  await expect(stepper(drawer, 'รอน้ำขึ้นหลังเปิดปั๊ม')).toContainText('12 วินาที')

  await drawer.getByRole('button', { name: SAVE_BOARD }).click()
  await expect(page.getByText(SAVED)).toBeVisible({ timeout: 10_000 })
  const calls = await allCalls(request)
  expect(calls.filter((c) => c.method === 'protection.measure.set').map((c) => [c.via, (c.params as { action: string }).action])).toEqual([['shop', 'start']])
  expect(calls.filter((c) => c.method === 'protection.set' && c.via !== 'shop')).toEqual([])
})

test('O2c when the shop path never answers the screen says the result is not known and sends nothing twice', async ({ page, request }) => {
  test.setTimeout(75_000)
  await mock(request, 'shopNoReply', { on: true })
  await signInShop(page)
  await page.goto(`/shop/pond/${A}/guard`)

  const drawer = page.getByRole('dialog', { name: 'กันปั๊มเดินแห้ง' })
  await expect(drawer).toBeVisible({ timeout: 10_000 })
  const prime = stepper(drawer, 'รอน้ำขึ้นหลังเปิดปั๊ม')
  await expect(prime).toContainText('15 วินาที', { timeout: 10_000 })
  await prime.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }).click()
  await drawer.getByRole('button', { name: SAVE_BOARD }).click()
  await expect(drawer.getByRole('button', { name: 'กำลังส่งไปที่บอร์ด…' })).toBeVisible()
  await expect(drawer.getByRole('alert')).toContainText('ยังไม่รู้ผล', { timeout: 40_000 })
  await expect(drawer.getByRole('alert')).not.toContainText('ยังไม่ได้บันทึก')
  await expect(drawer.getByRole('button', { name: SAVE_BOARD })).toBeEnabled()

  const writes = (await requestsOf(request)).filter((r) => r.method === 'POST' && /\/ASSET\/.+\/attributes\/SERVER_SCOPE/.test(r.path))
  expect(writes, 'apply_request writes').toHaveLength(1)
  expect((await allCalls(request)).filter((c) => c.method === 'protection.set')).toHaveLength(1)
})

test('O3 cooling curve add point preserves active_low polarity, shop rules CRUD (1000+), and read-only ?preview=1', async ({ page, request }) => {
  await signInShop(page)

  // Cooling curve
  await page.goto(`/shop/pond/${A}/cooling`)
  const coolDrawer = page.getByRole('dialog', { name: 'กราฟความเย็น' })
  await expect(coolDrawer.getByRole('img')).toBeVisible()
  await expect(coolDrawer.locator('.shop-cpt')).toHaveCount(3)
  await coolDrawer.getByRole('button', { name: 'เพิ่มจุด' }).click()
  await expect(coolDrawer.locator('.shop-cpt')).toHaveCount(4)
  await coolDrawer.getByRole('button', { name: SAVE_BOARD }).click()
  await expect(page.getByText(SAVED)).toBeVisible({ timeout: 10_000 })

  const sent = (await allCalls(request)).filter((c) => c.method === 'cooling.config.set')
  expect(sent.map((c) => c.via)).toEqual(['shop'])
  const p = sent[0].params as { points: unknown[]; cooling_relay_polarity: string; mode?: string }
  expect(p.points).toHaveLength(4)
  expect(p.cooling_relay_polarity).toBe('active_low')
  expect(p.mode).not.toBe('test_on')
  await expect(coolDrawer.locator('.shop-cpt')).toHaveCount(4)

  // Shop rules CRUD (id 1000..64999)
  await page.goto(`/shop/pond/${A}/rules`)
  const rulesDrawer = page.getByRole('dialog', { name: 'กฎจากร้าน' })
  await rulesDrawer.getByRole('button', { name: 'เพิ่มกฎ' }).click()
  const editDrawer = page.getByRole('dialog', { name: 'เพิ่มกฎจากร้าน' })
  await editDrawer.getByLabel('ชื่อกฎ').fill('ไฟตกบ่อหน้า')
  await editDrawer.getByRole('button', { name: SAVE_BOARD }).click()
  await expect(page.getByText('เพิ่มกฎแล้ว')).toBeVisible({ timeout: 10_000 })

  const setRuleCalls = (await allCalls(request)).filter((c) => c.method === 'alarms.rules.set')
  expect(setRuleCalls).toHaveLength(1)
  const createdId = (setRuleCalls[0].params as { id?: number }).id
  expect(createdId).toBeGreaterThanOrEqual(1000)
  expect(createdId).toBeLessThanOrEqual(64999)

  // Delete shop rule
  await page.getByRole('dialog', { name: 'กฎจากร้าน' }).getByRole('button', { name: /ไฟตกบ่อหน้า/ }).click()
  const ruleEdit = page.getByRole('dialog', { name: 'ไฟตกบ่อหน้า' })
  await ruleEdit.getByRole('button', { name: 'ลบกฎนี้' }).click()
  await page.getByRole('dialog', { name: 'ลบกฎนี้ไหม?' }).getByRole('button', { name: 'ลบกฎ' }).click()
  await expect(page.getByText('ลบกฎแล้ว')).toBeVisible({ timeout: 10_000 })
  const delCalls = (await allCalls(request)).filter((c) => c.method === 'alarms.rules.delete')
  expect(delCalls).toHaveLength(1)
  expect((delCalls[0].params as { id?: number }).id).toBe(createdId)

  // Read-only customer preview (/pond/:id?preview=1)
  await page.goto(`/shop/pond/${A}`)
  await page.getByRole('link', { name: 'ดูแบบที่ลูกค้าเห็น' }).click()
  await expect(page).toHaveURL(new RegExp(`/pond/${A}\\?preview=1$`))
  await expect(page.getByText(/กำลังดูหน้าบ่อแบบที่ลูกค้าเห็น/)).toBeVisible()
  const pumpBtn = page.getByRole('button', { name: /^ปั๊มน้ำ (ทำงานอยู่|หยุดอยู่|สั่งไม่ได้|ถูกล็อก)|กำลังส่งคำสั่งปั๊มน้ำ/ })
  await expect(pumpBtn).toBeDisabled()
  await page.getByRole('button', { name: /กลับหน้าบ่อร้าน/ }).click()
  await expect(page).toHaveURL(new RegExp(`/shop/pond/${A}$`))
})

test('O4 customer added with pond, family invited, customer activates and sees pond & shop info', async ({ page, request }) => {
  test.setTimeout(75_000)
  await mock(request, 'register', { name: 'fp-free1' })
  await signInShop(page)
  await page.goto('/shop/customers')

  await page.getByRole('button', { name: 'เพิ่มลูกค้า' }).click()
  const drawer = page.getByRole('dialog', { name: 'เพิ่มลูกค้า' })
  await drawer.getByLabel('ชื่อลูกค้าหรือร้าน').fill('คุณมานี')
  await drawer.getByLabel('อีเมล').fill('mani@e2e.test')
  await drawer.getByLabel('เบอร์โทร').fill('0855555555')
  await drawer.getByRole('checkbox', { name: /fp-free1/ }).check()
  await drawer.getByRole('button', { name: SEND }).click()
  await expect(page.getByText('ส่งลิงก์เชิญไปที่ mani@e2e.test แล้ว')).toBeVisible({ timeout: 10_000 })

  // Select คุณมานี -> inspect detail & invite family
  await page.getByRole('grid', { name: 'รายชื่อลูกค้า' }).getByText('คุณมานี').click()
  const insp = page.getByRole('complementary', { name: 'คุณมานี' })
  await expect(insp.getByText('รอเปิดลิงก์เชิญ', { exact: true })).toBeVisible()
  await insp.getByRole('button', { name: 'เชิญคนเพิ่ม' }).click()

  const famDrawer = page.getByRole('dialog', { name: 'เชิญคนเพิ่ม' })
  await famDrawer.getByLabel('ชื่อ').fill('สมหญิง')
  await famDrawer.getByLabel('อีเมล').fill('somying@e2e.test')
  await famDrawer.getByRole('button', { name: SEND }).click()
  await expect(page.getByText('ส่งลิงก์เชิญไปที่ somying@e2e.test แล้ว')).toBeVisible({ timeout: 10_000 })
  await expect(insp.getByText('สมหญิง')).toBeVisible()
  await expect(insp.getByText(/คนในบ้าน · รอเปิดลิงก์เชิญ/)).toBeVisible()

  const users = await mockGet<Array<{ email: string; role?: string | null; additionalInfo?: { fishpump_role?: string } }>>(request, 'users')
  const famUser = users.find((u) => u.email === 'somying@e2e.test')
  expect(famUser?.additionalInfo?.fishpump_role ?? famUser?.role).toBe('family')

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
  await page.getByRole('navigation', { name: 'หมวดตั้งค่า' }).getByRole('button', { name: /ช่องทางติดต่อ/ }).click()
  await expect(page).toHaveURL(/\/settings\/fp-free1\/shop$/)
  await expect(page.getByText('ร้านปลาคราฟ')).toBeVisible()
  await expect(page.getByText('0812345678')).toBeVisible()
})

test('O4b with mail server off the invite gives a LAN-safe copy button without displaying raw URL', async ({ page, request }) => {
  await mock(request, 'mailServer', { mode: 'off' })
  await signInShop(page)
  await page.goto('/shop/customers')
  await page.getByRole('button', { name: 'เพิ่มลูกค้า' }).click()
  const drawer = page.getByRole('dialog', { name: 'เพิ่มลูกค้า' })
  await drawer.getByLabel('ชื่อลูกค้าหรือร้าน').fill('คุณไม่มีเมล')
  await drawer.getByLabel('อีเมล').fill('nomail@e2e.test')
  await drawer.getByRole('button', { name: SEND }).click()
  await expect(drawer.getByText(/ระบบยังส่งอีเมลไม่ได้/)).toBeVisible({ timeout: 10_000 })
  await expect(drawer.getByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี' })).toBeVisible()
  await expect(drawer).not.toContainText(/createPassword|http:\/\/|https:\/\//)

  const users = await mockGet<Array<{ email: string; activated: boolean }>>(request, 'users')
  expect(users.find((u) => u.email === 'nomail@e2e.test')?.activated).toBe(false)
  expect(await mockGet<unknown[]>(request, 'mails')).toEqual([])

  await drawer.getByRole('button', { name: 'คัดลอกลิงก์เปิดบัญชี' }).click()
  await expect(drawer.getByText('คัดลอกลิงก์แล้ว').or(drawer.getByText(/คัดลอกไม่สำเร็จ/))).toBeVisible()
})

test('O5 4-step /shop/add wizard registers board, binds it, and customer sees pond immediately', async ({ page, request }) => {
  test.setTimeout(90_000)
  await signInShop(page)
  await page.goto('/shop/add')
  await page.getByRole('textbox', { name: 'ชื่อบ่อ', exact: true }).fill('บ่อทดสอบ')
  await page.getByRole('radiogroup', { name: 'ลูกค้า' }).getByRole('radio', { name: /คุณสมชาย/ }).click()
  await page.getByRole('button', { name: 'ถัดไป: ผูกบอร์ด' }).click()

  await expect(page.getByText('ยังไม่เห็นบอร์ดใหม่')).toBeVisible({ timeout: 10_000 })
  await mock(request, 'register', { name: 'fp-new5' })
  const radio = page.getByRole('radio', { name: /fp-new5/ })
  await expect(radio).toBeVisible({ timeout: 10_000 })
  await radio.click()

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
  await expect(page.getByRole('heading', { name: 'บ่อทดสอบ', level: 1 })).toBeVisible()

  await forgetSession(page)
  await openLogin(page)
  await submitLogin(page, accounts.customer.email, accounts.customer.password)
  await expect(page).toHaveURL(/\/pond\//, { timeout: 10_000 })
  await page.goto('/pond/fp-new5')
  await expect(page.locator('header.top')).toContainText('บ่อทดสอบ')
})

test('O6 batch OTA updater: one reaches new version, the other rolls back cleanly', async ({ page, request }) => {
  test.setTimeout(90_000)
  await mock(request, 'otaOutcome', { id: 'pond-b', mode: 'rollback' })
  await signInShop(page)
  await page.goto('/shop/settings/firmware')

  await page.getByRole('checkbox', { name: 'บ่อหน้าบ้าน' }).check()
  await page.getByRole('checkbox', { name: 'บ่อหลังบ้าน' }).check()
  await page.getByRole('button', { name: 'อัปเดต 2 บอร์ดที่เลือก' }).click()

  const dlg = page.getByRole('dialog', { name: 'อัปเดต 2 บอร์ดเป็นรุ่น 0.6.0?' })
  await expect(dlg).toBeVisible()
  expect((await mockGet<Array<{ firmwareId: string | null }>>(request, 'devices')).every((d) => d.firmwareId === null), 'nothing sent before confirmation').toBe(true)
  await dlg.getByRole('button', { name: 'ส่งอัปเดต' }).click()
  await expect(page.getByText('ส่งงานอัปเดตแล้ว')).toBeVisible({ timeout: 10_000 })

  const row = (name: string) => page.locator('.shop-fw-row', { hasText: name })
  await expect(row('บ่อหน้าบ้าน')).toContainText('อัปเดตแล้ว', { timeout: 40_000 })
  await expect(row('บ่อหลังบ้าน')).toContainText('กลับไปรุ่นเดิม', { timeout: 40_000 })
})

test('O7 shop info (hours, afterHours, phone) syncs to customers, and added technician sees owner-only locks', async ({ page, request }) => {
  test.setTimeout(90_000)
  await signInShop(page)
  await page.goto('/shop/settings/info')

  await page.getByLabel('เบอร์ร้าน').fill('0899998888')
  await page.getByLabel('เวลาเปิดร้าน').fill('08:00–19:00')
  await page.getByLabel('เรื่องอันตรายนอกเวลา').fill('โทรด่วน 24 ชม.')
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click()
  await expect(page.getByText('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่')).toBeVisible({ timeout: 15_000 })

  const customers = await mockGet<Array<{ attrs: Record<string, unknown> }>>(request, 'customers')
  expect(customers.length).toBeGreaterThan(0)
  for (const c of customers) {
    expect(c.attrs.shop_phone).toBe('tel:0899998888')
    expect(c.attrs.shop_info).toMatchObject({ hours: '08:00–19:00', after_hours: 'โทรด่วน 24 ชม.' })
  }
  expect((await mockGet<Record<string, string>>(request, 'tenant')).shop_phone).toBe('tel:0899998888')

  await page.reload()
  await expect(page.getByLabel('เบอร์ร้าน')).toHaveValue('0899998888')
  await expect(page.getByLabel('เวลาเปิดร้าน')).toHaveValue('08:00–19:00')
  await expect(page.getByLabel('เรื่องอันตรายนอกเวลา')).toHaveValue('โทรด่วน 24 ชม.')

  await page.goto('/shop/settings/techs')
  await page.getByRole('button', { name: 'เพิ่มช่าง' }).click()
  const dlg = page.getByRole('dialog', { name: 'เพิ่มช่าง' })
  await dlg.getByLabel('ชื่อช่าง').fill('ช่างใหม่')
  await dlg.getByLabel('อีเมล').fill('tech2@e2e.test')
  await dlg.getByRole('button', { name: SEND }).click()
  await expect(page.getByText('ส่งลิงก์เชิญไปที่ tech2@e2e.test แล้ว')).toBeVisible({ timeout: 10_000 })

  const link = await mailedLink(request, 'tech2@e2e.test')
  await signOutShop(page)
  await activate(page, link, 'e2e-tech2-pass')
  await expect(page).toHaveURL(/\/shop$/, { timeout: 15_000 })

  // Technician sees lock on owner-only settings items and toast on tap
  await page.goto('/shop/settings')
  const techsItem = page.getByRole('button', { name: /ช่างในร้าน.*เฉพาะเจ้าของร้าน/ })
  const infoItem = page.getByRole('button', { name: /ข้อมูลร้าน.*เฉพาะเจ้าของร้าน/ })
  await expect(techsItem).toBeVisible()
  await expect(infoItem).toBeVisible()
  await techsItem.click()
  await expect(page.getByText('เฉพาะเจ้าของร้าน').first()).toBeVisible()
  await expect(page).toHaveURL(/\/shop\/settings$/)

  // Direct deep-link redirects to /shop
  for (const r of ['/shop/settings/techs', '/shop/settings/info']) {
    await page.goto(r)
    await expect(page).toHaveURL(/\/shop$/)
  }
})

test('O7b technician is redirected from owner-only routes and can still change the guard', async ({ page, request }) => {
  await signInShop(page, accounts.technician)
  await page.goto('/shop/settings/techs')
  await expect(page).toHaveURL(/\/shop$/)
  await page.goto('/shop/settings/info')
  await expect(page).toHaveURL(/\/shop$/)

  await page.goto(`/shop/pond/${A}/guard`)
  const drawer = page.getByRole('dialog', { name: 'กันปั๊มเดินแห้ง' })
  const prime = stepper(drawer, 'รอน้ำขึ้นหลังเปิดปั๊ม')
  await prime.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }).click()
  await drawer.getByRole('button', { name: SAVE_BOARD }).click()
  await expect(page.getByText(SAVED)).toBeVisible({ timeout: 10_000 })
  expect((await allCalls(request)).filter((c) => c.method === 'protection.set').map((c) => c.via)).toEqual(['shop'])
})

test('O8 customer cannot open /shop* screens and the server sees zero shop API calls', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  for (const route of ['/shop', `/shop/pond/${A}`, '/shop/settings', '/shop/customers', '/shop/alerts']) {
    await page.goto(route)
    await expect(page, route).toHaveURL(/\/pond(\/|$)/, { timeout: 10_000 })
    await expect(mainOf(page)).toBeVisible()
  }
  const asked = (await requestsOf(request))
    .filter((r) => r.authority === 'CUSTOMER_USER')
    .filter((r) => /\/api\/(tenant\/assets|asset|assets|assetProfiles|customers|users|relation|tenant\/deviceInfos|device\/|otaPackages)|\/(ASSET|TENANT)\//.test(r.path))
  expect(asked).toEqual([])
})

test('shop_ack: owner acks alarm on /shop/alerts via POST /api/alarm while customer alarm remains active and unacked', async ({ page, request }) => {
  await mock(request, 'device', {
    id: A,
    alarms: [
      { id: 'al-shop-1', type: 'rule_2', severity: 'CRITICAL', startTs: Date.now() - 180_000, details: { name: 'น้ำร้อน', rule_id: 2, signal: 'pt100_temp_c', value: 31.2 } },
    ],
  })
  await signInShop(page)
  await page.goto('/shop/alerts')

  const grid = page.getByRole('grid', { name: 'เรื่องแจ้ง' })
  await expect(grid).toContainText('ยังไม่มีใครรับทราบ · 1')
  const insp = page.getByRole('complementary', { name: 'น้ำร้อน' })
  await expect(insp).toBeVisible()
  await expect(insp).toContainText('ยังไม่มีใครรับทราบ')

  await insp.getByRole('button', { name: 'รับทราบ' }).click()
  await expect(insp.getByText('ร้านรับทราบแล้ว ลูกค้ายังเห็นเรื่องนี้เป็นเรื่องใหม่จนกว่าจะกดเอง')).toBeVisible({ timeout: 10_000 })
  await expect(grid).toContainText('ร้านรับทราบแล้ว')

  // Verify POST /api/alarm wrote details.shop_ack and did NOT touch customer ack
  const alarmPosts = (await requestsOf(request)).filter((r) => r.method === 'POST' && r.path === '/api/alarm')
  expect(alarmPosts).toHaveLength(1)

  // Customer still sees the alarm as unacked in /alerts
  await forgetSession(page)
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')
  await expect(page.getByRole('grid', { name: 'เรื่องแจ้ง' })).toContainText('ยังไม่รับทราบ')
  await expect(page.getByRole('grid', { name: 'เรื่องแจ้ง' })).toContainText('น้ำร้อน')
  await expect(page.getByRole('button', { name: 'แจ้งเตือน 1 เรื่องใหม่' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'เมนู' }).getByRole('button', { name: 'แจ้งเตือน 1' })).toBeVisible()
})

test('O4c shop edits/deletes customer, adds/unassigns ponds, and changes pond access from /shop/pond/:id', async ({ page, request }) => {
  await mock(request, 'register', { name: 'fp-free1' })
  await signInShop(page)
  await page.goto('/shop/customers')

  // Create empty customer without ponds first
  await page.getByRole('button', { name: 'เพิ่มลูกค้า' }).click()
  const addDrawer = page.getByRole('dialog', { name: 'เพิ่มลูกค้า' })
  await addDrawer.getByLabel('ชื่อลูกค้าหรือร้าน').fill('คุณเอก')
  await addDrawer.getByLabel('อีเมล').fill('ek@e2e.test')
  await addDrawer.getByRole('button', { name: SEND }).click()
  await expect(page.getByText('ส่งลิงก์เชิญไปที่ ek@e2e.test แล้ว')).toBeVisible({ timeout: 10_000 })

  await page.getByRole('grid', { name: 'รายชื่อลูกค้า' }).getByText('คุณเอก').click()
  const insp = page.getByRole('complementary', { name: 'คุณเอก' })

  // Edit customer title
  await insp.getByRole('button', { name: 'แก้ไข' }).click()
  const editDrawer = page.getByRole('dialog', { name: 'แก้ไขข้อมูลลูกค้า' })
  await editDrawer.getByLabel('ชื่อลูกค้าหรือร้าน').fill('คุณเอก ฟาร์ม')
  await editDrawer.getByRole('button', { name: 'บันทึกข้อมูลลูกค้า' }).click()
  const inspRenamed = page.getByRole('complementary', { name: 'คุณเอก ฟาร์ม' })
  await expect(inspRenamed).toBeVisible({ timeout: 10_000 })

  // Add free pond fp-free1 to คุณเอก ฟาร์ม (only free ponds shown; never other customers' ponds)
  await inspRenamed.getByRole('button', { name: 'เพิ่มบ่อ' }).click()
  const pondDrawer = page.getByRole('dialog', { name: 'เพิ่มบ่อให้ คุณเอก ฟาร์ม' })
  await expect(pondDrawer.getByText(/ย้ายบ่อจากลูกค้ารายอื่น/)).toHaveCount(0)
  await expect(pondDrawer.getByRole('checkbox', { name: /บ่อหน้าบ้าน/ })).toHaveCount(0)
  await pondDrawer.getByRole('checkbox', { name: /fp-free1/ }).check()
  await pondDrawer.getByRole('button', { name: 'บันทึก (1 บ่อ)' }).click()
  await expect(inspRenamed.getByText('บ่อของลูกค้า · 1')).toBeVisible({ timeout: 10_000 })

  // Open pond page and unassign via PondAccessOverlay
  await inspRenamed.getByRole('button', { name: /^fp-free1/ }).click()
  await expect(page).toHaveURL(/\/shop\/pond\/fp-free1/)
  await page.getByRole('button', { name: 'จัดการสิทธิ์' }).click()
  const accessDrawer = page.getByRole('dialog', { name: /สิทธิ์เข้าถึงบ่อ/ })
  await accessDrawer.getByRole('radio', { name: /ไม่มีลูกค้า/ }).click()
  await accessDrawer.getByRole('button', { name: 'บันทึกสิทธิ์' }).click()
  await page.getByRole('dialog', { name: /ถอดบ่อ/ }).getByRole('button', { name: 'ยืนยันถอดบ่อ' }).click()
  await expect(page.getByText('ยังไม่มีลูกค้า', { exact: true })).toBeVisible({ timeout: 10_000 })

  // Back to customers: re-add fp-free1, unassign from customer page with red danger dialog, then delete zero-pond คุณเอก ฟาร์ม
  await page.goto('/shop/customers')
  await page.getByRole('grid', { name: 'รายชื่อลูกค้า' }).getByText('คุณเอก ฟาร์ม').click()
  const inspBack = page.getByRole('complementary', { name: 'คุณเอก ฟาร์ม' })
  await inspBack.getByRole('button', { name: 'เพิ่มบ่อ' }).click()
  const reAddDrawer = page.getByRole('dialog', { name: 'เพิ่มบ่อให้ คุณเอก ฟาร์ม' })
  await reAddDrawer.getByRole('checkbox', { name: /fp-free1/ }).check()
  await reAddDrawer.getByRole('button', { name: 'บันทึก (1 บ่อ)' }).click()
  await expect(inspBack.getByText('บ่อของลูกค้า · 1')).toBeVisible({ timeout: 10_000 })
  await inspBack.getByRole('button', { name: 'ถอดบ่อ fp-free1' }).click()
  const unassignCustDlg = page.getByRole('dialog', { name: /ถอดบ่อ fp-free1 ออกจาก คุณเอก ฟาร์ม/ })
  await expect(unassignCustDlg.getByText(/จะถูกตัดสิทธิ์/)).toBeVisible()
  await expect(unassignCustDlg.getByRole('button', { name: 'ยืนยันถอดบ่อ' })).toHaveClass(/btnr/)
  await unassignCustDlg.getByRole('button', { name: 'ยืนยันถอดบ่อ' }).click()
  await expect(inspBack.getByText('บ่อของลูกค้า · 0')).toBeVisible({ timeout: 10_000 })

  await inspBack.getByRole('button', { name: 'ลบลูกค้า' }).click()
  await page.getByRole('dialog', { name: 'ลบลูกค้า คุณเอก ฟาร์ม?' }).getByRole('button', { name: 'ลบลูกค้า' }).click()
  await expect(page.getByRole('grid', { name: 'รายชื่อลูกค้า' })).not.toContainText('คุณเอก ฟาร์ม', { timeout: 10_000 })
})
