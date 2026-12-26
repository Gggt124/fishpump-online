import { createSocketFactory } from '@/test/fakeSocket'
import { parseValue, subscribeDevice, type DeviceSnapshot, type VisibilitySource } from './live'

/** let pending promises (the token lookup) run */
const flush = () => new Promise((r) => setTimeout(r, 0))

function setup(
  token: () => Promise<string | null> = async () => 'J1',
  visibility?: VisibilitySource,
) {
  const f = createSocketFactory()
  const snaps: DeviceSnapshot[] = []
  const links: boolean[] = []
  const stop = subscribeDevice(
    { token, socket: f.socket, url: 'ws://app.test/api/ws', visibility },
    'd1',
    (s) => snaps.push(s),
    (up) => links.push(up),
  )
  return { f, snaps, links, stop }
}

function fakeVisibility(initialHidden = false) {
  let isHidden = initialHidden
  const listeners = new Set<() => void>()
  return {
    source: {
      hidden: () => isHidden,
      subscribe: (cb: () => void) => {
        listeners.add(cb)
        return () => { listeners.delete(cb) }
      },
    } satisfies VisibilitySource,
    setHidden(next: boolean) {
      isHidden = next
      for (const cb of [...listeners]) cb()
    },
    listenerCount: () => listeners.size,
  }
}

test('first frame authenticates and subscribes to latest telemetry, client and server attributes', async () => {
  const { f } = setup()
  await flush()
  f.last().open()
  const sent = JSON.parse(f.last().sent[0])
  expect(f.last().url).toBe('ws://app.test/api/ws')
  expect(sent.authCmd).toEqual({ cmdId: 0, token: 'J1' })
  expect(sent.cmds).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'TIMESERIES', entityType: 'DEVICE', entityId: 'd1', scope: 'LATEST_TELEMETRY' }),
    expect.objectContaining({ type: 'ATTRIBUTES', entityType: 'DEVICE', entityId: 'd1', scope: 'CLIENT_SCOPE' }),
    expect.objectContaining({ type: 'ATTRIBUTES', entityType: 'DEVICE', entityId: 'd1', scope: 'SERVER_SCOPE', keys: 'active' }),
  ]))
  expect(new Set(sent.cmds.map((c: { cmdId: number }) => c.cmdId)).size).toBe(3)
})

/** cmdId of the command with this scope in the first frame */
function cmdOf(sent: string, scope: string): number {
  return JSON.parse(sent).cmds.find((c: { scope: string }) => c.scope === scope).cmdId
}

test('updates merge into one snapshot with parsed values', async () => {
  const { f, snaps } = setup()
  await flush()
  const s = f.last()
  s.open()
  const tel = cmdOf(s.sent[0], 'LATEST_TELEMETRY')
  const srv = cmdOf(s.sent[0], 'SERVER_SCOPE')
  s.message({ subscriptionId: tel, errorCode: 0, data: { water_ph: [[1000, '7.6']], relay1_on: [[1000, 'true']] } })
  s.message({ subscriptionId: srv, errorCode: 0, data: { active: [[900, 'true']] } })
  const last = snaps.at(-1)!
  expect(last.telemetry.water_ph).toEqual({ ts: 1000, value: 7.6 })
  expect(last.telemetry.relay1_on).toEqual({ ts: 1000, value: true })
  expect(last.server.active).toEqual({ ts: 900, value: true })
  expect(last.client).toEqual({})
})

test('an older ts never replaces a newer value', async () => {
  const { f, snaps } = setup()
  await flush()
  const s = f.last()
  s.open()
  const tel = cmdOf(s.sent[0], 'LATEST_TELEMETRY')
  s.message({ subscriptionId: tel, data: { water_ph: [[2000, '7.6']] } })
  s.message({ subscriptionId: tel, data: { water_ph: [[1000, '6.1']] } })
  expect(snaps.at(-1)!.telemetry.water_ph).toEqual({ ts: 2000, value: 7.6 })
})

test('a JSON attribute value is parsed to an object', async () => {
  const { f, snaps } = setup()
  await flush()
  const s = f.last()
  s.open()
  const cli = cmdOf(s.sent[0], 'CLIENT_SCOPE')
  s.message({ subscriptionId: cli, data: { cfg_protection: [[5, '{"pump":{"prime_sec":15}}']] } })
  expect(snaps.at(-1)!.client.cfg_protection.value).toEqual({ pump: { prime_sec: 15 } })
})

test('an error frame changes nothing', async () => {
  const { f, snaps } = setup()
  await flush()
  const s = f.last()
  s.open()
  s.message({ subscriptionId: 1, errorCode: 2, errorMsg: 'no access', data: { water_ph: [[1, '7']] } })
  expect(snaps).toHaveLength(0)
})

test('parseValue keeps words and empty strings as text', () => {
  expect(parseValue('on')).toBe('on')
  expect(parseValue('')).toBe('')
  expect(parseValue('false')).toBe(false)
  expect(parseValue('-2.5')).toBe(-2.5)
  expect(parseValue('12abc')).toBe('12abc')
  expect(parseValue('[1,2]')).toEqual([1, 2])
  expect(parseValue('{bad')).toBe('{bad')
  expect(parseValue(3)).toBe(3)
})

