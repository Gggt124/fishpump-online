import { makeSnapshot } from '@/test/fakeTb'
import type { TsValue } from '@/tb/live'
import {
  sameWashForm, washCfgOutOfRange, washConfigRequest, washCycleText, washEvents, washFormFrom, washStartText, washView,
} from './wash'

const NOW = new Date(2026, 11, 12, 15, 0, 0).getTime()
const T = (v: Record<string, unknown>, ts = NOW) => makeSnapshot({ telemetry: v }, ts).telemetry
const CFG = { wash_on: 180, wash_off: 14400, wash_start_phase: 'off', wash_auto_start: true }

describe('washView', () => {
  test('running + phase on = washing with time left', () => {
    const v = washView(T({ wash_running: true, wash_phase: 'ON', wash_countdown_sec: 120 }), CFG, NOW)
    expect(v).toEqual({ state: 'washing', leftSec: 120, onSec: 180, offSec: 14400, startPhase: 'off', autoStart: true })
  })
  test('the time left counts down from when the board sent it', () => {
    const v = washView(T({ wash_running: true, wash_phase: 'ON', wash_countdown_sec: 120 }, NOW - 20_000), CFG, NOW)
    expect(v.leftSec).toBe(100)
  })
  test('running + phase off = waiting', () => {
    const v = washView(T({ wash_running: true, wash_phase: 'OFF', wash_countdown_sec: 6300 }), CFG, NOW)
    expect(v.state).toBe('waiting')
    expect(v.leftSec).toBe(6300)
  })
  test('running false = stopped, with no time left', () => {
    const v = washView(T({ wash_running: false, wash_phase: 'IDLE', wash_countdown_sec: 0 }), CFG, NOW)
    expect(v.state).toBe('stopped')
    expect(v.leftSec).toBeNull()
  })
  test('stopped without a phase key is still stopped (the running flag says so)', () => {
    expect(washView(T({ wash_running: false }), CFG, NOW).state).toBe('stopped')
  })
  test('no wash keys = unknown', () => {
    expect(washView(T({ pt100_temp_c: 26 }), CFG, NOW).state).toBe('unknown')
  })
  test('running with no phase, or an idle phase, is unknown (never a guess between washing and waiting)', () => {
    expect(washView(T({ wash_running: true }), CFG, NOW).state).toBe('unknown')
    expect(washView(T({ wash_running: true, wash_phase: 'IDLE' }), CFG, NOW).state).toBe('unknown')
  })
  test('the cycle comes from cfg_pump; the _sec names are read too; a bad cfg gives nulls', () => {
    const t = T({ wash_running: false })
    expect(washView(t, { wash_on_sec: 60, wash_off_sec: 600, wash_start_phase: 'ON', wash_auto_start: false }, NOW)).toMatchObject({
      onSec: 60, offSec: 600, startPhase: 'on', autoStart: false,
    })
    for (const bad of [undefined, null, 'x', [], {}, { wash_on: 'a', wash_start_phase: 'x', wash_auto_start: 1 }]) {
      expect(washView(t, bad, NOW)).toMatchObject({ onSec: null, offSec: null, startPhase: null, autoStart: null })
    }
  })
})

describe('words', () => {
  test('washCycleText', () => {
    expect(washCycleText(180, 14400)).toBe('ล้างครั้งละ 3 นาที ทุก 4 ชั่วโมง')
  })
  test('washStartText', () => {
    expect(washStartText('on', 180, 14400)).toBe('เริ่มด้วยการล้างทันที 3 นาที แล้วเว้น 4 ชั่วโมง')
    expect(washStartText('off', 180, 14400)).toBe('เริ่มด้วยการเว้น 4 ชั่วโมง แล้วค่อยล้าง')
  })
})

