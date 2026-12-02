// Forms for the dangerous settings (dry-run guard and cooling curve) and the params built from them.
// These params go to the board only through the shop path (src/shop/useShopSave.ts).

export type Pair = [number, number]

export interface ProtectionForm {
  enabled: boolean
  primeSec: number
  dryTripSec: number
  retryWaitMin: number
  retryBackoff: boolean
  maxRetries: number
}

export interface ProtectionLimits {
  primeSec: Pair
  dryTripSec: Pair
  retryWaitMin: Pair
  maxRetries: Pair
}

type Obj = Record<string, unknown>

/** an attribute value may arrive as an object or as JSON text */
export function asObject(v: unknown): Obj | null {
  let x = v
  if (typeof x === 'string') {
    try {
      x = JSON.parse(x)
    } catch {
      return null
    }
  }
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function pair(v: unknown): Pair | null {
  if (!Array.isArray(v) || v.length !== 2) return null
  const lo = num(v[0])
  const hi = num(v[1])
  return lo !== null && hi !== null && lo <= hi ? [lo, hi] : null
}

/** The guard form from the cfg_protection attribute; null when the board has no pump settings.
 *  limits is null when the board sent none: the form is then read only. */
export function protectionFrom(attr: unknown): { form: ProtectionForm; limits: ProtectionLimits | null; source: string | null } | null {
  const a = asObject(attr)
  const p = a ? asObject(a.pump) : null
  if (!a || !p) return null
  const primeSec = num(p.prime_sec)
  const dryTripSec = num(p.dry_trip_sec)
  const retryWaitMin = num(p.retry_wait_min)
  const maxRetries = num(p.max_retries)
  if (typeof p.enabled !== 'boolean' || typeof p.retry_backoff !== 'boolean') return null
  if (primeSec === null || dryTripSec === null || retryWaitMin === null || maxRetries === null) return null
  const l = asObject(a.limits)
  const lp = l && pair(l.prime_sec)
  const lt = l && pair(l.dry_trip_sec)
  const lw = l && pair(l.retry_wait_min)
  const lr = l && pair(l.max_retries)
  return {
    form: { enabled: p.enabled, primeSec, dryTripSec, retryWaitMin, retryBackoff: p.retry_backoff, maxRetries },
    limits: lp && lt && lw && lr ? { primeSec: lp, dryTripSec: lt, retryWaitMin: lw, maxRetries: lr } : null,
    source: typeof a.config_source === 'string' ? a.config_source : null,
  }
}

/** params for the guard save: all six keys, whole numbers */
export function protectionRequest(f: ProtectionForm): { pump: Record<string, number | boolean> } {
  return {
    pump: {
      enabled: f.enabled,
      prime_sec: Math.round(f.primeSec),
      dry_trip_sec: Math.round(f.dryTripSec),
      retry_wait_min: Math.round(f.retryWaitMin),
      retry_backoff: f.retryBackoff,
      max_retries: Math.round(f.maxRetries),
    },
  }
}

/** one step up or down, never outside the board's limits */
export function stepIn(v: number, dir: -1 | 1, [lo, hi]: Pair, step = 1): number {
  return Math.min(hi, Math.max(lo, v + dir * step))
}

/** the measured fill time hit the top of what the board allows: the pipe fills too slowly */
export function primeHitCeiling(suggested: number, limits: ProtectionLimits): boolean {
  return suggested >= limits.primeSec[1]
}

export interface CurvePoint {
  tempC: number
  /** 0..100, share of the board's maximum output */
  pct: number
  /** the stored output_mv; sent back unchanged while pct still matches it */
  mv?: number
}

export interface CoolingForm {
  points: CurvePoint[]
  minOffSec: number
}

export interface CoolingLimits {
  minPoints: number
  maxPoints: number
  maxOutputMv: number
  minOff: Pair
}

/** The curve form from the cfg_cooling attribute; null when points or limits are missing. */
export function coolingFrom(attr: unknown): { form: CoolingForm; limits: CoolingLimits } | null {
  const a = asObject(attr)
  const l = a ? asObject(a.limits) : null
  if (!a || !l || !Array.isArray(a.points)) return null
  const minPoints = num(l.min_points)
  const maxPoints = num(l.max_points)
  const maxOutputMv = num(l.max_output_mv)
  const lo = num(l.min_off_sec_min)
  const hi = num(l.min_off_sec_max)
  const minOffSec = num(a.min_off_sec)
  if (minPoints === null || maxPoints === null || maxOutputMv === null || maxOutputMv <= 0) return null
  if (lo === null || hi === null || minOffSec === null) return null
  if (typeof a.curve_type !== 'string' || typeof a.auto_enable !== 'boolean') return null
  if (num(a.test_timeout_sec) === null || typeof a.cooling_relay_polarity !== 'string') return null
  const points: CurvePoint[] = []
  for (const raw of a.points) {
    const o = asObject(raw)
    const x10 = o ? (num(o.temp_c_x10) ?? (num(o.temp_c) !== null ? Math.round((o.temp_c as number) * 10) : null)) : null
    const mv = o ? num(o.output_mv) : null
    if (x10 === null || mv === null) return null
    points.push({ tempC: x10 / 10, pct: Math.round((mv / maxOutputMv) * 100), mv })
  }
  return { form: { points, minOffSec }, limits: { minPoints, maxPoints, maxOutputMv, minOff: [lo, hi] } }
}

/** The stored curve as the board reports it, for a board that does not send limits (older firmware): read only.
 *  null when there are no points to show. */
export function coolingStored(attr: unknown): { points: Array<{ tempC: number; volts: number }>; minOffSec: number | null } | null {
  const a = asObject(attr)
  if (!a || !Array.isArray(a.points) || a.points.length === 0) return null
  const points: Array<{ tempC: number; volts: number }> = []
  for (const raw of a.points) {
    const o = asObject(raw)
    const x10 = o ? (num(o.temp_c_x10) ?? (num(o.temp_c) !== null ? Math.round((o.temp_c as number) * 10) : null)) : null
    const volts = o ? (num(o.output_volts) ?? (num(o.output_mv) !== null ? (o.output_mv as number) / 1000 : null)) : null
    if (x10 === null || volts === null) return null
    points.push({ tempC: x10 / 10, volts })
  }
  return { points, minOffSec: num(a.min_off_sec) }
}

/** why the curve cannot be saved, in Thai, or null when it can */
export function curveProblem(f: CoolingForm, l: CoolingLimits): string | null {
  if (f.points.length < l.minPoints || f.points.length > l.maxPoints) return `ต้องมี ${l.minPoints} ถึง ${l.maxPoints} จุด`
  for (let i = 1; i < f.points.length; i++) if (!(f.points[i].tempC > f.points[i - 1].tempC)) return 'อุณหภูมิต้องเพิ่มขึ้นทีละจุด'
  if (f.minOffSec < l.minOff[0] || f.minOffSec > l.minOff[1]) return `พักคอมเพรสเซอร์ต้องอยู่ระหว่าง ${l.minOff[0]} ถึง ${l.minOff[1]}`
  return null
}

/** params for the curve save: the stored settings the board insists on, the form's points and rest time.
 *  test mode is never sent; mode goes back only as auto or force_off. */
export function coolingRequest(cfg: Record<string, unknown>, f: CoolingForm, l: CoolingLimits): Record<string, unknown> {
  const req: Record<string, unknown> = {
    points: f.points.map((p) => ({
      temp_c_x10: Math.round(p.tempC * 10),
      output_mv: p.mv !== undefined && Math.round((p.mv / l.maxOutputMv) * 100) === p.pct
        ? p.mv
        : Math.round((Math.min(100, Math.max(0, p.pct)) * l.maxOutputMv) / 100),
    })),
    curve_type: cfg.curve_type,
    auto_enable: cfg.auto_enable,
    test_timeout_sec: cfg.test_timeout_sec,
    cooling_relay_polarity: cfg.cooling_relay_polarity,
    min_off_sec: Math.round(f.minOffSec),
  }
  if (cfg.mode === 'auto' || cfg.mode === 'force_off') req.mode = cfg.mode
  return req
}
