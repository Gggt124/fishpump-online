import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type {
  AlarmEventStatus,
  DeliveryChannel,
  NotifyLevels,
  NotifyMute,
  NotifyPrefsPatch,
  NotifyQuiet,
  OutboxRecord,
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

export interface NotifyPrefs {
  levels: NotifyLevels
  quiet: NotifyQuiet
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
        updated_at INTEGER NOT NULL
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
      .prepare('SELECT warning, info, quiet_on, quiet_from, quiet_to FROM prefs WHERE user_id = ?')
      .get(userId) as
      | {
          warning: number
          info: number
          quiet_on: number
          quiet_from: string
          quiet_to: string
        }
      | undefined

    if (row) {
      return {
        levels: { warning: Boolean(row.warning), info: Boolean(row.info) },
        quiet: { on: Boolean(row.quiet_on), from: row.quiet_from, to: row.quiet_to },
      }
    }

    const defaults: NotifyPrefs = {
      levels: { warning: true, info: false },
      quiet: { on: false, from: '22:00', to: '07:00' },
    }
    this.db
      .prepare(
        `INSERT OR IGNORE INTO prefs (user_id, warning, info, quiet_on, quiet_from, quiet_to, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(userId, 1, 0, 0, defaults.quiet.from, defaults.quiet.to, now)
    return defaults
  }

  savePrefs(userId: string, patch: NotifyPrefsPatch, now = Date.now()): NotifyPrefs {
    const current = this.getOrCreatePrefs(userId, now)
    const next: NotifyPrefs = {
      levels: {
        warning: patch.levels?.warning ?? current.levels.warning,
        info: patch.levels?.info ?? current.levels.info,
      },
      quiet: {
        on: patch.quiet?.on ?? current.quiet.on,
        from: patch.quiet?.from ?? current.quiet.from,
        to: patch.quiet?.to ?? current.quiet.to,
      },
    }
    this.db
      .prepare(
        `INSERT INTO prefs (user_id, warning, info, quiet_on, quiet_from, quiet_to, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           warning = excluded.warning,
           info = excluded.info,
           quiet_on = excluded.quiet_on,
           quiet_from = excluded.quiet_from,
           quiet_to = excluded.quiet_to,
           updated_at = excluded.updated_at`,
      )
      .run(
        userId,
        next.levels.warning ? 1 : 0,
        next.levels.info ? 1 : 0,
        next.quiet.on ? 1 : 0,
        next.quiet.from,
        next.quiet.to,
        now,
      )
    return next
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

  listPendingAckCreatedAlarms(sinceMs: number): Array<{ alarmId: string; deviceId: string; severity: string }> {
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
               AND o2.status IN ('acked', 'cleared')
           )
         LIMIT 50`,
      )
      .all(sinceMs) as Array<{ alarm_id: string; device_id: string; severity: string }>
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
