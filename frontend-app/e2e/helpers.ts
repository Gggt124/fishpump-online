import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { PUMP_CFG } from '../src/test/pumpCfg'
import accounts from './mock-tb/accounts.json' with { type: 'json' }

export const MOCK = 'http://127.0.0.1:18080'
export { accounts }
export type Account = { email: string; password: string }

/** Call the mock's control API directly (Vite only proxies /api). */
export async function mock(request: APIRequestContext, path: string, body?: unknown) {
  const res = await request.post(`${MOCK}/__mock/${path}`, { data: body ?? {} })
  expect(res.status(), `mock ${path} ${JSON.stringify(body)}`).toBe(200)
}

/** Restore the mock's defaults. This also invalidates every issued token: sign in again after it. */
export const resetMock = (request: APIRequestContext) => mock(request, 'reset')

export async function mockGet<T>(request: APIRequestContext, path: string): Promise<T> {
  const res = await request.get(`${MOCK}/__mock/${path}`)
  expect(res.status()).toBe(200)
  return (await res.json()) as T
}

export const loginButton = (page: Page) => page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true })

/** fill and submit the login form (does not wait for the result) */
export async function submitLogin(page: Page, email: string, password: string) {
  await page.getByLabel('อีเมล').fill(email)
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(password)
  await loginButton(page).click()
}

export async function openLogin(page: Page) {
  await page.goto('/')
  await expect(loginButton(page)).toBeVisible()
}

/** The page's main area: F pages are `main.shmain`, the pages not in F yet `main.body`. */
export const mainOf = (page: Page) => page.locator('main.shmain, main.body').first()

/** A tab of the phone's bottom menu: F pages have `nav.nav`, the pages not in F yet `nav.tabs`. */
export const tabOf = (page: Page, name: string) => page.locator('nav.nav .tab, nav.tabs .tab').filter({ hasText: new RegExp(`^(?:\\d+\\s*)?${name}\\s*\\d*$`) })

/** The pond page's hero (a status line, not a heading) saying all is well. */
export const safeHero = (page: Page) => page.getByRole('status').filter({ hasText: 'ปลาปลอดภัย' })

/** Sign in as a good account and wait for the pond page. */
// the shop's own accounts start at /shop (plan 3c): a pond page is what a customer sees, so the default account is the customer
export async function signIn(page: Page, account: Account = accounts.customer) {
  await openLogin(page)
  await submitLogin(page, account.email, account.password)
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
  await expect(safeHero(page)).toBeVisible()
}

/** Collects uncaught page errors; a spec asserts the list is empty at its end. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  return errors
}

/** The button that started a request is usable again within 2 s: enabled, normal name, not busy. */
export async function expectSettled(button: Locator, name = 'เข้าสู่ระบบ') {
  await expect(button).toBeEnabled({ timeout: 2000 })
  await expect(button).toHaveText(name, { timeout: 2000 })
  await expect(button).not.toHaveAttribute('aria-busy', /.+/, { timeout: 2000 })
  // the login sheet marks itself busy, not the button
  await expect(button.locator('xpath=ancestor::form')).not.toHaveAttribute('aria-busy', /.+/, { timeout: 2000 })
}

/** Sign in and wait for a pond page, whatever it shows (healthy, stale, offline, locked). */
export async function signInAny(page: Page, account: Account = accounts.customer) {
  await openLogin(page)
  await submitLogin(page, account.email, account.password)
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
  await expect(mainOf(page)).toBeVisible()
}

export const MOCK_DEVICE = 'pond-a'

/** What the mock has logged as board commands so far. */
export const callsOf = (request: APIRequestContext) =>
  mockGet<Array<{ id: string; method: string; params: Record<string, unknown> }>>(request, 'calls')

/** The page never scrolls sideways, at any window width. The F shell clips the document (height 100dvh, overflow hidden) and scrolls
 *  inside `main.shmain`, so a sideways overflow there never shows in the document's own scrollWidth: check both. */
export async function expectNoSideScroll(page: Page) {
  const m = await page.evaluate(() => {
    const doc = document.documentElement
    const inner = [...document.querySelectorAll<HTMLElement>('main.shmain, main.body, .shell, .shcol')].map((el) => ({
      who: `${el.tagName.toLowerCase()}.${el.className}`, sw: el.scrollWidth, cw: el.clientWidth,
    }))
    return { sw: doc.scrollWidth, cw: doc.clientWidth, inner }
  })
  expect(m.sw, 'horizontal scroll width').toBeLessThanOrEqual(m.cw)
  for (const i of m.inner) expect(i.sw, `horizontal scroll width of ${i.who}`).toBeLessThanOrEqual(i.cw)
}

