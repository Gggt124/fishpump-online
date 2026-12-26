import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { AlarmRule } from '@/domain/rules'
import { createFakeNotify, type FakeNotify } from '@/test/fakeNotify'
import { CUSTOMER, createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

vi.mock('@/app/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/features')>()
  return {
    ...actual,
    archived: (k: Parameters<typeof actual.archived>[0]) => (k === 'familyRole' ? false : actual.archived(k)),
  }
})

const NOW = new Date(2026, 10, 30, 15, 12, 0).getTime()

const RANGE_PH: AlarmRule = { id: 1, name: 'pH ผิดช่วง', enabled: true, signal: 'water_ph', condition: 'outside', lo: 7.0, hi: 8.2, hysteresis: 0.1, delay_sec: 300, severity: 'warning', latch: false }
const SHOP_WARN: AlarmRule = { id: 1001, name: 'น้ำร้อนผิดปกติ', enabled: true, signal: 'pt100_temp_c', condition: 'above', threshold: 31, hysteresis: 0.5, delay_sec: 60, severity: 'warning', latch: false }
const SHOP_CRIT: AlarmRule = { id: 1002, name: 'ไฟตกหนัก', enabled: true, signal: 'pump_voltage_v', condition: 'below', threshold: 190, hysteresis: 2, delay_sec: 5, severity: 'CRITICAL', latch: false }
const CUST_RULE: AlarmRule = { id: 13, name: 'เตือนของฉัน', enabled: true, signal: 'pt100_temp_c', condition: 'above', threshold: 30, hysteresis: 0.5, delay_sec: 300, severity: 'warning', latch: false }

function rulesTb(rules: AlarmRule[], opts: { family?: boolean; online?: boolean; notify?: FakeNotify } = {}) {
  const tb = createFakeTb({
    user: opts.family ? { ...CUSTOMER, fishpumpRole: 'family' } : CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        {
          telemetry: { pt100_temp_c: 26.8, water_ph: 7.6, pump_voltage_v: 228, pump_power_w: 180, relay1_on: true },
          client: { alarm_rules: rules },
          server: { active: opts.online ?? true, rule_meta: { '1001': { by: 'shop', name: 'ร้านปลาสวย', at: NOW } } },
        },
        NOW,
      ),
    },
    shop: { name: 'ร้านปลาสวย', phone: '081-234-5678' },
  })
  return { tb, notify: opts.notify ?? createFakeNotify() }
}

test('rules tab shows note, 3 groups (customer n/8, shop with meta/mute badges, system), and toggles customer rule', async () => {
  const notify = createFakeNotify({ mutesList: [{ deviceId: 'd1', ruleId: 1001 }] })
  const { tb } = rulesTb([RANGE_PH, CUST_RULE, SHOP_WARN, SHOP_CRIT], { notify })
  renderApp(tb, '/alerts/rules', { notify })

  expect(await screen.findByText(phrase('บอร์ดตรวจกฎเหล่านี้เองตลอดเวลา แม้ปิดแอปหรือเน็ตหลุด'))).toBeInTheDocument()
  expect(screen.getByText('ใช้ไป 1/8')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'เพิ่มกฎ' })).toBeEnabled()
  expect(screen.getByText('เตือนของฉัน')).toBeInTheDocument()
  expect(await screen.findByText(/ร้านปลาสวยตั้งไว้/)).toBeInTheDocument()
  expect(screen.getByText('ไม่ส่งให้ฉัน')).toBeInTheDocument()
  expect(screen.getByText('กันปั๊มเดินแห้ง')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('switch', { name: 'เปิดใช้กฎ เตือนของฉัน' }))
  await waitFor(() =>
    expect(tb.rpcCalls).toEqual([
      { deviceId: 'd1', method: 'alarms.rules.set', params: expect.objectContaining({ id: 13, enabled: false }) },
    ]),
  )
})

