import type { Http } from './http'
import { parseValue, type DeviceSnapshot, type TsValue } from './live'
import type { TbUser } from './types'

export interface Pond {
  id: string
  name: string
  /** the name people gave the pond; the screen shows label ?? name */
  label: string | null
}

export type Severity = 'CRITICAL' | 'MAJOR' | 'MINOR' | 'WARNING' | 'INDETERMINATE'

export interface TbAlarm {
  id: string
  type: string
  severity: Severity
  acknowledged: boolean
  startTs: number
  /** the board's rule name (alarm details) */
  name: string | null
  ruleId: number | null
}

export interface ShopContact {
  name: string | null
  phone: string | null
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
  details?: { name?: unknown; rule_id?: unknown } | null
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
  }
}

export function createQueries(http: Http) {
  return {
    async listPonds(user: TbUser): Promise<Pond[]> {
      const path = user.authority === 'CUSTOMER_USER' && user.customerId
        ? `/api/customer/${user.customerId}/devices`
        : '/api/tenant/devices'
      const res = await http.get<Page<RawDevice>>(path, { pageSize: 100, page: 0, type: 'fishpump' })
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
        attrs('SERVER_SCOPE', { keys: 'active' }),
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
          { keys: 'shop_name,shop_phone' },
        )
        const get = (k: string) => {
          const v = rows?.find((r) => r.key === k)?.value
          return typeof v === 'string' && v.trim() ? v.trim() : null
        }
        return { name: get('shop_name'), phone: get('shop_phone') }
      } catch {
        return { name: null, phone: null }
      }
    },
  }
}
