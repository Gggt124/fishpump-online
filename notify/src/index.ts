import dns from 'node:dns'
import net from 'node:net'
import { loadConfig } from './config.js'
import { NotifyDb } from './db.js'
import { OutboxEngine } from './outbox.js'
import { createNotifyServer } from './server.js'
import { ThingsBoardClient } from './tb.js'
import { TelegramPoller } from './telegram.js'
import { createTransport } from './transport.js'

// Docker bridge networks without IPv6 default routes hit Node's 250 ms Happy Eyeballs timeout on api.telegram.org.
dns.setDefaultResultOrder('ipv4first')
net.setDefaultAutoSelectFamily(false)

const OUTBOX_INTERVAL_MS = 10_000
const CLEANUP_INTERVAL_MS = 3_600_000

async function main() {
  const config = loadConfig()
  const db = new NotifyDb(config.dbPath)
  const tb = new ThingsBoardClient({
    tbUrl: config.tbUrl,
    serviceUser: config.serviceUser,
    servicePassword: config.servicePassword,
  })
  const transport = createTransport(config)
  const outbox = new OutboxEngine({
    db,
    tb,
    transport,
    appPublicUrl: config.appPublicUrl,
  })

  const server = createNotifyServer({ config, db, tb, transport, outbox })
  const poller =
    config.tgMode === 'poll' && config.tgBotToken
      ? new TelegramPoller({ db, transport, token: config.tgBotToken })
      : null

  await new Promise<void>((resolve) => {
    server.listen(config.port, '0.0.0.0', () => resolve())
  })
  console.log(
    `[fp-notify] listening on :${config.port} (tg=${config.tgMode}, email=${config.emailMode}, tb=${config.tbUrl})`,
  )

  poller?.start()

  if (config.serviceUser && config.servicePassword) {
    void outbox
      .recoverRecentCriticalAlarms()
      .then((count) => {
        if (count > 0) console.log(`[fp-notify] boot recovery enqueued ${count} critical alarm(s)`)
      })
      .catch((err) => {
        console.warn('[fp-notify] boot recovery skipped:', err instanceof Error ? err.message : err)
      })
  }

  let flushing = false
  const outboxTimer = setInterval(() => {
    if (flushing) return
    flushing = true
    void (async () => {
      if (config.serviceUser && config.servicePassword) {
        await outbox.syncPendingAcks().catch((err) => {
          console.warn('[fp-notify] ack sync skipped:', err instanceof Error ? err.message : err)
        })
      }
      await outbox.flushOnce()
    })()
      .catch((err) => console.error('[fp-notify] outbox flush error:', err))
      .finally(() => {
        flushing = false
      })
  }, OUTBOX_INTERVAL_MS)

  const cleanupTimer = setInterval(() => {
    try {
      const stats = db.cleanupOldRecords()
      if (stats.deletedLinkCodes > 0 || stats.deletedOutbox > 0) {
        console.log(
          `[fp-notify] cleanup link_codes=${stats.deletedLinkCodes} outbox=${stats.deletedOutbox}`,
        )
      }
    } catch (err) {
      console.error('[fp-notify] cleanup error:', err)
    }
  }, CLEANUP_INTERVAL_MS)

  const shutdown = async (signal: string) => {
    console.log(`[fp-notify] shutting down on ${signal}`)
    clearInterval(outboxTimer)
    clearInterval(cleanupTimer)
    await poller?.stop()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    db.close()
    process.exit(0)
  }

  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
}

void main().catch((err) => {
  console.error('[fp-notify] fatal startup error:', err)
  process.exit(1)
})
