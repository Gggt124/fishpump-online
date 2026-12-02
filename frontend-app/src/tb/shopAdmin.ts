// The shop's own ThingsBoard requests: boards, customers, invites, firmware, shop profile, audit log (plan 3c).
import { HttpError, type Http, type HttpResult } from './http'
import { compareVersion } from '@/domain/ota'
import { parseValue } from './live'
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
  role: 'owner' | 'technician' | null
  lastLoginTs: number | null
  activated: boolean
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
  const role = r === 'owner' || r === 'technician' ? r : authority === 'TENANT_ADMIN' ? 'owner' : null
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

  const attrs = async (type: 'TENANT' | 'CUSTOMER', id: string, keys: string[]) => {
    const rows = await http.get<Array<{ key: string; value: unknown }>>(
      `/api/plugins/telemetry/${type}/${id}/values/attributes/SERVER_SCOPE`,
      { keys: keys.join(',') },
    )
    return (key: string) => str(rows?.find((r) => r.key === key)?.value)
  }

  const writeAttrs = async (type: 'TENANT' | 'CUSTOMER', id: string, values: Record<string, string>) => {
    must(await http.post(`/api/plugins/telemetry/${type}/${id}/attributes/SERVER_SCOPE`, values))
  }

  const device = async (deviceId: string, change: Record<string, unknown>) => {
    const d = await http.get<Record<string, unknown>>(`/api/device/${deviceId}`)
    must(await http.post('/api/device', { ...d, ...change }))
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

    async customerUsers(customerId: string): Promise<AppUser[]> {
      const res = await http.get<Page<RawUser>>(`/api/customer/${customerId}/users`, { pageSize: 100, page: 0 })
      return (res.data ?? []).map(toAppUser).map((u) => ({ ...u, role: null }))
    },

    async tenantAdmins(): Promise<AppUser[]> {
      const res = await http.get<Page<RawUser>>('/api/users', { pageSize: 100, page: 0 })
      return (res.data ?? []).filter((u) => u.authority === 'TENANT_ADMIN').map(toAppUser)
    },

    async inviteUser(u: { email: string; firstName: string | null; customerId?: string; technician?: boolean }): Promise<{ user: AppUser; mailSent: boolean }> {
      const body: Record<string, unknown> = { email: u.email, firstName: u.firstName ?? undefined }
      if (u.customerId) {
        body.authority = 'CUSTOMER_USER'
        body.customerId = { id: u.customerId, entityType: 'CUSTOMER' }
      } else {
        body.authority = 'TENANT_ADMIN'
        body.tenantId = { id: await tenantId(), entityType: 'TENANT' }
        body.additionalInfo = { fishpump_role: u.technician ? 'technician' : 'owner' }
      }
      let mailSent = true
      let res = await http.post<RawUser>('/api/user?sendActivationMail=true', body)
      const message = String((res.body as { message?: unknown } | null)?.message ?? '')
      if (res.status >= 400 && /(?<!e)mail|smtp/i.test(message)) {
        mailSent = false
        res = await http.post<RawUser>('/api/user?sendActivationMail=false', body)
      }
      return { user: toAppUser(must(res) ?? {}), mailSent }
    },

    async activationLink(userId: string): Promise<string> {
      try {
        const link = await http.get<unknown>(`/api/user/${userId}/activationLink`)
        if (typeof link === 'string') return link
        throw new HttpError(200, link)
      } catch (e) {
        // ThingsBoard answers this one with plain text, which http.get reports as an error
        if (e instanceof HttpError && e.status === 200 && typeof e.body === 'string' && e.body) return e.body
        throw e
      }
    },

    async resendInvite(email: string): Promise<void> {
      must(await http.post(`/api/user/sendActivationMail?email=${encodeURIComponent(email)}`))
    },

    async deleteUser(userId: string): Promise<void> {
      must(await http.del(`/api/user/${userId}`))
    },

    async assignDevice(customerId: string, deviceId: string): Promise<void> {
      must(await http.post(`/api/customer/${customerId}/device/${deviceId}`))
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

    async shopProfile(): Promise<ShopProfile> {
      const get = await attrs('TENANT', await tenantId(), ['shop_name', 'shop_phone', 'shop_server'])
      return { name: get('shop_name'), phone: get('shop_phone'), server: get('shop_server') }
    },

    async saveShopProfile(p: ShopProfile): Promise<void> {
      await writeAttrs('TENANT', await tenantId(), { shop_name: p.name ?? '', shop_phone: p.phone ?? '', shop_server: p.server ?? '' })
    },

    /** null is sent as empty text: that clears the old value, and shopContact reads empty text as "none" */
    writeCustomerShop: (customerId: string, p: { name: string | null; phone: string | null }): Promise<void> =>
      writeAttrs('CUSTOMER', customerId, { shop_name: p.name ?? '', shop_phone: p.phone ?? '' }),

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
  }
}
