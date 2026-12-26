import policy from '../../../thingsboard/rpc_policy.json'
import { toUser } from '@/tb/auth'
import type { TbUser } from '@/tb/types'
import { can, canChange, canSendDirect, isBlockedRole, isDangerous, roleOf, SHOP_METHOD, type PermissionAction, type Role } from './permissions'

// spec 6.2, every row
test.each<[Role, string, object, boolean]>([
  ['customer', 'pump.start', {}, true],
  ['customer', 'pump.stop', {}, true],
  ['customer', 'pump.control', { action: 'stop', resume_after_min: 30 }, true],
  ['customer', 'pump.config.set', {}, true],
  ['customer', 'alarms.rules.set', {}, true],
  ['customer', 'alarms.rules.delete', {}, true],
  ['customer', 'alarms.ack', {}, true],
  ['customer', 'wifi.scan', {}, true],
  ['customer', 'wifi.connect', {}, true],
  ['customer', 'wifi.profiles.save', {}, true],
  ['customer', 'cooling.mode.set', { mode: 'auto' }, true],
  ['customer', 'cooling.mode.set', { mode: 'force_off' }, true],
  ['customer', 'cooling.mode.set', { mode: 'test' }, false],
  ['customer', 'cooling.mode.set', { mode: 'test_on' }, false],
  ['customer', 'protection.set', {}, false],
  ['customer', 'protection.measure.set', {}, false],
  ['customer', 'cooling.config.set', {}, false],
  ['customer', 'water.calibrate', {}, false],
  ['customer', 'water.calibrate.cancel', {}, false],
  ['customer', 'water.offset', {}, false],
  ['customer', 'power.reset_energy', {}, false],
  ['customer', 'hardware.map.set', {}, false],
  ['technician', 'protection.set', {}, true],
  ['technician', 'cooling.mode.set', { mode: 'test' }, true],
  ['owner', 'cooling.config.set', {}, true],
  ['owner', 'hardware.map.set', {}, false],
  ['technician', 'wifi.disconnect', {}, false],
])('%s may change %s %j: %s', (role, method, params, want) => {
  expect(canChange(role, method, params)).toBe(want)
})

test('every dangerous method in rpc_policy.json is refused direct', () => {
  for (const m of policy.dangerous_methods) {
    expect(isDangerous(m, {})).toBe(true)
    expect(canSendDirect(m, {})).toBe(false)
  }
})

test('shop-range alarm rule IDs (1000..64999) are blocked direct while customer range passes', () => {
  for (const m of policy.shop_rule_methods) {
    expect(canSendDirect(m, {})).toBe(true)
    expect(canSendDirect(m, { id: 150 })).toBe(true)
    expect(canSendDirect(m, { id: 999 })).toBe(true)
    expect(canSendDirect(m, { id: 1000 })).toBe(false)
    expect(canSendDirect(m, { id: 64999 })).toBe(false)
    expect(canSendDirect(m, { id: 65000 })).toBe(true)
    expect(canChange('customer', m, { id: 1000 })).toBe(false)
    expect(canChange('owner', m, { id: 1000 })).toBe(true)
  }
})

test('cooling test modes are refused direct, auto and force_off are not', () => {
  for (const mode of policy.dangerous_cooling_modes) expect(canSendDirect('cooling.mode.set', { mode })).toBe(false)
  expect(canSendDirect('cooling.mode.set', { mode: 'auto' })).toBe(true)
  expect(canSendDirect('cooling.mode.set', { mode: 'force_off' })).toBe(true)
})

test('reads params as text like the rule chain does', () => {
  expect(isDangerous('cooling.mode.set', { mode: 'auto', note: 'test' })).toBe(true)
})

test('local-only methods are refused direct', () => {
  expect(canSendDirect('hardware.map.set', {})).toBe(false)
  expect(canSendDirect('wifi.disconnect')).toBe(false)
})

const user = (u: Partial<TbUser>): TbUser => ({
  id: 'u', email: 'e', authority: 'CUSTOMER_USER', customerId: 'c', firstName: null, tenantId: 't1', fishpumpRole: null, ...u,
})

