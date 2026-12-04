import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient } from '@tanstack/react-query'
import { axe } from 'vitest-axe'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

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
beforeEach(() => {
  width(true)
  sessionStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: original })
})

const NOW = Date.now()
const FAKE_SECRET = 'fake-secret-for-tests'
const dev = (id: string, name: string, createdTime: number, customerId: string | null = null) => ({
  id, name, label: null, customerId, customerTitle: customerId ? 'คุณสมชาย' : null, firmwareId: null, createdTime,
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

/** the wizard as the app keeps it, to start in the middle */
const seed = (s: Record<string, unknown>) =>
  sessionStorage.setItem('fp.add', JSON.stringify({ step: 2, pond: 'บ่อสวนญี่ปุ่น', customerId: 'c1', deviceId: null, since: NOW - 1000, pickedAt: null, done: [], ...s }))

const open = async (tb: FakeTb, path = '/shop/add') => {
  const r = renderApp(tb, path)
  await screen.findByRole('list', { name: 'ขั้นตอน' })
  return r
}
const bindButton = () => screen.getByRole('button', { name: /^ผูกบอร์ดนี้กับ|กำลังผูก|ลองอีกครั้ง/ })

test('step one asks for the pond name and the customer, and moves on only with a name', async () => {
  const tb = setup()
  await open(tb)
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('ตั้งชื่อบ่อและลูกค้า')
  expect(screen.getByRole('link', { name: 'เพิ่มลูกค้าใหม่' })).toHaveAttribute('href', '/shop/customers')
  const next = screen.getByRole('button', { name: 'ถัดไป: ผูกบอร์ด' })
  expect(next).toBeDisabled()
  await userEvent.type(screen.getByLabelText('ชื่อบ่อ'), 'บ่อสวนญี่ปุ่น')
  await waitFor(() => expect(screen.getByRole('option', { name: 'คุณสมชาย' })).toBeInTheDocument())
  expect(screen.getByRole('option', { name: 'ยังไม่มอบให้ใคร' })).toBeInTheDocument()
  await userEvent.selectOptions(screen.getByLabelText('ลูกค้า'), 'c1')
  await userEvent.click(next)
  expect(await screen.findByRole('heading', { name: 'ใส่ข้อมูลนี้ในหน้าเว็บของบอร์ด' })).toBeInTheDocument()
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('ผูกบอร์ด')
  expect(JSON.parse(sessionStorage.getItem('fp.add')!)).toMatchObject({ step: 2, pond: 'บ่อสวนญี่ปุ่น', customerId: 'c1' })
})

test('the board step shows server, port 1883 and the provision key with the secret hidden', async () => {
  seed({})
  await open(setup())
  expect(await screen.findByText('tb.shop.example')).toBeInTheDocument()
  expect(screen.getByText('1883', { selector: 'b' })).toBeInTheDocument()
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

test('on plain http (no clipboard API) the provision secret is still copied', async () => {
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
    expect(await screen.findByText('คัดลอก Provision secret แล้ว')).toBeInTheDocument()
    expect(screen.queryByText(FAKE_SECRET), 'copying does not reveal the secret').not.toBeInTheDocument()
  } finally {
    Reflect.deleteProperty(document, 'execCommand')
  }
})

test('a shop with no server set says where to set it', async () => {
  seed({})
  const tb = setup()
  tb.shopProfileValue = { name: null, phone: null, server: null }
  await open(tb)
  expect(await screen.findByText('ยังไม่ได้ตั้ง ตั้งได้ที่ ตั้งค่าร้าน')).toBeInTheDocument()
})

test('a shop profile that failed to load is not called unset', async () => {
  seed({})
  const tb = setup()
  tb.shopProfile = async () => { throw new Error('boom') }
  await open(tb)
  expect(await screen.findByText(phrase('โหลดข้อมูลร้านไม่สำเร็จ'))).toBeInTheDocument()
  expect(screen.queryByText('ยังไม่ได้ตั้ง ตั้งได้ที่ ตั้งค่าร้าน')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ลองอ่านข้อมูลร้านอีกครั้ง' })).toBeInTheDocument()
})

test('no provisioning set up says to run tb_setup.py', async () => {
  seed({})
  const tb = setup()
  tb.provision = null
  await open(tb)
  expect(await screen.findByText(phrase('ThingsBoard ยังไม่ได้ตั้งการลงทะเบียนบอร์ด ให้ผู้พัฒนารัน tb_setup.py'))).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'แสดง' })).not.toBeInTheDocument()
})

test('a new board appears without reloading the page', async () => {
  seed({})
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const tb = setup()
  await open(tb)
  expect(await screen.findByText(phrase('ยังไม่เห็นบอร์ดใหม่ หน้านี้เปลี่ยนเองเมื่อบอร์ดลงทะเบียน ปกติไม่เกิน 1 นาทีหลังบันทึกในหน้าเว็บของบอร์ด'))).toBeInTheDocument()
  tb.devices.push(dev('new', 'fishpump-7a2c90', Date.now()))
  await act(async () => { await vi.advanceTimersByTimeAsync(5500) })
  expect(await screen.findByRole('radio', { name: /fishpump-7a2c90 · ลงทะเบียน/ })).toBeInTheDocument()
  expect(screen.queryByText('fishpump-given')).not.toBeInTheDocument()
})

test('choosing a board shows its checklist, and bind stays off until it is online', async () => {
  seed({})
  const tb = setup({ board: 'offline' })
  await open(tb)
  await userEvent.click(await screen.findByRole('radio', { name: /fishpump-7a2c90/ }))
  const list = await screen.findByRole('list', { name: 'ความคืบหน้าของบอร์ด' })
  expect(list).toHaveAttribute('aria-live', 'polite')
  await waitFor(() => expect(within(list).getByText('บอร์ดต่อ Wi‑Fi บ้านลูกค้าแล้ว').closest('li')).toHaveClass('done'))
  expect(within(list).getByText('บอร์ดต่อเซิร์ฟเวอร์ของร้าน').closest('li')).toHaveClass('now')
  expect(within(list).getByText('ได้ค่าแรกจากเซ็นเซอร์').closest('li')).toHaveClass('todo')
  expect(bindButton()).toBeDisabled()
  expect(bindButton()).toHaveTextContent('ผูกบอร์ดนี้กับ บ่อสวนญี่ปุ่น')
})

test('a board still not online after two minutes says to check the port', async () => {
  seed({})
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const tb = setup({ board: 'offline' })
  await open(tb)
  await userEvent.click(await screen.findByRole('radio', { name: /fishpump-7a2c90/ }))
  expect(screen.queryByText(phrase('เกิน 2 นาทีแล้วยังไม่ติด ให้เช็กพอร์ตในหน้าเว็บของบอร์ดว่าเป็น 1883'))).not.toBeInTheDocument()
  await act(async () => { await vi.advanceTimersByTimeAsync(121_000) })
  expect(await screen.findByText(phrase('เกิน 2 นาทีแล้วยังไม่ติด ให้เช็กพอร์ตในหน้าเว็บของบอร์ดว่าเป็น 1883'))).toBeInTheDocument()
})

test('binding makes the shop asset, names the pond and assigns it to the customer', async () => {
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  await open(tb)
  await waitFor(() => expect(bindButton()).toBeEnabled())
  await userEvent.click(bindButton())
  expect(await screen.findByText('ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้')).toBeInTheDocument()
  expect(tb.ensuredAssets).toEqual([{ id: 'new', name: 'fishpump-7a2c90' }])
  expect(tb.labels.new).toBe('บ่อสวนญี่ปุ่น')
  expect(tb.assigned.new).toBe('c1')
  expect(tb.log.filter((l) => l.startsWith('assignDevice'))).toEqual(['assignDevice:new'])
})

test('with no customer chosen nothing is assigned', async () => {
  seed({ deviceId: 'new', pickedAt: NOW, customerId: null })
  const tb = setup({ board: 'online' })
  await open(tb)
  await waitFor(() => expect(bindButton()).toBeEnabled())
  await userEvent.click(bindButton())
  await screen.findByText('ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้')
  expect(tb.labels.new).toBe('บ่อสวนญี่ปุ่น')
  expect(tb.log.filter((l) => l.startsWith('assignDevice'))).toEqual([])
})

test('double tap on bind binds once', async () => {
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  await open(tb)
  await waitFor(() => expect(bindButton()).toBeEnabled())
  const b = bindButton()
  await userEvent.dblClick(b)
  await screen.findByText('ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้')
  expect(tb.ensuredAssets).toHaveLength(1)
  expect(tb.log.filter((l) => l.startsWith('assignDevice'))).toHaveLength(1)
})

test('a failed assignment can be retried without a second asset', async () => {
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
  expect(problem).toHaveTextContent('ลองอีกครั้ง')
  expect(tb.labels.new).toBe('บ่อสวนญี่ปุ่น')
  fail = false
  await userEvent.click(screen.getByRole('button', { name: 'ลองอีกครั้ง' }))
  await screen.findByText('ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้')
  expect(tb.ensuredAssets).toHaveLength(1)
  expect(tb.assigned.new).toBe('c1')
})

test('a missing asset profile is said in words, with the step that failed', async () => {
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  tb.ensureShopAsset = async () => { throw new Error('no_asset_profile') }
  await open(tb)
  await waitFor(() => expect(bindButton()).toBeEnabled())
  await userEvent.click(bindButton())
  expect(await screen.findByRole('alert')).toHaveTextContent('tb_setup.py')
  expect(tb.labels.new).toBeUndefined()
})

test('coming back from the safe range screen returns to the same step', async () => {
  seed({ step: 3, deviceId: 'new', pickedAt: NOW, done: ['asset', 'label', 'assign'] })
  const tb = setup({ board: 'online' })
  const a = await open(tb)
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('ช่วงปลอดภัย')
  expect(screen.getByRole('link', { name: 'ตั้งช่วงปลอดภัย' })).toHaveAttribute('href', '/settings/new/safe')
  a.unmount()
  await open(tb)
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('ช่วงปลอดภัย')
})

test('the last step sums up the pond and clears the wizard when it ends', async () => {
  seed({ step: 3, deviceId: 'new', pickedAt: NOW, done: ['asset', 'label', 'assign'] })
  const tb = setup({ board: 'online' })
  await open(tb)
  await userEvent.click(screen.getByRole('button', { name: 'ข้ามไปก่อน' }))
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('ตรวจและเปิดใช้')
  await waitFor(() => expect(screen.getByText('ปลาปลอดภัย')).toBeInTheDocument())
  expect(screen.getByText('บ่อสวนญี่ปุ่น')).toBeInTheDocument()
  expect(screen.getByText('คุณสมชาย')).toBeInTheDocument()
  expect(screen.getByText('fishpump-7a2c90')).toBeInTheDocument()
  expect(screen.getByText(phrase('ผูกบอร์ดแล้ว ลูกค้าเห็นบ่อนี้ทันทีที่เข้าสู่ระบบ'))).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'เปิดหน้าบ่อนี้' })).toHaveAttribute('href', '/shop/pond/new')
  await userEvent.click(screen.getByRole('button', { name: 'เพิ่มบ่ออีก' }))
  expect(sessionStorage.getItem('fp.add')).toBeNull()
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('ตั้งชื่อบ่อและลูกค้า')
})

