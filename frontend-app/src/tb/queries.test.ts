import { createFakeFetch } from '@/test/fakeFetch'
import { createSocketFactory } from '@/test/fakeSocket'
import { createTbClient } from './client'
import { pondTech, type TbAlarm } from './queries'
import type { TbUser } from './types'

const customer: TbUser = { id: 'u1', email: 'a@b.co', authority: 'CUSTOMER_USER', customerId: 'c1', firstName: null, tenantId: 't1', fishpumpRole: null }
const tenant: TbUser = { ...customer, authority: 'TENANT_ADMIN', customerId: null }

function setup(routes: Parameters<typeof createFakeFetch>[0]) {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const ff = createFakeFetch(routes)
  const sf = createSocketFactory()
  const tb = createTbClient({ fetch: ff.fetch, storage: localStorage, socket: sf.socket, origin: 'https://pond.example' })
  return { ff, sf, tb }
}

const page = (data: unknown[]) => ({ data, totalPages: 1, totalElements: data.length, hasNext: false })

test('listPonds uses the customer path for customers', async () => {
  const { ff, tb } = setup({
    'GET /api/customer/c1/devices': { body: page([{ id: { id: 'd1' }, name: 'fishpump-1de564', label: 'บ่อหน้าบ้าน' }]) },
  })
  expect(await tb.listPonds(customer)).toEqual([{ id: 'd1', name: 'fishpump-1de564', label: 'บ่อหน้าบ้าน' }])
  expect(ff.calls[0].url).toContain('type=fishpump')
  expect(ff.calls[0].url).toContain('pageSize=100')
})

test('listPonds uses the tenant path for tenant admins and treats an empty label as none', async () => {
  const { ff, tb } = setup({
    'GET /api/tenant/devices': { body: page([{ id: { id: 'd2' }, name: 'fishpump-aa', label: '' }]) },
  })
  expect(await tb.listPonds(tenant)).toEqual([{ id: 'd2', name: 'fishpump-aa', label: null }])
  expect(ff.calls[0].path).toBe('/api/tenant/devices')
})

test('listPonds returns empty and never calls tenant devices when a customer has no customerId', async () => {
  const { ff, tb } = setup({})
  expect(await tb.listPonds({ ...customer, customerId: null })).toEqual([])
  expect(ff.calls).toHaveLength(0)
})

test('activeAlarms maps details.name and details.rule_id', async () => {
  const { ff, tb } = setup({
    'GET /api/alarm/DEVICE/d1': {
      body: page([
        { id: { id: 'a1' }, type: 'rule_65001', severity: 'CRITICAL', acknowledged: false, startTs: 5, details: { name: 'ปั๊มน้ำเดินแห้ง', rule_id: 65001 } },
        { id: { id: 'a2' }, type: 'rule_3', severity: 'WARNING', acknowledged: true, startTs: 6, details: null },
      ]),
    },
  })
  expect(await tb.activeAlarms('d1')).toEqual([
    { id: 'a1', type: 'rule_65001', severity: 'CRITICAL', acknowledged: false, startTs: 5, name: 'ปั๊มน้ำเดินแห้ง', ruleId: 65001, deviceId: '', signal: null, value: null, status: 'ACTIVE', clearTs: null, shopAck: null },
    { id: 'a2', type: 'rule_3', severity: 'WARNING', acknowledged: true, startTs: 6, name: null, ruleId: 3, deviceId: '', signal: null, value: null, status: 'ACTIVE', clearTs: null, shopAck: null },
  ])
  expect(ff.calls[0].url).toContain('searchStatus=ACTIVE')
})

