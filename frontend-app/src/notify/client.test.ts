import { createNotifyClient, isNotifyUnavailable, NotifyError, NotifyUnavailableError } from './client'

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('NotifyClient', () => {
  test('calls all endpoints with Bearer JWT and returns parsed responses', async () => {
    const calls: Array<{ url: string; method: string; auth: string | null; body?: string }> = []
    const sampleMe = (over?: Record<string, unknown>) => ({
      telegram: { state: 'linked', username: 'somchai' },
      email: 'a@b.c',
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
      ...over,
    })
    const sampleOverride = {
      deviceId: 'd/1',
      enabled: true,
      levels: { critical: true, warning: true, info: false },
      ruleOwners: { system: true, shop: true, range: true, customer: false },
      updatedAt: 1700000000000,
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      calls.push({ url, method: init?.method ?? 'GET', auth: headers.get('Authorization'), body: typeof init?.body === 'string' ? init.body : undefined })
      if (url === '/notify/me/notify' && init?.method === 'PUT') {
        return jsonRes(sampleMe({ onlineEnabled: false, quiet: { on: true, from: '22:00', to: '06:00', includeCritical: true } }))
      }
      if (url === '/notify/me/notify') {
        return jsonRes(sampleMe())
      }
      if (url === '/notify/me/ponds/notify') return jsonRes([sampleOverride])
      if (url === '/notify/me/ponds/d%2F1/notify' && init?.method === 'PUT') return jsonRes(sampleOverride)
      if (url === '/notify/me/ponds/d%2F1/notify' && init?.method === 'DELETE') return new Response(null, { status: 204 })
      if (url === '/notify/me/telegram/link') return jsonRes({ url: 'https://t.me/fishpump_bot?start=tok1', expiresAt: 1700000600000 })
      if (url === '/notify/me/telegram' && init?.method === 'DELETE') return jsonRes({ ok: true })
      if (url === '/notify/me/telegram') return jsonRes({ state: 'linked', username: 'somchai' })
      if (url === '/notify/me/telegram/test') return jsonRes({ ok: true, deliveryPaused: true, pauseReason: 'online_off' })
      if (url === '/notify/me/mutes') return jsonRes([{ deviceId: 'd1', ruleId: 13 }])
      if (url.startsWith('/notify/me/mutes/d%2F1/13')) return new Response(null, { status: 204 })
      if (url === '/notify/ponds/d1/people') return jsonRes({ people: [{ id: 'u1', name: 'สมชาย', role: 'customer', telegram: 'linked' }] })
      return jsonRes({}, 404)
    })

    const client = createNotifyClient({ token: async () => 'jwt-1', fetch: fetchMock as unknown as typeof fetch })

    const me = await client.me()
    expect(me.telegram.username).toBe('somchai')
    expect(me.channels.email.levels.warning).toBe(false)
    expect(me.channelStatus.webPush).toBe('pending_https')

    const updated = await client.savePrefs({ onlineEnabled: false, quiet: { on: true, from: '22:00', to: '06:00', includeCritical: true } })
    expect(updated.onlineEnabled).toBe(false)
    expect(updated.quiet.includeCritical).toBe(true)

    expect(await client.pondPrefs()).toEqual([sampleOverride])
    expect(
      await client.savePondPref('d/1', {
        enabled: true,
        levels: { critical: true, warning: true, info: false },
        ruleOwners: { system: true, shop: true, range: true, customer: false },
      }),
    ).toEqual(sampleOverride)
    await client.resetPondPref('d/1')

    const link = await client.linkTelegram()
    expect(link.url).toContain('t.me/')

    expect(await client.telegram()).toEqual({ state: 'linked', username: 'somchai' })
    expect(await client.testTelegram()).toEqual({ ok: true, deliveryPaused: true, pauseReason: 'online_off' })
    await client.unlinkTelegram()
    expect(await client.mutes()).toEqual([{ deviceId: 'd1', ruleId: 13 }])
    await client.setMute('d/1', 13, true)
    await client.setMute('d/1', 13, false)
    expect(await client.people('d1')).toEqual([{ id: 'u1', name: 'สมชาย', role: 'customer', telegram: 'linked' }])

    expect(calls.every((c) => c.auth === 'Bearer jwt-1')).toBe(true)
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /notify/me/notify',
      'PUT /notify/me/notify',
      'GET /notify/me/ponds/notify',
      'PUT /notify/me/ponds/d%2F1/notify',
      'DELETE /notify/me/ponds/d%2F1/notify',
      'POST /notify/me/telegram/link',
      'GET /notify/me/telegram',
      'POST /notify/me/telegram/test',
      'DELETE /notify/me/telegram',
      'GET /notify/me/mutes',
      'PUT /notify/me/mutes/d%2F1/13',
      'DELETE /notify/me/mutes/d%2F1/13',
      'GET /notify/ponds/d1/people',
    ])
  })

  test('refreshes token and retries once on 401, then throws NotifyError if still 401', async () => {
    let n = 0
    const token = vi.fn(async () => (++n === 1 ? 'stale-jwt' : 'fresh-jwt'))
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get('Authorization')
      if (auth === 'Bearer stale-jwt') return jsonRes({ error: 'unauthorized' }, 401)
      return jsonRes({ state: 'none', username: null })
    })
    const client = createNotifyClient({ token, fetch: fetchMock as unknown as typeof fetch })
    expect(await client.telegram()).toEqual({ state: 'none', username: null })
    expect(token).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    const always401 = vi.fn(async () => jsonRes({ error: 'unauthorized' }, 401))
    const failing = createNotifyClient({ token: async () => 'bad', fetch: always401 as unknown as typeof fetch })
    await expect(failing.me()).rejects.toMatchObject({ name: 'NotifyError', status: 401 })
    expect(always401).toHaveBeenCalledTimes(2)
    expect(new NotifyError(401, 'unauthorized').status).toBe(401)
  })

  test('throws NotifyUnavailableError on network failure, 502, or 503', async () => {
    const netClient = createNotifyClient({
      token: async () => 'jwt',
      fetch: (async () => {
        throw new TypeError('Failed to fetch')
      }) as unknown as typeof fetch,
    })
    await expect(netClient.me()).rejects.toBeInstanceOf(NotifyUnavailableError)

    for (const status of [502, 503]) {
      const errClient = createNotifyClient({
        token: async () => 'jwt',
        fetch: (async () => jsonRes({}, status)) as unknown as typeof fetch,
      })
      try {
        await errClient.me()
        throw new Error('expected throw')
      } catch (e) {
        expect(isNotifyUnavailable(e)).toBe(true)
      }
    }
  })
})
