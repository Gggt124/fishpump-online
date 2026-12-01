import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { OWNER, createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { noDataSnapshot, okSnapshot } from '@/test/snapshots'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'

/** a board that has sent its settings: timer set 1, Wi-Fi, firmware, signal */
function fullSnapshot() {
  const now = Date.now()
  const base = okSnapshot(now)
  const extra = makeSnapshot(
    {
      client: {
        cfg_pump: { water_set1_on: 1800, water_set1_off: 1800, water_set2_on: 600, water_set2_off: 3000 },
        wifi: { ssid: 'HomeWiFi_5G', ip: '192.168.1.40' },
        tb_link: { fw_version: '0.4.0' },
      },
      telemetry: { pump_active_set: 1, wifi_rssi_dbm: -55 },
    },
    now - 4000,
  )
  return { telemetry: { ...base.telemetry, ...extra.telemetry }, client: { ...base.client, ...extra.client }, server: base.server }
}

const group = (name: string) => screen.getByRole('heading', { level: 2, name }).nextElementSibling as HTMLElement

async function openSettings(tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })) {
  renderApp(tb, '/settings')
  await screen.findByRole('heading', { level: 1, name: 'ตั้งค่า' })
  return tb
}

test('settings lists the groups of the board in order, without the rows this round cannot do', async () => {
  await openSettings()
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['บ่อนี้', 'อุปกรณ์', 'บอร์ดที่บ่อ', 'แอป', 'บัญชี'])
  for (const gone of ['ชื่อและรูปบ่อ', 'การแจ้งเตือนบนมือถือ', 'ล่าสุดแล้ว']) expect(screen.queryByText(new RegExp(gone))).toBeNull()
  expect(screen.getByRole('link', { name: /ช่วงปลอดภัยและการแจ้งเตือน/ })).toHaveAttribute('href', '/settings/d1/safe')
  expect(screen.getByRole('link', { name: /ตั้งเวลาปั๊มน้ำ/ })).toHaveAttribute('href', '/settings/d1/pump')
  expect(screen.getByRole('link', { name: /ความเย็น/ })).toHaveAttribute('href', '/pond/d1/cooling')
  expect(screen.getByRole('link', { name: /กันปั๊มเดินแห้ง/ })).toHaveAttribute('href', '/settings/d1/guard')
  expect(screen.getByRole('link', { name: /Wi‑Fi ของบอร์ด/ })).toHaveAttribute('href', '/settings/d1/wifi')
  expect(screen.getByRole('link', { name: /การแสดงผล/ })).toHaveAttribute('href', '/settings/display')
  expect(screen.getByRole('link', { name: 'ตั้งค่า', current: 'page' })).toBeInTheDocument()
})

test('rows show the board values', async () => {
  await openSettings()
  expect(within(group('บ่อนี้')).getByText(phrase('น้ำ 24–28° · pH 7.0–8.2'))).toBeInTheDocument()
  const device = within(group('อุปกรณ์'))
  expect(device.getByText(phrase('เปิด 30 นาที · พัก 30 นาที'))).toBeInTheDocument()
  expect(device.getByText(phrase('อัตโนมัติ'))).toBeInTheDocument()
  expect(device.getByText(phrase('เปิดอยู่ · ตั้งโดยช่าง'))).toBeInTheDocument()
  const board = within(group('บอร์ดที่บ่อ'))
  expect(board.getByText(phrase('HomeWiFi_5G · สัญญาณดี'))).toBeInTheDocument()
  expect(board.getByText('0.4.0')).toBeInTheDocument()
  expect(board.getByText('ช่างเป็นคนอัปเดต')).toBeInTheDocument()
  const app = within(group('แอป'))
  expect(app.getByText(phrase('ธีมสว่าง · ตัวอักษรปกติ'))).toBeInTheDocument()
  expect(app.getByRole('button', { name: /ค่าไฟต่อหน่วย/ })).toHaveTextContent('5.00 บาท')
  const account = within(group('บัญชี'))
  expect(account.getByText('somchai@gmail.com')).toBeInTheDocument()
  expect(account.getByText(phrase('เจ้าของบ่อ · 1 บ่อ'))).toBeInTheDocument()
})

test('the pump row follows the timer set the board is using', async () => {
  const s = fullSnapshot()
  s.telemetry.pump_active_set = { ts: Date.now(), value: 2 }
  await openSettings(createFakeTb({ snapshots: { d1: s } }))
  expect(within(group('อุปกรณ์')).getByText(phrase('เปิด 10 นาที · พัก 50 นาที'))).toBeInTheDocument()
})

