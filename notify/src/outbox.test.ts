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
    getRuleOwner: vi.fn(async (_d: string, ruleId: number | null) => {
      if (ruleId === null || ruleId < 1 || ruleId >= 65_000) return 'system'
      if (ruleId <= 12 || ruleId >= 1000) return 'shop'
      return 'customer'
    }),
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

    expect(inQuietHours(lateNight, { on: true, from: '22:00', to: '07:00', includeCritical: false })).toBe(true)
    expect(inQuietHours(morning, { on: true, from: '22:00', to: '07:00', includeCritical: false })).toBe(false)
    expect(inQuietHours(morning, { on: true, from: '09:00', to: '12:00', includeCritical: false })).toBe(true)
    expect(inQuietHours(lateNight, { on: false, from: '22:00', to: '07:00', includeCritical: false })).toBe(false)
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
  it('enforces onlineEnabled, channel-independent levels, critical mute, and quiet.includeCritical', async () => {
    const db = new NotifyDb(':memory:')
    const users = makeUsers()
    const tb = makeMockTb(users)
    const transport = makeMockTransport()
    // 23:30 Bangkok time (quiet hours for 22:00..07:00)
    const now = Date.parse('2026-01-01T16:30:00Z')

    try {
      // Link cust + fam on Telegram, leave tech unlinked
      const c1 = db.createLinkCode('u-cust', now)
      db.consumeLinkCode(c1.code, 'chat-cust', 'cust_tg', now)
      const c2 = db.createLinkCode('u-fam', now)
      db.consumeLinkCode(c2.code, 'chat-fam', 'fam_tg', now)

      // Cust: online ON, email warning ON, quiet ON with includeCritical=false, mutes rule 200
      db.savePrefs(
        'u-cust',
        {
          channels: { email: { enabled: true, levels: { critical: true, warning: true, info: false } } },
          quiet: { on: true, includeCritical: false },
        },
        now,
      )
      db.setMute('u-cust', 'dev-1', 200)
      // Fam: quiet ON with includeCritical=true
      db.savePrefs('u-fam', { quiet: { on: true, includeCritical: true } }, now)
      // Tech: online OFF -> skips even CRITICAL
      db.savePrefs('u-tech', { onlineEnabled: false }, now)

      const engine = new OutboxEngine({
        db,
        tb,
        transport,
        appPublicUrl: 'http://192.168.1.51',
        nowFn: () => now,
      })

      // 1) WARNING for muted rule 200 -> nobody gets TG or email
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
      expect(transport.emailsSent).toHaveLength(0)

      // 2) WARNING for unmuted rule 201 -> Telegram NEVER gets WARNING; cust gets Email independently
      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-warn-unmuted',
        rule_id: 201,
        severity: 'WARNING',
        status: 'created',
        title: 'pH เบี่ยงเบน',
        ts: now,
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(0)
      expect(transport.emailsSent.map((e) => e.to)).toEqual(['cust@pond.th'])

      // Duplicate event for same (alarm_id, status) is ignored
      const dup = await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-warn-unmuted',
        rule_id: 201,
        severity: 'WARNING',
        status: 'created',
        title: 'pH เบี่ยงเบน',
        ts: now,
      })
      expect(dup.enqueued).toBe(0)

      // 3) CRITICAL for rule 200 -> cust muted (even critical!), tech onlineEnabled=false, only fam gets silent TG + email
      transport.tgSent.length = 0
      transport.emailsSent.length = 0
      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-crit-muted',
        rule_id: 200,
        severity: 'CRITICAL',
        status: 'created',
        title: 'น้ำไม่ไหล',
        ts: now,
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(1)
      expect(transport.tgSent[0].chatId).toBe('chat-fam')
      expect(transport.tgSent[0].disableNotification).toBe(true)
      expect(transport.emailsSent.map((e) => e.to)).toEqual(['fam@pond.th'])

      // 4) CRITICAL for rule 201 -> cust gets loud TG (includeCritical=false), fam gets silent TG (includeCritical=true), tech skipped
      transport.tgSent.length = 0
      transport.emailsSent.length = 0
      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-crit-201',
        rule_id: 201,
        severity: 'CRITICAL',
        status: 'created',
        title: 'น้ำหยุด',
        ts: now,
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(2)
      expect(transport.tgSent.find((m) => m.chatId === 'chat-cust')?.disableNotification).toBe(false)
      expect(transport.tgSent.find((m) => m.chatId === 'chat-fam')?.disableNotification).toBe(true)
      expect(transport.emailsSent.map((e) => e.to).sort()).toEqual(['cust@pond.th', 'fam@pond.th'])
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

  it('marks telegram broken on 403, stops retrying TG, and does NOT queue fallback email', async () => {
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
      db.savePrefs('u-fam', { channels: { email: { enabled: false } } }, now)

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
        rule_id: 65001,
        severity: 'CRITICAL',
        status: 'created',
        title: 'ล็อกปั๊ม',
        ts: now,
      })
      await engine.flushOnce()

      expect(db.getTelegramStatus('u-fam')).toEqual({ state: 'broken', username: 'fam_tg' })
      expect(transport.emailsSent).toHaveLength(0)
      expect(db.countPendingOutbox()).toBe(0)
    } finally {
      db.close()
    }
  })

  it('blocks Telegram WARNING/INFO and sends Email independently without 403 fallback', async () => {
    const db = new NotifyDb(':memory:')
    const users = [makeUsers()[0]] // u-cust
    const { code } = db.createLinkCode('u-cust')
    db.consumeLinkCode(code, 'tg-1', 'cust')
    db.savePrefs('u-cust', {
      channels: {
        telegram: { enabled: true, levels: { critical: true } },
        email: { enabled: true, levels: { critical: true, warning: true, info: false } },
      },
    })
    const transport = makeMockTransport()
    const engine = new OutboxEngine({ db, tb: makeMockTb(users), transport, appPublicUrl: 'http://192.168.1.51' })

    try {
      await engine.handleAlarmEvent({
        device: 'd1',
        alarm_id: 'a-warn',
        rule_id: 13,
        severity: 'WARNING',
        status: 'created',
        title: 'น้ำอุ่น',
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(0)
      expect(transport.emailsSent).toHaveLength(1)

      db.savePrefs('u-cust', { channels: { email: { enabled: false } } })
      vi.mocked(transport.sendTelegram).mockResolvedValueOnce({
        ok: false,
        blocked: true,
        status: 403,
        error: 'Forbidden',
      })
      await engine.handleAlarmEvent({
        device: 'd1',
        alarm_id: 'a-crit',
        rule_id: 65001,
        severity: 'CRITICAL',
        status: 'created',
        title: 'ล็อก',
      })
      await engine.flushOnce()
      expect(db.getTelegramStatus('u-cust').state).toBe('broken')
      expect(transport.emailsSent).toHaveLength(1)
    } finally {
      db.close()
    }
  })

  it('enforces shop defaultPondEnabled, ruleOwners, and per-pond override AND gate', async () => {
    const db = new NotifyDb(':memory:')
    const shop = makeUsers()[2] // u-tech (technician/staff)
    const { code } = db.createLinkCode(shop.id)
    db.consumeLinkCode(code, 'tg-shop', 'tech')
    db.savePrefs(shop.id, {
      defaultPondEnabled: false,
      channels: { email: { enabled: true, levels: { critical: true, warning: false } } },
      ruleOwners: { system: true, shop: true, range: false, customer: false },
    })
    const tb = makeMockTb([shop])
    vi.mocked(tb.getRuleOwner).mockImplementation(async (_d, id) =>
      id === 13 ? 'customer' : id === 1 ? 'range' : id === 1001 ? 'shop' : 'system',
    )
    const transport = makeMockTransport()
    const engine = new OutboxEngine({ db, tb, transport, appPublicUrl: 'http://192.168.1.51' })

    try {
      await engine.handleAlarmEvent({ device: 'd-off', alarm_id: 'a1', rule_id: 1001, severity: 'CRITICAL', status: 'created' })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(0)

      db.savePondPref(shop.id, 'd-vip', {
        enabled: true,
        levels: { critical: true, warning: true, info: false },
        ruleOwners: { system: true, shop: true, range: false, customer: false },
      })
      await engine.handleAlarmEvent({ device: 'd-vip', alarm_id: 'a2', rule_id: 13, severity: 'CRITICAL', status: 'created' })
      await engine.handleAlarmEvent({ device: 'd-vip', alarm_id: 'a3', rule_id: 1001, severity: 'WARNING', status: 'created' })
      await engine.handleAlarmEvent({ device: 'd-vip', alarm_id: 'a4', rule_id: 1001, severity: 'CRITICAL', status: 'created' })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(1)
      expect(transport.emailsSent).toHaveLength(1)
    } finally {
      db.close()
    }
  })

  it('checks full eligibility on cleared while acked still edits existing Telegram message (Q4, Q11)', async () => {
    const db = new NotifyDb(':memory:')
    const cust = makeUsers()[0]
    const { code } = db.createLinkCode(cust.id)
    db.consumeLinkCode(code, 'tg-1', 'cust')
    const transport = makeMockTransport()
    const engine = new OutboxEngine({ db, tb: makeMockTb([cust]), transport, appPublicUrl: 'http://192.168.1.51' })

    try {
      await engine.handleAlarmEvent({
        device: 'd1',
        alarm_id: 'a-life',
        rule_id: 65001,
        severity: 'CRITICAL',
        status: 'created',
        title: 'ล็อก',
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(1)

      db.savePrefs(cust.id, { channels: { telegram: { enabled: false } } })
      await engine.handleAlarmEvent({
        device: 'd1',
        alarm_id: 'a-life',
        rule_id: 65001,
        severity: 'CRITICAL',
        status: 'cleared',
        title: 'ล็อก',
      })
      await engine.handleAlarmEvent({
        device: 'd1',
        alarm_id: 'a-life',
        rule_id: 65001,
        severity: 'CRITICAL',
        status: 'acked',
        ack_by: 'owner',
      })
      await engine.flushOnce()
      expect(transport.tgSent).toHaveLength(1)
      expect(transport.tgEdited).toHaveLength(1)
    } finally {
      db.close()
    }
  })

  it('respects onlineEnabled=false during recoverRecentCriticalAlarms', async () => {
    const db = new NotifyDb(':memory:')
    const cust = makeUsers()[0]
    const { code } = db.createLinkCode(cust.id)
    db.consumeLinkCode(code, 'tg-1', 'cust')
    db.savePrefs(cust.id, { onlineEnabled: false })
    const tb = makeMockTb([cust])
    vi.mocked(tb.recentUnackedCriticalAlarms).mockResolvedValueOnce([
      { device: 'd1', alarm_id: 'a-rec', rule_id: 65001, severity: 'CRITICAL', status: 'created', title: 'ล็อก' },
    ])
    const transport = makeMockTransport()
    const engine = new OutboxEngine({ db, tb, transport, appPublicUrl: 'http://192.168.1.51' })

    try {
      expect(await engine.recoverRecentCriticalAlarms()).toBe(0)
      expect(transport.tgSent).toHaveLength(0)
      expect(transport.emailsSent).toHaveLength(0)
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

  it('serializes concurrent flushOnce calls so the same outbox row is never sent twice', async () => {
    const db = new NotifyDb(':memory:')
    const users = [makeUsers()[0]]
    const tb = makeMockTb(users)
    const transport = makeMockTransport()
    let releaseSend!: () => void
    const sendGate = new Promise<void>((resolve) => {
      releaseSend = resolve
    })
    let callCount = 0
    vi.mocked(transport.sendTelegram).mockImplementation(async (input) => {
      callCount += 1
      transport.tgSent.push(input)
      await sendGate
      return { ok: true, messageId: String(100 + callCount) }
    })

    const now = 1_700_000_000_000
    try {
      const c = db.createLinkCode('u-cust', now)
      db.consumeLinkCode(c.code, 'chat-cust', 'cust_tg', now)
      db.savePrefs('u-cust', { channels: { email: { enabled: false } } }, now)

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
        alarm_id: 'al-race',
        rule_id: 1001,
        severity: 'CRITICAL',
        status: 'created',
        title: 'ทดสอบซ้ำ',
        ts: now,
      })

      const p1 = engine.flushOnce()
      const p2 = engine.flushOnce()
      await Promise.resolve()
      releaseSend()
      await Promise.all([p1, p2])

      expect(callCount).toBe(1)
      expect(transport.tgSent).toHaveLength(1)
    } finally {
      db.close()
    }
  })

  it('syncPendingAcks still edits a recently cleared alarm and preserves replyMarkup', async () => {
    const db = new NotifyDb(':memory:')
    const users = [makeUsers()[0]]
    const tb = makeMockTb(users)
    ;(tb as unknown as { getAlarmAckInfo: ThingsBoardClient['getAlarmAckInfo'] }).getAlarmAckInfo = vi.fn(
      async () => ({
        acknowledged: true,
        cleared: true,
        ackTs: 1_700_000_002_000,
        ackBy: 'cust@pond.th',
      }),
    )
    const transport = makeMockTransport()
    const now = 1_700_000_000_000

    try {
      const c = db.createLinkCode('u-cust', now)
      db.consumeLinkCode(c.code, 'chat-cust', 'cust_tg', now)
      db.savePrefs('u-cust', { channels: { email: { enabled: false } } }, now)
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
        alarm_id: 'al-fast-clear',
        rule_id: 1001,
        severity: 'CRITICAL',
        status: 'created',
        title: 'ทดสอบ ACK เร็ว',
        ts: now,
      })
      await engine.flushOnce()
      const createdMarkup = transport.tgSent[0].replyMarkup
      expect(createdMarkup).toBeDefined()

      // Alarm clears 2 seconds later before syncPendingAcks runs
      await engine.handleAlarmEvent({
        device: 'dev-1',
        device_name: 'บ่อ 1',
        alarm_id: 'al-fast-clear',
        rule_id: 1001,
        severity: 'CRITICAL',
        status: 'cleared',
        title: 'ทดสอบ ACK เร็ว',
        ts: now + 2_000,
      })
      await engine.flushOnce()

      const enqueued = await engine.syncPendingAcks()
      expect(enqueued).toBe(1)
      await engine.flushOnce()
      expect(transport.tgEdited).toHaveLength(1)
      expect(transport.tgEdited[0].text).toContain('รับทราบแล้วโดย cust@pond.th')
      expect(transport.tgEdited[0].replyMarkup).toEqual(createdMarkup)
    } finally {
      db.close()
    }
  })
})
