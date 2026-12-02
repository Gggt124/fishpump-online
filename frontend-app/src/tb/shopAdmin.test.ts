import { createFakeFetch } from '@/test/fakeFetch'
import { createSocketFactory } from '@/test/fakeSocket'
import { createTbClient } from './client'
import { HttpError } from './http'

function setup(routes: Parameters<typeof createFakeFetch>[0]) {
  localStorage.setItem('fp.jwt', 'J1')
  localStorage.setItem('fp.refresh', 'R1')
  const ff = createFakeFetch(routes)
  const sf = createSocketFactory()
  const tb = createTbClient({ fetch: ff.fetch, storage: localStorage, socket: sf.socket, origin: 'https://pond.example' })
  return { ff, tb }
}

const page = (data: unknown[]) => ({ data, totalPages: 1, totalElements: data.length, hasNext: false })
const sent = (ff: ReturnType<typeof createFakeFetch>, method: string, path: string) =>
  ff.calls.filter((c) => c.method === method && c.path === path)

test('listShopDevices keeps fishpump boards and reads customer and firmware', async () => {
  const { ff, tb } = setup({
    'GET /api/tenant/deviceInfos': {
      body: page([
        { id: { id: 'd1' }, name: 'fishpump-aa', label: 'บ่อหลังบ้าน', type: 'fishpump', customerId: { id: 'c1' }, customerTitle: 'สมชาย', firmwareId: { id: 'f1' }, createdTime: 5 },
        { id: { id: 'd2' }, name: 'fishpump-bb', label: '', type: 'fishpump', customerId: { id: '13814000-1dd2-11b2-8080-808080808080' }, customerTitle: 'Public', firmwareId: null, createdTime: 6 },
        { id: { id: 'd3' }, name: 'other', type: 'default', createdTime: 7 },
      ]),
    },
  })
  expect(await tb.listShopDevices()).toEqual([
    { id: 'd1', name: 'fishpump-aa', label: 'บ่อหลังบ้าน', customerId: 'c1', customerTitle: 'สมชาย', firmwareId: 'f1', createdTime: 5 },
    { id: 'd2', name: 'fishpump-bb', label: null, customerId: null, customerTitle: null, firmwareId: null, createdTime: 6 },
  ])
  expect(ff.calls[0].url).toContain('pageSize=100')
})

test('listCustomers and createCustomer map the contact', async () => {
  const { ff, tb } = setup({
    'GET /api/customers': { body: page([{ id: { id: 'c1' }, title: 'สมชาย', phone: '081', email: 'a@b.co' }, { id: { id: 'c2' }, title: 'สมหญิง' }]) },
    'POST /api/customer': { body: { id: { id: 'c3' }, title: 'ใหม่', phone: null, email: 'n@b.co' } },
  })
  expect(await tb.listCustomers()).toEqual([
    { id: 'c1', title: 'สมชาย', phone: '081', email: 'a@b.co' },
    { id: 'c2', title: 'สมหญิง', phone: null, email: null },
  ])
  expect(ff.calls[0].url).toContain('sortProperty=title')
  expect(ff.calls[0].url).toContain('sortOrder=ASC')
  const c = await tb.createCustomer({ title: 'ใหม่', phone: null, email: 'n@b.co' })
  expect(c.id).toBe('c3')
  expect(ff.calls[1].body).toEqual({ title: 'ใหม่', phone: undefined, email: 'n@b.co' })
})

test('tenantAdmins keeps tenant admins only and reads their role', async () => {
  const { tb } = setup({
    'GET /api/users': {
      body: page([
        { id: { id: 'u1' }, email: 'o@b.co', firstName: 'เจ้าของ', authority: 'TENANT_ADMIN', additionalInfo: { lastLoginTs: 99 } },
        { id: { id: 'u2' }, email: 't@b.co', authority: 'TENANT_ADMIN', additionalInfo: { fishpump_role: 'technician', userCredentialsEnabled: false } },
        { id: { id: 'u3' }, email: 'c@b.co', authority: 'CUSTOMER_USER' },
      ]),
    },
  })
  expect(await tb.tenantAdmins()).toEqual([
    { id: 'u1', email: 'o@b.co', firstName: 'เจ้าของ', authority: 'TENANT_ADMIN', role: 'owner', lastLoginTs: 99, activated: true },
    { id: 'u2', email: 't@b.co', firstName: null, authority: 'TENANT_ADMIN', role: 'technician', lastLoginTs: null, activated: false },
  ])
})

