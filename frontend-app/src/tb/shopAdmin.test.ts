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

// ThingsBoard CE 4.3.1 (seen on the bench 2026-12-02): list rows carry no lastLoginTs or
// userCredentialsEnabled; only GET /api/user/{id} adds them to additionalInfo
test('user lists read the login state from each user, since CE list rows leave it out', async () => {
  const { ff, tb } = setup({
    'GET /api/users': {
      body: page([
        { id: { id: 'u1' }, email: 'o@b.co', authority: 'TENANT_ADMIN', additionalInfo: null },
        { id: { id: 'u2' }, email: 't@b.co', authority: 'TENANT_ADMIN', additionalInfo: { fishpump_role: 'technician' } },
      ]),
    },
    'GET /api/user/u1': { body: { id: { id: 'u1' }, email: 'o@b.co', authority: 'TENANT_ADMIN', additionalInfo: { lastLoginTs: 99, userActivated: true, userCredentialsEnabled: true } } },
    'GET /api/user/u2': { body: { id: { id: 'u2' }, email: 't@b.co', authority: 'TENANT_ADMIN', additionalInfo: { fishpump_role: 'technician', userActivated: false, userCredentialsEnabled: false } } },
    'GET /api/customer/c1/users': { body: page([{ id: { id: 'u9' }, email: 'x@b.co', authority: 'CUSTOMER_USER', additionalInfo: { description: '' } }]) },
    'GET /api/user/u9': { body: { id: { id: 'u9' }, email: 'x@b.co', authority: 'CUSTOMER_USER', additionalInfo: { lastLoginTs: 7, userCredentialsEnabled: true } } },
  })
  expect((await tb.tenantAdmins()).map((u) => [u.id, u.role, u.lastLoginTs, u.activated])).toEqual([
    ['u1', 'owner', 99, true],
    ['u2', 'technician', null, false],
  ])
  expect(await tb.customerUsers('c1')).toEqual([expect.objectContaining({ id: 'u9', lastLoginTs: 7, activated: true })])
  expect(sent(ff, 'GET', '/api/user/u1')).toHaveLength(1)
})

