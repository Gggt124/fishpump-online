// The one place the app talks to ThingsBoard (spec 9). Screens get a TbClient
// from context and never call fetch or WebSocket themselves.
import { createAuth, type Auth } from './auth'
import { createHttp, HttpError } from './http'
import { createImpersonateStorage, type ImpersonationMeta } from './impersonateStorage'
import { subscribeDevice, type DeviceSnapshot, type TsValue } from './live'
import { createQueries, type Agg, type Bucket, type Pond, type ShopAck, type ShopContact, type TbAlarm } from './queries'
import { rpcTwoWay, type RpcOptions, type RpcResult } from './rpc'
import { createShopAdmin, type ActivationLinkInfo, type AppUser, type AuditRow, type Customer, type DeviceFirmware, type FwPackage, type ShopDevice, type ShopProfile } from './shopAdmin'
import { createShopPath, type ShopWaitOptions } from './shopPath'
import type { TbUser } from './types'

export interface TbClient extends Auth {
  listPonds(user: TbUser): Promise<Pond[]>
  activeAlarms(deviceId: string): Promise<TbAlarm[]>
  history(deviceId: string, keys: string[], startTs: number, endTs: number): Promise<Record<string, TsValue[]>>
  aggHistory(deviceId: string, keys: string[], startTs: number, endTs: number, intervalMs: number, agg: Agg): Promise<Record<string, Bucket[]>>
  clearedAlarms(deviceId: string, sinceTs: number): Promise<TbAlarm[]>
  ackAlarm(alarmId: string): Promise<void>
  ackShopAlarm(alarm: TbAlarm, by: { id: string; name: string }): Promise<void>
  userSettings(): Promise<Record<string, unknown>>
  saveUserSettings(patch: Record<string, unknown>): Promise<void>
  alarmCountSince(deviceId: string, type: string, startTs: number): Promise<number>
  snapshot(deviceId: string): Promise<DeviceSnapshot>
  shopContact(customerId: string): Promise<ShopContact>
  rpc(deviceId: string, method: string, params?: object, opts?: RpcOptions): Promise<RpcResult>
  /** a dangerous method through the shop asset; waits up to 30 s for the board's answer, never resends */
  applyViaShop(deviceId: string, method: string, params: object, opts?: ShopWaitOptions): Promise<RpcResult>
  ensureShopAsset(device: { id: string; name: string }): Promise<string>
  /** read only: the shop asset id of a board, or null when it has none yet */
  findShopAsset(deviceId: string): Promise<string | null>
  listShopDevices(): Promise<ShopDevice[]>
  listCustomers(): Promise<Customer[]>
  createCustomer(c: { title: string; phone: string | null; email: string | null }): Promise<Customer>
  updateCustomer(c: { id: string; title: string; phone: string | null; email: string | null }): Promise<Customer>
  deleteCustomer(customerId: string): Promise<void>
  customerUsers(customerId: string): Promise<AppUser[]>
  tenantAdmins(): Promise<AppUser[]>
  /** creates the user; sendMail: false skips ThingsBoard activation email so the shop copies the link */
  inviteUser(u: { email: string; firstName: string | null; customerId?: string; technician?: boolean; family?: boolean; sendMail?: boolean }): Promise<{ user: AppUser; mailSent: boolean }>
  activationLinkInfo(userId: string): Promise<ActivationLinkInfo>
  activationLink(userId: string): Promise<string>
  resendInvite(email: string): Promise<void>
  deleteUser(userId: string): Promise<void>
  impersonateUser(userId: string): Promise<{ token: string; refreshToken: string }>
  impersonation(): ImpersonationMeta | null
  enterImpersonation(userId: string, meta: Omit<ImpersonationMeta, 'userId'>): Promise<TbUser>
  exitImpersonation(): Promise<TbUser | null>
  assignDevice(customerId: string, deviceId: string): Promise<void>
  unassignDevice(deviceId: string): Promise<void>
  setDeviceLabel(deviceId: string, label: string): Promise<void>
  firmwarePackages(): Promise<FwPackage[]>
  /** sets or, with null, clears the firmware the board is offered */
  assignFirmware(deviceId: string, packageId: string | null): Promise<void>
  deviceFirmware(deviceId: string): Promise<DeviceFirmware>
  shopProfile(): Promise<ShopProfile>
  saveShopProfile(p: ShopProfile): Promise<void>
  writeCustomerShop(customerId: string, p: { name: string | null; phone: string | null; info?: { since?: string | null; hours?: string | null; afterHours?: string | null; contact?: string | null; facebook?: string | null; line?: string | null } }): Promise<void>
  setPondTech(deviceId: string, tech: { name: string | null; phone: string | null }): Promise<void>
  provisionInfo(): Promise<{ key: string; secret: string } | null>
  auditLog(entity: { type: 'DEVICE' | 'ASSET'; id: string }, sinceTs: number): Promise<AuditRow[]>
  subscribe(deviceId: string, onSnapshot: (s: DeviceSnapshot) => void, onLink?: (up: boolean) => void): () => void
  token(): Promise<string | null>
}

