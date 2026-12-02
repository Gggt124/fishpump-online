import { expect, test, type Page } from '@playwright/test'
import {
  accounts, expectSettled, loginButton, mock, mockGet, openLogin, resetMock, signIn, submitLogin, watchErrors,
} from './helpers'

const BAD = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
const banner = (page: Page) => page.getByRole('alert')
// the account the login tests use: a customer lands on the pond page (the shop's accounts land on /shop, see shop.spec.ts)
const ACCOUNT = accounts.customer

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'uncaught page errors').toEqual([])
})

test('L1 correct owner login lands on the pond page', async ({ page }) => {
  await signIn(page)
  await expect(page).toHaveURL(/\/pond\/pond-/)
})

test('L2 wrong password shows the banner, the button settles, fixing it signs in', async ({ page }) => {
  await openLogin(page)
  await submitLogin(page, ACCOUNT.email, 'wrong-password')
  await expect(banner(page)).toContainText(BAD)
  await expectSettled(loginButton(page))
  await expect(page.getByLabel('อีเมล')).toBeEditable()
  await expect(page.getByLabel('รหัสผ่าน', { exact: true })).toBeEditable()
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(ACCOUNT.password)
  await loginButton(page).click()
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
})

test('L3 wrong password three times in a row settles every time', async ({ page }) => {
  await openLogin(page)
  for (let i = 0; i < 3; i++) {
    await submitLogin(page, ACCOUNT.email, `wrong-${i}`)
    await expect(banner(page)).toContainText(BAD)
    await expectSettled(loginButton(page))
  }
})

test('L4 locked account shows the locked banner and settles', async ({ page }) => {
  await openLogin(page)
  await submitLogin(page, accounts.locked.email, 'whatever-123')
  await expect(banner(page)).toContainText('บัญชีถูกล็อก')
  await expectSettled(loginButton(page))
})

// Through the Vite proxy a dead upstream comes back as an HTTP 5xx, so the banner is the server one;
// a phone with no connection at all is the network one (L5b).
test('L5 server down shows a retry banner; after reset the next submit signs in', async ({ page, request }) => {
  await openLogin(page)
  await mock(request, 'scenario', { name: 'down' })
  await submitLogin(page, ACCOUNT.email, ACCOUNT.password)
  await expect(banner(page)).toContainText(/ระบบขัดข้อง|ติดต่อเซิร์ฟเวอร์ไม่ได้/)
  await expectSettled(loginButton(page))
  await resetMock(request)
  await loginButton(page).click()
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
})

test('L5b no connection at all shows the network banner and settles; back online it signs in', async ({ page, context }) => {
  await openLogin(page)
  await context.setOffline(true)
  await submitLogin(page, ACCOUNT.email, ACCOUNT.password)
  await expect(banner(page)).toContainText('ติดต่อเซิร์ฟเวอร์ไม่ได้')
  await expectSettled(loginButton(page))
  await context.setOffline(false)
  await loginButton(page).click()
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
})

test('L6 http 500 and then an html 502 both show the server banner and settle', async ({ page, request }) => {
  await openLogin(page)
  await mock(request, 'scenario', { name: 'http500' })
  await submitLogin(page, ACCOUNT.email, ACCOUNT.password)
  await expect(banner(page)).toContainText('ระบบขัดข้อง')
  await expectSettled(loginButton(page))
  await resetMock(request)
  await mock(request, 'scenario', { name: 'html502' })
  await loginButton(page).click()
  await expect(banner(page)).toContainText('ระบบขัดข้อง')
  await expectSettled(loginButton(page))
})

test('L7 a server that answers after 25 s gives the network banner at the 20 s timeout', async ({ page, request }) => {
  test.setTimeout(40_000)
  await openLogin(page)
  await mock(request, 'scenario', { name: 'slow', ms: 25_000 })
  await submitLogin(page, ACCOUNT.email, ACCOUNT.password)
  const t0 = Date.now()
  await expect(page.getByRole('button', { name: 'กำลังเข้าสู่ระบบ…' })).toBeDisabled()
  await expect(banner(page)).toContainText('ติดต่อเซิร์ฟเวอร์ไม่ได้', { timeout: 24_000 })
  const took = Date.now() - t0
  expect(took).toBeGreaterThan(15_000)
  expect(took).toBeLessThan(23_000)
  await expectSettled(loginButton(page))
})

test('L8 empty fields and a bad email give field errors, send nothing, focus the first bad field', async ({ page, request }) => {
  await openLogin(page)
  await loginButton(page).click()
  await expect(page.locator('.lerr')).not.toHaveCount(0)
  await expect(page.getByLabel('อีเมล')).toBeFocused()
  await page.getByLabel('อีเมล').fill('not-an-email')
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill('x')
  await loginButton(page).click()
  await expect(page.getByLabel('อีเมล')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByLabel('อีเมล')).toBeFocused()
  await expectSettled(loginButton(page))
  expect(await mockGet(request, 'logins')).toEqual([])
})

