import { makeSnapshot } from '@/test/fakeTb'
import { baselineOf, findDryRunAlarmId, stopRequest, unlockProgress } from './commands'

test('stopRequest uses pump.control with resume_after_min on contract 2', () => {
  expect(stopRequest(30, 2)).toEqual({ method: 'pump.control', params: { system: 'water', action: 'stop', resume_after_min: 30 } })
  expect(stopRequest(15, 3)).toEqual({ method: 'pump.control', params: { system: 'water', action: 'stop', resume_after_min: 15 } })
})

test('stopRequest falls back to pump.stop on older boards', () => {
  expect(stopRequest(30, 1)).toEqual({ method: 'pump.stop' })
  expect(stopRequest(60, null)).toEqual({ method: 'pump.stop' })
})

test('stopRequest until_started is pump.stop', () => {
  expect(stopRequest('until_started', 2)).toEqual({ method: 'pump.stop' })
})

test('findDryRunAlarmId reads the active entry with dry_run', () => {
  expect(findDryRunAlarmId({ ok: true, active: [{ rule_id: 3 }, { rule_id: 65001, dry_run: { state: 'locked' } }] })).toBe(65001)
})

test('findDryRunAlarmId is null when no entry has dry_run', () => {
  expect(findDryRunAlarmId({ ok: true, active: [{ rule_id: 3 }] })).toBeNull()
  expect(findDryRunAlarmId({ ok: true })).toBeNull()
  expect(findDryRunAlarmId({ ok: true, active: [{ dry_run: {} }] })).toBeNull()
})

const snap = (flow: boolean, flowTs: number, dry: string, dryTs: number) => {
  const s = makeSnapshot({ telemetry: {} }, 0)
  s.telemetry.flow_on = { ts: flowTs, value: flow }
  s.telemetry.dry_run_state = { ts: dryTs, value: dry }
  return s
}

test('baselineOf takes the newest flow and dry-run times', () => {
  expect(baselineOf(snap(false, 100, 'locked', 200))).toBe(200)
  expect(baselineOf(makeSnapshot({}, 0))).toBe(0)
})

test('unlockProgress waits until a flow value newer than the baseline says true', () => {
  expect(unlockProgress(snap(false, 300, 'monitor', 300), 200)).toBe('waiting')
  expect(unlockProgress(snap(true, 150, 'monitor', 150), 200)).toBe('waiting')
  expect(unlockProgress(snap(true, 300, 'monitor', 250), 200)).toBe('flowing')
})

test('unlockProgress sees the guard stop the pump again', () => {
  expect(unlockProgress(snap(false, 300, 'wait', 300), 200)).toBe('stopped_again')
  expect(unlockProgress(snap(false, 300, 'locked', 310), 200)).toBe('stopped_again')
  // the old locked state from before the unlock does not count
  expect(unlockProgress(snap(false, 100, 'locked', 200), 200)).toBe('waiting')
})

describe('unlockProgress when the board rests on its own timer', () => {
  const rest = (over: Record<string, unknown> = {}, ts = 300) => {
    const s = makeSnapshot({ telemetry: {} }, 0)
    s.telemetry.flow_on = { ts: 100, value: false }
    s.telemetry.dry_run_state = { ts: 100, value: 'monitor' }
    s.telemetry.relay1_on = { ts, value: false }
    s.telemetry.pump_phase = { ts, value: 'OFF' }
    s.telemetry.dry_run_state = { ts, value: 'monitor' }
    for (const [k, v] of Object.entries(over)) s.telemetry[k] = { ts, value: v } as never
    return s
  }

  test('the real bench sequence ends as rested_no_flow at t+20', () => {
    expect(unlockProgress(rest(), 200)).toBe('rested_no_flow')
  })

  test('a lowercase phase word counts the same', () => {
    expect(unlockProgress(rest({ pump_phase: 'off' }), 200)).toBe('rested_no_flow')
  })

  test('flow wins over rest', () => {
    expect(unlockProgress(rest({ flow_on: true }), 200)).toBe('flowing')
  })

  test('a trip wins over rest', () => {
    expect(unlockProgress(rest({ dry_run_state: 'wait' }), 200)).toBe('stopped_again')
  })

  test('a relay-off sample older than the baseline stays waiting', () => {
    const s = rest()
    s.telemetry.relay1_on = { ts: 150, value: false }
    expect(unlockProgress(s, 200)).toBe('waiting')
  })

  test('a phase sample older than the baseline stays waiting', () => {
    const s = rest()
    s.telemetry.pump_phase = { ts: 150, value: 'OFF' }
    expect(unlockProgress(s, 200)).toBe('waiting')
  })

  test('the relay still on is not a rest', () => {
    expect(unlockProgress(rest({ relay1_on: true, pump_phase: 'ON' }), 200)).toBe('waiting')
  })
})

test('a monitor word older than the baseline still counts as rested, since the guard word may not have changed', () => {
  const s = makeSnapshot({ telemetry: {} }, 0)
  s.telemetry.dry_run_state = { ts: 200, value: 'monitor' }
  s.telemetry.relay1_on = { ts: 300, value: false }
  s.telemetry.pump_phase = { ts: 300, value: 'OFF' }
  expect(unlockProgress(s, 200)).toBe('rested_no_flow')
})

test('a relay-off and phase-OFF sample from before the command never ends a job as rested', () => {
  const s = makeSnapshot({ telemetry: {} }, 0)
  s.telemetry.flow_on = { ts: 100, value: false }
  s.telemetry.dry_run_state = { ts: 100, value: 'monitor' }
  s.telemetry.relay1_on = { ts: 250, value: false }
  s.telemetry.pump_phase = { ts: 250, value: 'OFF' }
  const baseline = baselineOf(s)
  expect(baseline).toBe(250)
  expect(unlockProgress(s, baseline)).toBe('waiting')
})
