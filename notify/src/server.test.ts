import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadConfig } from './config.js'
import { NotifyDb } from './db.js'
import { OutboxEngine } from './outbox.js'
import { createNotifyServer } from './server.js'
import type { ThingsBoardClient } from './tb.js'
import { createTransport } from './transport.js'
import type { TbUserProfile } from './types.js'

const cleanups: Array<() => Promise<void>> = []

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()!()
  }
})

function setupTestServer(opts?: { canAccess?: boolean; criticalOrRangeRuleIds?: number[] }) {
  const db = new NotifyDb(':memory:')
  const cfg = loadConfig({
    PORT: '0',
    FP_NOTIFY_SECRET: 'test-fp-secret',
    TG_WEBHOOK_SECRET: 'test-tg-secret',
    TG_BOT_USERNAME: 'fishpump_test_bot',
    APP_PUBLIC_URL: 'http://192.168.1.51',
  })

  const custUser: TbUserProfile = {
    id: 'u-cust',
    email: 'cust@pond.th',
    firstName: 'Pond',
    lastName: 'Owner',
    name: 'Pond Owner',
    phone: '0811112222',
    authority: 'CUSTOMER_USER',
    customerId: 'c1',
    role: 'customer',
  }
  const techUser: TbUserProfile = {
    id: 'u-tech',
    email: 'tech@shop.th',
    firstName: 'Tech',
    lastName: 'One',
    name: 'Tech One',
    phone: '0899998888',
    authority: 'TENANT_ADMIN',
    customerId: null,
    role: 'technician',
  }

  const criticalSet = new Set(opts?.criticalOrRangeRuleIds ?? [10, 20])
  const tb = {
    verifyUser: vi.fn(async (jwt: string) => {
      if (jwt === 'valid-cust-jwt') return custUser
      if (jwt === 'valid-tech-jwt') return techUser
      return null
    }),
    canAccessDevice: vi.fn(async () => opts?.canAccess ?? true),
    listPondPeople: vi.fn(async () => [custUser, techUser]),
    isRuleCriticalOrRange: vi.fn(async (_dev: string, ruleId: number) => criticalSet.has(ruleId)),
    recentUnackedCriticalAlarms: vi.fn(async () => []),
  } as unknown as ThingsBoardClient

  const transport = createTransport(cfg)
  const outbox = new OutboxEngine({
    db,
    tb,
    transport,
    appPublicUrl: cfg.appPublicUrl,
  })
  const server = createNotifyServer({ config: cfg, db, tb, transport, outbox })

  return {
    db,
    cfg,
    tb,
    transport,
    outbox,
    server,
    async listen(): Promise<string> {
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      const addr = server.address() as AddressInfo
      const baseUrl = `http://127.0.0.1:${addr.port}`
      cleanups.push(async () => {
        await new Promise<void>((resolve) => server.close(() => resolve()))
        db.close()
      })
      return baseUrl
    },
  }
}

