import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { startOfToday } from '@/domain/today'
import { getJob, jobKey, markGap, settleFlow } from '@/pond/jobs'
import type { RpcResult, TbAlarm } from '@/tb/client'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { lockedSnapshot, okSnapshot, offlineSnapshot } from '@/test/snapshots'

const NOW = Date.now()
function withConfig(extraTel: Record<string, unknown> = {}) {
  const s = okSnapshot(NOW, { pump_active_set: 1, float_high: false, pump_cycle_sec: 1800, ...extraTel })
  s.client.cfg_pump = { ts: NOW, value: { water_set1_on: 1800, water_set1_off: 1800, water_set2_on: 600, water_set2_off: 3000 } }
  s.client.cfg_cooling = {
    ts: NOW,
    value: { points: [{ temp_c: 26, output_mv: 0 }, { temp_c: 28, output_mv: 10000 }], min_off_sec: 180, mode: 'auto' },
  }
  s.telemetry.cooling_duty_pct = { ts: NOW, value: 45 }
  s.telemetry.cooling_sensor_state = { ts: NOW, value: 'ok' }
  return s
}


const pumpPage = (tb: ReturnType<typeof createFakeTb>) => renderApp(tb, '/pond/d1/pump')

function dryAlarm(startTs: number): TbAlarm {
  return {
    id: 'a65001', type: 'rule_65001', severity: 'CRITICAL', acknowledged: false, startTs, name: 'กันเดินแห้ง',
    ruleId: 65001, deviceId: 'd1', signal: 'flow_on', value: 0, status: 'ACTIVE', clearTs: null,
  }
}

