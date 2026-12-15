// The owner's remaining manual bench steps (docs/bench-test-frontend-3a-manual.md), simulated against the mock:
// phone offline, phone asleep, board unplugged, email links and so on. These read what the owner reads (text, roles).
// Timings seen are printed as "[B1] ..." lines.
import { expect, test, type APIRequestContext, type Page, type Request } from '@playwright/test'
import policy from '../../thingsboard/rpc_policy.json' with { type: 'json' }
import {
  accounts, allCalls, mainOf, safeHero, tabOf, BARE_BOARD, callsOf, loginButton, mock, resetMock, seedBoard, seedShop, signInAny, signInShop, submitLogin, openLogin, watchErrors,
  type Account,
} from './helpers'

const A = 'pond-a'
const SAFE = 'ปลาปลอดภัย'
const WATCH = 'ต้องดู'
const OLD = 'ค่าเก่า ยังไม่รู้สถานะตอนนี้'
const GONE = 'บอร์ดไม่ตอบ'
const DONE = 'ปั๊มทำงานแล้ว'
const FAILED = 'ยังเปิดปั๊มไม่ได้'

const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
/** the pond hero is a status line (F), not a heading */
const hero = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text })
const pumpButton = (page: Page) => page.locator('[data-card-action]')
const pumpCard = (page: Page) => page.locator('.card', { has: pumpButton(page) })
const backToPond = (page: Page) => page.getByRole('link', { name: 'กลับหน้าบ่อ' })
/** the hero's "ดู" while the pump is locked: it opens the pump page, where the unlock is */
const seeLock = (page: Page) => page.getByRole('status').getByRole('button', { name: 'ดู' })
const gauge = (page: Page, name: string) => page.getByRole('img', { name: new RegExp(name) })
const say = (id: string, text: string) => console.log(`[${id}] ${text}`)
const secs = (t0: number) => `${((Date.now() - t0) / 1000).toFixed(1)} s`

type Req = APIRequestContext
/** push (not device) stamps the values once, as a real board's values keep the time they were sent */
const push = (request: Req, telemetry: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  mock(request, 'push', { id: A, telemetry, ...extra })

/** Sign in and open pond A (the customer has two ponds; A is the one with the bench state). */
async function openPondA(page: Page, account: Account = accounts.customer) {
  await signInAny(page, account)
  await page.goto(`/pond/${A}`)
  await expect(mainOf(page)).toBeVisible()
}

/**
 * The phone's network. Chromium's offline emulation blocks new requests but leaves an open WebSocket standing,
 * and a real phone loses it, so the live socket is routed through here and cut with the network.
 * Install before the page loads.
 */
async function phoneNetwork(page: Page) {
  const open = new Set<{ close(): void }>()
  let offline = false
  await page.routeWebSocket(/\/api\/ws/, (ws) => {
    if (offline) return void ws.close()
    const server = ws.connectToServer()
    open.add(ws)
    open.add(server)
    ws.onClose(() => open.delete(ws))
  })
  return {
    async off() {
      offline = true
      await page.context().setOffline(true)
      for (const w of open) w.close()
      open.clear()
    },
    async on() {
      offline = false
      await page.context().setOffline(false)
    },
  }
}

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  await page.setViewportSize({ width: 360, height: 800 })
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'uncaught page errors').toEqual([])
})

