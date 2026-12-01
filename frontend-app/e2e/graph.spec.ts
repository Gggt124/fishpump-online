// Graphs (plan 3b): water quality and power over a range, against the mock's aggregated timeseries.
import { expect, test } from '@playwright/test'
import { accounts, BARE_BOARD, HOUR_MS, meterHistory, mock, resetMock, series, setHistory, signInAny, watchErrors } from './helpers'

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  await page.setViewportSize({ width: 360, height: 800 })
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'uncaught page errors').toEqual([])
})

const A = 'pond-a'

test('G1 the 24 h water graph shows when the water left its range, the 6 h view does not, and 7 days still does', async ({ page, request }) => {
  const now = Date.now()
  // 7 days of fine water (26.4 degrees, pH 7.6) except 2 hours that were too hot, ten hours ago
  await setHistory(request, 'pt100_temp_c', series(now - 7 * 24 * HOUR_MS, now, 10 * 60_000, (ts) => (ts > now - 10 * HOUR_MS && ts < now - 8 * HOUR_MS ? 30.2 : 26.4)))
  await setHistory(request, 'water_ph', series(now - 7 * 24 * HOUR_MS, now, 10 * 60_000, () => 7.6))
  await signInAny(page, accounts.customer)
  await page.goto('/graph')

  await expect(page.getByRole('heading', { name: 'อุณหภูมิน้ำ' })).toBeVisible()
  await expect(page.getByRole('radio', { name: '24 ชม.' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('ออกนอกช่วง 1 ครั้ง')).toBeVisible()
  await expect(page.getByText('สูงกว่าปกติ · 30.2°')).toBeVisible()
  await expect(page.getByText('ปกติตลอด 24 ชม.')).toBeVisible() // pH stayed inside

  await page.getByRole('radio', { name: '6 ชม.' }).click()
  await expect(page.getByText('ปกติตลอด 6 ชม.')).toHaveCount(2)
  await expect(page.getByText(/^ออกนอกช่วง \d+ ครั้ง/)).toHaveCount(0)
  await expect(page.getByText('6 ชม. นี้ไม่มีช่วงไหนออกนอกช่วงปกติ')).toBeVisible()

  await page.getByRole('radio', { name: '7 วัน' }).click()
  await expect(page.getByRole('radio', { name: '7 วัน' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('ออกนอกช่วง 1 ครั้ง')).toBeVisible()
  await expect(page.getByText('สูงกว่าปกติ · 30.2°')).toBeVisible()
  // the range choice is kept when the page is opened again in this tab
  await page.reload()
  await expect(page.getByRole('radio', { name: '7 วัน' })).toHaveAttribute('aria-checked', 'true')
})

test('G1b a board that was off for hours leaves a gap, and min, average and max only count what was measured', async ({ page, request }) => {
  const now = Date.now()
  // data for the first 8 hours and the last 4 hours of the 24, nothing in between
  const pts = [...series(now - 24 * HOUR_MS, now - 16 * HOUR_MS, 5 * 60_000, () => 25.0), ...series(now - 4 * HOUR_MS, now, 5 * 60_000, () => 27.0)]
  await setHistory(request, 'pt100_temp_c', pts)
  await signInAny(page, accounts.customer)
  await page.goto('/graph')
  const card = page.locator('section.card', { hasText: 'อุณหภูมิน้ำ' })
  await expect(card.getByText('ปกติตลอด 24 ชม.')).toBeVisible()
  // never 0 degrees: the minimum is the lowest value that was measured
  await expect(card.locator('div', { hasText: /^ต่ำสุด/ }).last()).toContainText('25.0°')
  await expect(card.locator('div', { hasText: /^สูงสุด/ }).last()).toContainText('27.0°')
  await expect(card.locator('line[data-gap]').first()).toBeAttached()
})

test('G2 the bench board with no sensors and no meters says there is no data, and never prints 0.0', async ({ page, request }) => {
  await mock(request, 'device', { id: A, telemetry: BARE_BOARD })
  await signInAny(page, accounts.customer)

  await page.goto('/graph/power')
  await expect(page.getByText('ยังไม่มีข้อมูลไฟฟ้าช่วงนี้ ตรวจว่ามิเตอร์ไฟต่ออยู่')).toBeVisible()
  await expect(page.locator('main.body')).not.toContainText('0.0')
  await expect(page.locator('main.body')).not.toContainText('บาท')
  await expect(page.locator('main.body')).not.toContainText('kWh')

  await page.goto('/graph')
  await expect(page.getByText('ยังไม่มีข้อมูลช่วงนี้ จึงยังบอกไม่ได้ว่ามีช่วงไหนออกนอกช่วงปกติ')).toBeVisible()
  await expect(page.getByText('ยังไม่มีข้อมูลช่วงนี้', { exact: true }).first()).toBeVisible()
  await expect(page.locator('main.body')).not.toContainText('0.0')
})

test('G3b a stretch before with no readings says the data is incomplete and gives no comparison', async ({ page, request }) => {
  // one day of readings: this 24 h is whole, the day before is missing
  await setHistory(request, 'pump_energy_wh', meterHistory(25, 100))
  await setHistory(request, 'chiller_energy_wh', meterHistory(25, 50))
  await signInAny(page, accounts.customer)
  await page.goto('/graph/power')
  await expect(page.getByText('ข้อมูลไม่ครบบางช่วง')).toBeVisible()
  await expect(page.getByText(/^เทียบ /)).toHaveCount(0)
})

test('G3 the power graph adds the two meters up, prices them with the unit price and compares with the stretch before', async ({ page, request }) => {
  // both meters grow 100 Wh and 50 Wh an hour for 3 days, so the stretch before has no hole either
  await setHistory(request, 'pump_energy_wh', meterHistory(72, 100))
  await setHistory(request, 'chiller_energy_wh', meterHistory(72, 50))
  await signInAny(page, accounts.customer)
  await page.goto('/graph/power')
  await expect(page.getByRole('radio', { name: '24 ชม.' })).toHaveAttribute('aria-checked', 'true')
  const kwh = page.locator('.card', { hasText: 'ไฟที่ใช้ 24 ชม.' }).locator('.big')
  await expect(kwh).toBeVisible()
  const total = Number((await kwh.textContent())!.replace(/[^\d.]/g, '').replace(/kWh$/, ''))
  // 150 Wh an hour for 24 hours is 3.6 kWh; buckets at the edges can move it a little
  expect(total, `kWh ${total}`).toBeGreaterThan(3)
  expect(total).toBeLessThan(4.2)
  await expect(page.getByText('ค่าไฟประมาณ')).toBeVisible()
  await expect(page.getByText(/ค่าไฟคิดจาก 5.00 บาทต่อหน่วย/)).toBeVisible()
  await expect(page.getByText('เท่าเดิม').or(page.getByText(/มากขึ้น|น้อยลง/))).toBeVisible()
  await expect(page.getByText('ข้อมูลไม่ครบบางช่วง')).toHaveCount(0)
  // tabs between water and power
  await page.getByRole('tab', { name: 'คุณภาพน้ำ' }).click()
  await expect(page).toHaveURL(/\/graph$/)
})
