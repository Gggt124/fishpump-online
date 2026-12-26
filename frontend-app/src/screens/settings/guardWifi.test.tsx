import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { okSnapshot } from '@/test/snapshots'

// these tests wait on password hashing and slow timers, and flake on a loaded machine under the default 5 s
vi.setConfig({ testTimeout: 60_000 })

const NOW = Date.now()
const TEST_PW = 'test-pw-123'

const WIFI = {
  ssid: 'HomeWiFi_5G', ip: '192.168.1.34', auto: true,
  profiles: [{ ssid: 'HomeWiFi_5G', auto: true, connected: true }, { ssid: 'HomeWiFi_2.4G', auto: false, connected: false }],
}
const PROTECTION = (source: string) => ({
  config_source: source,
  pump: { enabled: true, prime_sec: 20, dry_trip_sec: 10, retry_wait_min: 5, retry_backoff: true, max_retries: 3 },
})

function snapshot(opts: { active?: boolean; wifi?: unknown; protection?: unknown; serverTs?: number } = {}) {
  const base = okSnapshot(NOW)
  const sTs = opts.serverTs ?? NOW - 3000
  const extra = makeSnapshot({ client: { wifi: WIFI, cfg_protection: opts.protection ?? PROTECTION('stored') } }, sTs)
  const client: Record<string, unknown> = { ...base.client, cfg_protection: extra.client.cfg_protection }
  if (opts.wifi !== null) client.wifi = extra.client.wifi
  return {
    telemetry: { ...base.telemetry, wifi_rssi_dbm: { ts: NOW - 3000, value: -55 } },
    client: client as typeof base.client,
    server: { active: { ts: sTs, value: opts.active ?? true } },
  }
}

const SHOP = { name: 'ร้านปลาคราฟ', phone: '081-234-5678' }

async function openGuard(tb: FakeTb, layout: 'phone' | 'narrow' | 'desk' = 'phone') {
  renderApp(tb, '/settings/d1/guard', { layout })
  await screen.findByRole('heading', { level: 1, name: 'กันปั๊มเดินแห้ง' })
  await waitFor(() => expect(document.querySelector('.skel')).toBeNull())
}
async function openWifi(tb: FakeTb, layout: 'phone' | 'narrow' | 'desk' = 'phone') {
  renderApp(tb, '/settings/d1/wifi', { layout })
  await screen.findByRole('heading', { level: 1, name: 'Wi‑Fi ของบอร์ด' })
  await waitFor(() => expect(document.querySelector('.skel')).toBeNull())
}
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const NETWORKS = [
  { ssid: 'HomeWiFi_2.4G', rssi: -72, auth: 'wpa2', channel: 6, connected: false },
  { ssid: 'NeighbourNet', rssi: -48, auth: 'wpa2', channel: 1, connected: false },
  { ssid: 'NeighbourNet', rssi: -80, auth: 'wpa2', channel: 11, connected: false },
  { ssid: '', rssi: -30, auth: 'open', channel: 3, connected: false },
]

async function scanAndPick(tb: FakeTb, ssid: string) {
  tb.onRpc('wifi.scan', { ok: true, reply: { ok: true, networks: NETWORKS } })
  await click('ค้นหา Wi‑Fi')
  await userEvent.click(await screen.findByRole('radio', { name: new RegExp(ssid) }))
}

