// Settings (F phase 4): hub, board settings, people, shop info, phone, display, password, unit price, and desktop SettingsLayout.
import { expect, test, type Page } from '@playwright/test'
import { accounts, callsOf, mock, mockGet, openLogin, resetMock, seedBoard, signIn, signInAny, submitLogin, tabOf, watchErrors } from './helpers'

const A = 'pond-a'
const SAVED = 'บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว'
const NO_BOARD = 'ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'
// the Wi-Fi screen writes "Wi-Fi" with a non-breaking hyphen
const SCAN = 'ค้นหา Wi‑Fi'
const TRY = 'ต่อ Wi‑Fi นี้'
const WIFI_PASSWORD = 'รหัส Wi‑Fi'
const TEST_WIFI_PASSWORD = 'test-wifi-pass-1'

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  await seedBoard(request)
  await page.setViewportSize({ width: 390, height: 844 })
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'uncaught page errors').toEqual([])
})

const saveBoard = (page: Page) => page.getByRole('button', { name: 'บันทึกลงบอร์ด', exact: true })
const methodCalls = async (request: Parameters<typeof callsOf>[0], method: string) => (await callsOf(request)).filter((c) => c.method === method)

test('S0 the settings home tells what the board has now and every row opens its screen', async ({ page }) => {
  await signInAny(page, accounts.customer)
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'ตั้งค่า', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: /ช่วงปกติของน้ำ/ })).toContainText('24–28° · pH 7.0–8.2')
  await expect(page.getByRole('button', { name: /ตั้งเวลาปั๊ม/ })).toContainText('เปิด 30 นาที · พัก 30 นาที')
  await expect(page.getByRole('button', { name: /ตั้งเวลาล้างกรอง/ })).toContainText('ล้าง 2 นาที')
  await expect(page.getByRole('button', { name: /กันปั๊มเดินแห้ง/ })).toContainText('เปิดอยู่')
  await expect(page.getByRole('button', { name: /Wi‑Fi ของบอร์ด/ })).toContainText('Home-Net')
  await expect(page.getByRole('button', { name: /ช่องทางติดต่อ/ })).toContainText('ร้านปลาคราฟ')
  await expect(page.getByText('แอป 1.0 · บอร์ด 0.5.0')).toBeVisible()

  for (const [row, heading] of [
    [/ช่วงปกติของน้ำ/, 'ช่วงปกติของน้ำ'],
    [/ตั้งเวลาปั๊ม/, 'ตั้งเวลาปั๊ม'],
    [/ตั้งเวลาล้างกรอง/, 'ตั้งเวลาล้างกรอง'],
    [/กันปั๊มเดินแห้ง/, 'กันปั๊มเดินแห้ง'],
    [/Wi‑Fi ของบอร์ด/, 'Wi‑Fi ของบอร์ด'],
    [/คนที่ดูบ่อนี้ได้/, 'คนที่ดูบ่อนี้ได้'],
    [/ช่องทางติดต่อ/, 'ช่องทางติดต่อ'],
    [/เบอร์โทร/, 'เบอร์โทร'],
    [/หน้าตาแอป/, 'หน้าตาแอป'],
  ] as const) {
    await page.getByRole('button', { name: row }).click()
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'กลับ' }).click()
    await expect(page.getByRole('heading', { name: 'ตั้งค่า', level: 1 })).toBeVisible()
  }
})

test('S1 saving the pump timer sends exactly what was pressed, keeps the stored polarity, and the pump page shows the new round', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/pump')
  await expect(saveBoard(page)).toBeDisabled()
  await page.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }).click()
  await expect(page.getByRole('group', { name: 'ชุดเวลา 1 เปิด' })).toContainText('45 นาที')
  await page.getByRole('radio', { name: 'พักก่อน' }).first().click()
  await page.getByRole('switch', { name: 'เปิดเองเมื่อไฟกลับมา' }).click()
  await expect(saveBoard(page)).toBeEnabled()
  await saveBoard(page).click()

  await expect(page.getByText(SAVED)).toBeVisible()
  await expect(saveBoard(page)).toBeDisabled()
  const sent = await methodCalls(request, 'pump.config.set')
  expect(sent).toHaveLength(1)
  expect(sent[0].params).toMatchObject({
    water_set1_on: 2700, water_set1_off: 1800, water_set2_on: 600, water_set2_off: 3000,
    water_set1_start_phase: 'off', water_set2_start_phase: 'off', water_auto_start: false, relay1_polarity: 'active_low',
    wash_auto_start: true,
  })
  expect(JSON.stringify(sent[0].params).length, 'under the 511 bytes the board accepts').toBeLessThan(511)

  await page.goto('/pond/pond-a/pump')
  await expect(page.getByText('เปิด 45 นาที แล้วพัก 30 นาที')).toBeVisible()
})