test('activated: the flag when ThingsBoard sends it, else whether the account ever logged in', async () => {
  const user = (id: string, info: Record<string, unknown>) => ({ id: { id }, email: `${id}@b.co`, authority: 'TENANT_ADMIN', additionalInfo: info })
  const { tb } = setup({
    'GET /api/users': {
      body: page([
        user('a', { userCredentialsEnabled: true }),
        user('b', { userCredentialsEnabled: false, lastLoginTs: 5 }),
        user('c', { lastLoginTs: 5 }),
        user('d', {}),
        user('e', { userCredentialsEnabled: null }),
      ]),
    },
  })
  expect((await tb.tenantAdmins()).map((u) => [u.id, u.activated])).toEqual([
    ['a', true], ['b', false], ['c', true], ['d', false], ['e', false],
  ])
})

test('customerUsers reads the users of one customer', async () => {
  const { tb } = setup({
    'GET /api/customer/c1/users': { body: page([{ id: { id: 'u9' }, email: 'x@b.co', authority: 'CUSTOMER_USER', additionalInfo: { fishpump_role: 'owner' } }]) },
  })
  const [u] = await tb.customerUsers('c1')
  expect(u).toMatchObject({ id: 'u9', role: null, authority: 'CUSTOMER_USER' })
})

test('inviteUser sends the activation mail and marks a technician', async () => {
  const { ff, tb } = setup({
    'GET /api/auth/user': { body: { id: { id: 'me' }, tenantId: { id: 't1' }, authority: 'TENANT_ADMIN' } },
    'POST /api/user': { body: { id: { id: 'u5' }, email: 'tech@b.co', authority: 'TENANT_ADMIN', additionalInfo: { fishpump_role: 'technician' } } },
  })
  const r = await tb.inviteUser({ email: 'tech@b.co', firstName: 'ช่าง', technician: true })
  expect(r.mailSent).toBe(true)
  expect(r.user.role).toBe('technician')
  const post = sent(ff, 'POST', '/api/user')[0]
  expect(post.url).toContain('sendActivationMail=true')
  expect(post.body).toEqual({
    email: 'tech@b.co', firstName: 'ช่าง', authority: 'TENANT_ADMIN', tenantId: { id: 't1', entityType: 'TENANT' },
    additionalInfo: { fishpump_role: 'technician' },
  })
})

test('inviteUser for a customer sends the customer id', async () => {
  const { ff, tb } = setup({
    'POST /api/user': { body: { id: { id: 'u6' }, email: 'k@b.co', authority: 'CUSTOMER_USER' } },
  })
  await tb.inviteUser({ email: 'k@b.co', firstName: null, customerId: 'c1' })
  expect(sent(ff, 'POST', '/api/user')[0].body).toEqual({
    email: 'k@b.co', firstName: undefined, authority: 'CUSTOMER_USER', customerId: { id: 'c1', entityType: 'CUSTOMER' },
  })
})

test('inviteUser without a mail server creates the user anyway and says so', async () => {
  const { ff, tb } = setup({
    'POST /api/user': [
      { status: 400, body: { message: 'Mail server is not configured' } },
      { body: { id: { id: 'u7' }, email: 'k@b.co', authority: 'CUSTOMER_USER' } },
    ],
  })
  const r = await tb.inviteUser({ email: 'k@b.co', firstName: null, customerId: 'c1' })
  expect(r.mailSent).toBe(false)
  expect(r.user.id).toBe('u7')
  const posts = sent(ff, 'POST', '/api/user')
  expect(posts[0].url).toContain('sendActivationMail=true')
  expect(posts[1].url).toContain('sendActivationMail=false')
})

test('inviteUser throws other failures without a second post', async () => {
  const { ff, tb } = setup({ 'POST /api/user': { status: 400, body: { message: 'User with email already exists' } } })
  await expect(tb.inviteUser({ email: 'k@b.co', firstName: null, customerId: 'c1' })).rejects.toBeInstanceOf(HttpError)
  expect(sent(ff, 'POST', '/api/user')).toHaveLength(1)
})

