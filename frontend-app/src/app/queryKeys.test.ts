import { readdirSync, readFileSync } from 'node:fs'
import { qk, qkRoot } from './queryKeys'

test('keys are the arrays the screens used before', () => {
  expect(qk.alarms('d1')).toEqual(['alarms', 'd1'])
  expect(qk.graph('d1', '24h', 'water')).toEqual(['graph', 'd1', '24h', 'water'])
  expect(qk.customers()).toEqual(['shop-customers'])
  expect(qkRoot('alarms')).toEqual(['alarms'])
})

test('every other key keeps its old array', () => {
  expect(qk.ponds('u1')).toEqual(['ponds', 'u1'])
  expect(qk.ponds(undefined)).toEqual(['ponds', undefined])
  expect(qk.pondSummary('d1')).toEqual(['pond-summary', 'd1'])
  expect(qk.alarmsCleared('d1')).toEqual(['alarms-cleared', 'd1'])
  expect(qk.today('d1', 'pump', 5)).toEqual(['today', 'd1', 'pump', 5])
  expect(qk.history('d1', 'k')).toEqual(['history', 'd1', 'k', 'day'])
  expect(qk.waterDay('d1', 'k')).toEqual(['history', 'd1', 'k', 'water-day'])
  expect(qk.alarmCount('d1', 'dry', 7)).toEqual(['alarmCount', 'd1', 'dry', 7])
  expect(qk.shopContact('c1')).toEqual(['shop', 'c1'])
  expect(qk.pondHistory('d1', 9)).toEqual(['pond-history', 'd1', 9])
  expect(qk.customerUsers('c1')).toEqual(['customer-users', 'c1'])
  expect(qk.shopDevices('u1')).toEqual(['shop-devices', 'u1'])
  expect(qk.shopDevices()).toEqual(['shop-devices', undefined])
  expect(qk.shopProfile()).toEqual(['shop-profile'])
  expect(qk.fwPackages()).toEqual(['fw-packages'])
  expect(qk.deviceFw('d1')).toEqual(['device-fw', 'd1'])
  expect(qk.deviceFirmware('d1')).toEqual(['device-firmware', 'd1'])
  expect(qk.admins()).toEqual(['tenant-admins'])
  expect(qk.provisionInfo('u1')).toEqual(['provision-info', 'u1'])
  expect(qk.addDevices()).toEqual(['add-devices'])
  expect(qk.addSnap('d1')).toEqual(['add-snap', 'd1'])
  expect(qk.userSettings()).toEqual(['user-settings'])
  expect(qk.notify()).toEqual(['notify', 'me'])
  expect(qk.notifyTelegram()).toEqual(['notify', 'telegram'])
  expect(qk.notifyMutes()).toEqual(['notify', 'mutes'])
  expect(qk.pondPeople('d1')).toEqual(['notify', 'pond-people', 'd1'])
  expect(qk.ruleMeta('d1')).toEqual(['rule-meta', 'd1'])
  expect(qkRoot('notify')).toEqual(['notify'])
  expect(qkRoot('shop-devices')).toEqual(['shop-devices'])
})

test('every shop screen reads customers and firmware packages under one key each', () => {
  const dir = 'src/screens/shop'
  const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))
  const src = files.map((f) => [f, readFileSync(`${dir}/${f}`, 'utf8')] as const)
  for (const [f, text] of src) {
    expect(text, f).not.toMatch(/queryKey:\s*\['(customers|shop-customers|firmware-packages|fw-packages)'\]/)
  }
  const uses = (word: string) => src.filter(([, t]) => t.includes(word)).map(([f]) => f)
  expect(uses('qk.customers()')).toEqual(expect.arrayContaining(['AddPondScreen.tsx', 'CustomersScreen.tsx', 'ShopInfoEditPanel.tsx', 'ShopPondScreen.tsx', 'useAddCustomer.ts']))
  expect(uses('qk.fwPackages()')).toEqual(expect.arrayContaining(['FirmwareScreen.tsx', 'ShopPondsScreen.tsx', 'ShopSettingsScreen.tsx']))
})
