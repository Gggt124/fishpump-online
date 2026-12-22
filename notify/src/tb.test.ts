import { describe, expect, it, vi } from 'vitest'
import { ThingsBoardClient } from './tb.js'

function fakeJwt(expSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({ sub: 'u@example.com', exp: expSeconds })).toString('base64url')
  return `${header}.${payload}.sig`
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('ThingsBoardClient', () => {
  it('verifies user JWT once and caches until min(5m, exp)', async () => {
    let now = 1_700_000_000_000
    const jwt = fakeJwt(Math.floor((now + 10 * 60_000) / 1000))
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      jsonRes({
        id: { id: 'u-1' },
        email: 'somchai@pond.th',
        firstName: 'Somchai',
        lastName: 'K',
        phone: '+66812345678',
        authority: 'CUSTOMER_USER',
        customerId: { id: 'c-1' },
        additionalInfo: { fishpump_role: 'family' },
      }),
    )

    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
      nowFn: () => now,
    })

    const first = await client.verifyUser(jwt)
    expect(first).toEqual({
      id: 'u-1',
      email: 'somchai@pond.th',
      firstName: 'Somchai',
      lastName: 'K',
      name: 'Somchai K',
      phone: '+66812345678',
      authority: 'CUSTOMER_USER',
      customerId: 'c-1',
      role: 'family',
    })

    // Within 5m cache window -> no extra fetch
    now += 4 * 60_000
    const second = await client.verifyUser(jwt)
    expect(second?.id).toBe('u-1')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Past 5m -> refreshes from TB
    now += 2 * 60_000
    await client.verifyUser(jwt)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('rejects 401 JWTs cleanly without caching', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => jsonRes({ message: 'Unauthorized' }, 401))
    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
      nowFn: () => 1_700_000_000_000,
    })

    expect(await client.verifyUser(fakeJwt(1_800_000_000))).toBeNull()
    expect(await client.verifyUser(fakeJwt(1_800_000_000))).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('checks device visibility using caller JWT', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonRes({ id: { id: 'dev-1' } }, 200))
      .mockResolvedValueOnce(jsonRes({ message: 'Forbidden' }, 403))
    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
    })

    expect(await client.canAccessDevice('jwt-1', 'dev-1')).toBe(true)
    expect(await client.canAccessDevice('jwt-1', 'dev-2')).toBe(false)
  })

  it('resolves pond customer + staff recipients using service account with 401 token refresh', async () => {
    let loginCount = 0
    const fetchMock = vi.fn<typeof fetch>(async (url, init) => {
      const u = String(url)
      if (u.endsWith('/api/auth/login')) {
        loginCount += 1
        return jsonRes({ token: `svc-tok-${loginCount}` })
      }
      const auth = (init?.headers as Record<string, string>)?.['X-Authorization'] ?? ''
      if (u.includes('/api/device/dev-1') && auth === 'Bearer svc-tok-1') {
        // Simulate expired cached service token on first retry case below
      }
      if (u.endsWith('/api/device/dev-1')) {
        if (loginCount === 1) {
          // Force one 401 to test refresh
          return jsonRes({ error: 'expired' }, 401)
        }
        return jsonRes({ id: { id: 'dev-1' }, customerId: { id: 'cust-1' } })
      }
      if (u.includes('/api/customer/cust-1/users')) {
        return jsonRes({
          data: [
            {
              id: { id: 'u-cust' },
              email: 'cust@pond.th',
              firstName: 'Owner',
              lastName: 'Pond',
              phone: '0811111111',
              authority: 'CUSTOMER_USER',
              customerId: { id: 'cust-1' },
            },
          ],
          hasNext: false,
        })
      }
      if (u.includes('/api/users')) {
        return jsonRes({
          data: [
            {
              id: { id: 'u-tech' },
              email: 'tech@shop.th',
              firstName: 'Tech',
              lastName: 'One',
              authority: 'TENANT_ADMIN',
              additionalInfo: { fishpump_role: 'technician', phone: '0899999999' },
            },
            {
              id: { id: 'u-svc' },
              email: 'notify@shop.th',
              firstName: 'Notify',
              lastName: 'Bot',
              authority: 'TENANT_ADMIN',
            },
          ],
          hasNext: false,
        })
      }
      return jsonRes({}, 404)
    })

    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
    })

    const people = await client.listPondPeople('dev-1')
    expect(loginCount).toBe(2)
    expect(people.map((p) => ({ id: p.id, role: p.role, phone: p.phone }))).toEqual([
      { id: 'u-cust', role: 'customer', phone: '0811111111' },
      { id: 'u-tech', role: 'technician', phone: '0899999999' },
    ])
  })

  it('detects critical or range alarm rules and fetches recent unacked critical alarms', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      const u = String(url)
      if (u.endsWith('/api/auth/login')) return jsonRes({ token: 'svc-1' })
      if (u.includes('/values/attributes/CLIENT_SCOPE')) {
        return jsonRes([
          {
            key: 'alarm_rules',
            value: [
              { id: 10, severity: 'CRITICAL', condition: 'gt' },
              { id: 20, severity: 'WARNING', condition: 'outside' },
              { id: 30, severity: 'WARNING', condition: 'gt' },
            ],
          },
        ])
      }
      if (u.includes('/api/alarms?')) {
        return jsonRes({
          data: [
            {
              id: { id: 'al-99' },
              originator: { id: 'dev-1', entityType: 'DEVICE' },
              originatorName: 'Front Pond',
              severity: 'CRITICAL',
              type: 'Pump Overcurrent',
              createdTime: 1_700_000_005_000,
              details: { rule_id: 10, value: '9.4 A' },
            },
          ],
          hasNext: false,
        })
      }
      return jsonRes({}, 404)
    })

    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
    })

    expect(await client.isRuleCriticalOrRange('dev-1', 10)).toBe(true)
    expect(await client.isRuleCriticalOrRange('dev-1', 20)).toBe(true)
    expect(await client.isRuleCriticalOrRange('dev-1', 30)).toBe(false)

    const alarms = await client.recentUnackedCriticalAlarms(1_700_000_000_000)
    expect(alarms).toEqual([
      {
        device: 'dev-1',
        device_name: 'Front Pond',
        alarm_id: 'al-99',
        rule_id: 10,
        severity: 'CRITICAL',
        status: 'created',
        title: 'Pump Overcurrent',
        value: '9.4 A',
        ack_by: null,
        ts: 1_700_000_005_000,
      },
    ])
  })

  it('reads alarm ack status and resolves ackBy from device audit logs', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      const u = String(url)
      if (u.endsWith('/api/auth/login')) return jsonRes({ token: 'svc-1' })
      if (u.includes('/api/alarm/info/al-1')) {
        return jsonRes({ acknowledged: true, cleared: false, ackTs: 1_700_000_099_000 })
      }
      if (u.includes('/api/audit/logs/entity/DEVICE/dev-1')) {
        return jsonRes({
          data: [
            {
              actionType: 'ALARM_ACK',
              userName: 'tech@shop.th',
              actionData: { entity: { id: { id: 'al-1' } } },
            },
          ],
          hasNext: false,
        })
      }
      return jsonRes({}, 404)
    })

    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
    })

    expect(await client.getAlarmAckInfo('al-1', 'dev-1')).toEqual({
      acknowledged: true,
      cleared: false,
      ackTs: 1_700_000_099_000,
      ackBy: 'tech@shop.th',
    })
  })

  it('classifies rule owners matching frontend domain/rules.ts with SERVER_SCOPE->CLIENT_SCOPE fallback and 30s cache', async () => {
    let now = 1_700_000_000_000
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/api/auth/login')) return jsonRes({ token: fakeJwt(Math.floor((now + 3600_000) / 1000)) })
      if (url.includes('/CLIENT_SCOPE?keys=alarm_rules')) {
        return jsonRes([
          {
            key: 'alarm_rules',
            value: [
              { id: 1, signal: 'pt100_temp_c', condition: 'outside', enabled: true },
              { id: 2, signal: 'water_ph', condition: 'outside', enabled: true },
              { id: 5, signal: 'pump_voltage_v', condition: 'outside', enabled: true },
              { id: 15, signal: 'water_ph', condition: 'above', enabled: true },
              { id: 16, signal: 'pump_power_w', condition: 'above', enabled: true },
              { id: 1001, signal: 'chiller_power_w', condition: 'above', enabled: true },
            ],
          },
        ])
      }
      if (url.includes('/SERVER_SCOPE?keys=rule_meta')) {
        return jsonRes([])
      }
      if (url.includes('/CLIENT_SCOPE?keys=rule_meta')) {
        return jsonRes([{ key: 'rule_meta', value: { '16': { owner: 'shop' } } }])
      }
      return jsonRes({}, 404)
    })

    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
      nowFn: () => now,
    })

    expect(await client.getRuleOwner('d1', null)).toBe('system')
    expect(await client.getRuleOwner('d1', 65001)).toBe('system')
    expect(await client.getRuleOwner('d1', 1)).toBe('range')
    expect(await client.getRuleOwner('d1', 2)).toBe('range')
    expect(await client.getRuleOwner('d1', 5)).toBe('shop')
    expect(await client.getRuleOwner('d1', 15)).toBe('customer')
    expect(await client.getRuleOwner('d1', 16)).toBe('shop')
    expect(await client.getRuleOwner('d1', 1001)).toBe('shop')

    const callsAfterFirst = fetchMock.mock.calls.length
    now += 29_000
    expect(await client.getRuleOwner('d1', 15)).toBe('customer')
    expect(fetchMock).toHaveBeenCalledTimes(callsAfterFirst)

    now += 2_000
    expect(await client.getRuleOwner('d1', 15)).toBe('customer')
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsAfterFirst)
  })

  it('falls back to ID range when ThingsBoard attribute fetch fails without caching the error', async () => {
    let fail = true
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/api/auth/login')) return jsonRes({ token: fakeJwt(Math.floor(Date.now() / 1000) + 3600) })
      if (fail) return jsonRes({ message: 'boom' }, 500)
      if (url.includes('/CLIENT_SCOPE?keys=alarm_rules')) {
        return jsonRes([{ key: 'alarm_rules', value: [{ id: 1, signal: 'pt100_temp_c', condition: 'outside', enabled: true }] }])
      }
      return jsonRes([])
    })

    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
    })

    expect(await client.getRuleOwner('d1', 1)).toBe('shop')
    expect(await client.getRuleOwner('d1', 13)).toBe('customer')
    expect(await client.getRuleOwner('d1', 1001)).toBe('shop')
    expect(await client.getRuleOwner('d1', 65001)).toBe('system')

    fail = false
    expect(await client.getRuleOwner('d1', 1)).toBe('range')
  })
})
