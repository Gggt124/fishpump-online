import type { NotifyDb } from './db.js'
import {
  formatAckedText,
  formatEmailContent,
  formatTelegramReplyMarkup,
  formatTelegramText,
  inQuietHours,
  normalizeSeverity,
  type TelegramReplyMarkup,
} from './format.js'
import type { ThingsBoardClient } from './tb.js'
import type { NotificationTransport } from './transport.js'
import type {
  AlarmEventPayload,
  NotifyPrefs,
  OutboxRecord,
  PondNotifyOverride,
  RuleOwnerKey,
  SeverityKey,
} from './types.js'

export const RETRY_BACKOFF_MS = [30_000, 120_000, 600_000] as const

interface TelegramOutboxPayload {
  chatId: string
  text: string
  disableNotification?: boolean
  replyMarkup?: TelegramReplyMarkup
}

interface TelegramEditPayload {
  chatId: string
  messageId: string
  text: string
  replyMarkup?: TelegramReplyMarkup
}

interface EmailOutboxPayload {
  to: string
  subject: string
  text: string
}

function sevToKey(sev: 'CRITICAL' | 'WARNING' | 'INFO'): SeverityKey {
  if (sev === 'CRITICAL') return 'critical'
  if (sev === 'WARNING') return 'warning'
  return 'info'
}

function isStaffRole(role: string): boolean {
  return role === 'owner' || role === 'technician'
}

function canDeliverToPerson(args: {
  role: string
  prefs: NotifyPrefs
  override: PondNotifyOverride | null
  muted: boolean
  owner: RuleOwnerKey
  sevKey: SeverityKey
}): boolean {
  if (!args.prefs.onlineEnabled) return false
  if (args.muted) return false
  if (isStaffRole(args.role)) {
    if (args.override) {
      if (!args.override.enabled) return false
      if (!args.override.ruleOwners[args.owner]) return false
      if (!args.override.levels[args.sevKey]) return false
    } else {
      if (!args.prefs.defaultPondEnabled) return false
      if (!args.prefs.ruleOwners[args.owner]) return false
    }
  }
  return true
}

export interface OutboxEngineOptions {
  db: NotifyDb
  tb: ThingsBoardClient
  transport: NotificationTransport
  appPublicUrl: string
  nowFn?: () => number
}

export class OutboxEngine {
  private readonly db: NotifyDb
  private readonly tb: ThingsBoardClient
  private readonly transport: NotificationTransport
  private readonly appPublicUrl: string
  private readonly nowFn: () => number
  private flushInFlight: Promise<void> = Promise.resolve()

  constructor(opts: OutboxEngineOptions) {
    this.db = opts.db
    this.tb = opts.tb
    this.transport = opts.transport
    this.appPublicUrl = opts.appPublicUrl
    this.nowFn = opts.nowFn ?? Date.now
  }

  async handleAlarmEvent(event: AlarmEventPayload): Promise<{ enqueued: number }> {
    const now = this.nowFn()
    const sev = normalizeSeverity(event.severity)
    const ruleId = event.rule_id ?? null

    if (event.status === 'cleared') {
      return this.enqueueCleared(event, sev, ruleId, now)
    }
    if (event.status === 'acked') {
      return this.enqueueAcked(event, sev, ruleId, now)
    }

    const [recipients, owner] = await Promise.all([
      this.tb.listPondPeople(event.device),
      this.tb.getRuleOwner(event.device, ruleId),
    ])
    const customerPhone =
      recipients.find((r) => r.role === 'customer' && r.phone)?.phone ??
      recipients.find((r) => r.phone)?.phone ??
      null

    const sevKey = sevToKey(sev)
    const isCritical = sev === 'CRITICAL'
    const emailMsg = formatEmailContent(event, this.appPublicUrl)
    let enqueued = 0

    for (const person of recipients) {
      const prefs = this.db.getOrCreatePrefs(person.id, now)
      const muted = ruleId !== null && this.db.isMuted(person.id, event.device, ruleId)
      const override = isStaffRole(person.role) ? this.db.getPondPref(person.id, event.device) : null
      if (!canDeliverToPerson({ role: person.role, prefs, override, muted, owner, sevKey })) {
        continue
      }

      const silent = inQuietHours(now, prefs.quiet) && (!isCritical || prefs.quiet.includeCritical)
      const tgLink = this.db.getTelegramLink(person.id)
      const tgLinked = tgLink !== null && tgLink.state === 'linked'

      if (
        tgLinked &&
        prefs.channels.telegram.enabled &&
        isCritical &&
        prefs.channels.telegram.levels.critical
      ) {
        const tgPayload: TelegramOutboxPayload = {
          chatId: tgLink.chatId,
          text: formatTelegramText(event, person.role, customerPhone),
          disableNotification: silent,
          replyMarkup: formatTelegramReplyMarkup(event, this.appPublicUrl, person.role, customerPhone),
        }
        if (
          this.db.enqueueOutbox({
            alarmId: event.alarm_id,
            deviceId: event.device,
            ruleId,
            userId: person.id,
            channel: 'telegram',
            status: 'created',
            severity: sev,
            payload: JSON.stringify(tgPayload),
            nextAt: now,
          })
        ) {
          enqueued += 1
        }
      }

      if (Boolean(person.email) && prefs.channels.email.enabled && prefs.channels.email.levels[sevKey]) {
        const mailPayload: EmailOutboxPayload = {
          to: person.email,
          subject: emailMsg.subject,
          text: emailMsg.text,
        }
        if (
          this.db.enqueueOutbox({
            alarmId: event.alarm_id,
            deviceId: event.device,
            ruleId,
            userId: person.id,
            channel: 'email',
            status: 'created',
            severity: sev,
            payload: JSON.stringify(mailPayload),
            nextAt: now,
          })
        ) {
          enqueued += 1
        }
      }
    }

    return { enqueued }
  }