test('history parses string values to numbers and booleans', async () => {
  const { ff, tb } = setup({
    'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': {
      body: { water_ph: [{ ts: 1, value: '7.5' }, { ts: 2, value: '7.6' }], relay1_on: [{ ts: 1, value: 'true' }] },
    },
  })
  const h = await tb.history('d1', ['water_ph', 'relay1_on', 'flow_on'], 0, 10)
  expect(h).toEqual({
    water_ph: [{ ts: 1, value: 7.5 }, { ts: 2, value: 7.6 }],
    relay1_on: [{ ts: 1, value: true }],
    flow_on: [],
  })
  const url = ff.calls[0].url
  expect(url).toContain('keys=water_ph%2Crelay1_on%2Cflow_on')
  expect(url).toContain('startTs=0')
  expect(url).toContain('endTs=10')
  expect(url).toContain('orderBy=ASC')
})

test('history sorts points oldest first even if ThingsBoard does not', async () => {
  const { tb } = setup({
    'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': { body: { water_ph: [{ ts: 2, value: '7' }, { ts: 1, value: '6' }] } },
  })
  expect((await tb.history('d1', ['water_ph'], 0, 10)).water_ph.map((p) => p.ts)).toEqual([1, 2])
})

test('alarmCountSince reads totalElements of the type since a time', async () => {
  const { ff, tb } = setup({ 'GET /api/v2/alarm/DEVICE/d1': { body: { data: [], totalElements: 3 } } })
  expect(await tb.alarmCountSince('d1', 'rule_65001', 1000)).toBe(3)
  expect(ff.calls[0].url).toContain('typeList=rule_65001')
  expect(ff.calls[0].url).toContain('startTime=1000')
})

test('shopContact reads the customer attributes', async () => {
  const { tb } = setup({
    'GET /api/plugins/telemetry/CUSTOMER/c1/values/attributes/SERVER_SCOPE': {
      body: [{ key: 'shop_name', value: 'ร้านปลา', lastUpdateTs: 1 }, { key: 'shop_phone', value: '0812345678', lastUpdateTs: 1 }],
    },
  })
  expect(await tb.shopContact('c1')).toEqual({ name: 'ร้านปลา', phone: '0812345678' })
})

test('shopContact reads a tel: phone, and a phone ThingsBoard turned into a number as none', async () => {
  for (const [stored, phone] of [['tel:0812345678', '0812345678'], [812345678, null]] as const) {
    const { tb } = setup({
      'GET /api/plugins/telemetry/CUSTOMER/c1/values/attributes/SERVER_SCOPE': { body: [{ key: 'shop_phone', value: stored }] },
    })
    expect((await tb.shopContact('c1')).phone).toBe(phone)
  }
})

test('shopContact returns nulls when the attributes are missing', async () => {
  const { tb } = setup({ 'GET /api/plugins/telemetry/CUSTOMER/c1/values/attributes/SERVER_SCOPE': { body: [] } })
  expect(await tb.shopContact('c1')).toEqual({ name: null, phone: null })
})

test('shopContact returns nulls when the customer cannot be read', async () => {
  const { tb } = setup({ 'GET /api/plugins/telemetry/CUSTOMER/c1/values/attributes/SERVER_SCOPE': { status: 403, body: {} } })
  expect(await tb.shopContact('c1')).toEqual({ name: null, phone: null })
})

test('subscribe opens the socket on the same origin over wss', async () => {
  const { sf, tb } = setup({})
  const stop = tb.subscribe('d1', () => {})
  await new Promise((r) => setTimeout(r, 0))
  expect(sf.last().url).toBe('wss://pond.example/api/ws')
  stop()
})

test('rpc goes through the policy check', async () => {
  const { ff, tb } = setup({})
  expect(await tb.rpc('d1', 'water.offset', { ph_offset: 1 })).toMatchObject({ ok: false, error: 'not_allowed' })
  expect(ff.calls).toHaveLength(0)
})

