import { act, screen, waitFor, within } from '@testing-library/react'
import { focusManager, onlineManager } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import type { TbAlarm } from '@/tb/client'
import { createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { setReducedMotion } from '@/test/setup'

const NOW = Date.now()
const healthy = (extra: Record<string, unknown> = {}, ts = NOW) =>
  makeSnapshot({ telemetry: { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true, dry_run_state: 'monitor', ...extra }, server: { active: true } }, ts)

const critical: TbAlarm = { id: 'a', type: 'rule_6', severity: 'CRITICAL', acknowledged: false, startTs: NOW, name: 'ปั๊มน้ำไม่ทำงานตามคำสั่ง', ruleId: 6, deviceId: 'd1', signal: null, value: null, status: 'ACTIVE', clearTs: null, shopAck: null }

const TWO_PONDS = [
  { id: 'd1', name: 'fishpump-a', label: 'บ่อหน้าบ้าน' },
  { id: 'd2', name: 'fishpump-b', label: 'บ่อหลังบ้าน' },
]

test('no session shows login', async () => {
  renderApp(createFakeTb({ user: null }), '/pond')
  expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
})

test('a signed-in user going to /login lands on the pond', async () => {
  const tb = createFakeTb({ snapshots: { d1: healthy() } })
  renderApp(tb, '/login')
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
})

test('expired session shows login', async () => {
  const tb = createFakeTb({ snapshots: { d1: healthy() } })
  renderApp(tb, '/pond')
  await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))
  act(() => tb.loseSession())
  expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
})

test('no ponds shows empty state', async () => {
  renderApp(createFakeTb({ ponds: [] }), '/')
  expect(await screen.findByText(phrase('ยังไม่มีบ่อในบัญชีนี้'))).toBeInTheDocument()
})

test('opens the pond in danger first', async () => {
  localStorage.setItem('fp.pond', 'd1')
  const tb = createFakeTb({
    ponds: TWO_PONDS,
    snapshots: { d1: healthy(), d2: healthy() },
    alarms: { d2: [critical] },
  })
  renderApp(tb, '/')
  expect(await screen.findByRole('button', { name: /บ่อหลังบ้าน/ })).toBeInTheDocument()
})

test('opens the last chosen pond otherwise', async () => {
  localStorage.setItem('fp.pond', 'd2')
  const tb = createFakeTb({ ponds: TWO_PONDS, snapshots: { d1: healthy(), d2: healthy() } })
  renderApp(tb, '/')
  expect(await screen.findByRole('button', { name: /บ่อหลังบ้าน/ })).toBeInTheDocument()
})

test('opens the first pond by name when nothing was chosen', async () => {
  const tb = createFakeTb({ ponds: [TWO_PONDS[1], TWO_PONDS[0]], snapshots: { d1: healthy(), d2: healthy() } })
  renderApp(tb, '/')
  expect(await screen.findByRole('button', { name: /บ่อหน้าบ้าน/ })).toBeInTheDocument()
})

test('pond switch lists bad, warn, off, ok in that order with icon and word', async () => {
  const tb = createFakeTb({
    ponds: [
      { id: 'ok', name: 'a', label: 'ก บ่อปกติ' },
      { id: 'off', name: 'b', label: 'ข บ่อหลุด' },
      { id: 'warn', name: 'c', label: 'ค บ่ออุ่น' },
      { id: 'bad', name: 'd', label: 'ง บ่อล็อก' },
    ],
    snapshots: {
      ok: healthy(),
      off: makeSnapshot({ telemetry: { water_ph: 7.6 }, server: { active: false } }, NOW - 600_000),
      warn: healthy({ pt100_temp_c: 29.1 }),
      bad: healthy({ dry_run_state: 'locked' }),
    },
  })
  renderApp(tb, '/pond/ok')
  await userEvent.click(await screen.findByRole('button', { name: /ก บ่อปกติ/ }))
  const dialog = await screen.findByRole('dialog', { name: 'เลือกบ่อ' })
  await waitFor(() => expect(within(dialog).getAllByRole('radio')[0]).toHaveTextContent('ง บ่อล็อก'))
  const rows = within(dialog).getAllByRole('radio')
  expect(rows.map((r) => r.textContent)).toEqual([
    expect.stringContaining('ต้องแก้'),
    expect.stringContaining('ต้องดู'),
    expect.stringContaining('ติดต่อไม่ได้'),
    expect.stringContaining('ปกติ'),
  ])
  for (const r of rows) expect(r.querySelector('svg')).not.toBeNull()
  expect(rows[3]).toBeChecked()
})

