import { expect, test, type Page } from '@playwright/test'
import { accounts, callsOf, expectNoSideScroll, mock, mainOf, resetMock, safeHero, signIn, signInAny, watchErrors } from './helpers'

const A = 'pond-a'
const DONE = 'ปั๊มทำงานแล้ว'
const FAILED = 'ยังเปิดปั๊มไม่ได้'
const pumpButton = (page: Page) => page.locator('[data-card-action]')
/** the pump card of the phone's pond page */
const pumpCard = (page: Page) => page.locator('.card', { has: pumpButton(page) })
const done = (page: Page) => page.getByRole('heading', { name: DONE })
const failed = (page: Page) => page.getByRole('heading', { name: FAILED })
const backToPond = (page: Page) => page.getByRole('link', { name: 'กลับหน้าบ่อ' })
/** the hero's "ดู" button while the pump is locked: it opens the pump page */
const seeLock = (page: Page) => page.getByRole('status').filter({ hasText: 'ปั๊ม' }).getByRole('button', { name: 'ดู' })

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  errors = watchErrors(page)
})
test.afterEach(async ({ page }) => {
  expect(errors, 'uncaught page errors').toEqual([])
  await expectNoSideScroll(page)
})

const LOCKED = { dry_run_state: 'locked', dry_run_trips: 3, flow_on: false, relay1_on: false }
const RUNNING = { dry_run_state: 'monitor', dry_run_trips: 0, flow_on: true, relay1_on: true, pump_is_running: true, pump_phase: 'ON' }
// a pump the owner stopped: the real board sends pump_is_running false and phase IDLE (a resting schedule keeps pump_is_running true)
const STOPPED = { dry_run_state: 'monitor', flow_on: false, relay1_on: false, pump_is_running: false, pump_phase: 'IDLE', pump_countdown_sec: 0 }

type Req = Parameters<typeof mock>[0]

// push (not device) stamps the values once, as a real board's values keep the time they were sent;
// a plain device value is re-stamped on every read, which the flow check would take for a new change
const setPump = (request: Req, telemetry: Record<string, unknown>) => mock(request, 'push', { id: A, telemetry })

async function lockPond(request: Req) {
  await mock(request, 'device', { id: A, alarms: [{ type: 'rule_65001', severity: 'CRITICAL', name: 'ปั๊มเดินแห้ง' }] })
  await setPump(request, LOCKED)
}

test('P7 dry-run lock: the hero leads to the unlock, unlock sends exactly the right commands, the lock clears', async ({ page, request }) => {
  await lockPond(request)
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: RUNNING })
  await signInAny(page)
  await expect(pumpButton(page)).toHaveClass(/locked/)
  await expect(pumpButton(page)).toBeEnabled()
  await seeLock(page).click()
  await expect(page).toHaveURL(/\/pump$/)
  const card = page.getByRole('group', { name: 'ปั๊มถูกล็อก' })
  await expect(card).toBeVisible()
  await expectNoSideScroll(page)
  await card.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }).click()
  await expect(done(page)).toBeVisible({ timeout: 10_000 })
  // no dry-run alarm in the status reply: status, then start, once each
  expect((await callsOf(request)).map((c) => c.method)).toEqual(['alarms.status', 'pump.start'])
  await backToPond(page).click()
  // the mock still lists the old rule_65001 alarm: the board's own state says it is not locked
  await expect(safeHero(page)).toBeVisible({ timeout: 3000 })
  await expect(page.getByText('ต้องแก้ตอนนี้')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('P7b unlock with a dry-run alarm in the board status acknowledges it before the start', async ({ page, request }) => {
  await lockPond(request)
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: RUNNING })
  await mock(request, 'rpc', { id: A, mode: { status: 200, body: { ok: true, active: [{ rule_id: 65001, dry_run: true }] } } })
  await signInAny(page)
  await seeLock(page).click()
  await page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }).click()
  await expect(done(page)).toBeVisible({ timeout: 10_000 })
  const calls = await callsOf(request)
  expect(calls.map((c) => c.method)).toEqual(['alarms.status', 'alarms.ack', 'pump.start'])
  expect(calls[1].params).toEqual({ id: 65001 })
})