test('snapshot reads the latest telemetry and both attribute scopes over REST', async () => {
  const { tb } = setup({
    'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': { body: { water_ph: [{ ts: 5, value: '7.6' }] } },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/CLIENT_SCOPE': { body: [{ key: 'contract_version', value: 2, lastUpdateTs: 3 }] },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/SERVER_SCOPE': { body: [{ key: 'active', value: false, lastUpdateTs: 4 }] },
  })
  expect(await tb.snapshot('d1')).toEqual({
    telemetry: { water_ph: { ts: 5, value: 7.6 } },
    client: { contract_version: { ts: 3, value: 2 } },
    server: { active: { ts: 4, value: false } },
  })
})

test('snapshot keeps going without client attributes', async () => {
  const { tb } = setup({
    'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': { body: { water_ph: [{ ts: 5, value: '7.6' }] } },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/CLIENT_SCOPE': { status: 500, body: {} },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/SERVER_SCOPE': { body: [{ key: 'active', value: true, lastUpdateTs: 4 }] },
  })
  expect((await tb.snapshot('d1')).client).toEqual({})
})

test.each(['timeseries', 'attributes/SERVER_SCOPE'])('snapshot rejects when the %s read fails, so a failure never looks like "no data"', async (part) => {
  const routes: Record<string, object> = {
    'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': { body: { water_ph: [{ ts: 5, value: '7.6' }] } },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/CLIENT_SCOPE': { body: [] },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/SERVER_SCOPE': { body: [{ key: 'active', value: true, lastUpdateTs: 4 }] },
  }
  routes[`GET /api/plugins/telemetry/DEVICE/d1/values/${part}`] = { status: 502, body: {} }
  const { tb } = setup(routes)
  await expect(tb.snapshot('d1')).rejects.toThrow()
})

test('aggHistory asks ThingsBoard to aggregate and keys buckets by their start', async () => {
  const { ff, tb } = setup({
    'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': {
      body: { water_ph: [{ ts: 1_150_000, value: '7.6' }, { ts: 1_450_000, value: 'x' }] },
    },
  })
  const r = await tb.aggHistory('d1', ['water_ph'], 1_000_000, 1_600_000, 300_000, 'AVG')
  const q = new URL(ff.calls[0].url, 'http://app.test').searchParams
  expect(Object.fromEntries(q)).toMatchObject({
    keys: 'water_ph', startTs: '1000000', endTs: '1600000', agg: 'AVG', interval: '300000',
    intervalType: 'MILLISECONDS', limit: '1000', orderBy: 'ASC', useStrictDataTypes: 'false',
  })
  expect(r.water_ph).toEqual([{ ts: 1_000_000, value: 7.6 }])
})

test('aggHistory gives an empty list for a key ThingsBoard has no buckets for', async () => {
  const { tb } = setup({ 'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': { body: {} } })
  expect(await tb.aggHistory('d1', ['water_ph'], 0, 10, 5, 'MAX')).toEqual({ water_ph: [] })
})

test('shopContact reads shop_info JSON fields alongside shop_name and shop_phone', async () => {
  const { tb } = setup({
    'GET /api/plugins/telemetry/CUSTOMER/c1/values/attributes/SERVER_SCOPE': {
      body: [
        { key: 'shop_name', value: 'ร้านปลา', lastUpdateTs: 1 },
        { key: 'shop_phone', value: 'tel:0812345678', lastUpdateTs: 1 },
        { key: 'shop_info', value: JSON.stringify({ since: 'ต.ค. 2568', hours: '09:00–18:00', after_hours: '24 ชม.' }), lastUpdateTs: 1 },
      ],
    },
  })
  expect(await tb.shopContact('c1')).toEqual({
    name: 'ร้านปลา',
    phone: '0812345678',
    since: 'ต.ค. 2568',
    hours: '09:00–18:00',
    afterHours: '24 ชม.',
  })
})

