import { timingSafeEqual } from 'node:crypto'
import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import type { NotifyConfig } from './config.js'
import type { NotifyDb } from './db.js'
import type { OutboxEngine } from './outbox.js'
import type { ThingsBoardClient } from './tb.js'
import { handleTelegramUpdate, type TelegramUpdate } from './telegram.js'
import type { NotificationTransport } from './transport.js'
import type {
  AlarmEventPayload,
  NotifyMe,
  NotifyPrefs,
  NotifyPrefsPatch,
  PondNotifyOverrideInput,
  TelegramPauseReason,
} from './types.js'

const MAX_BODY_BYTES = 64 * 1024
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export interface NotifyServerDeps {
  config: NotifyConfig
  db: NotifyDb
  tb: ThingsBoardClient
  transport: NotificationTransport
  outbox: OutboxEngine
  nowFn?: () => number
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code)
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(payload)
}

function sendNoContent(res: ServerResponse): void {
  res.writeHead(204)
  res.end()
}

function secretMatch(expected: string, actual: string | string[] | undefined): boolean {
  if (!expected || typeof actual !== 'string') return false
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(actual, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function extractBearerJwt(req: IncomingMessage): string | null {
  const raw = req.headers.authorization ?? req.headers['x-authorization']
  if (typeof raw !== 'string') return null
  const m = /^Bearer\s+(.+)$/i.exec(raw.trim())
  return m ? m[1].trim() : null
}

async function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > MAX_BODY_BYTES) {
      throw new HttpError(413, 'payload_too_large')
    }
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) throw new HttpError(400, 'invalid_json')
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new HttpError(400, 'invalid_json')
    }
    return parsed as T
  } catch (err) {
    if (err instanceof HttpError) throw err
    throw new HttpError(400, 'invalid_json')
  }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

function validatePrefsPatch(raw: Record<string, unknown>, current: NotifyPrefs): NotifyPrefsPatch {
  const patch: NotifyPrefsPatch = {}

  if (raw.onlineEnabled !== undefined) {
    if (typeof raw.onlineEnabled !== 'boolean') throw new HttpError(400, 'invalid_prefs')
    patch.onlineEnabled = raw.onlineEnabled
  }

  if (raw.defaultPondEnabled !== undefined) {
    if (typeof raw.defaultPondEnabled !== 'boolean') throw new HttpError(400, 'invalid_prefs')
    patch.defaultPondEnabled = raw.defaultPondEnabled
  }

  if (raw.channels !== undefined) {
    if (!isPlainObject(raw.channels)) throw new HttpError(400, 'invalid_channels')
    const ch = raw.channels
    patch.channels = {}

    if (ch.telegram !== undefined) {
      if (!isPlainObject(ch.telegram)) throw new HttpError(400, 'invalid_channels')
      const tg = ch.telegram
      patch.channels.telegram = {}
      if (tg.enabled !== undefined) {
        if (typeof tg.enabled !== 'boolean') throw new HttpError(400, 'invalid_channels')
        patch.channels.telegram.enabled = tg.enabled
      }
      if (tg.levels !== undefined) {
        if (!isPlainObject(tg.levels)) throw new HttpError(400, 'invalid_levels')
        const lvl = tg.levels
        if (lvl.warning === true || lvl.info === true) {
          throw new HttpError(400, 'telegram_critical_only')
        }
        if (lvl.warning !== undefined && typeof lvl.warning !== 'boolean') {
          throw new HttpError(400, 'invalid_levels')
        }
        if (lvl.info !== undefined && typeof lvl.info !== 'boolean') {
          throw new HttpError(400, 'invalid_levels')
        }
        patch.channels.telegram.levels = {}
        if (lvl.critical !== undefined) {
          if (typeof lvl.critical !== 'boolean') throw new HttpError(400, 'invalid_levels')
          patch.channels.telegram.levels.critical = lvl.critical
        }
      }
    }

    if (ch.email !== undefined) {
      if (!isPlainObject(ch.email)) throw new HttpError(400, 'invalid_channels')
      const em = ch.email
      patch.channels.email = {}
      if (em.enabled !== undefined) {
        if (typeof em.enabled !== 'boolean') throw new HttpError(400, 'invalid_channels')
        patch.channels.email.enabled = em.enabled
      }
      if (em.levels !== undefined) {
        if (!isPlainObject(em.levels)) throw new HttpError(400, 'invalid_levels')
        const lvl = em.levels
        patch.channels.email.levels = {}
        for (const key of ['critical', 'warning', 'info'] as const) {
          if (lvl[key] !== undefined) {
            if (typeof lvl[key] !== 'boolean') throw new HttpError(400, 'invalid_levels')
            patch.channels.email.levels[key] = lvl[key]
          }
        }
      }
    }

    if (ch.webPush !== undefined) {
      if (!isPlainObject(ch.webPush)) throw new HttpError(400, 'invalid_channels')
      const wp = ch.webPush
      if (wp.enabled === true) throw new HttpError(400, 'webpush_unavailable')
      if (wp.enabled !== undefined && typeof wp.enabled !== 'boolean') {
        throw new HttpError(400, 'invalid_channels')
      }
      patch.channels.webPush = {}
      if (wp.enabled !== undefined) patch.channels.webPush.enabled = false
      if (wp.levels !== undefined) {
        if (!isPlainObject(wp.levels)) throw new HttpError(400, 'invalid_levels')
        const lvl = wp.levels
        patch.channels.webPush.levels = {}
        for (const key of ['critical', 'warning', 'info'] as const) {
          if (lvl[key] !== undefined) {
            if (typeof lvl[key] !== 'boolean') throw new HttpError(400, 'invalid_levels')
            patch.channels.webPush.levels[key] = lvl[key]
          }
        }
      }
    }
  }

  if (raw.quiet !== undefined) {
    if (!isPlainObject(raw.quiet)) {
      throw new HttpError(400, 'invalid_quiet_hours')
    }
    const q = raw.quiet
    patch.quiet = {}
    if (q.on !== undefined) {
      if (typeof q.on !== 'boolean') throw new HttpError(400, 'invalid_quiet_hours')
      patch.quiet.on = q.on
    }
    if (q.from !== undefined) {
      if (typeof q.from !== 'string' || !HHMM_RE.test(q.from)) {
        throw new HttpError(400, 'invalid_quiet_hours')
      }
      patch.quiet.from = q.from
    }
    if (q.to !== undefined) {
      if (typeof q.to !== 'string' || !HHMM_RE.test(q.to)) {
        throw new HttpError(400, 'invalid_quiet_hours')
      }
      patch.quiet.to = q.to
    }
    if (q.includeCritical !== undefined) {
      if (typeof q.includeCritical !== 'boolean') throw new HttpError(400, 'invalid_quiet_hours')
      patch.quiet.includeCritical = q.includeCritical
    }
    const nextFrom = patch.quiet.from ?? current.quiet.from
    const nextTo = patch.quiet.to ?? current.quiet.to
    if (nextFrom === nextTo) {
      throw new HttpError(400, 'invalid_quiet_hours')
    }
  }

  if (raw.ruleOwners !== undefined) {
    if (!isPlainObject(raw.ruleOwners)) throw new HttpError(400, 'invalid_rule_owners')
    const ro = raw.ruleOwners
    patch.ruleOwners = {}
    for (const key of ['system', 'shop', 'range', 'customer'] as const) {
      if (ro[key] !== undefined) {
        if (typeof ro[key] !== 'boolean') throw new HttpError(400, 'invalid_rule_owners')
        patch.ruleOwners[key] = ro[key]
      }
    }
  }

  return patch
}