test('S1c with the other pond in danger, the settings of the healthy pond can still be chosen and saved, and say which pond they are for', async ({ page, request }) => {
  await mock(request, 'push', { id: 'pond-b', telemetry: { dry_run_state: 'locked', dry_run_trips: 3, flow_on: false, relay1_on: false, pump_is_running: false, pump_phase: 'IDLE' } })
  await seedBoard(request, 'pond-b')
  await signInAny(page, accounts.customer)
  await page.goto('/settings')
  // the pond in danger comes first; switch to healthy pond-a
  await page.getByRole('button', { name: 'สลับ' }).click()
  await page.getByRole('dialog').getByRole('radio', { name: /บ่อหน้าบ้าน/ }).click()
  await page.getByRole('button', { name: /ตั้งเวลาปั๊ม/ }).click()
  await expect(page).toHaveURL(/\/settings\/pond-a\/pump$/)
  await expect(page.locator('.abar')).toContainText('บ่อหน้าบ้าน')
  await page.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }).click()
  await saveBoard(page).click()
  await expect(page.getByText(SAVED)).toBeVisible()
  const sent = await methodCalls(request, 'pump.config.set')
  expect(sent.map((c) => c.id)).toEqual(['pond-a'])

  await page.goto('/settings/pond-zzz/pump')
  await expect(page.getByText('ไม่พบบ่อนี้ในบัญชี')).toBeVisible()
  expect(await methodCalls(request, 'pump.config.set')).toHaveLength(1)
})

test('S1b no pump settings from the board means nothing to save and nothing is made up', async ({ page, request }) => {
  await mock(request, 'device', { id: A, attributes: { cfg_pump: null } })
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/pump')
  await expect(page.getByText('ยังไม่ได้ค่าจากบอร์ด')).toBeVisible()
  await expect(saveBoard(page)).toBeDisabled()
  await page.goto('/settings')
  await expect(page.getByRole('button', { name: /ตั้งเวลาปั๊ม/ })).toContainText('ยังไม่ได้ค่าจากบอร์ด')
  expect(await methodCalls(request, 'pump.config.set')).toEqual([])
})

test('S1c a board out of reach cannot be saved to, and a refusal is shown in the same screen', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/pump')
  await page.getByRole('button', { name: 'ลดชุดเวลา 2 พัก' }).click()
  await expect(saveBoard(page)).toBeEnabled()
  await mock(request, 'rpc', { id: A, mode: { status: 200, body: { ok: false, error: 'settings_save_failed' } } })
  await saveBoard(page).click()
  await expect(page.getByRole('alert')).toContainText('ยังไม่ได้บันทึก')
  await expect(saveBoard(page)).toBeEnabled()
  await expect(page.getByText(SAVED)).toHaveCount(0)

  await mock(request, 'push', { id: A, active: false })
  await expect(saveBoard(page)).toBeDisabled()
  await expect(page.getByText(NO_BOARD)).toBeVisible()
})

test('S2 a new safe range is saved as the board rule and the pond gauge uses it', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/safe')
  await expect(saveBoard(page)).toBeDisabled()
  await page.getByRole('button', { name: 'เพิ่มอุณหภูมิสูงสุด' }).click()
  await expect(page.getByRole('group', { name: 'อุณหภูมิสูงสุด' })).toContainText('28.5')
  await saveBoard(page).click()
  await expect(page.getByText(SAVED)).toBeVisible()

  const sent = await methodCalls(request, 'alarms.rules.set')
  expect(sent, 'only the temperature rule changed').toHaveLength(1)
  expect(sent[0].params).toMatchObject({ id: 2, signal: 'pt100_temp_c', condition: 'outside', lo: 24, hi: 28.5, enabled: true })

  await page.goto('/pond/pond-a')
  await expect(page.getByText('24–28.5°')).toBeVisible()
  await page.goto('/settings')
  await expect(page.getByRole('button', { name: /ช่วงปกติของน้ำ/ })).toContainText('24–28.5°')
})

