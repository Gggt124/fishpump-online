// Live values of one board over ThingsBoard's WebSocket (/api/ws, spec 7.1).
// One socket per subscribed board: latest telemetry, client attributes and
// the server attribute `active`.

export interface TsValue {
  ts: number
  value: unknown
}

export interface DeviceSnapshot {
  telemetry: Record<string, TsValue>
  client: Record<string, TsValue>
  server: Record<string, TsValue>
}

export interface VisibilitySource {
  hidden: () => boolean
  subscribe: (onChange: () => void) => () => void
}

export interface LiveDeps {
  token: () => Promise<string | null>
  socket: (url: string) => WebSocket
  url: string
  visibility?: VisibilitySource
}

const BACKOFF_MS = [1000, 2000, 5000, 10000, 30000]
const BG_CLOSE_MS = 60_000
const NUMBER = /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/

function defaultVisibility(): VisibilitySource | null {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return null
  return {
    hidden: () => document.visibilityState === 'hidden',
    subscribe: (onChange) => {
      document.addEventListener('visibilitychange', onChange)
      return () => document.removeEventListener('visibilitychange', onChange)
    },
  }
}

/** ThingsBoard sends every value as text. */
export function parseValue(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (NUMBER.test(raw)) return Number(raw)
  const first = raw.trimStart()[0]
  if (first === '{' || first === '[') {
    try {
      return JSON.parse(raw)
    } catch {
      return raw
    }
  }
  return raw
}

type Bucket = keyof DeviceSnapshot

export function emptySnapshot(): DeviceSnapshot {
  return { telemetry: {}, client: {}, server: {} }
}

export function subscribeDevice(
  deps: LiveDeps,
  deviceId: string,
  onSnapshot: (s: DeviceSnapshot) => void,
  onLink?: (up: boolean) => void,
): () => void {
  const buckets: Record<number, Bucket> = { 1: 'telemetry', 2: 'client', 3: 'server' }
  let snap = emptySnapshot()
  let ws: WebSocket | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let bgTimer: ReturnType<typeof setTimeout> | null = null
  let pausedInBg = false
  let attempt = 0
  let stopped = false
  let up = false

  const vis = deps.visibility ?? defaultVisibility()

  const setLink = (next: boolean) => {
    if (next === up) return
    up = next
    onLink?.(next)
  }

  const clearBgTimer = () => {
    if (bgTimer) clearTimeout(bgTimer)
    bgTimer = null
  }

  const closeSocket = () => {
    const sock = ws
    ws = null
    if (!sock) return
    // Close without triggering scheduleReconnect via pausedInBg/stopped flags
    sock.close()
    setLink(false)
  }

  const scheduleReconnect = () => {
    if (stopped || pausedInBg) return
    const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]
    attempt += 1
    timer = setTimeout(() => {
      timer = null
      void connect()
    }, delay)
  }

  const onFrame = (raw: string) => {
    let msg: { subscriptionId?: number; errorCode?: number; data?: Record<string, Array<[number, unknown]>> }
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    if (msg.errorCode || !msg.data || msg.subscriptionId === undefined) return
    const bucket = buckets[msg.subscriptionId]
    if (!bucket) return
    const next = { ...snap[bucket] }
    let changed = false
    for (const [key, rows] of Object.entries(msg.data)) {
      if (!Array.isArray(rows) || rows.length === 0) continue
      const [ts, value] = rows[0]
      if (typeof ts !== 'number') continue
      const old = next[key]
      if (old && old.ts > ts) continue
      next[key] = { ts, value: parseValue(value) }
      changed = true
    }
    attempt = 0
    setLink(true)
    if (!changed) return
    snap = { ...snap, [bucket]: next }
    onSnapshot(snap)
  }

  const connect = async () => {
    const token = await deps.token()
    if (stopped || pausedInBg) return
    if (!token) {
      // signed out or offline: try again later (an unsubscribe stops this)
      scheduleReconnect()
      return
    }
    const sock = deps.socket(deps.url)
    ws = sock
    sock.onopen = () => {
      sock.send(
        JSON.stringify({
          authCmd: { cmdId: 0, token },
          cmds: [
            { type: 'TIMESERIES', entityType: 'DEVICE', entityId: deviceId, scope: 'LATEST_TELEMETRY', cmdId: 1 },
            { type: 'ATTRIBUTES', entityType: 'DEVICE', entityId: deviceId, scope: 'CLIENT_SCOPE', cmdId: 2 },
            { type: 'ATTRIBUTES', entityType: 'DEVICE', entityId: deviceId, scope: 'SERVER_SCOPE', keys: 'active', cmdId: 3 },
          ],
        }),
      )
    }
    sock.onmessage = (ev) => onFrame(String(ev.data))
    sock.onclose = () => {
      if (ws === sock) ws = null
      setLink(false)
      scheduleReconnect()
    }
  }

  const onVisibility = () => {
    if (stopped || !vis) return
    if (vis.hidden()) {
      if (bgTimer !== null || pausedInBg) return
      bgTimer = setTimeout(() => {
        bgTimer = null
        if (stopped || !vis.hidden()) return
        pausedInBg = true
        if (timer) clearTimeout(timer)
        timer = null
        closeSocket()
      }, BG_CLOSE_MS)
      return
    }
    clearBgTimer()
    if (!pausedInBg) return
    pausedInBg = false
    if (!ws) {
      attempt = 0
      if (timer) clearTimeout(timer)
      timer = null
      void connect()
    }
  }

  const stopVis = vis?.subscribe(onVisibility)
  onVisibility()

  void connect()

  return () => {
    stopped = true
    stopVis?.()
    clearBgTimer()
    if (timer) clearTimeout(timer)
    timer = null
    const sock = ws
    ws = null
    sock?.close()
  }
}
