// The temperature and pH safe ranges as board alarm rules (board ง3). The board stores one "outside" rule per range;
// the app reads them from the alarm_rules attribute and writes them back one rule per alarms.rules.set.

export interface AlarmRule {
  id?: number
  name: string
  enabled: boolean
  signal: string
  condition: string
  lo?: number
  hi?: number
  threshold?: number
  hysteresis?: number
  delay_sec?: number
  severity: string
  latch?: boolean
  gate?: { signal: string; when: boolean } | null
}

export type RangeKind = 'temp' | 'ph'
export type Range = [number, number]

export interface RangeForm {
  temp: Range
  ph: Range
  /** the "outside the safe range" alert */
  alert: boolean
}

export const RANGE_LIMITS = {
  temp: { min: 15, max: 35, step: 0.5, gap: 1 },
  ph: { min: 5, max: 10, step: 0.1, gap: 0.2 },
} as const

export const DEFAULT_RANGES: { temp: [24, 28]; ph: [7.0, 8.2] } = { temp: [24, 28], ph: [7.0, 8.2] }
export const DEFAULT_VOLTAGE_RANGE: Range = [200, 245]

/** After this long outside the range the board raises the alert (seconds). */
const DELAY_SEC = 300

/** The rules from the alarm_rules attribute value (an array, or an object holding one); null when the board has not sent it. */
export function rulesFrom(attr: unknown): AlarmRule[] | null {
  const list = Array.isArray(attr) ? attr : attr && typeof attr === 'object' ? (attr as { alarm_rules?: unknown }).alarm_rules : undefined
  if (!Array.isArray(list)) return null
  return list.filter((r): r is AlarmRule => !!r && typeof r === 'object' && !Array.isArray(r))
}

const SIGNALS: Record<RangeKind, string[]> = { temp: ['pt100_temp_c', 'water_temp_c'], ph: ['water_ph'] }
const VOLTAGE_SIGNALS = ['pump_voltage_v', 'chiller_voltage_v'] as const

/** The "outside" rule of a range: the PT100 rule before the pH head's for temperature; an enabled rule before a disabled one. */
export function findRangeRule(rules: AlarmRule[], kind: RangeKind): AlarmRule | null {
  for (const signal of SIGNALS[kind]) {
    const same = rules.filter((r) => r.signal === signal && r.condition === 'outside')
    const hit = same.find((r) => r.enabled !== false) ?? same[0]
    if (hit) return hit
  }
  return null
}

/** Safe voltage range from enabled pump/chiller voltage "outside" rules, falling back to disabled rules, then DEFAULT_VOLTAGE_RANGE. */
export function findVoltageRange(rules: AlarmRule[]): Range {
  for (const enabledOnly of [true, false]) {
    for (const signal of VOLTAGE_SIGNALS) {
      for (const r of rules) {
        if (r.signal !== signal || r.condition !== 'outside') continue
        if (enabledOnly && r.enabled === false) continue
        const range = rangeOfRule(r)
        if (range) return range
      }
    }
  }
  return [...DEFAULT_VOLTAGE_RANGE]
}

/** lo..hi of a rule when it holds a real range. */
export function rangeOfRule(r: AlarmRule | null): Range | null {
  if (!r) return null
  const lo = Number(r.lo)
  const hi = Number(r.hi)
  return Number.isFinite(lo) && Number.isFinite(hi) && lo < hi ? [lo, hi] : null
}

export function rangeFormFrom(rules: AlarmRule[]): RangeForm {
  const t = findRangeRule(rules, 'temp')
  const p = findRangeRule(rules, 'ph')
  return {
    temp: rangeOfRule(t) ?? [...DEFAULT_RANGES.temp],
    ph: rangeOfRule(p) ?? [...DEFAULT_RANGES.ph],
    alert: [t, p].some((r) => r !== null && r.enabled !== false),
  }
}

/**
 * Which of the two rules has to be sent, each decided on its own from the rules as they are now:
 * its range differs from the rule's (or from the default when there is none), or it has a rule whose enabled flag
 * differs from the alert switch, or it has no rule and the alert is on. A missing rule with the alert off is not created.
 */
export function rangeChanges(rules: AlarmRule[], form: RangeForm): { temp: boolean; ph: boolean } {
  const differs = (kind: RangeKind) => {
    const rule = findRangeRule(rules, kind)
    const now = rangeOfRule(rule) ?? DEFAULT_RANGES[kind]
    const rangeMoved = form[kind][0] !== now[0] || form[kind][1] !== now[1]
    const alertMoved = rule ? (rule.enabled !== false) !== form.alert : form.alert
    return rangeMoved || alertMoved
  }
  return { temp: differs('temp'), ph: differs('ph') }
}

const round = (v: number, step: number) => Math.round(Math.round(v / step) * step * 100) / 100

/** One step of one end. Returns the same range when the step would pass a limit or bring the ends closer than the gap. */
export function stepRange(r: Range, end: 0 | 1, dir: -1 | 1, kind: RangeKind): Range {
  const { min, max, step, gap } = RANGE_LIMITS[kind]
  const next: Range = [round(r[0], step), round(r[1], step)]
  next[end] = round(next[end] + dir * step, step)
  const ok = next[0] >= min && next[1] <= max && round(next[1] - next[0], step) >= gap
  return ok ? next : r
}

const NEW_RULE: Record<RangeKind, Pick<AlarmRule, 'name' | 'signal' | 'hysteresis'>> = {
  temp: { name: 'อุณหภูมิน้ำผิดช่วง', signal: 'pt100_temp_c', hysteresis: 0.3 },
  ph: { name: 'pH ผิดช่วง', signal: 'water_ph', hysteresis: 0.1 },
}

/**
 * The alarms.rules.set requests, temperature first. A range that already has a rule gets the whole stored rule back
 * with the new lo, hi and enabled (the board replaces a rule entirely, so its delay stays); one that has none gets a new rule without an id,
 * on the signal the temperature gauge reads, with the default delay.
 */
export function rangeRuleRequests(
  rules: AlarmRule[],
  form: RangeForm,
  changed: { temp: boolean; ph: boolean },
  tempSignal: 'pt100_temp_c' | 'water_temp_c' = 'pt100_temp_c',
): AlarmRule[] {
  const out: AlarmRule[] = []
  for (const kind of ['temp', 'ph'] as const) {
    if (!changed[kind]) continue
    const [lo, hi] = form[kind]
    const old = findRangeRule(rules, kind)
    out.push(
      old
        ? { ...old, lo, hi, enabled: form.alert }
        : { ...NEW_RULE[kind], ...(kind === 'temp' ? { signal: tempSignal } : {}), condition: 'outside', lo, hi, severity: 'warning', delay_sec: DELAY_SEC, latch: false, enabled: form.alert },
    )
  }
  return out
}
