// What the pond page shows, from ThingsBoard's data (spec 7, 7.1, 10).
import type { DeviceSnapshot, TsValue } from '@/tb/live'
import type { TbAlarm } from '@/tb/queries'
import { agoText, clockText } from './format'
import { ageMs, isStale } from './freshness'
import { coolTile, guardTile, pumpTile, washTile, type TileView } from './tiles'
import { bool, dryRunState, num } from './values'

export type Level = 'ok' | 'warn' | 'bad' | 'off'

export interface GaugeView {
  value: number | null
  ts: number | null
  unit: '°C' | 'pH'
  /** the normal range */
  range: [number, number]
  /** false when the board has no alarm rule for it and the default range is shown */
  rangeSet: boolean
  /** ends of the dial */
  scale: [number, number]
  level: 'ok' | 'warn' | 'none'
  stale: boolean
  /** no value and the sensor behind it says it does not answer */
  fault: boolean
}

export interface PondView {
  level: Level
  title: string
  detail: string
  lastTs: number | null
  stale: boolean
  online: boolean
  noData: boolean
  /** which telemetry key the temperature gauge shows */
  tempKey: 'pt100_temp_c' | 'water_temp_c'
  temp: GaugeView
  ph: GaugeView
  pump: TileView
  cool: TileView
  wash: TileView
  guard: TileView
  powerW: { pump: number | null; chiller: number | null }
  /** the power meter does not answer (and there is no watt value) */
  powerFault: { pump: boolean; chiller: boolean }
  dangerAlarm: TbAlarm | null
  dryRunLocked: boolean
  /** the phone's own live link has been down for a while (the values may be old news) */
  linkLost: boolean
}

export const DRY_RUN_ALARM_TYPE = 'rule_65001'

const TEMP_DEFAULT: [number, number] = [24, 28]
const PH_DEFAULT: [number, number] = [7.0, 8.2]

interface Rule {
  signal?: unknown
  condition?: unknown
  enabled?: unknown
  lo?: unknown
  hi?: unknown
}

function rulesOf(s: DeviceSnapshot): Rule[] {
  const v = s.client.alarm_rules?.value
  if (Array.isArray(v)) return v as Rule[]
  if (v && typeof v === 'object' && Array.isArray((v as { alarm_rules?: unknown }).alarm_rules)) {
    return (v as { alarm_rules: Rule[] }).alarm_rules
  }
  return []
}

/** The normal range of a signal: an enabled "outside" rule's lo..hi. */
function rangeOf(rules: Rule[], signal: string): [number, number] | null {
  for (const r of rules) {
    if (r.signal !== signal || r.condition !== 'outside' || r.enabled === false) continue
    const lo = Number(r.lo)
    const hi = Number(r.hi)
    if (Number.isFinite(lo) && Number.isFinite(hi) && lo < hi) return [lo, hi]
  }
  return null
}

function gauge(
  v: TsValue | undefined,
  unit: GaugeView['unit'],
  range: [number, number] | null,
  fallback: [number, number],
  scale: [number, number],
  now: number,
  faultFlag: boolean,
): GaugeView {
  const value = num(v)
  const r = range ?? fallback
  const level = value === null ? 'none' : value < r[0] || value > r[1] ? 'warn' : 'ok'
  return { value, ts: v?.ts ?? null, unit, range: r, rangeSet: range !== null, scale, level, stale: isStale(v?.ts, now), fault: value === null && faultFlag }
}

function gaugeReason(g: GaugeView, name: 'temp' | 'ph'): string | null {
  if (g.level !== 'warn' || g.value === null) return null
  const high = g.value > g.range[1]
  const v = g.value.toFixed(1)
  if (name === 'temp') return `${high ? 'น้ำอุ่นกว่าปกติ' : 'น้ำเย็นกว่าปกติ'} · ${v}°`
  return `${high ? 'ค่า pH สูงกว่าปกติ' : 'ค่า pH ต่ำกว่าปกติ'} · ${v}`
}