test('cancel clears the wizard and goes back to the shop', async () => {
  seed({})
  await open(setup())
  await userEvent.click(await screen.findByRole('link', { name: 'ยกเลิก' }))
  expect(sessionStorage.getItem('fp.add')).toBeNull()
  expect(await screen.findByRole('heading', { level: 1, name: 'ภาพรวมทุกบ่อ' })).toBeInTheDocument()
})

test('on a phone the board step is one card with the board, shop server and phone', async () => {
  width(false)
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  tb.snapshots.new = JUST_ONLINE()
  const { container } = await open(tb)
  expect(screen.getByText('ผูกบอร์ดกับ บ่อสวนญี่ปุ่น')).toBeInTheDocument()
  const bmn = () => container.querySelector('.bmn.bm')!
  expect(bmn()).toHaveTextContent('บอร์ด')
  expect(bmn()).toHaveTextContent('เซิร์ฟเวอร์ร้าน')
  expect(bmn()).toHaveTextContent('มือถือช่าง')
  await waitFor(() => expect(bmn().querySelectorAll('line.done')).toHaveLength(1))
  expect(screen.getByRole('link', { name: 'ยกเลิก' })).toHaveAttribute('href', '/shop')
})

test('add pond screens have no axe violations at 1280 and 360 px', async () => {
  for (const wide of [true, false]) {
    width(wide)
    for (const s of [{ step: 1 }, { step: 2, deviceId: 'new', pickedAt: NOW }, { step: 3, deviceId: 'new' }, { step: 4, deviceId: 'new' }]) {
      sessionStorage.clear()
      seed(s)
      const r = await open(setup({ board: 'online' }))
      await screen.findByRole('listitem', { current: 'step' })
      await waitFor(() => expect(document.querySelector('.splash, [aria-busy="true"]')).toBeNull())
      expect(await axe(r.container)).toHaveNoViolations()
      r.unmount()
    }
  }
})

