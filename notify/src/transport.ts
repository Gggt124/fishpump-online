import net from 'node:net'
import tls from 'node:tls'
import type { NotifyConfig } from './config.js'
import type { TelegramReplyMarkup } from './format.js'

export interface SendTelegramInput {
  chatId: string
  text: string
  disableNotification?: boolean
  replyMarkup?: TelegramReplyMarkup
}

export type SendTelegramResult =
  | { ok: true; messageId: string }
  | { ok: false; blocked?: boolean; status?: number; error: string }

export interface EditTelegramInput {
  chatId: string
  messageId: string
  text: string
  replyMarkup?: TelegramReplyMarkup
}

export interface SendEmailInput {
  to: string
  subject: string
  text: string
}

export type SendEmailResult = { ok: true } | { ok: false; error: string }

export interface DryRunRecord {
  ts: number
  channel: 'telegram' | 'email'
  target: string
  action: 'send' | 'edit'
  silent?: boolean
  summary: string
}

export interface NotificationTransport {
  sendTelegram(input: SendTelegramInput): Promise<SendTelegramResult>
  editTelegramMessage(input: EditTelegramInput): Promise<{ ok: boolean; error?: string }>
  sendEmail(input: SendEmailInput): Promise<SendEmailResult>
  getDryRunCount(): number
  getDryRunLogs(): DryRunRecord[]
}

const MAX_DRYRUN_LOGS = 100

function formatFetchError(err: unknown): string {
  if (!(err instanceof Error)) return String(err)
  const cause = (err as { cause?: unknown }).cause
  if (cause && typeof cause === 'object') {
    const code = (cause as { code?: unknown }).code
    const message = (cause as { message?: unknown }).message
    if (typeof code === 'string' && code) {
      return `${err.message} (${code})`
    }
    if (typeof message === 'string' && message) {
      return `${err.message} (${message})`
    }
  }
  return err.message
}

async function readSmtpResponse(sock: net.Socket | tls.TLSSocket): Promise<{ code: number; text: string }> {
  return new Promise((resolve, reject) => {
    let buf = ''
    const onData = (chunk: Buffer) => {
      buf += chunk.toString('utf8')
      const lines = buf.split(/\r?\n/)
      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i]
        if (/^\d{3} /.test(line)) {
          cleanup()
          resolve({ code: Number(line.slice(0, 3)), text: buf.trim() })
          return
        }
      }
    }
    const onErr = (err: Error) => {
      cleanup()
      reject(err)
    }
    const onClose = () => {
      cleanup()
      reject(new Error('SMTP socket closed unexpectedly'))
    }
    const cleanup = () => {
      sock.off('data', onData)
      sock.off('error', onErr)
      sock.off('close', onClose)
    }
    sock.on('data', onData)
    sock.on('error', onErr)
    sock.on('close', onClose)
  })
}

async function smtpCommand(
  sock: net.Socket | tls.TLSSocket,
  line: string,
  expectedCodes: number[],
): Promise<string> {
  sock.write(`${line}\r\n`)
  const res = await readSmtpResponse(sock)
  if (!expectedCodes.includes(res.code)) {
    throw new Error(`SMTP error (${res.code}) on "${line.split(' ')[0]}": ${res.text}`)
  }
  return res.text
}