test('P8 unlock while the board is offline says so in Thai and settles', async ({ page, request }) => {
  await lockPond(request)
  await mock(request, 'rpc', { id: A, mode: 'offline' })
  await signInAny(page)
  await seeLock(page).click()
  await page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'ติดต่อบอร์ดไม่ได้ ยังไม่ได้ทำ' })).toBeVisible({ timeout: 5000 })
  await expect(page.getByRole('heading', { name: DONE })).toHaveCount(0)
  await expect(failed(page)).toBeVisible()
  await backToPond(page).click()
  await seeLock(page).click()
  const again = page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })
  await expect(again).toBeEnabled({ timeout: 2000 })
  await expect(again).not.toHaveAttribute('aria-busy', /.+/)
})

test('P9 start: relay and flow on show success; a double tap sends one start', async ({ page, request }) => {
  await setPump(request, STOPPED)
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: RUNNING })
  await signInAny(page)
  await expect(pumpCard(page)).toContainText('หยุดอยู่')
  await pumpButton(page).dblclick()
  await expect(done(page)).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(500)
  const starts = (await callsOf(request)).filter((c) => c.method === 'pump.start')
  expect(starts).toHaveLength(1)
})

test('P10 start with no reply from the board: message, settles, nothing says it runs', async ({ page, request }) => {
  await setPump(request, STOPPED)
  await mock(request, 'rpc', { id: A, mode: 'timeout' })
  await signInAny(page)
  await pumpButton(page).click()
  await expect(page.getByRole('alert').filter({ hasText: 'บอร์ดยังไม่ตอบ ยังไม่ได้ทำ' })).toBeVisible({ timeout: 6000 })
  await expect(failed(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: DONE })).toHaveCount(0)
  await backToPond(page).click()
  await expect(pumpButton(page)).toBeEnabled({ timeout: 2000 })
  await expect(pumpButton(page)).not.toHaveAttribute('aria-busy', /.+/)
  await expect(pumpCard(page)).toContainText('หยุดอยู่')
  await expect(pumpCard(page)).not.toContainText('ทำงาน')
})

test('P11 start while the request hangs: the app gives up by itself with a message', async ({ page, request }) => {
  test.setTimeout(45_000)
  await setPump(request, STOPPED)
  await mock(request, 'rpc', { id: A, mode: 'hang' })
  await signInAny(page)
  await pumpButton(page).click()
  await expect(page.getByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: /\S/ }).first()).toBeVisible({ timeout: 26_000 })
  await expect(failed(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: DONE })).toHaveCount(0)
  await backToPond(page).click()
  await expect(pumpButton(page)).toBeEnabled({ timeout: 2000 })
})

test('P12 stop sheet: every choice sends one stop with its params; cancel sends nothing', async ({ page, request }) => {
  await signInAny(page)
  await expect(pumpCard(page)).toContainText('ทำงาน')
  const expected: Array<[string, string, Record<string, unknown>]> = [
    ['15 นาที', 'pump.control', { system: 'water', action: 'stop', resume_after_min: 15 }],
    ['30 นาที', 'pump.control', { system: 'water', action: 'stop', resume_after_min: 30 }],
    ['1 ชั่วโมง', 'pump.control', { system: 'water', action: 'stop', resume_after_min: 60 }],
    ['จนกว่าจะสั่งเปิด', 'pump.stop', {}],
  ]
  let n = 0
  for (const [label, method, params] of expected) {
    await pumpButton(page).click()
    const sheet = page.getByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
    await expect(sheet).toBeVisible()
    await expectNoSideScroll(page)
    // one tap on a row sends it
    await sheet.getByRole('radio', { name: new RegExp(`^${label}`) }).click()
    await expect(sheet).toHaveCount(0, { timeout: 5000 })
    n += 1
    await expect.poll(async () => (await callsOf(request)).length).toBe(n)
    const calls = await callsOf(request)
    expect(calls[n - 1].method).toBe(method)
    expect(calls[n - 1].params).toEqual(params)
    await expect(page.getByRole('status').filter({ hasText: 'หยุดปั๊มน้ำแล้ว' }).last()).toBeVisible()
  }
  // cancel
  await pumpButton(page).click()
  await expect(page.getByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await callsOf(request)).toHaveLength(n)
})