describe('pump page', () => {
  test('the ring, the state word and the cycle of a running pump', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig() } }))
    expect(await screen.findByRole('heading', { name: 'ปั๊มน้ำ' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^เวลาที่เหลือของรอบ 12:\d\d นาที$/ })).toBeInTheDocument()
    expect(screen.getByText('ทำงาน')).toBeInTheDocument()
    expect(screen.getByText(phrase(/^พักในอีก 12:\d\d นาที$/))).toBeInTheDocument()
    expect(screen.getByText(phrase('แล้วเปิดใหม่ตามรอบเอง'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'หยุดปั๊มน้ำ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeNull()
  })

  test('it shows the active set and the float position', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig() } }))
    expect(await screen.findByText(phrase('รอบตอนนี้: เปิด 30 นาที แล้วพัก 30 นาที วนไปเรื่อยๆ ใช้ชุดเวลา 1 เพราะลูกลอยอยู่ล่าง'))).toBeInTheDocument()
  })

  test('with the float raised it uses set 2', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig({ pump_active_set: 2, float_high: true }) } }))
    expect(await screen.findByText(phrase('รอบตอนนี้: เปิด 10 นาที แล้วพัก 50 นาที วนไปเรื่อยๆ ใช้ชุดเวลา 2 เพราะลูกลอยยกขึ้น'))).toBeInTheDocument()
  })

  test('the OFF phase with nothing left shows no 0:00 and a dash in the ring', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig({ pump_phase: 'OFF', pump_countdown_sec: 0, relay1_on: false }) } }))
    expect(await screen.findByText('พัก')).toBeInTheDocument()
    expect(screen.getByText('รอรอบเปิด')).toBeInTheDocument()
    const ring = screen.getByRole('img', { name: 'ไม่มีเวลานับถอยหลัง' })
    expect(ring).toHaveTextContent('–')
    expect(ring.textContent).not.toContain('0:00')
    expect(screen.queryByText('แล้วเปิดใหม่ตามรอบเอง')).toBeNull()
  })

  test('a timed stop counts down to when the board opens the pump again', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig({ relay1_on: false, pump_phase: 'IDLE', pump_resume_sec: 1500 }) } }))
    expect(await screen.findByText('หยุดชั่วคราว')).toBeInTheDocument()
    expect(screen.getByText(phrase(/^อีก 24:\d\d นาที$/))).toBeInTheDocument()
    const ring = screen.getByRole('img', { name: /^เวลาหยุดที่เหลือ 24:\d\d นาที$/ })
    // the board sends only the time left, so the ring claims no share: it is full
    expect(ring.querySelector('.rfl')).toHaveStyle({ strokeDashoffset: '0.0' })
    expect(screen.getByText(phrase(/^เปิดเองเวลา \d\d:\d\d น\.$/))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeInTheDocument()
  })

  test('a stop with no end says the fish may lack oxygen', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig({ relay1_on: false, pump_phase: 'IDLE', pump_countdown_sec: 0, pump_resume_sec: 0 }) } }))
    expect(await screen.findByText('หยุดอยู่')).toBeInTheDocument()
    expect(screen.getByText(phrase('หยุดจนกว่าจะสั่งเปิด'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ปลาอาจขาดออกซิเจนถ้าหยุดนาน'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeInTheDocument()
  })

  test('it offers stop, not start, while a running schedule rests', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig({ pump_is_running: true, relay1_on: false, pump_phase: 'OFF', pump_countdown_sec: 60 }) } }))
    expect(await screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeNull()
  })

  test('it offers stop during a dry-run wait', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig({ pump_is_running: true, relay1_on: false, pump_phase: 'IDLE', dry_run_state: 'wait', dry_run_wait_sec: 120 }) } }))
    expect(await screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeNull()
  })

  test('it has no start during a dry-run wait with a timed stop, and says when the board retries', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig({ relay1_on: false, pump_phase: 'IDLE', pump_resume_sec: 1500, dry_run_state: 'wait', dry_run_wait_sec: 300 }) } }))
    expect(await screen.findByText(phrase(/^รอลองใหม่ถึง \d\d:\d\d น\.$/))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'เปิดปั๊มน้ำ' })).toBeNull()
  })

  test('the old wash card is gone from this page', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig() } }))
    await screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' })
    expect(screen.queryByRole('button', { name: /ล้างกรอง/ })).toBeNull()
    expect(screen.queryByText('ล้างกรอง')).toBeNull()
  })

  test('offline: no button, the Note, and the old values dated', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } }))
    expect(await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ปั๊มน้ำ|ปลดล็อก/ })).toBeNull()
    expect(screen.getByRole('img', { name: 'ไม่มีเวลานับถอยหลัง' })).toBeInTheDocument()
  })

  test('today adds up from history', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      vi.setSystemTime(new Date('2026-12-11T10:00:00+07:00'))
      const now = Date.now()
      const midnight = startOfToday(now)
      const tb = createFakeTb({
        snapshots: { d1: (() => {
          const s = withConfig()
          for (const v of Object.values(s.telemetry)) v.ts = now - 4000
          return s
        })() },
        histories: {
          d1: {
            relay1_on: [
              { ts: midnight - 3_600_000, value: false },
              { ts: midnight + 60_000, value: true }, { ts: midnight + 31 * 60_000, value: false },
            ],
            pump_energy_wh: [{ ts: midnight + 60_000, value: 1000 }, { ts: midnight + 2 * 60_000, value: 2300 }],
          },
        },
      })
      tb.alarmCounts['d1/rule_65001'] = 2
      pumpPage(tb)
      const today = await screen.findByRole('region', { name: 'วันนี้' })
      await waitFor(() => expect(within(today).getByText('1.3 kWh')).toBeInTheDocument())
      expect(within(today).getByText('30 นาที')).toBeInTheDocument()
      expect(within(today).getByText('2 ครั้ง')).toBeInTheDocument()
      expect(within(today).getByText('180 W')).toBeInTheDocument()
      const events = screen.getByRole('region', { name: 'เหตุการณ์ล่าสุด' })
      expect(within(events).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
        expect.stringContaining('หยุด'),
        expect.stringContaining('เปิด'),
      ])
    } finally {
      vi.useRealTimers()
    }
  })

  test('the events give a reason only where the history proves it, and a guard stop is one row', async () => {
    const t0 = startOfToday(NOW)
    const sec = (n: number) => t0 + n * 1000
    const tb = createFakeTb({
      snapshots: { d1: withConfig() },
      histories: {
        d1: {
          relay1_on: [
            { ts: sec(10), value: true }, { ts: sec(20), value: false }, { ts: sec(30), value: true },
            { ts: sec(40), value: false }, { ts: sec(50), value: true }, { ts: sec(60), value: false },
          ],
          // 10 s ON first, then a rest that ends (ตามรอบ); a stop after a heartbeat (สั่งหยุด); an ON after IDLE (no reason)
          pump_phase: [
            { ts: sec(5), value: 'OFF' }, { ts: sec(10), value: 'ON' }, { ts: sec(20), value: 'OFF' }, { ts: sec(30), value: 'ON' },
            { ts: sec(35), value: 'ON' }, { ts: sec(40), value: 'IDLE' }, { ts: sec(50), value: 'ON' },
          ],
          dry_run_state: [{ ts: sec(60), value: 'wait' }],
        },
      },
    })
    const trip = dryAlarm(sec(61))
    trip.status = 'CLEARED'
    tb.clearedAlarmList.d1 = [trip]
    pumpPage(tb)
    const events = await screen.findByRole('region', { name: 'เหตุการณ์ล่าสุด' })
    await waitFor(() => expect(within(events).getAllByRole('listitem')).toHaveLength(5))
    expect(within(events).getAllByRole('listitem').map((li) => li.textContent?.replace(/\d\d:\d\d น\./, ''))).toEqual([
      'ตัดปั๊มน้ำไม่ไหลผ่านปั๊ม',
      'เปิด',
      'หยุดสั่งหยุด',
      'เปิดตามรอบ',
      'หยุดพักตามรอบ',
    ])
  })

  test('a stop to IDLE with no heartbeat before it gives no reason', async () => {
    const t0 = startOfToday(NOW)
    const tb = createFakeTb({
      snapshots: { d1: withConfig() },
      histories: { d1: {
        relay1_on: [{ ts: t0 + 10_000, value: true }, { ts: t0 + 600_000, value: false }],
        pump_phase: [{ ts: t0 + 10_000, value: 'ON' }, { ts: t0 + 600_000, value: 'IDLE' }],
      } },
    })
    pumpPage(tb)
    const events = await screen.findByRole('region', { name: 'เหตุการณ์ล่าสุด' })
    await waitFor(() => expect(within(events).getAllByRole('listitem')).toHaveLength(1))
    expect(within(events).getAllByRole('listitem')[0].textContent).toMatch(/^หยุด\d\d:\d\d น\.$/)
  })

  test('a lock row shows only while the board says locked, at the time it switched to locked', async () => {
    const t0 = startOfToday(NOW)
    const guards = [{ ts: t0 + 20_000, value: 'wait' }, { ts: t0 + 40_000, value: 'locked' }, { ts: t0 + 70_000, value: 'locked' }]
    const locked = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) }, histories: { d1: { dry_run_state: guards } } })
    locked.alarms.d1 = [dryAlarm(t0 + 15_000)]
    pumpPage(locked)
    const events = await screen.findByRole('region', { name: 'เหตุการณ์ล่าสุด' })
    await waitFor(() => expect(within(events).getAllByRole('listitem')).toHaveLength(2))
    const [first, second] = within(events).getAllByRole('listitem')
    expect(first.textContent).toContain('ล็อกปั๊ม')
    expect(first.textContent).toContain('ตัดครบ 3 ครั้ง')
    expect(second.textContent).toContain('ตัดปั๊ม')
  })

  test('during a dry-run wait there is no lock row', async () => {
    const t0 = startOfToday(NOW)
    const tb = createFakeTb({
      snapshots: { d1: withConfig({ relay1_on: false, pump_phase: 'IDLE', dry_run_state: 'wait', dry_run_wait_sec: 120, dry_run_trips: 1 }) },
      histories: { d1: { dry_run_state: [{ ts: t0 + 20_000, value: 'wait' }] } },
    })
    tb.alarms.d1 = [dryAlarm(t0 + 15_000)]
    pumpPage(tb)
    const events = await screen.findByRole('region', { name: 'เหตุการณ์ล่าสุด' })
    await waitFor(() => expect(within(events).getAllByRole('listitem')).toHaveLength(1))
    expect(events.textContent).not.toContain('ล็อกปั๊ม')
  })

  test('the settings row names the active set', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig() } }))
    expect(await screen.findByRole('button', { name: /ตั้งเวลาปั๊ม/ })).toHaveTextContent('ชุดเวลา 1 · เปิด 30 นาที · พัก 30 นาที')
  })

  test('with no relay history the run time is a dash, not 0', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig() } }))
    const today = await screen.findByRole('region', { name: 'วันนี้' })
    const row = within(today).getByText('เปิดรวม').closest('.kv')!
    await waitFor(() => expect(row).toHaveTextContent('เปิดรวม–'))
  })

  test('with no switches today the events say so', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig() } }))
    const events = await screen.findByRole('region', { name: 'เหตุการณ์ล่าสุด' })
    expect(await within(events).findByText(phrase('วันนี้ยังไม่มีการเปิดหรือหยุด'))).toBeInTheDocument()
  })

  test("the two rows open this pond's own timer and guard settings", async () => {
    const { router } = pumpPage(createFakeTb({ snapshots: { d1: withConfig() } }))
    await userEvent.click(await screen.findByRole('button', { name: /ตั้งเวลาปั๊ม/ }))
    expect(router.state.location.pathname).toBe('/settings/d1/pump')
    await router.navigate('/pond/d1/pump')
    const guard = await screen.findByRole('button', { name: /กันปั๊มเดินแห้ง/ })
    expect(guard).toHaveTextContent('ช่างตั้งไว้ · ดูอย่างเดียว')
    await userEvent.click(guard)
    expect(router.state.location.pathname).toBe('/settings/d1/guard')
  })

  test('the stop button opens the stop sheet', async () => {
    pumpPage(createFakeTb({ snapshots: { d1: withConfig() } }))
    await userEvent.click(await screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' }))
    expect(await screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })).toBeInTheDocument()
  })
})

