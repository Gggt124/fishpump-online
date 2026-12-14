// The temperature and pH safe ranges as board alarm rules (board ง3). The board stores one "outside" rule per range;
// the app reads them from the alarm_rules attribute and writes them back one rule per alarms.rules.set.
import { durationText } from './format'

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

export type RuleOwner = 'range' | 'customer' | 'shop' | 'system'

export const MAX_CUSTOMER_RULES = 8

/** Ownership derived from the firmware rule ID band (spec §9). */
export function ruleOwner(rule: Pick<AlarmRule, 'id'>): RuleOwner {
  const id = rule.id
  if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id >= 65_000) return 'system'
  if (id <= 99) return 'range'
  if (id <= 999) return 'customer'
  return 'shop'
}

/** Smallest free customer rule ID in 100..999, or null when the customer already has MAX_CUSTOMER_RULES rules. */
export function nextCustomerRuleId(rules: AlarmRule[]): number | null {
  if (rules.filter((r) => ruleOwner(r) === 'customer').length >= MAX_CUSTOMER_RULES) return null
  const used = new Set(rules.map((r) => r.id).filter((id): id is number => typeof id === 'number'))
  for (let id = 100; id <= 999; id++) {
    if (!used.has(id)) return id
  }
  return null
}

export interface RangeMigrationItem {
  targetId: number
  oldId: number
  replacement: AlarmRule
}

/** Plan to move temp/ph "outside" range rules whose ID is outside 1..99 into range slots 1 (temp) / 2 (ph). */
export function rangeMigrationPlan(rules: AlarmRule[]): RangeMigrationItem[] {
  const used = new Set(rules.map((r) => r.id).filter((id): id is number => typeof id === 'number'))
  const plan: RangeMigrationItem[] = []
  for (const [kind, preferred] of [['temp', 1], ['ph', 2]] as const) {
    const rule = findRangeRule(rules, kind)
    if (!rule || typeof rule.id !== 'number' || ruleOwner(rule) === 'range') continue
    let targetId: number | null = !used.has(preferred) ? preferred : null
    if (targetId === null) {
      for (let id = 1; id <= 99; id++) {
        if (!used.has(id)) {
          targetId = id
          break
        }
      }
    }
    if (targetId === null) continue
    used.add(targetId)
    plan.push({ targetId, oldId: rule.id, replacement: { ...rule, id: targetId } })
  }
  return plan
}

export interface RuleSignalSpec {
  key: string
  label: string
  unit: string
  type: 'numeric' | 'boolean'
  dp: number
  step: number
  min: number
  max: number
  defaults: [number, number, number]
  icon: 'temp' | 'ph' | 'power' | 'cool' | 'plug' | 'pump' | 'cpu'
  tone: 'temp' | 'ph' | 'power' | 'cool' | 'pump' | 'blue'
}

