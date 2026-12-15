import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { AlarmRule } from '@/domain/rules'
import { createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'

const NOW = Date.now()

const RANGE_PH: AlarmRule = { id: 1, name: 'pH ผิดช่วง', enabled: true, signal: 'water_ph', condition: 'outside', lo: 7.0, hi: 8.2, hysteresis: 0.1, delay_sec: 300, severity: 'warning', latch: false }
const CUST_RULE: AlarmRule = { id: 13, name: 'กฎของลูกค้า', enabled: true, signal: 'pt100_temp_c', condition: 'above', threshold: 30, hysteresis: 0.5, delay_sec: 300, severity: 'warning', latch: false }
const SHOP_RULE: AlarmRule = { id: 1000, name: 'ไฟตกจากร้าน', enabled: true, signal: 'pump_voltage_v', condition: 'below', threshold: 195, hysteresis: 2, delay_sec: 60, severity: 'CRITICAL', latch: false }

function rulesTb(rules: AlarmRule[], opts: { active?: boolean } = {}) {
  const tb = createFakeTb({
    user: OWNER,
    ponds: [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน' }],
    snapshots: {
      d1: makeSnapshot(
        {
          telemetry: { pt100_temp_c: 26.8, water_ph: 7.6, pump_voltage_v: 228, pump_power_w: 180, relay1_on: true },
          client: { alarm_rules: rules },
          server: { active: opts.active ?? true },
        },
        NOW,
      ),
    },
  })
  tb.devices = [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน', customerId: 'c1', customerTitle: 'คุณสมชาย', firmwareId: null, createdTime: 1 }]
  tb.customers = [{ id: 'c1', title: 'คุณสมชาย', phone: '081-234-5678', email: null }]
  return tb
}

test('ShopRulesPanel lists only shop rules (1000..64999) and never customer rules', async () => {
  const tb = rulesTb([RANGE_PH, CUST_RULE, SHOP_RULE])
  renderApp(tb, '/shop/pond/d1/rules', { layout: 'phone' })

  expect(await screen.findByText('กฎของร้านในบ่อนี้ · 1')).toBeInTheDocument()
  expect(screen.getByText('ไฟตกจากร้าน')).toBeInTheDocument()
  expect(screen.queryByText('กฎของลูกค้า')).toBeNull()
  expect(screen.queryByText('pH ผิดช่วง')).toBeNull()
  expect(screen.getByText(phrase(/กฎของลูกค้าเอง/))).toBeInTheDocument()
})

test('ShopRulesPanel opens inside Drawer on desk and toggles a shop rule', async () => {
  const user = userEvent.setup()
  const tb = rulesTb([CUST_RULE, SHOP_RULE])
  renderApp(tb, '/shop/pond/d1/rules', { layout: 'desk' })

  const dlg = await screen.findByRole('dialog', { name: 'กฎจากร้าน' })
  await user.click(within(dlg).getByRole('switch', { name: 'เปิดใช้กฎ ไฟตกจากร้าน' }))
  await waitFor(() =>
    expect(tb.shopCalls).toEqual([
      { deviceId: 'd1', method: 'alarms.rules.set', params: expect.objectContaining({ id: 1000, enabled: false }) },
    ]),
  )
})

test('creating a new shop rule assigns ID 1000+ and validates empty name', async () => {
  const user = userEvent.setup()
  const tb = rulesTb([RANGE_PH, CUST_RULE, SHOP_RULE])
  const { router } = renderApp(tb, '/shop/pond/d1/rules/new', { layout: 'phone' })

  await screen.findByLabelText('ชื่อกฎ')
  await user.click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
  await waitFor(() => expect(screen.getAllByText(phrase('กรุณาตั้งชื่อกฎ')).length).toBeGreaterThanOrEqual(1))
  expect(screen.getByLabelText('ชื่อกฎ')).toHaveAttribute('aria-invalid', 'true')
  expect(tb.shopCalls).toHaveLength(0)

  await user.type(screen.getByLabelText('ชื่อกฎ'), 'น้ำร้อนมาก')
  expect(screen.getByText(/ถึงร้านและลูกค้า/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))

  await waitFor(() => expect(tb.shopCalls).toHaveLength(1))
  expect(tb.shopCalls[0]).toEqual({
    deviceId: 'd1',
    method: 'alarms.rules.set',
    params: expect.objectContaining({ id: 1001, name: 'น้ำร้อนมาก' }),
  })
  await waitFor(() => expect(router.state.location.pathname).toBe('/shop/pond/d1/rules'))
})

test('deleting a shop rule opens confirm Dialog and sends alarms.rules.delete', async () => {
  const user = userEvent.setup()
  const tb = rulesTb([CUST_RULE, SHOP_RULE])
  const { router } = renderApp(tb, '/shop/pond/d1/rules/1000', { layout: 'phone' })

  await screen.findByDisplayValue('ไฟตกจากร้าน')
  await user.click(screen.getByRole('button', { name: 'ลบกฎนี้' }))
  const dlg = await screen.findByRole('dialog', { name: 'ลบกฎนี้ไหม?' })
  expect(within(dlg).getByText(phrase('ลูกค้าจะไม่เห็นกฎนี้อีก'))).toBeInTheDocument()
  await user.click(within(dlg).getByRole('button', { name: 'ลบกฎ' }))

  await waitFor(() =>
    expect(tb.shopCalls).toEqual([{ deviceId: 'd1', method: 'alarms.rules.delete', params: { id: 1000 } }]),
  )
  await waitFor(() => expect(router.state.location.pathname).toBe('/shop/pond/d1/rules'))
})

test('cannot edit or delete customer rules directly from shop rules URL', async () => {
  renderApp(rulesTb([CUST_RULE, SHOP_RULE]), '/shop/pond/d1/rules/13', { layout: 'phone' })
  expect(await screen.findByText('กฎนี้เป็นของลูกค้าหรือระบบ')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeNull()
})

test('offline board disables add, toggle, save, and delete in shop rules', async () => {
  const tb = rulesTb([SHOP_RULE], { active: false })
  const list = renderApp(tb, '/shop/pond/d1/rules', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: 'เพิ่มกฎ' })).toBeDisabled()
  expect(screen.getByRole('switch', { name: 'เปิดใช้กฎ ไฟตกจากร้าน' })).toBeDisabled()
  list.unmount()

  renderApp(tb, '/shop/pond/d1/rules/1000', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: 'บันทึกลงบอร์ด' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'ลบกฎนี้' })).toBeDisabled()
})

test('shop rules list and editor pass axe with 0 violations on phone and desk', async () => {
  const tb = rulesTb([RANGE_PH, CUST_RULE, SHOP_RULE])
  for (const path of ['/shop/pond/d1/rules', '/shop/pond/d1/rules/1000']) {
    for (const layout of ['phone', 'desk'] as const) {
      const r = renderApp(tb, path, { layout })
      await screen.findAllByText(/กฎ/)
      expect(await axe(r.container)).toHaveNoViolations()
      r.unmount()
    }
  }
})
