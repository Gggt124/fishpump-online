// The shop path (plan 3c): dangerous settings are written as an apply_request
// on the board's shop asset; the fishpump_shop rule chain forwards it to the
// board and writes apply_result back. Every name comes from rpc_policy.json.
import policy from '../../../thingsboard/rpc_policy.json'
import { isDangerous } from '@/domain/permissions'
import { AuthLostError, HttpError, type Http } from './http'
import type { RpcReply, RpcResult } from './rpc'

const SHOP = policy.shop

export interface ShopWaitOptions {
  /** how long to wait for apply_result (default 30000 ms) */
  waitMs?: number
  /** time between looks at apply_result (default 1000 ms) */
  pollMs?: number
}

export interface ShopPath {
  applyViaShop(deviceId: string, method: string, params: object, opts?: ShopWaitOptions): Promise<RpcResult>
  /** make sure the board has its shop asset like tb_setup.py does; returns the asset id */
  ensureShopAsset(device: { id: string; name: string }): Promise<string>
  /** the shop asset id of a board, read only (no creating, no fixing); null when the board or its asset does not exist */
  findShopAsset(deviceId: string): Promise<string | null>
  /** drop cached device->asset ids (called on logout/session change) */
  resetCache(): void
}

type EntityId = { id?: string }
interface Asset {
  id?: EntityId
  customerId?: EntityId | null
}
interface AttrRow {
  key?: string
  value?: unknown
}

const NULL_ID = '13814000-1dd2-11b2-8080-808080808080'
const POLL_GET_TIMEOUT_MS = 5000
const REQUEST_TIMEOUT_MS = 15_000

const shopAssetName = (boardName: string) => `${SHOP.asset_name_prefix}${boardName}`
const attrsPath = (type: 'ASSET' | 'DEVICE', id: string) => `/api/plugins/telemetry/${type}/${id}/attributes/SERVER_SCOPE`
const valuesPath = (type: 'ASSET' | 'DEVICE', id: string) => `/api/plugins/telemetry/${type}/${id}/values/attributes/SERVER_SCOPE`
const ok2xx = (status: number) => status >= 200 && status < 300
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** A v4 UUID. crypto.randomUUID exists only in a secure context (https or localhost); plain http on the LAN has only getRandomValues. */
function newRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** an attribute value may arrive as an object or as JSON text */
function asObject(value: unknown): Record<string, unknown> | null {
  let v = value
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      return null
    }
  }
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

/** the object behind a 404-able GET, or null on 404 */
async function getOrNull<T>(http: Http, path: string, query?: Record<string, string | number>): Promise<T | null> {
  try {
    return await http.get<T>(path, query)
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null
    throw e
  }
}