describe('locked pump page', () => {
  const locked = (tb: ReturnType<typeof createFakeTb>) => {
    tb.alarms.d1 = [dryAlarm(NOW - 20 * 60_000)]
    return pumpPage(tb)
  }

  test('three checks, ปลดล็อกและเปิดปั๊ม and โทรหาช่าง', async () => {
    const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) }, shop: { name: 'ร้านปลาสวย', phone: '02 123 4567' } })
    locked(tb)
    const card = (await screen.findByRole('group', { name: 'ปั๊มถูกล็อก' })) as HTMLElement
    expect(within(card).getByText(phrase('น้ำในบ่อท่วมปากท่อดูด'))).toBeInTheDocument()
    expect(within(card).getByText(phrase('ตะกร้ากรองหน้าปั๊มไม่ตัน'))).toBeInTheDocument()
    expect(within(card).getByText(phrase('วาล์วท่อดูดและท่อส่งเปิดอยู่'))).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'โทรหาช่าง' })).toHaveAttribute('href', 'tel:021234567')
    // the lock replaces the pump's own buttons, and the ring says locked, dated by the alarm
    expect(screen.queryByRole('button', { name: /^(เปิด|หยุด)ปั๊มน้ำ$/ })).toBeNull()
    expect(screen.getByText('ล็อกอยู่')).toBeInTheDocument()
    expect(screen.getByText(phrase(/^กันเดินแห้งตัดปั๊ม 3 ครั้งติด ตั้งแต่ \d\d:\d\d น\.$/))).toBeInTheDocument()
  })

  test('with no shop phone there is no call link and never an empty tel:', async () => {
    const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
    locked(tb)
    await screen.findByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })
    expect(screen.queryByRole('link', { name: 'โทรหาช่าง' })).toBeNull()
    expect(document.querySelector('a[href="tel:"]')).toBeNull()
  })

  test('the unlock button is the one pulsing primary, and the page has one primary', async () => {
    const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) } })
    const { container } = locked(tb)
    const unlock = await screen.findByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })
    expect(unlock).toHaveClass('btnp')
    expect(unlock).toHaveClass('pulse')
    expect(container.querySelectorAll('.btnp')).toHaveLength(1)
  })
})