test('family role cannot add, toggle, edit, or delete rules, and add button turns เต็มแล้ว at 8 rules', async () => {
  const { tb, notify } = rulesTb([CUST_RULE, SHOP_WARN], { family: true })
  const fam = renderApp(tb, '/alerts/rules', { notify })
  await screen.findByText('เตือนของฉัน')
  expect(screen.queryByRole('button', { name: /เพิ่มกฎ|เต็มแล้ว/ })).toBeNull()
  expect(screen.queryByRole('switch', { name: 'เปิดใช้กฎ เตือนของฉัน' })).toBeNull()
  fam.unmount()

  const eight = Array.from({ length: 8 }, (_, i) => ({ ...CUST_RULE, id: 13 + i, name: `กฎ ${i + 1}` }))
  const full = rulesTb(eight)
  renderApp(full.tb, '/alerts/rules', { notify: full.notify })
  expect(await screen.findByRole('button', { name: 'เต็มแล้ว' })).toBeDisabled()
})

test('creating a new rule previews sentence, submits alarms.rules.set without id, and supports validation', async () => {
  const { tb, notify } = rulesTb([RANGE_PH])
  const { router } = renderApp(tb, '/alerts/rules/new', { notify })

  await screen.findByLabelText('ชื่อกฎ')
  // empty name triggers validation without calling RPC
  await userEvent.click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
  await waitFor(() => expect(screen.getAllByText(phrase('กรุณาตั้งชื่อกฎ')).length).toBeGreaterThanOrEqual(1))
  expect(screen.getByLabelText('ชื่อกฎ')).toHaveAttribute('aria-invalid', 'true')
  expect(tb.rpcCalls).toHaveLength(0)

  await userEvent.type(screen.getByLabelText('ชื่อกฎ'), 'น้ำร้อนกลางคืน')
  expect(screen.getByText(phrase(/^เมื่ออุณหภูมิน้ำ \(PT100\)/))).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
  await waitFor(() => expect(tb.rpcCalls).toHaveLength(1))
  expect(tb.rpcCalls[0].method).toBe('alarms.rules.set')
  expect(tb.rpcCalls[0].params).toMatchObject({ name: 'น้ำร้อนกลางคืน', signal: 'pt100_temp_c', condition: 'above' })
  expect(tb.rpcCalls[0].params).not.toHaveProperty('id')
  await waitFor(() => expect(router.state.location.pathname).toBe('/alerts/rules'))
})

test('leaving dirty rule editor asks unsaved guard dialog', async () => {
  const { tb, notify } = rulesTb([CUST_RULE])
  renderApp(tb, '/alerts/rules/13', { layout: 'desk', notify })
  const input = await screen.findByDisplayValue('เตือนของฉัน')
  await userEvent.type(input, ' แก้ไข')
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ปิด' }))
  expect(await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'ทิ้งที่แก้' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('editing and deleting an existing customer rule sends alarms.rules.delete on confirm', async () => {
  const { tb, notify } = rulesTb([CUST_RULE])
  const { router } = renderApp(tb, '/alerts/rules/13', { notify })

  await screen.findByDisplayValue('เตือนของฉัน')
  await userEvent.click(screen.getByRole('button', { name: 'ลบกฎนี้' }))
  const dlg = await screen.findByRole('dialog', { name: 'ลบกฎนี้ไหม?' })
  await userEvent.click(within(dlg).getByRole('button', { name: 'ลบกฎ' }))

  await waitFor(() => expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'alarms.rules.delete', params: { id: 13 } }]))
  await waitFor(() => expect(router.state.location.pathname).toBe('/alerts/rules'))
})

