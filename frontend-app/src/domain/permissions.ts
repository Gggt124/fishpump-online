// Who may send which board command (spec 6.2). The dangerous list is read from
// thingsboard/rpc_policy.json, the same file the rule chain and tb_setup.py use.
import { archived } from '@/app/features'
import policy from '../../../thingsboard/rpc_policy.json'
import type { TbUser } from '@/tb/types'

export type Role = 'customer' | 'family' | 'owner' | 'technician'

export type PermissionAction =
  | 'rules.editOwn'
  | 'rules.editRange'
  | 'rules.deleteOwn'
  | 'rules.editShop'
  | 'shop.pondEdit'
  | 'shop.customers'
  | 'shop.addPond'
  | 'shop.firmware'
  | 'shop.techs'
  | 'shop.info'
  | 'notify.editSelf'
  | 'alerts.ackCustomer'

const PERMISSIONS: Record<PermissionAction, Readonly<Record<Role, boolean>>> = {
  'rules.editOwn': { customer: true, family: false, owner: false, technician: false },
  'rules.editRange': { customer: true, family: false, owner: true, technician: true },
  'rules.deleteOwn': { customer: true, family: false, owner: false, technician: false },
  'rules.editShop': { customer: false, family: false, owner: true, technician: true },
  'shop.pondEdit': { customer: false, family: false, owner: true, technician: true },
  'shop.customers': { customer: false, family: false, owner: true, technician: true },
  'shop.addPond': { customer: false, family: false, owner: true, technician: true },
  'shop.firmware': { customer: false, family: false, owner: true, technician: true },
  'shop.techs': { customer: false, family: false, owner: true, technician: false },
  'shop.info': { customer: false, family: false, owner: true, technician: false },
  'notify.editSelf': { customer: true, family: true, owner: true, technician: true },
  'alerts.ackCustomer': { customer: true, family: true, owner: false, technician: false },
}

/** LOCAL_ONLY on the board (docs/firmware/device-api.md 1.4, 10): never from ThingsBoard */
const LOCAL_ONLY = new Set(['hardware.map.set', 'wifi.disconnect'])

const DANGEROUS = new Set<string>(policy.dangerous_methods)
const SHOP_RULE_METHODS = new Set<string>(policy.shop_rule_methods)

const dangerous = (test: (m: string) => boolean): string => {
  const m = policy.dangerous_methods.find(test)
  if (!m) throw new Error('rpc_policy.json has no matching dangerous method')
  return m
}

/** The dangerous methods the shop panels send, taken from the policy so no screen spells them out. */
export const SHOP_METHOD = {
  protection: dangerous((m) => m.startsWith('protection.') && !m.includes('measure')),
  measure: dangerous((m) => m.startsWith('protection.') && m.includes('measure')),
  cooling: dangerous((m) => m.startsWith('cooling.config.')),
} as const

export function roleOf(user: TbUser): Role {
  if (user.authority !== 'TENANT_ADMIN') {
    return user.fishpumpRole === 'family' && !archived('familyRole') ? 'family' : 'customer'
  }
  return user.fishpumpRole === 'technician' ? 'technician' : 'owner'
}

/** บัญชีช่างเดิมถูกปิดใช้งานเมื่อระบบช่างถูก archive */
export function isBlockedRole(role: Role | null): boolean {
  return role === 'technician' && archived('shopStaff')
}

/** Single source of truth for UI and action permissions by role. */
export function can(role: Role, action: PermissionAction): boolean {
  return PERMISSIONS[action][role]
}

/** Same test as rpc_policy.is_dangerous and the rule chain: blocks dangerous methods, cooling test modes, and shop rule IDs 1000..64999. */
export function isDangerous(method: string, params?: object): boolean {
  if (DANGEROUS.has(method)) return true
  if (method === 'cooling.mode.set') {
    const text = JSON.stringify(params ?? {})
    return policy.dangerous_cooling_modes.some((mode) => text.includes(mode))
  }
  if (SHOP_RULE_METHODS.has(method) && params != null) {
    if (typeof params !== 'object' || Array.isArray(params)) return true
    const rawId = (params as { id?: unknown }).id
    if (rawId === undefined || rawId === null) return false
    let rid: number | null = null
    if (typeof rawId === 'number') {
      if (!Number.isInteger(rawId)) return true
      rid = rawId
    } else if (typeof rawId === 'string' && /^\d+$/.test(rawId.trim())) {
      rid = Number(rawId.trim())
    } else {
      return true
    }
    return rid >= policy.shop_rule_min_id && rid <= policy.shop_rule_max_id
  }
  return false
}

/** May the app send this as a plain RPC? Dangerous ones only go through the shop path (plan 3c). */
export function canSendDirect(method: string, params?: object): boolean {
  return !LOCAL_ONLY.has(method) && !isDangerous(method, params)
}

/** May this role change it at all, by any path? */
export function canChange(role: Role, method: string, params?: object): boolean {
  if (LOCAL_ONLY.has(method)) return false
  if (role === 'customer' || role === 'family') return !isDangerous(method, params)
  return true
}
