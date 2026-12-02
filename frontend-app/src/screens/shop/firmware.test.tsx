import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()

const original = window.matchMedia
function width(wide: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('min-width') ? wide : false,
      media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    }),
  })
}
afterEach(() => Object.defineProperty(window, 'matchMedia', { configurable: true, value: original }))
beforeEach(() => width(true))

const GOOD = { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true, pump_phase: 'ON' }
const link = (v: string) => ({ tb_link: { device_name: 'x', fw_version: v } })
const dev = (id: string, name: string, customerId: string | null, customerTitle: string | null, firmwareId: string | null = null) => ({
  id, name, label: null, customerId, customerTitle, firmwareId, createdTime: 1,
})
const fwOf = (running: string | null, state: string | null = null, error: string | null = null) => ({
  running, state, error, stateTs: null, keyFp: null, devKey: false,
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

const open = async (tb: FakeTb) => {
  const r = renderApp(tb, '/shop/firmware')
  await screen.findByRole('heading', { level: 1, name: 'อัปเดตบอร์ด' })
  await screen.findByRole('table')
  return r
}
const rowOf = (name: string) => screen.getByText(name, { selector: 'b' }).closest('tr')!

test('shows the newest version, the counts and which boards are old', async () => {
  await open(setup())
  expect(screen.getByText('ใช้รุ่น 0.4.0 แล้ว')).toBeInTheDocument()
  expect(screen.getByText('ยังเป็นรุ่นเก่า')).toBeInTheDocument()
  expect(screen.getByLabelText('รุ่นที่จะส่ง')).toHaveValue('p4')
  await waitFor(() => expect(rowOf('บ่อล็อบบี้')).toHaveTextContent('อัปเดตแล้ว'))
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('คุณสมชาย')
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('ไม่มีงานอัปเดต')
  expect(rowOf('บ่อหลังบ้าน')).toHaveTextContent('ยังไม่มีลูกค้า')
})

test('an offline board with a pending update waits for the board', async () => {
  const tb = setup()
  tb.devices[2] = dev('d3', 'fishpump-cc', null, null, 'p4')
  await open(tb)
  await waitFor(() => expect(rowOf('บ่อหลังบ้าน')).toHaveTextContent('รอบอร์ดออนไลน์'))
  expect(rowOf('บ่อหลังบ้าน')).toHaveTextContent('จะเริ่มเองเมื่อบอร์ดกลับมา')
})

test('a board that rolled back says so on the screen', async () => {
  const tb = setup()
  tb.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
  tb.deviceFw.d1 = fwOf('0.3.2', 'FAILED', 'rolled_back')
  await open(tb)
  await waitFor(() => expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('กลับไปรุ่นเดิม'))
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('บอร์ดยังทำงานปกติด้วยรุ่น 0.3.2')
})

test('an unknown fw_error still shows its code', async () => {
  const tb = setup()
  tb.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
  tb.deviceFw.d1 = fwOf('0.3.2', 'FAILED', 'strange_code')
  await open(tb)
  await waitFor(() => expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('รหัส strange_code'))
})

test('a board not yet read is not called finished or failed', async () => {
  const tb = setup()
  tb.deviceFirmware = () => new Promise(() => {})
  await open(tb)
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('กำลังอ่านสถานะ')
  expect(rowOf('บ่อหน้าบ้าน')).not.toHaveTextContent('ไม่มีงานอัปเดต')
})

test('updating asks first, then sends each board once', async () => {
  const tb = setup()
  const sent: Array<[string, string | null]> = []
  const base = tb.assignFirmware.bind(tb)
  tb.assignFirmware = async (id, pkg) => {
    sent.push([id, pkg])
    await base(id, pkg)
  }
  await open(tb)
  const go = screen.getByRole('button', { name: 'อัปเดตบอร์ดที่เลือก' })
  expect(go).toBeDisabled()
  await userEvent.click(within(rowOf('บ่อหน้าบ้าน')).getByRole('checkbox'))
  await userEvent.click(within(rowOf('บ่อหลังบ้าน')).getByRole('checkbox'))
  await userEvent.click(go)
  const sheet = await screen.findByRole('dialog')
  expect(sheet).toHaveTextContent('ส่งรุ่น 0.4.0 ไปที่ 2 บอร์ด?')
  expect(sheet).toHaveTextContent('บ่อหน้าบ้าน')
  expect(sheet).toHaveTextContent('บ่อหลังบ้าน')
  expect(sent).toEqual([])
  const send = within(sheet).getByRole('button', { name: /^ส่งรุ่น 0.4.0/ })
  await userEvent.dblClick(send)
  await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByText('ส่งงานแล้ว')).toHaveLength(2))
  expect(sent).toEqual([['d1', 'p4'], ['d3', 'p4']])
})