test('choosing a pond in the switch opens it and remembers it', async () => {
  const tb = createFakeTb({ ponds: TWO_PONDS, snapshots: { d1: healthy(), d2: healthy() } })
  renderApp(tb, '/pond/d1')
  await userEvent.click(await screen.findByRole('button', { name: /บ่อหน้าบ้าน/ }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /บ่อหลังบ้าน/ }))
  expect(await screen.findByRole('button', { name: /บ่อหลังบ้าน/ })).toBeInTheDocument()
  expect(localStorage.getItem('fp.pond')).toBe('d2')
})

test('/settings opens the settings screen with its tab current', async () => {
  renderApp(createFakeTb({ snapshots: { d1: healthy() } }), '/settings')
  expect(await screen.findByRole('heading', { level: 1, name: 'ตั้งค่า' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ตั้งค่า' })).toHaveAttribute('aria-current', 'page')
})

test('/graph opens the graph screen with its tab current', async () => {
  renderApp(createFakeTb({ snapshots: { d1: healthy() } }), '/graph')
  expect(await screen.findByRole('radiogroup', { name: 'เลือกค่าที่ดู' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'กราฟ' })).toHaveAttribute('aria-current', 'page')
})

test('sign out clears tokens and returns to login', async () => {
  setReducedMotion(true)
  localStorage.setItem('fp.jwt', 'J1')
  const tb = createFakeTb({ snapshots: { d1: healthy() } })
  const spy = vi.spyOn(tb, 'logout')
  renderApp(tb, '/settings')
  await userEvent.click(await screen.findByRole('button', { name: 'ออกจากระบบ' }))
  await userEvent.click(within(await screen.findByRole('dialog', { name: 'ออกจากระบบ?' })).getByRole('button', { name: 'ออกจากระบบ' }))
  expect(spy).toHaveBeenCalled()
  expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
})

test('a tenant admin on /pond redirects to /shop and can preview a pond via ?preview=1', async () => {
  const tb = createFakeTb({ user: OWNER, snapshots: { d1: healthy() } })
  const r1 = renderApp(tb, '/pond')
  await waitFor(() => expect(r1.router.state.location.pathname).toBe('/shop'))
  r1.unmount()

  const r2 = renderApp(tb, '/pond/d1?preview=1')
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
  r2.unmount()
})

test('an unknown pond id goes back to the pond list', async () => {
  const tb = createFakeTb({ snapshots: { d1: healthy() } })
  renderApp(tb, '/pond/nope')
  expect(await screen.findByRole('button', { name: /บ่อหน้าบ้าน/ })).toBeInTheDocument()
})

test('a server that cannot be reached at start shows a retry, not the login page', async () => {
  const tb = createFakeTb({ snapshots: { d1: healthy() } })
  const real = tb.currentUser.bind(tb)
  let down = true
  const spy = vi.spyOn(tb, 'currentUser').mockImplementation(() => (down ? Promise.reject(new Error('network')) : real()))
  renderApp(tb, '/pond')
  expect(await screen.findByText('ติดต่อเซิร์ฟเวอร์ไม่ได้')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'เข้าสู่ระบบ' })).toBeNull()
  const before = spy.mock.calls.length
  down = false
  await userEvent.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
  expect(spy.mock.calls.length).toBeGreaterThan(before)
})

test('a failed pond list shows an error with a retry, not "no ponds"', async () => {
  const tb = createFakeTb({ snapshots: { d1: healthy() } })
  const spy = vi.spyOn(tb, 'listPonds').mockRejectedValueOnce(new Error('502')).mockRejectedValueOnce(new Error('502'))
  renderApp(tb, '/')
  expect(await screen.findByText(phrase('โหลดข้อมูลไม่สำเร็จ'))).toBeInTheDocument()
  expect(screen.queryByText(phrase('ยังไม่มีบ่อในบัญชีนี้'))).toBeNull()
  spy.mockRestore()
  await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }))
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
})