test('rows say so when the board values have not arrived, never a made-up number', async () => {
  await openSettings(createFakeTb({ snapshots: { d1: noDataSnapshot(Date.now()) } }))
  expect(within(group('บ่อนี้')).getByText(phrase(MISSING))).toBeInTheDocument()
  expect(within(group('อุปกรณ์')).getAllByText(phrase(MISSING))).toHaveLength(3)
  expect(within(group('บอร์ดที่บ่อ')).getAllByText(phrase(MISSING))).toHaveLength(2)
})

test('with no range rules the row shows the default range and says it is not set', async () => {
  const s = fullSnapshot()
  s.client.alarm_rules = { ts: Date.now(), value: [] }
  await openSettings(createFakeTb({ snapshots: { d1: s } }))
  const box = within(group('บ่อนี้'))
  expect(box.getByText(phrase('น้ำ 24–28° · pH 7.0–8.2 · ยังไม่ได้ตั้ง'))).toBeInTheDocument()
  expect(box.queryByText(phrase(MISSING))).toBeNull()
})

test('with both range rules set the row shows the range alone', async () => {
  await openSettings()
  expect(within(group('บ่อนี้')).queryByText(/ยังไม่ได้ตั้ง/)).toBeNull()
})

test('guard off shows the lock and who to call', async () => {
  const s = fullSnapshot()
  s.client.cfg_protection = { ts: Date.now(), value: { pump: { enabled: false } } }
  await openSettings(createFakeTb({ snapshots: { d1: s } }))
  const row = screen.getByRole('link', { name: /กันปั๊มเดินแห้ง/ })
  expect(within(row).getByText(phrase('ปิดอยู่ · ติดต่อช่าง'))).toBeInTheDocument()
  expect(row.querySelector('.lock .i-lock')).not.toBeNull()
})

test('the shop group hides when there is no shop name or phone', async () => {
  await openSettings()
  expect(screen.queryByRole('heading', { name: 'ช่างประจำบ่อ' })).toBeNull()
})

test('the shop group shows the shop and a phone link', async () => {
  await openSettings(createFakeTb({ snapshots: { d1: fullSnapshot() }, shop: { name: 'ร้านปลาสวย', phone: '081-234-5678' } }))
  const shop = await screen.findByRole('heading', { level: 2, name: 'ช่างประจำบ่อ' })
  const g = within(shop.nextElementSibling as HTMLElement)
  expect(g.getByText(phrase('ร้านปลาสวย'))).toBeInTheDocument()
  expect(g.getByRole('link', { name: 'โทร' })).toHaveAttribute('href', 'tel:0812345678')
})

test('a tenant admin sees the shop owner role and the number of ponds', async () => {
  await openSettings(createFakeTb({ user: OWNER, snapshots: { d1: fullSnapshot() } }))
  expect(within(group('บัญชี')).getByText(phrase('เจ้าของร้าน · 1 บ่อ'))).toBeInTheDocument()
})

test('display choices save to user settings and apply at once', async () => {
  const tb = await openSettings()
  await userEvent.click(screen.getByRole('link', { name: /การแสดงผล/ }))
  await screen.findByRole('heading', { level: 1, name: 'การแสดงผล' })

  await userEvent.click(screen.getByRole('radio', { name: 'มืด' }))
  expect(document.querySelector('.ph')).toHaveAttribute('data-theme', 'dark')
  await userEvent.click(screen.getByRole('radio', { name: 'ใหญ่' }))
  expect(document.documentElement.style.fontSize).toBe('115%')
  await userEvent.click(screen.getByRole('switch', { name: 'ให้ภาพขยับ' }))
  await userEvent.click(screen.getByRole('switch', { name: 'สั่นเมื่อกดปุ่มสำคัญ' }))

  await waitFor(() => expect(tb.savedSettings).toHaveLength(4))
  expect(tb.savedSettings.at(-1)).toEqual({ fishpump: { theme: 'dark', textSize: 'large', motion: false, vibrate: false } })
  expect(screen.getByRole('switch', { name: 'ให้ภาพขยับ' })).toHaveAttribute('aria-checked', 'false')
  expect(screen.getByText(phrase('ปิดได้ถ้าเวียนหัว หรืออยากประหยัดแบตเตอรี่'))).toBeInTheDocument()
  expect(screen.getByText(phrase('มีผลเฉพาะในแอป หน้าเข้าสู่ระบบใช้หน้าตาเดียวเสมอ'))).toBeInTheDocument()
})