export interface TbEnv {
  fetch: typeof fetch
  storage: Storage
  /** tab-scoped sessionStorage for owner-to-customer impersonation */
  impersonationStorage?: Storage
  socket: (url: string) => WebSocket
  /** the page origin, e.g. https://pond.example; /api and /api/ws sit on it */
  origin: string
}

export function createTbClient(env: TbEnv): TbClient {
  const imp = createImpersonateStorage(env.storage, env.impersonationStorage)
  const http = createHttp({ fetch: env.fetch, storage: imp.storage, onAuthLost: () => {} })
  const auth = createAuth(http, imp.storage)
  const q = createQueries(http)
  const shop = createShopPath(http)
  const admin = createShopAdmin(http)
  let enteringImp = false
  const resetAllCaches = () => {
    shop.resetCache()
    admin.resetCache()
    http.resetSession()
  }
  auth.onLogout(() => {
    shop.resetCache()
    admin.resetCache()
  })
  const { resetCache: _dropAdminCache, ...publicAdmin } = admin
  const wsUrl = `${env.origin.replace(/^http/, 'ws')}/api/ws`
  return {
    ...auth,
    ...q,
    ...publicAdmin,
    onLogout(cb) {
      return auth.onLogout((reason) => {
        if (enteringImp && reason === 'auth_lost') return
        cb(reason)
      })
    },
    impersonation: () => imp.read(),
    async enterImpersonation(userId, meta) {
      if (imp.read()) throw new Error('already impersonating')
      const pair = await admin.impersonateUser(userId)
      imp.enter({ ...meta, userId }, pair.token, pair.refreshToken)
      resetAllCaches()
      enteringImp = true
      try {
        const customer = await auth.currentUser()
        if (!customer) throw new HttpError(401, 'customer session invalid')
        return customer
      } catch (e) {
        imp.clear()
        imp.clearCaches()
        resetAllCaches()
        throw e
      } finally {
        enteringImp = false
      }
    },
    async exitImpersonation() {
      imp.clear()
      imp.clearCaches()
      resetAllCaches()
      return auth.currentUser()
    },
    logout() {
      imp.clear()
      imp.clearCaches()
      auth.logout()
    },
    rpc: (deviceId, method, params, opts) => rpcTwoWay(http, deviceId, method, params, opts),
    applyViaShop: shop.applyViaShop,
    ensureShopAsset: shop.ensureShopAsset,
    findShopAsset: shop.findShopAsset,
    subscribe: (deviceId, onSnapshot, onLink) =>
      subscribeDevice({ token: () => http.token(), socket: env.socket, url: wsUrl }, deviceId, onSnapshot, onLink),
    token: () => http.token(),
  }
}

export type { ActivationLinkInfo, AppUser, AuditRow, Customer, DeviceFirmware, FwPackage, ImpersonationMeta, ShopDevice, ShopProfile }
export type { Agg, Bucket, DeviceSnapshot, Pond, RpcResult, ShopAck, ShopContact, TbAlarm, TsValue }
