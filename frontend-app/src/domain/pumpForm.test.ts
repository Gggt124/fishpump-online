import { PUMP_CFG as CFG } from '@/test/pumpCfg'
import { pumpConfigRequest, pumpFormFrom, stepDuration, type PumpForm } from './pumpForm'

const FORM: PumpForm = {
  set1On: 1800, set1Off: 1800, set1Start: 'on', set2On: 600, set2Off: 3000, set2Start: 'off', washOn: 120, washOff: 14400, autoStart: true,
}

test.each([[20, 1, 30], [20, -1, 15], [1800, 1, 2700], [100, 1, 120], [100, -1, 60], [86400, 1, 86400], [5, -1, 5]])(
  'stepDuration(%i, %i) is %i',
  (s, d, want) => expect(stepDuration(s, d as -1 | 1)).toBe(want),
)

test('stepDuration stays inside 5..86400 for values off the ladder', () => {
  expect(stepDuration(3, -1)).toBe(5)
  expect(stepDuration(3, 1)).toBe(5)
  expect(stepDuration(90000, 1)).toBe(86400)
  expect(stepDuration(90000, -1)).toBe(86400)
})

test('the form reads the board config', () => {
  expect(pumpFormFrom(CFG)).toEqual(FORM)
})

test('no cfg_pump, or a partial one, means no form and so no save', () => {
  expect(pumpFormFrom(undefined)).toBeNull()
  expect(pumpFormFrom(null)).toBeNull()
  expect(pumpFormFrom('x')).toBeNull()
  expect(pumpFormFrom({})).toBeNull()
  for (const key of ['water_set1_on', 'water_set2_off', 'water_set1_start_phase', 'water_set2_start_phase', 'water_auto_start', 'relay1_polarity']) {
    const partial: Record<string, unknown> = { ...CFG }
    delete partial[key]
    expect(pumpFormFrom(partial), key).toBeNull()
  }
  expect(pumpFormFrom({ ...CFG, water_set1_on: '1800' })).toBeNull()
  expect(pumpFormFrom({ ...CFG, water_auto_start: 'yes' })).toBeNull()
  expect(pumpFormFrom({ ...CFG, water_set1_start_phase: 'idle' })).toBeNull()
})

test('a board without a wash timer gives a form without wash', () => {
  const noWash: Record<string, unknown> = { ...CFG }
  delete noWash.wash_on
  delete noWash.wash_off
  expect(pumpFormFrom(noWash)).toEqual({ ...FORM, washOn: null, washOff: null })
})

test('start phases are read in any case', () => {
  expect(pumpFormFrom({ ...CFG, water_set1_start_phase: 'OFF' })?.set1Start).toBe('off')
})

test('the request carries the stored polarity', () => {
  expect(pumpConfigRequest({ ...CFG, relay1_polarity: 'active_high' }, FORM).relay1_polarity).toBe('active_high')
  expect(pumpConfigRequest(CFG, FORM).relay1_polarity).toBe('active_low')
})

test('the request has no read-only keys or aliases and fits in 511 bytes', () => {
  const req = pumpConfigRequest(CFG, { ...FORM, set1On: 45, autoStart: false })
  expect(Object.keys(req).sort()).toEqual([
    'min_dwell_sec', 'relay1_polarity', 'wash_auto_start', 'wash_off', 'wash_on', 'wash_start_phase', 'water_auto_start',
    'water_set1_off', 'water_set1_on', 'water_set1_start_phase', 'water_set2_off', 'water_set2_on', 'water_set2_start_phase',
  ])
  expect(req).toMatchObject({ water_set1_on: 45, water_auto_start: false, wash_auto_start: true, min_dwell_sec: 10, wash_start_phase: 'off' })
  expect(new TextEncoder().encode(JSON.stringify(req)).length).toBeLessThan(511)
})

test('a board without wash gets no wash keys, and no min_dwell_sec it never had', () => {
  const bare: Record<string, unknown> = { ...CFG }
  for (const k of ['wash_on', 'wash_off', 'wash_start_phase', 'wash_auto_start', 'min_dwell_sec']) delete bare[k]
  const req = pumpConfigRequest(bare, { ...FORM, washOn: null, washOff: null })
  expect(Object.keys(req).some((k) => k.startsWith('wash_') || k === 'min_dwell_sec')).toBe(false)
})

test('the wash auto start sent is the stored one, whatever the switch says', () => {
  expect(pumpConfigRequest({ ...CFG, wash_auto_start: false }, { ...FORM, autoStart: true }).wash_auto_start).toBe(false)
  expect(pumpConfigRequest({ ...CFG, wash_auto_start: true }, { ...FORM, autoStart: false }).wash_auto_start).toBe(true)
})

test('a missing or odd stored wash auto start is left out of the request', () => {
  const noKey: Record<string, unknown> = { ...CFG }
  delete noKey.wash_auto_start
  expect('wash_auto_start' in pumpConfigRequest(noKey, FORM)).toBe(false)
  expect('wash_auto_start' in pumpConfigRequest({ ...CFG, wash_auto_start: 'yes' }, FORM)).toBe(false)
})
