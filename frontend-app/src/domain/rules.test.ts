import {
  canAddCustomerRule, DEFAULT_RANGES, DEFAULT_VOLTAGE_RANGE, findRangeRule, findVoltageRange, formToRule,
  MAX_CUSTOMER_RULES, nextShopRuleId, parseRuleMeta, rangeChanges, rangeFormFrom, rangeRuleRequests, RULE_SIGNALS,
  ruleConditionText, ruleOwner, ruleSentence, ruleSeverityLabel, ruleSummaryText, rulesFrom, ruleToForm,
  SHOP_RULE_MAX_ID, SHOP_RULE_MIN_ID, stepRange, type AlarmRule,
} from './rules'

const PH: AlarmRule = { id: 1, name: 'pH ผิดช่วง', enabled: false, signal: 'water_ph', condition: 'outside', lo: 6.5, hi: 8.5, hysteresis: 0.1, delay_sec: 60, severity: 'warning', latch: false }
const HOT: AlarmRule = { id: 2, name: 'น้ำร้อนเกิน', enabled: false, signal: 'pt100_temp_c', condition: 'above', threshold: 32, hysteresis: 0.5, delay_sec: 60, severity: 'warning', latch: false }
const TEMP: AlarmRule = {
  id: 30, name: 'น้ำผิดช่วง ของช่าง', enabled: true, signal: 'pt100_temp_c', condition: 'outside', lo: 25, hi: 29, hysteresis: 0.5, delay_sec: 120,
  severity: 'critical', latch: true, gate: { signal: 'relay1_on', when: true },
}
const FACTORY = [PH, HOT]
const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o)).length

test('rulesFrom reads an array or an object with alarm_rules, and says null when there is no attribute', () => {
  expect(rulesFrom(undefined)).toBeNull()
  expect(rulesFrom('x')).toBeNull()
  expect(rulesFrom([PH])).toEqual([PH])
  expect(rulesFrom({ alarm_rules: [PH, HOT] })).toEqual([PH, HOT])
  expect(rulesFrom([])).toEqual([])
})

test('findRangeRule prefers the PT100 rule for temperature', () => {
  const water: AlarmRule = { ...TEMP, id: 31, signal: 'water_temp_c' }
  expect(findRangeRule([water, TEMP], 'temp')?.id).toBe(30)
  expect(findRangeRule([water], 'temp')?.id).toBe(31)
  expect(findRangeRule([HOT], 'temp')).toBeNull()
  expect(findRangeRule([PH, TEMP], 'ph')?.id).toBe(1)
})

test('findRangeRule lets an enabled rule win over a disabled one of the same signal', () => {
  const on: AlarmRule = { ...PH, id: 9, enabled: true }
  expect(findRangeRule([PH, on], 'ph')?.id).toBe(9)
  expect(findRangeRule([PH], 'ph')?.id).toBe(1)
})

test('stepRange keeps lo below hi by the gap and inside the limits', () => {
  expect(stepRange([24, 25], 0, 1, 'temp')).toEqual([24, 25])
  expect(stepRange([24, 25], 1, -1, 'temp')).toEqual([24, 25])
  expect(stepRange([7.0, 8.2], 1, 1, 'ph')).toEqual([7.0, 8.3])
  expect(stepRange([7.0, 7.2], 1, -1, 'ph')).toEqual([7.0, 7.2])
  expect(stepRange([15, 28], 0, -1, 'temp')).toEqual([15, 28])
  expect(stepRange([24, 35], 1, 1, 'temp')).toEqual([24, 35])
  expect(stepRange([5, 8], 0, -1, 'ph')).toEqual([5, 8])
  expect(stepRange([24, 28], 0, 1, 'temp')).toEqual([24.5, 28])
  expect(stepRange([7.3000000000000003, 8.2], 0, 1, 'ph')).toEqual([7.4, 8.2])
})

test('rangeFormFrom reads the ranges, uses the defaults for a missing rule, and alert follows the enabled rules', () => {
  expect(rangeFormFrom(FACTORY)).toEqual({ temp: DEFAULT_RANGES.temp, ph: [6.5, 8.5], alert: false })
  expect(rangeFormFrom([PH, TEMP])).toEqual({ temp: [25, 29], ph: [6.5, 8.5], alert: true })
  expect(rangeFormFrom([])).toEqual({ temp: [24, 28], ph: [7.0, 8.2], alert: false })
})