test('B1 the phone loses its internet: old values, never safe; back online it recovers by itself', async ({ page, request }) => {
  test.setTimeout(90_000)
  const net = await phoneNetwork(page)
  await mock(request, 'device', { id: A, telemetry: BARE_BOARD })
  await openPondA(page)
  await expect(hero(page, WATCH)).toBeVisible()
  const t0 = Date.now()
  await net.off()
  await expect(hero(page, OLD)).toBeVisible({ timeout: 15_000 })
  say('B1', `heading "${OLD}" after ${secs(t0)} offline`)
  await expect(page.locator('.strip.off')).toContainText('มือถือไม่มีอินเทอร์เน็ต')
  await expect(page.getByText(SAFE)).toHaveCount(0)
  await expect(hero(page, WATCH)).toHaveCount(0)

  const t1 = Date.now()
  await net.on()
  await expect(hero(page, WATCH)).toBeVisible({ timeout: 30_000 })
  say('B1', `heading "${WATCH}" back after ${secs(t1)} online`)
  await expect(loginButton(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/pond\/pond-a$/)
  await push(request, { pt100_temp_c: 27.3, pt100_fault: false })
  await expect(gauge(page, 'อุณหภูมิน้ำ 27.3')).toBeVisible({ timeout: 5000 })
  await expect(page.getByText(SAFE)).toHaveCount(0)
})

test('B2 the phone sleeps with an expiring token: on waking, fresh values and no login page', async ({ page, request }) => {
  test.setTimeout(150_000)
  const net = await phoneNetwork(page)
  const TTL = 15
  await mock(request, 'scenario', { name: 'jwtTtl', sec: TTL })
  await mock(request, 'device', { id: A, telemetry: BARE_BOARD })
  const renewals: Array<{ at: number; status: number }> = []
  page.on('response', (r) => {
    if (r.url().includes('/api/auth/token')) renewals.push({ at: Date.now(), status: r.status() })
  })
  await openPondA(page)
  await expect(hero(page, WATCH)).toBeVisible()

  const setVisible = (visible: boolean) =>
    page.evaluate((v) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'visible' : 'hidden') })
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => !v })
      document.dispatchEvent(new Event('visibilitychange'))
    }, visible)

  // the screen locks: no network, page hidden, and the token (15 s) runs out while asleep
  await net.off()
  await setVisible(false)
  const asleepAt = Date.now()
  await page.waitForTimeout((TTL + 20) * 1000)
  await expect(loginButton(page)).toHaveCount(0)

  // the board kept sending while the phone slept
  await push(request, { pt100_temp_c: 26.8, pt100_fault: false })
  const wake = Date.now()
  await net.on()
  await setVisible(true)
  await expect(gauge(page, 'อุณหภูมิน้ำ 26.8')).toBeVisible({ timeout: 60_000 })
  say('B2', `slept ${((wake - asleepAt) / 1000).toFixed(0)} s (token life ${TTL} s); fresh value after ${secs(wake)} awake`)
  await expect(loginButton(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/pond\/pond-a$/)
  const ok = renewals.filter((r) => r.status === 200 && r.at >= wake)
  expect(ok.length, `successful /api/auth/token calls after waking: ${JSON.stringify(renewals)}`).toBeGreaterThanOrEqual(1)
  // and the page is live again, not just showing one value
  await push(request, { pt100_temp_c: 26.1, pt100_fault: false })
  await expect(gauge(page, 'อุณหภูมิน้ำ 26.1')).toBeVisible({ timeout: 5000 })
})

test('B3 the phone is "online" but the app host is unreachable (4G switch): old values, no login, recovers', async ({ page, request }) => {
  test.setTimeout(90_000)
  await mock(request, 'device', { id: A, telemetry: BARE_BOARD })
  await openPondA(page)
  await expect(hero(page, WATCH)).toBeVisible()
  await mock(request, 'scenario', { name: 'down' })
  const t0 = Date.now()
  expect(await page.evaluate(() => navigator.onLine), 'the phone thinks it is online').toBe(true)
  await expect(hero(page, OLD)).toBeVisible({ timeout: 25_000 })
  say('B3', `heading "${OLD}" after ${secs(t0)} with the host down`)
  await expect(page.getByText(SAFE)).toHaveCount(0)
  await expect(hero(page, WATCH)).toHaveCount(0)
  await expect(loginButton(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/pond\/pond-a$/)
  await mock(request, 'scenario', { name: 'up' })
  const t1 = Date.now()
  await expect(hero(page, WATCH)).toBeVisible({ timeout: 45_000 })
  say('B3', `heading "${WATCH}" back after ${secs(t1)} with the host up`)
  await expect(loginButton(page)).toHaveCount(0)
  await push(request, { pt100_temp_c: 25.5, pt100_fault: false })
  await expect(gauge(page, 'อุณหภูมิน้ำ 25.5')).toBeVisible({ timeout: 5000 })
})

test('B4 the network is lost right after the login answered: an error with retry, never stuck loading', async ({ page, context }) => {
  test.setTimeout(60_000)
  // let the login and "who am I" answers through, then cut the connection before the pond list loads
  await page.route('**/api/auth/user', async (route) => {
    const res = await route.fetch()
    await context.setOffline(true)
    await route.fulfill({ response: res })
  })
  await openLogin(page)
  await submitLogin(page, accounts.customer.email, accounts.customer.password)
  const t0 = Date.now()
  await expect(page.getByRole('alert').filter({ hasText: 'โหลดข้อมูลไม่สำเร็จ' })).toBeVisible({ timeout: 10_000 })
  say('B4', `"โหลดข้อมูลไม่สำเร็จ" after ${secs(t0)}`)
  const retry = page.getByRole('button', { name: 'ลองใหม่' })
  await expect(retry).toBeVisible()
  await expect(page.getByText('กำลังโหลด…')).toHaveCount(0)
  await page.unroute('**/api/auth/user')
  await context.setOffline(false)
  await retry.click()
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 15_000 })
  await expect(safeHero(page)).toBeVisible()
})

