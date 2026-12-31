import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { archived } from '../src/app/features'
import {
  accounts, callsOf, expectNoSideScroll, HOUR_MS, mock, MOCK_DEVICE, mockGet, resetMock,
  signIn, signInAny, submitLogin, tabOf, watchErrors,
} from './helpers'

const A = MOCK_DEVICE
const DRY = { id: 'al-dry', type: 'rule_65001', severity: 'CRITICAL', details: { rule_id: 65001, name: 'กันเดินแห้งล็อกปั๊ม' } }
const HOT = { id: 'al-hot', type: 'rule_2', severity: 'MAJOR', details: { name: 'น้ำอุ่นกว่าปกติ', rule_id: 2, signal: 'pt100_temp_c', value: 29.3 } }
const HOT2 = { id: 'al-hot2', type: 'rule_13', severity: 'MAJOR', details: { name: 'ไฟตกบ่อหน้า', rule_id: 13, signal: 'pump_voltage_v', value: 195 } }

const acks = (request: APIRequestContext) => mockGet<Array<{ alarmId: string; email: string }>>(request, 'acks')
const badge = (page: Page) => tabOf(page, 'แจ้งเตือน').locator('.badge, .bcnt')

test.beforeEach(async ({ request }) => {
  await resetMock(request)
})

test('N1/N2 phone feed lists unacked alerts (dry-run lock first) and unlocks locked pump cleanly', async ({ page, request }) => {
  const errors = watchErrors(page)
  await mock(request, 'device', { id: A, telemetry: { dry_run_state: 'locked', flow_on: false, relay1_on: false, pump_is_running: false, pump_phase: 'IDLE' }, alarms: [HOT, DRY] })
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: { dry_run_state: 'monitor', flow_on: true, relay1_on: true, pump_is_running: true, pump_phase: 'ON' } })
  await signInAny(page, accounts.customer)

  await tabOf(page, 'แจ้งเตือน').click()
  await expect(page).toHaveURL(/\/alerts$/)
  await expect(badge(page)).toHaveText('2')

  const rows = page.locator('section[aria-label="ใหม่"] .lst .row')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('ปั๊มน้ำถูกล็อก')
  await expect(rows.nth(1)).toContainText('น้ำอุ่นกว่าปกติ')
  await expectNoSideScroll(page)

  await rows.nth(0).click()
  await expect(page).toHaveURL(/\/alerts\/al-dry$/)
  await expect(page.getByRole('heading', { name: 'เกิดอะไรขึ้น' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'บอร์ดทำอะไรไปแล้ว' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'ควรทำอะไรต่อ' })).toBeVisible()

  await page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }).click()
  await expect(page).toHaveURL(/\/pond\/pond-a\/working\/unlock$/)
  await expect(page.getByRole('heading', { name: 'ปั๊มทำงานแล้ว' })).toBeVisible({ timeout: 10_000 })
  expect((await callsOf(request)).map((c) => c.method)).toEqual(['alarms.status', 'pump.start'])
  expect(errors).toEqual([])
})

test('N2b/N2c normal detail, graph link, single/bulk ack, cleared & unknown states', async ({ page, request }) => {
  const errors = watchErrors(page)
  await mock(request, 'device', { id: A, alarms: [HOT, HOT2, DRY] })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')

  // Ack single alert from detail screen
  await page.locator('section[aria-label="ใหม่"] .row', { hasText: 'น้ำอุ่นกว่าปกติ' }).click()
  await expect(page).toHaveURL(/\/alerts\/al-hot$/)
  await expect(page.getByText(/ค่าที่บอร์ดเห็น 29\.3°/)).toBeVisible()
  await expect(page.getByRole('button', { name: /ดูกราฟค่าน้ำ/ })).toBeVisible()
  await page.getByRole('button', { name: 'รับทราบ' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'รับทราบแล้ว' }).first()).toBeVisible()
  expect((await acks(request)).map((a) => a.alarmId)).toEqual(['al-hot'])

  // Bulk ack remaining eligible alert (skips DRY lock)
  await page.goto('/alerts')
  await page.getByRole('button', { name: 'รับทราบทั้งหมด' }).click()
  await expect.poll(async () => (await acks(request)).map((a) => a.alarmId)).toEqual(['al-hot', 'al-hot2'])

  // Unknown alert does not claim normal
  await page.goto('/alerts/al-gone')
  await expect(page.getByRole('heading', { name: 'ไม่พบเรื่องนี้ในรายการที่ยังค้าง' })).toBeVisible()
  expect(errors).toEqual([])
})