test('a missing temperature rule is created without an id', () => {
  const [t] = rangeRuleRequests([PH], { temp: [23, 27], ph: [6.5, 8.5], alert: true }, { temp: true, ph: false })
  expect(t).toEqual({
    name: 'อุณหภูมิน้ำผิดช่วง', signal: 'pt100_temp_c', condition: 'outside', lo: 23, hi: 27,
    severity: 'warning', hysteresis: 0.3, delay_sec: 300, latch: false, enabled: true,
  })
  expect('id' in t).toBe(false)
  const [p] = rangeRuleRequests([], { temp: [24, 28], ph: [7, 8.2], alert: false }, { temp: false, ph: true })
  expect(p).toMatchObject({ name: 'pH ผิดช่วง', signal: 'water_ph', hysteresis: 0.1, delay_sec: 300, enabled: false, lo: 7, hi: 8.2 })
})

test('an existing rule keeps its id, name, severity and gate and gets the new range', () => {
  const [t] = rangeRuleRequests([PH, TEMP], { temp: [24, 28], ph: [6.5, 8.5], alert: true }, { temp: true, ph: false })
  expect(t).toEqual({ ...TEMP, lo: 24, hi: 28, enabled: true })
  const [p] = rangeRuleRequests([PH], { temp: [24, 28], ph: [7, 8], alert: true }, { temp: false, ph: true })
  expect(p).toEqual({ ...PH, lo: 7, hi: 8, enabled: true })
})

test('only changed values are sent, and the alert switch sends both rules', () => {
  const form = { temp: [25, 29] as [number, number], ph: [6.5, 8.5] as [number, number], alert: true }
  expect(rangeRuleRequests([PH, TEMP], form, { temp: false, ph: false })).toEqual([])
  expect(rangeRuleRequests([PH, TEMP], form, { temp: false, ph: true }).map((r) => r.id)).toEqual([1])
  expect(rangeRuleRequests([PH, TEMP], form, { temp: true, ph: true }).map((r) => r.id)).toEqual([30, 1])
})

test('each rule request fits in 767 bytes', () => {
  const long = { ...TEMP, name: 'ก'.repeat(20), gate: { signal: 'water_sensor_fault_with_a_long_key', when: true } }
  for (const r of rangeRuleRequests([PH, long], { temp: [24, 28], ph: [7, 8.2], alert: true }, { temp: true, ph: true })) expect(bytes(r)).toBeLessThanOrEqual(767)
  for (const r of rangeRuleRequests([], { temp: [24, 28], ph: [7, 8.2], alert: true }, { temp: true, ph: true })) expect(bytes(r)).toBeLessThanOrEqual(767)
})

test('rangeChanges decides each rule on its own', () => {
  const rules = [{ ...PH, enabled: true }, { ...TEMP, enabled: true }]
  const form = rangeFormFrom(rules)
  expect(rangeChanges(rules, form)).toEqual({ temp: false, ph: false })
  // (a) the range differs from the rule's range
  expect(rangeChanges(rules, { ...form, ph: [7, 8] })).toEqual({ temp: false, ph: true })
  // (b) an existing rule whose enabled differs from the switch
  expect(rangeChanges(rules, { ...form, alert: false })).toEqual({ temp: true, ph: true })
  expect(rangeChanges([{ ...PH, enabled: true }, { ...TEMP, enabled: false }], { ...form, alert: true })).toEqual({ temp: true, ph: false })
})

test('rangeChanges: a missing rule is sent for a moved range or when the alert is on, never for alert off', () => {
  expect(rangeChanges([PH], rangeFormFrom([PH]))).toEqual({ temp: false, ph: false })
  expect(rangeChanges([PH], { ...rangeFormFrom([PH]), temp: [23, 27] })).toEqual({ temp: true, ph: false })
  expect(rangeChanges([PH], { ...rangeFormFrom([PH]), alert: true })).toEqual({ temp: true, ph: true })
  const on = { ...PH, enabled: true }
  expect(rangeChanges([on], { ...rangeFormFrom([on]), alert: false })).toEqual({ temp: false, ph: true })
})

test('rangeChanges after a refresh still finds the unsaved rule', () => {
  // temp rule created enabled, pH still disabled, the switch is on
  const refreshed = [{ ...PH, enabled: false }, { ...TEMP, enabled: true }]
  expect(rangeChanges(refreshed, { ...rangeFormFrom(refreshed), alert: true })).toEqual({ temp: false, ph: true })
})

test('an existing rule keeps the technician delay; only a new rule gets 300', () => {
  const [t] = rangeRuleRequests([PH, TEMP], { temp: [24, 28], ph: [6.5, 8.5], alert: true }, { temp: true, ph: false })
  expect(t.delay_sec).toBe(120)
  const [p] = rangeRuleRequests([PH], { temp: [24, 28], ph: [7, 8], alert: true }, { temp: false, ph: true })
  expect(p.delay_sec).toBe(60)
})