test('user lists keep the list row when one user cannot be read', async () => {
  const { tb } = setup({
    'GET /api/users': { body: page([{ id: { id: 'u1' }, email: 'o@b.co', authority: 'TENANT_ADMIN', additionalInfo: { lastLoginTs: 5 } }]) },
    'GET /api/user/u1': { status: 500, body: { message: 'boom' } },
  })
  expect((await tb.tenantAdmins()).map((u) => [u.id, u.lastLoginTs, u.activated])).toEqual([['u1', 5, true]])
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

// bench 2026-12-02, CE 4.3.1 with no mail server: 500 "Couldn't send user activation email" and the user is
// not kept, so the retry without mail makes it. The duplicate wording ("User with email ... already present") still throws.
test('inviteUser retries without mail on the CE 4.3.1 activation email failure, not on a duplicate email', async () => {
  const { ff, tb } = setup({
    'GET /api/auth/user': { body: { id: { id: 'me' }, tenantId: { id: 't1' }, authority: 'TENANT_ADMIN' } },
    'POST /api/user': [
      { status: 500, body: { status: 500, message: "Couldn't send user activation email", errorCode: 2 } },
      { body: { id: { id: 'u9' }, email: 'k@b.co', authority: 'TENANT_ADMIN' } },
    ],
  })
  expect((await tb.inviteUser({ email: 'k@b.co', firstName: null, technician: true })).mailSent).toBe(false)
  expect(sent(ff, 'POST', '/api/user')[1].url).toContain('sendActivationMail=false')

  const dup = setup({ 'POST /api/user': { status: 400, body: { message: 'User with email \'k@b.co\'  already present in database!' } } })
  await expect(dup.tb.inviteUser({ email: 'k@b.co', firstName: null, customerId: 'c1' })).rejects.toBeInstanceOf(HttpError)
  expect(sent(dup.ff, 'POST', '/api/user')).toHaveLength(1)
})

// bench 2026-12-02: CE 4.3.1 answers /activationLink only as text/plain, so the app's JSON Accept got 406;
// /activationLinkInfo gives the same link as JSON { value, ttlMs }
test('inviteUser with sendMail false posts once to sendActivationMail=false without trying email', async () => {
  const { ff, tb } = setup({
    'POST /api/user': { body: { id: { id: 'u10' }, email: 'direct@b.co', authority: 'CUSTOMER_USER' } },
  })
  const r = await tb.inviteUser({ email: 'direct@b.co', firstName: 'คุณเอ', customerId: 'c1', sendMail: false })
  expect(r.mailSent).toBe(false)
  expect(r.user.id).toBe('u10')
  const posts = sent(ff, 'POST', '/api/user')
  expect(posts).toHaveLength(1)
  expect(posts[0].url).toContain('sendActivationMail=false')
})

test('activationLinkInfo returns url and positive ttlMs, or null when missing', async () => {
  const { ff, tb } = setup({
    'GET /api/user/u1/activationLinkInfo': { body: { value: 'https://pond.example/login/createPassword?activateToken=x', ttlMs: 86_400_000 } },
    'GET /api/user/u2/activationLinkInfo': { body: { value: 'https://pond.example/login/createPassword?activateToken=y', ttlMs: 0 } },
    'GET /api/user/u3/activationLinkInfo': { body: { ttlMs: 1 } },
  })
  expect(await tb.activationLinkInfo('u1')).toEqual({
    url: 'https://pond.example/login/createPassword?activateToken=x',
    ttlMs: 86_400_000,
  })
  expect(await tb.activationLinkInfo('u2')).toEqual({
    url: 'https://pond.example/login/createPassword?activateToken=y',
    ttlMs: null,
  })
  expect(ff.calls.some((c) => c.path === '/api/user/u1/activationLink')).toBe(false)
  await expect(tb.activationLinkInfo('u3')).rejects.toBeInstanceOf(HttpError)
})

test('activationLink reads activationLinkInfo, never the text-only activationLink', async () => {
  const { ff, tb } = setup({
    'GET /api/user/u1/activationLinkInfo': { body: { value: 'https://pond.example/api/noauth/activate?activateToken=x', ttlMs: 86_000_000 } },
    'GET /api/user/u2/activationLinkInfo': { body: { ttlMs: 1 } },
  })
  expect(await tb.activationLink('u1')).toBe('https://pond.example/api/noauth/activate?activateToken=x')
  expect(ff.calls.some((c) => c.path === '/api/user/u1/activationLink')).toBe(false)
  await expect(tb.activationLink('u2')).rejects.toBeInstanceOf(HttpError)
})

test('activationLink, resendInvite, deleteUser', async () => {
  const { ff, tb } = setup({
    'GET /api/user/u1/activationLinkInfo': { body: { value: 'https://pond.example/api/noauth/activate?activateToken=x', ttlMs: 5 } },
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

// bench 2026-12-02: CE 4.3.1 lets a tenant admin read the tenant's attributes but not write them (403),
// so the shop profile lives on a tenant asset; tenant attributes are only read, for a profile a sysadmin set
const PROFILE_VALUES = '/api/plugins/telemetry/ASSET/p1/values/attributes/SERVER_SCOPE'
const PROFILE_WRITE = '/api/plugins/telemetry/ASSET/p1/attributes/SERVER_SCOPE'
const TENANT_VALUES = '/api/plugins/telemetry/TENANT/t1/values/attributes/SERVER_SCOPE'

test('shopProfile reads the profile asset', async () => {
  const { ff, tb } = setup({
    'GET /api/tenant/assets': { body: { id: { id: 'p1', entityType: 'ASSET' }, name: 'fishpump-shop-profile' } },
    [`GET ${PROFILE_VALUES}`]: { body: [{ key: 'shop_name', value: 'ร้านปลา' }, { key: 'shop_phone', value: ' ' }, { key: 'shop_server', value: 'tb.example' }] },
  })
  expect(await tb.shopProfile()).toEqual({ name: 'ร้านปลา', phone: null, server: 'tb.example' })
  expect(ff.calls[0].url).toContain('assetName=fishpump-shop-profile')
  expect(sent(ff, 'GET', TENANT_VALUES)).toHaveLength(0)
})

test('shopProfile without the asset reads the tenant attributes', async () => {
  const { tb } = setup({
    'GET /api/tenant/assets': { status: 404, body: { message: "Asset with requested name wasn't found!" } },
    'GET /api/auth/user': { body: { tenantId: { id: 't1' } } },
    [`GET ${TENANT_VALUES}`]: { body: [{ key: 'shop_name', value: 'ร้านปลา' }] },
  })
  expect(await tb.shopProfile()).toEqual({ name: 'ร้านปลา', phone: null, server: null })
})

test('saveShopProfile makes the profile asset once and writes on it, never on the tenant', async () => {
  const { ff, tb } = setup({
    'GET /api/tenant/assets': [{ status: 404, body: {} }, { body: { id: { id: 'p1', entityType: 'ASSET' } } }],
    'POST /api/asset': { body: { id: { id: 'p1', entityType: 'ASSET' }, name: 'fishpump-shop-profile' } },
    [`POST ${PROFILE_WRITE}`]: { body: null },
  })
  await tb.saveShopProfile({ name: 'ร้านปลา', phone: null, server: 'tb.example' })
  expect(sent(ff, 'POST', '/api/asset')[0].body).toEqual({ name: 'fishpump-shop-profile', type: 'fishpump_shop_profile' })
  expect(sent(ff, 'POST', PROFILE_WRITE)[0].body).toEqual({ shop_name: 'ร้านปลา', shop_phone: '', shop_server: 'tb.example' })
  await tb.saveShopProfile({ name: 'ร้านปลา 2', phone: '081', server: null })
  expect(sent(ff, 'POST', '/api/asset')).toHaveLength(1)
  expect(sent(ff, 'POST', PROFILE_WRITE)[1].body).toEqual({ shop_name: 'ร้านปลา 2', shop_phone: 'tel:081', shop_server: '' })
  expect(ff.calls.some((c) => c.path.includes('/TENANT/'))).toBe(false)
})

test('saveShopProfile fails when the profile asset cannot be made', async () => {
  const { tb } = setup({
    'GET /api/tenant/assets': { status: 404, body: {} },
    'POST /api/asset': { status: 403, body: { message: 'no' } },
  })
  await expect(tb.saveShopProfile({ name: 'ร้านปลา', phone: null, server: null })).rejects.toBeInstanceOf(HttpError)
})

test('writeCustomerShop clears a missing phone with empty text', async () => {
  const { ff, tb } = setup({ 'POST /api/plugins/telemetry/CUSTOMER/c1/attributes/SERVER_SCOPE': { body: {} } })
  await tb.writeCustomerShop('c1', { name: 'ร้านปลา', phone: null })
  expect(ff.calls[0].body).toEqual({ shop_name: 'ร้านปลา', shop_phone: '' })
})

// bench 2026-12-03: CE 4.3.1 stores a digits-only text attribute as a number ("0800000000" became 800000000),
// so the phone is written as "tel:<phone>", which stays text
test('writeCustomerShop writes the phone as tel: text, which ThingsBoard keeps as text', async () => {
  const { ff, tb } = setup({ 'POST /api/plugins/telemetry/CUSTOMER/c1/attributes/SERVER_SCOPE': { body: {} } })
  await tb.writeCustomerShop('c1', { name: 'ร้านปลา', phone: '0812345678' })
  expect(ff.calls[0].body).toEqual({ shop_name: 'ร้านปลา', shop_phone: 'tel:0812345678' })
})

test('shopProfile reads a tel: phone and an older plain one, and a phone ThingsBoard made a number as none', async () => {
  for (const [stored, phone] of [['tel:0812345678', '0812345678'], ['0812345678', '0812345678'], [812345678, null]] as const) {
    const { tb } = setup({
      'GET /api/tenant/assets': { body: { id: { id: 'p1', entityType: 'ASSET' } } },
      [`GET ${PROFILE_VALUES}`]: { body: [{ key: 'shop_phone', value: stored }] },
    })
    expect((await tb.shopProfile()).phone).toBe(phone)
  }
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

test('setPondTech writes SERVER_SCOPE tech attribute with tel: phone', async () => {
  const { ff, tb } = setup({ 'POST /api/plugins/telemetry/DEVICE/d1/attributes/SERVER_SCOPE': { body: {} } })
  await tb.setPondTech('d1', { name: 'ช่างเอก', phone: '0891112222' })
  expect(ff.calls[0].path).toBe('/api/plugins/telemetry/DEVICE/d1/attributes/SERVER_SCOPE')
  expect(ff.calls[0].body).toEqual({ tech: { name: 'ช่างเอก', phone: 'tel:0891112222' } })
})

test('inviteUser with family sets fishpump_role family and customerUsers preserves it', async () => {
  const { ff, tb } = setup({
    'POST /api/user': { body: { id: { id: 'u10' }, email: 'fam@b.co', authority: 'CUSTOMER_USER', additionalInfo: { fishpump_role: 'family' } } },
    'GET /api/customer/c1/users': {
      body: page([
        { id: { id: 'u9' }, email: 'main@b.co', authority: 'CUSTOMER_USER', additionalInfo: {} },
        { id: { id: 'u10' }, email: 'fam@b.co', authority: 'CUSTOMER_USER', additionalInfo: { fishpump_role: 'family' } },
      ]),
    },
  })
  const invited = await tb.inviteUser({ email: 'fam@b.co', firstName: 'น้อง', customerId: 'c1', family: true })
  expect(invited.user.role).toBe('family')
  expect(sent(ff, 'POST', '/api/user')[0].body).toEqual({
    email: 'fam@b.co',
    firstName: 'น้อง',
    authority: 'CUSTOMER_USER',
    customerId: { id: 'c1', entityType: 'CUSTOMER' },
    additionalInfo: { fishpump_role: 'family' },
  })
  const users = await tb.customerUsers('c1')
  expect(users.map((u) => [u.id, u.role])).toEqual([['u9', null], ['u10', 'family']])
})

test('shopProfile and saveShopProfile handle hours and afterHours, and writeCustomerShop merges shop_info', async () => {
  const { ff, tb } = setup({
    'GET /api/tenant/assets': { body: { id: { id: 'p1', entityType: 'ASSET' } } },
    [`GET ${PROFILE_VALUES}`]: {
      body: [
        { key: 'shop_name', value: 'ร้านปลา' },
        { key: 'shop_hours', value: '09:00–18:00' },
        { key: 'shop_after_hours', value: '24 ชม.' },
      ],
    },
    [`POST ${PROFILE_WRITE}`]: { body: null },
    'POST /api/plugins/telemetry/CUSTOMER/c1/attributes/SERVER_SCOPE': { body: {} },
  })
  expect(await tb.shopProfile()).toEqual({ name: 'ร้านปลา', phone: null, server: null, hours: '09:00–18:00', afterHours: '24 ชม.' })
  await tb.saveShopProfile({ name: 'ร้านปลา', phone: null, server: null, hours: '08:00–17:00', afterHours: null })
  expect(sent(ff, 'POST', PROFILE_WRITE)[0].body).toEqual({
    shop_name: 'ร้านปลา', shop_phone: '', shop_server: '', shop_hours: '08:00–17:00', shop_after_hours: '',
  })
  await tb.writeCustomerShop('c1', {
    name: 'ร้านปลา',
    phone: '081',
    info: { since: 'ต.ค. 2568', hours: '08:00–17:00', afterHours: null },
  })
  expect(sent(ff, 'POST', '/api/plugins/telemetry/CUSTOMER/c1/attributes/SERVER_SCOPE')[0].body).toEqual({
    shop_name: 'ร้านปลา',
    shop_phone: 'tel:081',
    shop_info: { since: 'ต.ค. 2568', hours: '08:00–17:00', after_hours: '' },
  })
})

test('writeCustomerShop preserves existing customer shop_info.since when omitted', async () => {
  const { ff, tb } = setup({
    'GET /api/plugins/telemetry/CUSTOMER/c1/values/attributes/SERVER_SCOPE': {
      body: [{ key: 'shop_info', value: { since: 'ม.ค. 2568', hours: '08:00–17:00', after_hours: '' } }],
    },
    'POST /api/plugins/telemetry/CUSTOMER/c1/attributes/SERVER_SCOPE': { body: {} },
  })
  await tb.writeCustomerShop('c1', {
    name: 'ร้านปลา',
    phone: '081',
    info: { hours: '09:00–18:00', afterHours: '24 ชม.' },
  })
  expect(sent(ff, 'POST', '/api/plugins/telemetry/CUSTOMER/c1/attributes/SERVER_SCOPE')[0].body).toEqual({
    shop_name: 'ร้านปลา',
    shop_phone: 'tel:081',
    shop_info: { since: 'ม.ค. 2568', hours: '09:00–18:00', after_hours: '24 ชม.' },
  })
})

test('shopProfile/saveShopProfile carry contact channels and writeCustomerShop stores them in shop_info', async () => {
  const { ff, tb } = setup({
    'GET /api/tenant/assets': { body: { id: { id: 'p1', entityType: 'ASSET' } } },
    [`GET ${PROFILE_VALUES}`]: {
      body: [
        { key: 'shop_contact', value: 'เปิดทุกวัน 09:00–18:00\nLine: @fish' },
        { key: 'shop_facebook', value: 'https://facebook.com/fish' },
        { key: 'shop_line', value: '@fish' },
      ],
    },
    [`POST ${PROFILE_WRITE}`]: { body: null },
    'POST /api/plugins/telemetry/CUSTOMER/c1/attributes/SERVER_SCOPE': { body: {} },
  })
  expect(await tb.shopProfile()).toEqual({
    name: null,
    phone: null,
    server: null,
    contact: 'เปิดทุกวัน 09:00–18:00\nLine: @fish',
    facebook: 'https://facebook.com/fish',
    line: '@fish',
  })

  await tb.saveShopProfile({ name: 'ร้าน', phone: null, server: null, contact: null, facebook: 'fb', line: '' })
  expect(sent(ff, 'POST', PROFILE_WRITE)[0].body).toEqual({
    shop_name: 'ร้าน',
    shop_phone: '',
    shop_server: '',
    shop_contact: '',
    shop_facebook: 'fb',
    shop_line: '',
  })

  await tb.writeCustomerShop('c1', {
    name: 'ร้าน',
    phone: '081',
    info: { contact: 'ล่าสุด', facebook: null, line: '@fish' },
  })
  expect(sent(ff, 'POST', '/api/plugins/telemetry/CUSTOMER/c1/attributes/SERVER_SCOPE')[0].body).toEqual({
    shop_name: 'ร้าน',
    shop_phone: 'tel:081',
    shop_info: { hours: '', after_hours: '', contact: 'ล่าสุด', facebook: '', line: '@fish' },
  })
})

test('updateCustomer, deleteCustomer, and unassignDevice call expected ThingsBoard endpoints', async () => {
  const { ff, tb } = setup({
    'POST /api/customer': { body: { id: { id: 'c1' }, title: 'คุณสมชาย (ใหม่)', phone: '089', email: 'a@b.co' } },
    'DELETE /api/customer/c2': { status: 200 },
    'DELETE /api/customer/device/d1': { status: 200 },
  })
  const updated = await tb.updateCustomer({ id: 'c1', title: 'คุณสมชาย (ใหม่)', phone: '089', email: 'a@b.co' })
  expect(updated).toEqual({ id: 'c1', title: 'คุณสมชาย (ใหม่)', phone: '089', email: 'a@b.co' })
  expect(sent(ff, 'POST', '/api/customer')[0].body).toEqual({
    id: { id: 'c1', entityType: 'CUSTOMER' },
    title: 'คุณสมชาย (ใหม่)',
    phone: '089',
    email: 'a@b.co',
  })

  await tb.deleteCustomer('c2')
  expect(ff.calls[1]).toMatchObject({ method: 'DELETE', path: '/api/customer/c2' })

  await tb.unassignDevice('d1')
  expect(ff.calls[2]).toMatchObject({ method: 'DELETE', path: '/api/customer/device/d1' })
})

test('logout clears cached tenant profile asset and shop asset lookup', async () => {
  const { ff, tb } = setup({
    'GET /api/tenant/assets': { body: { id: { id: 'p1', entityType: 'ASSET' }, name: 'fishpump-shop-profile' } },
    [`GET ${PROFILE_VALUES}`]: { body: [{ key: 'shop_name', value: 'ร้านปลา' }] },
  })
  await tb.shopProfile()
  expect(ff.calls.filter((c) => c.path === '/api/tenant/assets')).toHaveLength(1)
  await tb.shopProfile()
  expect(ff.calls.filter((c) => c.path === '/api/tenant/assets')).toHaveLength(1)
  tb.logout()
  localStorage.setItem('fp.jwt', 'J2')
  await tb.shopProfile()
  expect(ff.calls.filter((c) => c.path === '/api/tenant/assets')).toHaveLength(2)
})

function setupImp(routes: Parameters<typeof createFakeFetch>[0]) {
  localStorage.setItem('fp.jwt', 'OWNER_J')
  localStorage.setItem('fp.refresh', 'OWNER_R')
  const ff = createFakeFetch(routes)
  const sf = createSocketFactory()
  const tb = createTbClient({
    fetch: ff.fetch,
    storage: localStorage,
    impersonationStorage: sessionStorage,
    socket: sf.socket,
    origin: 'https://pond.example',
  })
  return { ff, tb }
}

const OWNER_RAW = { id: { id: 'u-owner' }, email: 'owner@shop.co', authority: 'TENANT_ADMIN', tenantId: { id: 't1' } }
const CUST_RAW = { id: { id: 'u-cust' }, email: 'cust@pond.co', authority: 'CUSTOMER_USER', customerId: { id: 'c1' }, firstName: 'คุณสมชาย', tenantId: { id: 't1' } }
const IMP_META = { customerId: 'c1', label: 'คุณสมชาย', email: 'cust@pond.co', returnTo: '/shop/customers/c1' }

test('impersonateUser calls GET /api/user/{userId}/token and validates response', async () => {
  const ok = setupImp({
    'GET /api/user/u-cust/token': { body: { token: 'CJ1', refreshToken: 'CR1' } },
  })
  expect(await ok.tb.impersonateUser('u-cust')).toEqual({ token: 'CJ1', refreshToken: 'CR1' })

  const forbidden = setupImp({ 'GET /api/user/u-cust/token': { status: 403, body: { message: 'denied' } } })
  await expect(forbidden.tb.impersonateUser('u-cust')).rejects.toBeInstanceOf(HttpError)

  const bad = setupImp({ 'GET /api/user/u-cust/token': { status: 400, body: { message: 'not activated' } } })
  await expect(bad.tb.impersonateUser('u-cust')).rejects.toBeInstanceOf(HttpError)

  const missing = setupImp({ 'GET /api/user/u-cust/token': { body: { token: 'CJ1' } } })
  await expect(missing.tb.impersonateUser('u-cust')).rejects.toBeInstanceOf(HttpError)
})

test('enterImpersonation isolates tokens, rejects nested entry, exits without logout, and logout clears overlay', async () => {
  const { ff, tb } = setupImp({
    'GET /api/user/u-cust/token': { body: { token: 'CJ1', refreshToken: 'CR1' } },
    'GET /api/auth/user': [
      { body: CUST_RAW },
      { body: OWNER_RAW },
      { body: CUST_RAW },
    ],
    'POST /api/auth/logout': { status: 200 },
  })

  const cust = await tb.enterImpersonation('u-cust', IMP_META)
  expect(cust.id).toBe('u-cust')
  expect(tb.impersonation()).toEqual({ ...IMP_META, userId: 'u-cust' })
  expect(localStorage.getItem('fp.jwt')).toBe('OWNER_J')
  expect(localStorage.getItem('fp.refresh')).toBe('OWNER_R')
  expect(sessionStorage.getItem('fp.imp.jwt')).toBe('CJ1')
  expect(ff.calls.find((c) => c.path === '/api/auth/user')?.headers['x-authorization']).toBe('Bearer CJ1')

  await expect(tb.enterImpersonation('u-cust', IMP_META)).rejects.toThrow('already impersonating')

  const owner = await tb.exitImpersonation()
  expect(owner?.id).toBe('u-owner')
  expect(tb.impersonation()).toBeNull()
  expect(sessionStorage.getItem('fp.imp.jwt')).toBeNull()
  expect(sent(ff, 'POST', '/api/auth/logout')).toHaveLength(0)

  await tb.enterImpersonation('u-cust', IMP_META)
  tb.logout()
  expect(tb.impersonation()).toBeNull()
  expect(sessionStorage.getItem('fp.imp.jwt')).toBeNull()
})

test('enterImpersonation rolls back overlay when /api/auth/user fails with 401', async () => {
  const { tb } = setupImp({
    'GET /api/user/u-cust/token': { body: { token: 'BAD_CJ', refreshToken: 'BAD_CR' } },
    'GET /api/auth/user': { status: 401, body: {} },
    'POST /api/auth/token': { status: 401, body: {} },
  })

  await expect(tb.enterImpersonation('u-cust', IMP_META)).rejects.toThrow()
  expect(tb.impersonation()).toBeNull()
  expect(sessionStorage.getItem('fp.imp.jwt')).toBeNull()
  expect(localStorage.getItem('fp.jwt')).toBe('OWNER_J')
  expect(localStorage.getItem('fp.refresh')).toBe('OWNER_R')
})