  private async enqueueCleared(
    event: AlarmEventPayload,
    sev: 'CRITICAL' | 'WARNING' | 'INFO',
    ruleId: number | null,
    now: number,
  ): Promise<{ enqueued: number }> {
    const receipts = this.db.findCreatedTelegramReceipts(event.alarm_id)
    if (receipts.length === 0) return { enqueued: 0 }

    const [people, owner] = await Promise.all([
      this.tb.listPondPeople(event.device),
      this.tb.getRuleOwner(event.device, ruleId),
    ])
    const roleById = new Map(people.map((p) => [p.id, p.role]))
    const sevKey = sevToKey(sev)
    const isCritical = sev === 'CRITICAL'

    let enqueued = 0
    for (const r of receipts) {
      const tgLink = this.db.getTelegramLink(r.userId)
      if (!tgLink || tgLink.state !== 'linked') continue
      const prefs = this.db.getOrCreatePrefs(r.userId, now)
      if (!prefs.channels.telegram.enabled || !isCritical || !prefs.channels.telegram.levels.critical) {
        continue
      }
      const role = roleById.get(r.userId) ?? 'customer'
      const muted = ruleId !== null && this.db.isMuted(r.userId, event.device, ruleId)
      const override = isStaffRole(role) ? this.db.getPondPref(r.userId, event.device) : null
      if (!canDeliverToPerson({ role, prefs, override, muted, owner, sevKey })) {
        continue
      }
      const silent = inQuietHours(now, prefs.quiet) && (!isCritical || prefs.quiet.includeCritical)
      const tgPayload: TelegramOutboxPayload = {
        chatId: tgLink.chatId,
        text: formatTelegramText(event),
        disableNotification: silent,
        replyMarkup: formatTelegramReplyMarkup(event, this.appPublicUrl, 'customer', null),
      }
      if (
        this.db.enqueueOutbox({
          alarmId: event.alarm_id,
          deviceId: event.device,
          ruleId,
          userId: r.userId,
          channel: 'telegram',
          status: 'cleared',
          severity: sev,
          payload: JSON.stringify(tgPayload),
          nextAt: now,
        })
      ) {
        enqueued += 1
      }
    }
    return { enqueued }
  }

  private async enqueueAcked(
    event: AlarmEventPayload,
    sev: string,
    ruleId: number | null,
    now: number,
  ): Promise<{ enqueued: number }> {
    const receipts = this.db.findCreatedTelegramReceipts(event.alarm_id)
    if (receipts.length === 0) return { enqueued: 0 }

    let enqueued = 0
    for (const r of receipts) {
      if (!r.tgMessageId) continue
      const tgLink = this.db.getTelegramLink(r.userId)
      if (!tgLink || tgLink.state !== 'linked') continue

      let originalText = ''
      let originalMarkup: TelegramReplyMarkup | undefined
      try {
        const parsed = JSON.parse(r.payload) as { text?: string; replyMarkup?: TelegramReplyMarkup }
        originalText = parsed.text ?? ''
        originalMarkup = parsed.replyMarkup
      } catch {
        originalText = ''
      }
      if (!originalText) continue

      const editPayload: TelegramEditPayload = {
        chatId: tgLink.chatId,
        messageId: r.tgMessageId,
        text: formatAckedText(originalText, event.ack_by),
        ...(originalMarkup ? { replyMarkup: originalMarkup } : {}),
      }
      if (
        this.db.enqueueOutbox({
          alarmId: event.alarm_id,
          deviceId: event.device,
          ruleId,
          userId: r.userId,
          channel: 'telegram',
          status: 'acked',
          severity: sev,
          payload: JSON.stringify(editPayload),
          nextAt: now,
        })
      ) {
        enqueued += 1
      }
    }
    return { enqueued }
  }

