import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient } from '@tanstack/react-query'
import { axe } from 'vitest-axe'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

beforeEach(() => {
  sessionStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
})

const NOW = Date.now()
const FAKE_SECRET = 'fake-secret-for-tests'
const dev = (id: string, name: string, createdTime: number, customerId: string | null = null) => ({
  id,
  name,
  label: null,
  customerId,
  customerTitle: customerId ? 'คุณสมชาย' : null,
  firmwareId: null,
  createdTime,
})
const ONLINE = () => makeSnapshot({ server: { active: true }, telemetry: { pt100_temp_c: 26.4, water_ph: 7.6, relay1_on: true } }, Date.now())
const JUST_ONLINE = () => makeSnapshot({ server: { active: true } }, Date.now())

function setup(over: { board?: 'none' | 'offline' | 'online' } = {}): FakeTb {
  const tb = createFakeTb({ user: OWNER })
  tb.customers = [
    { id: 'c1', title: 'คุณสมชาย', phone: null, email: null },
    { id: 'c2', title: 'คุณวิไล', phone: null, email: null },
  ]
  tb.devices = [dev('old', 'fishpump-given', 5, 'c2')]
  if (over.board && over.board !== 'none') {
    tb.devices.push(dev('new', 'fishpump-7a2c90', NOW))
    tb.snapshots.new = over.board === 'online' ? ONLINE() : makeSnapshot({ server: { active: false } }, NOW)
  }
  tb.provision = { key: 'fake-key-abc', secret: FAKE_SECRET }
  tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: null, server: 'tb.shop.example' }
  return tb
}

const seed = (s: Record<string, unknown>) =>
  sessionStorage.setItem(
    'fp.add',
    JSON.stringify({ step: 2, pond: 'บ่อสวนญี่ปุ่น', customerId: 'c1', deviceId: null, since: NOW - 1000, pickedAt: null, done: [], skippedSafe: false, ...s }),
  )

const open = async (tb: FakeTb, layout: 'phone' | 'desk' = 'desk') => {
  const r = renderApp(tb, '/shop/add', { layout })
  await screen.findByRole('progressbar', { name: 'ขั้นตอน' })
  return r
}
const bindButton = () => screen.getByRole('button', { name: /^ผูกบอร์ดนี้กับ|กำลังผูก|ลองอีกครั้ง/ })

test('step 1 shows 4-step Progress, pond name, customer OptionRows, and inline new-customer sheet', async () => {
  const tb = setup()
  await open(tb)

  const prog = screen.getByRole('progressbar', { name: 'ขั้นตอน' })
  expect(prog).toHaveAttribute('aria-valuenow', '1')
  expect(prog).toHaveAttribute('aria-valuemax', '4')
  expect(screen.getByText('ขั้นที่ 1 จาก 4')).toBeInTheDocument()

  const next = screen.getByRole('button', { name: 'ถัดไป: ผูกบอร์ด' })
  expect(next).toBeDisabled()

  await userEvent.type(screen.getByLabelText('ชื่อบ่อ'), 'บ่อสวนญี่ปุ่น')
  const group = await screen.findByRole('radiogroup', { name: 'ลูกค้า' })
  expect(within(group).getByRole('radio', { name: /ยังไม่มอบให้ใคร/ })).toBeInTheDocument()

  // Inline new-customer sheet
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มลูกค้าใหม่' }))
  const sheet = await screen.findByRole('dialog', { name: 'เพิ่มลูกค้า' })
  await userEvent.type(within(sheet).getByLabelText('ชื่อลูกค้าหรือร้าน'), 'คุณอรุณ')
  await userEvent.type(within(sheet).getByLabelText('อีเมล'), 'arun@example.com')
  await userEvent.click(within(sheet).getByRole('button', { name: 'สร้างบัญชีและรับลิงก์' }))
  await userEvent.click(await within(sheet).findByRole('button', { name: 'เสร็จแล้ว' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'เพิ่มลูกค้า' })).toBeNull())

  await userEvent.click(await within(group).findByRole('radio', { name: /คุณสมชาย/ }))
  await userEvent.click(next)

  expect(await screen.findByRole('heading', { name: 'ใส่ข้อมูลนี้ในหน้าเว็บของบอร์ด' })).toBeInTheDocument()
  expect(screen.getByRole('progressbar', { name: 'ขั้นตอน' })).toHaveAttribute('aria-valuenow', '2')
  expect(JSON.parse(sessionStorage.getItem('fp.add')!)).toMatchObject({ step: 2, pond: 'บ่อสวนญี่ปุ่น', customerId: 'c1' })
})

