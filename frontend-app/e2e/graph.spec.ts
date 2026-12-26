// Graphs (F Phase 2): water quality, power, /graph/full, and desktop overview chart pickers against mock-tb.
import { expect, test } from '@playwright/test'
import {
  accounts,
  BARE_BOARD,
  HOUR_MS,
  mainOf,
  meterHistory,
  mock,
  resetMock,
  series,
  setHistory,
  signInAny,
  watchErrors,
} from './helpers'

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
const DAY_MS = 24 * HOUR_MS

test('G1 metric and range pickers switch temp/pH/power across 24h/7d/30d and keep range on reload', async ({ page, request }) => {
  const now = Date.now()
  // 31 days of fine water (26.4 C, pH 7.6), with one 2h hot spike ~10h ago and one ~10 days ago
  const tempPts = [
    ...series(now - 31 * DAY_MS, now - 2 * DAY_MS, HOUR_MS, (ts) =>
      ts > now - 10 * DAY_MS - 2 * HOUR_MS && ts < now - 10 * DAY_MS ? 29.5 : 26.4,
    ),
    ...series(now - 2 * DAY_MS + 5 * 60_000, now, 5 * 60_000, (ts) =>
      ts > now - 10 * HOUR_MS && ts < now - 8 * HOUR_MS ? 30.2 : 26.4,
    ),
  ]
  const phPts = series(now - 31 * DAY_MS, now, 30 * 60_000, () => 7.6)
  const pumpPowerPts = [
    ...series(now - 31 * DAY_MS, now - 2 * DAY_MS, HOUR_MS, (ts) => 182 + (Math.floor(ts / HOUR_MS) % 5)),
    ...series(now - 2 * DAY_MS + 5 * 60_000, now, 5 * 60_000, (ts) => ((Math.floor(ts / (5 * 60_000)) % 12) === 0 ? 0 : 185)),
  ]
  const chillerPowerPts = [
    ...series(now - 31 * DAY_MS, now - 2 * DAY_MS, HOUR_MS, (ts) => (new Date(ts).getHours() >= 8 && new Date(ts).getHours() <= 19 ? 680 : 180)),
    ...series(now - 2 * DAY_MS + 5 * 60_000, now, 5 * 60_000, (ts) => (new Date(ts).getHours() >= 8 && new Date(ts).getHours() <= 19 ? 710 : 160)),
  ]
  await setHistory(request, 'pt100_temp_c', tempPts)
  await setHistory(request, 'water_ph', phPts)
  await setHistory(request, 'pump_power_w', pumpPowerPts)
  await setHistory(request, 'chiller_power_w', chillerPowerPts)
  await setHistory(request, 'pump_energy_wh', meterHistory(61 * 24, 100, now))
  await setHistory(request, 'chiller_energy_wh', meterHistory(61 * 24, 50, now))
  await setHistory(
    request,
    'relay1_on',
    series(now - 31 * DAY_MS, now, 6 * HOUR_MS, (ts) => ((Math.floor(ts / (6 * HOUR_MS)) % 4) < 3 ? 1 : 0)),
  )
  await setHistory(
    request,
    'cooling_on',
    series(now - 31 * DAY_MS, now, 6 * HOUR_MS, (ts) => ((Math.floor(ts / (6 * HOUR_MS)) % 2) === 0 ? 1 : 0)),
  )
  await setHistory(
    request,
    'wash_running',
    series(now - 31 * DAY_MS, now, 6 * HOUR_MS, (ts) => ((Math.floor(ts / (6 * HOUR_MS)) % 4) === 0 ? 1 : 0)),
  )

  await signInAny(page, accounts.customer)
  await page.goto('/graph')

  await expect(page.getByRole('group', { name: 'อุณหภูมิน้ำ' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'อุณหภูมิ' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('radio', { name: '24 ชม.' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('ออกนอกช่วง 1 ครั้ง').first()).toBeVisible()
  await expect(page.getByText('สูงกว่าปกติ · 30.2°')).toBeVisible()

  // Switch range to 7 วัน and 30 วัน
  await page.getByRole('radio', { name: '7 วัน' }).click()
  await expect(page).toHaveURL(/\/graph\?k=temp&r=7d$/)
  await expect(page.getByRole('radio', { name: '7 วัน' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('ออกนอกช่วง 1 ครั้ง').first()).toBeVisible()
  await expect(page.getByText(/ชม\.\/วัน/).first()).toBeVisible()

  await page.getByRole('radio', { name: '30 วัน' }).click()
  await expect(page).toHaveURL(/\/graph\?k=temp&r=30d$/)
  await expect(page.getByRole('radio', { name: '30 วัน' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('ออกนอกช่วง 2 ครั้ง').first()).toBeVisible()

  // Reloading preserves the chosen range
  await page.reload()
  await expect(page.getByRole('radio', { name: '30 วัน' })).toHaveAttribute('aria-checked', 'true')

  // Switch metric to pH -> normal across 30 days
  await page.getByRole('radio', { name: 'pH' }).click()
  await expect(page).toHaveURL(/\/graph\?k=ph&r=30d$/)
  await expect(page.getByRole('group', { name: 'ค่า pH' })).toBeVisible()
  await expect(page.getByText('ปกติตลอด 30 วัน')).toBeVisible()
  await expect(page.getByText('30 วัน นี้ไม่มีช่วงไหนออกนอกช่วงปกติ')).toBeVisible()

  // Switch metric to ไฟฟ้า -> dual-line Watt LineChart (powerCost is archived: no baht text)
  await page.getByRole('radio', { name: 'ไฟฟ้า' }).click()
  await expect(page).toHaveURL(/\/graph\?k=power&r=30d$/)
  await expect(page.getByText('ใช้ไฟรวม')).toBeVisible()
  await expect(page.getByText('ค่าไฟช่วงนี้ประมาณ')).toHaveCount(0)
  const powerCard = page.getByRole('group', { name: 'ไฟฟ้า' })
  await expect(powerCard.locator('svg polyline.lc-line')).toHaveCount(2)
  await expect(powerCard.locator('.lc-keys')).toContainText('ปั๊มน้ำ')
  await expect(powerCard.locator('.lc-keys')).toContainText('ชิลเลอร์')
  await expect(powerCard.locator('.lc-rv.dual')).toContainText('W')
  await expect(powerCard.locator('.lc-rb.hcc').first()).toBeVisible()
})

test('G1b a board that was off for hours leaves a gap, and min/max only count what was measured', async ({ page, request }) => {
  const now = Date.now()
  // data for the first 8 hours and the last 4 hours of the 24h window, nothing in between
  const pts = [
    ...series(now - 24 * HOUR_MS, now - 16 * HOUR_MS, 5 * 60_000, () => 25.0),
    ...series(now - 4 * HOUR_MS, now, 5 * 60_000, () => 27.0),
  ]
  await setHistory(request, 'pt100_temp_c', pts)
  await signInAny(page, accounts.customer)
  await page.goto('/graph')

  const card = page.getByRole('group', { name: 'อุณหภูมิน้ำ' })
  await expect(card.getByText('ปกติตลอด 24 ชม.')).toBeVisible()
  // never 0 degrees: min and max reflect measured values only
  await expect(card.locator('dl.wsum div', { hasText: /^ต่ำสุด/ })).toContainText('25.0°')
  await expect(card.locator('dl.wsum div', { hasText: /^สูงสุด/ })).toContainText('27.0°')
  await expect(card.locator('polyline.lc-line')).toHaveCount(2)
})

test('G2 bare board with no sensors or meters renders empty states, redirects /graph/power, and never prints 0.0', async ({ page, request }) => {
  await mock(request, 'device', { id: A, telemetry: BARE_BOARD })
  await signInAny(page, accounts.customer)

  await page.goto('/graph/power')
  await expect(page).toHaveURL(/\/graph\?k=power/)
  await expect(page.getByText('ยังไม่มีข้อมูลไฟฟ้าช่วงนี้ ตรวจว่ามิเตอร์ไฟต่ออยู่')).toBeVisible()
  await expect(mainOf(page)).not.toContainText('0.0')
  await expect(mainOf(page)).not.toContainText('บาท')
  await expect(mainOf(page)).not.toContainText('kWh')

  await page.goto('/graph')
  await expect(page.getByText('ยังไม่มีข้อมูลช่วงนี้ จึงยังบอกไม่ได้ว่ามีช่วงไหนออกนอกช่วงปกติ')).toBeVisible()
  await expect(page.getByText('ยังไม่มีข้อมูลช่วงนี้', { exact: true }).first()).toBeVisible()
  await expect(mainOf(page)).not.toContainText('0.0')
  await expect(mainOf(page)).not.toContainText('บาท')
  await expect(mainOf(page)).not.toContainText('kWh')
})

test('G3b incomplete prior power window shows notice and omits comparison', async ({ page, request }) => {
  const now = Date.now()
  // one day of readings: this 24 h is whole, the day before is missing
  await setHistory(request, 'pump_energy_wh', meterHistory(25, 100, now))
  await setHistory(request, 'chiller_energy_wh', meterHistory(25, 50, now))
  await setHistory(request, 'pump_power_w', series(now - 25 * HOUR_MS, now, 5 * 60_000, () => 185))
  await setHistory(request, 'chiller_power_w', series(now - 25 * HOUR_MS, now, 5 * 60_000, () => 620))
  await signInAny(page, accounts.customer)
  await page.goto('/graph/power')
  await expect(page).toHaveURL(/\/graph\?k=power/)
  const card = page.getByRole('group', { name: 'ไฟฟ้า' })
  await expect(card.locator('svg polyline.lc-line')).toHaveCount(2)
  await expect(card.locator('.lc-keys')).toContainText('ปั๊มน้ำ')
  await expect(card.locator('.lc-keys')).toContainText('ชิลเลอร์')
  await expect(card.locator('.lc-rv.dual')).toContainText('W')
  await expect(page.getByText('ข้อมูลไม่ครบบางช่วง')).toBeVisible()
  await expect(page.getByText(/^เทียบ /)).toHaveCount(0)
})

test('G3 power graph renders dual-line Watt LineChart, adds both meters, prices with unit price, and compares with prior window', async ({ page, request }) => {
  const now = Date.now()
  // both meters grow 100 Wh and 50 Wh an hour for 3 days, so the prior 24h has no gap
  await setHistory(request, 'pump_energy_wh', meterHistory(72, 100, now))
  await setHistory(request, 'chiller_energy_wh', meterHistory(72, 50, now))
  await setHistory(
    request,
    'pump_power_w',
    series(now - 72 * HOUR_MS, now, 5 * 60_000, (ts) => (Math.floor(ts / (5 * 60_000)) % 12 === 0 ? 0 : 185)),
  )
  await setHistory(
    request,
    'chiller_power_w',
    series(now - 72 * HOUR_MS, now, 5 * 60_000, (ts) => (new Date(ts).getHours() >= 8 && new Date(ts).getHours() <= 19 ? 690 : 210)),
  )
  await signInAny(page, accounts.customer)
  await page.goto('/graph/power')
  await expect(page).toHaveURL(/\/graph\?k=power/)
  await expect(page.getByRole('radio', { name: '24 ชม.' })).toHaveAttribute('aria-checked', 'true')

  const totalTile = page.locator('.ptile', { hasText: 'ใช้ไฟรวม' }).locator('.ptb')
  await expect(totalTile).toBeVisible()
  const total = Number((await totalTile.textContent())!.replace(/[^\d.]/g, ''))
  // 150 Wh/h for 24h is 3.6 kWh; bucket boundaries allow a small margin
  expect(total, `kWh ${total}`).toBeGreaterThan(3)
  expect(total).toBeLessThan(4.2)

  await expect(page.getByText('ค่าไฟช่วงนี้ประมาณ')).toHaveCount(0)
  await expect(page.getByText(/บาทต่อหน่วย/)).toHaveCount(0)
  await expect(page.getByText('เท่าเดิม').or(page.getByText(/มากขึ้น|น้อยลง/))).toBeVisible()
  await expect(page.getByText('ข้อมูลไม่ครบบางช่วง')).toHaveCount(0)

  const powerCard = page.getByRole('group', { name: 'ไฟฟ้า' })
  await expect(powerCard.locator('svg polyline.lc-line')).toHaveCount(2)
  await expect(powerCard.locator('.lc-keys')).toContainText('ปั๊มน้ำ')
  await expect(powerCard.locator('.lc-keys')).toContainText('ชิลเลอร์')
  await expect(powerCard.locator('.lc-rv.dual')).toContainText('W')
  await expect(powerCard.locator('.gr-pwr-meta')).toContainText('กำลังไฟสูงสุด')
  await expect(powerCard.locator('.gr-pwr-meta')).toContainText('W')
  await expect(powerCard.getByRole('link', { name: /เต็มจอ/ })).toHaveAttribute('href', '/graph/full?k=power&r=24h')

  await page.getByRole('radio', { name: 'อุณหภูมิ' }).click()
  await expect(page).toHaveURL(/\/graph\?k=temp&r=24h$/)
})

test('G4 /graph/full opens full-screen for temp and power without table, switches range, and closes back to /graph', async ({ page, request }) => {
  const now = Date.now()
  await setHistory(request, 'pt100_temp_c', [
    ...series(now - 7 * DAY_MS, now - 2 * DAY_MS, HOUR_MS, () => 26.4),
    ...series(now - 2 * DAY_MS + 5 * 60_000, now, 5 * 60_000, () => 26.4),
  ])
  await setHistory(request, 'pump_energy_wh', meterHistory(7 * 24, 100, now))
  await setHistory(request, 'chiller_energy_wh', meterHistory(7 * 24, 50, now))
  await setHistory(request, 'pump_power_w', [
    ...series(now - 7 * DAY_MS, now - 2 * DAY_MS, HOUR_MS, () => 185),
    ...series(now - 2 * DAY_MS + 5 * 60_000, now, 5 * 60_000, () => 185),
  ])
  await setHistory(request, 'chiller_power_w', [
    ...series(now - 7 * DAY_MS, now - 2 * DAY_MS, HOUR_MS, () => 640),
    ...series(now - 2 * DAY_MS + 5 * 60_000, now, 5 * 60_000, () => 640),
  ])
  await signInAny(page, accounts.customer)

  await page.goto('/graph?k=temp&r=24h')
  await page.getByRole('link', { name: /เต็มจอ/ }).click()
  await expect(page).toHaveURL(/\/graph\/full\?k=temp&r=24h$/)
  await expect(page.locator('.gfull .lc-plot')).toBeVisible()
  await expect(page.locator('details.lc-tbl')).toHaveCount(0)

  await page.getByRole('radio', { name: '7 วัน' }).click()
  await expect(page).toHaveURL(/\/graph\/full\?k=temp&r=7d$/)

  await page.getByRole('button', { name: 'กลับ' }).click()
  await expect(page).toHaveURL(/\/graph\?k=temp&r=7d$/)

  // Power full-screen shows dual-line Watt chart + energy header without table
  await page.goto('/graph?k=power&r=24h')
  await page.getByRole('link', { name: /เต็มจอ/ }).click()
  await expect(page).toHaveURL(/\/graph\/full\?k=power&r=24h$/)
  await expect(page.locator('.gfull .lc-plot')).toBeVisible()
  await expect(page.locator('.gfull svg polyline.lc-line')).toHaveCount(2)
  await expect(page.locator('.gfull .lc-keys')).toContainText('ปั๊มน้ำ')
  await expect(page.locator('.gfull .lc-keys')).toContainText('ชิลเลอร์')
  await expect(page.locator('.gfull .lc-rv.dual')).toContainText('W')
  await expect(page.locator('.gfull .gpwr')).toContainText('kWh')
  await expect(page.locator('details.lc-tbl')).toHaveCount(0)

  await page.getByRole('button', { name: 'กลับ' }).click()
  await expect(page).toHaveURL(/\/graph\?k=power&r=24h$/)
})

test('G5 desktop overview chart pickers and desktop /graph bento layout work at 1280x800', async ({ page, request }) => {
  const now = Date.now()
  await setHistory(request, 'pt100_temp_c', series(now - 31 * DAY_MS, now, HOUR_MS, () => 26.4))
  await setHistory(request, 'water_ph', series(now - 31 * DAY_MS, now, HOUR_MS, () => 7.6))
  await setHistory(request, 'pump_energy_wh', meterHistory(61 * 24, 100, now))
  await setHistory(request, 'chiller_energy_wh', meterHistory(61 * 24, 50, now))
  await setHistory(
    request,
    'pump_power_w',
    series(now - 31 * DAY_MS, now, HOUR_MS, (ts) => 180 + (Math.floor(ts / HOUR_MS) % 8)),
  )
  await setHistory(
    request,
    'chiller_power_w',
    series(now - 31 * DAY_MS, now, HOUR_MS, (ts) => (new Date(ts).getHours() >= 8 && new Date(ts).getHours() <= 19 ? 680 : 190)),
  )
  await setHistory(
    request,
    'relay1_on',
    series(now - 31 * DAY_MS, now, 6 * HOUR_MS, (ts) => ((Math.floor(ts / (6 * HOUR_MS)) % 4) < 3 ? 1 : 0)),
  )
  await setHistory(
    request,
    'cooling_on',
    series(now - 31 * DAY_MS, now, 6 * HOUR_MS, (ts) => ((Math.floor(ts / (6 * HOUR_MS)) % 2) === 0 ? 1 : 0)),
  )
  await setHistory(
    request,
    'wash_running',
    series(now - 31 * DAY_MS, now, 6 * HOUR_MS, (ts) => ((Math.floor(ts / (6 * HOUR_MS)) % 4) === 0 ? 1 : 0)),
  )

  await page.setViewportSize({ width: 1280, height: 800 })
  await signInAny(page, accounts.customer)
  await expect(page).toHaveURL(/\/pond\/pond-/)

  // PondDesk overview 8-col chart widget pickers
  const tempWidget = page.getByRole('group', { name: 'อุณหภูมิน้ำ' })
  await expect(tempWidget.getByRole('radiogroup', { name: 'เลือกค่าที่ดู' })).toBeVisible()
  await expect(tempWidget.getByRole('radiogroup', { name: 'ช่วงเวลา' })).toBeVisible()
  await expect(tempWidget.getByRole('link', { name: /เปิดแบบเต็ม/ })).toHaveAttribute('href', '/graph?k=temp&r=24h')

  await tempWidget.getByRole('radio', { name: 'pH' }).click()
  const phWidget = page.getByRole('group', { name: 'ค่า pH' })
  await expect(phWidget.locator('.lc-plot')).toBeVisible()
  await expect(phWidget.getByRole('link', { name: /เปิดแบบเต็ม/ })).toHaveAttribute('href', '/graph?k=ph&r=24h')

  await phWidget.getByRole('radio', { name: 'ไฟฟ้า' }).click()
  const powerWidget = page.getByRole('group', { name: 'ไฟฟ้า' })
  await powerWidget.getByRole('radio', { name: '7 วัน' }).click()
  await expect(powerWidget.locator('svg polyline.lc-line')).toHaveCount(2)
  await expect(powerWidget.locator('.lc-keys')).toContainText('ปั๊มน้ำ')
  await expect(powerWidget.locator('.lc-keys')).toContainText('ชิลเลอร์')
  await expect(powerWidget.locator('.lc-rv.dual')).toContainText('W')
  await expect(powerWidget.locator('.gpwr')).toContainText('kWh')
  await expect(powerWidget.locator('.lc-rb.hcc').first()).toBeVisible()
  await powerWidget.getByRole('link', { name: /เปิดแบบเต็ม/ }).click()

  // Desktop /graph layout (7d)
  await expect(page).toHaveURL(/\/graph\?k=power&r=7d$/)
  await expect(page.getByRole('heading', { name: 'กราฟ · บ่อหน้าบ้าน' })).toBeVisible()
  // powerCost is archived: 3 power KPIs (kWh total, pump, chiller — no estimated baht KPI)
  await expect(page.locator('.kpi')).toHaveCount(3)
  const mainChart = page.locator('.wg.c8')
  await expect(mainChart).toBeVisible()
  await expect(mainChart.locator('svg polyline.lc-line')).toHaveCount(2)
  await expect(mainChart.locator('.lc-keys')).toContainText('ปั๊มน้ำ')
  await expect(mainChart.locator('.lc-keys')).toContainText('ชิลเลอร์')
  await expect(mainChart.locator('.lc-rv.dual')).toContainText('W')
  await expect(mainChart.locator('.lc-rb.hcc').first()).toBeVisible()
  await expect(mainChart.locator('.lc-rb.hcc').first().locator('i')).toHaveCount(7)
  await expect(mainChart.getByRole('link', { name: /เต็มจอ/ })).toHaveAttribute('href', '/graph/full?k=power&r=7d')

  const side = page.locator('.gr-side')
  await expect(side.getByText('เครื่องทำงานช่วงนี้')).toBeVisible()
  await expect(side.getByText('รายละเอียดมิเตอร์')).toBeVisible()
  await expect(side).toContainText('กำลังไฟสูงสุด')

  // Switch to 30 วัน -> 30d intensity cells (.lc-rb.hcc.sm)
  await page.getByRole('radio', { name: '30 วัน' }).click()
  await expect(page).toHaveURL(/\/graph\?k=power&r=30d$/)
  await expect(page.locator('.kpi')).toHaveCount(3)
  await expect(mainChart.locator('.lc-rb.hcc.sm').first()).toBeVisible()
  await expect(mainChart.locator('.lc-rb.hcc.sm').first().locator('i')).toHaveCount(30)
})