test('P13 cooling page shows the board values and the back arrow returns to the pond', async ({ page }) => {
  await signIn(page)
  const pondUrl = page.url()
  await page.getByRole('button', { name: 'ชิลเลอร์', exact: true }).click()
  await expect(page).toHaveURL(/\/cooling$/)
  await expect(page.getByRole('heading', { name: 'ชิลเลอร์' })).toBeVisible()
  const top = page.locator('.ptx2')
  await expect(top).toContainText('ทำงาน')
  await expect(top).toContainText('กำลังทำความเย็น')
  await expect(top).toContainText('แรง 60% · น้ำ 26.4°')
  const kv = page.getByRole('region', { name: 'ตอนนี้' })
  await expect(kv).toContainText('620 W')
  await expect(kv).toContainText('ปกติ')
  await expectNoSideScroll(page)
  await page.getByRole('button', { name: 'กลับ' }).click()
  await expect(page).toHaveURL(pondUrl)
  await expect(safeHero(page)).toBeVisible()
})

test('P14 no side scroll at 375 px on pond, water, pump, cooling, wash, power, working and offline screens', async ({ page, request }) => {
  await signIn(page)
  await expectNoSideScroll(page)
  const base = new URL(page.url()).pathname
  for (const sub of ['/water/temp', '/water/ph', '/pump', '/cooling', '/wash', '/power']) {
    await page.goto(base + sub)
    await expect(page.locator('main .card, main section').first()).toBeVisible()
    await expectNoSideScroll(page)
  }
  await page.goto(`${base}/working/start`)
  await expectNoSideScroll(page)
  await mock(request, 'device', { id: A, active: false })
  await page.goto(base)
  await expect(page.getByRole('status').filter({ hasText: 'บอร์ดไม่ตอบ' })).toBeVisible()
  await expectNoSideScroll(page)
  for (const sub of ['/pump', '/wash', '/power']) {
    await page.goto(base + sub)
    await expect(mainOf(page)).toBeVisible()
    await expectNoSideScroll(page)
  }
})

test('P16 after a stop, the pond switcher is not under the stop toast: every pond link is clickable and nothing starts the pump', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  await expect(pumpCard(page)).toContainText('ทำงาน')
  await pumpButton(page).click()
  await page.getByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' }).getByRole('radio', { name: /^15 นาที/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'หยุดปั๊มน้ำแล้ว' }).last()).toBeVisible()
  await page.locator('button.atbtn').click()
  const links = page.getByRole('dialog', { name: 'เลือกบ่อ' }).getByRole('radio')
  await expect(links).toHaveCount(2)
  for (let i = 0; i < 2; i++) await links.nth(i).click({ trial: true, timeout: 3000 })
  const calls = await callsOf(request)
  expect(calls.map((c) => c.method)).not.toContain('pump.start')
})

// ---- F phase 1: the three window sizes ------------------------------------------------------------------------------
const SIZES = [['390', 390, 844], ['768', 768, 900], ['1440', 1440, 900]] as const

/** The pump's own page: the round button on the phone, the widget's Drawer on narrow and desk. Returns the area to look in. */
async function openPumpPage(page: Page, width: number) {
  if (width < 768) return page
  await page.getByRole('button', { name: 'ปั๊มน้ำ', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'ปั๊มน้ำ' })
  await expect(drawer).toBeVisible()
  return drawer
}

