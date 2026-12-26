// A fake TbClient for screen tests. Tests set what ThingsBoard holds and what
// the board answers, then read rpcCalls to see what the app sent.
import { canSendDirect, isDangerous } from '@/domain/permissions'
import { LoginError, type LoginErrorKind, type LogoutReason } from '@/tb/auth'
import type { Agg, AppUser, AuditRow, Bucket, Customer, DeviceFirmware, DeviceSnapshot, FwPackage, ImpersonationMeta, Pond, RpcResult, ShopContact, ShopDevice, ShopProfile, TbAlarm, TbClient, TsValue } from '@/tb/client'
import { setImpersonatingSession } from '@/tb/impersonateStorage'
import { emptySnapshot } from '@/tb/live'
import { phoneToAttr } from '@/tb/phoneAttr'
import type { TbUser } from '@/tb/types'

export const CUSTOMER: TbUser = {
  id: 'u1', email: 'somchai@gmail.com', authority: 'CUSTOMER_USER', customerId: 'c1', firstName: 'สมชาย', tenantId: 't1', fishpumpRole: null,
}
export const OWNER: TbUser = { ...CUSTOMER, id: 'u2', authority: 'TENANT_ADMIN', customerId: null, fishpumpRole: 'owner' }

type Values = Record<string, unknown>

/** Build a snapshot: every value gets the same ts. */
export function makeSnapshot(
  parts: { telemetry?: Values; client?: Values; server?: Values },
  ts: number,
): DeviceSnapshot {
  const wrap = (v: Values = {}) =>
    Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { ts, value } as TsValue]))
  return { telemetry: wrap(parts.telemetry), client: wrap(parts.client), server: wrap(parts.server) }
}

type RpcAnswer = RpcResult | ((params: object | undefined) => RpcResult | Promise<RpcResult>)

export interface RpcCall {
  deviceId: string
  method: string
  params: object | undefined
}

export interface ShopCall {
  deviceId: string
  method: string
  params: object
}

export interface AggCall {
  deviceId: string
  keys: string[]
  startTs: number
  endTs: number
  intervalMs: number
  agg: Agg
}