// what the bench board sends: no sensors, no meters, pump stopped, the guard watching
export const BARE_BOARD = {
  pt100_temp_c: null, water_temp_c: null, water_ph: null, pt100_fault: true, water_sensor_fault: true,
  pump_power_w: null, chiller_power_w: null, pump_meter_fault: true, chiller_meter_fault: true,
  relay1_on: false, pump_is_running: false, pump_phase: 'IDLE', flow_on: false, dry_run_state: 'monitor', dry_run_trips: 3,
  cooling_on: false, cooling_sensor_state: 'fault', cooling_fault_code: 'read_failed', cooling_mode_name: 'auto', wash_phase: 'IDLE',
}

// ---- plan 3b: what the new screens need from a board ----------------------

export { PUMP_CFG }

export const WIFI_ATTR = {
  ssid: 'Home-Net', ip: '192.168.1.20', auto: true,
  profiles: [{ ssid: 'Home-Net', connected: true }, { ssid: 'Old-Shed', connected: false }],
}

/** The attributes the settings screens read and the board would have reported (the mock starts without them). */
export const BOARD_ATTRS = { cfg_pump: PUMP_CFG, wifi: WIFI_ATTR, tb_link: { fw_version: '0.5.0' } }

export const seedBoard = (request: APIRequestContext, id = MOCK_DEVICE) => mock(request, 'device', { id, attributes: BOARD_ATTRS })

export const HOUR_MS = 3_600_000

/** [ts, value] points every stepMs from `from` to `to`; fn gets the point's time. */
export function series(from: number, to: number, stepMs: number, fn: (ts: number) => number): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let ts = from; ts <= to; ts += stepMs) out.push([ts, fn(ts)])
  return out
}

export const setHistory = (request: APIRequestContext, key: string, points: Array<[number, number]> | null, id = MOCK_DEVICE) =>
  mock(request, 'history', { id, key, points })

/** a cumulative energy meter that adds whatWhPerHour every hour, for the last `hours` hours */
export function meterHistory(hours: number, whPerHour: number, now = Date.now()): Array<[number, number]> {
  const start = now - hours * HOUR_MS
  return series(start, now, HOUR_MS / 4, (ts) => 1000 + ((ts - start) / HOUR_MS) * whPerHour)
}

// ---- plan 3c: the shop's screens -------------------------------------------

/** Sign in as the owner or a technician and wait for the shop overview. */
export async function signInShop(page: Page, account: Account = accounts.owner) {
  await openLogin(page)
  await submitLogin(page, account.email, account.password)
  await expect(page).toHaveURL(/\/shop$/, { timeout: 10_000 })
  await expect(page.getByRole('heading', { name: /^(บ่อทั้งหมด|บ่อ)$/, level: 1 })).toBeVisible()
}

/** a cfg_cooling the way the board reports it (3 points, 10 V full scale) */
export const SHOP_LINK = { fw_version: '0.5.0', ota_key_fp: '1fadb59d', ota_key_dev: false, device_name: 'fishpump-e2e' }

export const COOLING_CFG = {
  points: [
    { temp_c: 26, temp_c_x10: 260, output_mv: 0, output_volts: 0 },
    { temp_c: 27, temp_c_x10: 270, output_mv: 4950, output_volts: 4.95 },
    { temp_c: 28, temp_c_x10: 280, output_mv: 10000, output_volts: 10 },
  ],
  curve_type: 'linear', auto_enable: true, min_off_sec: 180, test_timeout_sec: 60, mode: 'auto', cooling_relay_polarity: 'active_low',
  limits: { min_off_sec_min: 120, min_off_sec_max: 86400, min_points: 2, max_points: 8, max_output_mv: 10000 },
}

/** give pond A and B the shop path (asset + relation) and the cooling settings, like a bound board */
export async function seedShop(request: APIRequestContext, ids: string[] = [MOCK_DEVICE, 'pond-b']) {
  for (const id of ids) {
    await mock(request, 'bindShop', { id })
    await mock(request, 'device', { id, attributes: { ...BOARD_ATTRS, tb_link: SHOP_LINK, cfg_cooling: COOLING_CFG } })
  }
}

export type Call = { id: string; method: string; params: Record<string, unknown>; via?: string; dropped?: boolean }
export const allCalls = (request: APIRequestContext) => mockGet<Call[]>(request, 'calls')
export const requestsOf = (request: APIRequestContext) =>
  mockGet<Array<{ email: string; authority: string; method: string; path: string }>>(request, 'requests')