function validatePondPrefInput(raw: Record<string, unknown>): PondNotifyOverrideInput {
  if (typeof raw.enabled !== 'boolean') throw new HttpError(400, 'invalid_pond_prefs')
  if (!isPlainObject(raw.levels) || !isPlainObject(raw.ruleOwners)) {
    throw new HttpError(400, 'invalid_pond_prefs')
  }
  const lvl = raw.levels
  const ro = raw.ruleOwners
  if (
    typeof lvl.critical !== 'boolean' ||
    typeof lvl.warning !== 'boolean' ||
    typeof lvl.info !== 'boolean' ||
    typeof ro.system !== 'boolean' ||
    typeof ro.shop !== 'boolean' ||
    typeof ro.range !== 'boolean' ||
    typeof ro.customer !== 'boolean'
  ) {
    throw new HttpError(400, 'invalid_pond_prefs')
  }
  return {
    enabled: raw.enabled,
    levels: { critical: lvl.critical, warning: lvl.warning, info: lvl.info },
    ruleOwners: { system: ro.system, shop: ro.shop, range: ro.range, customer: ro.customer },
  }
}

function buildNotifyMe(db: NotifyDb, config: NotifyConfig, userId: string, email: string): NotifyMe {
  const prefs = db.getOrCreatePrefs(userId)
  return {
    ...prefs,
    telegram: db.getTelegramStatus(userId),
    email,
    channelStatus: { email: config.emailMode, webPush: 'pending_https' },
  }
}

