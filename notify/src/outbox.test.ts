import { describe, expect, it, vi } from 'vitest'
import { NotifyDb } from './db.js'
import { formatTelegramText, inQuietHours } from './format.js'
import { OutboxEngine } from './outbox.js'
import type { ThingsBoardClient } from './tb.js'
import type { NotificationTransport } from './transport.js'
import type { AlarmEventPayload, TbUserProfile } from './types.js'

function makeUsers(): TbUserProfile[] {
  return [
    {
      id: 'u-cust',
      email: 'cust@pond.th',
      firstName: 'Cust',
      lastName: 'Pond',
      name: 'Cust Pond',
      phone: '0811112222',
      authority: 'CUSTOMER_USER',
      customerId: 'c1',
      role: 'customer',
    },
    {
      id: 'u-fam',
      email: 'fam@pond.th',
      firstName: 'Fam',
      lastName: 'Member',
      name: 'Fam Member',
      phone: null,
      authority: 'CUSTOMER_USER',
      customerId: 'c1',
      role: 'family',
    },
    {
      id: 'u-tech',
      email: 'tech@shop.th',
      firstName: 'Tech',
      lastName: 'Shop',
      name: 'Tech Shop',
      phone: null,
      authority: 'TENANT_ADMIN',
      customerId: null,
      role: 'technician',
    },
  ]
}

function makeMockTb(users: TbUserProfile[]): ThingsBoardClient {
  return {
    listPondPeople: vi.fn(async () => users),
    recentUnackedCriticalAlarms: vi.fn(async () => []),
  } as unknown as ThingsBoardClient
}

function makeMockTransport(): NotificationTransport & {
  tgSent: Array<Parameters<NotificationTransport['sendTelegram']>[0]>
  tgEdited: Array<Parameters<NotificationTransport['editTelegramMessage']>[0]>
  emailsSent: Array<Parameters<NotificationTransport['sendEmail']>[0]>
} {
  let msgSeq = 100
  const tgSent: Array<Parameters<NotificationTransport['sendTelegram']>[0]> = []
  const tgEdited: Array<Parameters<NotificationTransport['editTelegramMessage']>[0]> = []
  const emailsSent: Array<Parameters<NotificationTransport['sendEmail']>[0]> = []

  return {
    tgSent,
    tgEdited,
    emailsSent,
    sendTelegram: vi.fn(async (input) => {
      tgSent.push(input)
      msgSeq += 1
      return { ok: true as const, messageId: String(msgSeq) }
    }),
    editTelegramMessage: vi.fn(async (input) => {
      tgEdited.push(input)
      return { ok: true }
    }),
    sendEmail: vi.fn(async (input) => {
      emailsSent.push(input)
      return { ok: true as const }
    }),
    getDryRunCount: () => 0,
    getDryRunLogs: () => [],
  }
}

describe('format + quiet hours', () => {
  it('evaluates Asia/Bangkok quiet hours across overnight and daytime windows', () => {
    // 2026-01-01T16:30:00Z = 23:30 Asia/Bangkok
    const lateNight = Date.parse('2026-01-01T16:30:00Z')
    // 2026-01-01T03:00:00Z = 10:00 Asia/Bangkok
    const morning = Date.parse('2026-01-01T03:00:00Z')

    expect(inQuietHours(lateNight, { on: true, from: '22:00', to: '07:00' })).toBe(true)
    expect(inQuietHours(morning, { on: true, from: '22:00', to: '07:00' })).toBe(false)
    expect(inQuietHours(morning, { on: true, from: '09:00', to: '12:00' })).toBe(true)
    expect(inQuietHours(lateNight, { on: false, from: '22:00', to: '07:00' })).toBe(false)
  })

  it('includes customer phone button/line only for shop staff', () => {
    const ev: AlarmEventPayload = {
      device: 'd1',
      device_name: 'บ่อหน้าบ้าน',
      alarm_id: 'a1',
      rule_id: 1,
      severity: 'CRITICAL',
      status: 'created',
      title: 'ปั๊มหยุดทำงาน',
      value: '0 A',
      ts: 1_700_000_000_000,
    }
    expect(formatTelegramText(ev, 'technician', '0811112222')).toContain('0811112222')
    expect(formatTelegramText(ev, 'customer', '0811112222')).not.toContain('0811112222')
  })
})

