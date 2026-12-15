import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { NotifyDb } from './db.js'

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('NotifyDb', () => {
  it('creates all 5 tables and configures WAL on file-backed SQLite DBs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fp-notify-db-'))
    tempDirs.push(dir)
    const dbPath = join(dir, 'nested', 'notify.db')

    const db = new NotifyDb(dbPath)
    try {
      const tables = db.listTableNames()
      expect(tables).toEqual(
        expect.arrayContaining(['telegram_links', 'link_codes', 'prefs', 'mutes', 'outbox']),
      )
      expect(db.getJournalMode().toLowerCase()).toBe('wal')
    } finally {
      db.close()
    }
  })

  it('defaults prefs and persists partial updates', () => {
    const db = new NotifyDb(':memory:')
    try {
      const initial = db.getOrCreatePrefs('user-1')
      expect(initial).toEqual({
        levels: { warning: true, info: false },
        quiet: { on: false, from: '22:00', to: '07:00' },
      })

      const updated = db.savePrefs('user-1', {
        levels: { info: true },
        quiet: { on: true, from: '23:30' },
      })
      expect(updated).toEqual({
        levels: { warning: true, info: true },
        quiet: { on: true, from: '23:30', to: '07:00' },
      })

      expect(db.getOrCreatePrefs('user-1')).toEqual(updated)
    } finally {
      db.close()
    }
  })

  it('creates single-use 16-char link codes and manages telegram link lifecycle', () => {
    const db = new NotifyDb(':memory:')
    try {
      const now = 1_700_000_000_000
      const created = db.createLinkCode('user-1', now)
      expect(created.code).toMatch(/^[A-Za-z0-9]{16}$/)
      expect(created.expiresAt).toBe(now + 10 * 60_000)

      // Consume validly
      const consumed = db.consumeLinkCode(created.code, '998877', 'alice_tg', now + 30_000)
      expect(consumed).toEqual({ ok: true, userId: 'user-1' })

      expect(db.getTelegramStatus('user-1')).toEqual({ state: 'linked', username: 'alice_tg' })
      expect(db.getTelegramLink('user-1')?.chatId).toBe('998877')

      // Reject reuse
      const reused = db.consumeLinkCode(created.code, '998877', 'alice_tg', now + 40_000)
      expect(reused).toEqual({ ok: false, reason: 'used' })

      // Reject expired
      const code2 = db.createLinkCode('user-2', now)
      const expired = db.consumeLinkCode(code2.code, '112233', 'bob_tg', now + 10 * 60_000 + 1)
      expect(expired).toEqual({ ok: false, reason: 'expired' })

      // Reject unknown
      expect(db.consumeLinkCode('NOTEXIST12345678', '1', null, now)).toEqual({
        ok: false,
        reason: 'not_found',
      })

      // Mark broken & unlink
      db.markTelegramBroken('user-1', now + 50_000)
      expect(db.getTelegramStatus('user-1')).toEqual({ state: 'broken', username: 'alice_tg' })

      db.unlinkTelegram('user-1')
      expect(db.getTelegramStatus('user-1')).toEqual({ state: 'none', username: null })
    } finally {
      db.close()
    }
  })

  it('toggles rule mutes idempotently', () => {
    const db = new NotifyDb(':memory:')
    try {
      db.setMute('user-1', 'dev-a', 101)
      db.setMute('user-1', 'dev-a', 101)
      db.setMute('user-1', 'dev-b', 202)
      expect(db.isMuted('user-1', 'dev-a', 101)).toBe(true)
      expect(db.listMutes('user-1')).toEqual([
        { deviceId: 'dev-a', ruleId: 101 },
        { deviceId: 'dev-b', ruleId: 202 },
      ])

      db.removeMute('user-1', 'dev-a', 101)
      expect(db.isMuted('user-1', 'dev-a', 101)).toBe(false)
      expect(db.listMutes('user-1')).toEqual([{ deviceId: 'dev-b', ruleId: 202 }])
    } finally {
      db.close()
    }
  })

  it('dedupes outbox entries, handles backoff retries, and resolves created Telegram receipts', () => {
    const db = new NotifyDb(':memory:')
    try {
      const now = 1_700_000_000_000
      const payload = JSON.stringify({ text: 'Pump stopped' })

      const first = db.enqueueOutbox({
        alarmId: 'alarm-1',
        deviceId: 'dev-1',
        ruleId: 10,
        userId: 'user-1',
        channel: 'telegram',
        status: 'created',
        severity: 'CRITICAL',
        payload,
        nextAt: now,
      })
      const dup = db.enqueueOutbox({
        alarmId: 'alarm-1',
        deviceId: 'dev-1',
        ruleId: 10,
        userId: 'user-1',
        channel: 'telegram',
        status: 'created',
        severity: 'CRITICAL',
        payload,
        nextAt: now,
      })

      expect(first).toBe(true)
      expect(dup).toBe(false)
      expect(db.countPendingOutbox()).toBe(1)

      const due = db.listDueOutbox(now, 10)
      expect(due).toHaveLength(1)
      expect(due[0].alarmId).toBe('alarm-1')

      db.markOutboxFailed(due[0].id, now + 30_000, 'network timeout', 1)
      expect(db.listDueOutbox(now + 1_000, 10)).toHaveLength(0)
      expect(db.listDueOutbox(now + 30_000, 10)).toHaveLength(1)

      db.markOutboxSent(due[0].id, now + 31_000, 'tg-msg-77')
      expect(db.countPendingOutbox()).toBe(0)
      expect(db.getLastDeliveryAt()).toBe(now + 31_000)

      const receipts = db.findCreatedTelegramReceipts('alarm-1')
      expect(receipts).toEqual([
        { userId: 'user-1', tgMessageId: 'tg-msg-77', payload },
      ])
    } finally {
      db.close()
    }
  })

  it('cleans up expired link codes and 90-day-old outbox rows', () => {
    const db = new NotifyDb(':memory:')
    try {
      const t0 = 1_700_000_000_000
      db.createLinkCode('user-old', t0)
      db.createLinkCode('user-fresh', t0 + 20 * 60_000)

      db.enqueueOutbox({
        alarmId: 'old-alarm',
        deviceId: 'dev-1',
        ruleId: 1,
        userId: 'u1',
        channel: 'email',
        status: 'created',
        severity: 'WARNING',
        payload: '{}',
        nextAt: t0,
      })
      const [oldRow] = db.listDueOutbox(t0, 5)
      db.markOutboxSent(oldRow.id, t0, null)

      db.enqueueOutbox({
        alarmId: 'new-alarm',
        deviceId: 'dev-1',
        ruleId: 1,
        userId: 'u1',
        channel: 'email',
        status: 'created',
        severity: 'WARNING',
        payload: '{}',
        nextAt: t0 + 95 * 86_400_000,
      })

      const cleanupTime = t0 + 91 * 86_400_000
      const stats = db.cleanupOldRecords(cleanupTime)
      expect(stats.deletedLinkCodes).toBeGreaterThanOrEqual(2)
      expect(stats.deletedOutbox).toBe(1)
      expect(db.listDueOutbox(t0 + 100 * 86_400_000, 10).map((r) => r.alarmId)).toEqual(['new-alarm'])
    } finally {
      db.close()
    }
  })
})
