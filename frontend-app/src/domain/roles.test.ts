import type { AppUser, TbClient } from '@/tb/client'
import type { TbUser } from '@/tb/types'
import { canChange } from './permissions'
import { avatarLetters, canDeleteUser, copyToCustomers, isYes, ROLE_ROWS } from './roles'

const me = (over: Partial<TbUser> = {}): TbUser => ({
  id: 'me', email: 'me@example.com', authority: 'TENANT_ADMIN', customerId: null, firstName: null, tenantId: 't1', fishpumpRole: 'owner', ...over,
})
const person = (over: Partial<AppUser>): AppUser => ({
  id: 'x', email: 'x@example.com', firstName: null, authority: 'TENANT_ADMIN', role: 'technician', lastLoginTs: null, activated: true, ...over,
})

test('the role table agrees with what the app lets each role change', () => {
  const row = (text: string) => ROLE_ROWS.find((r) => r.text === text)!
  const guard = row('กันปั๊มเดินแห้งและกราฟความเย็น')
  expect(isYes(guard.customer)).toBe(canChange('customer', 'protection.set'))
  expect(canChange('customer', 'protection.set')).toBe(false)
  expect(isYes(guard.customer)).toBe(false)
  expect(isYes(guard.owner)).toBe(canChange('owner', 'protection.set'))
  expect(isYes(guard.technician)).toBe(canChange('technician', 'protection.set'))
  const timers = row('ตั้งเวลาปั๊ม ช่วงปลอดภัย และการแจ้งเตือน')
  expect(canChange('customer', 'pump.config.set')).toBe(true)
  expect(isYes(timers.customer)).toBe(true)
  expect(isYes(timers.owner)).toBe(true)
  expect(isYes(timers.technician)).toBe(true)
})

test('the shop settings row says the technician has no menu for it', () => {
  const r = ROLE_ROWS.find((x) => x.text === 'ชื่อร้าน เบอร์ช่าง และบัญชีช่าง')!
  expect(isYes(r.owner)).toBe(true)
  expect(isYes(r.technician)).toBe(false)
  expect(isYes(r.customer)).toBe(false)
})

test('only the owner can delete, only technicians, never themselves', () => {
  const tech = person({ id: 't1' })
  expect(canDeleteUser(me(), tech)).toBe(true)
  expect(canDeleteUser(me({ fishpumpRole: 'technician' }), tech)).toBe(false)
  expect(canDeleteUser(me({ authority: 'CUSTOMER_USER', customerId: 'c', fishpumpRole: null }), tech)).toBe(false)
  // an owner is never deleted from here, so the last owner can never go
  expect(canDeleteUser(me(), person({ id: 'o2', role: 'owner' }))).toBe(false)
  expect(canDeleteUser(me(), person({ id: 'me', role: 'owner' }))).toBe(false)
  // not even when the account itself is marked technician
  expect(canDeleteUser(me(), person({ id: 'me', role: 'technician' }))).toBe(false)
})

test('copyToCustomers keeps going past a failure and names who failed', async () => {
  const calls: string[] = []
  const tb = {
    writeCustomerShop: async (id: string) => {
      calls.push(id)
      if (id === 'b') throw new Error('boom')
    },
  } as unknown as TbClient
  const steps: number[] = []
  const r = await copyToCustomers(tb, ['a', 'b', 'c'], { name: 'ร้าน', phone: null }, (n) => steps.push(n))
  expect(calls).toEqual(['a', 'b', 'c'])
  expect(r).toEqual({ done: ['a', 'c'], failed: ['b'] })
  expect(steps).toEqual([1, 1, 2])
})

test('avatar letters are the first letter of the name or else the email', () => {
  expect(avatarLetters(person({ firstName: 'ธนา' }))).toBe('ธ')
  expect(avatarLetters(person({ firstName: null, email: 'wichai@example.com' }))).toBe('W')
})

test('no role row promises the board pins in the app: they are only on the board page', () => {
  expect(ROLE_ROWS.map((r) => r.text).join(' ')).not.toContain('ขาบอร์ด')
})

test('copyToCustomers forwards optional shop info to writeCustomerShop', async () => {
  const payloads: Array<{ id: string; p: unknown }> = []
  const tb = {
    writeCustomerShop: async (id: string, p: unknown) => {
      payloads.push({ id, p })
    },
  } as unknown as TbClient
  const info = { hours: '09:00–18:00', afterHours: '24 ชม.' }
  await copyToCustomers(tb, ['c1'], { name: 'ร้าน', phone: '081', info })
  expect(payloads).toEqual([{ id: 'c1', p: { name: 'ร้าน', phone: '081', info } }])
})
