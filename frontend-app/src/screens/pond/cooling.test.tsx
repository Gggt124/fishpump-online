import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { RpcResult } from '@/tb/client'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { offlineSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()

function withConfig(extraTel: Record<string, unknown> = {}) {
  const s = okSnapshot(NOW, { cooling_on: true, ...extraTel })
  s.client.cfg_cooling = {
    ts: NOW,
    value: { points: [{ temp_c: 26, output_mv: 0 }, { temp_c: 28, output_mv: 10000 }], min_off_sec: 180, mode: 'auto' },
  }
  s.telemetry.cooling_duty_pct = { ts: NOW, value: 45 }
  s.telemetry.cooling_sensor_state = { ts: NOW, value: 'ok' }
  return s
}

function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

const page = (tb: ReturnType<typeof createFakeTb>, opts: Parameters<typeof renderApp>[2] = {}) => renderApp(tb, '/pond/d1/cooling', opts)
const modeOf = (name: string) => screen.getByRole('radio', { name })

describe('chiller mode', () => {
  test('choosing ปิดไว้ asks first; ปิดความเย็น sends one cooling.mode.set force_off; the choice moves only after the board reports', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig() } })
    const d = deferred()
    tb.onRpc('cooling.mode.set', () => d.promise)
    page(tb)
    await screen.findByRole('radio', { name: 'อัตโนมัติ', checked: true })
    await userEvent.click(modeOf('ปิดไว้'))
    const dialog = await screen.findByRole('dialog', { name: 'ปิดความเย็น?' })
    expect(tb.rpcCalls).toEqual([])
    await userEvent.click(within(dialog).getByRole('button', { name: 'ปิดความเย็น' }))
    expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'cooling.mode.set', params: { mode: 'force_off' } }])
    expect(await screen.findByText('กำลังส่งไปที่บอร์ด…')).toBeInTheDocument()
    expect(modeOf('อัตโนมัติ')).toBeChecked()
    expect(modeOf('ปิดไว้')).not.toBeChecked()
    await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
    // the board has not said so yet: still auto
    await waitFor(() => expect(screen.queryByText('กำลังส่งไปที่บอร์ด…')).toBeNull())
    expect(modeOf('อัตโนมัติ')).toBeChecked()
    act(() => tb.push('d1', makeSnapshot({ telemetry: { cooling_mode_name: 'force_off', cooling_on: false } }, NOW + 1000)))
    await waitFor(() => expect(modeOf('ปิดไว้')).toBeChecked())
    expect(tb.rpcCalls).toHaveLength(1)
  })

  test('cancelling the dialog sends nothing', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig() } })
    page(tb)
    await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
    const dialog = await screen.findByRole('dialog', { name: 'ปิดความเย็น?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'ยกเลิก' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(tb.rpcCalls).toEqual([])
    expect(modeOf('อัตโนมัติ')).toBeChecked()
  })

  test('double tap on อัตโนมัติ sends one command', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig({ cooling_mode_name: 'force_off', cooling_on: false }) } })
    const d = deferred()
    tb.onRpc('cooling.mode.set', () => d.promise)
    page(tb)
    const auto = await screen.findByRole('radio', { name: 'อัตโนมัติ' })
    await userEvent.dblClick(auto)
    expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'cooling.mode.set', params: { mode: 'auto' } }])
    expect(await screen.findByText('กำลังส่งไปที่บอร์ด…')).toBeInTheDocument()
    await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
    expect(tb.rpcCalls).toHaveLength(1)
  })

  test('a refused mode says why in a Toast and keeps the old choice', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig() } })
    tb.onRpc('cooling.mode.set', { ok: false, error: 'mode_change_failed', reply: null })
    page(tb)
    await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ปิดความเย็น' }))
    expect(await screen.findByText(phrase('บอร์ดทำคำสั่งนี้ไม่สำเร็จ ลองใหม่ ถ้ายังไม่ได้ให้โทรหาช่าง'))).toBeInTheDocument()
    expect(modeOf('อัตโนมัติ')).toBeChecked()
    expect(screen.queryByText('กำลังส่งไปที่บอร์ด…')).toBeNull()
  })

  test('a timeout says the board did not answer', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig({ cooling_mode_name: 'force_off', cooling_on: false }) } })
    tb.onRpc('cooling.mode.set', { ok: false, error: 'no_reply', reply: null })
    page(tb)
    await userEvent.click(await screen.findByRole('radio', { name: 'อัตโนมัติ' }))
    expect(await screen.findByText(phrase('บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง'))).toBeInTheDocument()
    expect(modeOf('ปิดไว้')).toBeChecked()
  })

  test('technician testing: Segmented disabled with ช่างกำลังทดสอบ', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig({ cooling_mode_name: 'test' }) } })
    page(tb)
    expect(await screen.findByText(phrase('ช่างกำลังทดสอบความเย็นอยู่ เปลี่ยนโหมดไม่ได้ตอนนี้'))).toBeInTheDocument()
    expect(screen.getByText('ช่างกำลังทดสอบ')).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /ทดสอบ/ })).toBeNull()
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  })

  test('offline: Segmented disabled and the offline Note', async () => {
    page(createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } }))
    expect(await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งความเย็นไม่ได้ตอนนี้ บอร์ดยังคุมความเย็นเองตามโหมดที่ตั้งไว้'))).toBeInTheDocument()
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  })

  test('board drops offline while the command is out: busy settles, no change claimed', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig() } })
    const d = deferred()
    tb.onRpc('cooling.mode.set', () => d.promise)
    page(tb)
    await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ปิดความเย็น' }))
    await screen.findByText('กำลังส่งไปที่บอร์ด…')
    act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, NOW + 1000)))
    await act(async () => d.resolve({ ok: false, error: 'board_offline', reply: null }))
    await waitFor(() => expect(screen.queryByText('กำลังส่งไปที่บอร์ด…')).toBeNull())
    expect(screen.getByText(phrase('บอร์ดออฟไลน์ สั่งความเย็นไม่ได้ตอนนี้ บอร์ดยังคุมความเย็นเองตามโหมดที่ตั้งไว้'))).toBeInTheDocument()
    expect(modeOf('อัตโนมัติ')).toBeChecked()
    expect(modeOf('ปิดไว้')).not.toBeChecked()
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  })
})

