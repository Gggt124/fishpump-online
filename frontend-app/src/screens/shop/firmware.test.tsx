import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()
const GOOD = { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true, pump_phase: 'ON' }
const link = (v: string) => ({ tb_link: { device_name: 'x', fw_version: v } })
const dev = (id: string, name: string, customerId: string | null, customerTitle: string | null, firmwareId: string | null = null) => ({
  id,
  name,
  label: null,
  customerId,
  customerTitle,
  firmwareId,
  createdTime: 1,
})
const fwOf = (running: string | null, state: string | null = null, error: string | null = null) => ({
  running,
  state,
  error,
  stateTs: null,
  keyFp: null,
  devKey: false,
})

function setup(packages = true): FakeTb {
  const tb = createFakeTb({
    user: OWNER,
    ponds: [
      { id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน' },
      { id: 'd2', name: 'fishpump-bb', label: 'บ่อล็อบบี้' },
      { id: 'd3', name: 'fishpump-cc', label: 'บ่อหลังบ้าน' },
    ],
    snapshots: {
      d1: makeSnapshot({ telemetry: GOOD, client: link('0.3.2'), server: { active: true } }, NOW - 5000),
      d2: makeSnapshot({ telemetry: GOOD, client: link('0.4.0'), server: { active: true } }, NOW - 5000),
      d3: makeSnapshot({ telemetry: GOOD, client: link('0.3.2'), server: { active: false } }, NOW - 7_200_000),
    },
  })
  tb.devices = [
    dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย'),
    dev('d2', 'fishpump-bb', 'c2', 'โรงแรมริมน้ำ', 'p4'),
    dev('d3', 'fishpump-cc', null, null),
  ]
  tb.firmware = packages
    ? [{ id: 'p4', version: '0.4.0', createdTime: 2 }, { id: 'p3', version: '0.3.2', createdTime: 1 }]
    : []
  tb.deviceFw = { d1: fwOf('0.3.2'), d2: fwOf('0.4.0', 'UPDATED'), d3: fwOf('0.3.2') }
  return tb
}

function setBrowserOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: online })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

afterEach(() => {
  setBrowserOnline(true)
  vi.useRealTimers()
})

const open = async (tb: FakeTb, layout: 'phone' | 'desk' = 'desk', path = '/shop/settings/firmware') => {
  const r = renderApp(tb, path, { layout })
  await screen.findByText('บ่อหน้าบ้าน')
  await waitFor(() => expect(screen.queryByText('กำลังอ่านสถานะ')).toBeNull())
  return r
}
const rowOf = (name: string) => screen.getByText(name).closest('.shop-fw-row') as HTMLElement

test('shows the newest version, counts, statuses, and works via /shop/firmware alias too', async () => {
  await open(setup(), 'desk', '/shop/firmware')
  expect(screen.getByText('ใช้รุ่น 0.4.0 แล้ว')).toBeInTheDocument()
  expect(screen.getByText('ยังเป็นรุ่นเก่า')).toBeInTheDocument()
  expect(screen.getByLabelText('รุ่นที่จะส่ง')).toHaveValue('p4')
  expect(rowOf('บ่อล็อบบี้')).toHaveTextContent('อัปเดตแล้ว')
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('คุณสมชาย')
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('ไม่มีงานอัปเดต')
  expect(rowOf('บ่อหลังบ้าน')).toHaveTextContent('ยังไม่มีลูกค้า')
})

test('offline boards are disabled for selection and show รอบอร์ดออนไลน์ when pending', async () => {
  const tb = setup()
  tb.devices[2] = dev('d3', 'fishpump-cc', null, null, 'p4')
  await open(tb)
  expect(within(rowOf('บ่อหลังบ้าน')).getByRole('checkbox')).toBeDisabled()
  expect(rowOf('บ่อหลังบ้าน')).toHaveTextContent('รอบอร์ดออนไลน์')
  expect(rowOf('บ่อหลังบ้าน')).toHaveTextContent('จะเริ่มเองเมื่อบอร์ดกลับมา')
})

test('rolled back and unknown fw_error show clear messages', async () => {
  const tb = setup()
  tb.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
  tb.deviceFw.d1 = fwOf('0.3.2', 'FAILED', 'rolled_back')
  const r1 = await open(tb)
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('กลับไปรุ่นเดิม')
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('บอร์ดยังทำงานปกติด้วยรุ่น 0.3.2')
  r1.unmount()

  const tb2 = setup()
  tb2.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
  tb2.deviceFw.d1 = fwOf('0.3.2', 'FAILED', 'strange_code')
  const r2 = await open(tb2)
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('รหัส strange_code')
  r2.unmount()
})

test('a board not yet read is shown as loading', async () => {
  const tb = setup()
  tb.deviceFirmware = () => new Promise(() => {})
  renderApp(tb, '/shop/settings/firmware', { layout: 'desk' })
  await screen.findByText('บ่อหน้าบ้าน')
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('กำลังอ่านสถานะ')
  expect(rowOf('บ่อหน้าบ้าน')).not.toHaveTextContent('ไม่มีงานอัปเดต')
})