test('step 2 shows server, port 1883, masked provision secrets with reveal and copy', async () => {
  seed({})
  await open(setup())
  expect(await screen.findByText('tb.shop.example')).toBeInTheDocument()
  expect(within(screen.getByText('พอร์ต').closest('.kv')!).getByText('1883')).toBeInTheDocument()
  expect(screen.getByText('fake-key-abc')).toBeInTheDocument()
  expect(screen.queryByText(FAKE_SECRET)).not.toBeInTheDocument()

  const written: string[] = []
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void written.push(t) } })
  await userEvent.click(screen.getByRole('button', { name: 'คัดลอก Provision secret' }))
  expect(written).toEqual([FAKE_SECRET])

  await userEvent.click(screen.getByRole('button', { name: 'แสดง' }))
  expect(screen.getByText(FAKE_SECRET)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'ซ่อน' }))
  expect(screen.queryByText(FAKE_SECRET)).not.toBeInTheDocument()
  expect(screen.getByText(phrase('ต่อไม่ติด ให้เช็กพอร์ตก่อน ต้องเป็น 1883'))).toBeInTheDocument()
})

test('on plain http (no clipboard API) the provision secret is still copied without revealing it', async () => {
  seed({})
  await open(setup())
  await screen.findByText('fake-key-abc')
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
  const copied: string[] = []
  Object.defineProperty(document, 'execCommand', {
    configurable: true,
    value: (cmd: string) => {
      const el = document.activeElement
      if (cmd === 'copy' && el instanceof HTMLTextAreaElement) copied.push(el.value)
      return true
    },
  })
  try {
    await userEvent.click(screen.getByRole('button', { name: 'คัดลอก Provision secret' }))
    expect(copied).toEqual([FAKE_SECRET])
    expect(await screen.findByText(phrase('คัดลอก Provision secret แล้ว'))).toBeInTheDocument()
    expect(screen.queryByText(FAKE_SECRET)).not.toBeInTheDocument()
  } finally {
    Reflect.deleteProperty(document, 'execCommand')
  }
})

test('a shop with no server set says where to set it, and failed profile/provision offer retry', async () => {
  seed({})
  const tb = setup()
  tb.shopProfileValue = { name: null, phone: null, server: null }
  const a = await open(tb)
  expect(await screen.findByText('ยังไม่ได้ตั้ง ตั้งได้ที่ ข้อมูลร้าน')).toBeInTheDocument()
  a.unmount()

  const tb2 = setup()
  tb2.shopProfile = async () => {
    throw new HttpErrorLike()
  }
  tb2.provision = null
  await open(tb2)
  expect(await screen.findByText(phrase('โหลดข้อมูลร้านไม่สำเร็จ'))).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ลองอ่านข้อมูลร้านอีกครั้ง' })).toBeInTheDocument()
  expect(await screen.findByText(phrase('ThingsBoard ยังไม่ได้ตั้งการลงทะเบียนบอร์ด ให้ผู้พัฒนารัน tb_setup.py'))).toBeInTheDocument()
})

class HttpErrorLike extends Error {
  constructor() {
    super('boom')
  }
}

