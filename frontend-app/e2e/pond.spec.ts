import { expect, test } from '@playwright/test'
import {
  accounts, expectNoSideScroll, mock, resetMock, signIn, signInAny, watchErrors,
} from './helpers'

const SAFE = 'ปลาปลอดภัย'
const safeHeading = (page: import('@playwright/test').Page) => page.getByRole('heading', { name: SAFE })
const gauge = (page: import('@playwright/test').Page, name: string) => page.getByRole('img', { name: new RegExp(name) })

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  errors = watchErrors(page)
})
test.afterEach(async ({ page }) => {
  expect(errors, 'uncaught page errors').toEqual([])
  await expectNoSideScroll(page)
})

test('P1 healthy pond shows the values and a pushed temperature appears without reload', async ({ page, request }) => {
  await signIn(page)
  await expect(gauge(page, 'อุณหภูมิน้ำ 26.4')).toBeVisible()
  await expect(gauge(page, 'ค่า pH 7.6')).toBeVisible()
  await expect(safeHeading(page)).toBeVisible()
  await mock(request, 'push', { id: 'pond-a', telemetry: { pt100_temp_c: 27.3 } })
  await expect(gauge(page, 'อุณหภูมิน้ำ 27.3')).toBeVisible({ timeout: 3000 })
  await expect(safeHeading(page)).toBeVisible()
})

test('P2 stale values say so and never say the fish are safe', async ({ page, request }) => {
  await mock(request, 'device', { id: 'pond-a', ageSec: 200 })
  await mock(request, 'device', { id: 'pond-b', ageSec: 200 })
  await signInAny(page)
  await expect(page.getByRole('heading', { name: 'ค่าเก่า ยังไม่รู้สถานะตอนนี้' })).toBeVisible()
  await expect(page.getByText(SAFE)).toHaveCount(0)
})

test('P3 a board that is offline shows the offline card', async ({ page, request }) => {
  await mock(request, 'device', { id: 'pond-a', active: false })
  await mock(request, 'device', { id: 'pond-b', active: false })
  await signInAny(page)
  await expect(page.getByRole('heading', { name: 'บอร์ดยังทำงานตามที่ตั้งไว้' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'ติดต่อบ่อไม่ได้' })).toBeVisible()
  await expect(page.getByText(SAFE)).toHaveCount(0)
})

test('P4 a customer sees both of its ponds, can switch, and the choice survives a reload', async ({ page }) => {
  await signIn(page, accounts.customer)
  const first = new URL(page.url()).pathname
  await page.getByRole('button', { name: /แตะเพื่อเลือกบ่อ/ }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByText('บ่อหน้าบ้าน')).toBeVisible()
  await expect(sheet.getByText('บ่อหลังบ้าน')).toBeVisible()
  const other = first.endsWith('pond-a') ? 'pond-b' : 'pond-a'
  const otherName = other === 'pond-a' ? 'บ่อหน้าบ้าน' : 'บ่อหลังบ้าน'
  await sheet.getByRole('link', { name: new RegExp(otherName) }).click()
  await expect(page).toHaveURL(new RegExp(`/pond/${other}$`))
  await expect(page.getByRole('button', { name: new RegExp(`^${otherName}`) })).toBeVisible()
  // and back again
  await page.getByRole('button', { name: /แตะเพื่อเลือกบ่อ/ }).click()
  await page.getByRole('dialog').getByRole('link', { name: new RegExp(first.endsWith('pond-a') ? 'บ่อหน้าบ้าน' : 'บ่อหลังบ้าน') }).click()
  await expect(page).toHaveURL(new RegExp(`/pond/${first.split('/').pop()}$`))
  // remembered: open the pond list again after choosing the other one
  await page.getByRole('button', { name: /แตะเพื่อเลือกบ่อ/ }).click()
  await page.getByRole('dialog').getByRole('link', { name: new RegExp(otherName) }).click()
  await expect(page).toHaveURL(new RegExp(`/pond/${other}$`))
  await page.goto('/pond')
  await expect(page).toHaveURL(new RegExp(`/pond/${other}$`))
  await page.reload()
  await expect(page).toHaveURL(new RegExp(`/pond/${other}$`))
  await expect(safeHeading(page)).toBeVisible()
})

test('P5 a pond list that fails shows an error and retry brings the pond back', async ({ page, request }) => {
  await signIn(page)
  // the mock's http500 also fails the session check at startup (that screen is covered by L14);
  // to reach the pond list itself, only the list calls fail
  const failList = (route: import('@playwright/test').Route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ status: 500, message: 'boom', errorCode: 11 }) })
  await page.route(/\/api\/(tenant|customer\/[^/]+)\/devices/, failList)
  await page.goto('/pond')
  await expect(page.getByRole('alert').filter({ hasText: 'โหลดข้อมูลไม่สำเร็จ' })).toBeVisible({ timeout: 25_000 })
  const retry = page.getByRole('button', { name: 'ลองใหม่' })
  await expect(retry).toBeVisible()
  await page.unroute(/\/api\/(tenant|customer\/[^/]+)\/devices/, failList)
  await retry.click()
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 15_000 })
  await expect(safeHeading(page)).toBeVisible()
})

test('P6 the server drops while watching: the page stops claiming it is live, then recovers by itself', async ({ page, request }) => {
  test.setTimeout(90_000)
  await signIn(page)
  await mock(request, 'scenario', { name: 'down' })
  await expect(page.getByText(SAFE)).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByText(/เชื่อมต่อไม่ได้|ค่าเก่า|ต่อไม่ได้/).first()).toBeVisible()
  await mock(request, 'scenario', { name: 'up' })
  await mock(request, 'push', { id: 'pond-a', telemetry: { pt100_temp_c: 25.5 } })
  await expect(gauge(page, 'อุณหภูมิน้ำ 25.5')).toBeVisible({ timeout: 45_000 })
  await expect(safeHeading(page)).toBeVisible()
})

test('P15 start-up with a stored session while the server hangs shows retry within 22 s; cleared, retry opens the pond', async ({ page, request }) => {
  test.setTimeout(90_000)
  await signIn(page)
  await mock(request, 'scenario', { name: 'slow', ms: 25_000 })
  await page.reload()
  const retry = page.getByRole('button', { name: 'ลองอีกครั้ง' })
  await expect(retry).toBeVisible({ timeout: 22_000 })
  await mock(request, 'scenario', { name: 'slow', ms: 0 })
  await retry.click()
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 15_000 })
  await expect(safeHeading(page)).toBeVisible()
})