test('เลือกทุกบ่อที่ยังเก่า selects online outdated boards, skips offline and newer boards, and SaveBar opens confirm Dialog', async () => {
  const tb = setup()
  tb.snapshots.d2 = makeSnapshot({ telemetry: GOOD, client: link('0.5.0'), server: { active: true } }, NOW - 5000)
  tb.deviceFw = { ...tb.deviceFw, d2: fwOf('0.5.0') }
  const sent: Array<[string, string | null]> = []
  const base = tb.assignFirmware.bind(tb)
  tb.assignFirmware = async (id, pkg) => {
    sent.push([id, pkg])
    await base(id, pkg)
  }

  await open(tb, 'phone')
  expect(screen.queryByRole('navigation', { name: 'เมนู' })).toBeNull()
  const goEmpty = screen.getByRole('button', { name: 'เลือกบอร์ดที่จะอัปเดต' })
  expect(goEmpty).toBeDisabled()

  await userEvent.click(screen.getByRole('checkbox', { name: 'เลือกทุกบ่อที่ยังเก่า' }))
  expect(within(rowOf('บ่อหน้าบ้าน')).getByRole('checkbox')).toBeChecked()
  expect(within(rowOf('บ่อหลังบ้าน')).getByRole('checkbox')).not.toBeChecked()
  expect(within(rowOf('บ่อล็อบบี้')).getByRole('checkbox')).not.toBeChecked()

  const go = screen.getByRole('button', { name: 'อัปเดต 1 บอร์ดที่เลือก' })
  await userEvent.click(go)

  const dialog = await screen.findByRole('dialog', { name: 'อัปเดต 1 บอร์ดเป็นรุ่น 0.4.0?' })
  expect(dialog).toHaveTextContent(/30 วินาที/)
  expect(sent).toEqual([])

  await userEvent.click(within(dialog).getByRole('button', { name: 'ส่งอัปเดต' }))
  await waitFor(() => expect(sent).toEqual([['d1', 'p4']]))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('picking a newer board manually shows downgrade warning in confirm Dialog', async () => {
  const tb = setup()
  tb.snapshots.d2 = makeSnapshot({ telemetry: GOOD, client: link('0.5.0'), server: { active: true } }, NOW - 5000)
  tb.deviceFw = { ...tb.deviceFw, d2: fwOf('0.5.0') }
  await open(tb)

  await userEvent.click(within(rowOf('บ่อล็อบบี้')).getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'อัปเดต 1 บอร์ดที่เลือก' }))
  const dialog = await screen.findByRole('dialog')
  expect(dialog).toHaveTextContent('ถอยรุ่น')
})