test('live wait polling detects a newly registered board without reload', async () => {
  seed({})
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const tb = setup()
  const r = await open(tb)
  await screen.findByText('fake-key-abc')
  await screen.findByText('tb.shop.example')
  expect(await screen.findByText(/เจ้าของธุรกิจ · ร้านปลาสวย/)).toBeInTheDocument()
  expect(await screen.findByText(phrase('ยังไม่เห็นบอร์ดใหม่ หน้านี้เปลี่ยนเองเมื่อบอร์ดลงทะเบียน ปกติไม่เกิน 1 นาทีหลังบันทึกในหน้าเว็บของบอร์ด'))).toBeInTheDocument()
  tb.devices.push(dev('new', 'fishpump-7a2c90', Date.now()))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5500)
  })
  expect(await screen.findByRole('radio', { name: /fishpump-7a2c90/ })).toBeInTheDocument()
  expect(screen.queryByText('fishpump-given')).not.toBeInTheDocument()
  r.unmount()
})

test('choosing a board shows checklist + เจอบอร์ดแล้ว, and warns after 2 minutes offline', async () => {
  seed({})
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const tb = setup({ board: 'offline' })
  const r = await open(tb)
  await screen.findByText('fake-key-abc')
  await screen.findByText('tb.shop.example')
  expect(await screen.findByText(/เจ้าของธุรกิจ · ร้านปลาสวย/)).toBeInTheDocument()
  await userEvent.click(await screen.findByRole('radio', { name: /fishpump-7a2c90/ }))
  expect(await screen.findByText(phrase(/เจอบอร์ดแล้ว · fishpump-7a2c90/))).toBeInTheDocument()
  const list = await screen.findByRole('list', { name: 'ความคืบหน้าของบอร์ด' })
  expect(list).toHaveAttribute('aria-live', 'polite')
  await waitFor(() => expect(within(list).getByText('บอร์ดต่อ Wi‑Fi บ้านลูกค้าแล้ว').closest('li')).toHaveClass('done'))
  expect(within(list).getByText('บอร์ดต่อเซิร์ฟเวอร์ของร้าน').closest('li')).toHaveClass('now')
  expect(bindButton()).toBeDisabled()

  await act(async () => {
    await vi.advanceTimersByTimeAsync(121_000)
  })
  expect(await screen.findByText(phrase('เกิน 2 นาทีแล้วยังไม่ติด ให้เช็กพอร์ตในหน้าเว็บของบอร์ดว่าเป็น 1883'))).toBeInTheDocument()
  r.unmount()
})

test('binding creates shop asset, labels pond, assigns customer, and invalidates lists', async () => {
  const spy = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  await open(tb)
  await waitFor(() => expect(bindButton()).toBeEnabled())
  spy.mockClear()
  await userEvent.dblClick(bindButton())
  expect(await screen.findByText('ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้')).toBeInTheDocument()
  expect(tb.ensuredAssets).toEqual([{ id: 'new', name: 'fishpump-7a2c90' }])
  expect(tb.labels.new).toBe('บ่อสวนญี่ปุ่น')
  expect(tb.assigned.new).toBe('c1')
  expect(tb.log.filter((l) => l.startsWith('assignDevice'))).toEqual(['assignDevice:new'])
  const keys = spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey?: unknown } | undefined)?.queryKey))
  expect(keys).toEqual(expect.arrayContaining(['["ponds"]', '["shop-devices"]', '["shop-customers"]']))
  spy.mockRestore()
})

test('failed assignment retries without making a second asset', async () => {
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  const assign = tb.assignDevice
  let fail = true
  tb.assignDevice = async (c, d) => {
    if (fail) throw new Error('boom')
    return assign(c, d)
  }
  await open(tb)
  await waitFor(() => expect(bindButton()).toBeEnabled())
  await userEvent.click(bindButton())
  const problem = await screen.findByRole('alert')
  expect(problem).toHaveTextContent('มอบบ่อให้ลูกค้าไม่สำเร็จ')
  fail = false
  await userEvent.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
  await screen.findByText('ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้')
  expect(tb.ensuredAssets).toHaveLength(1)
  expect(tb.assigned.new).toBe('c1')
})