test('the text size sample is the real status of the current pond', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  renderApp(tb, '/settings/display')
  const sample = await screen.findByText('ตัวอย่าง')
  expect(await within(sample.parentElement as HTMLElement).findByRole('status')).toHaveTextContent('ปลาปลอดภัย')
})

test('a display change that could not reach the account says it is only on this phone', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  tb.saveUserSettings = async () => {
    throw new Error('offline')
  }
  renderApp(tb, '/settings/display')
  await userEvent.click(await screen.findByRole('radio', { name: 'มืด' }))
  expect(await screen.findByText(phrase('ใช้ในเครื่องนี้แล้ว แต่ยังบันทึกลงบัญชีไม่ได้ ลองอีกครั้งภายหลัง'))).toBeInTheDocument()
  expect(document.querySelector('.ph')).toHaveAttribute('data-theme', 'dark')
})

async function openPrice(tb: ReturnType<typeof createFakeTb>) {
  renderApp(tb, '/settings')
  await userEvent.click(await screen.findByRole('button', { name: /ค่าไฟต่อหน่วย/ }))
  return await screen.findByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })
}

test('unit price stays between 1 and 15 baht in 0.25 steps', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  const dlg = await openPrice(tb)
  await userEvent.click(within(dlg).getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' }))
  expect(within(dlg).getByText('5.25 บาท')).toBeInTheDocument()
  for (let i = 0; i < 20; i++) {
    const less = within(dlg).getByRole('button', { name: 'ลดราคาต่อหน่วย' })
    if ((less as HTMLButtonElement).disabled) break
    await userEvent.click(less)
  }
  expect(within(dlg).getByText('1.00 บาท')).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: 'ลดราคาต่อหน่วย' })).toBeDisabled()
  await userEvent.click(within(dlg).getByRole('button', { name: 'บันทึก' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(tb.savedSettings.at(-1)).toEqual({ fishpump: expect.objectContaining({ unitPrice: 1 }) })
  expect(screen.getByRole('button', { name: /ค่าไฟต่อหน่วย/ })).toHaveTextContent('1.00 บาท')
})

test('unit price stops at 15 baht', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  tb.settings = { fishpump: { unitPrice: 14.75 } }
  const dlg = await openPrice(tb)
  await waitFor(() => expect(within(dlg).getByText('14.75 บาท')).toBeInTheDocument())
  await userEvent.click(within(dlg).getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' }))
  expect(within(dlg).getByText('15.00 บาท')).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' })).toBeDisabled()
})

test('a price sheet opened before the saved price arrives follows it, and saves it unchanged', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  const arrivals: Array<(v: Record<string, unknown>) => void> = []
  tb.userSettings = () => new Promise((r) => { arrivals.push(r) })
  const dlg = await openPrice(tb)
  expect(within(dlg).getByText('5.00 บาท')).toBeInTheDocument()
  await act(async () => arrivals.forEach((arrive) => arrive({ fishpump: { unitPrice: 7.5 } })))
  expect(await within(dlg).findByText('7.50 บาท')).toBeInTheDocument()
  await userEvent.click(within(dlg).getByRole('button', { name: 'บันทึก' }))
  await waitFor(() => expect(tb.savedSettings).toHaveLength(1))
  expect(tb.savedSettings[0]).toEqual({ fishpump: expect.objectContaining({ unitPrice: 7.5 }) })
})

test('cancelling the unit price sheet saves nothing', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  const dlg = await openPrice(tb)
  await userEvent.click(within(dlg).getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' }))
  await userEvent.click(within(dlg).getByRole('button', { name: 'ยกเลิก' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(tb.savedSettings).toEqual([])
})

test('a unit price that only reached this phone says so and keeps the sheet open', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  tb.saveUserSettings = async () => {
    throw new Error('offline')
  }
  const dlg = await openPrice(tb)
  await userEvent.click(within(dlg).getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' }))
  await userEvent.click(within(dlg).getByRole('button', { name: 'บันทึก' }))
  expect(await within(dlg).findByText(phrase('ใช้ในเครื่องนี้แล้ว แต่ยังบันทึกลงบัญชีไม่ได้ ลองอีกครั้งภายหลัง'))).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /ค่าไฟต่อหน่วย/ })[0]).toHaveTextContent('5.25 บาท')
})

async function openPassword(tb: ReturnType<typeof createFakeTb>) {
  renderApp(tb, '/settings')
  await userEvent.click(await screen.findByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }))
  return await screen.findByRole('dialog', { name: 'เปลี่ยนรหัสผ่าน' })
}