export const RULE_SIGNALS: readonly RuleSignalSpec[] = [
  { key: 'pt100_temp_c', label: 'อุณหภูมิน้ำ (PT100)', unit: '°', type: 'numeric', dp: 1, step: 0.5, min: 10, max: 40, defaults: [30, 24, 28], icon: 'temp', tone: 'temp' },
  { key: 'water_temp_c', label: 'อุณหภูมิน้ำ (หัว pH)', unit: '°', type: 'numeric', dp: 1, step: 0.5, min: 10, max: 40, defaults: [30, 24, 28], icon: 'temp', tone: 'temp' },
  { key: 'water_ph', label: 'ค่า pH', unit: '', type: 'numeric', dp: 1, step: 0.1, min: 4, max: 10, defaults: [8.2, 7.0, 8.2], icon: 'ph', tone: 'ph' },
  { key: 'pump_power_w', label: 'กำลังไฟปั๊มน้ำ', unit: ' W', type: 'numeric', dp: 0, step: 10, min: 0, max: 3000, defaults: [300, 50, 300], icon: 'power', tone: 'power' },
  { key: 'chiller_power_w', label: 'กำลังไฟชิลเลอร์', unit: ' W', type: 'numeric', dp: 0, step: 50, min: 0, max: 3000, defaults: [900, 100, 1100], icon: 'power', tone: 'power' },
  { key: 'pump_voltage_v', label: 'แรงดันไฟบ้าน', unit: ' V', type: 'numeric', dp: 0, step: 5, min: 150, max: 260, defaults: [245, 200, 245], icon: 'plug', tone: 'power' },
  { key: 'pump_current_a', label: 'กระแสปั๊มน้ำ', unit: ' A', type: 'numeric', dp: 1, step: 0.1, min: 0, max: 15, defaults: [0.3, 0.3, 2.0], icon: 'pump', tone: 'pump' },
  { key: 'cooling_duty_pct', label: 'แรงชิลเลอร์', unit: '%', type: 'numeric', dp: 0, step: 5, min: 0, max: 100, defaults: [95, 20, 95], icon: 'cool', tone: 'cool' },
  { key: 'pt100_fault', label: 'เซนเซอร์อุณหภูมิ', unit: '', type: 'boolean', dp: 0, step: 1, min: 0, max: 1, defaults: [0, 0, 0], icon: 'cpu', tone: 'blue' },
  { key: 'water_sensor_fault', label: 'เซนเซอร์ pH', unit: '', type: 'boolean', dp: 0, step: 1, min: 0, max: 1, defaults: [0, 0, 0], icon: 'cpu', tone: 'blue' },
  { key: 'pump_meter_fault', label: 'มิเตอร์ไฟปั๊มน้ำ', unit: '', type: 'boolean', dp: 0, step: 1, min: 0, max: 1, defaults: [0, 0, 0], icon: 'cpu', tone: 'blue' },
  { key: 'chiller_meter_fault', label: 'มิเตอร์ไฟชิลเลอร์', unit: '', type: 'boolean', dp: 0, step: 1, min: 0, max: 1, defaults: [0, 0, 0], icon: 'cpu', tone: 'blue' },
]

export function signalSpec(key: string): RuleSignalSpec | undefined {
  return RULE_SIGNALS.find((s) => s.key === key)
}

export interface RuleMetaEntry {
  by?: string
  name?: string
  at?: number
}

export type RuleMetaMap = Record<string, RuleMetaEntry>

/** Parse the device `rule_meta` attribute (object or JSON text) into a lookup keyed by rule ID string. */
export function parseRuleMeta(attr: unknown): RuleMetaMap {
  let raw = attr
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return {}
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: RuleMetaMap = {}
  for (const [id, val] of Object.entries(raw)) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue
    const v = val as Record<string, unknown>
    out[id] = {
      by: typeof v.by === 'string' ? v.by : undefined,
      name: typeof v.name === 'string' ? v.name : undefined,
      at: typeof v.at === 'number' && Number.isFinite(v.at) ? v.at : undefined,
    }
  }
  return out
}

export function ruleSeverityLabel(severity: string): string {
  const s = severity.toUpperCase()
  if (s === 'CRITICAL') return 'อันตราย'
  if (s === 'INFO' || s === 'INDETERMINATE') return 'ข้อมูล'
  return 'เตือน'
}

export function formatRuleValue(signal: string, value: number, withUnit = true): string {
  const spec = signalSpec(signal)
  const dp = spec?.dp ?? (Number.isInteger(value) ? 0 : 1)
  const unit = withUnit ? (spec?.unit ?? '') : ''
  return `${value.toFixed(dp)}${unit}`
}

const FAULT_CONDS = new Set(['is_true', 'fault', 'truthy', 'stale'])

