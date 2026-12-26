import { HttpError, type Http } from './http'
import { parseValue, type DeviceSnapshot, type TsValue } from './live'
import { phoneFromAttr } from './phoneAttr'
import type { TbUser } from './types'

export interface Pond {
  id: string
  name: string
  /** the name people gave the pond; the screen shows label ?? name */
  label: string | null
}

export type Severity = 'CRITICAL' | 'MAJOR' | 'MINOR' | 'WARNING' | 'INDETERMINATE'

export interface ShopAck {
  by: string
  name: string
  at: number
}

export interface TbAlarm {
  id: string
  type: string
  severity: Severity
  acknowledged: boolean
  startTs: number
  /** the board's rule name (alarm details) */
  name: string | null
  ruleId: number | null
  deviceId: string
  /** the telemetry key the rule watched (alarm details) */
  signal: string | null
  /** the reading that raised it (alarm details) */
  value: number | null
  status: 'ACTIVE' | 'CLEARED'
  clearTs: number | null
  shopAck: ShopAck | null
}

export type Agg = 'AVG' | 'MIN' | 'MAX'

/** one aggregation bucket; ts is when the bucket starts */
export interface Bucket {
  ts: number
  value: number
}

export interface ShopContact {
  name: string | null
  phone: string | null
  since?: string | null
  hours?: string | null
  afterHours?: string | null
  contact?: string | null
  facebook?: string | null
  line?: string | null
}

export interface PondTech {
  name: string | null
  phone: string | null
}

/** Parse assigned pond technician stored on device SERVER_SCOPE attribute `tech`. */
export function pondTech(snapshot: DeviceSnapshot): PondTech {
  const raw = snapshot.server.tech?.value
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { name: null, phone: null }
  const r = raw as Record<string, unknown>
  const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim() : null
  const phone = phoneFromAttr(r.phone)
  return { name, phone }
}

type Page<T> = { data?: T[]; totalElements?: number }

interface RawDevice {
  id?: { id?: string }
  name?: string
  label?: string | null
}

interface RawAlarm {
  id?: { id?: string }
  type?: string
  severity?: Severity
  acknowledged?: boolean
  startTs?: number
  clearTs?: number
  status?: string
  originator?: { id?: string } | null
  details?: { name?: unknown; rule_id?: unknown; signal?: unknown; value?: unknown; shop_ack?: unknown } | null
}

function parseShopAck(raw: unknown): ShopAck | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r.by !== 'string' || !r.by) return null
  if (typeof r.name !== 'string') return null
  if (typeof r.at !== 'number' || !Number.isFinite(r.at)) return null
  return { by: r.by, name: r.name, at: r.at }
}

export function pondName(p: Pond): string {
  return p.label ?? p.name
}

function toAlarm(a: RawAlarm): TbAlarm {
  const type = a.type ?? ''
  const fromDetails = Number(a.details?.rule_id)
  const fromType = Number(/^rule_(\d+)$/.exec(type)?.[1])
  const ruleId = Number.isFinite(fromDetails) && a.details?.rule_id != null ? fromDetails : Number.isFinite(fromType) ? fromType : null
  return {
    id: a.id?.id ?? '',
    type,
    severity: a.severity ?? 'INDETERMINATE',
    acknowledged: a.acknowledged === true,
    startTs: a.startTs ?? 0,
    name: typeof a.details?.name === 'string' ? a.details.name : null,
    ruleId,
    deviceId: a.originator?.id ?? '',
    signal: typeof a.details?.signal === 'string' ? a.details.signal : null,
    value: typeof a.details?.value === 'number' && Number.isFinite(a.details.value) ? a.details.value : null,
    status: a.status?.startsWith('CLEARED') ? 'CLEARED' : 'ACTIVE',
    clearTs: typeof a.clearTs === 'number' && a.clearTs > 0 ? a.clearTs : null,
    shopAck: parseShopAck(a.details?.shop_ack),
  }
}

