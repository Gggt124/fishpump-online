import { vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { RpcResult } from '@/tb/client'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { beginWait, finishWait, OUTCOME_MAX_AGE_MS } from '@/pond/coolingWait'
import { WAIT_MS } from '@/pond/useCoolingMode'
import { setViewportWidth } from '@/test/setup'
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
    // the board said ok but has not reported the mode yet: still auto, still busy, nothing to tap
    expect(screen.getByText('กำลังส่งไปที่บอร์ด…')).toBeInTheDocument()
    expect(modeOf('อัตโนมัติ')).toBeChecked()
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
    act(() => tb.push('d1', makeSnapshot({ telemetry: { cooling_mode_name: 'force_off', cooling_on: false } }, NOW + 1000)))
    await waitFor(() => expect(modeOf('ปิดไว้')).toBeChecked())
    expect(screen.queryByText('กำลังส่งไปที่บอร์ด…')).toBeNull()
    expect(await screen.findByText(phrase('ปิดความเย็นแล้ว'))).toBeInTheDocument()
    expect(tb.rpcCalls).toHaveLength(1)
  })

  test('auto reported after ok: busy ends with its own Toast', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig({ cooling_mode_name: 'force_off', cooling_on: false }) } })
    page(tb)
    await userEvent.click(await screen.findByRole('radio', { name: 'อัตโนมัติ' }))
    await screen.findByText('กำลังส่งไปที่บอร์ด…')
    act(() => tb.push('d1', makeSnapshot({ telemetry: { cooling_mode_name: 'auto' } }, NOW + 1000)))
    expect(await screen.findByText(phrase('เปิดความเย็นอัตโนมัติแล้ว'))).toBeInTheDocument()
    expect(screen.queryByText('กำลังส่งไปที่บอร์ด…')).toBeNull()
  })

  test('the board never reports the mode: after the wait it says so and the buttons come back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const tb = createFakeTb({ snapshots: { d1: withConfig({ cooling_mode_name: 'force_off', cooling_on: false }) } })
      page(tb)
      await userEvent.click(await screen.findByRole('radio', { name: 'อัตโนมัติ' }))
      await screen.findByText('กำลังส่งไปที่บอร์ด…')
      await act(async () => { await vi.advanceTimersByTimeAsync(WAIT_MS + 500) })
      expect(await screen.findByText(phrase('บอร์ดยังไม่ยืนยัน ลองดูอีกครั้ง'))).toBeInTheDocument()
      expect(screen.queryByText('กำลังส่งไปที่บอร์ด…')).toBeNull()
      expect(modeOf('ปิดไว้')).toBeChecked()
      expect(modeOf('ปิดไว้')).toBeEnabled()
    } finally {
      vi.useRealTimers()
    }
  })

  test('the board goes offline after its ok: the wait ends and nothing is claimed', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig() } })
    page(tb)
    await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'ปิดความเย็น' }))
    await screen.findByText('กำลังส่งไปที่บอร์ด…')
    act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, NOW + 1000)))
    await waitFor(() => expect(screen.queryByText('กำลังส่งไปที่บอร์ด…')).toBeNull())
    expect(screen.queryByText(phrase('ปิดความเย็นแล้ว'))).toBeNull()
    expect(modeOf('อัตโนมัติ')).toBeChecked()
  })

  test('desk to phone mid-wait: still busy, one second command is not allowed, and exactly one done Toast follows the report', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig() } })
    page(tb, { layout: 'desk' })
    await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'ปิดความเย็น?' })).getByRole('button', { name: 'ปิดความเย็น' }))
    await screen.findByText('กำลังส่งไปที่บอร์ด…')
    await act(async () => setViewportWidth(390))
    await screen.findByRole('button', { name: 'กลับ' })
    expect(screen.getByText('กำลังส่งไปที่บอร์ด…')).toBeInTheDocument()
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
    expect(tb.rpcCalls).toHaveLength(1)
    act(() => tb.push('d1', makeSnapshot({ telemetry: { cooling_mode_name: 'force_off', cooling_on: false } }, NOW + 1000)))
    await waitFor(() => expect(screen.queryByText('กำลังส่งไปที่บอร์ด…')).toBeNull())
    expect(await screen.findAllByText(phrase('ปิดความเย็นแล้ว'))).toHaveLength(1)
    expect(tb.rpcCalls).toHaveLength(1)
  })

  test('an outcome nobody showed for over two minutes is dropped, not toasted hours later', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      beginWait('d1', 'force_off')
      finishWait('d1', 'timeout')
      vi.setSystemTime(Date.now() + OUTCOME_MAX_AGE_MS + 5000)
      page(createFakeTb({ snapshots: { d1: withConfig() } }))
      await screen.findByRole('radio', { name: 'อัตโนมัติ' })
      expect(screen.queryByText(phrase('บอร์ดยังไม่ยืนยัน ลองดูอีกครั้ง'))).toBeNull()
      expect(screen.queryByText(phrase('ปิดความเย็นแล้ว'))).toBeNull()
      expect(modeOf('อัตโนมัติ')).toBeChecked()
    } finally {
      vi.useRealTimers()
    }
  })

  test('older firmware with no mode key: nothing is checked and both options can be chosen', async () => {
    const s = withConfig()
    delete s.telemetry.cooling_mode_name
    const tb = createFakeTb({ snapshots: { d1: s } })
    page(tb)
    await screen.findByRole('radio', { name: 'อัตโนมัติ' })
    for (const r of screen.getAllByRole('radio')) {
      expect(r).not.toBeChecked()
      expect(r).toBeEnabled()
    }
    await userEvent.click(modeOf('อัตโนมัติ'))
    expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'cooling.mode.set', params: { mode: 'auto' } }])
  })

  test('Esc on the dialog sends nothing and the Drawer stays open on desk', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig() } })
    const { router } = page(tb, { layout: 'desk' })
    await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
    await screen.findByRole('dialog', { name: 'ปิดความเย็น?' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'ปิดความเย็น?' })).toBeNull())
    expect(screen.getByRole('dialog', { name: 'ชิลเลอร์' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/pond/d1/cooling')
    expect(tb.rpcCalls).toEqual([])
  })

  test('the board goes offline while the question is open: confirming sends nothing', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig() } })
    page(tb)
    await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
    const dialog = await screen.findByRole('dialog', { name: 'ปิดความเย็น?' })
    act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, NOW + 1000)))
    await userEvent.click(within(dialog).getByRole('button', { name: 'ปิดความเย็น' }))
    expect(tb.rpcCalls).toEqual([])
    expect(screen.queryByRole('dialog', { name: 'ปิดความเย็น?' })).toBeNull()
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
    expect(await screen.findByText(phrase('บอร์ดทำคำสั่งนี้ไม่สำเร็จ ลองใหม่ ถ้ายังไม่ได้ให้โทรหาร้าน'))).toBeInTheDocument()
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

  test('technician testing: Segmented disabled with ร้านกำลังทดสอบ', async () => {
    const tb = createFakeTb({ snapshots: { d1: withConfig({ cooling_mode_name: 'test' }) } })
    page(tb)
    expect(await screen.findByText(phrase('ร้านกำลังทดสอบความเย็นอยู่ เปลี่ยนโหมดไม่ได้ตอนนี้'))).toBeInTheDocument()
    expect(screen.getByText('ร้านกำลังทดสอบ')).toBeInTheDocument()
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
    expect(screen.getByText(phrase('เริ่มเย็นที่ 26.0° และเย็นแรงสุดที่ 28.0° ถ้าอยากเปลี่ยน ติดต่อร้าน'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ระบบพักคอมเพรสเซอร์อย่างน้อย 3 นาทีหลังปิดทุกครั้ง เพื่อไม่ให้เครื่องเสีย บางครั้งจึงเริ่มเย็นช้ากว่าที่คาด'))).toBeInTheDocument()
    const now = screen.getByRole('region', { name: 'ตอนนี้' })
    expect(within(now).getByText('ปกติ')).toBeInTheDocument()
    expect(within(now).getByText('26.4°')).toBeInTheDocument()
    expect(within(now).getByText('620 W')).toBeInTheDocument()
  })

  test('the sensor row has an icon, a word and a colour', async () => {
    page(createFakeTb({ snapshots: { d1: withConfig() } }))
    const word = within(await screen.findByRole('region', { name: 'ตอนนี้' })).getByText('ปกติ')
    expect(word.closest('.sw, [class*="sw"]')).not.toBeNull()
    expect(word.closest('[class*="sw"]')!.querySelector('svg')).not.toBeNull()
  })

  describe('the curve and its dot', () => {
    const dot = (c: HTMLElement) => c.querySelector('.pcrv .pcd')
    test('live and open: purple curve with a dot', async () => {
      const { container } = page(createFakeTb({ snapshots: { d1: withConfig() } }))
      await screen.findByRole('radio', { name: 'อัตโนมัติ' })
      expect(container.querySelector('.pcrv')).toHaveAttribute('aria-hidden', 'true')
      expect(container.querySelector('.pcrv')).not.toHaveClass('off')
      expect(dot(container)).not.toBeNull()
    })
    test('offline: grey and no dot', async () => {
      const s = offlineSnapshot(NOW)
      s.client.cfg_cooling = withConfig().client.cfg_cooling
      const { container } = page(createFakeTb({ snapshots: { d1: s } }))
      await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งความเย็นไม่ได้ตอนนี้ บอร์ดยังคุมความเย็นเองตามโหมดที่ตั้งไว้'))
      expect(container.querySelector('.pcrv')).toHaveClass('off')
      expect(dot(container)).toBeNull()
    })
    test('sensor dead: grey and no dot', async () => {
      const s = withConfig({ cooling_on: false, cooling_fault_code: 'read_failed' })
      s.telemetry.cooling_sensor_state = { ts: NOW, value: 'fault' }
      const { container } = page(createFakeTb({ snapshots: { d1: s } }))
      await screen.findByText('หยุดอยู่')
      expect(container.querySelector('.pcrv')).toHaveClass('off')
      expect(dot(container)).toBeNull()
    })
    test.each([
      ['technician testing', { cooling_mode_name: 'test' }],
      ['mode unknown', { cooling_mode_name: undefined }],
      ['auto with no strength', { cooling_duty_pct: undefined }],
    ])('%s: grey and no dot (a guessed 0 %% is never drawn)', async (_n, extra) => {
      const s = withConfig()
      for (const [k, v] of Object.entries(extra)) {
        if (v === undefined) delete s.telemetry[k]
        else s.telemetry[k] = { ts: NOW, value: v }
      }
      const { container } = page(createFakeTb({ snapshots: { d1: s } }))
      await screen.findByRole('radio', { name: 'อัตโนมัติ' })
      expect(container.querySelector('.pcrv')).not.toBeNull()
      expect(dot(container)).toBeNull()
      if (!('cooling_duty_pct' in extra)) expect(container.querySelector('.pcrv')).toHaveClass('off')
    })
    test('the labels are HTML text at the start and full points, not svg text; the curve is flat at both ends', async () => {
      const { container } = page(createFakeTb({ snapshots: { d1: withConfig() } }))
      await screen.findByRole('radio', { name: 'อัตโนมัติ' })
      expect(container.querySelector('.pcrv text')).toBeNull()
      expect([...container.querySelectorAll('.pcx span')].map((e) => e.textContent)).toEqual(['26.0°', '28.0°'])
      expect(container.querySelector('.pcw .pcy')).toHaveTextContent('100%')
      const d = container.querySelector('.pcp')!.getAttribute('d')!
      expect(d).toMatch(/^M40,130\.0 L\d/)
      expect(d).toMatch(/L330,10\.0$/)
      const xs = [...d.matchAll(/L([\d.]+),/g)].map((m) => Number(m[1]))
      expect(xs[0]).toBeGreaterThan(40)
      expect(xs[xs.length - 2]).toBeLessThan(330)
    })
    test('the 0% and 100% labels share the same positioned box as the svg; the temperature row is outside it', async () => {
      const { container } = page(createFakeTb({ snapshots: { d1: withConfig() } }))
      await screen.findByRole('radio', { name: 'อัตโนมัติ' })
      const box = container.querySelector('.pcrv')!.parentElement!
      expect(box).toHaveClass('pcb')
      const ys = container.querySelectorAll('.pcy')
      expect(ys).toHaveLength(2)
      for (const y of ys) expect(y.parentElement).toBe(box)
      expect(box.querySelector('.pcx')).toBeNull()
      expect(container.querySelector('.pcx')!.parentElement).toBe(box.parentElement)
    })
    test('two points at one temperature: no curve, the Note still reads', async () => {
      const s = withConfig()
      s.client.cfg_cooling = { ts: NOW, value: { points: [{ temp_c: 26, output_mv: 0 }, { temp_c: 26, output_mv: 10000 }], min_off_sec: 180 } }
      const { container } = page(createFakeTb({ snapshots: { d1: s } }))
      await screen.findByRole('radio', { name: 'อัตโนมัติ' })
      expect(container.querySelector('.pcrv')).toBeNull()
      expect(screen.getByText(phrase(/^เริ่มเย็นที่ .*° และเย็นแรงสุดที่ .*° /))).toBeInTheDocument()
    })
    test('closed by the customer: grey', async () => {
      const { container } = page(createFakeTb({ snapshots: { d1: withConfig({ cooling_mode_name: 'force_off', cooling_on: false }) } }))
      await screen.findByText('ปิดไว้', { selector: '[class*="sw"] *, [class*="sw"]' })
      expect(container.querySelector('.pcrv')).toHaveClass('off')
      expect(dot(container)).toBeNull()
    })
  })

  describe('the notes on the ring card', () => {
    test('closed by the customer: a warning', async () => {
      page(createFakeTb({ snapshots: { d1: withConfig({ cooling_mode_name: 'force_off', cooling_on: false }) } }))
      expect(await screen.findByText(phrase('ปิดความเย็นไว้อยู่ ถ้าอากาศร้อน น้ำอาจร้อนเกินช่วงปกติ'))).toBeInTheDocument()
    })
    test('dead sensor: a bad Note and a link to the contact page even without a shop phone', async () => {
      const s = withConfig({ cooling_on: false, cooling_fault_code: 'read_failed' })
      s.telemetry.cooling_sensor_state = { ts: NOW, value: 'fault' }
      page(createFakeTb({ snapshots: { d1: s } }))
      const note = await screen.findByRole('alert')
      expect(note).toHaveTextContent('ชิลเลอร์หยุดเองจนกว่าเซนเซอร์จะกลับมา')
      expect(within(note).queryByRole('link')).toBeNull()
      expect(await screen.findByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')
    })
    test('dead sensor with a shop phone: links to the contact page', async () => {
      const s = withConfig({ cooling_on: false, cooling_fault_code: 'read_failed' })
      s.telemetry.cooling_sensor_state = { ts: NOW, value: 'fault' }
      page(createFakeTb({ snapshots: { d1: s }, shop: { name: 'ร้านปลาสวย', phone: '021234567' } }))
      expect(await screen.findByRole('link', { name: 'ติดต่อเลย' })).toHaveAttribute('href', '/settings/contact')
    })
    test('the dialog says what closing means; the label โหมด is visible', async () => {
      page(createFakeTb({ snapshots: { d1: withConfig() } }))
      expect(await screen.findByText('โหมด')).toBeInTheDocument()
      await userEvent.click(modeOf('ปิดไว้'))
      expect(await screen.findByText(phrase('ชิลเลอร์จะไม่ทำความเย็นเลยจนกว่าจะเปลี่ยนกลับเป็นอัตโนมัติ ถ้าอากาศร้อน น้ำอาจร้อนเกินช่วงปกติ'))).toBeInTheDocument()
    })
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