describe('fp-notify HTTP server', () => {
  it('enforces auth secrets on /me/*, /events/alarm, and /tg/webhook', async () => {
    const base = await setupTestServer().listen()

    const noJwt = await fetch(`${base}/me/notify`)
    expect(noJwt.status).toBe(401)

    const badJwt = await fetch(`${base}/me/notify`, {
      headers: { Authorization: 'Bearer nope' },
    })
    expect(badJwt.status).toBe(401)

    const badSecret = await fetch(`${base}/events/alarm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FP-Secret': 'wrong' },
      body: JSON.stringify({ device: 'd1', alarm_id: 'a1', status: 'created' }),
    })
    expect(badSecret.status).toBe(403)

    const badTgSecret = await fetch(`${base}/tg/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'wrong' },
      body: JSON.stringify({ update_id: 1 }),
    })
    expect(badTgSecret.status).toBe(403)

    const badJson = await fetch(`${base}/me/notify`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer valid-cust-jwt', 'Content-Type': 'application/json' },
      body: '{bad',
    })
    expect(badJson.status).toBe(400)
  })

  it('serves /me/*, telegram link via /tg/webhook, /me/mutes, /ponds/:id/people, /events/alarm, and /health', async () => {
    const ctx = setupTestServer({ canAccess: true, criticalOrRangeRuleIds: [10, 20] })
    const base = await ctx.listen()
    const authHeaders = {
      Authorization: 'Bearer valid-cust-jwt',
      'Content-Type': 'application/json',
    }

    // 1. Prefs default & update (ignores critical)
    const me0 = await (await fetch(`${base}/me/notify`, { headers: authHeaders })).json()
    expect(me0).toEqual({
      telegram: { state: 'none', username: null },
      email: 'cust@pond.th',
      levels: { warning: true, info: false },
      quiet: { on: false, from: '22:00', to: '07:00' },
    })

    const me1 = await (
      await fetch(`${base}/me/notify`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          levels: { warning: false, info: true, critical: false },
          quiet: { on: true, from: '23:00', to: '06:30' },
        }),
      })
    ).json()
    expect(me1.levels).toEqual({ warning: false, info: true })
    expect(me1.quiet).toEqual({ on: true, from: '23:00', to: '06:30' })

    // 2. Test Telegram before linking
    const testUnlinked = await (
      await fetch(`${base}/me/telegram/test`, { method: 'POST', headers: authHeaders })
    ).json()
    expect(testUnlinked).toEqual({ ok: false, error: 'not_linked' })

    // 3. Link Telegram & simulate /tg/webhook /start <code>
    const linkRes = await (
      await fetch(`${base}/me/telegram/link`, { method: 'POST', headers: authHeaders })
    ).json()
    expect(linkRes.url).toMatch(/^https:\/\/t\.me\/fishpump_test_bot\?start=[A-Za-z0-9]{16}$/)
    const code = new URL(linkRes.url).searchParams.get('start')!

    const hookRes = await fetch(`${base}/tg/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Telegram-Bot-Api-Secret-Token': 'test-tg-secret',
      },
      body: JSON.stringify({
        update_id: 10,
        message: {
          message_id: 1,
          text: `/start ${code}`,
          chat: { id: 424242 },
          from: { username: 'pond_king' },
        },
      }),
    })
    expect(hookRes.status).toBe(200)

    const tgStatus = await (await fetch(`${base}/me/telegram`, { headers: authHeaders })).json()
    expect(tgStatus).toEqual({ state: 'linked', username: 'pond_king' })

    const testLinked = await (
      await fetch(`${base}/me/telegram/test`, { method: 'POST', headers: authHeaders })
    ).json()
    expect(testLinked).toEqual({ ok: true })

    // 4. People omits email and phone
    const people = await (
      await fetch(`${base}/ponds/dev-1/people`, { headers: authHeaders })
    ).json()
    expect(people).toEqual([
      { id: 'u-cust', name: 'Pond Owner', role: 'customer', telegram: 'linked' },
      { id: 'u-tech', name: 'Tech One', role: 'technician', telegram: 'none' },
    ])
    expect(JSON.stringify(people)).not.toContain('cust@pond.th')
    expect(JSON.stringify(people)).not.toContain('0811112222')

    // 5. Mutes reject critical/range rules and allow warning rules
    const badMute = await fetch(`${base}/me/mutes/dev-1/10`, {
      method: 'PUT',
      headers: authHeaders,
    })
    expect(badMute.status).toBe(400)
    expect(await badMute.json()).toEqual({ error: 'cannot_mute_critical_or_range' })

    const okMute = await fetch(`${base}/me/mutes/dev-1/30`, {
      method: 'PUT',
      headers: authHeaders,
    })
    expect(okMute.status).toBe(204)
    expect(await (await fetch(`${base}/me/mutes`, { headers: authHeaders })).json()).toEqual([
      { deviceId: 'dev-1', ruleId: 30 },
    ])
    const delMute = await fetch(`${base}/me/mutes/dev-1/30`, {
      method: 'DELETE',
      headers: authHeaders,
    })
    expect(delMute.status).toBe(204)
    expect(await (await fetch(`${base}/me/mutes`, { headers: authHeaders })).json()).toEqual([])

    // 6. Alarm event ingests & dry-runs delivery
    const alarmRes = await fetch(`${base}/events/alarm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-FP-Secret': 'test-fp-secret',
      },
      body: JSON.stringify({
        device: 'dev-1',
        device_name: 'บ่อหน้าบ้าน',
        alarm_id: 'al-http-1',
        rule_id: 10,
        severity: 'CRITICAL',
        status: 'created',
        title: 'ปั๊มหยุดทำงาน',
        value: '0 A',
        ts: Date.now(),
      }),
    })
    expect(alarmRes.status).toBe(200)
    const alarmJson = await alarmRes.json()
    expect(alarmJson.enqueued).toBe(3) // cust tg + cust email + tech email

    const health = await (await fetch(`${base}/health`)).json()
    expect(health).toMatchObject({
      ok: true,
      mode: { telegram: 'dryrun', email: 'dryrun' },
      queuePending: 0,
    })
    expect(health.dryRunCount).toBeGreaterThanOrEqual(5)
    expect(typeof health.lastDeliveryAt).toBe('number')

    // 7. Unlink
    const delTg = await fetch(`${base}/me/telegram`, { method: 'DELETE', headers: authHeaders })
    expect(delTg.status).toBe(204)
    expect(await (await fetch(`${base}/me/telegram`, { headers: authHeaders })).json()).toEqual({
      state: 'none',
      username: null,
    })
  })

  it('returns 403 on pond routes when caller cannot access device', async () => {
    const base = await setupTestServer({ canAccess: false }).listen()
    const headers = { Authorization: 'Bearer valid-cust-jwt' }

    const people = await fetch(`${base}/ponds/other-dev/people`, { headers })
    expect(people.status).toBe(403)

    const mute = await fetch(`${base}/me/mutes/other-dev/30`, { method: 'PUT', headers })
    expect(mute.status).toBe(403)
  })
})