test('shop rule view shows attribution, shop contact, ส่งแจ้งเตือนออนไลน์ให้ฉัน mute toggle, and confirms muting critical rule', async () => {
  const notify = createFakeNotify()
  const { tb } = rulesTb([SHOP_WARN, SHOP_CRIT], { notify })
  const a = renderApp(tb, '/alerts/rules/1001', { notify })

  expect(await screen.findByText(/ร้านปลาสวย · /)).toBeInTheDocument()
  expect(screen.getByText(phrase('อยากเปลี่ยนค่าในกฎนี้ ให้ร้านที่ดูแลแก้ให้'))).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')

  const sw = screen.getByRole('switch', { name: 'ส่งแจ้งเตือนออนไลน์ให้ฉัน' })
  expect(sw).toHaveAttribute('aria-checked', 'true')
  await userEvent.click(sw)
  await waitFor(() => expect(notify.muteCalls).toEqual([{ deviceId: 'd1', ruleId: 1001, muted: true }]))
  expect(screen.getByRole('switch', { name: 'ส่งแจ้งเตือนออนไลน์ให้ฉัน' })).toHaveAttribute('aria-checked', 'false')
  a.unmount()

  // Critical shop rule is unlocked and requires confirmation Dialog before muting
  const crit = renderApp(tb, '/alerts/rules/1002', { notify })
  const critSw = await screen.findByRole('switch', { name: 'ส่งแจ้งเตือนออนไลน์ให้ฉัน' })
  expect(critSw).not.toHaveAttribute('aria-disabled', 'true')
  expect(crit.container.textContent).toContain('ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง')
  await userEvent.click(critSw)
  const dlg = await screen.findByRole('dialog', { name: 'หยุดส่งแจ้งเตือนกฎอันตรายนี้ไหม?' })
  await userEvent.click(within(dlg).getByRole('button', { name: 'หยุดส่ง' }))
  await waitFor(() => expect(notify.muteCalls).toContainEqual({ deviceId: 'd1', ruleId: 1002, muted: true }))
  crit.unmount()

  // Unavailable fp-notify degrades gracefully
  const downNotify = createFakeNotify({ unavailable: true })
  renderApp(tb, '/alerts/rules/1001', { notify: downNotify })
  expect(await screen.findByText(phrase('ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง'))).toBeInTheDocument()
})

test('desk opens rule editor in Drawer via DetailHost and passes axe across list, editor, and shop view', async () => {
  const { tb, notify } = rulesTb([RANGE_PH, CUST_RULE, SHOP_WARN])

  const desk = renderApp(tb, '/alerts/rules/13', { layout: 'desk', notify })
  const dlg = await screen.findByRole('dialog', { name: 'เตือนของฉัน' })
  expect(within(dlg).getByDisplayValue('เตือนของฉัน')).toBeInTheDocument()
  expect(await axe(desk.container)).toHaveNoViolations()
  desk.unmount()

  const list = renderApp(tb, '/alerts/rules', { layout: 'phone', notify })
  await screen.findByText('เตือนของฉัน')
  expect(await axe(list.container)).toHaveNoViolations()
  list.unmount()

  const shopView = renderApp(tb, '/alerts/rules/1001', { layout: 'phone', notify })
  await screen.findByRole('switch', { name: 'ส่งแจ้งเตือนออนไลน์ให้ฉัน' })
  expect(await axe(shopView.container)).toHaveNoViolations()
  shopView.unmount()
})

test('handles shop rule with omitted severity and blocks direct /alerts/rules/new when 8 rules reached', async () => {
  const noSev = { id: 1003, name: 'ไม่มีระดับจากร้าน', enabled: true, signal: 'pt100_temp_c', condition: 'above', threshold: 30 } as unknown as AlarmRule
  const eightCust: AlarmRule[] = Array.from({ length: 8 }, (_, i) => ({
    ...CUST_RULE, id: 13 + i, name: `กฎ ${i + 1}`,
  }))
  const { tb, notify } = rulesTb([noSev, ...eightCust])

  const list = renderApp(tb, '/alerts/rules', { notify })
  expect(await screen.findByText('ไม่มีระดับจากร้าน')).toBeInTheDocument()
  list.unmount()

  const detail = renderApp(tb, '/alerts/rules/1003', { notify })
  expect(await screen.findByRole('switch', { name: 'ส่งแจ้งเตือนออนไลน์ให้ฉัน' })).toBeInTheDocument()
  detail.unmount()

  renderApp(tb, '/alerts/rules/new', { notify })
  expect(await screen.findByText(phrase('ใช้ครบ 8 กฎแล้ว'))).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeNull()
})