test('a board that could not be sent can be retried without re-sending already sent boards', async () => {
  const tb = setup()
  // Make d2 online on old version too so 2 online boards can be selected
  tb.snapshots.d2 = makeSnapshot({ telemetry: GOOD, client: link('0.3.2'), server: { active: true } }, NOW - 5000)
  tb.devices[1] = dev('d2', 'fishpump-bb', 'c2', 'โรงแรมริมน้ำ', null)
  tb.deviceFw.d2 = fwOf('0.3.2')

  let fail = true
  const base = tb.assignFirmware.bind(tb)
  const sent: string[] = []
  tb.assignFirmware = async (id, pkg) => {
    sent.push(id)
    if (id === 'd2' && fail) throw new Error('boom')
    await base(id, pkg)
  }
  await open(tb)

  await userEvent.click(screen.getByRole('checkbox', { name: 'เลือกทุกบ่อที่ยังเก่า' }))
  await userEvent.click(screen.getByRole('button', { name: 'อัปเดต 2 บอร์ดที่เลือก' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ส่งอัปเดต' }))

  const retryDialog = await screen.findByRole('dialog', { name: /ส่งไม่สำเร็จ/ })
  expect(retryDialog).toHaveTextContent('บ่อล็อบบี้')
  expect(sent).toEqual(['d1', 'd2'])

  fail = false
  await userEvent.click(within(retryDialog).getByRole('button', { name: 'ลองอีกครั้ง 1 บอร์ด' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(sent).toEqual(['d1', 'd2', 'd2'])
})

test('5s progress polling updates board state automatically without reload', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const tb = setup()
  tb.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
  tb.deviceFw.d1 = fwOf('0.3.2', 'DOWNLOADING')

  const r = await open(tb)
  await waitFor(() => expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('กำลังดาวน์โหลด'))

  tb.deviceFw.d1 = fwOf('0.4.0', 'UPDATED')
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5_200)
  })
  await waitFor(() => expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('อัปเดตแล้ว'))
  r.unmount()
})

test('no package means nothing can be sent and says how to upload', async () => {
  const r = renderApp(setup(false), '/shop/settings/firmware', { layout: 'desk' })
  await screen.findByText('บ่อหน้าบ้าน')
  await waitFor(() => expect(screen.queryByText('กำลังอ่านสถานะ')).toBeNull())
  expect(screen.getByText(phrase('ยังไม่มีรุ่นให้ส่ง อัปโหลดด้วย tb_ota.py ก่อน'))).toBeInTheDocument()
  expect(screen.queryByLabelText('รุ่นที่จะส่ง')).toBeNull()
  expect(screen.getByRole('button', { name: 'เลือกบอร์ดที่จะอัปเดต' })).toBeDisabled()
  for (const box of screen.getAllByRole('checkbox')) expect(box).toBeDisabled()
  r.unmount()
})

test('cancel opens confirm Dialog, clears target, and already-updating board stays noted cleanly', async () => {
  const tb = setup()
  tb.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
  tb.devices[2] = dev('d3', 'fishpump-cc', null, null, 'p4')
  tb.deviceFw.d1 = fwOf('0.3.2', 'DOWNLOADING')
  const r1 = await open(tb)
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('กำลังดาวน์โหลด')
  expect(within(rowOf('บ่อล็อบบี้')).queryByRole('button', { name: /ยกเลิก/ })).toBeNull()

  await userEvent.click(within(rowOf('บ่อหน้าบ้าน')).getByRole('button', { name: /ยกเลิก/ }))
  const dialog = await screen.findByRole('dialog', { name: 'ยกเลิกงานอัปเดตของ บ่อหน้าบ้าน?' })
  expect(dialog).toHaveTextContent('ถ้าบอร์ดกำลังติดตั้งอยู่ จะติดตั้งต่อจนเสร็จ')
  expect(tb.offered).toEqual({})

  await userEvent.click(within(dialog).getByRole('button', { name: 'ยกเลิกงานอัปเดต' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(tb.offered).toEqual({ d1: null })
  r1.unmount()

  // Cancelled job already in UPDATING state keeps clean note and no cancel button
  const tb2 = setup()
  tb2.deviceFw.d1 = fwOf('0.3.2', 'UPDATING')
  const r2 = await open(tb2)
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('ยกเลิกแล้ว บอร์ดติดตั้งรุ่นนี้ต่อจนจบ')
  expect(within(rowOf('บ่อหน้าบ้าน')).queryByRole('button', { name: /ยกเลิก/ })).toBeNull()
  r2.unmount()
})

test('a failure reported before the board was sent again is not shown as the new job', async () => {
  const tb = setup()
  tb.deviceFw.d1 = { ...fwOf('0.3.2', 'FAILED', 'rolled_back'), stateTs: 1000 }
  await open(tb)
  await userEvent.click(within(rowOf('บ่อหน้าบ้าน')).getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'อัปเดต 1 บอร์ดที่เลือก' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ส่งอัปเดต' }))
  await waitFor(() => expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('รอเริ่ม'))
  expect(rowOf('บ่อหน้าบ้าน')).not.toHaveTextContent('กลับไปรุ่นเดิม')
})

test('offline browser disables update button, bulk select, and cancel actions', async () => {
  const tb = setup()
  tb.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
  tb.deviceFw.d1 = fwOf('0.3.2', 'DOWNLOADING')
  await open(tb)

  await userEvent.click(screen.getByRole('checkbox', { name: 'เลือกทุกบ่อที่ยังเก่า' }))
  expect(screen.getByRole('button', { name: 'อัปเดต 1 บอร์ดที่เลือก' })).toBeEnabled()
  expect(within(rowOf('บ่อหน้าบ้าน')).getByRole('button', { name: /ยกเลิก/ })).toBeEnabled()

  act(() => setBrowserOnline(false))
  await waitFor(() => expect(screen.getByRole('button', { name: 'อัปเดต 1 บอร์ดที่เลือก' })).toBeDisabled())
  expect(screen.getByRole('checkbox', { name: 'เลือกทุกบ่อที่ยังเก่า' })).toBeDisabled()
  expect(within(rowOf('บ่อหน้าบ้าน')).getByRole('button', { name: /ยกเลิก/ })).toBeDisabled()
})

test('firmware screen has no axe violations on phone and desk', async () => {
  for (const layout of ['phone', 'desk'] as const) {
    const tb = setup()
    tb.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
    tb.deviceFw.d1 = fwOf('0.3.2', 'DOWNLOADING')
    const r = await open(tb, layout)
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())
    expect(await axe(r.container)).toHaveNoViolations()
    await userEvent.click(screen.getByRole('checkbox', { name: 'เลือกทุกบ่อที่ยังเก่า' }))
    await userEvent.click(screen.getByRole('button', { name: 'อัปเดต 1 บอร์ดที่เลือก' }))
    await screen.findByRole('dialog')
    expect(await axe(r.container)).toHaveNoViolations()
    r.unmount()
  }
})