test('step 3 links to safe range and keeps step on return, and skip shows warning on step 4', async () => {
  seed({ step: 3, deviceId: 'new', pickedAt: NOW, done: ['asset', 'label', 'assign'] })
  const tb = setup({ board: 'online' })
  const a = await open(tb)
  expect(screen.getByRole('progressbar', { name: 'ขั้นตอน' })).toHaveAttribute('aria-valuenow', '3')
  expect(screen.getByRole('link', { name: 'ตั้งช่วงปลอดภัย' })).toHaveAttribute('href', '/shop/add/safe/new')
  a.unmount()

  await open(tb)
  expect(screen.getByRole('progressbar', { name: 'ขั้นตอน' })).toHaveAttribute('aria-valuenow', '3')
  await userEvent.click(screen.getByRole('button', { name: 'ข้ามไปก่อน' }))

  expect(screen.getByRole('progressbar', { name: 'ขั้นตอน' })).toHaveAttribute('aria-valuenow', '4')
  await waitFor(() => expect(screen.getByText('ปลาปลอดภัย')).toBeInTheDocument())
  expect(screen.getByText(/ยังไม่ได้ตั้งช่วงปลอดภัย/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'กลับไปตั้งช่วงปลอดภัย' })).toBeInTheDocument()
  expect(screen.getByText('บ่อสวนญี่ปุ่น')).toBeInTheDocument()
  expect(screen.getByText('คุณสมชาย')).toBeInTheDocument()
  expect(screen.getByText('fishpump-7a2c90')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'เปิดหน้าบ่อนี้' })).toHaveAttribute('href', '/shop/pond/new')

  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มบ่ออีก' }))
  expect(sessionStorage.getItem('fp.add')).toBeNull()
  expect(screen.getByRole('progressbar', { name: 'ขั้นตอน' })).toHaveAttribute('aria-valuenow', '1')
})

test('shop staff opening safe range from step 3 can edit, save, and return to step 4', async () => {
  seed({ step: 3, deviceId: 'new', pickedAt: NOW, done: ['asset', 'label', 'assign'] })
  const tb = setup({ board: 'online' })
  tb.ponds = [{ id: 'new', name: 'fishpump-7a2c90', label: 'บ่อสวนญี่ปุ่น' }]
  tb.snapshots.new = makeSnapshot({
    client: {
      alarm_rules: [
        { id: 1, name: 'temp', signal: 'pt100_temp_c', condition: 'outside_range', lo: 24, hi: 28, delay_sec: 300, severity: 'CRITICAL', enabled: true },
        { id: 2, name: 'ph', signal: 'water_ph', condition: 'outside_range', lo: 6.8, hi: 8.2, delay_sec: 300, severity: 'MAJOR', enabled: true },
      ],
    },
    server: { active: true },
  }, NOW - 1000)

  const { router } = await open(tb, 'phone')
  await userEvent.click(screen.getByRole('link', { name: 'ตั้งช่วงปลอดภัย' }))
  await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe('/shop/add/safe/new'))

  expect(await screen.findByRole('heading', { name: 'อุณหภูมิน้ำ' })).toBeInTheDocument()
  expect(screen.queryByText(/บัญชีคนในบ้านดูช่วงปกติได้อย่างเดียว/)).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: 'ลดอุณหภูมิต่ำสุด' }))
  const saveBtn = screen.getByRole('button', { name: 'บันทึกลงบอร์ด' })
  expect(saveBtn).toBeEnabled()
  await userEvent.click(saveBtn)

  await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe('/shop/add?step=4'))
  expect(await screen.findByRole('heading', { name: 'ตรวจและเปิดใช้' })).toBeInTheDocument()
  expect(screen.getByText('ตั้งค่าแล้ว')).toBeInTheDocument()
})