describe('guard screen (ง4)', () => {
  test('guard screen shows the board values and has no way to change them', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() }, shop: SHOP })
    tb.alarmCounts['d1/rule_65001'] = 2
    await openGuard(tb)
    expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
    expect(screen.getByText('เฝ้าอยู่')).toBeInTheDocument()
    expect(screen.getByText('น้ำไหลผ่านปั๊มปกติ')).toBeInTheDocument()
    expect(screen.getByText(phrase('ถ้าน้ำไม่ไหลผ่านปั๊ม ระบบตัดปั๊มทันที เพราะปั๊มที่หมุนโดยไม่มีน้ำจะร้อนจนไหม้ได้ภายในไม่กี่นาที'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ค่าเหล่านี้ร้านตั้งให้เหมาะกับปั๊มและท่อของบ่อคุณ ถ้าคิดว่าควรเปลี่ยน โทรหาร้าน'))).toBeInTheDocument()
    expect(screen.getByText('ร้านตั้งไว้ · ดูอย่างเดียว')).toBeInTheDocument()
    const kv = (label: string) => screen.getByText(label).closest('.kv') as HTMLElement
    expect(kv('รอน้ำขึ้นหลังเปิดปั๊ม')).toHaveTextContent('20 วินาที')
    expect(kv('ตัดปั๊มเมื่อไม่มีน้ำนาน')).toHaveTextContent('10 วินาที')
    expect(kv('รอแล้วลองเปิดใหม่')).toHaveTextContent('5 นาที')
    expect(kv('เว้นนานขึ้นทุกครั้งที่ลอง')).toHaveTextContent('ใช่')
    expect(kv('ลองใหม่ได้สูงสุด')).toHaveTextContent('3 ครั้ง แล้วล็อก')
    await waitFor(() => expect(kv('ล็อกปั๊มใน 30 วัน')).toHaveTextContent('2 ครั้ง'))
    expect(screen.queryByText(/ตัดปั๊มใน 30 วัน/)).toBeNull()
    expect(screen.getByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')
    expect(screen.queryAllByRole('textbox')).toEqual([])
    expect(screen.queryAllByRole('switch')).toEqual([])
    expect(tb.rpcCalls).toEqual([])
  })

  test('without a shop number the contact link still goes to /settings/contact', async () => {
    await openGuard(createFakeTb({ snapshots: { d1: snapshot() } }))
    expect(screen.getByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')
  })

  test('without cfg_protection it says the values have not come', async () => {
    const s = snapshot()
    delete (s.client as Record<string, unknown>).cfg_protection
    await openGuard(createFakeTb({ snapshots: { d1: s } }))
    expect(screen.getByText('ยังไม่ได้ค่าจากบอร์ด')).toBeInTheDocument()
    expect(screen.queryByText('ร้านตั้งไว้ · ดูอย่างเดียว')).toBeNull()
  })

  test.each(['clamped', 'defaults_after_error'])('guard screen warns about %s settings', async (source) => {
    await openGuard(createFakeTb({ snapshots: { d1: snapshot({ protection: PROTECTION(source) }) } }))
    expect(screen.getByText(phrase('ค่าบางตัวในบอร์ดเคยตั้งไว้นอกขีดปลอดภัย บอร์ดปรับให้อยู่ในขีดแล้ว แจ้งร้านให้ตรวจ'))).toBeInTheDocument()
  })

  test('guard screen warns when the board still has the factory values', async () => {
    await openGuard(createFakeTb({ snapshots: { d1: snapshot({ protection: PROTECTION('defaults') }) } }))
    expect(screen.getByText(phrase('บอร์ดยังใช้ค่าตั้งต้น ร้านยังไม่ได้ตั้งให้เหมาะกับบ่อนี้'))).toBeInTheDocument()
  })

  test('stored settings carry no warning', async () => {
    await openGuard(createFakeTb({ snapshots: { d1: snapshot() } }))
    expect(screen.queryByText(/นอกขีดปลอดภัย|ค่าตั้งต้น/)).toBeNull()
  })
})

describe('wifi screen (ง5)', () => {
  test('shows the network in use and the saved networks', async () => {
    await openWifi(createFakeTb({ snapshots: { d1: snapshot() } }))
    expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
    const card = screen.getByRole('heading', { level: 2, name: 'HomeWiFi_5G' }).closest('.card') as HTMLElement
    expect(card).toHaveTextContent('ต่ออยู่ · สัญญาณดี')
    expect(within(card).getByText('ต่ออัตโนมัติเมื่อเปิดบอร์ด').closest('.kv')).toHaveTextContent('ใช่')
    expect(within(card).getByText('ที่อยู่ในบ้าน (IP)').closest('.kv')).toHaveTextContent('192.168.1.34')
    expect(screen.getByText(phrase('ใช้อยู่ · ลบไม่ได้ระหว่างใช้'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ตั้ง IP เอง หรือปิด Wi‑Fi ของบอร์ด ต้องทำที่บ้าน ผ่านหน้าเว็บของบอร์ด'))).toBeInTheDocument()
  })

  test('the network in use has no delete button', async () => {
    await openWifi(createFakeTb({ snapshots: { d1: snapshot() } }))
    const rows = [...document.querySelectorAll<HTMLElement>('.lst .row')]
    const inUse = rows.find((r) => r.textContent?.includes('ใช้อยู่'))!
    const other = rows.find((r) => !r.textContent?.includes('ใช้อยู่'))!
    expect(inUse).toHaveTextContent('HomeWiFi_5G')
    expect(within(inUse).queryByRole('button')).toBeNull()
    expect(other).toHaveTextContent('HomeWiFi_2.4G')
    expect(within(other).getByRole('button', { name: 'ลบ' })).toBeEnabled()
  })

  test('forgetting asks first, sends the name, and says it is gone without the save toast', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    await openWifi(tb)
    await click('ลบ')
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('heading', { name: 'ลบ HomeWiFi_2.4G ออกจากบอร์ดไหม?' })).toBeInTheDocument()
    expect(tb.rpcCalls).toEqual([])
    await userEvent.click(within(sheet).getByRole('button', { name: 'ลบ' }))
    await screen.findByText(phrase('ลบ HomeWiFi_2.4G ออกจากบอร์ดแล้ว'))
    expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'wifi.profiles.forget', params: { ssid: 'HomeWiFi_2.4G' } }])
    expect(screen.queryByText('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'ลบ' })).toBeNull()
  })

  test('cancelling the delete sends nothing', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    await openWifi(tb)
    await click('ลบ')
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ยกเลิก' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(tb.rpcCalls).toEqual([])
  })

  test('a failed delete stays in the sheet with the reason', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    tb.onRpc('wifi.profiles.forget', { ok: false, error: 'in_use', reply: null })
    await openWifi(tb)
    await click('ลบ')
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ลบ' }))
    expect(await screen.findByText(phrase(/Wi‑Fi ที่บอร์ดใช้อยู่ตอนนี้แก้หรือลบจากแอปไม่ได้/))).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByText(/ลบ HomeWiFi_2.4G ออกจากบอร์ดแล้ว/)).toBeNull()
  })

  test('scan lists each name once, strongest first, and never an empty name', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    tb.onRpc('wifi.scan', { ok: true, reply: { ok: true, networks: NETWORKS } })
    await openWifi(tb)
    expect(screen.queryByRole('radiogroup')).toBeNull()
    await click('ค้นหา Wi‑Fi')
    const list = await screen.findByRole('radiogroup', { name: 'รายชื่อ Wi‑Fi' })
    const names = within(list).getAllByRole('radio').map((o) => o.textContent)
    expect(names).toEqual(['NeighbourNetสัญญาณดี', 'HomeWiFi_2.4Gสัญญาณอ่อน'])
    expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'wifi.scan', params: {} }])
  })

  test('scan_busy says to wait and try again', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    tb.onRpc('wifi.scan', { ok: false, error: 'scan_busy', reply: null })
    await openWifi(tb)
    await click('ค้นหา Wi‑Fi')
    expect(await screen.findByText(phrase(/บอร์ดกำลังค้นหา Wi‑Fi อยู่ รอสักครู่แล้วกดค้นหาอีกครั้ง/))).toBeInTheDocument()
    expect(screen.queryByText(/ยังไม่ได้บันทึก/)).toBeNull()
  })

  test('the try button waits for a chosen network', async () => {
    await openWifi(createFakeTb({ snapshots: { d1: snapshot() } }))
    expect(screen.getByRole('button', { name: 'ต่อ Wi‑Fi นี้' })).toBeDisabled()
  })

  test('the password box is hidden, not remembered, and can be shown', async () => {
    await openWifi(createFakeTb({ snapshots: { d1: snapshot() } }))
    const box = screen.getByLabelText('รหัส Wi‑Fi')
    expect(box).toHaveAttribute('type', 'password')
    expect(screen.getByText('เว้นว่างได้ ถ้าบันทึกรหัสไว้แล้ว')).toBeInTheDocument()
    expect(screen.getByText(phrase('บอร์ดจะรีสตาร์ตไปลอง Wi‑Fi ใหม่ ถ้าต่อไม่ได้ บอร์ดกลับมาใช้ Wi‑Fi เดิมเอง ปั๊มและความเย็นยังทำงานตามปกติ'))).toBeInTheDocument()
    await click('แสดงรหัสผ่าน')
    expect(box).toHaveAttribute('type', 'text')
    await click('ซ่อนรหัสผ่าน')
    expect(box).toHaveAttribute('type', 'password')
  })

  test('wifi connect sends ssid and password once and clears the password field', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    let release = () => {}
    tb.onRpc('wifi.connect', () => new Promise((res) => { release = () => res({ ok: true, reply: { ok: true, staged: true } }) }))
    await openWifi(tb)
    await scanAndPick(tb, 'HomeWiFi_2.4G')
    await userEvent.type(screen.getByLabelText(/รหัส Wi‑Fi ของ HomeWiFi_2\.4G/), TEST_PW)
    await click('ต่อ Wi‑Fi นี้')
    expect(screen.getByLabelText(/รหัส Wi‑Fi ของ HomeWiFi_2\.4G/)).toHaveValue('')
    expect(screen.getByRole('button', { name: /กำลังส่ง/ })).toHaveAttribute('aria-disabled', 'true')
    await act(async () => release())
    expect(tb.rpcCalls.filter((c) => c.method === 'wifi.connect')).toEqual([
      { deviceId: 'd1', method: 'wifi.connect', params: { ssid: 'HomeWiFi_2.4G', password: TEST_PW } },
    ])
    expect(await screen.findByText(phrase(/บอร์ดกำลังเปลี่ยนไปใช้ HomeWiFi_2\.4G/))).toBeInTheDocument()
    expect(screen.queryByText('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว')).toBeNull()
  })

  test('a failed connect says why and does not claim a change', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    tb.onRpc('wifi.connect', { ok: false, error: 'staging_active', reply: null })
    await openWifi(tb)
    await scanAndPick(tb, 'HomeWiFi_2.4G')
    await click('ต่อ Wi‑Fi นี้')
    expect(await screen.findByText(phrase(/บอร์ดกำลังเปลี่ยน Wi‑Fi อยู่แล้ว รอให้เสร็จก่อน/))).toBeInTheDocument()
    expect(screen.queryByText(/บอร์ดกำลังเปลี่ยนไปใช้/)).toBeNull()
  })

  async function connectTo(tb: FakeTb) {
    tb.onRpc('wifi.connect', { ok: true, reply: { ok: true, staged: true } })
    await openWifi(tb)
    await scanAndPick(tb, 'HomeWiFi_2.4G')
    await click('ต่อ Wi‑Fi นี้')
    await screen.findByText(phrase(/บอร์ดกำลังเปลี่ยนไปใช้ HomeWiFi_2\.4G/))
  }
  const later = (parts: Parameters<typeof makeSnapshot>[0]) => makeSnapshot(parts, Date.now() + 5_000)

  test('while the board restarts every action button is disabled', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    await connectTo(tb)
    act(() => tb.push('d1', later({ server: { active: false } })))
    expect(screen.getByText(phrase(/บอร์ดกำลังเปลี่ยนไปใช้ HomeWiFi_2\.4G/))).toBeInTheDocument()
    for (const name of ['ค้นหา Wi‑Fi', 'ลบ', 'ต่อ Wi‑Fi นี้']) expect(screen.getByRole('button', { name })).toBeDisabled()
  })

  test('joined: says it is connected', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    await connectTo(tb)
    act(() => tb.push('d1', later({ client: { wifi: { ...WIFI, ssid: 'HomeWiFi_2.4G' } }, server: { active: true } })))
    expect(await screen.findByText(phrase(/ต่อ HomeWiFi_2\.4G แล้ว/))).toBeInTheDocument()
  })

  test('a rollback is reported as not connected, never as success', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    await connectTo(tb)
    act(() => tb.push('d1', later({ server: { active: false } })))
    act(() => tb.push('d1', later({ client: { wifi: WIFI }, server: { active: true } })))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('ต่อ HomeWiFi_2.4G ไม่ได้')
    expect(alert).toHaveTextContent('บอร์ดกลับมาใช้ HomeWiFi_5G แล้ว ตรวจชื่อและรหัส Wi‑Fi แล้วลองอีกครั้ง')
    expect(screen.queryByText(/ต่อ HomeWiFi_2\.4G แล้ว/)).toBeNull()
  })

  test('the network in use is not offered as a choice', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    tb.onRpc('wifi.scan', { ok: true, reply: { ok: true, networks: [{ ssid: 'HomeWiFi_5G', rssi: -40 }, { ssid: 'NeighbourNet', rssi: -65 }] } })
    await openWifi(tb)
    await click('ค้นหา Wi‑Fi')
    const list = await screen.findByRole('radiogroup', { name: 'รายชื่อ Wi‑Fi' })
    expect(within(list).getAllByRole('radio').map((o) => o.textContent)).toEqual(['NeighbourNetสัญญาณพอใช้'])
  })

  test('a re-scan without the chosen network clears the choice', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    await openWifi(tb)
    await scanAndPick(tb, 'HomeWiFi_2.4G')
    expect(screen.getByRole('button', { name: 'ต่อ Wi‑Fi นี้' })).toBeEnabled()
    tb.onRpc('wifi.scan', { ok: true, reply: { ok: true, networks: [{ ssid: 'NeighbourNet', rssi: -60 }] } })
    await click('ค้นหา Wi‑Fi')
    await waitFor(() => expect(within(screen.getByRole('radiogroup', { name: 'รายชื่อ Wi‑Fi' })).queryAllByRole('radio')).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'ต่อ Wi‑Fi นี้' })).toBeDisabled()
    expect(tb.rpcCalls.filter((c) => c.method === 'wifi.connect')).toEqual([])
  })

  test('the delete button in the dialog is disabled when the board goes offline', async () => {
    const tb = createFakeTb({ snapshots: { d1: snapshot() } })
    await openWifi(tb)
    await click('ลบ')
    const sheet = await screen.findByRole('dialog')
    act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, Date.now() + 5_000)))
    await waitFor(() => expect(within(sheet).getByRole('button', { name: 'ลบ' })).toHaveAttribute('aria-disabled', 'true'))
    expect(within(sheet).getByText(phrase('ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'))).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'ลบ' }))
    expect(tb.rpcCalls).toEqual([])
  })

  test('a phone clock behind the server does not make old board reports look new', async () => {
    const ahead = Date.now() + 120_000
    const tb = createFakeTb({ snapshots: { d1: snapshot({ serverTs: ahead }) } })
    tb.onRpc('wifi.connect', { ok: true, reply: { ok: true, staged: true } })
    await openWifi(tb)
    await scanAndPick(tb, 'HomeWiFi_2.4G')
    await click('ต่อ Wi‑Fi นี้')
    await screen.findByText(phrase(/บอร์ดกำลังเปลี่ยนไปใช้ HomeWiFi_2\.4G/))
    act(() => tb.push('d1', makeSnapshot({ client: { wifi: WIFI }, server: { active: true } }, ahead - 1_000)))
    act(() => tb.push('d1', makeSnapshot({ client: { wifi: { ...WIFI, ssid: 'HomeWiFi_2.4G' } } }, ahead - 500)))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.getByText(phrase(/บอร์ดกำลังเปลี่ยนไปใช้ HomeWiFi_2\.4G/))).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('without the wifi attribute it says so and cannot send', async () => {
    await openWifi(createFakeTb({ snapshots: { d1: snapshot({ wifi: null }) } }))
    expect(screen.getByText('ยังไม่ได้ค่าจากบอร์ด')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ต่อ Wi‑Fi นี้' })).toBeDisabled()
  })

  test('an offline board cannot scan, delete or connect', async () => {
    await openWifi(createFakeTb({ snapshots: { d1: snapshot({ active: false }) } }))
    expect(screen.getByText(phrase('ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'))).toBeInTheDocument()
    for (const name of ['ค้นหา Wi‑Fi', 'ลบ', 'ต่อ Wi‑Fi นี้']) expect(screen.getByRole('button', { name })).toBeDisabled()
  })
})

test('guard and wifi screens have no axe violations across phone, narrow, and desk', async () => {
  for (const layout of ['phone', 'narrow', 'desk'] as const) {
    const tb = createFakeTb({ snapshots: { d1: snapshot() }, shop: SHOP })
    const g = renderApp(tb, '/settings/d1/guard', { layout })
    await screen.findByText('รอน้ำขึ้นหลังเปิดปั๊ม')
    await waitFor(async () => expect(await axe(g.container)).toHaveNoViolations())
    g.unmount()
    const w = renderApp(tb, '/settings/d1/wifi', { layout })
    await screen.findByText('Wi‑Fi ที่บันทึกไว้')
    await waitFor(async () => expect(await axe(w.container)).toHaveNoViolations())
    w.unmount()
  }
})
