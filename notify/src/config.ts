export type TgMode = 'poll' | 'webhook' | 'dryrun'
export type EmailMode = 'smtp' | 'dryrun'

export interface NotifyConfig {
  port: number
  dbPath: string
  tbUrl: string
  serviceUser: string
  servicePassword: string
  notifySecret: string
  appPublicUrl: string
  tgBotToken: string
  tgBotUsername: string
  tgMode: TgMode
  tgWebhookSecret: string
  smtpHost: string
  smtpPort: number
  smtpUser: string
  smtpPass: string
  smtpFrom: string
  emailMode: EmailMode
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): NotifyConfig {
  const port = Number(env.PORT) || 8787
  const dbPath = (env.DB_PATH || './data/notify.db').trim()
  const tbUrl = (env.TB_URL || 'http://localhost:8080').trim().replace(/\/+$/, '')
  const serviceUser = (env.FP_SERVICE_USER || '').trim()
  const servicePassword = env.FP_SERVICE_PASSWORD || ''
  const notifySecret = (env.FP_NOTIFY_SECRET || '').trim()
  const appPublicUrl = (env.APP_PUBLIC_URL || 'http://192.168.1.51').trim().replace(/\/+$/, '')

  const tgBotToken = (env.TG_BOT_TOKEN || '').trim()
  const tgBotUsername = (env.TG_BOT_USERNAME || 'fishpump_notify_bot').trim().replace(/^@/, '')
  const tgWebhookSecret = (env.TG_WEBHOOK_SECRET || '').trim()

  const rawMode = (env.TG_MODE || '').trim().toLowerCase()
  let tgMode: TgMode
  if (!tgBotToken) {
    tgMode = 'dryrun'
  } else if (rawMode === 'poll' || rawMode === 'webhook' || rawMode === 'dryrun') {
    tgMode = rawMode
  } else {
    tgMode = tgWebhookSecret ? 'webhook' : 'poll'
  }

  const smtpHost = (env.SMTP_HOST || '').trim()
  const smtpPort = Number(env.SMTP_PORT) || 587
  const smtpUser = (env.SMTP_USER || '').trim()
  const smtpPass = env.SMTP_PASS || ''
  const smtpFrom = (env.SMTP_FROM || 'Fishpump <noreply@fishpump.local>').trim()
  const emailMode: EmailMode = smtpHost ? 'smtp' : 'dryrun'

  return {
    port,
    dbPath,
    tbUrl,
    serviceUser,
    servicePassword,
    notifySecret,
    appPublicUrl,
    tgBotToken,
    tgBotUsername,
    tgMode,
    tgWebhookSecret,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    smtpFrom,
    emailMode,
  }
}
