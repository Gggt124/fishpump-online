import type { TbClient } from '@/tb/client'

export type TelegramState = 'none' | 'linked' | 'broken'

export interface TelegramStatus {
  state: TelegramState
  username: string | null
}

export interface NotifyMe {
  telegram: TelegramStatus
  email: string
  levels: { warning: boolean; info: boolean }
  quiet: { on: boolean; from: string; to: string }
}

export interface NotifyPrefsPatch {
  levels?: { warning?: boolean; info?: boolean }
  quiet?: { on?: boolean; from?: string; to?: string }
}

export interface TelegramLinkResult {
  url: string
  expiresAt?: number
}

export type TelegramTestResult = { ok: true } | { ok: false; error: string }

export interface NotifyMute {
  deviceId: string
  ruleId: number
}

export interface NotifyPerson {
  id: string
  name: string
  role: string
  telegram: TelegramState
}

export interface NotifyClient {
  me(): Promise<NotifyMe>
  savePrefs(patch: NotifyPrefsPatch): Promise<NotifyMe>
  linkTelegram(): Promise<TelegramLinkResult>
  telegram(): Promise<TelegramStatus>
  testTelegram(): Promise<TelegramTestResult>
  unlinkTelegram(): Promise<void>
  mutes(): Promise<NotifyMute[]>
  setMute(deviceId: string, ruleId: number, muted: boolean): Promise<void>
  people(deviceId: string): Promise<NotifyPerson[]>
}

export class NotifyError extends Error {
  readonly status: number
  readonly code?: string

  constructor(status: number, code?: string) {
    super(code ? `Notify request failed (${status}: ${code})` : `Notify request failed (${status})`)
    this.name = 'NotifyError'
    this.status = status
    this.code = code
  }
}

export class NotifyUnavailableError extends NotifyError {
  constructor(status = 503) {
    super(status, 'unavailable')
    this.name = 'NotifyUnavailableError'
  }
}

export function isNotifyUnavailable(err: unknown): boolean {
  return err instanceof NotifyUnavailableError
}

const NOTIFY_BASE = '/notify'

function parseJsonSafe(text: string): unknown {
  if (!text) return undefined
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

function normalizeMutes(raw: unknown): NotifyMute[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { mutes?: unknown }).mutes)
      ? (raw as { mutes: unknown[] }).mutes
      : null
  if (!list) return []
  const out: NotifyMute[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    const deviceId = typeof r.deviceId === 'string' ? r.deviceId : typeof r.device_id === 'string' ? r.device_id : ''
    const ruleId = typeof r.ruleId === 'number' ? r.ruleId : typeof r.rule_id === 'number' ? r.rule_id : Number.NaN
    if (deviceId && Number.isInteger(ruleId)) out.push({ deviceId, ruleId })
  }
  return out
}

function normalizePeople(raw: unknown): NotifyPerson[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { people?: unknown }).people)
      ? (raw as { people: unknown[] }).people
      : null
  if (!list) return []
  const out: NotifyPerson[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    const id = typeof r.id === 'string' ? r.id : ''
    if (!id) continue
    const tg = r.telegram === 'linked' || r.telegram === 'broken' ? r.telegram : 'none'
    out.push({
      id,
      name: typeof r.name === 'string' ? r.name : id,
      role: typeof r.role === 'string' ? r.role : 'customer',
      telegram: tg,
    })
  }
  return out
}

export interface NotifyClientDeps {
  token: () => Promise<string | null>
  fetch?: typeof fetch
}

export function createNotifyClient(deps: NotifyClientDeps): NotifyClient {
  const doFetch = deps.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init))

  async function sendOnce(path: string, init: RequestInit, jwt: string): Promise<Response> {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${jwt}`)
    if (init.body !== undefined && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    try {
      return await doFetch(`${NOTIFY_BASE}${path}`, { ...init, headers })
    } catch {
      throw new NotifyUnavailableError(503)
    }
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const jwt = await deps.token()
    if (!jwt) throw new NotifyError(401, 'unauthenticated')

    let res = await sendOnce(path, init, jwt)
    if (res.status === 401) {
      const freshJwt = await deps.token()
      if (!freshJwt) throw new NotifyError(401, 'unauthorized')
      res = await sendOnce(path, init, freshJwt)
    }

    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new NotifyUnavailableError(res.status)
    }

    const body = res.status === 204 ? undefined : parseJsonSafe(await res.text())
    if (!res.ok) {
      const code = body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string'
        ? (body as { error: string }).error
        : undefined
      throw new NotifyError(res.status, code)
    }
    return body as T
  }

  return {
    me: () => request<NotifyMe>('/me/notify'),
    savePrefs: (patch) => request<NotifyMe>('/me/notify', { method: 'PUT', body: JSON.stringify(patch) }),
    linkTelegram: () => request<TelegramLinkResult>('/me/telegram/link', { method: 'POST' }),
    telegram: () => request<TelegramStatus>('/me/telegram'),
    testTelegram: () => request<TelegramTestResult>('/me/telegram/test', { method: 'POST' }),
    unlinkTelegram: () => request<void>('/me/telegram', { method: 'DELETE' }),
    mutes: async () => normalizeMutes(await request<unknown>('/me/mutes')),
    setMute: (deviceId, ruleId, muted) =>
      request<void>(`/me/mutes/${encodeURIComponent(deviceId)}/${ruleId}`, { method: muted ? 'PUT' : 'DELETE' }),
    people: async (deviceId) => normalizePeople(await request<unknown>(`/ponds/${encodeURIComponent(deviceId)}/people`)),
  }
}

export function createBrowserNotifyClient(tb: Pick<TbClient, 'token'>): NotifyClient {
  return createNotifyClient({ token: () => tb.token() })
}