test('S2b a board with no safe-range rules gets new rules without an id when the alert is switched on', async ({ page, request }) => {
  await mock(request, 'device', { id: A, attributes: { alarm_rules: [] } })
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/safe')
  await expect(saveBoard(page)).toBeDisabled()
  await page.getByRole('switch', { name: 'ค่าออกนอกช่วงปลอดภัย' }).click()
  await saveBoard(page).click()
  await expect(page.getByText(SAVED)).toBeVisible()
  const sent = await methodCalls(request, 'alarms.rules.set')
  expect(sent.map((c) => c.params.signal)).toEqual(['pt100_temp_c', 'water_ph'])
  for (const c of sent) expect(c.params).not.toHaveProperty('id')
  await expect(saveBoard(page)).toBeDisabled()
})

test('S3 changing Wi-Fi: scan, choose, send; the board restarts and the app reports that it joined', async ({ page, request }) => {
  test.setTimeout(60_000)
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/wifi')
  await expect(page.getByRole('heading', { name: 'Home-Net' })).toBeVisible()
  await page.getByRole('button', { name: SCAN }).click()

  await expect(page.getByRole('radiogroup', { name: 'รายชื่อ Wi‑Fi' })).toBeVisible()
  await page.getByRole('radio', { name: /Koi-Shed-2G/ }).click()
  await page.getByLabel(WIFI_PASSWORD).fill(TEST_WIFI_PASSWORD)
  await page.getByRole('button', { name: TRY }).click()

  await expect(page.getByText('บอร์ดกำลังเปลี่ยนไปใช้ Koi-Shed-2G')).toBeVisible()
  await expect(page.getByLabel(WIFI_PASSWORD), 'the password leaves the screen once sent').toHaveValue('')
  await expect(page.getByText('ต่อ Koi-Shed-2G แล้ว')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('heading', { name: 'Koi-Shed-2G' })).toBeVisible()
  const sent = await methodCalls(request, 'wifi.connect')
  expect(sent).toHaveLength(1)
  expect(sent[0].params).toEqual({ ssid: 'Koi-Shed-2G', password: TEST_WIFI_PASSWORD })
})

test('S3b changing Wi-Fi where the new network cannot be joined: the board comes back on the old one and the app says it did not connect', async ({ page, request }) => {
  test.setTimeout(60_000)
  await mock(request, 'wifiOutcome', { mode: 'rollback', delayMs: 2000 })
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/wifi')
  await page.getByRole('button', { name: SCAN }).click()
  await page.getByRole('radio', { name: /Neighbour-Net/ }).click()
  await page.getByLabel(WIFI_PASSWORD).fill(TEST_WIFI_PASSWORD)
  await page.getByRole('button', { name: TRY }).click()
  await expect(page.getByText('บอร์ดกำลังเปลี่ยนไปใช้ Neighbour-Net')).toBeVisible()
  const failed = page.getByRole('alert').filter({ hasText: 'ต่อ Neighbour-Net ไม่ได้' })
  await expect(failed).toBeVisible({ timeout: 20_000 })
  await expect(failed).toContainText('บอร์ดกลับมาใช้ Home-Net แล้ว')
  await expect(page.getByText('ต่อ Neighbour-Net แล้ว')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Home-Net' })).toBeVisible()
})

test('S3c a saved network can be forgotten, the one in use cannot', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/wifi')
  const inUse = page.locator('.row', { hasText: 'Home-Net' })
  await expect(inUse).toContainText('ใช้อยู่ · ลบไม่ได้ระหว่างใช้')
  await expect(inUse.getByRole('button', { name: 'ลบ' })).toHaveCount(0)
  await page.locator('.row', { hasText: 'Old-Shed' }).getByRole('button', { name: 'ลบ' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'ลบ', exact: true }).click()
  await expect(page.getByText('ลบ Old-Shed ออกจากบอร์ดแล้ว')).toBeVisible()
  await expect(page.locator('.row', { hasText: 'Old-Shed' })).toHaveCount(0)
  expect((await methodCalls(request, 'wifi.profiles.forget')).map((c) => c.params)).toEqual([{ ssid: 'Old-Shed' }])
})