// bench 2026-12-02: ThingsBoard held only 0.4.0 while the board ran 0.5.0; "select all" picked it and the
// firmware does not refuse an older image, so one click would have rolled the board back
test('select all leaves out boards already newer, and a newer board picked by hand is warned about', async () => {
  const tb = setup()
  tb.snapshots.d2 = makeSnapshot({ telemetry: GOOD, client: link('0.5.0'), server: { active: true } }, NOW - 5000)
  tb.deviceFw = { ...tb.deviceFw, d2: fwOf('0.5.0') }
  await open(tb)
  await userEvent.click(screen.getAllByRole('checkbox')[0])
  expect(within(rowOf('บ่อหน้าบ้าน')).getByRole('checkbox')).toBeChecked()
  expect(within(rowOf('บ่อล็อบบี้')).getByRole('checkbox')).not.toBeChecked()
  await userEvent.click(screen.getByRole('button', { name: 'อัปเดตบอร์ดที่เลือก' }))
  let sheet = await screen.findByRole('dialog')
  expect(sheet).not.toHaveTextContent('ถอยรุ่น')
  await userEvent.click(within(sheet).getByRole('button', { name: 'ไม่ส่ง' }))

  await userEvent.click(within(rowOf('บ่อล็อบบี้')).getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'อัปเดตบอร์ดที่เลือก' }))
  sheet = await screen.findByRole('dialog')
  expect(within(sheet).getByText(phrase('บ่อล็อบบี้ใช้รุ่น 0.5.0 อยู่ ใหม่กว่า 0.4.0 ส่งแล้วบอร์ดจะถอยรุ่น'))).toBeInTheDocument()
})

test('a board that could not be sent says so and can be tried again by hand', async () => {
  const tb = setup()
  let fail = true
  const base = tb.assignFirmware.bind(tb)
  const sent: string[] = []
  tb.assignFirmware = async (id, pkg) => {
    sent.push(id)
    if (id === 'd3' && fail) throw new Error('boom')
    await base(id, pkg)
  }
  await open(tb)
  await userEvent.click(within(rowOf('บ่อหน้าบ้าน')).getByRole('checkbox'))
  await userEvent.click(within(rowOf('บ่อหลังบ้าน')).getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'อัปเดตบอร์ดที่เลือก' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^ส่งรุ่น 0.4.0/ }))
  const sheet = await screen.findByRole('dialog')
  await within(sheet).findByText('ส่งไม่ได้ ลองอีกครั้ง')
  expect(within(sheet).getAllByText('ส่งงานแล้ว')).toHaveLength(1)
  expect(sent).toEqual(['d1', 'd3'])
  fail = false
  await userEvent.click(within(sheet).getByRole('button', { name: /ลองอีกครั้ง/ }))
  await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByText('ส่งงานแล้ว')).toHaveLength(2))
  expect(sent).toEqual(['d1', 'd3', 'd3'])
})

test('no package means nothing can be sent and says how to upload', async () => {
  await open(setup(false))
  expect(screen.getByText(phrase('ยังไม่มีรุ่นให้ส่ง อัปโหลดด้วย tb_ota.py ก่อน'))).toBeInTheDocument()
  expect(screen.queryByLabelText('รุ่นที่จะส่ง')).toBeNull()
  expect(screen.getByRole('button', { name: 'อัปเดตบอร์ดที่เลือก' })).toBeDisabled()
  for (const box of screen.getAllByRole('checkbox')) expect(box).toBeDisabled()
})

