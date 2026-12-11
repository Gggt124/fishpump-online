// A tap on a touch screen is one step of the Stepper (the unit price sheet on the power page).
// Chrome's touch order is pointerdown, pointerup, pointerleave, then the click: the click must not step a second time.
import { expect, test } from '@playwright/test'
import { accounts, openLogin, resetMock, submitLogin, watchErrors } from './helpers'

test.use({ hasTouch: true })

let errors: string[]
test.beforeEach(async ({ request, page }) => {
  await resetMock(request)
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'uncaught page errors').toEqual([])
})

test('S1 one tap on + is one step of 0.5, and one tap on − is one step back', async ({ page }) => {
  await openLogin(page)
  await submitLogin(page, accounts.customer.email, accounts.customer.password)
  await expect(page).toHaveURL(/\/pond\/pond-/, { timeout: 10_000 })
  await page.goto('/pond/pond-a/power')
  await page.getByRole('button', { name: /ค่าไฟต่อหน่วย/ }).click()
  const sheet = page.getByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })
  const price = sheet.getByRole('spinbutton', { name: 'ราคาต่อหน่วย' })
  await expect(price).toHaveText('5.00 บาท')
  await sheet.getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' }).tap()
  await expect(price).toHaveText('5.50 บาท')
  await sheet.getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' }).tap()
  await expect(price).toHaveText('6.00 บาท')
  await sheet.getByRole('button', { name: 'ลดราคาต่อหน่วย' }).tap()
  await expect(price).toHaveText('5.50 บาท')
})