describe('OutboxEngine', () => {
  it('enforces levels, mutes, quiet hours for warnings, and bypasses both for critical', async () => {
    const db = new NotifyDb(':memory:')
    const users = makeUsers()
    const tb = makeMockTb(users)
    const transport = makeMockTransport()
    // 23:30 Bangkok time (quiet hours for 22:00..07:00)
    let now = Date.parse('2026-01-01T16:30:00Z')

    try {
      // Link cust + fam on Telegram, leave tech unlinked
      const c1 = db.createLinkCode('u-cust', now)
      db.consumeLinkCode(c1.code, 'chat-cust', 'cust_tg', now)
      const c2 = db.createLinkCode('u-fam', now)
      db.consumeLinkCode(c2.code, 'chat-fam', 'fam_tg', now)

      // Cust has quiet hours ON, and mutes rule 200
      db.savePrefs('u-cust', { levels: { warning: true, info: false }, quiet: { on: true } }, now)
      db.setMute('u-cust', 'dev-1', 200)
      // Fam disables warnings
      db.savePrefs('u-fam', { levels: { warning: false, info: false } }, now)

      const engine = new OutboxEngine({
        db,
        tb,
        transport,
        appPublicUrl: 'http://192.168.1.51',
        nowFn: () => now,
      })

      // 1) WARNING for muted rule 200 -> cust muted, fam disabled, tech gets email (unlinked + warning default true)
      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-warn-muted',
        rule_id: 200,
        severity: 'WARNING',
        status: 'created',
        title: 'อุณหภูมิสูง',
        ts: now,
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(0)
      expect(transport.emailsSent.map((e) => e.to)).toEqual(['tech@shop.th'])

      // 2) WARNING for unmuted rule 201 during quiet hours -> cust gets silent Telegram, tech gets email
      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-warn-quiet',
        rule_id: 201,
        severity: 'WARNING',
        status: 'created',
        title: 'pH เบี่ยงเบน',
        ts: now,
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(1)
      expect(transport.tgSent[0].chatId).toBe('chat-cust')
      expect(transport.tgSent[0].disableNotification).toBe(true)

      // Duplicate event for same (alarm_id, status) is ignored
      const dup = await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-warn-quiet',
        rule_id: 201,
        severity: 'WARNING',
        status: 'created',
        title: 'pH เบี่ยงเบน',
        ts: now,
      })
      expect(dup.enqueued).toBe(0)

      // 3) CRITICAL for muted rule 200 during quiet hours -> reaches ALL (cust loud TG + email, fam loud TG + email, tech email)
      transport.tgSent.length = 0
      transport.emailsSent.length = 0
      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-crit-1',
        rule_id: 200,
        severity: 'CRITICAL',
        status: 'created',
        title: 'น้ำไม่ไหล',
        ts: now,
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(2)
      expect(transport.tgSent.every((m) => m.disableNotification === false)).toBe(true)
      expect(transport.emailsSent.map((e) => e.to).sort()).toEqual([
        'cust@pond.th',
        'fam@pond.th',
        'tech@shop.th',
      ])
    } finally {
      db.close()
    }
  })

  it('retries failures with 30s/2m/10m backoff and stops after 3 retries', async () => {
    const db = new NotifyDb(':memory:')
    const users = [makeUsers()[2]] // tech unlinked -> email
    const tb = makeMockTb(users)
    const transport = makeMockTransport()
    vi.mocked(transport.sendEmail).mockImplementation(async () => ({
      ok: false,
      error: 'smtp timeout',
    }))

    let now = 1_700_000_000_000
    try {
      const engine = new OutboxEngine({
        db,
        tb,
        transport,
        appPublicUrl: 'http://192.168.1.51',
        nowFn: () => now,
      })

      await engine.handleAlarmEvent({
        device: 'dev-1',
        alarm_id: 'al-retry',
        severity: 'CRITICAL',
        status: 'created',
        title: 'ไฟดับ',
        ts: now,
      })

      // Try 1 (initial) -> fails, next in 30s
      await engine.flushOnce()
      expect(transport.sendEmail).toHaveBeenCalledTimes(1)
      expect(db.countPendingOutbox()).toBe(1)

      // +29s -> not due
      now += 29_000
      await engine.flushOnce()
      expect(transport.sendEmail).toHaveBeenCalledTimes(1)

      // +30s (retry 1) -> fails, next in 2m
      now += 1_000
      await engine.flushOnce()
      expect(transport.sendEmail).toHaveBeenCalledTimes(2)

      // +2m (retry 2) -> fails, next in 10m
      now += 120_000
      await engine.flushOnce()
      expect(transport.sendEmail).toHaveBeenCalledTimes(3)

      // +10m (retry 3) -> fails, stops retrying permanently
      now += 600_000
      await engine.flushOnce()
      expect(transport.sendEmail).toHaveBeenCalledTimes(4)
      expect(db.countPendingOutbox()).toBe(0)
    } finally {
      db.close()
    }
  })

  it('marks telegram broken on 403, stops retrying TG, and immediately queues email fallback', async () => {
    const db = new NotifyDb(':memory:')
    const users = [makeUsers()[1]] // fam
    const tb = makeMockTb(users)
    const transport = makeMockTransport()
    vi.mocked(transport.sendTelegram).mockImplementationOnce(async () => ({
      ok: false,
      blocked: true,
      status: 403,
      error: 'Forbidden: bot was blocked by the user',
    }))

    const now = 1_700_000_000_000
    try {
      const c = db.createLinkCode('u-fam', now)
      db.consumeLinkCode(c.code, 'chat-fam', 'fam_tg', now)

      const engine = new OutboxEngine({
        db,
        tb,
        transport,
        appPublicUrl: 'http://192.168.1.51',
        nowFn: () => now,
      })

      await engine.handleAlarmEvent({
        device: 'dev-1',
        alarm_id: 'al-403',
        rule_id: 201,
        severity: 'WARNING',
        status: 'created',
        title: 'ค่าไฟสูง',
        ts: now,
      })
      await engine.flushOnce()

      expect(db.getTelegramStatus('u-fam')).toEqual({ state: 'broken', username: 'fam_tg' })
      expect(transport.emailsSent).toHaveLength(1)
      expect(transport.emailsSent[0].to).toBe('fam@pond.th')
      expect(db.countPendingOutbox()).toBe(0)
    } finally {
      db.close()
    }
  })

  it('handles cleared and acked lifecycle updates using created Telegram receipts', async () => {
    const db = new NotifyDb(':memory:')
    const users = [makeUsers()[0]] // cust
    const tb = makeMockTb(users)
    const transport = makeMockTransport()
    const now = 1_700_000_000_000

    try {
      const c = db.createLinkCode('u-cust', now)
      db.consumeLinkCode(c.code, 'chat-cust', 'cust_tg', now)

      const engine = new OutboxEngine({
        db,
        tb,
        transport,
        appPublicUrl: 'http://192.168.1.51',
        nowFn: () => now,
      })

      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-life',
        rule_id: 1,
        severity: 'CRITICAL',
        status: 'created',
        title: 'ท่อแตก',
        ts: now,
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(1)
      const createdMsgId = '101'

      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-life',
        severity: 'CRITICAL',
        status: 'acked',
        ack_by: 'ช่างเอ',
        ts: now + 60_000,
      })
      await engine.flushOnce()
      expect(transport.tgEdited).toHaveLength(1)
      expect(transport.tgEdited[0]).toMatchObject({
        chatId: 'chat-cust',
        messageId: createdMsgId,
      })
      expect(transport.tgEdited[0].text).toContain('รับทราบแล้วโดย ช่างเอ')

      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-life',
        severity: 'CRITICAL',
        status: 'cleared',
        title: 'ท่อแตก',
        ts: now + 120_000,
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(2)
      expect(transport.tgSent[1].text).toContain('[หายแล้ว]')
    } finally {
      db.close()
    }
  })

  it('syncPendingAcks detects REST alarm acknowledgment and triggers editMessageText', async () => {
    const db = new NotifyDb(':memory:')
    const users = [makeUsers()[0]]
    const tb = makeMockTb(users)
    ;(tb as unknown as { getAlarmAckInfo: ThingsBoardClient['getAlarmAckInfo'] }).getAlarmAckInfo = vi.fn(
      async () => ({
        acknowledged: true,
        cleared: false,
        ackTs: 1_700_000_060_000,
        ackBy: 'cust@pond.th',
      }),
    )
    const transport = makeMockTransport()
    const now = 1_700_000_000_000

    try {
      const c = db.createLinkCode('u-cust', now)
      db.consumeLinkCode(c.code, 'chat-cust', 'cust_tg', now)
      const engine = new OutboxEngine({
        db,
        tb,
        transport,
        appPublicUrl: 'http://192.168.1.51',
        nowFn: () => now,
      })

      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-poll-ack',
        rule_id: 1,
        severity: 'CRITICAL',
        status: 'created',
        title: 'ปั๊มหยุด',
        ts: now,
      })
      await engine.flushOnce()

      const enqueued = await engine.syncPendingAcks()
      expect(enqueued).toBe(1)
      await engine.flushOnce()
      expect(transport.tgEdited).toHaveLength(1)
      expect(transport.tgEdited[0].text).toContain('รับทราบแล้วโดย cust@pond.th')

      // Subsequent sync finds nothing left to enqueue
      expect(await engine.syncPendingAcks()).toBe(0)
    } finally {
      db.close()
    }
  })
})
