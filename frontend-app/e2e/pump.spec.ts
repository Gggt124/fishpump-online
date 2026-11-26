import { expect, test, type Page } from '@playwright/test'
import { accounts, callsOf, expectNoSideScroll, mock, resetMock, signIn, signInAny, watchErrors } from './helpers'

const A = 'pond-a'
const DONE = 'ปั๊มน้ำทำงานแล้ว น้ำไหลปกติ'
const FAILED = 'ยังเปิดปั๊มไม่ได้'
const pumpTile = (page: Page) => page.getByRole('button', { name: /^ปั๊มน้ำ/ })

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

test('P7 dry-run lock: danger card, unlock sends exactly the right commands, card clears', async ({ page, request }) => {
  await lockPond(request)
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: RUNNING })
  await signInAny(page)
  const card = page.getByRole('alert').filter({ hasText: 'ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก' })
  await expect(card).toBeVisible()
  await expectNoSideScroll(page)
  await card.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }).click()
  await expect(page.getByText(DONE)).toBeVisible({ timeout: 10_000 })
  // no dry-run alarm in the status reply: status, then start, once each
  expect((await callsOf(request)).map((c) => c.method)).toEqual(['alarms.status', 'pump.start'])
  await page.getByRole('link', { name: 'กลับไปหน้าบ่อ' }).click()
  // the mock still lists the old rule_65001 alarm: the board's own state says it is not locked
  await expect(page.getByRole('heading', { name: 'ปลาปลอดภัย' })).toBeVisible({ timeout: 3000 })
  await expect(page.getByText('ต้องแก้ตอนนี้')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('P7b unlock with a dry-run alarm in the board status acknowledges it before the start', async ({ page, request }) => {
  await lockPond(request)
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: RUNNING })
  await mock(request, 'rpc', { id: A, mode: { status: 200, body: { ok: true, active: [{ rule_id: 65001, dry_run: true }] } } })
  await signInAny(page)
  await page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }).click()
  await expect(page.getByText(DONE)).toBeVisible({ timeout: 10_000 })
  const calls = await callsOf(request)
  expect(calls.map((c) => c.method)).toEqual(['alarms.status', 'alarms.ack', 'pump.start'])
  expect(calls[1].params).toEqual({ id: 65001 })
})

test('P8 unlock while the board is offline says so in Thai and settles', async ({ page, request }) => {
  await lockPond(request)
  await mock(request, 'rpc', { id: A, mode: 'offline' })
  await signInAny(page)
  await page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'ติดต่อบอร์ดไม่ได้ ยังไม่ได้ทำ' })).toBeVisible({ timeout: 5000 })
  await expect(page.getByText(DONE)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: FAILED })).toBeVisible()
  await page.getByRole('link', { name: 'กลับไปหน้าบ่อ' }).click()
  const again = page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })
  await expect(again).toBeEnabled({ timeout: 2000 })
  await expect(again).not.toHaveAttribute('aria-busy', /.+/)
})

test('P9 start: relay and flow on show success; a double tap sends one start', async ({ page, request }) => {
  await setPump(request, STOPPED)
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: RUNNING })
  await signInAny(page)
  await expect(pumpTile(page)).toContainText('หยุดอยู่')
  await pumpTile(page).dblclick()
  await expect(page.getByText(DONE)).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(500)
  const starts = (await callsOf(request)).filter((c) => c.method === 'pump.start')
  expect(starts).toHaveLength(1)
})

test('P10 start with no reply from the board: message, settles, nothing says it runs', async ({ page, request }) => {
  await setPump(request, STOPPED)
  await mock(request, 'rpc', { id: A, mode: 'timeout' })
  await signInAny(page)
  await pumpTile(page).click()
  await expect(page.getByRole('alert').filter({ hasText: 'บอร์ดยังไม่ตอบ ยังไม่ได้ทำ' })).toBeVisible({ timeout: 6000 })
  await expect(page.getByRole('heading', { name: FAILED })).toBeVisible()
  await expect(page.getByText(DONE)).toHaveCount(0)
  await page.getByRole('link', { name: 'กลับไปหน้าบ่อ' }).click()
  await expect(pumpTile(page)).toBeEnabled({ timeout: 2000 })
  await expect(pumpTile(page)).toContainText('หยุดอยู่')
  await expect(pumpTile(page)).not.toContainText('ทำงาน')
})