test('B5 two devices: signing out on one leaves the other on its pond page', async ({ browser }) => {
  test.setTimeout(60_000)
  const opts = { baseURL: 'http://localhost:5174', viewport: { width: 360, height: 800 }, locale: 'th-TH' }
  const ctxA = await browser.newContext(opts)
  const ctxB = await browser.newContext(opts)
  try {
    const a = await ctxA.newPage()
    const b = await ctxB.newPage()
    await signInAny(a, accounts.customer)
    await signInAny(b, accounts.customer)
    await expect(safeHero(b)).toBeVisible()

    await tabOf(a, 'ตั้งค่า').click()
    await a.getByRole('button', { name: 'ออกจากระบบ' }).click()
    await a.getByRole('dialog').getByRole('button', { name: 'ออกจากระบบ' }).click()
    await expect(loginButton(a)).toBeVisible()

    // B: another tab and back, then a REST refresh
    await tabOf(b, 'ตั้งค่า').click()
    await expect(b.getByRole('button', { name: 'ออกจากระบบ' })).toBeVisible()
    await tabOf(b, 'บ่อ').click()
    await expect(safeHero(b)).toBeVisible()
    await b.reload()
    await expect(safeHero(b)).toBeVisible()
    await expect(b).toHaveURL(/\/pond\/pond-/)
    await expect(loginButton(b)).toHaveCount(0)
    await expect(loginButton(a)).toBeVisible()
    await expect(a).toHaveURL(/\/login/)
  } finally {
    await ctxA.close()
    await ctxB.close()
  }
})