describe('washEvents (the history since midnight)', () => {
  const MID = new Date(2026, 11, 12).getTime()
  const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m).getTime()
  const pt = (ts: number, value: unknown): TsValue => ({ ts, value }) as TsValue
  const run = (...xs: Array<[number, boolean]>) => xs.map(([ts, v]) => pt(ts, v))
  const ph = (...xs: Array<[number, string]>) => xs.map(([ts, v]) => pt(ts, v))

  test('a round that follows a rest is ตามรอบ; its start is proven by the OFF just before', () => {
    const ev = washEvents({
      wash_running: run([at(8), true], [at(12), true]),
      wash_phase: ph([at(8), 'OFF'], [at(12) - 1000, 'OFF'], [at(12), 'ON']),
    }, MID)
    expect(ev).toEqual([{ ts: at(12), kind: 'wash', what: 'ล้างกรอง', why: 'ตามรอบ' }])
  })
  test('a gap between OFF and ON (outage, power-back auto start) is not ตามรอบ', () => {
    const ev = washEvents({
      wash_running: run([at(8), true], [at(12), true]),
      wash_phase: ph([at(8), 'OFF'], [at(9), 'OFF'], [at(12), 'ON']),
    }, MID)
    expect(ev).toEqual([])
  })
  test('the wash length is appended when known', () => {
    const ev = washEvents({ wash_running: run([at(8), true]), wash_phase: ph([at(12) - 1000, 'OFF'], [at(12), 'ON']) }, MID, 180)
    expect(ev[0].what).toBe('ล้างกรอง 3 นาที')
  })
  test('a start and a stop say what and when, with no why', () => {
    const ev = washEvents({
      wash_running: run([at(7), true], [at(9), true], [at(10), false], [at(13), true]),
      wash_phase: ph([at(7), 'IDLE'], [at(9), 'ON'], [at(10), 'IDLE'], [at(13), 'ON']),
    }, MID)
    expect(ev).toEqual([
      { ts: at(13), kind: 'start', what: 'เริ่มรอบล้างกรอง', why: null },
      { ts: at(10), kind: 'stop', what: 'หยุดรอบล้างกรอง', why: null },
    ])
  })
  test('OFF then a stop and a start straight into ON is not ตามรอบ', () => {
    const ev = washEvents({
      wash_running: run([at(8), true], [at(10) - 10_000, false], [at(10), true]),
      wash_phase: ph([at(10) - 20_000, 'OFF'], [at(10), 'ON']),
    }, MID)
    expect(ev.find((e) => e.kind === 'wash')).toBeUndefined()
    expect(ev.map((e) => e.kind)).toEqual(['start', 'stop'])
  })
  test('what happened before midnight is not shown, newest first, at most 5', () => {
    const phases: Array<[number, string]> = []
    const runs: Array<[number, boolean]> = [[at(0, 1), true]]
    for (let h = 1; h <= 8; h++) phases.push([at(h * 2, 0) - 1000, 'OFF'], [at(h * 2), 'ON'])
    const ev = washEvents({ wash_running: run(...runs), wash_phase: ph([MID - 3600_000, 'OFF'], [MID - 1000, 'ON'], ...phases) }, MID)
    expect(ev).toHaveLength(5)
    expect(ev[0].ts).toBe(at(16))
    expect(ev.every((e) => e.ts >= MID)).toBe(true)
  })
  test('nothing recorded = no events', () => {
    expect(washEvents({}, MID)).toEqual([])
  })
})

describe('washForm', () => {
  const cfg = {
    water_set1_on: 1800,
    water_set1_off: 1800,
    water_set2_on: 600,
    water_set2_off: 3000,
    water_set1_start_phase: 'on',
    water_set2_start_phase: 'off',
    water_auto_start: true,
    relay1_polarity: 'active_low',
    wash_on: 180,
    wash_off: 14400,
    wash_start_phase: 'on',
    wash_auto_start: true,
    min_dwell_sec: 10,
  }

  test('reads valid cfg_pump wash fields and detects out-of-range wash durations', () => {
    expect(washFormFrom(cfg)).toEqual({ onSec: 180, offSec: 14400, startPhase: 'on', autoStart: true })
    expect(washFormFrom({ ...cfg, wash_on: undefined })).toBeNull()
    expect(washCfgOutOfRange({ ...cfg, wash_on: 2 })).toBe(true)
    expect(washCfgOutOfRange(cfg)).toBe(false)
  })

  test('washConfigRequest writes wash fields cleanly while preserving pump fields under 511 bytes', () => {
    const base = washFormFrom(cfg)!
    const next = { ...base, onSec: 300, autoStart: false, startPhase: 'off' as const }
    expect(sameWashForm(base, next)).toBe(false)
    const req = washConfigRequest(cfg, next)
    expect(req).toMatchObject({
      water_set1_on: 1800,
      relay1_polarity: 'active_low',
      wash_on: 300,
      wash_off: 14400,
      wash_start_phase: 'off',
      wash_auto_start: false,
      min_dwell_sec: 10,
    })
    expect(JSON.stringify(req).length).toBeLessThan(511)
  })
})