  private nextRetryAt(tries: number, now: number): number {
    if (tries < RETRY_BACKOFF_MS.length) {
      return now + RETRY_BACKOFF_MS[tries]
    }
    // Negative timestamp stops retries while keeping row for 90-day retention audit.
    return -now
  }

  async flushOnce(limit = 25): Promise<number> {
    const run = this.flushInFlight.then(() => this.runFlushOnce(limit))
    this.flushInFlight = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  private async runFlushOnce(limit = 25): Promise<number> {
    let processed = 0
    for (let pass = 0; pass < 2; pass++) {
      const now = this.nowFn()
      const due = this.db.listDueOutbox(now, limit)
      if (due.length === 0) break

      let spawnedImmediateFallback = false
      for (const row of due) {
        processed += 1
        const fallback = await this.deliverRow(row, now)
        if (fallback) spawnedImmediateFallback = true
      }
      if (!spawnedImmediateFallback) break
    }
    return processed
  }

  private async deliverRow(row: OutboxRecord, now: number): Promise<boolean> {
    if (row.channel === 'email') {
      const parsed = JSON.parse(row.payload) as EmailOutboxPayload
      const res = await this.transport.sendEmail(parsed)
      if (res.ok) {
        this.db.markOutboxSent(row.id, now, null)
      } else {
        this.db.markOutboxFailed(row.id, this.nextRetryAt(row.tries, now), res.error, row.tries + 1)
      }
      return false
    }

    if (row.status === 'acked') {
      const parsed = JSON.parse(row.payload) as TelegramEditPayload
      const res = await this.transport.editTelegramMessage(parsed)
      if (res.ok) {
        this.db.markOutboxSent(row.id, now, parsed.messageId)
      } else {
        this.db.markOutboxFailed(
          row.id,
          this.nextRetryAt(row.tries, now),
          res.error || 'editMessageText failed',
          row.tries + 1,
        )
      }
      return false
    }

    const parsed = JSON.parse(row.payload) as TelegramOutboxPayload
    const res = await this.transport.sendTelegram({
      chatId: parsed.chatId,
      text: parsed.text,
      disableNotification: parsed.disableNotification,
      replyMarkup: parsed.replyMarkup,
    })

    if (res.ok) {
      this.db.markOutboxSent(row.id, now, res.messageId)
      return false
    }

    if (res.blocked) {
      this.db.markTelegramBroken(row.userId, now)
      this.db.markOutboxFailed(row.id, -now, res.error, row.tries + 1)
      return false
    }

    this.db.markOutboxFailed(row.id, this.nextRetryAt(row.tries, now), res.error, row.tries + 1)
    return false
  }

  async recoverRecentCriticalAlarms(): Promise<number> {
    const sinceMs = this.nowFn() - 3_600_000
    const alarms = await this.tb.recentUnackedCriticalAlarms(sinceMs)
    let enqueued = 0
    for (const alarm of alarms) {
      const res = await this.handleAlarmEvent(alarm)
      enqueued += res.enqueued
    }
    if (enqueued > 0) {
      await this.flushOnce()
    }
    return enqueued
  }

  async syncPendingAcks(): Promise<number> {
    const now = this.nowFn()
    const sinceMs = now - 86_400_000
    const clearedSinceMs = now - 300_000
    const pending = this.db.listPendingAckCreatedAlarms(sinceMs, clearedSinceMs)
    if (pending.length === 0) return 0

    let enqueued = 0
    for (const item of pending) {
      const ackInfo = await this.tb.getAlarmAckInfo(item.alarmId, item.deviceId)
      if (!ackInfo || !ackInfo.acknowledged) continue
      const res = await this.handleAlarmEvent({
        device: item.deviceId,
        alarm_id: item.alarmId,
        severity: item.severity,
        status: 'acked',
        ack_by: ackInfo.ackBy,
        ts: ackInfo.ackTs || this.nowFn(),
      })
      enqueued += res.enqueued
    }
    return enqueued
  }
}