test.describe('B6 the board is unplugged, the whole sequence', () => {
  test('B6 quiet board, commands that fail, inactive, plugged back in', async ({ page, request }) => {
    test.setTimeout(120_000)
    await push(request, BARE_BOARD)
    await openPondA(page)
    await expect(hero(page, WATCH)).toBeVisible()
    await expect(pumpCard(page)).toContainText('หยุดอยู่')

    // 1. the board goes quiet: its values are 2 minutes old, ThingsBoard still says active
    await mock(request, 'device', { id: A, ageSec: 120 })
    await page.reload()
    await expect(hero(page, OLD)).toBeVisible({ timeout: 10_000 })
    await expect(pumpCard(page)).toContainText('ค่าเก่า ·')
    await expect(pumpButton(page)).toBeEnabled()
    await expect(page.getByText(SAFE)).toHaveCount(0)

    // 2. a start while stale: ThingsBoard answers 409, 408 or 504 (which one is unconfirmed on the real one)
    const modes: Array<[string, unknown, string]> = [
      ['409 offline', 'offline', 'ติดต่อบอร์ดไม่ได้ ยังไม่ได้ทำ'],
      ['408 timeout', 'timeout', 'บอร์ดยังไม่ตอบ ยังไม่ได้ทำ ลองใหม่อีกครั้งในอีกสักครู่'],
      ['504', { status: 504, body: { status: 504, message: 'Gateway Timeout', errorCode: 30 } }, 'บอร์ดยังไม่ตอบ ยังไม่ได้ทำ ลองใหม่อีกครั้งในอีกสักครู่'],
    ]
    for (const [label, mode, copy] of modes) {
      await mock(request, 'rpc', { id: A, mode })
      const before = (await callsOf(request)).filter((c) => c.method === 'pump.start').length
      let fromPage = 0
      const count = (r: Request) => {
        if (r.method() === 'POST' && r.url().includes('/api/plugins/rpc/') && r.postData()?.includes('pump.start')) fromPage += 1
      }
      page.on('request', count)
      await pumpButton(page).click()
      const t0 = Date.now()
      await expect(page.getByRole('alert').filter({ hasText: copy })).toBeVisible({ timeout: 8000 })
      say('B6', `${label}: "${copy}" after ${secs(t0)}`)
      await expect(heading(page, FAILED)).toBeVisible()
      await expect(heading(page, 'กำลังเปิดปั๊มน้ำ')).toHaveCount(0)
      await expect(page.locator('.jstep[data-state="now"]')).toHaveCount(0) // no spinner left
      await expect(page.getByText(DONE)).toHaveCount(0)
      // one tap, one start from the app: the page itself asks once. On a 408 that arrives over a reused keep-alive connection
      // Chromium resends the POST on its own (seen 2026-12-01 and again 2026-12-12: up to 3 on the server, none visible to
      // the page); pump.start is idempotent on the board (device-api.md), so the server may count more, the page never
      const sent = (await callsOf(request)).filter((c) => c.method === 'pump.start').length - before
      expect(sent, `${label}: starts that reached the server`).toBeGreaterThanOrEqual(1)
      expect(sent, `${label}: starts that reached the server`).toBeLessThanOrEqual(mode === 'timeout' ? 3 : 1)
      expect(fromPage, `${label}: starts the page sent for one tap`).toBe(1)
      page.off('request', count)
      await backToPond(page).click()
      await expect(pumpButton(page)).toBeEnabled({ timeout: 2000 })
      await expect(pumpCard(page)).toContainText('หยุดอยู่')
      await expect(pumpCard(page)).not.toContainText('ทำงาน')
      await expect(pumpButton(page)).not.toHaveAttribute('aria-busy', /.+/)
    }

    // 3. ThingsBoard marks the board inactive
    await mock(request, 'push', { id: A, telemetry: {}, active: false })
    await expect(hero(page, GONE)).toBeVisible({ timeout: 5000 })
    await expect(pumpButton(page)).toBeDisabled() // an offline board cannot be commanded
    await expect(page.getByText(SAFE)).toHaveCount(0)

    // 4. plugged back in
    await mock(request, 'rpc', { id: A, mode: 'ok' })
    await mock(request, 'push', { id: A, telemetry: BARE_BOARD, active: true })
    await expect(hero(page, WATCH)).toBeVisible({ timeout: 5000 })
    await expect(pumpButton(page)).toBeEnabled()
    await expect(pumpCard(page)).not.toContainText('ค่าเก่า')
    await expect(page.getByRole('button', { name: 'ชิลเลอร์', exact: true })).toBeEnabled()
  })
})

const RUNNING_FLOW = { relay1_on: true, pump_is_running: true, pump_phase: 'ON', flow_on: true }

test('B7 pump start with water on the bench config: working page, then the tile says it runs', async ({ page, request }) => {
  await push(request, BARE_BOARD)
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: RUNNING_FLOW })
  await openPondA(page)
  await expect(pumpCard(page)).toContainText('หยุดอยู่')
  await pumpButton(page).click()
  // the mock answers at once, so the steps may already be done: the working page is the sign
  await expect(page).toHaveURL(/\/working\/start$/)
  await expect(heading(page, DONE)).toBeVisible({ timeout: 10_000 })
  await backToPond(page).click()
  await expect(pumpCard(page)).toContainText('ทำงาน')
})