test('a new temperature rule is made on the signal the gauge reads', () => {
  const form = { temp: [23, 27] as [number, number], ph: [6.5, 8.5] as [number, number], alert: true }
  const [w] = rangeRuleRequests([PH], form, { temp: true, ph: false }, 'water_temp_c')
  expect(w.signal).toBe('water_temp_c')
  const [d] = rangeRuleRequests([PH], form, { temp: true, ph: false })
  expect(d.signal).toBe('pt100_temp_c')
  // an existing rule stays on its own signal
  const [e] = rangeRuleRequests([PH, TEMP], form, { temp: true, ph: false }, 'water_temp_c')
  expect(e.signal).toBe('pt100_temp_c')
})

test('findVoltageRange prefers enabled pump/chiller voltage outside rules, falls back to disabled, then DEFAULT_VOLTAGE_RANGE', () => {
  expect(DEFAULT_VOLTAGE_RANGE).toEqual([200, 245])
  expect(findVoltageRange([])).toEqual([200, 245])
  expect(findVoltageRange([PH, TEMP])).toEqual([200, 245])

  const pumpDisabled: AlarmRule = {
    id: 40, name: 'ไฟปั๊ม', enabled: false, signal: 'pump_voltage_v', condition: 'outside', lo: 195, hi: 240, severity: 'warning',
  }
  const chillerEnabled: AlarmRule = {
    id: 41, name: 'ไฟชิลเลอร์', enabled: true, signal: 'chiller_voltage_v', condition: 'outside', lo: 205, hi: 250, severity: 'warning',
  }
  const pumpEnabled: AlarmRule = { ...pumpDisabled, id: 42, enabled: true, lo: 190, hi: 238 }
  const invalidRule: AlarmRule = { ...pumpEnabled, id: 43, lo: 250, hi: 200 }
  const aboveRule: AlarmRule = { ...pumpEnabled, id: 44, condition: 'above', threshold: 250 }

  expect(findVoltageRange([pumpDisabled])).toEqual([195, 240])
  expect(findVoltageRange([pumpDisabled, chillerEnabled])).toEqual([205, 250])
  expect(findVoltageRange([chillerEnabled, pumpEnabled])).toEqual([190, 238])
  expect(findVoltageRange([invalidRule, aboveRule])).toEqual([200, 245])
  expect(findVoltageRange([invalidRule, pumpDisabled])).toEqual([195, 240])
})

test('ruleOwner classifies range, presets, customer, shop, and system rules (with optional meta)', () => {
  expect(ruleOwner({ id: 1 })).toBe('shop')
  expect(ruleOwner(PH, [PH, HOT])).toBe('range')
  expect(ruleOwner(TEMP, [PH, TEMP])).toBe('range')
  expect(ruleOwner(HOT, [PH, HOT])).toBe('shop')
  expect(ruleOwner({ id: 12 })).toBe('shop')
  expect(ruleOwner({ id: 13 })).toBe('customer')
  expect(ruleOwner({ id: 999 })).toBe('customer')
  expect(ruleOwner({ id: 13 }, undefined, { '13': { by: 'shop', name: 'ร้าน' } })).toBe('shop')
  expect(ruleOwner({ id: 1000 })).toBe('shop')
  expect(ruleOwner({ id: 1000 }, undefined, { '1000': { owner: 'customer' } })).toBe('customer')
  expect(ruleOwner({ id: 64999 })).toBe('shop')
  expect(ruleOwner({ id: 65000 })).toBe('system')
  expect(ruleOwner({ id: 65001 })).toBe('system')
  expect(ruleOwner({})).toBe('system')
})

test('MAX_CUSTOMER_RULES is 8 and canAddCustomerRule counts only customer-owned rules', () => {
  expect(MAX_CUSTOMER_RULES).toBe(8)
  expect(canAddCustomerRule([PH, HOT, { ...HOT, id: 1000 }])).toBe(true)
  const sevenCustomer = Array.from({ length: 7 }, (_, i) => ({ ...HOT, id: 13 + i }))
  expect(canAddCustomerRule([...sevenCustomer, PH, { ...HOT, id: 1000 }])).toBe(true)
  const eightCustomer = Array.from({ length: 8 }, (_, i) => ({ ...HOT, id: 13 + i }))
  expect(canAddCustomerRule(eightCustomer)).toBe(false)
  expect(canAddCustomerRule(eightCustomer, { '13': { by: 'shop' } })).toBe(true)
})

