// Who may send which board command (spec 6.2). The dangerous list is read from
// thingsboard/rpc_policy.json, the same file the rule chain and tb_setup.py use.
import policy from '../../../thingsboard/rpc_policy.json'
import type { TbUser } from '@/tb/types'

export type Role = 'customer' | 'owner' | 'technician'

/** LOCAL_ONLY on the board (docs/firmware/device-api.md 1.4, 10): never from ThingsBoard */
const LOCAL_ONLY = new Set(['hardware.map.set', 'wifi.disconnect'])

const DANGEROUS = new Set<string>(policy.dangerous_methods)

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
  if (user.authority !== 'TENANT_ADMIN') return 'customer'
  return user.fishpumpRole ?? 'owner'
}

/** Same test as rpc_policy.is_dangerous and the rule chain: params are read as text. */
export function isDangerous(method: string, params?: object): boolean {
  if (DANGEROUS.has(method)) return true
  if (method !== 'cooling.mode.set') return false
  const text = JSON.stringify(params ?? {})
  return policy.dangerous_cooling_modes.some((mode) => text.includes(mode))
}

/** May the app send this as a plain RPC? Dangerous ones only go through the shop path (plan 3c). */
export function canSendDirect(method: string, params?: object): boolean {
  return !LOCAL_ONLY.has(method) && !isDangerous(method, params)
}

/** May this role change it at all, by any path? */
export function canChange(role: Role, method: string, params?: object): boolean {
  if (LOCAL_ONLY.has(method)) return false
  if (role === 'customer') return !isDangerous(method, params)
  return true
}
