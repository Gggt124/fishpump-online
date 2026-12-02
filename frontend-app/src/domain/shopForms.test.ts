import {
  coolingFrom, coolingRequest, curveProblem, primeHitCeiling, protectionFrom, protectionRequest, stepIn,
  type CoolingForm, type CoolingLimits, type ProtectionLimits,
} from './shopForms'

const PUMP = { enabled: true, prime_sec: 30, dry_trip_sec: 20, retry_wait_min: 10, retry_backoff: true, max_retries: 3 }
const LIMITS_RAW = { prime_sec: [5, 120], dry_trip_sec: [5, 60], retry_wait_min: [1, 120], max_retries: [0, 10] }
const LIMITS: ProtectionLimits = { primeSec: [5, 120], dryTripSec: [5, 60], retryWaitMin: [1, 120], maxRetries: [0, 10] }

const CFG_COOLING = {
  points: [
    { temp_c: 26, temp_c_x10: 260, output_mv: 2000, output_volts: 2 },
    { temp_c: 30, temp_c_x10: 300, output_mv: 8000, output_volts: 8 },
  ],
  curve_type: 'linear',
  auto_enable: true,
  min_off_sec: 180,
  test_timeout_sec: 300,
  mode: 'auto',
  cooling_relay_polarity: 'active_low',
  limits: { min_off_sec_min: 120, min_off_sec_max: 86400, min_points: 2, max_points: 8, max_output_mv: 10000 },
}
const CL: CoolingLimits = { minPoints: 2, maxPoints: 8, maxOutputMv: 10000, minOff: [120, 86400] }
const FORM: CoolingForm = { points: [{ tempC: 26, pct: 20 }, { tempC: 30, pct: 80 }], minOffSec: 300 }

test('protectionFrom reads the form, the limits and where the values came from', () => {
  const r = protectionFrom({ config_source: 'stored', limits: LIMITS_RAW, pump: PUMP })!
  expect(r.form).toEqual({ enabled: true, primeSec: 30, dryTripSec: 20, retryWaitMin: 10, retryBackoff: true, maxRetries: 3 })
  expect(r.limits).toEqual(LIMITS)
  expect(r.source).toBe('stored')
})

test('the attribute may arrive as JSON text', () => {
  expect(protectionFrom(JSON.stringify({ config_source: 'stored', limits: LIMITS_RAW, pump: PUMP }))!.form.primeSec).toBe(30)
})

test('no limits from the board means read only', () =>
  expect(protectionFrom({ config_source: 'stored', pump: PUMP })!.limits).toBeNull())

test('no pump means no form', () => {
  expect(protectionFrom({ config_source: 'stored', limits: LIMITS_RAW })).toBeNull()
  expect(protectionFrom(null)).toBeNull()
  expect(protectionFrom({ pump: { ...PUMP, prime_sec: 'x' } })).toBeNull()
})

test('protectionRequest sends all six keys as whole numbers', () => {
  const r = protectionRequest({ enabled: false, primeSec: 30.4, dryTripSec: 20, retryWaitMin: 10, retryBackoff: false, maxRetries: 3 })
  expect(r).toEqual({ pump: { enabled: false, prime_sec: 30, dry_trip_sec: 20, retry_wait_min: 10, retry_backoff: false, max_retries: 3 } })
})

test('stepIn stays inside the board limits', () => {
  expect(stepIn(120, 1, [5, 120])).toBe(120)
  expect(stepIn(5, -1, [5, 120])).toBe(5)
  expect(stepIn(10, 1, [5, 120])).toBe(11)
  expect(stepIn(10, -1, [5, 120], 5)).toBe(5)
  expect(stepIn(200, -1, [5, 120])).toBe(120)
})

test('a suggestion at the ceiling says the pipe fills too slowly', () => {
  expect(primeHitCeiling(120, LIMITS)).toBe(true)
  expect(primeHitCeiling(119, LIMITS)).toBe(false)
})

test('coolingFrom turns millivolts into percent of the board maximum', () => {
  const r = coolingFrom(CFG_COOLING)!
  expect(r.form).toEqual({ points: [{ tempC: 26, pct: 20, mv: 2000 }, { tempC: 30, pct: 80, mv: 8000 }], minOffSec: 180 })
  expect(r.limits).toEqual(CL)
})