test('L9 forgot password shows the sent screen with a visible resend countdown', async ({ page }) => {
  await openLogin(page)
  await page.getByLabel('อีเมล').fill(ACCOUNT.email)
  await page.getByRole('button', { name: 'ลืมรหัสผ่าน?' }).click()
  await page.getByRole('button', { name: 'ส่งลิงก์ตั้งรหัสผ่าน' }).click()
  await expect(page.getByRole('region', { name: 'ส่งลิงก์แล้ว' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('ส่งอีกครั้งได้ใน')
  await expect(page.getByRole('button', { name: 'ส่งอีกครั้ง' })).toHaveCount(0)
})

test('L10 reload while signed in stays signed in without showing the login page', async ({ page }) => {
  await signIn(page)
  const sawLogin: string[] = []
  await page.exposeFunction('__sawLogin', (s: string) => sawLogin.push(s))
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('main.lg')) (window as unknown as { __sawLogin(s: string): void }).__sawLogin('login')
    }).observe(document, { childList: true, subtree: true })
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'ปลาปลอดภัย' })).toBeVisible()
  await expect(page).toHaveURL(/\/pond\/pond-/)
  expect(sawLogin).toEqual([])
})

test('L11 sign out from settings shows the welcome page, and back does not return in', async ({ page }) => {
  await signIn(page)
  await page.getByRole('link', { name: 'ตั้งค่า' }).click()
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click()
  await expect(loginButton(page)).toBeVisible()
  await expect(page.getByText('ดูแลบ่อปลาคาร์ปของคุณ')).toBeVisible()
  await page.goBack()
  await expect(loginButton(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'ปลาปลอดภัย' })).toHaveCount(0)
})

// The app renews a JWT that is about to expire when the live socket asks for one (under 60 s left),
// and on the first 401 of a REST poll. ttl 20 s makes both happen inside one test.
test('L12 a short-lived token is renewed silently and the pond page stays', async ({ page, request }) => {
  test.setTimeout(80_000)
  await mock(request, 'scenario', { name: 'jwtTtl', sec: 20 })
  const renewals: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/auth/token')) renewals.push(r.url())
  })
  await signIn(page)
  await expect.poll(() => renewals.length, { timeout: 60_000 }).toBeGreaterThanOrEqual(2)
  await page.waitForTimeout(2000)
  await expect(page).toHaveURL(/\/pond\/pond-/)
  await expect(page.getByRole('heading', { name: 'ปลาปลอดภัย' })).toBeVisible()
  await expect(loginButton(page)).toHaveCount(0)
})

test('L13 a refresh that is refused sends the user to login once, with no loop', async ({ page, request }) => {
  test.setTimeout(80_000)
  const tokenCalls: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/auth/token')) tokenCalls.push(r.url())
  })
  await mock(request, 'scenario', { name: 'jwtTtl', sec: 20 })
  await signIn(page)
  tokenCalls.length = 0 // count only from the moment the refresh starts failing
  await mock(request, 'scenario', { name: 'refreshFails', status: 401 })
  await expect(loginButton(page)).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(3000)
  expect(tokenCalls.length).toBeGreaterThanOrEqual(1)
  expect(tokenCalls.length).toBeLessThanOrEqual(2)
  await expect(loginButton(page)).toBeVisible()
})

test('L14 startup with the server down and a stored session shows retry, not login', async ({ page, request }) => {
  await signIn(page)
  await mock(request, 'scenario', { name: 'down' })
  await page.reload()
  await expect(page.getByRole('button', { name: 'ลองอีกครั้ง' })).toBeVisible({ timeout: 25_000 })
  await expect(loginButton(page)).toHaveCount(0)
  // 'up' (not reset) so the stored session stays valid
  await mock(request, 'scenario', { name: 'up' })
  await page.getByRole('button', { name: 'ลองอีกครั้ง' }).click()
  await expect(page.getByRole('heading', { name: 'ปลาปลอดภัย' })).toBeVisible({ timeout: 25_000 })
  await expect(page).toHaveURL(/\/pond\/pond-/)
})

test('L15 login where only /api/auth/user hangs ends in the network banner and a settled button', async ({ page }) => {
  test.setTimeout(60_000)
  await page.route('**/api/auth/user', () => {}) // never answered
  await openLogin(page)
  await submitLogin(page, ACCOUNT.email, ACCOUNT.password)
  await expect(banner(page)).toContainText('ติดต่อเซิร์ฟเวอร์ไม่ได้', { timeout: 25_000 })
  await expectSettled(loginButton(page))
})