test('P11 start while the request hangs: the app gives up by itself with a message', async ({ page, request }) => {
  test.setTimeout(45_000)
  await setPump(request, STOPPED)
  await mock(request, 'rpc', { id: A, mode: 'hang' })
  await signInAny(page)
  await pumpTile(page).click()
  await expect(page.getByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible({ timeout: 26_000 })
  await expect(page.getByRole('heading', { name: FAILED })).toBeVisible()
  await expect(page.getByText(DONE)).toHaveCount(0)
  await page.getByRole('link', { name: 'กลับไปหน้าบ่อ' }).click()
  await expect(pumpTile(page)).toBeEnabled({ timeout: 2000 })
})

test('P12 stop sheet: every choice sends one stop with its params; cancel sends nothing', async ({ page, request }) => {
  await signInAny(page)
  await expect(pumpTile(page)).toContainText('ทำงาน')
  const expected: Array<[string, string, Record<string, unknown>]> = [
    ['15 นาที', 'pump.control', { system: 'water', action: 'stop', resume_after_min: 15 }],
    ['30 นาที', 'pump.control', { system: 'water', action: 'stop', resume_after_min: 30 }],
    ['1 ชั่วโมง', 'pump.control', { system: 'water', action: 'stop', resume_after_min: 60 }],
    ['หยุดจนกว่าจะเปิดเอง', 'pump.stop', {}],
  ]
  let n = 0
  for (const [label, method, params] of expected) {
    await pumpTile(page).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByText('หยุดปั๊มน้ำไหม?')).toBeVisible()
    await expectNoSideScroll(page)
    await sheet.getByRole('radio', { name: label }).click()
    await sheet.getByRole('button', { name: /^หยุดปั๊ม/ }).click()
    await expect(sheet).toHaveCount(0, { timeout: 5000 })
    n += 1
    const calls = await callsOf(request)
    expect(calls).toHaveLength(n)
    expect(calls[n - 1].method).toBe(method)
    expect(calls[n - 1].params).toEqual(params)
    await expect(page.getByRole('status').filter({ hasText: 'หยุดปั๊มน้ำแล้ว' })).toBeVisible()
  }
  // cancel
  await pumpTile(page).click()
  await page.getByRole('dialog').getByRole('button', { name: 'ไม่หยุด' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await callsOf(request)).toHaveLength(n)
})

test('P13 cooling page shows the board values and the back link returns to the pond', async ({ page }) => {
  await signIn(page)
  const pondUrl = page.url()
  await page.getByRole('button', { name: /^ความเย็น/ }).click()
  await expect(page).toHaveURL(/\/cooling$/)
  await expect(page.getByRole('heading', { name: 'กำลังทำความเย็น' })).toBeVisible()
  await expect(page.getByText('แรง 60% · น้ำ 26.4°')).toBeVisible()
  await expect(page.getByText('620 W')).toBeVisible()
  await expect(page.getByText('ปกติ', { exact: true })).toBeVisible()
  await expectNoSideScroll(page)
  await page.getByRole('link', { name: 'กลับไปหน้าบ่อ' }).click()
  await expect(page).toHaveURL(pondUrl)
  await expect(page.getByRole('heading', { name: 'ปลาปลอดภัย' })).toBeVisible()
})

test('P14 no side scroll at 375 px on pond, pump, cooling, working and offline screens', async ({ page, request }) => {
  await signIn(page)
  await expectNoSideScroll(page)
  const base = new URL(page.url()).pathname
  for (const sub of ['/pump', '/cooling']) {
    await page.goto(base + sub)
    await expect(page.locator('main.body h2').first()).toBeVisible()
    await expectNoSideScroll(page)
  }
  await page.goto(`${base}/working/start`)
  await expectNoSideScroll(page)
  await mock(request, 'device', { id: A, active: false })
  await page.goto(base)
  await expect(page.getByRole('heading', { name: 'ติดต่อบ่อไม่ได้' })).toBeVisible()
  await expectNoSideScroll(page)
})

test('P16 after a stop, the pond switcher is not under the stop toast: every pond link is clickable and nothing starts the pump', async ({ page, request }) => {
  await signInAny(page, accounts.customer)
  await expect(pumpTile(page)).toContainText('ทำงาน')
  await pumpTile(page).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: /^หยุดปั๊ม/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'หยุดปั๊มน้ำแล้ว' })).toBeVisible()
  await page.getByRole('button', { name: /แตะเพื่อเลือกบ่อ/ }).click()
  const links = page.getByRole('dialog').getByRole('link')
  await expect(links).toHaveCount(2)
  for (let i = 0; i < 2; i++) await links.nth(i).click({ trial: true, timeout: 3000 })
  const calls = await callsOf(request)
  expect(calls.map((c) => c.method)).not.toContain('pump.start')
})
