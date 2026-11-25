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
  expect(unlockProgress(snap(false, 300, 'monitoring', 300), 200)).toBe('waiting')
  expect(unlockProgress(snap(true, 150, 'monitoring', 150), 200)).toBe('waiting')
  expect(unlockProgress(snap(true, 300, 'monitoring', 250), 200)).toBe('flowing')
})

test('unlockProgress sees the guard stop the pump again', () => {
  expect(unlockProgress(snap(false, 300, 'waiting', 300), 200)).toBe('stopped_again')
  expect(unlockProgress(snap(false, 300, 'locked', 310), 200)).toBe('stopped_again')
  // the old locked state from before the unlock does not count
  expect(unlockProgress(snap(false, 100, 'locked', 200), 200)).toBe('waiting')
})
