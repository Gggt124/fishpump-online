import type { NotifyDb } from './db.js'
import type { NotificationTransport } from './transport.js'

export interface TelegramUpdate {
  update_id: number
  message?: {
    message_id?: number
    text?: string
    chat?: { id: number | string }
    from?: { username?: string }
  }
}

export type HandleTelegramUpdateResult =
  | { handled: false }
  | { handled: true; linked: true; userId: string }
  | { handled: true; linked: false; reason: 'missing_code' | 'not_found' | 'expired' | 'used' }

export async function handleTelegramUpdate(
  db: NotifyDb,
  transport: NotificationTransport,
  update: TelegramUpdate,
  nowFn: () => number = Date.now,
): Promise<HandleTelegramUpdateResult> {
  const msg = update.message
  const text = (msg?.text ?? '').trim()
  const chatRaw = msg?.chat?.id
  if (!text || chatRaw === undefined || chatRaw === null) {
    return { handled: false }
  }

  const m = /^\/start(?:@[A-Za-z0-9_]+)?(?:\s+([A-Za-z0-9]+))?/.exec(text)
  if (!m) {
    return { handled: false }
  }

  const chatId = String(chatRaw)
  const code = m[1]
  if (!code) {
    await transport.sendTelegram({
      chatId,
      text: 'กรุณากดปุ่ม "เชื่อม Telegram" จากแอป Fishpump เพื่อรับลิงก์เชื่อมต่อ',
    })
    return { handled: true, linked: false, reason: 'missing_code' }
  }

  const username = msg?.from?.username ?? null
  const res = db.consumeLinkCode(code, chatId, username, nowFn())
  if (!res.ok) {
    const errMsg =
      res.reason === 'expired'
        ? 'รหัสเชื่อมต่อหมดอายุแล้ว กรุณากดสร้างลิงก์ใหม่จากแอป Fishpump'
        : 'รหัสเชื่อมต่อไม่ถูกต้องหรือถูกใช้งานไปแล้ว กรุณากดสร้างลิงก์ใหม่จากแอป Fishpump'
    await transport.sendTelegram({ chatId, text: errMsg })
    return { handled: true, linked: false, reason: res.reason }
  }

  await transport.sendTelegram({
    chatId,
    text: 'เชื่อมแล้ว ✓ บัญชี Telegram ของคุณพร้อมรับการแจ้งเตือนจาก Fishpump',
  })
  return { handled: true, linked: true, userId: res.userId }
}

export class TelegramPoller {
  private readonly db: NotifyDb
  private readonly transport: NotificationTransport
  private readonly token: string
  private readonly fetchFn: typeof fetch
  private running = false
  private offset = 0
  private abortController: AbortController | null = null
  private loopPromise: Promise<void> | null = null

  constructor(opts: {
    db: NotifyDb
    transport: NotificationTransport
    token: string
    fetchFn?: typeof fetch
  }) {
    this.db = opts.db
    this.transport = opts.transport
    this.token = opts.token
    this.fetchFn = opts.fetchFn ?? fetch
  }

  start(): void {
    if (this.running || !this.token) return
    this.running = true
    this.loopPromise = this.loop()
  }

  async stop(): Promise<void> {
    this.running = false
    this.abortController?.abort()
    await this.loopPromise
    this.loopPromise = null
  }

  private async loop(): Promise<void> {
    while (this.running) {
      this.abortController = new AbortController()
      try {
        const res = await this.fetchFn(
          `https://api.telegram.org/bot${this.token}/getUpdates?offset=${this.offset}&timeout=25`,
          { method: 'GET', signal: this.abortController.signal },
        )
        if (!res.ok) {
          await new Promise((r) => setTimeout(r, 3000))
          continue
        }
        const data = (await res.json()) as { ok?: boolean; result?: TelegramUpdate[] }
        if (data.ok && Array.isArray(data.result)) {
          for (const upd of data.result) {
            this.offset = Math.max(this.offset, upd.update_id + 1)
            await handleTelegramUpdate(this.db, this.transport, upd).catch((err) => {
              console.error('[tg-poller] handle update failed:', err)
            })
          }
        }
      } catch (err) {
        if (!this.running) break
        const isAbort = err instanceof Error && err.name === 'AbortError'
        if (!isAbort) {
          console.error('[tg-poller] error:', err)
          await new Promise((r) => setTimeout(r, 3000))
        }
      }
    }
  }
}
