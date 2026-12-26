// The shop's own ThingsBoard requests: boards, customers, invites, firmware, shop profile, audit log (plan 3c).
import { HttpError, type Http, type HttpResult } from './http'
import { compareVersion } from '@/domain/ota'
import { parseValue } from './live'
import { phoneFromAttr, phoneToAttr } from './phoneAttr'
import { NULL_ID, type Authority } from './types'

export interface ShopDevice {
  id: string
  name: string
  label: string | null
  customerId: string | null
  customerTitle: string | null
  firmwareId: string | null
  createdTime: number
}

export interface Customer {
  id: string
  title: string
  phone: string | null
  email: string | null
}

export interface AppUser {
  id: string
  email: string
  firstName: string | null
  authority: Authority
  role: 'owner' | 'technician' | 'family' | null
  lastLoginTs: number | null
  activated: boolean
}

export interface ActivationLinkInfo {
  url: string
  ttlMs: number | null
}

export interface FwPackage {
  id: string
  version: string
  createdTime: number
}

export interface DeviceFirmware {
  running: string | null
  state: string | null
  error: string | null
  stateTs: number | null
  keyFp: string | null
  devKey: boolean
}

export interface ShopProfile {
  name: string | null
  phone: string | null
  server: string | null
  hours?: string | null
  afterHours?: string | null
  contact?: string | null
  facebook?: string | null
  line?: string | null
}

export interface AuditRow {
  ts: number
  user: string | null
  action: string
  data: unknown
  ok: boolean
}

type Page<T> = { data?: T[] }
type Id = { id?: string } | null | undefined
type Info = Record<string, unknown> | null | undefined

interface RawDevice {
  id?: Id
  name?: string
  label?: string | null
  type?: string
  customerId?: Id
  customerTitle?: string | null
  firmwareId?: Id
  createdTime?: number
}

interface RawCustomer {
  id?: Id
  title?: string
  phone?: string | null
  email?: string | null
}

interface RawUser {
  id?: Id
  email?: string
  firstName?: string | null
  authority?: Authority
  additionalInfo?: Info
}

/** the tenant asset that holds the shop profile (not a shop-<board> asset: no rule chain listens to it) */
const PROFILE_ASSET = { name: 'fishpump-shop-profile', type: 'fishpump_shop_profile' } as const
const PROFILE_KEYS = ['shop_name', 'shop_phone', 'shop_server', 'shop_hours', 'shop_after_hours', 'shop_contact', 'shop_facebook', 'shop_line']

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

function toCustomer(c: RawCustomer): Customer {
  return { id: c.id?.id ?? '', title: c.title ?? '', phone: str(c.phone), email: str(c.email) }
}

/** ThingsBoard list endpoints may leave out userCredentialsEnabled: then an account that has logged in is active, one that never did is waiting */
function isActivated(info: Record<string, unknown>): boolean {
  const flag = info.userCredentialsEnabled
  if (typeof flag === 'boolean') return flag
  return typeof info.lastLoginTs === 'number'
}

function toAppUser(u: RawUser): AppUser {
  const info = u.additionalInfo ?? {}
  const authority = u.authority ?? 'CUSTOMER_USER'
  const r = info.fishpump_role
  const role =
    authority === 'TENANT_ADMIN'
      ? (r === 'owner' || r === 'technician' ? r : 'owner')
      : (r === 'family' ? 'family' : null)
  return {
    id: u.id?.id ?? '',
    email: u.email ?? '',
    firstName: str(u.firstName),
    authority,
    role,
    lastLoginTs: typeof info.lastLoginTs === 'number' ? info.lastLoginTs : null,
    activated: isActivated(info),
  }
}

/** newest first; x.y.z compared as numbers so 0.10.0 is above 0.9.1 */
function newerFirst(a: FwPackage, b: FwPackage): number {
  return compareVersion(b.version, a.version) || b.createdTime - a.createdTime
}

function must<T>(res: HttpResult<T>): T | null {
  if (res.status < 200 || res.status >= 300) throw new HttpError(res.status, res.body)
  return res.body
}