test('B7b pump start with no water, then the schedule rests it: "opened but no flow", tile says rest and offers stop', async ({ page, request }) => {
  await push(request, BARE_BOARD)
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: { relay1_on: true, pump_is_running: true, pump_phase: 'ON', flow_on: false } })
  await openPondA(page)
  await pumpButton(page).click()
  await expect(heading(page, 'กำลังเปิดปั๊มน้ำ')).toBeVisible()
  await page.waitForTimeout(1500) // the job sees the relay on
  await push(request, { relay1_on: false, pump_phase: 'OFF', pump_is_running: true, dry_run_state: 'monitor' })
  await expect(heading(page, 'ปั๊มเปิดแล้ว แต่ยังไม่เห็นน้ำไหล')).toBeVisible({ timeout: 10_000 })
  await backToPond(page).click()
  await expect(pumpCard(page)).toContainText('พัก')
  // resting between rounds still means "on": the round button offers the stop
  await expect(pumpButton(page)).toHaveAttribute('aria-pressed', 'true')
  const callsBefore = (await callsOf(request)).length
  await pumpButton(page).click()
  await expect(page.getByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })).toBeVisible()
  await expect(page).toHaveURL(/\/pond\/pond-a$/)
  expect(await callsOf(request)).toHaveLength(callsBefore) // opening the sheet sends nothing
})

test('B8 reduced motion: the login page and the locked pump page have nothing moving', async ({ page, request }) => {
  const running = (p: Page) =>
    p.evaluate(() =>
      document.getAnimations().filter((a) => a.playState === 'running' && a instanceof CSSAnimation && (a.effect as KeyframeEffect | null)?.target)
        .map((a) => `${(a as CSSAnimation).animationName}@${((a.effect as KeyframeEffect).target as Element).className}`),
    )
  await page.goto('/')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(loginButton(page)).toBeVisible()
  const names = await page.locator('main.lg *').evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName).filter((n) => n !== 'none'))
  expect(names, 'login: computed animation-name of every element').toEqual([])
  expect(await running(page), 'login: running animations').toEqual([])
  await expect(page.locator('.mark .ch')).toHaveCount(0)

  // the pond page in the dry-run locked state: the unlock button pulses unless motion is reduced
  await mock(request, 'device', { id: A, alarms: [{ type: 'rule_65001', severity: 'CRITICAL', name: 'ปั๊มเดินแห้ง' }] })
  await push(request, { dry_run_state: 'locked', dry_run_trips: 3, flow_on: false, relay1_on: false })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await openPondA(page)
  await seeLock(page).click()
  const unlock = page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })
  await expect(unlock).toBeVisible()
  await expect(unlock, 'control: the unlock button pulses').toHaveClass(/\bpulse\b/)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(unlock).toBeVisible()
  await expect(unlock).not.toHaveClass(/\bpulse\b/)
  await expect(page.locator('.pulse')).toHaveCount(0)
  expect(await running(page), 'pump page locked: running animations').toEqual([])
  // (the old "running pump keeps no ripple" half is dropped: the F pond page has no looping animation to compare it with
  //  when motion is allowed, so it could not fail. The pulse above is the control for the whole test.)
})

test('B8b the wordmark letters rise on the first open when motion is allowed (also in dev, where StrictMode renders twice)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await expect(loginButton(page)).toBeVisible()
  await expect(page.locator('.mark .ch')).toHaveCount(8)
  expect(await page.locator('.mark .ch').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('rise')
})

