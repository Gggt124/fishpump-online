import { scanList, wifiFrom, wifiSwitchState } from './wifi'

const T = 1_000_000_000_000

test('wifiFrom reads the wifi attribute and drops what is not text', () => {
  expect(
    wifiFrom({ ssid: 'Home', ip: '192.168.1.34', auto: true, profiles: [{ ssid: 'Home', auto: true, connected: true }, { ssid: 'Other', connected: false }, { nope: 1 }] }),
  ).toEqual({ ssid: 'Home', ip: '192.168.1.34', auto: true, profiles: [{ ssid: 'Home', connected: true }, { ssid: 'Other', connected: false }] })
})

test('wifiFrom says nothing without an object, and an empty ssid is no network', () => {
  expect(wifiFrom(undefined)).toBeNull()
  expect(wifiFrom('x')).toBeNull()
  expect(wifiFrom({ ssid: '', ip: '' })).toEqual({ ssid: null, ip: null, auto: false, profiles: [] })
})

test('scanList keeps one row per name, strongest first, and drops empty names', () => {
  const reply = { ok: true, networks: [
    { ssid: 'B', rssi: -70 }, { ssid: '', rssi: -30 }, { ssid: 'A', rssi: -80 }, { ssid: 'B', rssi: -50 }, { rssi: -20 }, { ssid: 'C' },
  ] }
  expect(scanList(reply)).toEqual([{ ssid: 'B', rssi: -50 }, { ssid: 'A', rssi: -80 }, { ssid: 'C', rssi: null }])
  expect(scanList({ ok: true })).toEqual([])
})

test('joined when the board reports the new network after the request', () => {
  expect(wifiSwitchState('New', 'Old', T, T + 90_000, true, T + 80_000, 'New', T + 85_000)).toEqual({ phase: 'joined', target: 'New', previous: 'Old' })
})

test('a rollback is reported as not connected', () =>
  expect(wifiSwitchState('New', 'Old', T, T + 200_000, true, T + 190_000, 'Old', T + 195_000).phase).toBe('rolled_back'))

test('the old ssid from before the request is not a rollback', () =>
  expect(wifiSwitchState('New', 'Old', T, T + 20_000, true, T - 5_000, 'Old', T - 5_000).phase).toBe('restarting'))

test('the old ssid re-sent before the board came back is not a rollback', () =>
  expect(wifiSwitchState('New', 'Old', T, T + 20_000, false, T + 10_000, 'Old', T + 5_000).phase).toBe('restarting'))

test('the new ssid from before the request is not joined', () =>
  expect(wifiSwitchState('New', 'Old', T, T + 20_000, true, T - 5_000, 'New', T - 5_000).phase).toBe('restarting'))

test('no answer after five minutes is unknown, never joined', () => {
  expect(wifiSwitchState('New', 'Old', T, T + 300_001, false, T + 1_000, 'Old', T - 1_000).phase).toBe('unknown')
  expect(wifiSwitchState('New', 'Old', T, T + 299_000, false, T + 1_000, 'Old', T - 1_000).phase).toBe('restarting')
})

test('joined beats unknown when the board answers late', () =>
  expect(wifiSwitchState('New', 'Old', T, T + 400_000, true, T + 390_000, 'New', T + 395_000).phase).toBe('joined'))