async function fill(dlg: HTMLElement, current: string, next: string, again: string) {
  await userEvent.type(within(dlg).getByLabelText('รหัสผ่านตอนนี้'), current)
  await userEvent.type(within(dlg).getByLabelText('รหัสผ่านใหม่', { exact: true }), next)
  await userEvent.type(within(dlg).getByLabelText('รหัสผ่านใหม่อีกครั้ง'), again)
}

test('password sheet checks length and match only when pressing the button', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  const dlg = await openPassword(tb)
  await fill(dlg, 'old-test-pw', 'abc', 'abd')
  expect(within(dlg).queryByText(/ต้องยาวอย่างน้อย/)).toBeNull()
  const go = within(dlg).getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' })
  await userEvent.click(go)
  expect(within(dlg).getByText(phrase('รหัสผ่านใหม่ต้องยาวอย่างน้อย 6 ตัว'))).toBeInTheDocument()
  expect(tb.passwordChanges).toEqual([])

  await userEvent.clear(within(dlg).getByLabelText('รหัสผ่านใหม่', { exact: true }))
  await userEvent.type(within(dlg).getByLabelText('รหัสผ่านใหม่', { exact: true }), 'new-test-pw')
  await userEvent.click(go)
  expect(within(dlg).getByText(phrase('รหัสผ่านใหม่สองช่องไม่ตรงกัน'))).toBeInTheDocument()
  expect(tb.passwordChanges).toEqual([])
})

test('a good password change closes the sheet and says so', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  const dlg = await openPassword(tb)
  await fill(dlg, 'old-test-pw', 'new-test-pw', 'new-test-pw')
  await userEvent.click(within(dlg).getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(tb.passwordChanges).toEqual([{ current: 'old-test-pw', next: 'new-test-pw' }])
  expect(screen.getByText('เปลี่ยนรหัสผ่านแล้ว')).toBeInTheDocument()
})

test.each([
  ['wrong_current', 'รหัสผ่านตอนนี้ไม่ถูกต้อง'],
  ['rejected', 'ระบบไม่รับรหัสผ่านใหม่นี้ ลองรหัสที่ยาวขึ้นหรือต่างจากเดิม'],
  ['network', 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง'],
] as const)('a %s answer says so and keeps the sheet open', async (answer, text) => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  tb.passwordChange = answer
  const dlg = await openPassword(tb)
  await fill(dlg, 'old-test-pw', 'new-test-pw', 'new-test-pw')
  await userEvent.click(within(dlg).getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }))
  expect(await within(dlg).findByRole('alert')).toHaveTextContent(text)
  expect(screen.getByRole('dialog', { name: 'เปลี่ยนรหัสผ่าน' })).toBeInTheDocument()
})

test('password fields are masked and cleared when the sheet is closed', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() } })
  const dlg = await openPassword(tb)
  expect(within(dlg).getByLabelText('รหัสผ่านตอนนี้')).toHaveAttribute('type', 'password')
  await userEvent.type(within(dlg).getByLabelText('รหัสผ่านตอนนี้'), 'old-test-pw')
  await userEvent.click(within(dlg).getByRole('button', { name: 'ยกเลิก' }))
  await userEvent.click(screen.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }))
  expect(within(await screen.findByRole('dialog')).getByLabelText('รหัสผ่านตอนนี้')).toHaveValue('')
})

test('settings screens have no axe violations at 360 px', async () => {
  const tb = createFakeTb({ snapshots: { d1: fullSnapshot() }, shop: { name: 'ร้านปลาสวย', phone: '0812345678' } })
  const home = renderApp(tb, '/settings')
  await screen.findByRole('heading', { level: 2, name: 'ช่างประจำบ่อ' })
  expect(await axe(home.container)).toHaveNoViolations()
  await userEvent.click(screen.getByRole('button', { name: /ค่าไฟต่อหน่วย/ }))
  await screen.findByRole('dialog')
  expect(await axe(home.container)).toHaveNoViolations()
  home.unmount()

  const display = renderApp(tb, '/settings/display')
  await screen.findByRole('radio', { name: 'มืด' })
  expect(await axe(display.container)).toHaveNoViolations()
  display.unmount()

  const pw = renderApp(tb, '/settings')
  await userEvent.click(await screen.findByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }))
  await screen.findByRole('dialog')
  expect(await axe(pw.container)).toHaveNoViolations()
})

test('sign out is still on the settings tab, in red', async () => {
  await openSettings()
  const out = screen.getByRole('button', { name: 'ออกจากระบบ' })
  expect(out.style.color).toBe('var(--bad)')
})