test('shopContact reads contact channels from shop_info, and treats a plain-text shop_info as the contact message', async () => {
  const { tb } = setup({
    'GET /api/plugins/telemetry/CUSTOMER/c1/values/attributes/SERVER_SCOPE': {
      body: [
        { key: 'shop_name', value: 'ร้านปลา' },
        { key: 'shop_phone', value: 'tel:0812345678' },
        {
          key: 'shop_info',
          value: JSON.stringify({
            contact: 'เปิดทุกวัน 09:00–18:00\nLine: @fish',
            facebook: 'https://facebook.com/fish',
            line: '@fish',
          }),
        },
      ],
    },
  })
  expect(await tb.shopContact('c1')).toEqual({
    name: 'ร้านปลา',
    phone: '0812345678',
    since: null,
    hours: null,
    afterHours: null,
    contact: 'เปิดทุกวัน 09:00–18:00\nLine: @fish',
    facebook: 'https://facebook.com/fish',
    line: '@fish',
  })

  const plain = setup({
    'GET /api/plugins/telemetry/CUSTOMER/c1/values/attributes/SERVER_SCOPE': {
      body: [{ key: 'shop_info', value: 'โทรได้ทุกวัน ถ้าไม่รับฝากข้อความไว้' }],
    },
  }).tb
  expect(await plain.shopContact('c1')).toEqual({ name: null, phone: null, contact: 'โทรได้ทุกวัน ถ้าไม่รับฝากข้อความไว้' })
})

test('snapshot fetches tech key on SERVER_SCOPE and pondTech extracts technician info', async () => {
  const { ff, tb } = setup({
    'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': { body: {} },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/CLIENT_SCOPE': { body: [] },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/SERVER_SCOPE': {
      body: [{ key: 'tech', value: { name: 'ช่างเอ', phone: 'tel:0891112222' }, lastUpdateTs: 1 }],
    },
  })
  const snap = await tb.snapshot('d1')
  expect(ff.calls.some((c) => c.url.includes('keys=active%2Crule_meta%2Ctech') || c.url.includes('keys=active,rule_meta,tech'))).toBe(true)
  expect(pondTech(snap)).toEqual({ name: 'ช่างเอ', phone: '0891112222' })
})

test('clearedAlarms reads the v2 list with CLEARED and maps originator, signal, value and clearTs', async () => {
  const { ff, tb } = setup({
    'GET /api/v2/alarm/DEVICE/d1': {
      body: page([
        {
          id: { id: 'a1' }, originator: { id: 'd1' }, type: 'rule_2', severity: 'MAJOR', acknowledged: true,
          status: 'CLEARED_ACK', startTs: 5, clearTs: 9, details: { name: 'ph ต่ำ', rule_id: 2, signal: 'water_ph', value: 6.1 },
        },
      ]),
    },
  })
  expect(await tb.clearedAlarms('d1', 1)).toEqual([
    {
      id: 'a1', type: 'rule_2', severity: 'MAJOR', acknowledged: true, startTs: 5, name: 'ph ต่ำ', ruleId: 2,
      deviceId: 'd1', signal: 'water_ph', value: 6.1, status: 'CLEARED', clearTs: 9, shopAck: null,
    },
  ])
  const q = new URL(ff.calls[0].url, 'http://app.test').searchParams
  expect(Object.fromEntries(q)).toMatchObject({
    statusList: 'CLEARED', startTime: '1', pageSize: '50', page: '0', sortProperty: 'startTs', sortOrder: 'DESC',
  })
})

test('activeAlarms marks status ACTIVE with no clearTs, signal or value when the board sent none', async () => {
  const { tb } = setup({
    'GET /api/alarm/DEVICE/d1': {
      body: page([{ id: { id: 'a1' }, originator: { id: 'd1' }, type: 'rule_3', status: 'ACTIVE_UNACK', startTs: 6 }]),
    },
  })
  expect(await tb.activeAlarms('d1')).toMatchObject([
    { deviceId: 'd1', signal: null, value: null, status: 'ACTIVE', clearTs: null },
  ])
})