test('inviteUser retries without mail on an SMTP failure', async () => {
  const { ff, tb } = setup({
    'POST /api/user': [
      { status: 500, body: { message: 'SMTP connection refused' } },
      { body: { id: { id: 'u8' }, email: 'k@b.co', authority: 'CUSTOMER_USER' } },
    ],
  })
  expect((await tb.inviteUser({ email: 'k@b.co', firstName: null, customerId: 'c1' })).mailSent).toBe(false)
  expect(sent(ff, 'POST', '/api/user')[1].url).toContain('sendActivationMail=false')
})

test('activationLink, resendInvite, deleteUser', async () => {
  const { ff, tb } = setup({
    'GET /api/user/u1/activationLink': { body: 'https://pond.example/api/noauth/activate?activateToken=x' },
    'POST /api/user/sendActivationMail': { status: 200 },
    'DELETE /api/user/u1': { status: 200 },
  })
  expect(await tb.activationLink('u1')).toBe('https://pond.example/api/noauth/activate?activateToken=x')
  await tb.resendInvite('a+b@c.co')
  expect(ff.calls[1].url).toContain('email=a%2Bb%40c.co')
  await tb.deleteUser('u1')
  expect(ff.calls[2].method).toBe('DELETE')
  const bad = setup({ 'DELETE /api/user/u1': { status: 403, body: {} } })
  await expect(bad.tb.deleteUser('u1')).rejects.toBeInstanceOf(HttpError)
})

test('assignDevice posts to the customer device path', async () => {
  const { ff, tb } = setup({ 'POST /api/customer/c1/device/d1': { body: {} } })
  await tb.assignDevice('c1', 'd1')
  expect(ff.calls[0].method).toBe('POST')
})

test('setDeviceLabel and assignFirmware send the whole device back', async () => {
  const device = { id: { id: 'd1', entityType: 'DEVICE' }, name: 'fishpump-aa', type: 'fishpump', label: null, deviceProfileId: { id: 'p1' }, additionalInfo: { x: 1 } }
  const { ff, tb } = setup({
    'GET /api/device/d1': { body: device },
    'POST /api/device': { body: device },
  })
  await tb.setDeviceLabel('d1', 'บ่อหน้าบ้าน')
  expect(sent(ff, 'POST', '/api/device')[0].body).toEqual({ ...device, label: 'บ่อหน้าบ้าน' })
  await tb.assignFirmware('d1', 'f9')
  expect(sent(ff, 'POST', '/api/device')[1].body).toEqual({ ...device, firmwareId: { id: 'f9', entityType: 'OTA_PACKAGE' } })
  await tb.assignFirmware('d1', null)
  expect(sent(ff, 'POST', '/api/device')[2].body).toEqual({ ...device, firmwareId: null })
})

test('firmwarePackages keeps fishpump firmware, newest version first', async () => {
  const { ff, tb } = setup({
    'GET /api/otaPackages': {
      body: page([
        { id: { id: 'a' }, title: 'fishpump', type: 'FIRMWARE', version: '0.9.1', createdTime: 1 },
        { id: { id: 'b' }, title: 'fishpump', type: 'FIRMWARE', version: '0.10.0', createdTime: 2 },
        { id: { id: 'c' }, title: 'other', type: 'FIRMWARE', version: '9.0.0', createdTime: 3 },
        { id: { id: 'd' }, title: 'fishpump', type: 'SOFTWARE', version: '9.0.0', createdTime: 4 },
      ]),
    },
  })
  expect((await tb.firmwarePackages()).map((p) => p.version)).toEqual(['0.10.0', '0.9.1'])
  expect(ff.calls[0].url).toContain('pageSize=100')
})

test('deviceFirmware reads the OTA state and the key fingerprint', async () => {
  const { tb } = setup({
    'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': {
      body: { fw_state: [{ ts: 50, value: 'FAILED' }], fw_error: [{ ts: 50, value: 'hash_mismatch' }], current_fw_version: [{ ts: 40, value: '0.4.0' }] },
    },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/CLIENT_SCOPE': {
      body: [{ key: 'tb_link', lastUpdateTs: 1, value: '{"device_name":"fishpump-aa","fw_version":"0.4.0","ota_key_fp":"1fadb59d","ota_key_dev":false}' }],
    },
  })
  expect(await tb.deviceFirmware('d1')).toEqual({
    running: '0.4.0', state: 'FAILED', error: 'hash_mismatch', stateTs: 50, keyFp: '1fadb59d', devKey: false,
  })
})