describe('chiller page content', () => {
  test('the ring, the curve ends, the sensor, the temperature and the power', async () => {
    page(createFakeTb({ snapshots: { d1: withConfig({ chiller_power_w: 620 }) } }))
    expect(await screen.findByRole('heading', { name: 'ชิลเลอร์' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'แรงทำความเย็น 45 เปอร์เซ็นต์' })).toBeInTheDocument()
    expect(screen.getByText('ทำงาน')).toBeInTheDocument()
    expect(screen.getByText(phrase('เริ่มเย็นที่ 26.0° และเย็นแรงสุดที่ 28.0° ถ้าอยากเปลี่ยน ติดต่อช่างประจำบ่อ'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ระบบพักคอมเพรสเซอร์อย่างน้อย 3 นาทีหลังปิดทุกครั้ง เพื่อไม่ให้เครื่องเสีย บางครั้งจึงเริ่มเย็นช้ากว่าที่คาด'))).toBeInTheDocument()
    const now = screen.getByRole('region', { name: 'ตอนนี้' })
    expect(within(now).getByText('ปกติ')).toBeInTheDocument()
    expect(within(now).getByText('26.4°')).toBeInTheDocument()
    expect(within(now).getByText('620 W')).toBeInTheDocument()
  })

  test('with no stored curve it says there is none', async () => {
    page(createFakeTb({ snapshots: { d1: okSnapshot(NOW) } }))
    expect(await screen.findByText('ยังไม่มีข้อมูลความเย็นจากบอร์ด')).toBeInTheDocument()
  })

  describe('with a dead sensor', () => {
    const dead = (extra: Record<string, unknown>) => {
      const s = withConfig({ cooling_on: false, cooling_mode_name: 'auto', ...extra })
      s.telemetry.cooling_sensor_state = { ts: NOW, value: 'fault' }
      return s
    }
    test('auto mode says the chiller is stopped and why, with no strength', async () => {
      page(createFakeTb({ snapshots: { d1: dead({ cooling_fault_code: 'read_failed' }) } }))
      expect(await screen.findByText('หยุดอยู่')).toBeInTheDocument()
      expect(screen.getByText(phrase('เซนเซอร์อุณหภูมิเสีย'))).toBeInTheDocument()
      expect(screen.queryByText(/น้ำเย็นพอแล้ว/)).toBeNull()
      expect(screen.getByRole('img', { name: 'ไม่มีค่าแรงทำความเย็น' })).toBeInTheDocument()
      expect(screen.queryByText(/แรง \d/)).toBeNull()
    })
    test('a fault code alone is enough', async () => {
      page(createFakeTb({ snapshots: { d1: withConfig({ cooling_on: false, cooling_fault_code: 'out_of_range' }) } }))
      expect(await screen.findByText('หยุดอยู่')).toBeInTheDocument()
    })
    test('force-off keeps its own wording', async () => {
      page(createFakeTb({ snapshots: { d1: dead({ cooling_mode_name: 'force_off', cooling_fault_code: 'read_failed' }) } }))
      expect(await screen.findByText(phrase('ปิดความเย็นไว้'))).toBeInTheDocument()
    })
  })

  test('older firmware with no cooling keys never throws', async () => {
    page(createFakeTb({ snapshots: { d1: makeSnapshot({ telemetry: {}, server: { active: true } }, NOW) } }))
    expect(await screen.findByRole('heading', { name: 'ชิลเลอร์' })).toBeInTheDocument()
  })
})

describe('layouts', () => {
  test('phone: a page of its own with a back arrow', async () => {
    page(createFakeTb({ snapshots: { d1: withConfig() } }))
    expect(await screen.findByRole('heading', { name: 'ชิลเลอร์' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test.each(['narrow', 'desk'] as const)('%s: the Drawer named ชิลเลอร์ over the overview; closing goes back to /pond/d1', async (layout) => {
    const { router } = page(createFakeTb({ snapshots: { d1: withConfig() } }), { layout })
    const drawer = await screen.findByRole('dialog', { name: 'ชิลเลอร์' })
    expect(within(drawer).getByRole('radio', { name: 'อัตโนมัติ' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d1'))
    expect(screen.queryByRole('dialog', { name: 'ชิลเลอร์' })).toBeNull()
  })
})

test.each(['light', 'dark'] as const)('chiller page has no axe violations (%s)', async (theme) => {
  const { container } = page(createFakeTb({ snapshots: { d1: withConfig() } }), { theme })
  await screen.findByRole('radio', { name: 'อัตโนมัติ' })
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('the close-the-chiller dialog has no axe violations (%s)', async (theme) => {
  const { container } = page(createFakeTb({ snapshots: { d1: withConfig() } }), { theme })
  await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
  await screen.findByRole('dialog', { name: 'ปิดความเย็น?' })
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('offline chiller page has no axe violations (%s)', async (theme) => {
  const { container } = page(createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } }), { theme })
  await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งความเย็นไม่ได้ตอนนี้ บอร์ดยังคุมความเย็นเองตามโหมดที่ตั้งไว้'))
  expect(await axe(container)).toHaveNoViolations()
})