test('S4 theme and text size come from the account: they survive a reload and a sign-in on another phone', async ({ page, browser }) => {
  test.setTimeout(60_000)
  await signIn(page, accounts.customer)
  await page.goto('/settings/display')
  await page.getByRole('radio', { name: 'มืด' }).click()
  await page.getByRole('radio', { name: 'ใหญ่มาก' }).click()
  const look = (p: Page) => p.evaluate(() => ({ theme: document.querySelector('.f, .ph')?.getAttribute('data-theme'), size: document.documentElement.style.fontSize }))
  await expect.poll(() => look(page)).toEqual({ theme: 'dark', size: '130%' })

  await page.reload()
  await expect(page.getByRole('radio', { name: 'มืด' })).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => look(page)).toEqual({ theme: 'dark', size: '130%' })

  const other = await browser.newContext({ baseURL: 'http://localhost:5174', locale: 'th-TH', viewport: { width: 390, height: 844 } })
  try {
    const phone = await other.newPage()
    const phoneErrors = watchErrors(phone)
    expect((await other.storageState()).origins, 'nothing stored on that phone yet').toEqual([])
    await signIn(phone, accounts.customer)
    await expect.poll(() => look(phone)).toEqual({ theme: 'dark', size: '130%' })
    await phone.goto('/settings/display')
    await expect(phone.getByRole('radio', { name: 'ใหญ่มาก' })).toHaveAttribute('aria-checked', 'true')
    expect(phoneErrors).toEqual([])

    await phone.goto('/settings')
    await phone.getByRole('button', { name: 'ออกจากระบบ' }).click()
    await phone.getByRole('dialog').getByRole('button', { name: 'ออกจากระบบ' }).click()
    await openLogin(phone)
    await submitLogin(phone, accounts.owner.email, accounts.owner.password)
    await expect(phone).toHaveURL(/\/shop$/, { timeout: 10_000 })
    await expect.poll(() => look(phone)).toEqual({ theme: 'light', size: '100%' })
  } finally {
    await other.close()
  }
})

test('S5 changing the password: a wrong current one is refused, then a test password is set and works for the next sign-in', async ({ page, request }) => {
  test.setTimeout(60_000)
  const NEW_TEST_PASSWORD = 'e2e-new-test-pass-9'
  await signIn(page, accounts.customer)
  await page.goto('/settings')
  await page.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }).click()
  const sheet = page.getByRole('dialog')
  const fill = async (current: string, next: string) => {
    await sheet.getByLabel('รหัสผ่านตอนนี้').fill(current)
    await sheet.getByLabel('รหัสผ่านใหม่', { exact: true }).fill(next)
    await sheet.getByLabel('รหัสผ่านใหม่อีกครั้ง').fill(next)
  }
  await fill('not-the-password', NEW_TEST_PASSWORD)
  await sheet.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }).click()
  await expect(sheet.getByRole('alert')).toContainText('รหัสผ่านตอนนี้ไม่ถูกต้อง')

  await fill(accounts.customer.password, NEW_TEST_PASSWORD)
  await sheet.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }).click()
  await expect(page.getByText('เปลี่ยนรหัสผ่านแล้ว')).toBeVisible()
  await expect(sheet).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'ตั้งค่า', level: 1 })).toBeVisible()

  await page.getByRole('button', { name: 'ออกจากระบบ' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'ออกจากระบบ' }).click()
  await signIn(page, { email: accounts.customer.email, password: NEW_TEST_PASSWORD })
  expect(await mockGet<Array<{ username: string; ok: boolean }>>(request, 'logins')).toContainEqual({ username: accounts.customer.email, ok: true })

  await tabOf(page, 'ตั้งค่า').click()
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'ออกจากระบบ' }).click()
  await openLogin(page)
  await submitLogin(page, accounts.customer.email, accounts.customer.password)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page).not.toHaveURL(/\/pond\/pond-/)
  const logins = await mockGet<Array<{ username: string; ok: boolean }>>(request, 'logins')
  expect(logins.at(-1)).toEqual({ username: accounts.customer.email, ok: false })
})

