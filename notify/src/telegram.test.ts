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

  it('returns ok:false instead of throwing when Telegram sendMessage fetch rejects', async () => {
    const cfg = loadConfig({ TG_BOT_TOKEN: 'test-token', TG_MODE: 'poll' })
    const cause = Object.assign(new Error('Connect Timeout Error'), { code: 'UND_ERR_CONNECT_TIMEOUT' })
    const fetchErr = new TypeError('fetch failed', { cause })
    const transport = createTransport(cfg, {
      fetchFn: vi.fn().mockRejectedValue(fetchErr),
    })

    const res = await transport.sendTelegram({ chatId: '123', text: 'alarm' })
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.blocked).toBeUndefined()
      expect(res.error).toContain('UND_ERR_CONNECT_TIMEOUT')
    }
  })

  it('returns ok:false instead of throwing when Telegram editMessageText fetch rejects', async () => {
    const cfg = loadConfig({ TG_BOT_TOKEN: 'test-token', TG_MODE: 'poll' })
    const cause = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })
    const fetchErr = new TypeError('fetch failed', { cause })
    const transport = createTransport(cfg, {
      fetchFn: vi.fn().mockRejectedValue(fetchErr),
    })

    const res = await transport.editTelegramMessage({ chatId: '123', messageId: '42', text: 'acked' })
    expect(res.ok).toBe(false)
    expect(res.error).toContain('ECONNRESET')
  })

  it('forwards reply_markup when editing a Telegram message', async () => {
    const cfg = loadConfig({ TG_BOT_TOKEN: 'test-token', TG_MODE: 'poll' })
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const transport = createTransport(cfg, { fetchFn })
    const replyMarkup = { inline_keyboard: [[{ text: 'เปิดบ่อในแอป', url: 'http://192.168.1.51/pond/d1' }]] }

    const res = await transport.editTelegramMessage({
      chatId: '123',
      messageId: '42',
      text: 'acked',
      replyMarkup,
    })
    expect(res.ok).toBe(true)
    const body = JSON.parse(String((fetchFn.mock.calls[0][1] as RequestInit).body))
    expect(body.reply_markup).toEqual(replyMarkup)
  })
})