export function createNotifyServer(deps: NotifyServerDeps): http.Server {
  const { config, db, tb, transport, outbox } = deps
  const nowFn = deps.nowFn ?? Date.now
  const eventsReceived = { created: 0, cleared: 0, acked: 0 }

  const requireAuth = async (req: IncomingMessage) => {
    const jwt = extractBearerJwt(req)
    if (!jwt) throw new HttpError(401, 'unauthorized')
    const user = await tb.verifyUser(jwt)
    if (!user) throw new HttpError(401, 'unauthorized')
    return { jwt, user }
  }

  const requireDeviceAccess = async (jwt: string, deviceId: string) => {
    const ok = await tb.canAccessDevice(jwt, deviceId)
    if (!ok) throw new HttpError(403, 'forbidden')
  }

  const requireStaff = (role: string) => {
    if (role !== 'owner' && role !== 'technician') {
      throw new HttpError(403, 'forbidden')
    }
  }

  const handleRequest = async (req: IncomingMessage, res: ServerResponse) => {
    const method = (req.method || 'GET').toUpperCase()
    const url = new URL(req.url || '/', 'http://localhost')
    const path = url.pathname

    if (method === 'GET' && path === '/health') {
      sendJson(res, 200, {
        ok: true,
        mode: { telegram: config.tgMode, email: config.emailMode },
        queuePending: db.countPendingOutbox(),
        dryRunCount: transport.getDryRunCount(),
        lastDeliveryAt: db.getLastDeliveryAt(),
        eventsReceived: { ...eventsReceived },
      })
      return
    }

    if (method === 'POST' && path === '/events/alarm') {
      if (!secretMatch(config.notifySecret, req.headers['x-fp-secret'])) {
        throw new HttpError(403, 'forbidden')
      }
      const body = await readJsonBody<Partial<AlarmEventPayload>>(req)
      if (
        typeof body.device !== 'string' ||
        !body.device ||
        typeof body.alarm_id !== 'string' ||
        !body.alarm_id ||
        (body.status !== 'created' && body.status !== 'cleared' && body.status !== 'acked')
      ) {
        throw new HttpError(400, 'invalid_alarm_event')
      }
      const event: AlarmEventPayload = {
        device: body.device,
        device_name: typeof body.device_name === 'string' ? body.device_name : undefined,
        alarm_id: body.alarm_id,
        rule_id: typeof body.rule_id === 'number' && Number.isFinite(body.rule_id) ? body.rule_id : null,
        severity: typeof body.severity === 'string' ? body.severity : 'WARNING',
        status: body.status,
        title: typeof body.title === 'string' ? body.title : undefined,
        value: typeof body.value === 'string' || typeof body.value === 'number' ? body.value : null,
        ack_by: typeof body.ack_by === 'string' ? body.ack_by : null,
        ts: typeof body.ts === 'number' && Number.isFinite(body.ts) ? body.ts : nowFn(),
      }
      const { enqueued } = await outbox.handleAlarmEvent(event)
      eventsReceived[event.status] += 1
      await outbox.flushOnce()
      console.log(`[fp-notify] event status=${event.status} alarm=${event.alarm_id} enqueued=${enqueued}`)
      sendJson(res, 200, { ok: true, enqueued })
      return
    }

    if (method === 'POST' && path === '/tg/webhook') {
      if (!secretMatch(config.tgWebhookSecret, req.headers['x-telegram-bot-api-secret-token'])) {
        throw new HttpError(403, 'forbidden')
      }
      const update = await readJsonBody<TelegramUpdate>(req)
      if (typeof update.update_id !== 'number') {
        throw new HttpError(400, 'invalid_update')
      }
      const result = await handleTelegramUpdate(db, transport, update, nowFn)
      sendJson(res, 200, { ok: true, ...result })
      return
    }

    if (method === 'GET' && path === '/me/notify') {
      const { user } = await requireAuth(req)
      sendJson(res, 200, buildNotifyMe(db, config, user.id, user.email))
      return
    }

    if (method === 'PUT' && path === '/me/notify') {
      const { user } = await requireAuth(req)
      const body = await readJsonBody<Record<string, unknown>>(req)
      const current = db.getOrCreatePrefs(user.id, nowFn())
      const patch = validatePrefsPatch(body, current)
      db.savePrefs(user.id, patch, nowFn())
      sendJson(res, 200, buildNotifyMe(db, config, user.id, user.email))
      return
    }

    if (method === 'GET' && path === '/me/ponds/notify') {
      const { user } = await requireAuth(req)
      requireStaff(user.role)
      sendJson(res, 200, db.listPondPrefs(user.id))
      return
    }

    const pondPrefMatch = /^\/me\/ponds\/([^/]+)\/notify$/.exec(path)
    if (pondPrefMatch && (method === 'PUT' || method === 'DELETE')) {
      const { jwt, user } = await requireAuth(req)
      requireStaff(user.role)
      const deviceId = decodeURIComponent(pondPrefMatch[1])
      if (!deviceId) throw new HttpError(400, 'invalid_device')
      await requireDeviceAccess(jwt, deviceId)
      if (method === 'PUT') {
        const body = await readJsonBody<Record<string, unknown>>(req)
        const input = validatePondPrefInput(body)
        sendJson(res, 200, db.savePondPref(user.id, deviceId, input, nowFn()))
      } else {
        db.deletePondPref(user.id, deviceId)
        sendNoContent(res)
      }
      return
    }

    if (method === 'POST' && path === '/me/telegram/link') {
      const { user } = await requireAuth(req)
      const { code, expiresAt } = db.createLinkCode(user.id, nowFn())
      sendJson(res, 200, {
        url: `https://t.me/${config.tgBotUsername}?start=${code}`,
        expiresAt,
      })
      return
    }

    if (method === 'GET' && path === '/me/telegram') {
      const { user } = await requireAuth(req)
      sendJson(res, 200, db.getTelegramStatus(user.id))
      return
    }

    if (method === 'POST' && path === '/me/telegram/test') {
      const { user } = await requireAuth(req)
      const link = db.getTelegramLink(user.id)
      if (!link || link.state === 'none') {
        sendJson(res, 200, { ok: false, error: 'not_linked' })
        return
      }
      if (link.state === 'broken') {
        sendJson(res, 200, { ok: false, error: 'blocked' })
        return
      }
      const sent = await transport.sendTelegram({
        chatId: link.chatId,
        text: 'ทดสอบการแจ้งเตือนจาก Fishpump ✓',
        disableNotification: false,
      })
      if (sent.ok) {
        const prefs = db.getOrCreatePrefs(user.id)
        const pauseReason: TelegramPauseReason | undefined = !prefs.onlineEnabled
          ? 'online_off'
          : !prefs.channels.telegram.enabled
            ? 'channel_off'
            : !prefs.channels.telegram.levels.critical
              ? 'critical_off'
              : undefined
        sendJson(res, 200, pauseReason ? { ok: true, deliveryPaused: true, pauseReason } : { ok: true })
        return
      }
      if (sent.blocked) {
        db.markTelegramBroken(user.id, nowFn())
        sendJson(res, 200, { ok: false, error: 'blocked' })
        return
      }
      sendJson(res, 200, { ok: false, error: sent.error })
      return
    }

    if (method === 'DELETE' && path === '/me/telegram') {
      const { user } = await requireAuth(req)
      db.unlinkTelegram(user.id)
      sendNoContent(res)
      return
    }

    if (method === 'GET' && path === '/me/mutes') {
      const { user } = await requireAuth(req)
      sendJson(res, 200, db.listMutes(user.id))
      return
    }

    const muteMatch = /^\/me\/mutes\/([^/]+)\/(\d+)$/.exec(path)
    if (muteMatch && (method === 'PUT' || method === 'DELETE')) {
      const { jwt, user } = await requireAuth(req)
      const deviceId = decodeURIComponent(muteMatch[1])
      const ruleId = Number(muteMatch[2])
      if (!deviceId || !Number.isSafeInteger(ruleId)) {
        throw new HttpError(400, 'invalid_mute_target')
      }
      await requireDeviceAccess(jwt, deviceId)
      if (method === 'PUT') {
        db.setMute(user.id, deviceId, ruleId)
      } else {
        db.removeMute(user.id, deviceId, ruleId)
      }
      sendNoContent(res)
      return
    }

    const peopleMatch = /^\/ponds\/([^/]+)\/people$/.exec(path)
    if (method === 'GET' && peopleMatch) {
      const { jwt } = await requireAuth(req)
      const deviceId = decodeURIComponent(peopleMatch[1])
      if (!deviceId) throw new HttpError(400, 'invalid_device')
      await requireDeviceAccess(jwt, deviceId)
      const people = await tb.listPondPeople(deviceId)
      const tgStates = db.getTelegramStates(people.map((p) => p.id))
      const roleFallback = (role: string) =>
        role === 'owner' ? 'เจ้าของร้าน' : role === 'technician' ? 'ช่าง' : 'ลูกค้า'
      sendJson(
        res,
        200,
        people.map((p) => {
          const fullName = [p.firstName, p.lastName].filter(Boolean).join(' ').trim()
          const safeName = fullName || (p.name && !p.name.includes('@') ? p.name : roleFallback(p.role))
          return {
            id: p.id,
            name: safeName,
            role: p.role,
            telegram: tgStates.get(p.id) ?? 'none',
          }
        }),
      )
      return
    }

    throw new HttpError(404, 'not_found')
  }

  return http.createServer((req, res) => {
    void handleRequest(req, res).catch((err) => {
      if (res.headersSent) return
      if (err instanceof HttpError) {
        sendJson(res, err.status, { error: err.code })
        return
      }
      console.error('[fp-notify] unhandled error:', err)
      sendJson(res, 500, { error: 'internal_error' })
    })
  })
}
