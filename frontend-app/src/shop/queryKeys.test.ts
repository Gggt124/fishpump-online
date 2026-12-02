import { readdirSync, readFileSync } from 'node:fs'
import { CUSTOMERS_KEY, FW_PACKAGES_KEY } from './queryKeys'

test('every shop screen reads customers and firmware packages under one key each', () => {
  const dir = 'src/screens/shop'
  const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))
  const src = files.map((f) => [f, readFileSync(`${dir}/${f}`, 'utf8')] as const)
  for (const [f, text] of src) {
    expect(text, f).not.toMatch(/queryKey:\s*\['(customers|shop-customers|firmware-packages|fw-packages)'\]/)
  }
  const uses = (word: string) => src.filter(([, t]) => t.includes(word)).map(([f]) => f)
  expect(uses('CUSTOMERS_KEY')).toEqual(expect.arrayContaining(['AddPondScreen.tsx', 'CustomersScreen.tsx', 'ShopPondScreen.tsx', 'ShopSettingsScreen.tsx', 'useAddCustomer.ts']))
  expect(uses('FW_PACKAGES_KEY')).toEqual(expect.arrayContaining(['FirmwareScreen.tsx', 'OverviewScreen.tsx']))
  expect([...CUSTOMERS_KEY, ...FW_PACKAGES_KEY]).toEqual(['shop-customers', 'fw-packages'])
})