test('useUnsavedGuard prompts when navigating away mid-wizard and allows staying or leaving', async () => {
  const tb = setup()
  const r = await open(tb, 'desk')
  await userEvent.type(screen.getByLabelText('ชื่อบ่อ'), 'บ่อใหม่')

  // Click another tab in SideNav to trigger router blocker
  const nav = screen.getByRole('navigation', { name: 'เมนู' })
  await userEvent.click(within(nav).getByRole('button', { name: /^ลูกค้า/ }))

  const guardDialog = await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })
  await userEvent.click(within(guardDialog).getByRole('button', { name: 'แก้ต่อ' }))
  expect(screen.queryByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })).toBeNull()
  expect(r.router.state.location.pathname).toBe('/shop/add')

  await userEvent.click(within(nav).getByRole('button', { name: /^ลูกค้า/ }))
  const guardDialog2 = await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })
  await userEvent.click(within(guardDialog2).getByRole('button', { name: 'ทิ้งที่แก้' }))
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/customers'))
})

test('cancel button clears wizard and returns to /shop without unsaved prompt', async () => {
  seed({})
  const r = await open(setup())
  await userEvent.click(await screen.findByRole('button', { name: 'ยกเลิก' }))
  expect(sessionStorage.getItem('fp.add')).toBeNull()
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop'))
})

test('on phone, step 2 renders board map SVG with F styles', async () => {
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  tb.snapshots.new = JUST_ONLINE()
  const { container } = await open(tb, 'phone')
  expect(screen.getByText('ผูกบอร์ดกับ บ่อสวนญี่ปุ่น')).toBeInTheDocument()
  const bmn = () => container.querySelector('.shop-bmn')!
  expect(bmn()).toHaveTextContent('บอร์ด')
  expect(bmn()).toHaveTextContent('เซิร์ฟเวอร์ร้าน')
  expect(bmn()).toHaveTextContent('มือถือร้าน')
  await waitFor(() => expect(bmn().querySelectorAll('line.done')).toHaveLength(1))
})

test('on phone, back button steps back one wizard step (4 -> 3 -> 2 -> 1 -> /shop)', async () => {
  seed({ step: 4, deviceId: 'new', pickedAt: NOW, done: ['asset', 'label', 'assign'] })
  const tb = setup({ board: 'online' })
  const r = await open(tb, 'phone')

  expect(screen.getByRole('progressbar', { name: 'ขั้นตอน' })).toHaveAttribute('aria-valuenow', '4')
  await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
  expect(await screen.findByRole('progressbar', { name: 'ขั้นตอน' })).toHaveAttribute('aria-valuenow', '3')

  await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
  expect(await screen.findByRole('progressbar', { name: 'ขั้นตอน' })).toHaveAttribute('aria-valuenow', '2')

  await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
  expect(await screen.findByRole('progressbar', { name: 'ขั้นตอน' })).toHaveAttribute('aria-valuenow', '1')

  // Step 1 back triggers unsaved guard when dirty, and confirming exits to /shop
  await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
  const dlg = await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })
  await userEvent.click(within(dlg).getByRole('button', { name: 'ทิ้งที่แก้' }))
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop'))
})

test('add pond screens have no axe violations across all 4 steps on phone and desk', async () => {
  for (const layout of ['phone', 'desk'] as const) {
    for (const s of [{ step: 1 }, { step: 2, deviceId: 'new', pickedAt: NOW }, { step: 3, deviceId: 'new' }, { step: 4, deviceId: 'new' }]) {
      sessionStorage.clear()
      seed(s)
      const r = await open(setup({ board: 'online' }), layout)
      await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())
      expect(await axe(r.container)).toHaveNoViolations()
      r.unmount()
    }
  }
})