async function sendSmtpMail(config: NotifyConfig, input: SendEmailInput): Promise<void> {
  const implicitTls = config.smtpPort === 465
  let sock: net.Socket | tls.TLSSocket = implicitTls
    ? tls.connect({ host: config.smtpHost, port: config.smtpPort, servername: config.smtpHost })
    : net.createConnection({ host: config.smtpHost, port: config.smtpPort })

  sock.setTimeout(15_000, () => {
    sock.destroy(new Error('SMTP timeout'))
  })

  try {
    const greeting = await readSmtpResponse(sock)
    if (greeting.code !== 220) {
      throw new Error(`Unexpected SMTP greeting (${greeting.code}): ${greeting.text}`)
    }
    const ehlo = await smtpCommand(sock, 'EHLO fp-notify.local', [250])

    if (!implicitTls && /STARTTLS/i.test(ehlo)) {
      await smtpCommand(sock, 'STARTTLS', [220])
      sock = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const upgraded = tls.connect(
          { socket: sock as net.Socket, servername: config.smtpHost },
          () => resolve(upgraded),
        )
        upgraded.once('error', reject)
      })
      await smtpCommand(sock, 'EHLO fp-notify.local', [250])
    }

    if (config.smtpUser) {
      const token = Buffer.from(`\u0000${config.smtpUser}\u0000${config.smtpPass}`, 'utf8').toString('base64')
      await smtpCommand(sock, `AUTH PLAIN ${token}`, [235])
    }

    const fromAddr = /<([^>]+)>/.exec(config.smtpFrom)?.[1] ?? config.smtpFrom
    await smtpCommand(sock, `MAIL FROM:<${fromAddr}>`, [250])
    await smtpCommand(sock, `RCPT TO:<${input.to}>`, [250, 251])
    await smtpCommand(sock, 'DATA', [354])

    const safeBody = input.text.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..')
    const msg = [
      `From: ${config.smtpFrom}`,
      `To: <${input.to}>`,
      `Subject: =?UTF-8?B?${Buffer.from(input.subject, 'utf8').toString('base64')}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      safeBody,
      '.',
    ].join('\r\n')
    await smtpCommand(sock, msg, [250])
    await smtpCommand(sock, 'QUIT', [221]).catch(() => undefined)
  } finally {
    sock.destroy()
  }
}

export function createTransport(
  config: NotifyConfig,
  opts?: { fetchFn?: typeof fetch; nowFn?: () => number },
): NotificationTransport {
  const fetchFn = opts?.fetchFn ?? fetch
  const nowFn = opts?.nowFn ?? Date.now
  const dryRunLogs: DryRunRecord[] = []
  let dryRunCount = 0

  const recordDryRun = (rec: Omit<DryRunRecord, 'ts'>) => {
    dryRunCount += 1
    const full: DryRunRecord = { ts: nowFn(), ...rec }
    dryRunLogs.push(full)
    if (dryRunLogs.length > MAX_DRYRUN_LOGS) dryRunLogs.shift()
    console.log(`[dryrun][${full.channel}][${full.action}] target=${full.target} ${full.summary}`)
  }

  return {
    async sendTelegram(input) {
      if (config.tgMode === 'dryrun' || !config.tgBotToken) {
        const msgId = `dryrun-${dryRunCount + 1}`
        recordDryRun({
          channel: 'telegram',
          action: 'send',
          target: input.chatId,
          silent: input.disableNotification,
          summary: input.text.replace(/\s+/g, ' ').slice(0, 120),
        })
        return { ok: true, messageId: msgId }
      }

      const body: Record<string, unknown> = {
        chat_id: input.chatId,
        text: input.text,
        disable_notification: Boolean(input.disableNotification),
      }
      if (input.replyMarkup) {
        body.reply_markup = input.replyMarkup
      }

      let res: Response
      try {
        res = await fetchFn(`https://api.telegram.org/bot${config.tgBotToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
      } catch (err) {
        return { ok: false, error: formatFetchError(err) }
      }

      if (res.status === 403) {
        const errText = await res.text().catch(() => 'Forbidden')
        return { ok: false, blocked: true, status: 403, error: errText }
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => `HTTP ${res.status}`)
        return { ok: false, status: res.status, error: errText }
      }
      const parsed = (await res.json()) as { result?: { message_id?: number | string } }
      return {
        ok: true,
        messageId: String(parsed.result?.message_id ?? ''),
      }
    },

    async editTelegramMessage(input) {
      if (config.tgMode === 'dryrun' || !config.tgBotToken) {
        recordDryRun({
          channel: 'telegram',
          action: 'edit',
          target: `${input.chatId}:${input.messageId}`,
          summary: input.text.replace(/\s+/g, ' ').slice(0, 120),
        })
        return { ok: true }
      }

      const body: Record<string, unknown> = {
        chat_id: input.chatId,
        message_id: Number(input.messageId) || input.messageId,
        text: input.text,
      }
      if (input.replyMarkup) {
        body.reply_markup = input.replyMarkup
      }

      let res: Response
      try {
        res = await fetchFn(`https://api.telegram.org/bot${config.tgBotToken}/editMessageText`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
      } catch (err) {
        return { ok: false, error: formatFetchError(err) }
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => `HTTP ${res.status}`)
        return { ok: false, error: errText }
      }
      return { ok: true }
    },

    async sendEmail(input) {
      if (config.emailMode === 'dryrun' || !config.smtpHost) {
        recordDryRun({
          channel: 'email',
          action: 'send',
          target: input.to,
          summary: `${input.subject} :: ${input.text.replace(/\s+/g, ' ').slice(0, 80)}`,
        })
        return { ok: true }
      }

      try {
        await sendSmtpMail(config, input)
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) }
      }
    },

    getDryRunCount() {
      return dryRunCount
    },

    getDryRunLogs() {
      return [...dryRunLogs]
    },
  }
}