test('RULE_SIGNALS covers all water, power, cooling, and fault signals with types and bounds', () => {
  const keys = RULE_SIGNALS.map((s) => s.key)
  expect(keys).toEqual([
    'pt100_temp_c', 'water_temp_c', 'water_ph',
    'pump_power_w', 'chiller_power_w', 'pump_voltage_v', 'pump_current_a',
    'cooling_duty_pct',
    'pt100_fault', 'water_sensor_fault', 'pump_meter_fault', 'chiller_meter_fault',
  ])
  const ph = RULE_SIGNALS.find((s) => s.key === 'water_ph')!
  expect(ph.type).toBe('numeric')
  expect(ph.step).toBe(0.1)
  expect(ph.min).toBeLessThan(ph.max)
  expect(ph.defaults).toHaveLength(3)

  const fault = RULE_SIGNALS.find((s) => s.key === 'pt100_fault')!
  expect(fault.type).toBe('boolean')
  expect(fault.label).toContain('เซนเซอร์')
})

test('parseRuleMeta reads JSON or object rule_meta keyed by rule id', () => {
  expect(parseRuleMeta(undefined)).toEqual({})
  expect(parseRuleMeta('not-json')).toEqual({})
  expect(parseRuleMeta(JSON.stringify({ '1000': { by: 'shop', name: 'ร้านปลาสวย', at: 1700000000000 } }))).toEqual({
    '1000': { by: 'shop', name: 'ร้านปลาสวย', at: 1700000000000 },
  })
  expect(parseRuleMeta({ '1001': { name: 'ช่างเอก', at: 'bad' } })).toEqual({
    '1001': { by: undefined, name: 'ช่างเอก', at: undefined },
  })
})

test('ruleSentence and ruleSummaryText format Thai conditions, delays, gates, and severities', () => {
  expect(ruleSentence(HOT)).toContain('สูงกว่า 32.0°')
  expect(ruleSentence(HOT)).toContain('1 นาที')
  expect(ruleSummaryText(HOT)).toContain('สูงกว่า 32.0°')
  expect(ruleSummaryText(HOT)).toContain('เตือน')

  const cold: AlarmRule = { ...HOT, condition: 'below', threshold: 22, delay_sec: 900, severity: 'critical' }
  expect(ruleSentence(cold)).toContain('ต่ำกว่า 22.0°')
  expect(ruleSentence(cold)).toContain('15 นาที')
  expect(ruleSummaryText(cold)).toContain('อันตราย')

  expect(ruleSentence(TEMP)).toContain('ออกนอกช่วง 25.0–29.0°')
  expect(ruleSentence(TEMP)).toContain('ตอนปั๊มเปิด')
  expect(ruleSummaryText(TEMP)).toContain('อันตราย')

  const faultRule: AlarmRule = { id: 1000, name: 'เซนเซอร์เสีย', enabled: true, signal: 'pt100_fault', condition: 'fault', delay_sec: 0, severity: 'INFO' }
  expect(ruleSentence(faultRule)).toContain('ไม่ส่งค่า')
  expect(ruleSentence(faultRule)).toContain('ทันที')
  expect(ruleSummaryText(faultRule)).toContain('ข้อมูล')

  expect(ruleConditionText({ ...faultRule, condition: 'is_false' })).toBe('กลับมาปกติ')
  expect(ruleConditionText({ signal: 'flow_on', condition: 'is_true' })).toBe('ทำงาน')
  expect(ruleConditionText({ signal: 'pt100_temp_c', condition: 'stale' })).toBe('ไม่ส่งค่ามา')

  const truthyRule: AlarmRule = { ...faultRule, condition: 'truthy', severity: 'MAJOR' }
  expect(ruleSentence(truthyRule)).toContain('ไม่ส่งค่า')
  expect(ruleSummaryText(truthyRule)).toContain('เตือน')

  const chillerGateRule: AlarmRule = { ...HOT, gate: { signal: 'cooling_on', when: true } }
  expect(ruleSentence(chillerGateRule)).toContain('ตอนชิลเลอร์เปิด')
})