export function ruleConditionText(rule: Pick<AlarmRule, 'signal' | 'condition' | 'lo' | 'hi' | 'threshold'>): string {
  const spec = signalSpec(rule.signal)
  if (spec?.type === 'boolean' || FAULT_CONDS.has(rule.condition)) return 'ไม่ส่งค่ามา'
  if (rule.condition === 'is_false') return 'กลับมาปกติ'
  if (rule.condition === 'above') return `สูงกว่า ${formatRuleValue(rule.signal, rule.threshold ?? 0)}`
  if (rule.condition === 'below') return `ต่ำกว่า ${formatRuleValue(rule.signal, rule.threshold ?? 0)}`
  const lo = formatRuleValue(rule.signal, rule.lo ?? 0, false)
  const hi = formatRuleValue(rule.signal, rule.hi ?? 0, true)
  return `${rule.condition === 'inside' ? 'อยู่ในช่วง' : 'ออกนอกช่วง'} ${lo}–${hi}`
}

function delayPhrase(delaySec?: number): string {
  return !delaySec || delaySec <= 0 ? 'ทันที' : `นาน ${durationText(delaySec)}`
}

function gatePhrase(gate?: AlarmRule['gate']): string {
  if (!gate) return ''
  if (gate.signal === 'relay1_on') return gate.when ? ' ตอนปั๊มเปิด' : ' ตอนปั๊มปิด'
  if (gate.signal === 'cooling_on') return gate.when ? ' ตอนชิลเลอร์เปิด' : ' ตอนชิลเลอร์ปิด'
  return ''
}

/** Full Thai sentence describing when the rule fires (used in Rule Editor & Shop Rule view). */
export function ruleSentence(rule: Pick<AlarmRule, 'signal' | 'condition' | 'lo' | 'hi' | 'threshold' | 'delay_sec' | 'gate'>): string {
  const label = signalSpec(rule.signal)?.label ?? rule.signal
  return `เมื่อ${label} ${ruleConditionText(rule)} ${delayPhrase(rule.delay_sec)}${gatePhrase(rule.gate)}`
}

/** Concise Thai summary with condition, delay, gate, and severity label. */
export function ruleSummaryText(
  rule: Pick<AlarmRule, 'signal' | 'condition' | 'lo' | 'hi' | 'threshold' | 'delay_sec' | 'gate' | 'severity'>,
): string {
  const delay = rule.delay_sec && rule.delay_sec > 0 ? ` ${delayPhrase(rule.delay_sec)}` : ''
  return `${ruleConditionText(rule)}${delay}${gatePhrase(rule.gate)} · ${ruleSeverityLabel(rule.severity)}`
}

export type RuleCondition = 'above' | 'below' | 'outside' | 'inside' | 'is_true'
export type RuleSeverity = 'critical' | 'warning' | 'info'
export type RuleGate = 'any' | 'pump_on' | 'pump_off'

export interface RuleForm {
  id?: number
  name: string
  enabled: boolean
  signal: string
  condition: RuleCondition
  threshold: number
  lo: number
  hi: number
  hysteresis: number
  delaySec: number
  severity: RuleSeverity
  latch: boolean
  gate: RuleGate
}

function normalizeCondition(signal: string, cond: string): RuleCondition {
  if (signalSpec(signal)?.type === 'boolean' || FAULT_CONDS.has(cond)) return 'is_true'
  if (cond === 'below' || cond === 'outside' || cond === 'inside') return cond
  return 'above'
}

function normalizeSeverity(severity: string): RuleSeverity {
  const s = severity.toUpperCase()
  if (s === 'CRITICAL') return 'critical'
  if (s === 'INFO' || s === 'INDETERMINATE') return 'info'
  return 'warning'
}

