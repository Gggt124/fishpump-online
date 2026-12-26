import { describe, expect, it, vi } from 'vitest'
import { NotifyDb } from './db.js'
import { handleTelegramUpdate } from './telegram.js'
import { createTransport } from './transport.js'
import { loadConfig } from './config.js'

describe('telegram linking & dryrun transport', () => {
  it('validates /start <code> once, links chat_id + username, replies in chat, and rejects invalid codes', async () => {
    const db = new NotifyDb(':memory:')
    const cfg = loadConfig({})
    const transport = createTransport(cfg)
    const sendSpy = vi.spyOn(transport, 'sendTelegram')
    const now = 1_700_000_000_000

    try {
      const { code } = db.createLinkCode('u-1', now)

      const res = await handleTelegramUpdate(
        db,
        transport,
        {
          update_id: 1,
          message: {
            message_id: 10,
            text: `/start ${code}`,
            chat: { id: 555666 },
            from: { username: 'pond_owner' },
          },
        },
        () => now + 1000,
      )

      expect(res).toEqual({ handled: true, linked: true, userId: 'u-1' })
      expect(db.getTelegramStatus('u-1')).toEqual({ state: 'linked', username: 'pond_owner' })
      expect(db.getTelegramLink('u-1')?.chatId).toBe('555666')
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          chatId: '555666',
          text: expect.stringContaining('เชื่อม'),
        }),
      )

      // Replay / invalid code rejected
      const bad = await handleTelegramUpdate(
        db,
        transport,
        {
          update_id: 2,
          message: {
            message_id: 11,
            text: `/start ${code}`,
            chat: { id: 777888 },
            from: { username: 'stranger' },
          },
        },
        () => now + 2000,
      )
      expect(bad).toEqual({ handled: true, linked: false, reason: 'used' })
      expect(transport.getDryRunCount()).toBe(2)
      expect(transport.getDryRunLogs()).toHaveLength(2)
    } finally {
      db.close()
    }
  })

  it('dry-run transport handles telegram + email without tokens and tracks counts', async () => {
    const cfg = loadConfig({})
    expect(cfg.tgMode).toBe('dryrun')
    expect(cfg.emailMode).toBe('dryrun')

    const transport = createTransport(cfg)
    const tgRes = await transport.sendTelegram({ chatId: '123', text: 'hello' })
    const mailRes = await transport.sendEmail({ to: 'a@b.th', subject: 'sub', text: 'body' })

    expect(tgRes).toMatchObject({ ok: true })
    expect(mailRes).toEqual({ ok: true })
    expect(transport.getDryRunCount()).toBe(2)
    expect(transport.getDryRunLogs().map((l) => l.channel)).toEqual(['telegram', 'email'])
  })
})
