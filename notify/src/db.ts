import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type {
  AlarmEventStatus,
  DeliveryChannel,
  NotifyMute,
  NotifyPrefs,
  NotifyPrefsPatch,
  NotifyQuiet,
  OutboxRecord,
  PondNotifyOverride,
  PondNotifyOverrideInput,
  RuleOwners,
  SeverityLevels,
  TelegramLinkRecord,
  TelegramState,
  TelegramStatus,
} from './types.js'

const ALPHANUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const CODE_LEN = 16
const LINK_TTL_MS = 10 * 60_000
const OUTBOX_RETENTION_MS = 90 * 86_400_000

export interface EnqueueOutboxInput {
  alarmId: string
  deviceId: string
  ruleId: number | null
  userId: string
  channel: DeliveryChannel
  status: AlarmEventStatus
  severity: string
  payload: string
  nextAt: number
}

export interface CreatedReceipt {
  userId: string
  tgMessageId: string | null
  payload: string
}

export type ConsumeLinkResult =
  | { ok: true; userId: string }
  | { ok: false; reason: 'not_found' | 'expired' | 'used' }

export function defaultNotifyPrefs(quiet?: Partial<NotifyQuiet>): NotifyPrefs {
  return {
    onlineEnabled: true,
    defaultPondEnabled: true,
    channels: {
      telegram: { enabled: true, levels: { critical: true, warning: false, info: false } },
      email: { enabled: true, levels: { critical: true, warning: false, info: false } },
      webPush: { enabled: false, levels: { critical: true, warning: false, info: false }, available: false },
    },
    quiet: {
      on: quiet?.on ?? false,
      from: quiet?.from ?? '22:00',
      to: quiet?.to ?? '07:00',
      includeCritical: quiet?.includeCritical ?? false,
    },
    ruleOwners: { system: true, shop: true, range: false, customer: false },
  }
}

const boolOr = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)
const strOr = (v: unknown, fallback: string): string => (typeof v === 'string' && v ? v : fallback)

function normalizePrefs(raw: unknown, legacyQuiet?: Partial<NotifyQuiet>): NotifyPrefs {
  const base = defaultNotifyPrefs(legacyQuiet)
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  const ch = (r.channels && typeof r.channels === 'object' ? r.channels : {}) as Record<string, unknown>
  const tg = (ch.telegram && typeof ch.telegram === 'object' ? ch.telegram : {}) as Record<string, unknown>
  const tgLvl = (tg.levels && typeof tg.levels === 'object' ? tg.levels : {}) as Record<string, unknown>
  const em = (ch.email && typeof ch.email === 'object' ? ch.email : {}) as Record<string, unknown>
  const emLvl = (em.levels && typeof em.levels === 'object' ? em.levels : {}) as Record<string, unknown>
  const wp = (ch.webPush && typeof ch.webPush === 'object' ? ch.webPush : {}) as Record<string, unknown>
  const wpLvl = (wp.levels && typeof wp.levels === 'object' ? wp.levels : {}) as Record<string, unknown>
  const q = (r.quiet && typeof r.quiet === 'object' ? r.quiet : {}) as Record<string, unknown>
  const ro = (r.ruleOwners && typeof r.ruleOwners === 'object' ? r.ruleOwners : {}) as Record<string, unknown>

  return {
    onlineEnabled: boolOr(r.onlineEnabled, base.onlineEnabled),
    defaultPondEnabled: boolOr(r.defaultPondEnabled, base.defaultPondEnabled),
    channels: {
      telegram: {
        enabled: boolOr(tg.enabled, base.channels.telegram.enabled),
        levels: { critical: boolOr(tgLvl.critical, base.channels.telegram.levels.critical), warning: false, info: false },
      },
      email: {
        enabled: boolOr(em.enabled, base.channels.email.enabled),
        levels: {
          critical: boolOr(emLvl.critical, base.channels.email.levels.critical),
          warning: boolOr(emLvl.warning, base.channels.email.levels.warning),
          info: boolOr(emLvl.info, base.channels.email.levels.info),
        },
      },
      webPush: {
        enabled: false,
        levels: {
          critical: boolOr(wpLvl.critical, base.channels.webPush.levels.critical),
          warning: boolOr(wpLvl.warning, base.channels.webPush.levels.warning),
          info: boolOr(wpLvl.info, base.channels.webPush.levels.info),
        },
        available: false,
      },
    },
    quiet: {
      on: boolOr(q.on, base.quiet.on),
      from: strOr(q.from, base.quiet.from),
      to: strOr(q.to, base.quiet.to),
      includeCritical: boolOr(q.includeCritical, base.quiet.includeCritical),
    },
    ruleOwners: {
      system: boolOr(ro.system, base.ruleOwners.system),
      shop: boolOr(ro.shop, base.ruleOwners.shop),
      range: boolOr(ro.range, base.ruleOwners.range),
      customer: boolOr(ro.customer, base.ruleOwners.customer),
    },
  }
}

function parseJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function parseLevels(raw: string): SeverityLevels {
  const obj = parseJsonObject(raw)
  return {
    critical: boolOr(obj.critical, true),
    warning: boolOr(obj.warning, false),
    info: boolOr(obj.info, false),
  }
}

function parseRuleOwners(raw: string): RuleOwners {
  const obj = parseJsonObject(raw)
  return {
    system: boolOr(obj.system, true),
    shop: boolOr(obj.shop, true),
    range: boolOr(obj.range, false),
    customer: boolOr(obj.customer, false),
  }
}

function generateLinkCode(): string {
  const bytes = randomBytes(CODE_LEN)
  let out = ''
  for (let i = 0; i < CODE_LEN; i++) {
    out += ALPHANUM[bytes[i] % ALPHANUM.length]
  }
  return out
}

export function makeDedupeKey(
  alarmId: string,
  status: AlarmEventStatus,
  userId: string,
  channel: DeliveryChannel,
): string {
  return `${alarmId}:${status}:${userId}:${channel}`
}

export class NotifyDb {
  private readonly db: DatabaseSync

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true })
    }
    this.db = new DatabaseSync(dbPath)
    this.db.exec('PRAGMA foreign_keys = ON;')
    this.db.exec('PRAGMA busy_timeout = 5000;')
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;')
    }
    this.initSchema()
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS telegram_links (
        user_id TEXT PRIMARY KEY,
        chat_id TEXT NOT NULL,
        username TEXT,
        state TEXT NOT NULL,
        linked_at INTEGER,
        broken_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS link_codes (
        code TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        used_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS prefs (
        user_id TEXT PRIMARY KEY,
        warning INTEGER NOT NULL,
        info INTEGER NOT NULL,
        quiet_on INTEGER NOT NULL,
        quiet_from TEXT NOT NULL,
        quiet_to TEXT NOT NULL,
        config_json TEXT,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pond_prefs (
        user_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        enabled INTEGER NOT NULL,
        levels_json TEXT NOT NULL,
        rule_owners_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, device_id)
      );

      CREATE TABLE IF NOT EXISTS mutes (
        user_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        rule_id INTEGER NOT NULL,
        PRIMARY KEY (user_id, device_id, rule_id)
      );

      CREATE TABLE IF NOT EXISTS outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dedupe_key TEXT NOT NULL UNIQUE,
        alarm_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        rule_id INTEGER,
        user_id TEXT NOT NULL,
        channel TEXT NOT NULL,
        status TEXT NOT NULL,
        severity TEXT NOT NULL,
        payload TEXT NOT NULL,
        tries INTEGER NOT NULL DEFAULT 0,
        next_at INTEGER NOT NULL,
        sent_at INTEGER,
        tg_message_id TEXT,
        error TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_outbox_due ON outbox(next_at)
        WHERE sent_at IS NULL AND next_at > 0;
      CREATE INDEX IF NOT EXISTS idx_outbox_alarm_created ON outbox(alarm_id, status, channel)
        WHERE sent_at IS NOT NULL;
    `)

    const prefsCols = this.db.prepare('PRAGMA table_info(prefs)').all() as Array<{ name: string }>
    if (!prefsCols.some((c) => c.name === 'config_json')) {
      this.db.exec('ALTER TABLE prefs ADD COLUMN config_json TEXT;')
    }
  }

  close(): void {
    this.db.close()
  }

  listTableNames(): string[] {
    const rows = this.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as Array<{ name: string }>
    return rows.map((r) => r.name)
  }

  getJournalMode(): string {
    const row = this.db.prepare('PRAGMA journal_mode;').get() as { journal_mode: string } | undefined
    return row?.journal_mode ?? ''
  }

  getOrCreatePrefs(userId: string, now = Date.now()): NotifyPrefs {
    const row = this.db
      .prepare('SELECT warning, info, quiet_on, quiet_from, quiet_to, config_json FROM prefs WHERE user_id = ?')
      .get(userId) as
      | {
          warning: number
          info: number
          quiet_on: number
          quiet_from: string
          quiet_to: string
          config_json: string | null
        }
      | undefined

    if (row) {
      const legacyQuiet: Partial<NotifyQuiet> = {
        on: Boolean(row.quiet_on),
        from: row.quiet_from,
        to: row.quiet_to,
      }
      if (row.config_json) {
        try {
          return normalizePrefs(JSON.parse(row.config_json), legacyQuiet)
        } catch {
          return defaultNotifyPrefs(legacyQuiet)
        }
      }
      return defaultNotifyPrefs(legacyQuiet)
    }

    const defaults = defaultNotifyPrefs()
    this.db
      .prepare(
        `INSERT OR IGNORE INTO prefs (user_id, warning, info, quiet_on, quiet_from, quiet_to, config_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(userId, 0, 0, 0, defaults.quiet.from, defaults.quiet.to, JSON.stringify(defaults), now)
    return defaults
  }

  savePrefs(userId: string, patch: NotifyPrefsPatch, now = Date.now()): NotifyPrefs {
    const current = this.getOrCreatePrefs(userId, now)
    const next: NotifyPrefs = {
      onlineEnabled: patch.onlineEnabled ?? current.onlineEnabled,
      defaultPondEnabled: patch.defaultPondEnabled ?? current.defaultPondEnabled,
      channels: {
        telegram: {
          enabled: patch.channels?.telegram?.enabled ?? current.channels.telegram.enabled,
          levels: {
            critical: patch.channels?.telegram?.levels?.critical ?? current.channels.telegram.levels.critical,
            warning: false,
            info: false,
          },
        },
        email: {
          enabled: patch.channels?.email?.enabled ?? current.channels.email.enabled,
          levels: {
            critical: patch.channels?.email?.levels?.critical ?? current.channels.email.levels.critical,
            warning: patch.channels?.email?.levels?.warning ?? current.channels.email.levels.warning,
            info: patch.channels?.email?.levels?.info ?? current.channels.email.levels.info,
          },
        },
        webPush: {
          enabled: false,
          levels: {
            critical: patch.channels?.webPush?.levels?.critical ?? current.channels.webPush.levels.critical,
            warning: patch.channels?.webPush?.levels?.warning ?? current.channels.webPush.levels.warning,
            info: patch.channels?.webPush?.levels?.info ?? current.channels.webPush.levels.info,
          },
          available: false,
        },
      },
      quiet: {
        on: patch.quiet?.on ?? current.quiet.on,
        from: patch.quiet?.from ?? current.quiet.from,
        to: patch.quiet?.to ?? current.quiet.to,
        includeCritical: patch.quiet?.includeCritical ?? current.quiet.includeCritical,
      },
      ruleOwners: {
        system: patch.ruleOwners?.system ?? current.ruleOwners.system,
        shop: patch.ruleOwners?.shop ?? current.ruleOwners.shop,
        range: patch.ruleOwners?.range ?? current.ruleOwners.range,
        customer: patch.ruleOwners?.customer ?? current.ruleOwners.customer,
      },
    }
    this.db
      .prepare(
        `INSERT INTO prefs (user_id, warning, info, quiet_on, quiet_from, quiet_to, config_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           warning = excluded.warning,
           info = excluded.info,
           quiet_on = excluded.quiet_on,
           quiet_from = excluded.quiet_from,
           quiet_to = excluded.quiet_to,
           config_json = excluded.config_json,
           updated_at = excluded.updated_at`,
      )
      .run(
        userId,
        next.channels.email.levels.warning ? 1 : 0,
        next.channels.email.levels.info ? 1 : 0,
        next.quiet.on ? 1 : 0,
        next.quiet.from,
        next.quiet.to,
        JSON.stringify(next),
        now,
      )
    return next
  }

  listPondPrefs(userId: string): PondNotifyOverride[] {
    const rows = this.db
      .prepare(
        `SELECT device_id, enabled, levels_json, rule_owners_json, updated_at
         FROM pond_prefs
         WHERE user_id = ?
         ORDER BY device_id`,
      )
      .all(userId) as Array<{
      device_id: string
      enabled: number
      levels_json: string
      rule_owners_json: string
      updated_at: number
    }>
    return rows.map((r) => ({
      deviceId: r.device_id,
      enabled: Boolean(r.enabled),
      levels: parseLevels(r.levels_json),
      ruleOwners: parseRuleOwners(r.rule_owners_json),
      updatedAt: r.updated_at,
    }))
  }

  getPondPref(userId: string, deviceId: string): PondNotifyOverride | null {
    const row = this.db
      .prepare(
        `SELECT device_id, enabled, levels_json, rule_owners_json, updated_at
         FROM pond_prefs
         WHERE user_id = ? AND device_id = ?`,
      )
      .get(userId, deviceId) as
      | {
          device_id: string
          enabled: number
          levels_json: string
          rule_owners_json: string
          updated_at: number
        }
      | undefined
    if (!row) return null
    return {
      deviceId: row.device_id,
      enabled: Boolean(row.enabled),
      levels: parseLevels(row.levels_json),
      ruleOwners: parseRuleOwners(row.rule_owners_json),
      updatedAt: row.updated_at,
    }
  }

  savePondPref(
    userId: string,
    deviceId: string,
    input: PondNotifyOverrideInput,
    now = Date.now(),
  ): PondNotifyOverride {
    const normalized: PondNotifyOverrideInput = {
      enabled: Boolean(input.enabled),
      levels: {
        critical: Boolean(input.levels.critical),
        warning: Boolean(input.levels.warning),
        info: Boolean(input.levels.info),
      },
      ruleOwners: {
        system: Boolean(input.ruleOwners.system),
        shop: Boolean(input.ruleOwners.shop),
        range: Boolean(input.ruleOwners.range),
        customer: Boolean(input.ruleOwners.customer),
      },
    }
    this.db
      .prepare(
        `INSERT INTO pond_prefs (user_id, device_id, enabled, levels_json, rule_owners_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, device_id) DO UPDATE SET
           enabled = excluded.enabled,
           levels_json = excluded.levels_json,
           rule_owners_json = excluded.rule_owners_json,
           updated_at = excluded.updated_at`,
      )
      .run(
        userId,
        deviceId,
        normalized.enabled ? 1 : 0,
        JSON.stringify(normalized.levels),
        JSON.stringify(normalized.ruleOwners),
        now,
      )
    return { deviceId, ...normalized, updatedAt: now }
  }

  deletePondPref(userId: string, deviceId: string): void {
    this.db.prepare('DELETE FROM pond_prefs WHERE user_id = ? AND device_id = ?').run(userId, deviceId)
  }

  createLinkCode(userId: string, now = Date.now()): { code: string; expiresAt: number } {
    const expiresAt = now + LINK_TTL_MS
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateLinkCode()
      const info = this.db
        .prepare('INSERT OR IGNORE INTO link_codes (code, user_id, expires_at, used_at) VALUES (?, ?, ?, NULL)')
        .run(code, userId, expiresAt)
      if (info.changes > 0) {
        return { code, expiresAt }
      }
    }
    throw new Error('Failed to generate unique link code')
  }

  consumeLinkCode(
    code: string,
    chatId: string,
    username: string | null,
    now = Date.now(),
  ): ConsumeLinkResult {
    const row = this.db
      .prepare('SELECT user_id, expires_at, used_at FROM link_codes WHERE code = ?')
      .get(code) as { user_id: string; expires_at: number; used_at: number | null } | undefined

    if (!row) return { ok: false, reason: 'not_found' }
    if (row.used_at !== null) return { ok: false, reason: 'used' }
    if (now > row.expires_at) return { ok: false, reason: 'expired' }

    const claimed = this.db
      .prepare('UPDATE link_codes SET used_at = ? WHERE code = ? AND used_at IS NULL')
      .run(now, code)
    if (claimed.changes === 0) return { ok: false, reason: 'used' }

    this.db
      .prepare(
        `INSERT INTO telegram_links (user_id, chat_id, username, state, linked_at, broken_at)
         VALUES (?, ?, ?, 'linked', ?, NULL)
         ON CONFLICT(user_id) DO UPDATE SET
           chat_id = excluded.chat_id,
           username = excluded.username,
           state = 'linked',
           linked_at = excluded.linked_at,
           broken_at = NULL`,
      )
      .run(row.user_id, chatId, username, now)

    return { ok: true, userId: row.user_id }
  }

  getTelegramLink(userId: string): TelegramLinkRecord | null {
    const row = this.db
      .prepare(
        'SELECT user_id, chat_id, username, state, linked_at, broken_at FROM telegram_links WHERE user_id = ?',
      )
      .get(userId) as
      | {
          user_id: string
          chat_id: string
          username: string | null
          state: TelegramState
          linked_at: number | null
          broken_at: number | null
        }
      | undefined
    if (!row) return null
    return {
      userId: row.user_id,
      chatId: row.chat_id,
      username: row.username,
      state: row.state,
      linkedAt: row.linked_at,
      brokenAt: row.broken_at,
    }
  }

  getTelegramStatus(userId: string): TelegramStatus {
    const link = this.getTelegramLink(userId)
    if (!link) return { state: 'none', username: null }
    return { state: link.state, username: link.username }
  }

  getTelegramStates(userIds: string[]): Map<string, TelegramState> {
    const result = new Map<string, TelegramState>()
    if (userIds.length === 0) return result
    const placeholders = userIds.map(() => '?').join(', ')
    const rows = this.db
      .prepare(`SELECT user_id, state FROM telegram_links WHERE user_id IN (${placeholders})`)
      .all(...userIds) as Array<{ user_id: string; state: TelegramState }>
    for (const row of rows) {
      result.set(row.user_id, row.state)
    }
    return result
  }

  markTelegramBroken(userId: string, now = Date.now()): void {
    this.db
      .prepare("UPDATE telegram_links SET state = 'broken', broken_at = ? WHERE user_id = ?")
      .run(now, userId)
  }

  unlinkTelegram(userId: string): void {
    this.db.prepare('DELETE FROM telegram_links WHERE user_id = ?').run(userId)
  }

  listMutes(userId: string): NotifyMute[] {
    const rows = this.db
      .prepare('SELECT device_id, rule_id FROM mutes WHERE user_id = ? ORDER BY device_id, rule_id')
      .all(userId) as Array<{ device_id: string; rule_id: number }>
    return rows.map((r) => ({ deviceId: r.device_id, ruleId: r.rule_id }))
  }

  isMuted(userId: string, deviceId: string, ruleId: number): boolean {
    const row = this.db
      .prepare('SELECT 1 AS found FROM mutes WHERE user_id = ? AND device_id = ? AND rule_id = ?')
      .get(userId, deviceId, ruleId) as { found: number } | undefined
    return Boolean(row)
  }

  setMute(userId: string, deviceId: string, ruleId: number): void {
    this.db
      .prepare('INSERT OR IGNORE INTO mutes (user_id, device_id, rule_id) VALUES (?, ?, ?)')
      .run(userId, deviceId, ruleId)
  }

  removeMute(userId: string, deviceId: string, ruleId: number): void {
    this.db
      .prepare('DELETE FROM mutes WHERE user_id = ? AND device_id = ? AND rule_id = ?')
      .run(userId, deviceId, ruleId)
  }

  enqueueOutbox(input: EnqueueOutboxInput): boolean {
    const dedupeKey = makeDedupeKey(input.alarmId, input.status, input.userId, input.channel)
    const info = this.db
      .prepare(
        `INSERT OR IGNORE INTO outbox
         (dedupe_key, alarm_id, device_id, rule_id, user_id, channel, status, severity, payload, tries, next_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      )
      .run(
        dedupeKey,
        input.alarmId,
        input.deviceId,
        input.ruleId,
        input.userId,
        input.channel,
        input.status,
        input.severity,
        input.payload,
        input.nextAt,
      )
    return info.changes > 0
  }

  hasAnyOutboxForAlarm(alarmId: string, status: AlarmEventStatus): boolean {
    const row = this.db
      .prepare('SELECT 1 AS found FROM outbox WHERE alarm_id = ? AND status = ? LIMIT 1')
      .get(alarmId, status) as { found: number } | undefined
    return Boolean(row)
  }

  listDueOutbox(now: number, limit = 25): OutboxRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, dedupe_key, alarm_id, device_id, rule_id, user_id, channel, status, severity,
                payload, tries, next_at, sent_at, tg_message_id, error
         FROM outbox
         WHERE sent_at IS NULL AND next_at > 0 AND next_at <= ?
         ORDER BY next_at ASC, id ASC
         LIMIT ?`,
      )
      .all(now, limit) as Array<{
      id: number
      dedupe_key: string
      alarm_id: string
      device_id: string
      rule_id: number | null
      user_id: string
      channel: DeliveryChannel
      status: AlarmEventStatus
      severity: string
      payload: string
      tries: number
      next_at: number
      sent_at: number | null
      tg_message_id: string | null
      error: string | null
    }>

    return rows.map((r) => ({
      id: r.id,
      dedupeKey: r.dedupe_key,
      alarmId: r.alarm_id,
      deviceId: r.device_id,
      ruleId: r.rule_id,
      userId: r.user_id,
      channel: r.channel,
      status: r.status,
      severity: r.severity,
      payload: r.payload,
      tries: r.tries,
      nextAt: r.next_at,
      sentAt: r.sent_at,
      tgMessageId: r.tg_message_id,
      error: r.error,
    }))
  }

  markOutboxSent(id: number, sentAt: number, tgMessageId: string | null): void {
    this.db
      .prepare('UPDATE outbox SET sent_at = ?, tg_message_id = ?, error = NULL WHERE id = ?')
      .run(sentAt, tgMessageId, id)
  }

  markOutboxFailed(id: number, nextAt: number, error: string, tries: number): void {
    this.db
      .prepare('UPDATE outbox SET tries = ?, next_at = ?, error = ? WHERE id = ?')
      .run(tries, nextAt, error, id)
  }

  countPendingOutbox(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM outbox WHERE sent_at IS NULL AND next_at > 0')
      .get() as { cnt: number }
    return row.cnt
  }

  getLastDeliveryAt(): number | null {
    const row = this.db
      .prepare('SELECT MAX(sent_at) AS latest FROM outbox WHERE sent_at IS NOT NULL')
      .get() as { latest: number | null }
    return row.latest ?? null
  }

  findCreatedTelegramReceipts(alarmId: string): CreatedReceipt[] {
    const rows = this.db
      .prepare(
        `SELECT user_id, tg_message_id, payload
         FROM outbox
         WHERE alarm_id = ? AND status = 'created' AND channel = 'telegram' AND sent_at IS NOT NULL`,
      )
      .all(alarmId) as Array<{ user_id: string; tg_message_id: string | null; payload: string }>
    return rows.map((r) => ({
      userId: r.user_id,
      tgMessageId: r.tg_message_id,
      payload: r.payload,
    }))
  }

  listPendingAckCreatedAlarms(
    sinceMs: number,
    clearedSinceMs = sinceMs,
  ): Array<{ alarmId: string; deviceId: string; severity: string }> {
    const rows = this.db
      .prepare(
        `SELECT DISTINCT o.alarm_id, o.device_id, o.severity
         FROM outbox o
         WHERE o.channel = 'telegram'
           AND o.status = 'created'
           AND o.sent_at IS NOT NULL
           AND o.sent_at >= ?
           AND o.tg_message_id IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM outbox o2
             WHERE o2.alarm_id = o.alarm_id
               AND o2.status = 'acked'
           )
           AND NOT EXISTS (
             SELECT 1 FROM outbox o3
             WHERE o3.alarm_id = o.alarm_id
               AND o3.status = 'cleared'
               AND o3.sent_at IS NOT NULL
               AND o3.sent_at < ?
           )
         LIMIT 50`,
      )
      .all(sinceMs, clearedSinceMs) as Array<{ alarm_id: string; device_id: string; severity: string }>
    return rows.map((r) => ({
      alarmId: r.alarm_id,
      deviceId: r.device_id,
      severity: r.severity,
    }))
  }

  cleanupOldRecords(now = Date.now()): { deletedLinkCodes: number; deletedOutbox: number } {
    const linkInfo = this.db
      .prepare('DELETE FROM link_codes WHERE expires_at <= ? OR (used_at IS NOT NULL AND used_at <= ?)')
      .run(now, now - 86_400_000)
    const outboxCutoff = now - OUTBOX_RETENTION_MS
    const outboxInfo = this.db
      .prepare('DELETE FROM outbox WHERE (sent_at IS NOT NULL AND sent_at < ?) OR (next_at < 0 AND (-next_at) < ?)')
      .run(outboxCutoff, outboxCutoff)
    return {
      deletedLinkCodes: Number(linkInfo.changes),
      deletedOutbox: Number(outboxInfo.changes),
    }
  }
}