export function createQueries(http: Http) {
  return {
    async listPonds(user: TbUser): Promise<Pond[]> {
      if (user.authority === 'CUSTOMER_USER') {
        if (!user.customerId) return []
        const res = await http.get<Page<RawDevice>>(`/api/customer/${user.customerId}/devices`, { pageSize: 100, page: 0, type: 'fishpump' })
        return (res.data ?? []).map((d) => ({ id: d.id?.id ?? '', name: d.name ?? '', label: d.label ? d.label : null }))
      }
      if (user.authority !== 'TENANT_ADMIN') return []
      const res = await http.get<Page<RawDevice>>('/api/tenant/devices', { pageSize: 100, page: 0, type: 'fishpump' })
      return (res.data ?? []).map((d) => ({ id: d.id?.id ?? '', name: d.name ?? '', label: d.label ? d.label : null }))
    },

    async activeAlarms(deviceId: string): Promise<TbAlarm[]> {
      const res = await http.get<Page<RawAlarm>>(`/api/alarm/DEVICE/${deviceId}`, {
        searchStatus: 'ACTIVE', pageSize: 50, page: 0, sortProperty: 'startTs', sortOrder: 'DESC',
      })
      return (res.data ?? []).map(toAlarm)
    },

    async history(deviceId: string, keys: string[], startTs: number, endTs: number): Promise<Record<string, TsValue[]>> {
      const res = await http.get<Record<string, Array<{ ts: number; value: unknown }>>>(
        `/api/plugins/telemetry/DEVICE/${deviceId}/values/timeseries`,
        { keys: keys.join(','), startTs, endTs, limit: 10000, orderBy: 'ASC', useStrictDataTypes: 'false' },
        45_000, // up to 10000 points
      )
      const out: Record<string, TsValue[]> = {}
      for (const k of keys) {
        out[k] = (res?.[k] ?? [])
          .map((p) => ({ ts: p.ts, value: parseValue(p.value) }))
          .sort((a, b) => a.ts - b.ts)
      }
      return out
    },

    /** ThingsBoard aggregates; each bucket is keyed by its start, and anything that is not a number is dropped */
    async aggHistory(
      deviceId: string, keys: string[], startTs: number, endTs: number, intervalMs: number, agg: Agg,
    ): Promise<Record<string, Bucket[]>> {
      const res = await http.get<Record<string, Array<{ ts: number; value: unknown }>>>(
        `/api/plugins/telemetry/DEVICE/${deviceId}/values/timeseries`,
        {
          keys: keys.join(','), startTs, endTs, interval: intervalMs, intervalType: 'MILLISECONDS', agg,
          limit: 1000, orderBy: 'ASC', useStrictDataTypes: 'false',
        },
        45_000,
      )
      const out: Record<string, Bucket[]> = {}
      for (const k of keys) {
        const buckets: Bucket[] = []
        for (const p of res?.[k] ?? []) {
          const value = parseValue(p.value)
          if (typeof value !== 'number' || !Number.isFinite(value)) continue
          buckets.push({ ts: startTs + Math.floor((p.ts - startTs) / intervalMs) * intervalMs, value })
        }
        out[k] = buckets
      }
      return out
    },

    /** cleared alarms since sinceTs, newest first */
    async clearedAlarms(deviceId: string, sinceTs: number): Promise<TbAlarm[]> {
      const res = await http.get<Page<RawAlarm>>(`/api/v2/alarm/DEVICE/${deviceId}`, {
        statusList: 'CLEARED', startTime: sinceTs, pageSize: 50, page: 0, sortProperty: 'startTs', sortOrder: 'DESC',
      })
      return (res.data ?? []).map(toAlarm)
    },

    async ackAlarm(alarmId: string): Promise<void> {
      const res = await http.post(`/api/alarm/${alarmId}/ack`)
      if (res.status < 200 || res.status >= 300) throw new HttpError(res.status, res.body)
    },

    /** Record shop technician acknowledgement in alarm details.shop_ack without altering customer acknowledged state. */
    async ackShopAlarm(alarm: TbAlarm, by: { id: string; name: string }): Promise<void> {
      const details: Record<string, unknown> = {
        ...(alarm.name ? { name: alarm.name } : {}),
        ...(alarm.ruleId !== null ? { rule_id: alarm.ruleId } : {}),
        ...(alarm.signal ? { signal: alarm.signal } : {}),
        ...(alarm.value !== null ? { value: alarm.value } : {}),
        shop_ack: { by: by.id, name: by.name, at: Date.now() },
      }
      const status =
        alarm.status === 'CLEARED'
          ? alarm.acknowledged ? 'CLEARED_ACK' : 'CLEARED_UNACK'
          : alarm.acknowledged ? 'ACTIVE_ACK' : 'ACTIVE_UNACK'
      const res = await http.post('/api/alarm', {
        id: { id: alarm.id, entityType: 'ALARM' },
        originator: { id: alarm.deviceId, entityType: 'DEVICE' },
        type: alarm.type,
        severity: alarm.severity,
        status,
        acknowledged: alarm.acknowledged,
        startTs: alarm.startTs,
        ...(alarm.clearTs !== null ? { clearTs: alarm.clearTs } : {}),
        details,
      })
      if (res.status < 200 || res.status >= 300) throw new HttpError(res.status, res.body)
    },

    async userSettings(): Promise<Record<string, unknown>> {
      const res = await http.get<Record<string, unknown> | null>('/api/user/settings')
      return res && typeof res === 'object' ? res : {}
    },

    /** ThingsBoard merges the PUT body into the saved settings */
    async saveUserSettings(patch: Record<string, unknown>): Promise<void> {
      const res = await http.put('/api/user/settings', patch)
      if (res.status < 200 || res.status >= 300) throw new HttpError(res.status, res.body)
    },

    /**
     * Latest values over REST, for screens that list many ponds without a socket each.
     * Rejects when the values or `active` cannot be read, so a failure never looks like "no data" or "online".
     */
    async snapshot(deviceId: string): Promise<DeviceSnapshot> {
      const base = `/api/plugins/telemetry/DEVICE/${deviceId}/values`
      type Row = { key: string; value: unknown; lastUpdateTs: number }
      const attrs = async (scope: string, query?: Record<string, string>) => {
        const rows = await http.get<Row[]>(`${base}/attributes/${scope}`, query)
        return Object.fromEntries((rows ?? []).map((r) => [r.key, { ts: r.lastUpdateTs, value: parseValue(r.value) }]))
      }
      const telemetry = async () => {
        const res = await http.get<Record<string, Array<{ ts: number; value: unknown }>>>(`${base}/timeseries`)
        return Object.fromEntries(
          Object.entries(res ?? {}).filter(([, rows]) => rows?.length).map(([k, rows]) => [k, { ts: rows[0].ts, value: parseValue(rows[0].value) }]),
        )
      }
      const [t, c, s] = await Promise.all([
        telemetry(),
        attrs('CLIENT_SCOPE').catch(() => ({})),
        attrs('SERVER_SCOPE', { keys: 'active,rule_meta,tech' }),
      ])
      return { telemetry: t, client: c, server: s }
    },

    async alarmCountSince(deviceId: string, type: string, startTs: number): Promise<number> {
      const res = await http.get<Page<unknown>>(`/api/v2/alarm/DEVICE/${deviceId}`, {
        typeList: type, startTime: startTs, pageSize: 1, page: 0,
      })
      return res.totalElements ?? 0
    },

    async shopContact(customerId: string): Promise<ShopContact> {
      try {
        const rows = await http.get<Array<{ key: string; value: unknown }>>(
          `/api/plugins/telemetry/CUSTOMER/${customerId}/values/attributes/SERVER_SCOPE`,
          { keys: 'shop_name,shop_phone,shop_info' },
        )
        const raw = (k: string) => rows?.find((r) => r.key === k)?.value
        const get = (k: string) => {
          const v = raw(k)
          return typeof v === 'string' && v.trim() ? v.trim() : null
        }
        const info = parseValue(raw('shop_info'))
        const rec = info && typeof info === 'object' && !Array.isArray(info) ? (info as Record<string, unknown>) : null
        const infoText = typeof info === 'string' && info.trim() ? info.trim() : null
        const strField = (k: string) => (typeof rec?.[k] === 'string' && (rec[k] as string).trim() ? (rec[k] as string).trim() : null)
        const contact = rec ? strField('contact') : infoText
        const facebook = rec ? strField('facebook') : null
        const line = rec ? strField('line') : null
        return {
          name: get('shop_name'),
          phone: phoneFromAttr(raw('shop_phone')),
          ...(rec ? { since: strField('since'), hours: strField('hours'), afterHours: strField('after_hours') } : {}),
          ...(contact ? { contact } : {}),
          ...(facebook ? { facebook } : {}),
          ...(line ? { line } : {}),
        }
      } catch {
        return { name: null, phone: null }
      }
    },
  }
}