test.describe('B9 links from the emails', () => {
  const NEW_PASSWORD = 'bench-e2e-pass-123'
  const fillNew = async (page: Page) => {
    await page.locator('#fp-new').fill(NEW_PASSWORD)
    await page.locator('#fp-confirm').fill(NEW_PASSWORD)
    await page.getByRole('button', { name: 'ตั้งรหัสผ่านและเข้าสู่ระบบ' }).click()
  }

  test('B9 the activation link sets a password and lands on the pond page', async ({ page }) => {
    await page.goto('/login/createPassword?activateToken=good-activate-token')
    await expect(page.getByRole('heading', { name: 'ตั้งรหัสผ่านของบัญชี' })).toBeVisible()
    await fillNew(page)
    await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
    await expect(safeHero(page)).toBeVisible()
  })

  test('B9 the reset link sets a new password and lands on the pond page', async ({ page }) => {
    await page.goto('/login/resetPassword?resetToken=good-reset-token')
    await expect(page.getByRole('heading', { name: 'ตั้งรหัสผ่านใหม่' })).toBeVisible()
    await fillNew(page)
    await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
    await expect(safeHero(page)).toBeVisible()
  })

  for (const [kind, url] of [
    ['activation', '/login/createPassword?activateToken=old-or-wrong-token'],
    ['reset', '/login/resetPassword?resetToken=old-or-wrong-token'],
  ] as const) {
    test(`B9 a bad ${kind} token shows the error and does not sign in`, async ({ page }) => {
      await page.goto(url)
      await fillNew(page)
      await expect(page.getByRole('alert')).toContainText('ลิงก์นี้หมดอายุหรือรหัสผ่านใช้ไม่ได้ ขอลิงก์ใหม่ แล้วลองอีกครั้ง')
      await expect(page).toHaveURL(/\/login\/(createPassword|resetPassword)/)
      await expect(page.getByRole('button', { name: 'ตั้งรหัสผ่านและเข้าสู่ระบบ' })).toBeEnabled()
      await page.goto('/pond')
      await expect(loginButton(page)).toBeVisible()
      await expect(safeHero(page)).toHaveCount(0)
    })
  }
})