test('deviceFirmware with nothing reported says null', async () => {
  const { tb } = setup({
    'GET /api/plugins/telemetry/DEVICE/d1/values/timeseries': { body: {} },
    'GET /api/plugins/telemetry/DEVICE/d1/values/attributes/CLIENT_SCOPE': { body: [] },
  })
  expect(await tb.deviceFirmware('d1')).toEqual({ running: null, state: null, error: null, stateTs: null, keyFp: null, devKey: false })
})

test('shopProfile reads and saveShopProfile writes the tenant attributes', async () => {
  const { ff, tb } = setup({
    'GET /api/auth/user': { body: { tenantId: { id: 't1' } } },
    'GET /api/plugins/telemetry/TENANT/t1/values/attributes/SERVER_SCOPE': {
      body: [{ key: 'shop_name', value: 'ร้านปลา' }, { key: 'shop_phone', value: ' ' }],
    },
    'POST /api/plugins/telemetry/TENANT/t1/attributes/SERVER_SCOPE': { body: {} },
  })
  expect(await tb.shopProfile()).toEqual({ name: 'ร้านปลา', phone: null, server: null })
  await tb.saveShopProfile({ name: 'ร้านปลา', phone: null, server: 'tb.example' })
  expect(sent(ff, 'POST', '/api/plugins/telemetry/TENANT/t1/attributes/SERVER_SCOPE')[0].body).toEqual({
    shop_name: 'ร้านปลา', shop_phone: '', shop_server: 'tb.example',
  })
})

test('writeCustomerShop clears a missing phone with empty text', async () => {
  const { ff, tb } = setup({ 'POST /api/plugins/telemetry/CUSTOMER/c1/attributes/SERVER_SCOPE': { body: {} } })
  await tb.writeCustomerShop('c1', { name: 'ร้านปลา', phone: null })
  expect(ff.calls[0].body).toEqual({ shop_name: 'ร้านปลา', shop_phone: '' })
})

test('provisionInfo reads the key and secret of the fishpump profile', async () => {
  const { tb } = setup({
    'GET /api/deviceProfiles': {
      body: page([
        { name: 'default', provisionDeviceKey: 'zz' },
        { name: 'fishpump', provisionDeviceKey: 'KEY1', profileData: { provisionConfiguration: { provisionDeviceSecret: 'SEC1' } } },
      ]),
    },
  })
  expect(await tb.provisionInfo()).toEqual({ key: 'KEY1', secret: 'SEC1' })
})

test('provisionInfo is null when nothing is set up', async () => {
  const { tb } = setup({
    'GET /api/deviceProfiles': { body: page([{ name: 'fishpump', provisionDeviceKey: null, profileData: { provisionConfiguration: { type: 'DISABLED' } } }]) },
  })
  expect(await tb.provisionInfo()).toBeNull()
  const none = setup({ 'GET /api/deviceProfiles': { body: page([]) } })
  expect(await none.tb.provisionInfo()).toBeNull()
})

test('auditLog maps user, action and status', async () => {
  const { ff, tb } = setup({
    'GET /api/audit/logs/entity/ASSET/a1': {
      body: page([
        { createdTime: 9, userName: 'o@b.co', actionType: 'ATTRIBUTES_UPDATED', actionData: { attributes: { apply_request: {} } }, actionStatus: 'SUCCESS' },
        { createdTime: 8, actionType: 'RPC_CALL', actionData: null, actionStatus: 'FAILURE' },
      ]),
    },
  })
  expect(await tb.auditLog({ type: 'ASSET', id: 'a1' }, 7)).toEqual([
    { ts: 9, user: 'o@b.co', action: 'ATTRIBUTES_UPDATED', data: { attributes: { apply_request: {} } }, ok: true },
    { ts: 8, user: null, action: 'RPC_CALL', data: null, ok: false },
  ])
  const u = ff.calls[0].url
  expect(u).toContain('pageSize=50')
  expect(u).toContain('sortProperty=createdTime')
  expect(u).toContain('sortOrder=DESC')
  expect(u).toContain('startTime=7')
})
