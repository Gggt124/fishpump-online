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
    getRuleOwner: vi.fn(async (_dev: string, ruleId: number | null) => {
      if (ruleId === null || ruleId < 1 || ruleId >= 65_000) return 'system'
      if (ruleId <= 12 || ruleId >= 1000) return 'shop'
      return 'customer'
    }),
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

    // 1. Prefs default & update + validation
    const me0 = await (await fetch(`${base}/me/notify`, { headers: authHeaders })).json()
    expect(me0).toEqual({
      telegram: { state: 'none', username: null },
      email: 'cust@pond.th',
      onlineEnabled: true,
      defaultPondEnabled: true,
      channels: {
        telegram: { enabled: true, levels: { critical: true, warning: false, info: false } },
        email: { enabled: true, levels: { critical: true, warning: false, info: false } },
        webPush: { enabled: false, levels: { critical: true, warning: false, info: false }, available: false },
      },
      quiet: { on: false, from: '22:00', to: '07:00', includeCritical: false },
      ruleOwners: { system: true, shop: true, range: false, customer: false },
      channelStatus: { email: 'dryrun', webPush: 'pending_https' },
    })

    const badTgWarn = await fetch(`${base}/me/notify`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ channels: { telegram: { levels: { warning: true } } } }),
    })
    expect(badTgWarn.status).toBe(400)
    expect(await badTgWarn.json()).toEqual({ error: 'telegram_critical_only' })

    const badTgInfo = await fetch(`${base}/me/notify`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ channels: { telegram: { levels: { info: true } } } }),
    })
    expect(badTgInfo.status).toBe(400)
    expect(await badTgInfo.json()).toEqual({ error: 'telegram_critical_only' })

    const badWp = await fetch(`${base}/me/notify`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ channels: { webPush: { enabled: true } } }),
    })
    expect(badWp.status).toBe(400)
    expect(await badWp.json()).toEqual({ error: 'webpush_unavailable' })

    const badQuietSame = await fetch(`${base}/me/notify`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ quiet: { from: '08:00', to: '08:00' } }),
    })
    expect(badQuietSame.status).toBe(400)
    expect(await badQuietSame.json()).toEqual({ error: 'invalid_quiet_hours' })

    // Rejects when merged from equals existing to ('07:00')
    const badQuietMerged = await fetch(`${base}/me/notify`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ quiet: { from: '07:00' } }),
    })
    expect(badQuietMerged.status).toBe(400)
    expect(await badQuietMerged.json()).toEqual({ error: 'invalid_quiet_hours' })

    const me1 = await (
      await fetch(`${base}/me/notify`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({
          channels: {
            email: { enabled: true, levels: { critical: true, warning: false, info: true } },
          },
          quiet: { on: true, from: '23:00', to: '06:30', includeCritical: true },
        }),
      })
    ).json()
    expect(me1.channels.email.levels).toEqual({ critical: true, warning: false, info: true })
    expect(me1.quiet).toEqual({ on: true, from: '23:00', to: '06:30', includeCritical: true })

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

    // Pause reasons on POST /me/telegram/test (Q5)
    ctx.db.savePrefs('u-cust', { onlineEnabled: false })
    expect(await (await fetch(`${base}/me/telegram/test`, { method: 'POST', headers: authHeaders })).json()).toEqual({
      ok: true,
      deliveryPaused: true,
      pauseReason: 'online_off',
    })
    ctx.db.savePrefs('u-cust', { onlineEnabled: true, channels: { telegram: { enabled: false } } })
    expect(await (await fetch(`${base}/me/telegram/test`, { method: 'POST', headers: authHeaders })).json()).toEqual({
      ok: true,
      deliveryPaused: true,
      pauseReason: 'channel_off',
    })
    ctx.db.savePrefs('u-cust', {
      channels: { telegram: { enabled: true, levels: { critical: false } } },
    })
    expect(await (await fetch(`${base}/me/telegram/test`, { method: 'POST', headers: authHeaders })).json()).toEqual({
      ok: true,
      deliveryPaused: true,
      pauseReason: 'critical_off',
    })
    // Restore telegram critical ON for alarm event assertion below
    ctx.db.savePrefs('u-cust', {
      channels: { telegram: { enabled: true, levels: { critical: true } } },
    })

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

    // 5. Mutes are unlocked for all rule IDs including previously blocked critical/range ID 10
    const critMute = await fetch(`${base}/me/mutes/dev-1/10`, {
      method: 'PUT',
      headers: authHeaders,
    })
    expect(critMute.status).toBe(204)
    const delCritMute = await fetch(`${base}/me/mutes/dev-1/10`, {
      method: 'DELETE',
      headers: authHeaders,
    })
    expect(delCritMute.status).toBe(204)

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

  it('never leaks raw email as display name in /ponds/:id/people when user has no name', async () => {
    const ctx = setupTestServer({ canAccess: true })
    const noNameOwner: TbUserProfile = {
      id: 'u-owner',
      email: 'secret-owner@shop.th',
      firstName: '',
      lastName: '',
      name: 'secret-owner@shop.th',
      phone: null,
      authority: 'TENANT_ADMIN',
      customerId: null,
      role: 'owner',
    }
    ;(ctx.tb.listPondPeople as ReturnType<typeof vi.fn>).mockResolvedValueOnce([noNameOwner])
    const base = await ctx.listen()
    const res = await fetch(`${base}/ponds/dev-1/people`, {
      headers: { Authorization: 'Bearer valid-cust-jwt' },
    })
    const body = await res.json()
    expect(body).toEqual([{ id: 'u-owner', name: 'เจ้าของร้าน', role: 'owner', telegram: 'none' }])
    expect(JSON.stringify(body)).not.toContain('secret-owner@shop.th')
  })

  it('enforces staff-only access and CRUD on /me/ponds/*/notify', async () => {
    const ctx = setupTestServer({ canAccess: true })
    const base = await ctx.listen()
    const custHeaders = { Authorization: 'Bearer valid-cust-jwt', 'Content-Type': 'application/json' }
    const techHeaders = { Authorization: 'Bearer valid-tech-jwt', 'Content-Type': 'application/json' }
    const body = {
      enabled: true,
      levels: { critical: true, warning: true, info: false },
      ruleOwners: { system: true, shop: true, range: true, customer: false },
    }

    expect((await fetch(`${base}/me/ponds/notify`, { headers: custHeaders })).status).toBe(403)
    expect(
      (await fetch(`${base}/me/ponds/d1/notify`, { method: 'PUT', headers: custHeaders, body: JSON.stringify(body) }))
        .status,
    ).toBe(403)
    expect((await fetch(`${base}/me/ponds/d1/notify`, { method: 'DELETE', headers: custHeaders })).status).toBe(403)

    expect(await (await fetch(`${base}/me/ponds/notify`, { headers: techHeaders })).json()).toEqual([])
    const putRes = await fetch(`${base}/me/ponds/d1/notify`, {
      method: 'PUT',
      headers: techHeaders,
      body: JSON.stringify(body),
    })
    expect(putRes.status).toBe(200)
    const saved = await putRes.json()
    expect(saved).toMatchObject({ deviceId: 'd1', ...body })

    expect(await (await fetch(`${base}/me/ponds/notify`, { headers: techHeaders })).json()).toEqual([saved])
    expect((await fetch(`${base}/me/ponds/d1/notify`, { method: 'DELETE', headers: techHeaders })).status).toBe(204)
    expect(await (await fetch(`${base}/me/ponds/notify`, { headers: techHeaders })).json()).toEqual([])
  })
})