export interface FakeTb extends TbClient {
  rpcCalls: RpcCall[]
  /** every applyViaShop that reached the shop path (dangerous methods only) */
  shopCalls: ShopCall[]
  /** device ids ensureShopAsset was asked about */
  ensuredAssets: Array<{ id: string; name: string }>
  /** the shop asset id findShopAsset answers per device id; default `shop-<device id>`, null = no asset */
  shopAssetIds: Record<string, string | null>
  user: TbUser | null
  ponds: Pond[]
  alarms: Record<string, TbAlarm[]>
  snapshots: Record<string, DeviceSnapshot>
  histories: Record<string, Record<string, TsValue[]>>
  alarmCounts: Record<string, number>
  /** aggregated history per device and key; aggHistory returns the buckets that start inside the range.
   *  A plain list answers every aggregate; `{ AVG, MIN, MAX }` gives each its own. */
  buckets: Record<string, Record<string, Bucket[] | Partial<Record<Agg, Bucket[]>>>>
  /** every aggHistory request, in order */
  aggCalls: AggCall[]
  clearedAlarmList: Record<string, TbAlarm[]>
  /** alarm ids the app acknowledged */
  acked: string[]
  /** shop technician acknowledgements recorded via ackShopAlarm */
  shopAcked: Array<{ alarmId: string; by: { id: string; name: string }; at: number }>
  /** device SERVER_SCOPE tech writes via setPondTech */
  techWrites: Array<{ deviceId: string; tech: { name: string | null; phone: string | null } }>
  /** what userSettings returns; saveUserSettings merges into it */
  settings: Record<string, unknown>
  /** every patch saveUserSettings got, in order */
  savedSettings: Record<string, unknown>[]
  /** what changePassword answers; default 'ok' */
  passwordChange: 'ok' | 'wrong_current' | 'rejected' | 'network'
  passwordChanges: Array<{ current: string; next: string }>
  savedPhones: Array<string | null>
  shop: ShopContact
  // the shop screens (plan 3c)
  customers: Customer[]
  /** the users of each customer, by customer id */
  users: Record<string, AppUser[]>
  /** the tenant's own users (owner and technicians) */
  admins: AppUser[]
  devices: ShopDevice[]
  /** labels the app set, by device id */
  labels: Record<string, string>
  /** device id -> customer id the app assigned */
  assigned: Record<string, string>
  firmware: FwPackage[]
  /** firmware package each device was offered (null = cleared), by device id */
  offered: Record<string, string | null>
  deviceFw: Record<string, DeviceFirmware>
  shopProfileValue: ShopProfile
  /** what writeCustomerShop wrote, by customer id */
  customerShop: Record<string, { name: string | null; phone: string | null; info?: { since?: string | null; hours?: string | null; afterHours?: string | null; contact?: string | null; facebook?: string | null; line?: string | null } }>
  provision: { key: string; secret: string } | null
  audit: Record<string, AuditRow[]>
  /** false makes inviteUser answer mailSent false */
  mailServer: boolean
  invited: Array<{ email: string; firstName: string | null; customerId?: string; technician?: boolean; family?: boolean; sendMail?: boolean }>
  invitedUsers: Array<{ email: string; firstName: string | null; customerId?: string; technician?: boolean; family?: boolean; sendMail?: boolean }>
  resent: string[]
  /** the shop-admin writes in the order they happened, e.g. `createCustomer`, `assignDevice:d1` */
  log: string[]
  deletedUsers: string[]
  updatedCustomers: Customer[]
  deletedCustomers: string[]
  unassignedDevices: string[]
  impersonationMeta: ImpersonationMeta | null
  impersonateError: unknown
  ownerAfterExit: TbUser | null | undefined
  impersonatedCalls: Array<{ userId: string; meta: Omit<ImpersonationMeta, 'userId'> }>
  exitCalls: number
  /** what login does with these credentials; default: password "pw" signs in as `user ?? CUSTOMER` */
  loginAs: (email: string, password: string) => Promise<TbUser>
  /** the board's answer per method; default { ok: true, reply: { ok: true } } */
  onRpc(method: string, answer: RpcAnswer): void
  /** the answer of the shop path per method; default { ok: true, reply: { ok: true } } */
  onShop(method: string, answer: RpcAnswer): void
  /** merge values into a board's snapshot and tell its subscribers */
  push(deviceId: string, s: DeviceSnapshot): void
  setLink(deviceId: string, up: boolean): void
  /** the session is gone (refresh failed) */
  loseSession(reason?: LogoutReason): void
  subscribers(deviceId: string): number
  /** how many times the app opened a live link to the board, closed ones included */
  opened(deviceId: string): number
}

function merge(a: DeviceSnapshot, b: DeviceSnapshot): DeviceSnapshot {
  return {
    telemetry: { ...a.telemetry, ...b.telemetry },
    client: { ...a.client, ...b.client },
    server: { ...a.server, ...b.server },
  }
}

export function loginFails(kind: LoginErrorKind) {
  return async () => {
    throw new LoginError(kind)
  }
}

