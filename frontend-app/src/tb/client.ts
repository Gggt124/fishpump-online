// The one place the app talks to ThingsBoard (spec 9). Screens get a TbClient
// from context and never call fetch or WebSocket themselves.
import { createAuth, type Auth } from './auth'
import { createHttp } from './http'
import { subscribeDevice, type DeviceSnapshot, type TsValue } from './live'
import { createQueries, type Agg, type Bucket, type Pond, type ShopContact, type TbAlarm } from './queries'
import { rpcTwoWay, type RpcOptions, type RpcResult } from './rpc'
import { createShopPath, type ShopWaitOptions } from './shopPath'
import type { TbUser } from './types'

export interface TbClient extends Auth {
  listPonds(user: TbUser): Promise<Pond[]>
  activeAlarms(deviceId: string): Promise<TbAlarm[]>
  history(deviceId: string, keys: string[], startTs: number, endTs: number): Promise<Record<string, TsValue[]>>
  aggHistory(deviceId: string, keys: string[], startTs: number, endTs: number, intervalMs: number, agg: Agg): Promise<Record<string, Bucket[]>>
  clearedAlarms(deviceId: string, sinceTs: number): Promise<TbAlarm[]>
  ackAlarm(alarmId: string): Promise<void>
  userSettings(): Promise<Record<string, unknown>>
  saveUserSettings(patch: Record<string, unknown>): Promise<void>
  alarmCountSince(deviceId: string, type: string, startTs: number): Promise<number>
  snapshot(deviceId: string): Promise<DeviceSnapshot>
  shopContact(customerId: string): Promise<ShopContact>
  rpc(deviceId: string, method: string, params?: object, opts?: RpcOptions): Promise<RpcResult>
  /** a dangerous method through the shop asset; waits up to 30 s for the board's answer, never resends */
  applyViaShop(deviceId: string, method: string, params: object, opts?: ShopWaitOptions): Promise<RpcResult>
  ensureShopAsset(device: { id: string; name: string }): Promise<string>
  subscribe(deviceId: string, onSnapshot: (s: DeviceSnapshot) => void, onLink?: (up: boolean) => void): () => void
}

export interface TbEnv {
  fetch: typeof fetch
  storage: Storage
  socket: (url: string) => WebSocket
  /** the page origin, e.g. https://pond.example; /api and /api/ws sit on it */
  origin: string
}

export function createTbClient(env: TbEnv): TbClient {
  const http = createHttp({ fetch: env.fetch, storage: env.storage, onAuthLost: () => {} })
  const auth = createAuth(http, env.storage)
  const q = createQueries(http)
  const shop = createShopPath(http)
  const wsUrl = `${env.origin.replace(/^http/, 'ws')}/api/ws`
  return {
    ...auth,
    ...q,
    rpc: (deviceId, method, params, opts) => rpcTwoWay(http, deviceId, method, params, opts),
    applyViaShop: shop.applyViaShop,
    ensureShopAsset: shop.ensureShopAsset,
    subscribe: (deviceId, onSnapshot, onLink) =>
      subscribeDevice({ token: () => http.token(), socket: env.socket, url: wsUrl }, deviceId, onSnapshot, onLink),
  }
}

export type { Agg, Bucket, DeviceSnapshot, Pond, RpcResult, ShopContact, TbAlarm, TsValue }