const WARN_SEVERITIES = new Set(['MAJOR', 'MINOR', 'WARNING'])

function offlineTile(t: TileView): TileView {
  return { level: 'off', state: 'ไม่ทราบ', sub: `ล่าสุด: ${t.state}`, action: null }
}

/**
 * opts.linkUp: false when the phone's own socket is down (the page then says the phone is the one cut off).
 * opts.linkLost: the socket has been down for a while, so fresh-looking values may no longer be true.
 */
export function derivePond(s: DeviceSnapshot, alarms: TbAlarm[], now: number, opts: { linkUp?: boolean; linkLost?: boolean } = {}): PondView {
  const t = s.telemetry
  const rules = rulesOf(s)
  const usePt100 = num(t.pt100_temp_c) !== null && bool(t.pt100_fault) !== true
  const tempKey = usePt100 ? 'pt100_temp_c' : 'water_temp_c'
  const temp = gauge(t[tempKey], '°C', rangeOf(rules, tempKey), TEMP_DEFAULT, [20, 32], now, bool(t.pt100_fault) === true || bool(t.water_sensor_fault) === true)
  const ph = gauge(t.water_ph, 'pH', rangeOf(rules, 'water_ph'), PH_DEFAULT, [6, 9], now, bool(t.water_sensor_fault) === true)

  const tsList = Object.values(t).map((v) => v.ts)
  const lastTs = tsList.length ? Math.max(...tsList) : null
  const noData = tsList.length === 0
  const online = bool(s.server.active) !== false
  const stale = isStale(lastTs, now)
  const dryRunLocked = dryRunState(t.dry_run_state) === 'locked'

  let pump = pumpTile(t, now)
  let cool = coolTile(t)
  let wash = washTile(t, now)
  let guard = guardTile(t, now)

  const base = {
    lastTs, stale, online, noData, tempKey, temp, ph,
    powerW: { pump: num(t.pump_power_w), chiller: num(t.chiller_power_w) },
    powerFault: {
      pump: num(t.pump_power_w) === null && bool(t.pump_meter_fault) === true,
      chiller: num(t.chiller_power_w) === null && bool(t.chiller_meter_fault) === true,
    },
    dryRunLocked,
    linkLost: opts.linkLost === true,
  } as const

  if (!online) {
    pump = offlineTile(pump)
    cool = offlineTile(cool)
    wash = offlineTile(wash)
    guard = offlineTile(guard)
    const detail = lastTs === null ? 'ยังไม่เคยได้รับข้อมูลจากบอร์ด' : `ข้อมูลล่าสุดเมื่อ ${agoText(ageMs(lastTs, now))}`
    return { ...base, level: 'off', title: 'ติดต่อบ่อไม่ได้', detail, pump, cool, wash, guard, dangerAlarm: null }
  }

  // old values while ThingsBoard still says active: tiles keep their action (spec 7.1) but say how old they are
  const staleAt = stale && lastTs !== null ? clockText(lastTs) : null
  // a phone whose link is lost has old values too, even when they are not 90 s old yet
  const lostAt = opts.linkLost && lastTs !== null ? clockText(lastTs) : null
  const agedAt = staleAt ?? lostAt
  const aged = (t: TileView): TileView => (agedAt ? { ...t, sub: `ค่าเก่า · ${agedAt}`, stale: true } : t)
  const tiles = { pump: aged(pump), cool: aged(cool), wash: aged(wash), guard: aged(guard) }
  // the board's own dry_run_state is the truth for the dry-run danger (locked has its own card; any other state
  // means not locked, even while ThingsBoard still lists the old alarm). Only a board without that value uses the alarm.
  const dangerAlarm =
    alarms.find((a) => a.severity === 'CRITICAL' && !(a.type === DRY_RUN_ALARM_TYPE && dryRunState(t.dry_run_state) !== null)) ?? null

  if (dryRunLocked) {
    const trips = num(t.dry_run_trips)
    const tried = trips ? `ครบ ${trips} ครั้ง` : ''
    return {
      ...base, ...tiles, dangerAlarm,
      level: 'bad',
      title: 'ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก',
      detail: `น้ำไม่ไหลผ่านปั๊ม ระบบลองเปิดเอง${tried}แล้วไม่สำเร็จ จึงล็อกไว้กันปั๊มไหม้`,
    }
  }
  if (dangerAlarm) {
    return {
      ...base, ...tiles, dangerAlarm,
      level: 'bad',
      title: `ต้องแก้ตอนนี้: ${dangerAlarm.name ?? 'บอร์ดแจ้งเรื่องร้ายแรง'}`,
      detail: 'บอร์ดแจ้งเรื่องร้ายแรง ตรวจที่บ่อหรือโทรหาช่าง',
    }
  }
  if (noData) {
    const unknown: TileView = { level: 'idle', state: 'ไม่ทราบ', sub: 'ยังไม่มีข้อมูล', action: null }
    return {
      ...base, dangerAlarm, pump: unknown, cool: unknown, wash: unknown, guard: unknown,
      level: 'warn', title: 'ยังไม่มีข้อมูลจากบอร์ด', detail: 'บอร์ดยังไม่ได้ส่งค่าใดๆ มา',
    }
  }

  if (staleAt) {
    const phone = opts.linkUp === false ? 'มือถือเชื่อมต่อไม่ได้ ' : ''
    return { ...base, ...tiles, dangerAlarm, level: 'warn', title: 'ค่าเก่า ยังไม่รู้สถานะตอนนี้', detail: `${phone}ข้อมูลล่าสุดเมื่อ ${staleAt}` }
  }

  if (opts.linkLost && lastTs !== null) {
    // nothing new can arrive, so "safe" would be a guess
    return {
      ...base, ...tiles, dangerAlarm, level: 'warn',
      title: 'ค่าเก่า ยังไม่รู้สถานะตอนนี้', detail: `มือถือเชื่อมต่อไม่ได้ ข้อมูลล่าสุดเมื่อ ${clockText(lastTs)}`,
    }
  }

  const warnAlarm = alarms.find((a) => WARN_SEVERITIES.has(a.severity))
  const reasons = [
    warnAlarm ? (warnAlarm.name ?? 'บอร์ดแจ้งเรื่องที่ต้องดู') : null,
    dryRunState(t.dry_run_state) === 'wait' ? 'ปั๊มน้ำรอลองใหม่ หลังน้ำไม่ไหล' : null,
    temp.value === null ? (temp.fault ? 'เซนเซอร์อุณหภูมิน้ำไม่ตอบ ติดต่อช่าง' : 'ยังไม่มีค่าอุณหภูมิน้ำ') : null,
    ph.value === null ? (ph.fault ? 'เซนเซอร์ pH ไม่ตอบ ติดต่อช่าง' : 'ยังไม่มีค่า pH') : null,
    gaugeReason(temp, 'temp'),
    gaugeReason(ph, 'ph'),
  ].filter((r): r is string => r !== null)
  if (reasons.length) {
    return { ...base, ...tiles, dangerAlarm, level: 'warn', title: 'ต้องดู', detail: reasons[0] }
  }
  return { ...base, ...tiles, dangerAlarm, level: 'ok', title: 'ปลาปลอดภัย', detail: 'ทุกค่าปกติ ไม่มีเรื่องต้องทำ' }
}

const ORDER: Record<Level, number> = { bad: 0, warn: 1, off: 2, ok: 3 }

/** Ponds that need attention first: bad, warn, off, ok; then by name. */
export function sortPonds<T extends { name: string; view: { level: Level } | null }>(ponds: T[]): T[] {
  return [...ponds].sort((a, b) => {
    const la = a.view ? ORDER[a.view.level] : 4
    const lb = b.view ? ORDER[b.view.level] : 4
    return la - lb || a.name.localeCompare(b.name, 'th')
  })
}