test('the customer line says loading or unreadable, never "not given to anyone", while the list is unknown', async () => {
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  tb.listCustomers = async () => { throw new Error('boom') }
  await open(tb)
  const row = async () => (await screen.findByText('ลูกค้า', { selector: 'span' })).closest('.kv')!
  await waitFor(async () => expect(await row()).toHaveTextContent('อ่านไม่ได้'))
  expect(await row()).not.toHaveTextContent('ยังไม่มอบให้ใคร')
})

test('a chosen customer that is not in the loaded list says unreadable, not loading forever', async () => {
  seed({ deviceId: 'new', pickedAt: NOW, customerId: 'gone' })
  await open(setup({ board: 'online' }))
  const row = async () => (await screen.findByText('ลูกค้า', { selector: 'span' })).closest('.kv')!
  await waitFor(async () => expect(await row()).toHaveTextContent('อ่านไม่ได้'))
  expect(await row()).not.toHaveTextContent('กำลังโหลด')
})

test('the customer line says loading while the list is loading', async () => {
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  tb.listCustomers = () => new Promise(() => {})
  await open(tb)
  const kv = (await screen.findByText('ลูกค้า', { selector: 'span' })).closest('.kv')!
  expect(kv).toHaveTextContent('กำลังโหลด…')
})