test('ruleToForm and formToRule round-trip rules, omit id on create, and enforce firmware validation bounds', () => {
  const blank = formToRule({ ...ruleToForm(), name: 'กฎใหม่' })
  expect(blank.ok).toBe(true)
  if (blank.ok) expect('id' in blank.rule).toBe(false)

  const form = ruleToForm(TEMP)
  expect(form).toMatchObject({
    id: 30, name: 'น้ำผิดช่วง ของช่าง', enabled: true, signal: 'pt100_temp_c',
    condition: 'outside', lo: 25, hi: 29, hysteresis: 0.5, delaySec: 120,
    severity: 'critical', latch: true, gate: 'pump_on',
  })
  const built = formToRule(form)
  expect(built.ok).toBe(true)
  if (built.ok) {
    expect(built.rule).toMatchObject({
      id: 30, name: 'น้ำผิดช่วง ของช่าง', condition: 'outside', lo: 25, hi: 29,
      delay_sec: 120, severity: 'critical', latch: true, gate: { signal: 'relay1_on', when: true },
    })
  }

  // cooling_on gate round-trips cleanly
  const chillerForm = ruleToForm({ ...HOT, gate: { signal: 'cooling_on', when: false } })
  expect(chillerForm.gate).toBe('chiller_off')
  const chillerBuilt = formToRule(chillerForm)
  expect(chillerBuilt.ok).toBe(true)
  if (chillerBuilt.ok) expect(chillerBuilt.rule.gate).toEqual({ signal: 'cooling_on', when: false })

  // stale on periodic numeric stays 'stale' (never coerced into boolean 'is_true')
  const staleForm = ruleToForm({ id: 15, name: 'ค่าวัดค้าง', enabled: true, signal: 'pt100_temp_c', condition: 'stale', stale_sec: 30, delay_sec: 0, severity: 'warning' })
  expect(staleForm.condition).toBe('stale')
  const staleBuilt = formToRule(staleForm)
  expect(staleBuilt.ok).toBe(true)
  if (staleBuilt.ok) {
    expect(staleBuilt.rule.condition).toBe('stale')
    expect(staleBuilt.rule.stale_sec).toBe(30)
  }

  expect(formToRule({ ...form, name: '   ' }).ok).toBe(false)
  expect(formToRule({ ...form, name: 'a'.repeat(96) }).ok).toBe(false)
  expect(formToRule({ ...form, name: 'ก"ข' }).ok).toBe(false)
  expect(formToRule({ ...form, name: 'ก\\ข' }).ok).toBe(false)
  expect(formToRule({ ...form, name: 'ก\nข' }).ok).toBe(false)
  expect(formToRule({ ...form, delaySec: 3601 }).ok).toBe(false)
  expect(formToRule({ ...form, delaySec: -1 }).ok).toBe(false)
  expect(formToRule({ ...form, condition: 'outside', lo: 25, hi: 27, hysteresis: 1 }).ok).toBe(false)
  expect(formToRule({ ...form, condition: 'outside', lo: 25, hi: 27, hysteresis: 0.9 }).ok).toBe(true)
  expect(formToRule({ ...form, condition: 'outside', lo: 29, hi: 25 }).ok).toBe(false)
  expect(formToRule({ ...form, condition: 'outside', lo: 25, hi: 25 }).ok).toBe(false)
  expect(formToRule({ ...form, condition: 'above', threshold: Number.NaN }).ok).toBe(false)
  expect(formToRule({ ...form, signal: 'pt100_temp_c', condition: 'is_true' }).ok).toBe(false)
  expect(formToRule({ ...staleForm, staleSec: 4 }).ok).toBe(false)
  expect(formToRule({ ...staleForm, staleSec: 3601 }).ok).toBe(false)

  const faultForm = ruleToForm({ id: 100, name: 'วัดน้ำหลุด', enabled: true, signal: 'water_sensor_fault', condition: 'is_true', delay_sec: 0, severity: 'warning' })
  const builtFault = formToRule(faultForm)
  expect(builtFault.ok).toBe(true)
  if (builtFault.ok) {
    expect(builtFault.rule.condition).toBe('is_true')
    expect('threshold' in builtFault.rule).toBe(false)
  }

  // Omitted severity from board/mock JSON defaults safely to warning ('เตือน')
  const noSeverity = { id: 101, name: 'ไม่มีระดับ', enabled: true, signal: 'water_ph', condition: 'outside', lo: 7, hi: 8.2 } as unknown as AlarmRule
  expect(ruleSeverityLabel(noSeverity.severity)).toBe('เตือน')
  expect(ruleSummaryText(noSeverity)).toContain('เตือน')
  expect(ruleToForm(noSeverity).severity).toBe('warning')
})

test('nextShopRuleId starts at 1000 and increments within 1000..64999', () => {
  expect(SHOP_RULE_MIN_ID).toBe(1000)
  expect(SHOP_RULE_MAX_ID).toBe(64_999)
  expect(nextShopRuleId([])).toBe(1000)
  expect(nextShopRuleId([{ id: 13 }, { id: 999 }, { id: 65000 }])).toBe(1000)
  expect(nextShopRuleId([{ id: 1005 }])).toBe(1006)
  expect(nextShopRuleId([{ id: 64999 }])).toBeNull()
})