test('coolingFrom gives nothing when the board sent no limits or points', () => {
  expect(coolingFrom({ ...CFG_COOLING, limits: undefined })).toBeNull()
  expect(coolingFrom({ ...CFG_COOLING, points: undefined })).toBeNull()
})

test('curve temperatures must rise', () =>
  expect(curveProblem({ points: [{ tempC: 27, pct: 0 }, { tempC: 27, pct: 50 }], minOffSec: 180 }, CL)).toBe('อุณหภูมิต้องเพิ่มขึ้นทีละจุด'))

test('curve point count and rest time are checked', () => {
  expect(curveProblem({ points: [{ tempC: 27, pct: 0 }], minOffSec: 180 }, CL)).toBe('ต้องมี 2 ถึง 8 จุด')
  expect(curveProblem({ ...FORM, minOffSec: 60 }, CL)).toBe('พักคอมเพรสเซอร์ต้องอยู่ระหว่าง 120 ถึง 86400')
  expect(curveProblem(FORM, CL)).toBeNull()
})

test('the cooling request carries the stored polarity and no test mode', () => {
  const r = coolingRequest({ ...CFG_COOLING, mode: 'test_on', cooling_relay_polarity: 'active_high' }, FORM, CL)
  expect(r.cooling_relay_polarity).toBe('active_high')
  expect(r).not.toHaveProperty('mode')
  expect(r.points).toEqual([{ temp_c_x10: 260, output_mv: 2000 }, { temp_c_x10: 300, output_mv: 8000 }])
  expect(r).toMatchObject({ curve_type: 'linear', auto_enable: true, test_timeout_sec: 300, min_off_sec: 300 })
})

test('mode is sent back only when it is auto or force_off', () => {
  expect(coolingRequest({ ...CFG_COOLING, mode: 'force_off' }, FORM, CL).mode).toBe('force_off')
  expect(coolingRequest({ ...CFG_COOLING, mode: 'auto' }, FORM, CL).mode).toBe('auto')
  expect(coolingRequest({ ...CFG_COOLING, mode: 'test' }, FORM, CL)).not.toHaveProperty('mode')
})

test('the cooling request fits in 1536 bytes with eight points', () => {
  const points = Array.from({ length: 8 }, (_, i) => ({ tempC: 20 + i * 1.5, pct: 12.5 * (i + 1) }))
  const r = coolingRequest(CFG_COOLING, { points, minOffSec: 86400 }, CL)
  expect(JSON.stringify(r).length).toBeLessThanOrEqual(1536)
  expect((r.points as unknown[]).length).toBe(8)
  expect((r.points as Array<{ temp_c_x10: number }>)[1].temp_c_x10).toBe(215)
})

test('an untouched point is sent back exactly as stored', () => {
  const cfg = { ...CFG_COOLING, points: [
    { temp_c: 26.3, temp_c_x10: 263, output_mv: 2345 },
    { temp_c: 30, temp_c_x10: 300, output_mv: 8000 },
  ] }
  const { form, limits } = coolingFrom(cfg)!
  const same = coolingRequest(cfg, { ...form, minOffSec: 400 }, limits)
  expect(same.points).toEqual([{ temp_c_x10: 263, output_mv: 2345 }, { temp_c_x10: 300, output_mv: 8000 }])
  const edited = { ...form, points: [{ ...form.points[0], pct: 50 }, form.points[1]] }
  expect((coolingRequest(cfg, edited, limits).points as Array<{ output_mv: number }>)[0].output_mv).toBe(5000)
})

test('coolingFrom needs every stored field the request copies', () => {
  for (const k of ['curve_type', 'auto_enable', 'test_timeout_sec', 'cooling_relay_polarity'])
    expect(coolingFrom({ ...CFG_COOLING, [k]: undefined })).toBeNull()
  expect(coolingFrom({ ...CFG_COOLING, auto_enable: 'yes' })).toBeNull()
  expect(coolingFrom(CFG_COOLING)).not.toBeNull()
})