test('boards cannot be switched during a bind, and a new pick after a failure clears the error', async () => {
  seed({ pickedAt: NOW })
  const tb = setup({ board: 'online' })
  tb.devices.push(dev('other', 'fishpump-other', NOW + 1))
  tb.snapshots.other = ONLINE()
  let release: () => void = () => {}
  const gate = new Promise<void>((r) => { release = r })
  tb.assignDevice = async () => { await gate; throw new Error('boom') }
  await open(tb)
  await userEvent.click(await screen.findByRole('radio', { name: /fishpump-7a2c90/ }))
  await waitFor(() => expect(bindButton()).toBeEnabled())
  await userEvent.click(bindButton())
  expect(screen.getByRole('radio', { name: /fishpump-other/ })).toBeDisabled()
  release()
  expect(await screen.findByRole('alert')).toHaveTextContent('มอบบ่อให้ลูกค้าไม่สำเร็จ')
  expect(bindButton()).toHaveTextContent('ลองอีกครั้ง')
  await userEvent.click(screen.getByRole('radio', { name: /fishpump-other/ }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(bindButton()).toHaveTextContent('ผูกบอร์ดนี้กับ')
  expect(JSON.parse(sessionStorage.getItem('fp.add')!)).toMatchObject({ deviceId: 'other', done: [] })
})

test('a board list still loading or failed is not called empty', async () => {
  seed({})
  const tb = setup()
  tb.listShopDevices = () => new Promise(() => {})
  const a = await open(tb)
  expect(screen.getByText('กำลังโหลด…', { selector: 'p' })).toBeInTheDocument()
  expect(screen.queryByText(phrase('ยังไม่เห็นบอร์ดใหม่ หน้านี้เปลี่ยนเองเมื่อบอร์ดลงทะเบียน ปกติไม่เกิน 1 นาทีหลังบันทึกในหน้าเว็บของบอร์ด'))).not.toBeInTheDocument()
  a.unmount()
  const tb2 = setup()
  tb2.listShopDevices = async () => { throw new Error('boom') }
  await open(tb2)
  expect(await screen.findByText(phrase('อ่านรายการบอร์ดไม่ได้ หน้านี้จะลองอ่านใหม่เองทุก 5 วินาที'))).toBeInTheDocument()
  expect(screen.queryByText(phrase('ยังไม่เห็นบอร์ดใหม่ หน้านี้เปลี่ยนเองเมื่อบอร์ดลงทะเบียน ปกติไม่เกิน 1 นาทีหลังบันทึกในหน้าเว็บของบอร์ด'))).not.toBeInTheDocument()
})

const invalidated = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey?: unknown } | undefined)?.queryKey))

test('binding marks the pond lists and the customer list for a new read, so the pond page finds the new pond', async () => {
  const spy = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  await open(tb)
  await waitFor(() => expect(bindButton()).toBeEnabled())
  spy.mockClear()
  await userEvent.click(bindButton())
  await screen.findByText('ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้')
  // the lists the pond screens keep for 10 s were read before this board was bound
  expect(invalidated(spy)).toEqual(expect.arrayContaining(['["ponds"]', '["shop-devices"]', '["shop-customers"]']))
  spy.mockRestore()
})

test('a bind that fails after the asset and the name were made still marks the lists, because the pond is already a pond of the shop', async () => {
  const spy = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
  seed({ deviceId: 'new', pickedAt: NOW })
  const tb = setup({ board: 'online' })
  tb.assignDevice = async () => {
    throw new Error('boom')
  }
  await open(tb)
  await waitFor(() => expect(bindButton()).toBeEnabled())
  spy.mockClear()
  await userEvent.click(bindButton())
  expect(await screen.findByRole('alert')).toHaveTextContent('มอบบ่อให้ลูกค้าไม่สำเร็จ')
  expect(tb.ensuredAssets).toHaveLength(1)
  expect(invalidated(spy)).toEqual(expect.arrayContaining(['["ponds"]', '["shop-devices"]', '["shop-customers"]']))
  spy.mockRestore()
})