export function createFakeTb(init: Partial<Pick<FakeTb, 'user' | 'ponds' | 'alarms' | 'snapshots' | 'histories' | 'shop'>> = {}): FakeTb {
  const answers = new Map<string, RpcAnswer>()
  const shopAnswers = new Map<string, RpcAnswer>()
  const subs = new Map<string, Set<{ onSnapshot: (s: DeviceSnapshot) => void; onLink?: (up: boolean) => void }>>()
  const logoutListeners = new Set<(reason?: LogoutReason) => void>()
  const opens = new Map<string, number>()
  let ownerBackup: TbUser | null = null

  const fake: FakeTb = {
    rpcCalls: [],
    shopCalls: [],
    ensuredAssets: [],
    shopAssetIds: {},
    user: init.user === undefined ? CUSTOMER : init.user,
    ponds: init.ponds ?? [{ id: 'd1', name: 'fishpump-1de564', label: 'บ่อหน้าบ้าน' }],
    alarms: init.alarms ?? {},
    snapshots: init.snapshots ?? {},
    histories: init.histories ?? {},
    alarmCounts: {},
    buckets: {},
    aggCalls: [],
    clearedAlarmList: {},
    acked: [],
    shopAcked: [],
    techWrites: [],
    settings: { fishpump: { onboarded_at: 1_700_000_000_000 } },
    savedSettings: [],
    passwordChange: 'ok',
    passwordChanges: [],
    savedPhones: [],
    shop: init.shop ?? { name: null, phone: null },
    customers: [],
    users: {},
    admins: [],
    devices: [],
    labels: {},
    assigned: {},
    firmware: [],
    offered: {},
    deviceFw: {},
    shopProfileValue: { name: null, phone: null, server: null },
    customerShop: {},
    provision: null,
    audit: {},
    mailServer: true,
    invited: [],
    invitedUsers: [],
    resent: [],
    log: [],
    deletedUsers: [],
    updatedCustomers: [],
    deletedCustomers: [],
    unassignedDevices: [],
    impersonationMeta: null,
    impersonateError: null,
    ownerAfterExit: undefined,
    impersonatedCalls: [],
    exitCalls: 0,
    loginAs: async (_email, password) => {
      if (password !== 'pw') throw new LoginError('bad_credentials')
      fake.user = fake.user ?? CUSTOMER
      return fake.user
    },

    // Auth
    async login(email, password) {
      const u = await fake.loginAs(email, password)
      fake.user = u
      return u
    },
    logout() {
      fake.impersonationMeta = null
      setImpersonatingSession(false)
      ownerBackup = null
      fake.user = null
      logoutListeners.forEach((cb) => cb('logout'))
    },
    async currentUser() {
      return fake.user
    },
    async requestReset() {},
    async activate() {
      fake.user = fake.user ?? CUSTOMER
      return fake.user
    },
    async resetPassword() {
      fake.user = fake.user ?? CUSTOMER
      return fake.user
    },
    async changePassword(current, next) {
      fake.passwordChanges.push({ current, next })
      return fake.passwordChange
    },
    async savePhone(phone) {
      fake.savedPhones.push(phone)
      fake.user = { ...(fake.user ?? CUSTOMER), phone }
      return fake.user
    },
    async passwordPolicy() {
      return { minimumLength: 6 }
    },
    onLogout(cb) {
      logoutListeners.add(cb)
      return () => {
        logoutListeners.delete(cb)
      }
    },
    async token() {
      return fake.user ? 'fake-jwt' : null
    },

    // Queries
    async listPonds() {
      return fake.ponds
    },
    async activeAlarms(deviceId) {
      return fake.alarms[deviceId] ?? []
    },
    async history(deviceId, keys, startTs, endTs) {
      const h = fake.histories[deviceId] ?? {}
      return Object.fromEntries(keys.map((k) => [k, (h[k] ?? []).filter((p) => p.ts >= startTs && p.ts <= endTs)]))
    },
    async aggHistory(deviceId, keys, startTs, endTs, intervalMs, agg) {
      fake.aggCalls.push({ deviceId, keys, startTs, endTs, intervalMs, agg })
      const b = fake.buckets[deviceId] ?? {}
      const of = (k: string): Bucket[] => {
        const v = b[k]
        return (Array.isArray(v) ? v : v?.[agg]) ?? []
      }
      return Object.fromEntries(keys.map((k) => [k, of(k).filter((p) => p.ts >= startTs && p.ts < endTs)]))
    },
    async clearedAlarms(deviceId, sinceTs) {
      return (fake.clearedAlarmList[deviceId] ?? []).filter((a) => a.startTs >= sinceTs)
    },
    async ackAlarm(alarmId) {
      fake.acked.push(alarmId)
    },
    async ackShopAlarm(alarm, by) {
      const at = Date.now()
      const shopAck = { by: by.id, name: by.name, at }
      fake.shopAcked.push({ alarmId: alarm.id, by, at })
      for (const list of [...Object.values(fake.alarms), ...Object.values(fake.clearedAlarmList)]) {
        const hit = list.find((a) => a.id === alarm.id)
        if (hit) hit.shopAck = shopAck
      }
    },
    async userSettings() {
      return fake.settings
    },
    async saveUserSettings(patch) {
      fake.savedSettings.push(patch)
      fake.settings = { ...fake.settings, ...patch }
    },
    async alarmCountSince(deviceId, type) {
      return fake.alarmCounts[`${deviceId}/${type}`] ?? 0
    },
    async shopContact() {
      return fake.shop
    },
    async listShopDevices() {
      return fake.devices.map((d) => ({
        ...d,
        label: fake.labels[d.id] ?? d.label,
        customerId: fake.assigned[d.id] ?? d.customerId,
        customerTitle: fake.assigned[d.id] ? (fake.customers.find((c) => c.id === fake.assigned[d.id])?.title ?? d.customerTitle) : d.customerTitle,
        firmwareId: d.id in fake.offered ? fake.offered[d.id] : d.firmwareId,
      }))
    },
    async listCustomers() {
      return fake.customers
    },
    async createCustomer(c) {
      fake.log.push('createCustomer')
      const made = { id: `c${fake.customers.length + 1}`, ...c }
      fake.customers.push(made)
      return made
    },
    async updateCustomer(c) {
      const next: Customer = { id: c.id, title: c.title, phone: c.phone, email: c.email }
      fake.updatedCustomers.push(next)
      fake.customers = fake.customers.map((x) => (x.id === c.id ? next : x))
      fake.devices = fake.devices.map((d) => (d.customerId === c.id ? { ...d, customerTitle: c.title } : d))
      return next
    },
    async deleteCustomer(customerId) {
      fake.deletedCustomers.push(customerId)
      fake.customers = fake.customers.filter((x) => x.id !== customerId)
      delete fake.users[customerId]
      fake.devices = fake.devices.map((d) => (d.customerId === customerId ? { ...d, customerId: null, customerTitle: null } : d))
    },
    async customerUsers(customerId) {
      return fake.users[customerId] ?? []
    },
    async tenantAdmins() {
      return fake.admins
    },
    async inviteUser(u) {
      fake.log.push('inviteUser')
      fake.invited.push(u)
      fake.invitedUsers.push(u)
      const user: AppUser = {
        id: `u-${u.email}`, email: u.email, firstName: u.firstName,
        authority: u.customerId ? 'CUSTOMER_USER' : 'TENANT_ADMIN',
        role: u.customerId ? (u.family ? 'family' : null) : u.technician ? 'technician' : 'owner', lastLoginTs: null, activated: false,
      }
      if (u.customerId) fake.users[u.customerId] = [...(fake.users[u.customerId] ?? []), user]
      else fake.admins = [...fake.admins, user]
      return { user, mailSent: u.sendMail === false ? false : fake.mailServer }
    },
    async activationLinkInfo(userId) {
      return { url: await fake.activationLink(userId), ttlMs: 86_400_000 }
    },
    async activationLink(userId) {
      return `https://fishpump.test/login/activate?activateToken=${userId}`
    },
    async resendInvite(email) {
      fake.resent.push(email)
    },
    async deleteUser(userId) {
      fake.deletedUsers.push(userId)
      fake.admins = fake.admins.filter((u) => u.id !== userId)
      for (const k of Object.keys(fake.users)) fake.users[k] = fake.users[k].filter((u) => u.id !== userId)
    },
    async impersonateUser() {
      if (fake.impersonateError) throw fake.impersonateError
      return { token: 'mock-tok', refreshToken: 'mock-ref' }
    },
    impersonation() {
      return fake.impersonationMeta
    },
    async enterImpersonation(userId, meta) {
      if (fake.impersonationMeta) throw new Error('already impersonating')
      if (fake.impersonateError) throw fake.impersonateError
      ownerBackup = fake.user
      fake.impersonationMeta = { ...meta, userId }
      setImpersonatingSession(true)
      const matched = Object.values(fake.users).flat().find((u) => u.id === userId)
      fake.user = matched
        ? { ...CUSTOMER, id: matched.id, email: matched.email, firstName: matched.firstName ?? meta.label, customerId: meta.customerId }
        : { ...CUSTOMER, id: userId, email: meta.email, firstName: meta.label, customerId: meta.customerId }
      fake.impersonatedCalls.push({ userId, meta })
      return fake.user
    },
    async exitImpersonation() {
      fake.exitCalls += 1
      fake.impersonationMeta = null
      setImpersonatingSession(false)
      fake.user = fake.ownerAfterExit !== undefined ? fake.ownerAfterExit : ownerBackup
      ownerBackup = null
      return fake.user
    },
    async assignDevice(customerId, deviceId) {
      fake.log.push(`assignDevice:${deviceId}`)
      fake.assigned[deviceId] = customerId
      const title = fake.customers.find((c) => c.id === customerId)?.title ?? null
      fake.devices = fake.devices.map((d) => (d.id === deviceId ? { ...d, customerId, customerTitle: title } : d))
    },
    async unassignDevice(deviceId) {
      fake.log.push(`unassignDevice:${deviceId}`)
      fake.unassignedDevices.push(deviceId)
      delete fake.assigned[deviceId]
      fake.devices = fake.devices.map((d) => (d.id === deviceId ? { ...d, customerId: null, customerTitle: null } : d))
    },
    async setDeviceLabel(deviceId, label) {
      fake.labels[deviceId] = label
    },
    async firmwarePackages() {
      return fake.firmware
    },
    async assignFirmware(deviceId, packageId) {
      fake.offered[deviceId] = packageId
    },
    async deviceFirmware(deviceId) {
      return fake.deviceFw[deviceId] ?? { running: null, state: null, error: null, stateTs: null, keyFp: null, devKey: false }
    },
    async shopProfile() {
      return fake.shopProfileValue
    },
    async saveShopProfile(p) {
      fake.shopProfileValue = p
    },
    async writeCustomerShop(customerId, p) {
      fake.log.push('writeCustomerShop')
      const prevSince = fake.customerShop[customerId]?.info?.since
      fake.customerShop[customerId] = p.info && p.info.since === undefined && prevSince !== undefined
        ? { ...p, info: { ...p.info, since: prevSince } }
        : p
    },
    async setPondTech(deviceId, tech) {
      fake.techWrites.push({ deviceId, tech })
      const snap = fake.snapshots[deviceId]
      if (snap) {
        snap.server = {
          ...snap.server,
          tech: { ts: Date.now(), value: { name: tech.name?.trim() || '', phone: phoneToAttr(tech.phone) } },
        }
      }
    },
    async provisionInfo() {
      return fake.provision
    },
    async auditLog(entity, sinceTs) {
      return (fake.audit[entity.id] ?? []).filter((r) => r.ts >= sinceTs)
    },
    async snapshot(deviceId) {
      return fake.snapshots[deviceId] ?? emptySnapshot()
    },

    async rpc(deviceId, method, params) {
      fake.rpcCalls.push({ deviceId, method, params })
      if (!canSendDirect(method, params)) return { ok: false, error: 'not_allowed', reply: null }
      const a = answers.get(method)
      if (!a) return { ok: true, reply: { ok: true } }
      return typeof a === 'function' ? a(params) : a
    },

    async applyViaShop(deviceId, method, params) {
      if (!isDangerous(method, params)) return { ok: false, error: 'not_allowed', reply: null }
      fake.shopCalls.push({ deviceId, method, params })
      const a = shopAnswers.get(method)
      if (!a) return { ok: true, reply: { ok: true } }
      return typeof a === 'function' ? a(params) : a
    },
    async findShopAsset(deviceId) {
      return deviceId in fake.shopAssetIds ? fake.shopAssetIds[deviceId] : `shop-${deviceId}`
    },
    async ensureShopAsset(device) {
      fake.ensuredAssets.push(device)
      return `shop-${device.id}`
    },

    subscribe(deviceId, onSnapshot, onLink) {
      const entry = { onSnapshot, onLink }
      opens.set(deviceId, (opens.get(deviceId) ?? 0) + 1)
      if (!subs.has(deviceId)) subs.set(deviceId, new Set())
      subs.get(deviceId)!.add(entry)
      const s = fake.snapshots[deviceId]
      if (s) {
        queueMicrotask(() => {
          if (!subs.get(deviceId)?.has(entry)) return
          onLink?.(true)
          onSnapshot(fake.snapshots[deviceId])
        })
      }
      return () => {
        subs.get(deviceId)?.delete(entry)
      }
    },

    // test side
    onRpc(method, answer) {
      answers.set(method, answer)
    },
    onShop(method, answer) {
      shopAnswers.set(method, answer)
    },
    push(deviceId, s) {
      fake.snapshots[deviceId] = merge(fake.snapshots[deviceId] ?? emptySnapshot(), s)
      subs.get(deviceId)?.forEach((e) => e.onSnapshot(fake.snapshots[deviceId]))
    },
    setLink(deviceId, up) {
      subs.get(deviceId)?.forEach((e) => e.onLink?.(up))
    },
    loseSession(reason = 'auth_lost') {
      if (fake.impersonationMeta === null) fake.user = null
      logoutListeners.forEach((cb) => cb(reason))
    },
    subscribers(deviceId) {
      return subs.get(deviceId)?.size ?? 0
    },
    opened(deviceId) {
      return opens.get(deviceId) ?? 0
    },
  }
  return fake
}