test('roleOf maps authority and fishpump_role', () => {
  expect(roleOf(user({}))).toBe('customer')
  // archived familyRole: family accounts act as plain customers
  expect(roleOf(user({ fishpumpRole: 'family' }))).toBe('customer')
  expect(roleOf(user({ authority: 'TENANT_ADMIN', customerId: null }))).toBe('owner')
  expect(roleOf(user({ authority: 'TENANT_ADMIN', customerId: null, fishpumpRole: 'technician' }))).toBe('technician')
  expect(roleOf(user({ authority: 'TENANT_ADMIN', customerId: null, fishpumpRole: 'family' }))).toBe('owner')
  // a customer user is a customer whatever additionalInfo says unless family
  expect(roleOf(user({ fishpumpRole: 'owner' }))).toBe('customer')
  expect(roleOf(user({ fishpumpRole: 'technician' }))).toBe('customer')
})

test('isBlockedRole blocks archived technician accounts only', () => {
  expect(isBlockedRole('technician')).toBe(true)
  expect(isBlockedRole('owner')).toBe(false)
  expect(isBlockedRole('customer')).toBe(false)
  expect(isBlockedRole('family')).toBe(false)
  expect(isBlockedRole(null)).toBe(false)
})

test('toUser parses family from additionalInfo.fishpump_role', () => {
  expect(toUser({ id: { id: 'u1' }, email: 'f@b.co', authority: 'CUSTOMER_USER', customerId: { id: 'c1' }, additionalInfo: { fishpump_role: 'family' } }).fishpumpRole).toBe('family')
  expect(toUser({ id: { id: 'u2' }, email: 'c@b.co', authority: 'CUSTOMER_USER', customerId: { id: 'c1' }, additionalInfo: { fishpump_role: 'unknown' } }).fishpumpRole).toBeNull()
})

test('family can still send non-dangerous RPCs via canChange, never dangerous ones', () => {
  expect(canChange('family', 'pump.start', {})).toBe(true)
  expect(canChange('family', 'cooling.mode.set', { mode: 'auto' })).toBe(true)
  expect(canChange('family', 'protection.set', {})).toBe(false)
  expect(canChange('family', 'hardware.map.set', {})).toBe(false)
})

const PERMISSION_MATRIX: Array<[PermissionAction, Record<Role, boolean>]> = [
  ['rules.editOwn', { customer: true, family: false, owner: false, technician: false }],
  ['rules.editRange', { customer: true, family: false, owner: true, technician: true }],
  ['rules.deleteOwn', { customer: true, family: false, owner: false, technician: false }],
  ['rules.editShop', { customer: false, family: false, owner: true, technician: true }],
  ['shop.pondEdit', { customer: false, family: false, owner: true, technician: true }],
  ['shop.customers', { customer: false, family: false, owner: true, technician: true }],
  ['shop.addPond', { customer: false, family: false, owner: true, technician: true }],
  ['shop.firmware', { customer: false, family: false, owner: true, technician: true }],
  ['shop.techs', { customer: false, family: false, owner: true, technician: false }],
  ['shop.info', { customer: false, family: false, owner: true, technician: false }],
  ['notify.editSelf', { customer: true, family: true, owner: true, technician: true }],
  ['alerts.ackCustomer', { customer: true, family: true, owner: false, technician: false }],
]

test.each(PERMISSION_MATRIX)('can(%s) matches full role matrix', (action, expected) => {
  for (const role of ['customer', 'family', 'owner', 'technician'] as const) {
    expect(can(role, action)).toBe(expected[role])
  }
})

test('SHOP_METHOD names the dangerous methods the shop panels send, read from the policy', () => {
  expect(SHOP_METHOD).toEqual({
    protection: 'protection.set',
    measure: 'protection.measure.set',
    cooling: 'cooling.config.set',
  })
  for (const m of Object.values(SHOP_METHOD)) expect(isDangerous(m)).toBe(true)
})