test.each(['light', 'dark'] as const)('pump page has no axe violations (%s)', async (theme) => {
  const { container } = renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/pump', { theme })
  await screen.findByRole('button', { name: 'หยุดปั๊มน้ำ' })
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('locked pump page has no axe violations (%s)', async (theme) => {
  const tb = createFakeTb({ snapshots: { d1: lockedSnapshot(NOW) }, shop: { name: 'ร้านปลาสวย', phone: '021234567' } })
  const { container } = renderApp(tb, '/pond/d1/pump', { theme })
  await screen.findByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('offline pump page has no axe violations (%s)', async (theme) => {
  const { container } = renderApp(createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } }), '/pond/d1/pump', { theme })
  await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('start steps page has no axe violations while it waits and when it ends (%s)', async (theme) => {
  const tb = createFakeTb({ snapshots: { d1: withConfig({ relay1_on: false, pump_phase: 'IDLE', flow_on: false }) } })
  const d = deferred()
  tb.onRpc('pump.start', () => d.promise)
  const { container } = renderApp(tb, '/pond/d1/pump', { theme })
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  await screen.findByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })
  expect(await axe(container)).toHaveNoViolations()
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { relay1_on: true, flow_on: true } }, NOW + 1000)))
  await screen.findByRole('heading', { name: 'ปั๊มทำงานแล้ว' })
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('a start that ends ไม่ทราบผล has no axe violations (%s)', async (theme) => {
  const tb = createFakeTb({ snapshots: { d1: withConfig({ relay1_on: false, pump_phase: 'IDLE', flow_on: false }) } })
  const { container } = renderApp(tb, '/pond/d1/pump', { theme })
  await userEvent.click(await screen.findByRole('button', { name: 'เปิดปั๊มน้ำ' }))
  const key = jobKey('d1', 'start')
  await waitFor(() => expect(getJob(key)?.phase).toBe('waiting_flow'))
  act(() => {
    markGap(key, getJob(key)!.id)
    settleFlow(key, 'timeout')
  })
  await screen.findByRole('heading', { name: 'ไม่ทราบผล' })
  expect(await axe(container)).toHaveNoViolations()
})

