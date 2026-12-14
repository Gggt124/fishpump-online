// First-time customer onboarding (/start) + post-login gate.
import { expect, test } from '@playwright/test'
import { accounts, mock, openLogin, resetMock, seedBoard, submitLogin, watchErrors } from './helpers'

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  await seedBoard(request)
  await page.setViewportSize({ width: 390, height: 844 })
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'uncaught page errors').toEqual([])
})

test('ST1 newcustomer signs in, links & tests Telegram, edits range via /settings/:id/safe?from=/start, finishes onboarding, and lands straight on /pond after reload', async ({ page, request }) => {
  test.setTimeout(60_000)
  await openLogin(page)
  await submitLogin(page, accounts.newcustomer.email, accounts.newcustomer.password)

  await expect(page).toHaveURL(/\/start$/, { timeout: 10_000 })
  await expect(page.getByRole('heading', { name: 'เริ่มใช้งาน', level: 1 })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)

  await page.getByRole('button', { name: 'เชื่อม Telegram' }).click()
  await expect(page.getByText(/รอคุณกด Start ใน Telegram/)).toBeVisible()
  await mock(request, 'notify', { email: accounts.newcustomer.email, state: 'linked', username: 'new_koi' })
  await expect(page.getByText('เชื่อมแล้ว · ส่งเข้า @new_koi')).toBeVisible({ timeout: 10_000 })
  await page.getByRole('button', { name: 'ต่อไป' }).click()

  await page.getByRole('button', { name: 'ส่งข้อความทดสอบ' }).click()
  await expect(page.getByText('ได้รับข้อความแล้วไหม?')).toBeVisible()
  await page.getByRole('button', { name: 'ได้รับแล้ว' }).click()

  await expect(page.getByRole('heading', { name: 'ดูช่วงปกติของน้ำ', level: 2 })).toBeVisible()
  await page.getByRole('button', { name: 'แก้ช่วง' }).click()
  await expect(page).toHaveURL(/\/settings\/pond-a\/safe\?from=\/start$/)

  await page.getByRole('button', { name: 'เพิ่มอุณหภูมิสูงสุด' }).click()
  await page.getByRole('button', { name: 'บันทึกลงบอร์ด' }).click()
  await expect(page).toHaveURL(/\/start\?step=3$/, { timeout: 10_000 })

  await page.getByRole('button', { name: 'ใช้ช่วงนี้' }).click()
  await expect(page.getByRole('heading', { name: 'พร้อมแล้ว', level: 2 })).toBeVisible()
  await page.getByRole('button', { name: 'ไปหน้าบ่อ' }).click()

  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
  await page.goto('/')
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
})

test('ST2 skipping Telegram in /start shows email-only warning and completes cleanly', async ({ page }) => {
  await openLogin(page)
  await submitLogin(page, accounts.newcustomer.email, accounts.newcustomer.password)
  await expect(page).toHaveURL(/\/start$/, { timeout: 10_000 })

  await page.getByRole('button', { name: 'ข้ามไปก่อน' }).click()
  await expect(page.getByText('ถ้ายังไม่เชื่อม เรื่องอันตรายจะส่งทาง email อย่างเดียว')).toBeVisible()
  await page.getByRole('button', { name: 'ข้ามไปก่อน' }).click()
  await page.getByRole('button', { name: 'ใช้ช่วงนี้' }).click()
  await page.getByRole('button', { name: 'ไปหน้าบ่อ' }).click()
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
})