test('N3/N3b empty states, 90d cleared history, filter chips, and offline pond readiness', async ({ page, request }) => {
  const errors = watchErrors(page)
  const now = Date.now()
  const start = Math.max(now - 3 * HOUR_MS, new Date(now).setHours(0, 0, 0, 0))
  await mock(request, 'device', {
    id: A,
    alarms: [{
      id: 'al-old', type: 'rule_1', severity: 'MAJOR', startTs: start, cleared: true, clearTs: start + (now - start) / 2,
      details: { name: 'pH ผิดช่วง', rule_id: 1, signal: 'water_ph', value: 6.5 },
    }],
  })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')

  await expect(page.getByText('ไม่มีเรื่องค้าง')).toBeVisible()
  await expect(badge(page)).toHaveCount(0)
  await expect(page.getByText('เก็บเรื่องย้อนหลัง 90 วัน')).toBeVisible()

  const histRow = page.locator('section[aria-label="รับทราบแล้ว"] .row', { hasText: 'pH ผิดช่วง' })
  await expect(histRow).toContainText('pH 6.5')
  await expect(histRow).toContainText('บ่อหน้าบ้าน')
  await expect(histRow).toContainText('วันนี้')

  // Deep-link into cleared alert shows cleared notice
  await histRow.click()
  await expect(page).toHaveURL(/\/alerts\/al-old$/)
  await expect(page.getByRole('heading', { name: 'เรื่องนี้กลับมาปกติแล้ว' })).toBeVisible()

  // Offline pond warns instead of saying healthy
  await mock(request, 'device', { id: A, active: false, alarms: [] })
  await page.goto('/alerts')
  await expect(page.getByText(/ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ/)).toBeVisible()
  await expect(page.getByText(/ติดต่อ บ่อหน้าบ้าน ไม่ได้/)).toBeVisible()
  expect(errors).toEqual([])
})