test('ackAlarm posts to the alarm ack path', async () => {
  const { ff, tb } = setup({ 'POST /api/alarm/a1/ack': { body: {} } })
  await tb.ackAlarm('a1')
  expect(ff.calls[0]).toMatchObject({ method: 'POST', path: '/api/alarm/a1/ack' })
})

test('ackAlarm rejects when ThingsBoard refuses', async () => {
  const { tb } = setup({ 'POST /api/alarm/a1/ack': { status: 404, body: { message: 'x' } } })
  await expect(tb.ackAlarm('a1')).rejects.toThrow()
})

test('userSettings reads the saved settings and treats nothing as empty', async () => {
  const { tb } = setup({ 'GET /api/user/settings': { body: { fishpump: { theme: 'light' } } } })
  expect(await tb.userSettings()).toEqual({ fishpump: { theme: 'light' } })
  const { tb: tb2 } = setup({ 'GET /api/user/settings': { body: null } })
  expect(await tb2.userSettings()).toEqual({})
})

test('saveUserSettings sends a PUT with only the given keys', async () => {
  const { ff, tb } = setup({ 'PUT /api/user/settings': { status: 200 } })
  await tb.saveUserSettings({ fishpump: { theme: 'dark' } })
  expect(ff.calls[0]).toMatchObject({ method: 'PUT', path: '/api/user/settings', body: { fishpump: { theme: 'dark' } } })
  expect(ff.calls[0].headers['x-authorization']).toBe('Bearer J1')
})

test('saveUserSettings rejects when ThingsBoard refuses', async () => {
  const { tb } = setup({ 'PUT /api/user/settings': { status: 500, body: {} } })
  await expect(tb.saveUserSettings({ a: 1 })).rejects.toThrow()
})

test('activeAlarms parses details.shop_ack when valid and returns null otherwise', async () => {
  const { tb } = setup({
    'GET /api/alarm/DEVICE/d1': {
      body: page([
        { id: { id: 'a1' }, originator: { id: 'd1' }, type: 'rule_2', status: 'ACTIVE_UNACK', startTs: 5, details: { shop_ack: { by: 'u2', name: 'ช่างเอก', at: 1234 } } },
        { id: { id: 'a2' }, originator: { id: 'd1' }, type: 'rule_3', status: 'ACTIVE_UNACK', startTs: 6, details: { shop_ack: { by: 'u2' } } },
      ]),
    },
  })
  const rows = await tb.activeAlarms('d1')
  expect(rows[0].shopAck).toEqual({ by: 'u2', name: 'ช่างเอก', at: 1234 })
  expect(rows[1].shopAck).toBeNull()
})

test('ackShopAlarm posts details.shop_ack without touching acknowledged', async () => {
  const { ff, tb } = setup({ 'POST /api/alarm': { body: {} } })
  const alarm: TbAlarm = {
    id: 'al1', type: 'rule_2', severity: 'CRITICAL', acknowledged: false, startTs: 1000,
    name: 'น้ำร้อน', ruleId: 2, deviceId: 'dev1', signal: 'pt100_temp_c', value: 31, status: 'ACTIVE', clearTs: null, shopAck: null,
  }
  await tb.ackShopAlarm(alarm, { id: 'u2', name: 'ช่างเอก' })
  expect(ff.calls[0].path).toBe('/api/alarm')
  const sent = ff.calls[0].body as Record<string, unknown>
  expect((sent.details as Record<string, unknown>).shop_ack).toMatchObject({ by: 'u2', name: 'ช่างเอก' })
  expect(sent.acknowledged).toBe(false)
  expect(sent.status).toBe('ACTIVE_UNACK')

  await tb.ackShopAlarm({ ...alarm, acknowledged: true, status: 'CLEARED', clearTs: 2000 }, { id: 'u2', name: 'ช่างเอก' })
  const sent2 = ff.calls[1].body as Record<string, unknown>
  expect(sent2.acknowledged).toBe(true)
  expect(sent2.status).toBe('CLEARED_ACK')
  expect(sent2.clearTs).toBe(2000)
})
