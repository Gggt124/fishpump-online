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

/** welcome -> sheet, fill and submit (does not wait for the result) */
export async function submitLogin(page: Page, email: string, password: string) {
  await page.getByLabel('อีเมล').fill(email)
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(password)
  await loginButton(page).click()
}

export async function openLogin(page: Page) {
  await page.goto('/')
  await loginButton(page).click()
}

/** Sign in as a good account and wait for the pond page. */
export async function signIn(page: Page, account: Account = accounts.owner) {
  await openLogin(page)
  await submitLogin(page, account.email, account.password)
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
  await expect(page.getByRole('heading', { name: 'ปลาปลอดภัย' })).toBeVisible()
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
export async function signInAny(page: Page, account: Account = accounts.owner) {
  await openLogin(page)
  await submitLogin(page, account.email, account.password)
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
  await expect(page.locator('main.body')).toBeVisible()
}

export const MOCK_DEVICE = 'pond-a'

/** What the mock has logged as board commands so far. */
export const callsOf = (request: APIRequestContext) =>
  mockGet<Array<{ id: string; method: string; params: Record<string, unknown> }>>(request, 'calls')

/** The page never scrolls sideways at phone width. */
export async function expectNoSideScroll(page: Page) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(w, 'horizontal scroll width').toBeLessThanOrEqual(375)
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