test('cancel clears the target of that board only', async () => {
  const tb = setup()
  tb.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
  tb.devices[2] = dev('d3', 'fishpump-cc', null, null, 'p4')
  tb.deviceFw.d1 = fwOf('0.3.2', 'DOWNLOADING')
  await open(tb)
  await waitFor(() => expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('กำลังดาวน์โหลด'))
  expect(within(rowOf('บ่อล็อบบี้')).queryByRole('button', { name: /ยกเลิก/ })).toBeNull()
  await userEvent.click(within(rowOf('บ่อหน้าบ้าน')).getByRole('button', { name: /ยกเลิก/ }))
  const sheet = await screen.findByRole('dialog')
  expect(sheet).toHaveTextContent('ยกเลิกงานอัปเดตของ บ่อหน้าบ้าน?')
  expect(sheet).toHaveTextContent('ถ้าบอร์ดกำลังติดตั้งอยู่ จะติดตั้งต่อจนเสร็จ')
  expect(tb.offered).toEqual({})
  await userEvent.click(within(sheet).getByRole('button', { name: 'ยกเลิกงานอัปเดต' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(tb.offered).toEqual({ d1: null })
})

test('firmware screen has no axe violations at 1280 and 360 px', async () => {
  for (const wide of [true, false]) {
    width(wide)
    const tb = setup()
    tb.devices[0] = dev('d1', 'fishpump-aa', 'c1', 'คุณสมชาย', 'p4')
    tb.deviceFw.d1 = fwOf('0.3.2', 'DOWNLOADING')
    const r = renderApp(tb, '/shop/firmware')
    await screen.findByText('ส่งรุ่นใหม่ไปที่บอร์ดผ่านอินเทอร์เน็ต ลูกค้าไม่ต้องทำอะไร')
    await waitFor(() => expect(screen.getAllByText('กำลังดาวน์โหลด').length).toBeGreaterThan(0))
    expect(await axe(r.container)).toHaveNoViolations()
    await userEvent.click(screen.getAllByRole('checkbox')[1])
    await userEvent.click(screen.getByRole('button', { name: 'อัปเดตบอร์ดที่เลือก' }))
    await screen.findByRole('dialog')
    expect(await axe(r.container)).toHaveNoViolations()
    r.unmount()
  }
})

test('a failure reported before the board was sent again is not shown as the new job', async () => {
  const tb = setup()
  tb.deviceFw.d1 = { ...fwOf('0.3.2', 'FAILED', 'rolled_back'), stateTs: 1000 }
  await open(tb)
  await userEvent.click(within(rowOf('บ่อหน้าบ้าน')).getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'อัปเดตบอร์ดที่เลือก' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^ส่งรุ่น 0.4.0/ }))
  await within(screen.getByRole('dialog')).findByText('ส่งงานแล้ว')
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'เสร็จ' }))
  await waitFor(() => expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('รอเริ่ม'))
  expect(rowOf('บ่อหน้าบ้าน')).not.toHaveTextContent('กลับไปรุ่นเดิม')
})

test('a cancelled job still being installed says it will finish and has no cancel button', async () => {
  const tb = setup()
  tb.deviceFw.d1 = fwOf('0.3.2', 'UPDATING')
  await open(tb)
  await waitFor(() => expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('กำลังติดตั้ง'))
  expect(rowOf('บ่อหน้าบ้าน')).toHaveTextContent('ยกเลิกแล้ว บอร์ดติดตั้งรุ่นนี้ต่อจนจบ')
  expect(within(rowOf('บ่อหน้าบ้าน')).queryByRole('button', { name: /ยกเลิก/ })).toBeNull()
})

test('a refresh while the send sheet is open keeps the list and the failed board retry', async () => {
  const tb = setup()
  const base = tb.assignFirmware.bind(tb)
  tb.assignFirmware = async (id, pkg) => {
    if (id === 'd3') throw new Error('boom')
    await base(id, pkg)
  }
  await open(tb)
  await userEvent.click(within(rowOf('บ่อหน้าบ้าน')).getByRole('checkbox'))
  await userEvent.click(within(rowOf('บ่อหลังบ้าน')).getByRole('checkbox'))
  await userEvent.click(screen.getByRole('button', { name: 'อัปเดตบอร์ดที่เลือก' }))
  const dialog = await screen.findByRole('dialog')
  // once d1 is sent the refresh reads it on the new version, so a recomputed list would drop it
  tb.deviceFw.d1 = fwOf('0.4.0', 'UPDATED')
  await userEvent.click(within(dialog).getByRole('button', { name: /^ส่งรุ่น 0.4.0/ }))
  const sheet = await screen.findByRole('dialog')
  await within(sheet).findByText('ส่งไม่ได้ ลองอีกครั้ง')
  await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByRole('listitem')).toHaveLength(2))
  expect(within(screen.getByRole('dialog')).getByRole('button', { name: /ลองอีกครั้ง 1 บอร์ด/ })).toBeInTheDocument()
  expect(screen.getByRole('dialog')).toHaveTextContent('ส่งรุ่น 0.4.0 ไปที่ 2 บอร์ด?')
})