export function ruleToForm(rule?: AlarmRule | null): RuleForm {
  if (!rule) {
    const def = RULE_SIGNALS[0]
    return {
      name: '',
      enabled: true,
      signal: def.key,
      condition: 'above',
      threshold: def.defaults[0],
      lo: def.defaults[1],
      hi: def.defaults[2],
      hysteresis: def.step,
      delaySec: DELAY_SEC,
      severity: 'warning',
      latch: false,
      gate: 'any',
    }
  }
  const spec = signalSpec(rule.signal)
  const condition = normalizeCondition(rule.signal, rule.condition)
  const gate: RuleGate = rule.gate?.signal === 'relay1_on' ? (rule.gate.when ? 'pump_on' : 'pump_off') : 'any'
  return {
    ...(rule.id !== undefined ? { id: rule.id } : {}),
    name: rule.name,
    enabled: rule.enabled !== false,
    signal: rule.signal,
    condition,
    threshold: typeof rule.threshold === 'number' && Number.isFinite(rule.threshold) ? rule.threshold : (spec?.defaults[0] ?? 0),
    lo: typeof rule.lo === 'number' && Number.isFinite(rule.lo) ? rule.lo : (spec?.defaults[1] ?? 0),
    hi: typeof rule.hi === 'number' && Number.isFinite(rule.hi) ? rule.hi : (spec?.defaults[2] ?? 1),
    hysteresis: typeof rule.hysteresis === 'number' && Number.isFinite(rule.hysteresis)
      ? rule.hysteresis
      : (spec?.type === 'boolean' ? 0 : (spec?.step ?? 0)),
    delaySec: typeof rule.delay_sec === 'number' && Number.isFinite(rule.delay_sec) ? rule.delay_sec : 0,
    severity: normalizeSeverity(rule.severity),
    latch: rule.latch === true,
    gate,
  }
}

const MAX_RULE_NAME_BYTES = 96

export function formToRule(form: RuleForm): { ok: true; rule: AlarmRule } | { ok: false; error: string } {
  const name = form.name.trim()
  if (!name) return { ok: false, error: 'กรุณาตั้งชื่อกฎ' }
  if (new TextEncoder().encode(name).length > MAX_RULE_NAME_BYTES) {
    return { ok: false, error: 'ชื่อกฎยาวเกินไป' }
  }
  const spec = signalSpec(form.signal)
  const isBool = spec?.type === 'boolean' || form.condition === 'is_true'
  if (!Number.isFinite(form.delaySec) || form.delaySec < 0 || form.delaySec > 65_535) {
    return { ok: false, error: 'ระยะเวลาหน่วงไม่ถูกต้อง' }
  }

  let thresholdFields: Pick<AlarmRule, 'threshold' | 'lo' | 'hi'> = {}
  if (!isBool) {
    if (!Number.isFinite(form.hysteresis) || form.hysteresis < 0) {
      return { ok: false, error: 'ช่วงกันสั่นไม่ถูกต้อง' }
    }
    if (form.condition === 'outside' || form.condition === 'inside') {
      if (!Number.isFinite(form.lo) || !Number.isFinite(form.hi)) {
        return { ok: false, error: 'ค่าช่วงไม่ถูกต้อง' }
      }
      if (form.lo >= form.hi) {
        return { ok: false, error: 'ค่าต่ำสุดต้องน้อยกว่าค่าสูงสุด' }
      }
      thresholdFields = { lo: form.lo, hi: form.hi }
    } else {
      if (!Number.isFinite(form.threshold)) {
        return { ok: false, error: 'ค่าที่ตั้งไม่ถูกต้อง' }
      }
      thresholdFields = { threshold: form.threshold }
    }
  }

  const gate =
    form.gate === 'pump_on'
      ? { signal: 'relay1_on', when: true }
      : form.gate === 'pump_off'
        ? { signal: 'relay1_on', when: false }
        : null

  return {
    ok: true,
    rule: {
      ...(form.id !== undefined ? { id: form.id } : {}),
      name,
      enabled: form.enabled,
      signal: form.signal,
      condition: isBool ? 'is_true' : form.condition,
      ...thresholdFields,
      hysteresis: isBool ? 0 : form.hysteresis,
      delay_sec: Math.round(form.delaySec),
      severity: form.severity,
      latch: form.latch,
      gate,
    },
  }
}