// cooling stays old-look until Task 10 rewrites it
function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

test('cooling mode changes only after the board answers ok', async () => {
  const tb = createFakeTb({ snapshots: { d1: withConfig() } })
  const d = deferred()
  tb.onRpc('cooling.mode.set', () => d.promise)
  renderApp(tb, '/pond/d1/cooling')
  const auto = await screen.findByRole('radio', { name: 'อัตโนมัติ', checked: true })
  const off = screen.getByRole('radio', { name: 'ปิดไว้' })
  expect(auto).toBeChecked()
  await userEvent.click(off)
  expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'cooling.mode.set', params: { mode: 'force_off' } }])
  expect(auto).toBeChecked()
  expect(off).not.toBeChecked()
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  await waitFor(() => expect(off).toBeChecked())
})

test('a refused cooling mode says why and keeps the old choice', async () => {
  const tb = createFakeTb({ snapshots: { d1: withConfig() } })
  tb.onRpc('cooling.mode.set', { ok: false, error: 'mode_change_failed', reply: null })
  renderApp(tb, '/pond/d1/cooling')
  await userEvent.click(await screen.findByRole('radio', { name: 'ปิดไว้' }))
  expect(await screen.findByText('บอร์ดทำคำสั่งนี้ไม่สำเร็จ ลองใหม่ ถ้ายังไม่ได้ให้โทรหาช่าง')).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: 'อัตโนมัติ' })).toBeChecked()
})

test('cooling test mode cannot be chosen by the app', async () => {
  const s = withConfig({ cooling_mode_name: 'test' })
  const tb = createFakeTb({ snapshots: { d1: s } })
  renderApp(tb, '/pond/d1/cooling')
  expect(await screen.findByText('ช่างกำลังทดสอบความเย็นอยู่ เปลี่ยนโหมดไม่ได้ตอนนี้')).toBeInTheDocument()
  expect(screen.queryByRole('radio', { name: /ทดสอบ/ })).toBeNull()
  for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
})

