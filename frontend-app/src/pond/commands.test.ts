import { makeSnapshot } from '@/test/fakeTb'
import { baselineOf, findDryRunAlarmId, replayFlow, sawPumpOn, stopRequest, unlockProgress } from './commands'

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
    expect(unlockProgress(rest(), 200, true)).toBe('rested_no_flow')
  })

  test('a lowercase phase word counts the same', () => {
    expect(unlockProgress(rest({ pump_phase: 'off' }), 200, true)).toBe('rested_no_flow')
  })

  test('flow wins over rest', () => {
    expect(unlockProgress(rest({ flow_on: true }), 200, true)).toBe('flowing')
  })

  test('a trip wins over rest', () => {
    expect(unlockProgress(rest({ dry_run_state: 'wait' }), 200, true)).toBe('stopped_again')
  })

  test('a relay-off sample older than the baseline stays waiting', () => {
    const s = rest()
    s.telemetry.relay1_on = { ts: 150, value: false }
    expect(unlockProgress(s, 200, true)).toBe('waiting')
  })

  test('a phase sample older than the baseline stays waiting', () => {
    const s = rest()
    s.telemetry.pump_phase = { ts: 150, value: 'OFF' }
    expect(unlockProgress(s, 200, true)).toBe('waiting')
  })

  test('the relay still on is not a rest', () => {
    expect(unlockProgress(rest({ relay1_on: true, pump_phase: 'ON' }), 200, true)).toBe('waiting')
  })
})

test('a monitor word older than the baseline still counts as rested, since the guard word may not have changed', () => {
  const s = makeSnapshot({ telemetry: {} }, 0)
  s.telemetry.dry_run_state = { ts: 200, value: 'monitor' }
  s.telemetry.relay1_on = { ts: 300, value: false }
  s.telemetry.pump_phase = { ts: 300, value: 'OFF' }
  expect(unlockProgress(s, 200, true)).toBe('rested_no_flow')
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

describe('a rest only counts after the pump was seen on', () => {
  const sample = (over: Record<string, [number, unknown]>) => {
    const s = makeSnapshot({ telemetry: {} }, 0)
    for (const [k, [ts, value]] of Object.entries(over)) s.telemetry[k] = { ts, value } as never
    return s
  }
  const restOnly = sample({ relay1_on: [300, false], pump_phase: [300, 'OFF'], dry_run_state: [300, 'monitor'] })

  test('rest samples newer than the baseline with no ON seen stay waiting', () => {
    expect(unlockProgress(restOnly, 200, false)).toBe('waiting')
    expect(unlockProgress(restOnly, 200)).toBe('waiting')
  })

  test('ON seen, then OFF, is rested_no_flow', () => {
    expect(sawPumpOn(sample({ relay1_on: [250, true], pump_phase: [250, 'ON'] }), 200)).toBe(true)
    expect(unlockProgress(restOnly, 200, true)).toBe('rested_no_flow')
  })

  test('the phase word alone counts as ON, in any case, and the relay alone counts too', () => {
    expect(sawPumpOn(sample({ pump_phase: [250, 'on'] }), 200)).toBe(true)
    expect(sawPumpOn(sample({ relay1_on: [250, true] }), 200)).toBe(true)
  })

  test('an ON older than the baseline is not seen', () => {
    expect(sawPumpOn(sample({ relay1_on: [150, true], pump_phase: [150, 'ON'] }), 200)).toBe(false)
    expect(sawPumpOn(sample({ pump_phase: [250, 'OFF'], relay1_on: [250, false] }), 200)).toBe(false)
  })

  test('relay and phase times that differ and arrive out of order still settle only when both are off and newer', () => {
    const phaseFirst = sample({ pump_phase: [320, 'OFF'], relay1_on: [250, true], dry_run_state: [300, 'monitor'] })
    expect(unlockProgress(phaseFirst, 200, true)).toBe('waiting')
    const relayLater = sample({ pump_phase: [320, 'OFF'], relay1_on: [330, false], dry_run_state: [300, 'monitor'] })
    expect(unlockProgress(relayLater, 200, true)).toBe('rested_no_flow')
  })

  test('a board with protection off also rests without flow', () => {
    const s = sample({ relay1_on: [300, false], pump_phase: [300, 'OFF'], dry_run_state: [300, 'disabled'] })
    expect(unlockProgress(s, 200, true)).toBe('rested_no_flow')
  })
})

describe('replayFlow judges a start from stored history, in time order, as a watched page would have', () => {
  const B = 1_000
  const at = (ts: number, value: unknown) => ({ ts, value })
  test('ON, flow, then a rest: flowing', () => {
    expect(replayFlow({
      relay1_on: [at(500, false), at(2_000, true), at(9_000, false)],
      pump_phase: [at(500, 'IDLE'), at(2_000, 'ON'), at(9_000, 'OFF')],
      dry_run_state: [at(500, 'monitor')],
      flow_on: [at(500, false), at(5_000, true), at(9_000, false)],
    }, B)).toEqual({ outcome: 'flowing', sawOn: true })
  })
  test('flow, then a trip much later: flowing', () => {
    expect(replayFlow({ relay1_on: [at(2_000, true)], flow_on: [at(3_000, true), at(90_000, false)], dry_run_state: [at(90_000, 'wait')] }, B).outcome).toBe('flowing')
  })
  test('ON with no flow, then a trip: stopped_again', () => {
    expect(replayFlow({ relay1_on: [at(2_000, true), at(30_000, false)], flow_on: [at(2_000, false)], dry_run_state: [at(500, 'monitor'), at(30_000, 'wait')] }, B))
      .toEqual({ outcome: 'stopped_again', sawOn: true })
  })
  test('ON, then a rest with no flow and no trip: rested_no_flow (the guard word from before the start counts)', () => {
    expect(replayFlow({
      relay1_on: [at(2_000, true), at(9_000, false)], pump_phase: [at(2_000, 'ON'), at(9_000, 'OFF')],
      dry_run_state: [at(500, 'monitor')], flow_on: [at(2_000, false)],
    }, B).outcome).toBe('rested_no_flow')
  })
  test('values from before the baseline alone decide nothing', () => {
    expect(replayFlow({ relay1_on: [at(500, true)], flow_on: [at(500, true)], dry_run_state: [at(500, 'wait')] }, B)).toEqual({ outcome: 'waiting', sawOn: false })
  })
  test('ON alone after the baseline is waiting, seen on', () => {
    expect(replayFlow({ relay1_on: [at(2_000, true)] }, B)).toEqual({ outcome: 'waiting', sawOn: true })
  })
  test('points out of order are put in time order first', () => {
    expect(replayFlow({ flow_on: [at(90_000, true)], dry_run_state: [at(30_000, 'wait')], relay1_on: [at(2_000, true)] }, B).outcome).toBe('stopped_again')
  })
  test('points after until are ignored', () => {
    expect(replayFlow({ relay1_on: [at(2_000, true)], flow_on: [at(100_000, true)] }, B, 60_000)).toEqual({ outcome: 'waiting', sawOn: true })
  })
})
