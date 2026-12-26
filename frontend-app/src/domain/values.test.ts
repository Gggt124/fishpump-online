import type { TsValue } from '@/tb/live'
import { coolingMode, dryRunState, phaseOf } from './values'

const v = (value: unknown): TsValue => ({ ts: 1, value }) as TsValue

test.each(['monitor', 'wait', 'locked', 'disabled'] as const)('dryRunState reads the board word %s', (w) => {
  expect(dryRunState(v(w))).toBe(w)
})

test.each(['monitoring', 'waiting', '', 'MONITOR', 7, true])('dryRunState does not know %j', (w) => {
  expect(dryRunState(v(w))).toBeNull()
})

test('dryRunState of a missing value is null', () => {
  expect(dryRunState(undefined)).toBeNull()
})

test.each([['ON', 'on'], ['OFF', 'off'], ['IDLE', 'idle'], ['on', 'on'], ['Off', 'off'], ['idle', 'idle']] as const)(
  'phaseOf %s is %s',
  (w, out) => {
    expect(phaseOf(v(w))).toBe(out)
  },
)

test.each(['', 'RUN', 3, null])('phaseOf does not know %j', (w) => {
  expect(phaseOf(v(w))).toBeNull()
  expect(phaseOf(undefined)).toBeNull()
})

test.each(['auto', 'test', 'force_off'] as const)('coolingMode reads the board word %s', (w) => {
  expect(coolingMode(v(w))).toBe(w)
})

test.each(['test_on', 'AUTO', '', 4])('coolingMode does not know %j', (w) => {
  expect(coolingMode(v(w))).toBeNull()
})