test('cooling screen reads the curve, the sensor and the rest time', async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/cooling')
  expect(await screen.findByText('เริ่มเย็นที่ 26.0° และเย็นแรงสุดที่ 28.0° ถ้าอยากเปลี่ยน ติดต่อช่างประจำบ่อ')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: /กราฟแรงทำความเย็น/ })).toBeInTheDocument()
  expect(screen.getByText('กำลังทำความเย็น')).toBeInTheDocument()
  expect(screen.getByText(phrase('แรง 45% · น้ำ 26.4°'))).toBeInTheDocument()
  expect(screen.getByText('อย่างน้อย 3 นาที')).toBeInTheDocument()
  expect(screen.getByText('ปกติ')).toBeInTheDocument()
})

describe('cooling title with a dead sensor', () => {
  const dead = (extra: Record<string, unknown>) => {
    const s = withConfig({ cooling_on: false, cooling_mode_name: 'auto', ...extra })
    s.telemetry.cooling_sensor_state = { ts: NOW, value: 'fault' }
    delete s.telemetry.cooling_duty_pct
    return s
  }
  test('auto mode with a sensor in fault says the chiller is stopped and why, with no strength', async () => {
    const { container } = renderApp(createFakeTb({ snapshots: { d1: dead({ cooling_fault_code: 'read_failed' }) } }), '/pond/d1/cooling')
    expect(await screen.findByRole('heading', { name: 'หยุดอยู่ เซนเซอร์อุณหภูมิเสีย' })).toBeInTheDocument()
    expect(screen.queryByText(/น้ำเย็นพอแล้ว/)).toBeNull()
    expect(container.querySelector('.when')!.textContent).not.toContain('แรง')
  })
  test('a fault code alone is enough, and the strength is dropped even when the board still sends one', async () => {
    const s = withConfig({ cooling_on: false, cooling_mode_name: 'auto', cooling_fault_code: 'out_of_range' })
    const { container } = renderApp(createFakeTb({ snapshots: { d1: s } }), '/pond/d1/cooling')
    expect(await screen.findByRole('heading', { name: 'หยุดอยู่ เซนเซอร์อุณหภูมิเสีย' })).toBeInTheDocument()
    expect(container.querySelector('.when')!.textContent).not.toContain('แรง')
  })
  test('force-off keeps its own title', async () => {
    renderApp(createFakeTb({ snapshots: { d1: dead({ cooling_mode_name: 'force_off', cooling_fault_code: 'read_failed' }) } }), '/pond/d1/cooling')
    expect(await screen.findByRole('heading', { name: 'ปิดความเย็นไว้' })).toBeInTheDocument()
  })
  test('test mode keeps its own title', async () => {
    renderApp(createFakeTb({ snapshots: { d1: dead({ cooling_mode_name: 'test', cooling_fault_code: 'read_failed' }) } }), '/pond/d1/cooling')
    expect(await screen.findByRole('heading', { name: 'ช่างกำลังทดสอบ' })).toBeInTheDocument()
  })
})

test('the cooling screen has no axe violations', async () => {
  const r = renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1/cooling')
  await screen.findByRole('radio', { name: 'อัตโนมัติ' })
  expect(await axe(r.container)).toHaveNoViolations()
})

test('tapping the chiller card on the pond page opens the cooling screen', async () => {
  renderApp(createFakeTb({ snapshots: { d1: withConfig() } }), '/pond/d1')
  await userEvent.click(await screen.findByRole('button', { name: 'ชิลเลอร์' }))
  expect(await screen.findByRole('heading', { name: 'ความเย็น' })).toBeInTheDocument()
})

test('a pushed value updates the detail screen', async () => {
  const tb = createFakeTb({ snapshots: { d1: withConfig() } })
  renderApp(tb, '/pond/d1/cooling')
  await screen.findByText(phrase('แรง 45% · น้ำ 26.4°'))
  act(() => tb.push('d1', makeSnapshot({ telemetry: { cooling_duty_pct: 60 } }, NOW + 1000)))
  expect(await screen.findByText(phrase('แรง 60% · น้ำ 26.4°'))).toBeInTheDocument()
})