test('S6 wash timer save sends pump.config.set preserving water keys under 511 bytes', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/wash')
  await page.getByRole('button', { name: 'เพิ่มเวลาล้าง' }).click()
  await page.getByRole('radio', { name: 'ล้างก่อน' }).click()
  await saveBoard(page).click()
  await expect(page.getByText(SAVED)).toBeVisible()

  const sent = await methodCalls(request, 'pump.config.set')
  expect(sent).toHaveLength(1)
  expect(sent[0].params).toMatchObject({ wash_on: 180, wash_start_phase: 'on', water_set1_on: 1800, relay1_polarity: 'active_low' })
  expect(JSON.stringify(sent[0].params).length).toBeLessThan(511)
})

test('S7 people screen lists household users and falls back gracefully when fp-notify is 503', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/people')
  await expect(page.getByText('สมชาย')).toBeVisible()
  await expect(page.getByRole('link', { name: 'โทรหาร้านปลาคราฟ' })).toHaveAttribute('href', 'tel:0812345678')

  await mock(request, 'notify', { unavailable: true })
  await page.reload()
  await expect(page.getByText('ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง')).toBeVisible()
  await expect(page.getByRole('link', { name: 'โทรหาร้านปลาคราฟ' })).toHaveAttribute('href', 'tel:0812345678')
})

test('S8 the old per-pond shop link opens the one global contact page with a working call link', async ({ page }) => {
  await signInAny(page, accounts.customer)
  await page.goto('/settings/pond-a/shop')
  await expect(page.getByRole('heading', { name: 'ช่องทางติดต่อ' })).toBeVisible()
  await expect(page.getByText('ร้านปลาคราฟ')).toBeVisible()
  await expect(page.getByText(/ยินดีให้คำปรึกษาเรื่องบ่อและปั๊มน้ำ/)).toBeVisible()
  await expect(page.getByRole('link', { name: /โทร 0812345678/ })).toHaveAttribute('href', 'tel:0812345678')
  await expect(page.getByRole('link', { name: /Facebook/ })).toHaveAttribute('href', 'https://www.facebook.com/fishpump.example')
  await expect(page.getByRole('link', { name: /Line/ })).toHaveAttribute('href', 'https://line.me/R/ti/p/@fishpump')
})

test('S9 phone number edit saves via POST /api/user without touching board RPCs and persists after reload', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  await page.goto('/settings/phone')
  const input = page.getByLabel('เบอร์มือถือ')
  await input.fill('0898765432')
  await page.getByRole('button', { name: 'บันทึก' }).click()
  await expect(page.getByText('บันทึกเบอร์โทรแล้ว')).toBeVisible()
  expect(await callsOf(request)).toHaveLength(0)

  await page.reload()
  await expect(page.getByLabel('เบอร์มือถือ')).toHaveValue('0898765432')
})

test('S10 desktop 1440x900 SettingsLayout switches categories and ponds cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await signInAny(page, accounts.customer)
  await page.goto('/settings')
  await expect(page.getByRole('navigation', { name: 'หมวดตั้งค่า' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'ช่วงปกติของน้ำ' })).toBeVisible()

  await page.getByRole('navigation', { name: 'หมวดตั้งค่า' }).getByRole('button', { name: 'ตั้งเวลาล้างกรอง' }).click()
  await expect(page).toHaveURL(/\/settings\/pond-a\/wash$/)
  await expect(page.getByRole('region', { name: 'รอบล้างกรอง' })).toBeVisible()

  await page.locator('.st-navpond-btn').click()
  await page.getByRole('dialog').getByRole('radio', { name: /บ่อหลังบ้าน/ }).click()
  await expect(page).toHaveURL(/\/settings\/pond-b\/wash$/)
})