test('reconnects after close with 1, 2, 5, 10, 30 s backoff and resubscribes', async () => {
  vi.useFakeTimers()
  try {
    const { f } = setup()
    await vi.advanceTimersByTimeAsync(0)
    f.last().open()
    const delays = [1000, 2000, 5000, 10000, 30000, 30000]
    for (const d of delays) {
      const before = f.sockets.length
      f.last().drop()
      await vi.advanceTimersByTimeAsync(d - 1)
      expect(f.sockets.length).toBe(before)
      await vi.advanceTimersByTimeAsync(1)
      expect(f.sockets.length).toBe(before + 1)
      f.last().open()
      expect(JSON.parse(f.last().sent[0]).cmds).toHaveLength(3)
    }
  } finally {
    vi.useRealTimers()
  }
})

test('the backoff starts again after a frame arrives', async () => {
  vi.useFakeTimers()
  try {
    const { f } = setup()
    await vi.advanceTimersByTimeAsync(0)
    f.last().open()
    f.last().drop()
    await vi.advanceTimersByTimeAsync(1000)
    f.last().open()
    f.last().drop()
    await vi.advanceTimersByTimeAsync(2000)
    const s = f.last()
    s.open()
    s.message({ subscriptionId: cmdOf(s.sent[0], 'LATEST_TELEMETRY'), data: { water_ph: [[1, '7']] } })
    const before = f.sockets.length
    s.drop()
    await vi.advanceTimersByTimeAsync(1000)
    expect(f.sockets.length).toBe(before + 1)
  } finally {
    vi.useRealTimers()
  }
})

test('unsubscribe closes the socket and stops reconnecting', async () => {
  vi.useFakeTimers()
  try {
    const { f, stop } = setup()
    await vi.advanceTimersByTimeAsync(0)
    f.last().open()
    stop()
    expect(f.last().closedByClient).toBe(true)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(f.sockets).toHaveLength(1)
  } finally {
    vi.useRealTimers()
  }
})

test('no token means no socket', async () => {
  const { f } = setup(async () => null)
  await flush()
  expect(f.sockets).toHaveLength(0)
})

test('onLink reports down on close and up after the first update', async () => {
  vi.useFakeTimers()
  try {
    const { f, links } = setup()
    await vi.advanceTimersByTimeAsync(0)
    const s = f.last()
    s.open()
    expect(links).toEqual([])
    s.message({ subscriptionId: cmdOf(s.sent[0], 'LATEST_TELEMETRY'), data: { water_ph: [[1, '7']] } })
    expect(links).toEqual([true])
    s.message({ subscriptionId: cmdOf(s.sent[0], 'LATEST_TELEMETRY'), data: { water_ph: [[2, '7']] } })
    expect(links).toEqual([true])
    s.drop()
    expect(links).toEqual([true, false])
  } finally {
    vi.useRealTimers()
  }
})

test('no token yet means a later try, not giving up', async () => {
  vi.useFakeTimers()
  try {
    let token: string | null = null
    const { f } = setup(async () => token)
    await vi.advanceTimersByTimeAsync(0)
    expect(f.sockets).toHaveLength(0)
    token = 'J1'
    await vi.advanceTimersByTimeAsync(1000)
    expect(f.sockets).toHaveLength(1)
  } finally {
    vi.useRealTimers()
  }
})

test('closes the socket after 60 s hidden and reconnects immediately when visible again', async () => {
  vi.useFakeTimers()
  try {
    const vis = fakeVisibility(false)
    const { f, links, stop } = setup(async () => 'J1', vis.source)
    await vi.advanceTimersByTimeAsync(0)
    const first = f.last()
    first.open()
    first.message({ subscriptionId: cmdOf(first.sent[0], 'LATEST_TELEMETRY'), data: { water_ph: [[1, '7']] } })
    expect(links).toEqual([true])

    // Hidden < 60s and visible again: stays open on the same socket
    vis.setHidden(true)
    await vi.advanceTimersByTimeAsync(59_999)
    expect(first.closedByClient).toBe(false)
    vis.setHidden(false)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(f.sockets).toHaveLength(1)
    expect(first.closedByClient).toBe(false)

    // Hidden >= 60s: closes socket and does not reconnect while hidden
    vis.setHidden(true)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(first.closedByClient).toBe(true)
    expect(links).toEqual([true, false])
    await vi.advanceTimersByTimeAsync(60_000)
    expect(f.sockets).toHaveLength(1)

    // Visible again: reconnects immediately
    vis.setHidden(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(f.sockets).toHaveLength(2)
    f.last().open()
    expect(JSON.parse(f.last().sent[0]).cmds).toHaveLength(3)

    // Unsubscribe cleans up visibility subscription
    stop()
    expect(vis.listenerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

test('does not connect while already hidden when 60 s elapses, then connects on visible', async () => {
  vi.useFakeTimers()
  try {
    const vis = fakeVisibility(true)
    const { f } = setup(async () => 'J1', vis.source)
    await vi.advanceTimersByTimeAsync(0)
    const first = f.last()
    first.open()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(first.closedByClient).toBe(true)
    vis.setHidden(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(f.sockets).toHaveLength(2)
  } finally {
    vi.useRealTimers()
  }
})