export function createShopAdmin(http: Http) {
  let tenant: string | null = null
  const tenantId = async (): Promise<string> => {
    if (tenant) return tenant
    const me = await http.get<{ tenantId?: Id }>('/api/auth/user')
    const id = me.tenantId?.id
    if (!id) throw new HttpError(0, 'no tenant id')
    tenant = id
    return id
  }

  let profileAsset: string | null = null
  const profileAssetId = async (): Promise<string | null> => {
    if (profileAsset) return profileAsset
    try {
      const a = await http.get<{ id?: Id }>('/api/tenant/assets', { assetName: PROFILE_ASSET.name })
      profileAsset = a?.id?.id ?? null
    } catch (e) {
      if (!(e instanceof HttpError && e.status === 404)) throw e
    }
    return profileAsset
  }

  const attrs = async (type: 'TENANT' | 'CUSTOMER' | 'ASSET', id: string, keys: string[]) => {
    const rows = await http.get<Array<{ key: string; value: unknown }>>(
      `/api/plugins/telemetry/${type}/${id}/values/attributes/SERVER_SCOPE`,
      { keys: keys.join(',') },
    )
    return (key: string) => str(rows?.find((r) => r.key === key)?.value)
  }

  const writeAttrs = async (type: 'CUSTOMER' | 'ASSET' | 'DEVICE', id: string, values: Record<string, unknown>) => {
    must(await http.post(`/api/plugins/telemetry/${type}/${id}/attributes/SERVER_SCOPE`, values))
  }

  // CE 4.3.1 list rows leave out lastLoginTs and userCredentialsEnabled; GET /api/user/{id} adds them.
  // A user that cannot be read keeps its list row.
  const withLoginState = (rows: RawUser[]): Promise<RawUser[]> =>
    Promise.all(rows.map(async (row) => {
      const id = row.id?.id
      if (!id) return row
      try {
        const full = await http.get<RawUser>(`/api/user/${id}`)
        return full?.additionalInfo ? { ...row, additionalInfo: { ...row.additionalInfo, ...full.additionalInfo } } : row
      } catch {
        return row
      }
    }))

  const device = async (deviceId: string, change: Record<string, unknown>) => {
    const d = await http.get<Record<string, unknown>>(`/api/device/${deviceId}`)
    must(await http.post('/api/device', { ...d, ...change }))
  }

  // CE 4.3.1 answers /activationLink only as text/plain (406 to a JSON Accept); the Info one is JSON { value, ttlMs }
  const activationLinkInfo = async (userId: string): Promise<ActivationLinkInfo> => {
    const info = await http.get<{ value?: unknown; ttlMs?: unknown }>(`/api/user/${userId}/activationLinkInfo`)
    const url = str(info?.value)
    if (!url) throw new HttpError(200, info)
    const ttlMs = typeof info?.ttlMs === 'number' && Number.isFinite(info.ttlMs) && info.ttlMs > 0 ? info.ttlMs : null
    return { url, ttlMs }
  }

  return {
    async listShopDevices(): Promise<ShopDevice[]> {
      const res = await http.get<Page<RawDevice>>('/api/tenant/deviceInfos', { pageSize: 100, page: 0, sortProperty: 'createdTime', sortOrder: 'DESC' })
      return (res.data ?? [])
        .filter((d) => d.type === 'fishpump')
        .map((d) => {
          const cid = d.customerId?.id
          const assigned = cid && cid !== NULL_ID ? cid : null
          return {
            id: d.id?.id ?? '',
            name: d.name ?? '',
            label: str(d.label),
            customerId: assigned,
            customerTitle: assigned ? str(d.customerTitle) : null,
            firmwareId: d.firmwareId?.id ?? null,
            createdTime: d.createdTime ?? 0,
          }
        })
    },

    async listCustomers(): Promise<Customer[]> {
      const res = await http.get<Page<RawCustomer>>('/api/customers', { pageSize: 100, page: 0, sortProperty: 'title', sortOrder: 'ASC' })
      return (res.data ?? []).map(toCustomer)
    },

    async createCustomer(c: { title: string; phone: string | null; email: string | null }): Promise<Customer> {
      const body = must(await http.post<RawCustomer>('/api/customer', { title: c.title, phone: c.phone ?? undefined, email: c.email ?? undefined }))
      return toCustomer(body ?? {})
    },

    async updateCustomer(c: { id: string; title: string; phone: string | null; email: string | null }): Promise<Customer> {
      const body = must(await http.post<RawCustomer>('/api/customer', {
        id: { id: c.id, entityType: 'CUSTOMER' },
        title: c.title,
        phone: c.phone ?? undefined,
        email: c.email ?? undefined,
      }))
      return toCustomer(body ?? {})
    },

    async deleteCustomer(customerId: string): Promise<void> {
      must(await http.del(`/api/customer/${customerId}`))
    },

    async customerUsers(customerId: string): Promise<AppUser[]> {
      const res = await http.get<Page<RawUser>>(`/api/customer/${customerId}/users`, { pageSize: 100, page: 0 })
      return (await withLoginState(res.data ?? [])).map(toAppUser)
    },

    async tenantAdmins(): Promise<AppUser[]> {
      const res = await http.get<Page<RawUser>>('/api/users', { pageSize: 100, page: 0 })
      return (await withLoginState((res.data ?? []).filter((u) => u.authority === 'TENANT_ADMIN'))).map(toAppUser)
    },

    async inviteUser(u: { email: string; firstName: string | null; customerId?: string; technician?: boolean; family?: boolean; sendMail?: boolean }): Promise<{ user: AppUser; mailSent: boolean }> {
      const body: Record<string, unknown> = { email: u.email, firstName: u.firstName ?? undefined }
      if (u.customerId) {
        body.authority = 'CUSTOMER_USER'
        body.customerId = { id: u.customerId, entityType: 'CUSTOMER' }
        if (u.family) body.additionalInfo = { fishpump_role: 'family' }
      } else {
        body.authority = 'TENANT_ADMIN'
        body.tenantId = { id: await tenantId(), entityType: 'TENANT' }
        body.additionalInfo = { fishpump_role: u.technician ? 'technician' : 'owner' }
      }
      if (u.sendMail === false) {
        const res = await http.post<RawUser>('/api/user?sendActivationMail=false', body)
        return { user: toAppUser(must(res) ?? {}), mailSent: false }
      }
      let mailSent = true
      let res = await http.post<RawUser>('/api/user?sendActivationMail=true', body)
      const message = String((res.body as { message?: unknown } | null)?.message ?? '')
      // a mail that could not go: "Mail server ...", SMTP errors, CE 4.3.1's 500 "Couldn't send user activation email"
      // (the user is not kept then). "User with email ... already present" is not one of them.
      if (res.status >= 400 && /smtp|(?<!e)mail|\bsend\b.*\bemail/i.test(message)) {
        mailSent = false
        res = await http.post<RawUser>('/api/user?sendActivationMail=false', body)
      }
      return { user: toAppUser(must(res) ?? {}), mailSent }
    },

    activationLinkInfo,

    async activationLink(userId: string): Promise<string> {
      return (await activationLinkInfo(userId)).url
    },

    async resendInvite(email: string): Promise<void> {
      must(await http.post(`/api/user/sendActivationMail?email=${encodeURIComponent(email)}`))
    },

    async deleteUser(userId: string): Promise<void> {
      must(await http.del(`/api/user/${userId}`))
    },

    async impersonateUser(userId: string): Promise<{ token: string; refreshToken: string }> {
      const res = await http.get<{ token?: unknown; refreshToken?: unknown }>(`/api/user/${encodeURIComponent(userId)}/token`)
      const token = str(res?.token)
      const refreshToken = str(res?.refreshToken)
      if (!token || !refreshToken) throw new HttpError(200, res)
      return { token, refreshToken }
    },

    async assignDevice(customerId: string, deviceId: string): Promise<void> {
      must(await http.post(`/api/customer/${customerId}/device/${deviceId}`))
    },

    async unassignDevice(deviceId: string): Promise<void> {
      must(await http.del(`/api/customer/device/${deviceId}`))
    },

    setDeviceLabel: (deviceId: string, label: string): Promise<void> => device(deviceId, { label }),

    async firmwarePackages(): Promise<FwPackage[]> {
      const res = await http.get<Page<{ id?: Id; title?: string; type?: string; version?: string; createdTime?: number }>>(
        '/api/otaPackages', { pageSize: 100, page: 0 },
      )
      return (res.data ?? [])
        .filter((p) => p.title === 'fishpump' && p.type === 'FIRMWARE')
        .map((p) => ({ id: p.id?.id ?? '', version: p.version ?? '', createdTime: p.createdTime ?? 0 }))
        .sort(newerFirst)
    },

    assignFirmware: (deviceId: string, packageId: string | null): Promise<void> =>
      device(deviceId, { firmwareId: packageId ? { id: packageId, entityType: 'OTA_PACKAGE' } : null }),

    async deviceFirmware(deviceId: string): Promise<DeviceFirmware> {
      const base = `/api/plugins/telemetry/DEVICE/${deviceId}/values`
      const [ts, client] = await Promise.all([
        http.get<Record<string, Array<{ ts: number; value: unknown }>>>(`${base}/timeseries`, { keys: 'fw_state,fw_error,current_fw_version' }),
        http.get<Array<{ key: string; value: unknown }>>(`${base}/attributes/CLIENT_SCOPE`, { keys: 'tb_link' }),
      ])
      const last = (k: string) => ts?.[k]?.[0]
      const link = parseValue(client?.find((r) => r.key === 'tb_link')?.value)
      const l = link && typeof link === 'object' ? (link as Record<string, unknown>) : {}
      return {
        running: str(last('current_fw_version')?.value),
        state: str(last('fw_state')?.value),
        error: str(last('fw_error')?.value),
        stateTs: last('fw_state')?.ts ?? null,
        keyFp: str(l.ota_key_fp),
        devKey: l.ota_key_dev === true,
      }
    },

    // CE 4.3.1 lets a tenant admin read the tenant's attributes but not write them (403), so the profile lives
    // on a tenant asset; the tenant attributes are still read when there is no asset yet (a sysadmin may set them)
    async shopProfile(): Promise<ShopProfile> {
      const asset = await profileAssetId()
      const get = asset
        ? await attrs('ASSET', asset, PROFILE_KEYS)
        : await attrs('TENANT', await tenantId(), PROFILE_KEYS)
      const hours = get('shop_hours')
      const afterHours = get('shop_after_hours')
      const contact = get('shop_contact')
      const facebook = get('shop_facebook')
      const line = get('shop_line')
      return {
        name: get('shop_name'),
        phone: phoneFromAttr(get('shop_phone')),
        server: get('shop_server'),
        ...(hours !== null ? { hours } : {}),
        ...(afterHours !== null ? { afterHours } : {}),
        ...(contact !== null ? { contact } : {}),
        ...(facebook !== null ? { facebook } : {}),
        ...(line !== null ? { line } : {}),
      }
    },

    async saveShopProfile(p: ShopProfile): Promise<void> {
      let asset = await profileAssetId()
      if (!asset) {
        const made = must(await http.post<{ id?: Id }>('/api/asset', { name: PROFILE_ASSET.name, type: PROFILE_ASSET.type }))
        asset = made?.id?.id ?? null
        if (!asset) throw new HttpError(0, 'no profile asset id')
        profileAsset = asset
      }
      await writeAttrs('ASSET', asset, {
        shop_name: p.name ?? '',
        shop_phone: phoneToAttr(p.phone),
        shop_server: p.server ?? '',
        ...(p.hours !== undefined ? { shop_hours: p.hours ?? '' } : {}),
        ...(p.afterHours !== undefined ? { shop_after_hours: p.afterHours ?? '' } : {}),
        ...(p.contact !== undefined ? { shop_contact: p.contact ?? '' } : {}),
        ...(p.facebook !== undefined ? { shop_facebook: p.facebook ?? '' } : {}),
        ...(p.line !== undefined ? { shop_line: p.line ?? '' } : {}),
      })
    },

    /** null is sent as empty text: that clears the old value, and shopContact reads empty text as "none"; the phone goes as tel: text (phoneAttr.ts) */
    writeCustomerShop: async (
      customerId: string,
      p: {
        name: string | null
        phone: string | null
        info?: {
          since?: string | null
          hours?: string | null
          afterHours?: string | null
          contact?: string | null
          facebook?: string | null
          line?: string | null
        }
      },
    ): Promise<void> => {
      let since = p.info?.since
      if (p.info && since === undefined) {
        try {
          const rows = await http.get<Array<{ key: string; value: unknown }>>(
            `/api/plugins/telemetry/CUSTOMER/${customerId}/values/attributes/SERVER_SCOPE`,
            { keys: 'shop_info' },
          )
          const parsed = parseValue(rows?.find((r) => r.key === 'shop_info')?.value)
          const existingSince = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>).since : undefined
          if (typeof existingSince === 'string' && existingSince.trim()) since = existingSince.trim()
        } catch {
          /* preserve caller write if reading existing shop_info is unavailable */
        }
      }
      await writeAttrs('CUSTOMER', customerId, {
        shop_name: p.name ?? '',
        shop_phone: phoneToAttr(p.phone),
        ...(p.info
          ? {
              shop_info: {
                ...(since ? { since } : {}),
                hours: p.info.hours ?? '',
                after_hours: p.info.afterHours ?? '',
                ...(p.info.contact !== undefined ? { contact: p.info.contact ?? '' } : {}),
                ...(p.info.facebook !== undefined ? { facebook: p.info.facebook ?? '' } : {}),
                ...(p.info.line !== undefined ? { line: p.info.line ?? '' } : {}),
              },
            }
          : {}),
      })
    },

    /** Write assigned technician name and tel: phone onto device SERVER_SCOPE `tech` attribute. */
    setPondTech: (deviceId: string, tech: { name: string | null; phone: string | null }): Promise<void> =>
      writeAttrs('DEVICE', deviceId, { tech: { name: tech.name?.trim() || '', phone: phoneToAttr(tech.phone) } }),

    async provisionInfo(): Promise<{ key: string; secret: string } | null> {
      const res = await http.get<Page<{ name?: string; provisionDeviceKey?: string | null; profileData?: { provisionConfiguration?: { provisionDeviceSecret?: string | null } | null } | null }>>(
        '/api/deviceProfiles', { pageSize: 100, page: 0 },
      )
      const p = (res.data ?? []).find((x) => x.name === 'fishpump')
      const key = str(p?.provisionDeviceKey)
      const secret = str(p?.profileData?.provisionConfiguration?.provisionDeviceSecret)
      return key && secret ? { key, secret } : null
    },

    async auditLog(entity: { type: 'DEVICE' | 'ASSET'; id: string }, sinceTs: number): Promise<AuditRow[]> {
      const res = await http.get<Page<{ createdTime?: number; userName?: string | null; actionType?: string; actionData?: unknown; actionStatus?: string }>>(
        `/api/audit/logs/entity/${entity.type}/${entity.id}`,
        { pageSize: 50, page: 0, sortProperty: 'createdTime', sortOrder: 'DESC', startTime: sinceTs },
      )
      return (res.data ?? []).map((r) => ({
        ts: r.createdTime ?? 0,
        user: str(r.userName),
        action: r.actionType ?? '',
        data: r.actionData ?? null,
        ok: r.actionStatus === 'SUCCESS',
      }))
    },

    resetCache(): void {
      tenant = null
      profileAsset = null
    },
  }
}