test('N4 desktop split table + Inspector switches rows with zero horizontal overflow', async ({ page, request }) => {
  const errors = watchErrors(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await mock(request, 'device', { id: A, alarms: [HOT, HOT2] })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')

  const grid = page.getByRole('grid', { name: 'เรื่องแจ้ง' })
  await expect(grid).toBeVisible()
  const insp = page.getByRole('complementary')
  await expect(insp).toBeVisible()
  await expect(insp.getByRole('heading', { name: 'เกิดอะไรขึ้น' })).toBeVisible()
  await expectNoSideScroll(page)

  await grid.getByText('ไฟตกบ่อหน้า').click()
  await expect(page).toHaveURL(/\/alerts\/al-hot2$/)
  await expect(page.getByRole('complementary', { name: 'ไฟตกบ่อหน้า' })).toBeVisible()
  expect(errors).toEqual([])
})

test('N5/N6 rules CRUD, shop rule ส่งแจ้งเตือนออนไลน์ให้ฉัน mute toggle, and family permission gating', async ({ page, request }) => {
  const errors = watchErrors(page)
  const shopRule = { id: 1001, name: 'น้ำร้อนร้านตั้ง', enabled: true, signal: 'pt100_temp_c', condition: 'above', threshold: 31, hysteresis: 0.5, delay_sec: 60, severity: 'warning', latch: false }
  await mock(request, 'device', {
    id: A,
    attributes: {
      alarm_rules: [
        { id: 1, name: 'pH ผิดช่วง', signal: 'water_ph', condition: 'outside', lo: 7.0, hi: 8.2, enabled: true },
        shopRule,
      ],
    },
  })
  await mock(request, 'addUser', { email: 'family@e2e.test', password: 'e2e-family-pass', firstName: 'สมหญิง', role: 'family' })

  await signInAny(page, accounts.customer)
  await page.goto('/alerts/rules')
  await expect(page.getByText(/บอร์ดตรวจกฎเหล่านี้เองตลอดเวลา/)).toBeVisible()
  await expect(page.getByText('ใช้ไป 0/8')).toBeVisible()

  // Create customer rule -> omit id -> assigned 13 by mock-tb
  await page.getByRole('button', { name: 'เพิ่มกฎ' }).click()
  await expect(page).toHaveURL(/\/alerts\/rules\/new/)
  await page.getByLabel('ชื่อกฎ').fill('น้ำอุ่นมาก')
  await page.getByRole('button', { name: 'บันทึกลงบอร์ด' }).click()
  await expect(page).toHaveURL(/\/alerts\/rules(\?.*)?$/)
  await expect(page.getByText('ใช้ไป 1/8')).toBeVisible()
  await expect(page.getByText('น้ำอุ่นมาก')).toBeVisible()

  const setCalls = (await callsOf(request)).filter((c) => c.method === 'alarms.rules.set')
  expect(setCalls[0].params).toMatchObject({ name: 'น้ำอุ่นมาก', signal: 'pt100_temp_c', condition: 'above' })
  expect(setCalls[0].params).not.toHaveProperty('id')

  // Mute shop rule ("ส่งแจ้งเตือนออนไลน์ให้ฉัน") persists across reload
  await page.getByRole('button', { name: /น้ำร้อนร้านตั้ง/ }).click()
  await expect(page).toHaveURL(/\/alerts\/rules\/1001/)
  const muteSw = page.getByRole('switch', { name: 'ส่งแจ้งเตือนออนไลน์ให้ฉัน' })
  await expect(muteSw).toHaveAttribute('aria-checked', 'true')
  await muteSw.click()
  await expect(muteSw).toHaveAttribute('aria-checked', 'false')
  await page.goto('/alerts/rules')
  await expect(page.getByText('ไม่ส่งให้ฉัน')).toBeVisible()

  // Delete customer rule
  await page.getByRole('button', { name: /น้ำอุ่นมาก/ }).click()
  await page.getByRole('button', { name: 'ลบกฎนี้' }).click()
  await page.getByRole('dialog', { name: 'ลบกฎนี้ไหม?' }).getByRole('button', { name: 'ลบกฎ' }).click()
  await expect(page).toHaveURL(/\/alerts\/rules(\?.*)?$/)
  await expect(page.getByText('ใช้ไป 0/8')).toBeVisible()

  // Family member sees rules without Add button or toggle switches (only when familyRole feature is enabled)
  if (!archived('familyRole')) {
    await page.goto('/settings')
    await page.getByRole('button', { name: 'ออกจากระบบ' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'ออกจากระบบ' }).click()
    await signInAny(page, { email: 'family@e2e.test', password: 'e2e-family-pass' })
    await page.goto('/alerts/rules')
    await expect(page.getByText('น้ำร้อนร้านตั้ง')).toBeVisible()
    await expect(page.getByRole('button', { name: /เพิ่มกฎ|เต็มแล้ว/ })).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('N7 channels preferences, Telegram 3s polling link flow, and non-blocking PondScreen notice', async ({ page, request }) => {
  const errors = watchErrors(page)
  await signIn(page, accounts.customer)
  await expect(page.getByText('ยังไม่ได้รับแจ้งเตือนทาง Telegram')).toBeVisible()

  // Navigate to channels & persist quiet hours
  await page.getByRole('button', { name: 'เชื่อม Telegram' }).click()
  await expect(page).toHaveURL(/\/alerts\/telegram$/)

  page.once('popup', (p) => void p.close())
  await page.getByRole('button', { name: 'เปิด Telegram' }).click()
  await expect(page.getByText(/รอคุณกด Start ใน Telegram/)).toBeVisible()

  // Simulate user pressing Start in Telegram; 3s poll auto-transitions to linked state
  await mock(request, 'notify', { state: 'linked', username: 'somchai_e2e' })
  await expect(page.getByText('เชื่อมแล้ว')).toBeVisible({ timeout: 8_000 })
  await expect(page.getByText(/@somchai_e2e/)).toBeVisible()

  await page.getByRole('button', { name: 'ส่งข้อความทดสอบ' }).click()
  await expect(page.getByText('ส่งข้อความทดสอบแล้ว')).toBeVisible()
  await page.getByRole('button', { name: 'เสร็จ' }).click()
  await expect(page).toHaveURL(/\/alerts\/channels$/)
  await expect(page.getByText('เชื่อมแล้ว (@somchai_e2e)')).toBeVisible()

  // Toggle independent Email warning pref & reload to confirm persistence
  const warnSw = page.getByRole('switch', { name: 'รับเรื่องเตือนทาง Email' })
  await warnSw.click()
  await expect(warnSw).toHaveAttribute('aria-checked', 'true')
  await page.reload()
  await expect(page.getByRole('switch', { name: 'รับเรื่องเตือนทาง Email' })).toHaveAttribute('aria-checked', 'true')

  // Broken fp-notify does not block PondScreen
  await mock(request, 'notify', { unavailable: true })
  await page.goto('/pond/pond-a')
  await expect(page.getByText('ปลาปลอดภัย · ทุกค่าปกติ')).toBeVisible()
  await expect(page.getByText(/Telegram/)).toHaveCount(0)
  expect(errors).toEqual([])
})

test('N8 deep-link to alert detail redirects to login and returns straight back after sign-in', async ({ page, request }) => {
  const errors = watchErrors(page)
  await mock(request, 'device', { id: A, alarms: [HOT] })
  await page.goto('/alerts/al-hot?tab=1')
  await expect(page).toHaveURL(/\/login$/)

  await submitLogin(page, accounts.customer.email, accounts.customer.password)

  await expect(page).toHaveURL(/\/alerts\/al-hot\?tab=1$/, { timeout: 10_000 })
  await expect(page.getByText(/ค่าที่บอร์ดเห็น 29\.3°/)).toBeVisible()
  expect(errors).toEqual([])
})