test('an offline phone gets the pond list error with a retry, not an endless loading screen', async () => {
  const tb = createFakeTb({ snapshots: { d1: healthy() } })
  const spy = vi.spyOn(tb, 'listPonds').mockRejectedValue(new TypeError('Failed to fetch'))
  onlineManager.setOnline(false)
  try {
    renderApp(tb, '/pond')
    expect(await screen.findByText(phrase('โหลดข้อมูลไม่สำเร็จ'), {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByText('กำลังโหลด…')).toBeNull()
    spy.mockRestore()
    onlineManager.setOnline(true)
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }))
    expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
  } finally {
    onlineManager.setOnline(true)
  }
})

test('a failed refetch of the pond list keeps a live pond page on screen', async () => {
  const tb = createFakeTb({ snapshots: { d1: healthy() } })
  renderApp(tb, '/pond/d1')
  expect(await screen.findByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
  const spy = vi.spyOn(tb, 'listPonds').mockRejectedValue(new TypeError('Failed to fetch'))
  const real = Date.now
  // STALE_TIME.static is 5 minutes, so advance past it before focusing the window to trigger a refetch
  const later = real() + 6 * 60_000
  tb.push('d1', healthy({}, later))
  vi.spyOn(Date, 'now').mockImplementation(() => later)
  try {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
    await waitFor(() => expect(spy.mock.calls.length).toBeGreaterThanOrEqual(2), { timeout: 8000 })
    await new Promise((r) => setTimeout(r, 300))
    expect(screen.getByText(phrase('ปลาปลอดภัย · ทุกค่าปกติ'))).toBeInTheDocument()
  } finally {
    vi.mocked(Date.now).mockRestore()
    focusManager.setFocused(undefined)
  }
})

test.each(['/pond/d1', '/pond/d1/pump', '/pond/d1/cooling'])('%s opened with no way to read the pond says so with a retry, not an endless loading screen', async (path) => {
  const tb = createFakeTb()
  const spy = vi.spyOn(tb, 'snapshot').mockRejectedValue(new TypeError('Failed to fetch'))
  renderApp(tb, path)
  // the pond, pump and chiller pages are in F (doc 3 3.1: โหลดข้อมูลไม่สำเร็จ + ลองใหม่)
  const failed = 'โหลดข้อมูลไม่สำเร็จ'
  expect(await screen.findByText(failed)).toBeInTheDocument()
  expect(screen.queryByText('กำลังโหลด…')).toBeNull()
  spy.mockRestore()
  tb.snapshots.d1 = healthy()
  await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }))
  await waitFor(() => expect(screen.queryByText(failed)).toBeNull())
  expect(screen.queryByText('กำลังโหลด…')).toBeNull()
})

test('a pond whose status cannot be read says so in the switch', async () => {
  const tb = createFakeTb({ ponds: TWO_PONDS, snapshots: { d1: healthy(), d2: healthy() } })
  const real = tb.snapshot.bind(tb)
  vi.spyOn(tb, 'snapshot').mockImplementation((id) => (id === 'd2' ? Promise.reject(new Error('502')) : real(id)))
  renderApp(tb, '/pond/d1')
  await userEvent.click(await screen.findByRole('button', { name: /บ่อหน้าบ้าน/ }))
  const dialog = await screen.findByRole('dialog', { name: 'เลือกบ่อ' })
  expect(await within(dialog).findByText('อ่านสถานะไม่ได้', {}, { timeout: 8000 })).toBeInTheDocument()
})
