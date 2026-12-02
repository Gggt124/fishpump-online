// Alerts (plan 3b): acknowledge on the board and on ThingsBoard, the dry-run lock, and an account with nothing to handle.
import { expect, test } from '@playwright/test'
import { accounts, callsOf, mock, mockGet, resetMock, signInAny, watchErrors } from './helpers'

const A = 'pond-a'
const HOUR = 3_600_000

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  await page.setViewportSize({ width: 360, height: 800 })
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'uncaught page errors').toEqual([])
})

const HOT = {
  id: 'al-hot', type: 'rule_2', severity: 'MAJOR', startTs: Date.now() - HOUR,
  details: { name: 'น้ำร้อน', rule_id: 2, signal: 'pt100_temp_c', value: 29.3 },
}
const badge = (page: import('@playwright/test').Page) => page.locator('nav.tabs .badge')
const acks = (request: import('@playwright/test').APIRequestContext) => mockGet<Array<{ alarmId: string }>>(request, 'acks')

test('N1 acknowledging a warning tells the board and ThingsBoard, the badge goes down and the card says it is seen', async ({ page, request }) => {
  await mock(request, 'device', { id: A, alarms: [HOT] })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')

  const card = page.getByRole('region', { name: 'น้ำร้อน' })
  await expect(card).toContainText('บ่อหน้าบ้าน')
  await expect(card).toContainText('29.3°')
  await expect(badge(page)).toHaveText('1')
  await card.getByRole('button', { name: 'รับทราบ' }).click()

  await expect(card.getByText('รับทราบแล้ว')).toBeVisible()
  await expect(badge(page)).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'รับทราบ' })).toHaveCount(0)
  const calls = (await callsOf(request)).filter((c) => c.method === 'alarms.ack')
  expect(calls, 'one ack to the board').toEqual([{ id: A, method: 'alarms.ack', params: { id: 2 }, at: expect.any(Number), via: 'direct' }])
  expect((await acks(request)).map((a) => a.alarmId), 'and one on ThingsBoard').toEqual(['al-hot'])
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('N1b a board that has forgotten the alarm still gets it acknowledged on ThingsBoard, without an error', async ({ page, request }) => {
  await mock(request, 'device', { id: A, alarms: [HOT] })
  await mock(request, 'rpc', { id: A, mode: { status: 200, body: { ok: false, error: 'not_found' } } })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')
  const card = page.getByRole('region', { name: 'น้ำร้อน' })
  await card.getByRole('button', { name: 'รับทราบ' }).click()
  await expect(card.getByText('รับทราบแล้ว')).toBeVisible()
  expect((await acks(request)).map((a) => a.alarmId)).toEqual(['al-hot'])
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('N1c when the board refuses, ThingsBoard is not told and the card says why', async ({ page, request }) => {
  await mock(request, 'device', { id: A, alarms: [HOT] })
  await mock(request, 'rpc', { id: A, mode: { status: 200, body: { ok: false, error: 'unavailable' } } })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')
  const card = page.getByRole('region', { name: 'น้ำร้อน' })
  await card.getByRole('button', { name: 'รับทราบ' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(card.getByText('รับทราบแล้ว')).toHaveCount(0)
  expect(await acks(request)).toEqual([])
  await expect(badge(page)).toHaveText('1')
})

test('N2 the dry-run lock opens its own page, and unlocking goes to the waiting screen and then the pond runs', async ({ page, request }) => {
  await mock(request, 'device', { id: A, alarms: [{ id: 'al-dry', type: 'rule_65001', severity: 'CRITICAL', name: 'ปั๊มเดินแห้ง' }] })
  await mock(request, 'push', { id: A, telemetry: { dry_run_state: 'locked', dry_run_trips: 3, flow_on: false, relay1_on: false, pump_is_running: false, pump_phase: 'IDLE' } })
  await mock(request, 'rpcEffect', {
    id: A, method: 'pump.start',
    telemetry: { relay1_on: true, pump_is_running: true, pump_phase: 'ON', flow_on: true, dry_run_state: 'monitor', dry_run_trips: 0 },
  })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')

  const card = page.getByRole('region', { name: 'ปั๊มน้ำถูกล็อก' })
  await expect(card).toBeVisible()
  await expect(card.getByRole('button', { name: 'รับทราบ' }), 'the lock is not acknowledged, it is unlocked').toHaveCount(0)
  await card.getByRole('link', { name: 'ดูวิธีแก้' }).click()

  await expect(page).toHaveURL(/\/alerts\/al-dry$/)
  await expect(page.getByRole('heading', { name: 'ปั๊มน้ำถูกล็อก' }).first()).toBeVisible()
  await page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }).click()
  await expect(page).toHaveURL(/\/pond\/pond-a\/working\/unlock$/)
  await expect(page.getByRole('heading', { name: 'ปั๊มน้ำทำงานแล้ว น้ำไหลปกติ', exact: true })).toBeVisible({ timeout: 10_000 })
  expect((await callsOf(request)).map((c) => c.method)).toEqual(['alarms.status', 'pump.start'])
})

test('N2b a warning has its own detail page with acknowledge, the graph and the pond', async ({ page, request }) => {
  await mock(request, 'device', { id: A, alarms: [HOT] })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')
  await page.getByRole('link', { name: 'ดูรายละเอียด' }).click()
  await expect(page).toHaveURL(/\/alerts\/al-hot$/)
  await expect(page.getByText('ค่าที่บอร์ดเห็น 29.3°')).toBeVisible()
  await expect(page.getByRole('link', { name: 'ดูกราฟ' })).toBeVisible()
  await page.getByRole('button', { name: 'รับทราบ' }).click()
  await expect(page.getByRole('heading', { name: 'รับทราบแล้ว' })).toBeVisible()
  expect((await acks(request)).map((a) => a.alarmId)).toEqual(['al-hot'])
  // an alert that is not in the list does not claim to be back to normal
  await page.goto('/alerts/al-gone')
  await expect(page.getByRole('heading', { name: 'ไม่พบเรื่องนี้ในรายการที่ยังค้าง' })).toBeVisible()
})

test('N3 with nothing to handle the page says so, and the 30 day history still opens', async ({ page, request }) => {
  const now = Date.now()
  // inside today, so the row says "วันนี้" even when the run starts just after midnight
  const start = Math.max(now - 3 * HOUR, new Date(now).setHours(0, 0, 0, 0))
  await mock(request, 'device', {
    id: A,
    alarms: [{
      id: 'al-old', type: 'rule_1', severity: 'MAJOR', startTs: start, cleared: true, clearTs: start + (now - start) / 2,
      details: { name: 'pH ผิดช่วง', rule_id: 1, signal: 'water_ph', value: 6.5 },
    }],
  })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')
  await expect(page.getByRole('heading', { name: 'ไม่มีเรื่องค้าง' })).toBeVisible()
  await expect(badge(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'ดูประวัติ 30 วัน' }).click()
  const row = page.locator('.row', { hasText: 'pH ผิดช่วง' })
  await expect(row).toContainText('pH 6.5')
  await expect(row).toContainText('บ่อหน้าบ้าน')
  await expect(row).toContainText('กลับมาปกติ')
  await expect(row).toContainText('วันนี้')
})

test('N3b with no alarms but a pond that cannot be reached the page does not say every pond is fine', async ({ page, request }) => {
  await mock(request, 'device', { id: A, active: false })
  await signInAny(page, accounts.customer)
  await page.goto('/alerts')
  await expect(page.getByRole('heading', { name: 'ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ' })).toBeVisible()
  await expect(page.getByText('ติดต่อ บ่อหน้าบ้าน ไม่ได้')).toBeVisible()
  await expect(page.getByText(/ทุกบ่อปกติดี/)).toHaveCount(0)
})