test('B10 the app never sends a dangerous command', async ({ page, request }) => {
  test.setTimeout(90_000)
  const ALLOWED = [
    'pump.start', 'pump.stop', 'pump.control', 'alarms.status', 'alarms.ack', 'cooling.mode.set',
    // plan 3b: the settings screens
    'pump.config.set', 'alarms.rules.set', 'wifi.scan', 'wifi.connect', 'wifi.profiles.forget',
  ]
  await seedBoard(request)
  await mock(request, 'device', { id: A, alarms: [{ type: 'rule_65001', severity: 'CRITICAL', name: 'ปั๊มเดินแห้ง' }] })
  await push(request, { dry_run_state: 'locked', dry_run_trips: 3, flow_on: false, relay1_on: false, pump_is_running: false, pump_phase: 'IDLE' })
  await mock(request, 'rpcEffect', { id: A, method: 'pump.start', telemetry: { ...RUNNING_FLOW, dry_run_state: 'monitor', dry_run_trips: 0 } })
  await signInAny(page, accounts.customer)
  await page.goto(`/pond/${A}`)

  // unlock from the locked state
  await seeLock(page).click()
  await page.getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' }).click()
  await expect(heading(page, DONE)).toBeVisible({ timeout: 10_000 })
  await backToPond(page).click()

  // stop with each choice (one tap on a row sends it)
  for (const label of ['15 นาที', '30 นาที', '1 ชั่วโมง', 'จนกว่าจะสั่งเปิด']) {
    await expect(pumpCard(page)).toContainText('ทำงาน')
    await pumpButton(page).click()
    const sheet = page.getByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
    await sheet.getByRole('radio', { name: new RegExp(`^${label}`) }).click()
    await expect(sheet).toHaveCount(0, { timeout: 5000 })
    await push(request, { ...RUNNING_FLOW, dry_run_state: 'monitor' }) // the mock does not stop the pump by itself
  }

  // pump page, then stop it and start it again from the tile
  await page.goto(`/pond/${A}/pump`)
  await expect(page.locator('main .card, main section').first()).toBeVisible()
  await push(request, { relay1_on: false, pump_is_running: false, pump_phase: 'IDLE', flow_on: false })
  await page.goto(`/pond/${A}`)
  await expect(pumpCard(page)).toContainText('หยุดอยู่')
  await pumpButton(page).click()
  await expect(heading(page, DONE)).toBeVisible({ timeout: 10_000 })

  // cooling page: switch between the two modes
  await page.goto(`/pond/${A}/cooling`)
  await expect(page.getByRole('heading', { name: 'ชิลเลอร์' })).toBeVisible()
  // closing the chiller asks first; the page stays on the old mode until the board reports the new one
  await page.getByRole('radio', { name: 'ปิดไว้' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'ปิดความเย็น' }).click()
  await expect.poll(async () => (await callsOf(request)).filter((c) => c.method === 'cooling.mode.set').length).toBe(1)
  await push(request, { cooling_mode_name: 'force_off' })
  await expect(page.getByRole('radio', { name: 'อัตโนมัติ' })).toBeEnabled({ timeout: 10_000 })
  await page.getByRole('radio', { name: 'อัตโนมัติ' }).click()
  await expect.poll(async () => (await callsOf(request)).filter((c) => c.method === 'cooling.mode.set').length).toBe(2)

  // settings: pump timer, safe range, Wi-Fi (forget, scan, switch) and an alert acknowledged
  await page.goto('/settings/pond-a/pump')
  await page.getByRole('button', { name: 'เพิ่มชุดเวลา 1 เปิด' }).click()
  await page.getByRole('button', { name: 'บันทึกลงบอร์ด', exact: true }).click()
  await expect(page.getByText('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว')).toBeVisible()
  await page.goto('/settings/pond-a/safe')
  await page.getByRole('button', { name: 'เพิ่มอุณหภูมิสูงสุด' }).click()
  await page.getByRole('button', { name: 'บันทึกลงบอร์ด', exact: true }).click()
  await expect(page.getByText('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว')).toBeVisible()
  await page.goto('/settings/pond-a/wifi')
  await page.locator('.row', { hasText: 'Old-Shed' }).getByRole('button', { name: 'ลบ' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'ลบ', exact: true }).click()
  await expect(page.getByText('ลบ Old-Shed ออกจากบอร์ดแล้ว')).toBeVisible()
  await page.getByRole('button', { name: 'ค้นหา Wi‑Fi' }).click()
  await page.getByRole('radio', { name: /Koi-Shed-2G/ }).click()
  await page.getByLabel('รหัส Wi‑Fi').fill('bench-wifi-pass-1')
  await page.getByRole('button', { name: 'ต่อ Wi‑Fi นี้' }).click()
  await expect(page.getByText('บอร์ดกำลังเปลี่ยนไปใช้ Koi-Shed-2G')).toBeVisible()
  await expect(page.getByText('ต่อ Koi-Shed-2G แล้ว')).toBeVisible({ timeout: 20_000 }) // the board is back, so the alert can be acknowledged
  await mock(request, 'device', {
    id: A, alarms: [{ id: 'al-hot', type: 'rule_2', severity: 'MAJOR', details: { name: 'น้ำร้อน', rule_id: 2, signal: 'pt100_temp_c', value: 29.3 } }],
  })
  await page.goto('/alerts')
  await page.getByRole('button', { name: /น้ำร้อน/ }).click()
  await page.getByRole('button', { name: 'รับทราบ', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'รับทราบแล้ว' }).first()).toBeVisible()

  // the screens that send nothing: graphs, the guard, display choices and the password
  await page.goto('/graph')
  await expect(page.getByRole('group', { name: 'อุณหภูมิน้ำ' })).toBeVisible()
  await page.goto('/graph/power')
  await expect(page.getByText('ยังไม่มีข้อมูลไฟฟ้าช่วงนี้', { exact: false })).toBeVisible()
  await page.goto('/settings/pond-a/guard')
  await expect(page.getByText('ค่าที่ตั้งไว้')).toBeVisible()
  await page.goto('/settings/display')
  await page.getByRole('radio', { name: 'มืด' }).click()
  await page.getByRole('radio', { name: 'ใหญ่', exact: true }).click()
  await page.getByRole('switch', { name: 'ให้ภาพขยับ' }).click()
  await page.getByRole('switch', { name: 'สั่นเมื่อกดปุ่มสำคัญ' }).click()
  await expect(page.getByRole('radio', { name: 'ใหญ่', exact: true })).toHaveAttribute('aria-checked', 'true')
  await page.goto('/settings')
  await page.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('รหัสผ่านตอนนี้').fill(accounts.customer.password)
  await sheet.getByLabel('รหัสผ่านใหม่', { exact: true }).fill('bench-b10-test-pw')
  await sheet.getByLabel('รหัสผ่านใหม่อีกครั้ง').fill('bench-b10-test-pw')
  await sheet.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }).click()
  await expect(page.getByText('เปลี่ยนรหัสผ่านแล้ว')).toBeVisible()

  const calls = await callsOf(request)
  const methods = calls.map((c) => c.method)
  for (const m of ['pump.config.set', 'alarms.rules.set', 'alarms.ack', 'wifi.scan', 'wifi.connect', 'wifi.profiles.forget']) {
    expect(methods, `the test drove ${m}`).toContain(m)
  }
  say('B10', `methods sent: ${methods.join(', ')}`)
  expect(methods.length, 'the test sent something').toBeGreaterThan(0)
  for (const m of methods) expect(ALLOWED, `method ${m}`).toContain(m)
  for (const m of methods) expect(policy.dangerous_methods, `dangerous method ${m} was sent`).not.toContain(m)
  const modes = calls.filter((c) => c.method === 'cooling.mode.set').map((c) => c.params.mode)
  expect(modes.length, 'cooling mode was switched').toBeGreaterThanOrEqual(1)
  for (const m of modes) expect(['auto', 'force_off'], `cooling mode ${String(m)}`).toContain(m)
})