export function createShopPath(http: Http): ShopPath {
  /** asset id per device id, so the lookup happens once */
  const assetIds = new Map<string, string>()

  async function findAssetId(deviceId: string): Promise<string | null> {
    const known = assetIds.get(deviceId)
    if (known) return known
    const device = await getOrNull<{ name?: string }>(http, `/api/device/${deviceId}`)
    if (!device?.name) return null
    const asset = await getOrNull<Asset>(http, '/api/tenant/assets', { assetName: shopAssetName(device.name) })
    const id = asset?.id?.id
    if (!id) return null
    assetIds.set(deviceId, id)
    return id
  }

  /** the apply_result of this request, or null while it has not arrived (or the look failed) */
  async function lookForResult(assetId: string, requestId: string): Promise<Record<string, unknown> | null> {
    try {
      const rows = await http.get<AttrRow[]>(valuesPath('ASSET', assetId), { keys: SHOP.result_key }, POLL_GET_TIMEOUT_MS)
      const row = Array.isArray(rows) ? rows.find((r) => r.key === SHOP.result_key) : undefined
      const result = asObject(row?.value)
      return result && result.request_id === requestId ? result : null
    } catch (e) {
      if (e instanceof AuthLostError) throw e
      return null
    }
  }

  async function applyViaShop(deviceId: string, method: string, params: object, opts: ShopWaitOptions = {}): Promise<RpcResult> {
    if (!isDangerous(method, params)) return { ok: false, error: 'not_allowed', reply: null }
    let assetId: string | null
    try {
      assetId = await findAssetId(deviceId)
    } catch (e) {
      if (e instanceof AuthLostError) throw e
      return { ok: false, error: e instanceof HttpError ? 'rpc_failed' : 'network', reply: null }
    }
    if (!assetId) return { ok: false, error: 'no_shop_asset', reply: null }

    const requestId = newRequestId()
    // written once; a repeat could change the pump twice
    const sent = await http.post(
      attrsPath('ASSET', assetId),
      { [SHOP.request_key]: { request_id: requestId, method, params } },
      { timeoutMs: REQUEST_TIMEOUT_MS },
    )
    // the write may have landed (a rejected send, a hang or a 5xx) and the rule chain may still run, so the result is not known
    if (sent.status === 0 || sent.status === 408 || sent.status >= 500) return { ok: false, error: 'unknown_result', reply: null }
    if (!ok2xx(sent.status)) return { ok: false, error: 'rpc_failed', reply: null }

    const waitMs = opts.waitMs ?? 30_000
    const pollMs = opts.pollMs ?? 1000
    const deadline = Date.now() + waitMs
    do {
      await sleep(Math.max(0, Math.min(pollMs, deadline - Date.now())))
      const r = await lookForResult(assetId, requestId)
      if (r) {
        const reply = asObject(r.reply) as RpcReply | null
        if (r.ok === true) return { ok: true, reply: reply ?? {} }
        return { ok: false, error: typeof r.error === 'string' && r.error ? r.error : 'rpc_failed', reply }
      }
    } while (Date.now() < deadline)
    return { ok: false, error: 'unknown_result', reply: null }
  }

  async function shopAssetProfileId(): Promise<string> {
    for (let page = 0; ; page++) {
      const res = await http.get<{ data?: Array<{ id?: EntityId; name?: string }>; hasNext?: boolean }>('/api/assetProfiles', {
        pageSize: 100, page, textSearch: SHOP.asset_profile,
      })
      const hit = res.data?.find((p) => p.name === SHOP.asset_profile)
      if (hit?.id?.id) return hit.id.id
      if (!res.hasNext) throw new Error('no_asset_profile')
    }
  }

  async function writeOk(path: string, body: unknown): Promise<void> {
    const res = await http.post(path, body)
    if (!ok2xx(res.status)) throw new Error('rpc_failed')
  }

  async function ensureShopAsset(device: { id: string; name: string }): Promise<string> {
    const name = shopAssetName(device.name)
    let asset = await getOrNull<Asset>(http, '/api/tenant/assets', { assetName: name })
    if (!asset) {
      const profileId = await shopAssetProfileId()
      const made = await http.post<Asset>('/api/asset', {
        name, label: device.name, assetProfileId: { id: profileId, entityType: 'ASSET_PROFILE' },
      })
      if (!ok2xx(made.status) || !made.body?.id?.id) throw new Error('rpc_failed')
      asset = made.body
    }
    const assetId = asset.id!.id!
    const customer = asset.customerId?.id
    if (customer && customer !== NULL_ID) {
      const back = await http.del(`/api/customer/asset/${assetId}`)
      if (!ok2xx(back.status)) throw new Error('rpc_failed')
    }
    const rel = await getOrNull(http, '/api/relation', {
      fromId: assetId, fromType: 'ASSET', relationType: SHOP.relation_type, toId: device.id, toType: 'DEVICE',
    })
    if (!rel) {
      await writeOk('/api/relation', {
        from: { id: assetId, entityType: 'ASSET' }, to: { id: device.id, entityType: 'DEVICE' },
        type: SHOP.relation_type, typeGroup: 'COMMON',
      })
    }
    // the bench key is only ever created as false here, never changed
    const have = await http.get<AttrRow[]>(valuesPath('ASSET', assetId), { keys: SHOP.bench_key })
    if (!Array.isArray(have) || !have.some((r) => r.key === SHOP.bench_key)) {
      await writeOk(attrsPath('ASSET', assetId), { [SHOP.bench_key]: false })
    }
    await writeOk(attrsPath('DEVICE', device.id), { inactivityTimeout: policy.inactivity_timeout_ms })
    assetIds.set(device.id, assetId)
    return assetId
  }

  return { applyViaShop, ensureShopAsset, findShopAsset: findAssetId, resetCache: () => assetIds.clear() }
}