for (const [name, width, height] of SIZES) {
  test(`P18 ${name} px: login → pond → start the pump → success`, async ({ page, request }) => {
    await page.setViewportSize({ width, height })
    await setPump(request, STOPPED)
    await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: RUNNING })
    await signInAny(page)
    if (width < 768) await pumpButton(page).click()
    else {
      const area = await openPumpPage(page, width)
      await area.getByRole('button', { name: 'เปิดปั๊มน้ำ' }).click()
    }
    await expect(done(page)).toBeVisible({ timeout: 10_000 })
    expect((await callsOf(request)).filter((c) => c.method === 'pump.start')).toHaveLength(1)
  })

  test(`P19 ${name} px: wash stop then start sends the two commands`, async ({ page, request }) => {
    await page.setViewportSize({ width, height })
    // the board is waiting for its next wash round
    await setPump(request, { wash_running: true, wash_phase: 'OFF', wash_countdown_sec: 6300 })
    await signInAny(page)
    await (width < 768
      ? page.getByRole('button', { name: 'ล้างกรอง', exact: true })
      : page.getByRole('group', { name: 'อุปกรณ์อื่น' }).getByRole('button', { name: /^ล้างกรอง/ })
    ).click()
    await expect(page).toHaveURL(/\/wash$/)
    const area = width < 768 ? page : page.getByRole('dialog', { name: 'ล้างกรอง' })
    await area.getByRole('button', { name: 'หยุดรอบล้างกรอง' }).click()
    // busy until the board reports what was asked
    await expect(area.getByRole('button', { name: /กำลังส่งไปที่บอร์ด/ })).toBeVisible()
    await setPump(request, { wash_running: false, wash_phase: 'IDLE', wash_countdown_sec: 0 })
    await expect(page.getByRole('status').filter({ hasText: 'หยุดรอบล้างกรองแล้ว' }).last()).toBeVisible({ timeout: 10_000 })
    await area.getByRole('button', { name: 'เริ่มรอบล้างกรอง' }).click()
    await expect(area.getByRole('button', { name: /กำลังส่งไปที่บอร์ด/ })).toBeVisible()
    await setPump(request, { wash_running: true, wash_phase: 'ON', wash_countdown_sec: 180 })
    await expect(page.getByRole('status').filter({ hasText: 'เริ่มรอบล้างกรองแล้ว' }).last()).toBeVisible({ timeout: 10_000 })
    const washes = (await callsOf(request)).filter((c) => c.method === 'pump.control')
    expect(washes.map((c) => c.params)).toEqual([
      { system: 'wash', action: 'stop' },
      { system: 'wash', action: 'start' },
    ])
  })
}

test('P18b 1440 px: desktop round pump button handles stop sheet, start drawer, and locked drawer', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await signInAny(page)

  // 1. running -> StopSheet -> 30 นาที
  await expect(pumpButton(page)).toHaveAttribute('aria-pressed', 'true')
  await pumpButton(page).click()
  const sheet = page.getByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
  await expect(sheet).toBeVisible()
  await sheet.getByRole('radio', { name: /^30 นาที/ }).click()
  await expect(sheet).toHaveCount(0, { timeout: 5000 })
  await expect.poll(async () => (await callsOf(request)).length).toBe(1)
  const stopCall = (await callsOf(request))[0]
  expect(stopCall.method).toBe('pump.control')
  expect(stopCall.params).toEqual({ system: 'water', action: 'stop', resume_after_min: 30 })

  // 2. stopped -> pump.start + Drawer shows ปั๊มทำงานแล้ว
  await setPump(request, STOPPED)
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: RUNNING })
  await expect(pumpButton(page)).toHaveAttribute('aria-pressed', 'false')
  await pumpButton(page).click()
  const drawer = page.getByRole('dialog', { name: 'ปั๊มน้ำ' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('heading', { name: DONE })).toBeVisible({ timeout: 10_000 })
  expect((await callsOf(request)).filter((c) => c.method === 'pump.start')).toHaveLength(1)
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)

  // 3. locked -> opens Pump Drawer on /pond/pond-a/pump without sending pump.start
  await lockPond(request)
  await expect(pumpButton(page)).toHaveClass(/locked/)
  await expect(pumpButton(page)).toBeEnabled()
  await pumpButton(page).click()
  await expect(page).toHaveURL(/\/pond\/pond-a\/pump$/)
  await expect(page.getByRole('dialog', { name: 'ปั๊มน้ำ' })).toBeVisible()
  expect((await callsOf(request)).filter((c) => c.method === 'pump.start')).toHaveLength(1)
})