test('B10b every shop screen opened and every save pressed: no dangerous command goes straight to a board, all of them go through the shop path', async ({ page, request }) => {
  test.setTimeout(120_000)
  await seedShop(request)
  await page.setViewportSize({ width: 1280, height: 900 })
  await signInShop(page)
  for (const route of ['/shop', '/shop/ponds', '/shop/customers', '/shop/alerts', '/shop/add', '/shop/settings/firmware']) {
    await page.goto(route)
    await expect(mainOf(page)).toBeVisible()
  }
  // the pond screen: the guard, a measurement and the cooling curve
  await page.goto(`/shop/pond/${A}/guard`)
  const guardDrawer = page.getByRole('dialog', { name: 'กันปั๊มเดินแห้ง' })
  await guardDrawer.getByRole('button', { name: 'เพิ่มรอน้ำขึ้นหลังเปิดปั๊ม' }).click()
  await guardDrawer.getByRole('button', { name: 'บันทึกลงบอร์ด' }).click()
  await expect(page.getByText('บอร์ดใช้ค่าใหม่แล้ว')).toBeVisible({ timeout: 10_000 })
  await guardDrawer.getByRole('button', { name: 'เริ่มวัด' }).click()
  await expect(guardDrawer.getByText(/กำลังวัด/)).toBeVisible({ timeout: 10_000 })

  await page.goto(`/shop/pond/${A}/cooling`)
  const coolDrawer = page.getByRole('dialog', { name: 'กราฟความเย็น' })
  await coolDrawer.getByRole('button', { name: 'เพิ่มจุด' }).click()
  await coolDrawer.getByRole('button', { name: 'บันทึกลงบอร์ด' }).click()
  await expect.poll(async () => (await allCalls(request)).filter((c) => c.method === 'cooling.config.set').length, { timeout: 10_000 }).toBe(1)

  // the shop's own settings
  await page.goto('/shop/settings/info')
  await page.getByLabel('เบอร์ร้าน').fill('0877776666')
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click()
  await expect(page.getByText('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่')).toBeVisible({ timeout: 15_000 })

  const calls = await allCalls(request)
  expect(calls.filter((c) => c.dropped), 'dangerous commands dropped by the rule chain').toEqual([])
  // exactly the three dangerous commands the screens sent, once each, all through the shop path
  const dangerous = calls.filter((c) => policy.dangerous_methods.includes(c.method))
  expect(dangerous.map((c) => [c.method, c.via])).toEqual([
    ['protection.set', 'shop'], ['protection.measure.set', 'shop'], ['cooling.config.set', 'shop'],
  ])
})
