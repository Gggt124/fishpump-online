import { vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { startOfToday } from '@/domain/today'
import { createFakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { offlineSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()
const MIDNIGHT = startOfToday(NOW)
// two readings a millisecond apart after midnight: the history answers what is inside today
const series = (...wh: number[]) => wh.map((value, i) => ({ ts: MIDNIGHT + 1 + i, value }))

/** 6.2 kWh today: the pump used 2000 Wh and the chiller 4200 Wh */
const ENERGY = { pump_energy_wh: series(1000, 3000), chiller_energy_wh: series(500, 4700) }

function tbWith(tel: Record<string, unknown> = {}, histories: Record<string, ReturnType<typeof series>> = ENERGY, settings?: Record<string, unknown>) {
  const tb = createFakeTb({ snapshots: { d1: okSnapshot(NOW, { pump_power_w: 182, chiller_power_w: 640, pump_voltage_v: 231, ...tel }) }, histories: { d1: histories } })
  if (settings) tb.settings = settings
  return tb
}
/** what the board really sends for a broken meter: the power key is left out, so ThingsBoard keeps the old value and the fault key is newer */
function brokenMeter(tb: ReturnType<typeof createFakeTb>, meter: 'pump' | 'chiller') {
  const s = tb.snapshots.d1
  s.telemetry[`${meter}_power_w`].ts = NOW - 60_000
  if (s.telemetry[`${meter}_voltage_v`]) s.telemetry[`${meter}_voltage_v`].ts = NOW - 60_000
  s.telemetry[`${meter}_meter_fault`] = { ts: NOW - 1000, value: true }
  return tb
}
const page = (tb: ReturnType<typeof createFakeTb>, opts: Parameters<typeof renderApp>[2] = {}) => renderApp(tb, '/pond/d1/power', opts)
const row = (label: string) => screen.getByText(label).closest('.kv, .pmrow, .ptile') as HTMLElement

describe('the numbers', () => {
  test('total and split; today kWh and baht at the unit price', async () => {
    page(tbWith())
    expect(await screen.findByRole('heading', { name: 'ไฟฟ้า' })).toBeInTheDocument()
    expect(screen.getByLabelText('รวม 822 วัตต์')).toBeInTheDocument()
    expect(within(row('ปั๊มน้ำ')).getByText('182 W')).toBeInTheDocument()
    expect(within(row('ชิลเลอร์')).getByText('640 W')).toBeInTheDocument()
    expect(screen.getByText(phrase('มิเตอร์วัดไฟของปั๊มน้ำกับชิลเลอร์ ส่วนล้างกรองไม่มีมิเตอร์'))).toBeInTheDocument()
    expect(screen.getByText('ค่าไฟโดยประมาณ')).toBeInTheDocument()
    expect(screen.getByText('฿ 5 ต่อหน่วย')).toBeInTheDocument()
    await waitFor(() => expect(row('วันนี้')).toHaveTextContent(/฿ 316\.2 kWh/))
    expect(screen.queryByText(/เฉพาะที่วัดได้/)).toBeNull()
  })

  test('broken pump meter: — with StatusWord off; the total says it is partial', async () => {
    page(tbWith({ pump_power_w: null, pump_meter_fault: true }))
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    const pump = row('ปั๊มน้ำ')
    expect(within(pump).getByText('—')).toBeInTheDocument()
    expect(pump.querySelector('.sword.off')).toHaveTextContent('มิเตอร์ไม่ตอบ')
    expect(within(row('ชิลเลอร์')).getByText('640 W')).toBeInTheDocument()
    // the chiller alone is not "the total": the page says so and never adds the pump as 0
    expect(screen.getByLabelText('รวม 640 วัตต์ เฉพาะที่วัดได้')).toBeInTheDocument()
    expect(screen.getByText(phrase('รวมเฉพาะที่วัดได้'))).toBeInTheDocument()
  })

  test('real firmware data: the broken meter keeps its old power value on ThingsBoard, the page still shows — and a partial total', async () => {
    page(brokenMeter(tbWith(), 'pump'))
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    const pump = row('ปั๊มน้ำ')
    expect(within(pump).getByText('—')).toBeInTheDocument()
    expect(within(pump).queryByText('182 W')).toBeNull()
    expect(pump.querySelector('.sword.off')).toHaveTextContent('มิเตอร์ไม่ตอบ')
    expect(screen.getByLabelText('รวม 640 วัตต์ เฉพาะที่วัดได้')).toBeInTheDocument()
    // the old voltage of that meter is not today's voltage either
    expect(within(row('แรงดันไฟ')).getByText('—')).toBeInTheDocument()
  })

  test('both meters gone: the total is — and nothing claims 0 W', async () => {
    page(tbWith({ pump_power_w: null, chiller_power_w: null, pump_meter_fault: true, chiller_meter_fault: true }))
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    expect(screen.getByLabelText('รวม ไม่ทราบ')).toBeInTheDocument()
    expect(screen.queryByText('0 W')).toBeNull()
    expect(screen.queryByText(/เฉพาะที่วัดได้/)).toBeNull()
  })

  test('only the pump has energy today: the figure is partial and says so', async () => {
    page(tbWith({}, { pump_energy_wh: series(1000, 3000) }))
    await waitFor(() => expect(row('วันนี้')).toHaveTextContent(/฿ 102\.0 kWh/))
    expect(screen.getByText(phrase('วันนี้นับเฉพาะมิเตอร์ที่มีข้อมูล'))).toBeInTheDocument()
  })

  test('no energy history at all: today is —, not 0', async () => {
    page(tbWith({}, {}))
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    await waitFor(() => expect(within(row('วันนี้')).getByText('—')).toBeInTheDocument())
    expect(screen.queryByText(/kWh/)).toBeNull()
  })

  test('a meter counter that restarts mid-day: the new reading counts as used, only the gap is lost', async () => {
    page(tbWith({}, { pump_energy_wh: series(1000, 3000, 100, 600), chiller_energy_wh: series(0, 500) }))
    // pump 2000 + 100 + 500, chiller 500 = 3.1 kWh
    await waitFor(() => expect(row('วันนี้')).toHaveTextContent(/฿ 163\.1 kWh/))
  })

  test('the last reading just before midnight is the baseline: the stretch to the first reading of the day counts', async () => {
    const before = (v: number) => ({ ts: MIDNIGHT - 60_000, value: v })
    page(tbWith({}, { pump_energy_wh: [before(1000), ...series(1500)], chiller_energy_wh: [before(200), ...series(400)] }))
    // pump 500 + chiller 200 = 0.7 kWh
    await waitFor(() => expect(row('วันนี้')).toHaveTextContent(/฿ 40\.7 kWh/))
  })

  test('the board is offline: values are — and the note says why', async () => {
    page(createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } }))
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    expect(await screen.findByText(/บอร์ดออฟไลน์/)).toBeInTheDocument()
    expect(screen.queryByText('180 W')).toBeNull()
    expect(screen.getByLabelText('รวม ไม่ทราบ')).toBeInTheDocument()
  })
})

describe('ไฟบ้าน', () => {
  test('231 V is inside the band: ok', async () => {
    page(tbWith())
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    const v = row('แรงดันไฟ')
    expect(within(v).getByText('231 V')).toBeInTheDocument()
    expect(v.querySelector('.sword.ok')).not.toBeNull()
    expect(within(row('ช่วงที่บอร์ดเตือน')).getByText('200–245 V')).toBeInTheDocument()
  })

  test('voltage 251 V: StatusWord warn', async () => {
    page(tbWith({ pump_voltage_v: 251 }))
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    const v = row('แรงดันไฟ')
    expect(within(v).getByText('251 V')).toBeInTheDocument()
    expect(v.querySelector('.sword.warn')).toHaveTextContent('นอกช่วง')
  })

  test('voltage from the chiller meter when the pump meter sends none', async () => {
    page(tbWith({ pump_voltage_v: null, chiller_voltage_v: 228 }))
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    expect(within(row('แรงดันไฟ')).getByText('228 V')).toBeInTheDocument()
  })

  test('no voltage key (old firmware): แรงดันไฟ — with StatusWord off, nothing throws', async () => {
    page(tbWith({ pump_voltage_v: null }))
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    const v = row('แรงดันไฟ')
    expect(within(v).getByText('—')).toBeInTheDocument()
    expect(v.querySelector('.sword.off')).toHaveTextContent('ไม่ทราบ')
  })

  test('reads voltage band from alarm_rules (e.g. 195–240 V) and classifies voltage against it', async () => {
    const customRules = [
      { id: 3, name: 'ไฟบ้านผิดช่วง', signal: 'pump_voltage_v', condition: 'outside', lo: 195, hi: 240, enabled: true },
    ]
    const tb = tbWith({ pump_voltage_v: 198 })
    tb.snapshots.d1.client.alarm_rules = { ts: NOW - 4000, value: customRules }
    const { unmount } = page(tb)
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    expect(within(row('ช่วงที่บอร์ดเตือน')).getByText('195–240 V')).toBeInTheDocument()
    expect(row('แรงดันไฟ').querySelector('.sword.ok')).toHaveTextContent('ปกติ')
    unmount()

    const tbWarn = tbWith({ pump_voltage_v: 242 })
    tbWarn.snapshots.d1.client.alarm_rules = { ts: NOW - 4000, value: customRules }
    page(tbWarn)
    await screen.findByRole('heading', { name: 'ไฟฟ้า' })
    expect(within(row('ช่วงที่บอร์ดเตือน')).getByText('195–240 V')).toBeInTheDocument()
    expect(row('แรงดันไฟ').querySelector('.sword.warn')).toHaveTextContent('นอกช่วง')
  })
})

describe('เดือนนี้ถึงวันนี้', () => {
  test('renders monthly cumulative kWh & estimated baht across multiple days in the month', async () => {
    const fixedNow = new Date(2026, 11, 5, 14, 0).getTime()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(fixedNow)
    try {
      const days = [1, 2, 3, 4, 5].map((d) => new Date(2026, 11, d, 0, 0).getTime())
      const tb = createFakeTb({
        snapshots: { d1: okSnapshot(fixedNow, { pump_power_w: 182, chiller_power_w: 640, pump_voltage_v: 231 }) },
        histories: {
          d1: {
            pump_energy_wh: [{ ts: days[4] + 1000, value: 4000 }, { ts: days[4] + 2000, value: 4500 }],
            chiller_energy_wh: [{ ts: days[4] + 1000, value: 6000 }, { ts: days[4] + 2000, value: 7500 }],
          },
        },
      })
      tb.buckets = {
        d1: {
          pump_energy_wh: {
            MIN: days.map((ts, i) => ({ ts, value: i * 1000 })),
            MAX: days.map((ts, i) => ({ ts, value: i * 1000 + 500 })),
          },
          chiller_energy_wh: {
            MIN: days.map((ts, i) => ({ ts, value: i * 2000 })),
            MAX: days.map((ts, i) => ({ ts, value: i * 2000 + 1500 })),
          },
        },
      }
      page(tb)
      await screen.findByRole('heading', { name: 'ไฟฟ้า' })
      // 5 days * (500 + 1500) Wh = 10.0 kWh * ฿5 = ฿ 50
      await waitFor(() => expect(row('เดือนนี้ถึงวันนี้')).toHaveTextContent(/฿ 5010\.0 kWh/))
      expect(screen.queryByText(/เดือนนี้นับเฉพาะ/)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  test('marks monthly figure as partial when one meter is missing or faulted', async () => {
    const fixedNow = new Date(2026, 11, 5, 14, 0).getTime()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(fixedNow)
    try {
      const days = [1, 2, 3, 4, 5].map((d) => new Date(2026, 11, d, 0, 0).getTime())
      const tb = createFakeTb({
        snapshots: { d1: okSnapshot(fixedNow, { pump_power_w: null, pump_meter_fault: true, chiller_power_w: 640 }) },
      })
      tb.buckets = {
        d1: {
          chiller_energy_wh: {
            MIN: days.map((ts, i) => ({ ts, value: i * 2000 })),
            MAX: days.map((ts, i) => ({ ts, value: i * 2000 + 1000 })),
          },
        },
      }
      page(tb)
      await screen.findByRole('heading', { name: 'ไฟฟ้า' })
      // 5 days * 1000 Wh = 5.0 kWh * ฿5 = ฿ 25
      await waitFor(() => expect(row('เดือนนี้ถึงวันนี้')).toHaveTextContent(/฿ 255\.0 kWh/))
      expect(screen.getByText(/เดือนนี้นับเฉพาะ/)).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the rows', () => {
  test('graph link is /graph?k=power', async () => {
    const { router } = page(tbWith())
    await userEvent.click(await screen.findByRole('button', { name: /ดูกราฟไฟฟ้า/ }))
    expect(router.state.location.pathname).toBe('/graph')
    expect(router.state.location.search).toBe('?k=power')
  })

  test('unit price sheet: 5.5 then บันทึก saves unitPrice 5.5 and the card follows', async () => {
    const tb = tbWith({}, ENERGY, { fishpump: { unitPrice: 5 } })
    page(tb)
    await userEvent.click(await screen.findByRole('button', { name: /ค่าไฟต่อหน่วย/ }))
    const sheet = await screen.findByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' }))
    // the card has not moved yet: nothing is saved until บันทึก
    expect(screen.getByText('฿ 5 ต่อหน่วย')).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'บันทึก' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })).toBeNull())
    expect(tb.savedSettings.at(-1)).toEqual({ fishpump: expect.objectContaining({ unitPrice: 5.5 }) })
    expect(screen.getByText('฿ 5.5 ต่อหน่วย')).toBeInTheDocument()
    await waitFor(() => expect(row('วันนี้')).toHaveTextContent(/฿ 346\.2 kWh/))
  })

  test('the stepper stops at 1 and 15', async () => {
    page(tbWith({}, ENERGY, { fishpump: { unitPrice: 15 } }))
    await userEvent.click(await screen.findByRole('button', { name: /ค่าไฟต่อหน่วย/ }))
    const sheet = await screen.findByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })
    expect(within(sheet).getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' })).toBeDisabled()
    expect(within(sheet).getByRole('button', { name: 'ลดราคาต่อหน่วย' })).toBeEnabled()
  })

  test('a save that does not reach the account: the card behind already has the price, the sheet says so and offers a retry', async () => {
    const tb = tbWith({}, ENERGY, { fishpump: { unitPrice: 5 } })
    page(tb)
    await userEvent.click(await screen.findByRole('button', { name: /ค่าไฟต่อหน่วย/ }))
    const sheet = await screen.findByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })
    // the account copy has loaded by now, so the failure is the save itself
    await waitFor(() => expect(tb.settings).toBeDefined())
    vi.spyOn(tb, 'saveUserSettings').mockRejectedValue(new Error('network'))
    await userEvent.click(within(sheet).getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'บันทึก' }))
    expect(await within(sheet).findByText(phrase('ใช้ในเครื่องนี้แล้ว แต่ยังบันทึกลงบัญชีไม่ได้ ลองอีกครั้งภายหลัง'))).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'ลองบันทึกอีกครั้ง' })).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })).toBeInTheDocument()
    // this phone already uses 5.5
    expect(screen.getByText('฿ 5.5 ต่อหน่วย')).toBeInTheDocument()
    // a retry that reaches the account closes the sheet
    vi.mocked(tb.saveUserSettings).mockRestore()
    await userEvent.click(within(sheet).getByRole('button', { name: 'ลองบันทึกอีกครั้ง' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })).toBeNull())
    expect(tb.savedSettings.at(-1)).toEqual({ fishpump: expect.objectContaining({ unitPrice: 5.5 }) })
  })

  test('the sheet shows two decimals, the range hint, and ยกเลิก closes it without saving', async () => {
    const tb = tbWith({}, ENERGY, { fishpump: { unitPrice: 5.25 } })
    page(tb)
    await userEvent.click(await screen.findByRole('button', { name: /ค่าไฟต่อหน่วย/ }))
    const sheet = await screen.findByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })
    await waitFor(() => expect(within(sheet).getByRole('spinbutton')).toHaveTextContent('5.25 บาท'))
    expect(within(sheet).getByText(phrase('ตั้งได้ 1.00–15.00 บาท ทีละ 0.5'))).toBeInTheDocument()
    await userEvent.click(within(sheet).getByRole('button', { name: 'ยกเลิก' }))
    expect(screen.queryByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })).toBeNull()
    expect(tb.savedSettings).toEqual([])
  })
})

describe('the pond page card', () => {
  test('shows today kWh from the same history', async () => {
    renderApp(tbWith(), '/pond/d1')
    expect(await screen.findAllByText('6.2 kWh')).not.toHaveLength(0)
  })

  test('partial today is marked on the card with a warn StatusWord', async () => {
    const { container } = renderApp(tbWith({}, { pump_energy_wh: series(1000, 3000) }), '/pond/d1')
    expect(await screen.findAllByText('2.0 kWh')).not.toHaveLength(0)
    expect(container.querySelector('.pkh .sword.warn')).toHaveTextContent('บางส่วน')
  })

  test('real firmware data: the card does not total a broken meter\'s old watts', async () => {
    renderApp(brokenMeter(tbWith(), 'pump'), '/pond/d1')
    expect((await screen.findAllByText(phrase('รวมเฉพาะที่วัดได้'))).length).toBeGreaterThan(0)
    expect(screen.getByText('มิเตอร์ไม่ตอบ')).toBeInTheDocument()
    expect(screen.queryByText('182 W')).toBeNull()
    expect(screen.queryByText('822')).toBeNull()
  })

  test('a broken meter: the card total says it counts only what is measured', async () => {
    renderApp(tbWith({ pump_power_w: null, pump_meter_fault: true }), '/pond/d1')
    expect((await screen.findAllByText(phrase('รวมเฉพาะที่วัดได้'))).length).toBeGreaterThan(0)
  })
})

describe('layouts', () => {
  test('phone: a page of its own with a back arrow', async () => {
    page(tbWith())
    expect(await screen.findByRole('heading', { name: 'ไฟฟ้า' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test.each(['narrow', 'desk'] as const)('%s: the Drawer named ไฟฟ้า; closing goes back to /pond/d1', async (layout) => {
    const { router } = page(tbWith(), { layout })
    const drawer = await screen.findByRole('dialog', { name: 'ไฟฟ้า' })
    expect(await within(drawer).findByText('822', { exact: false })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d1'))
    expect(screen.queryByRole('dialog', { name: 'ไฟฟ้า' })).toBeNull()
  })
})

test.each(['light', 'dark'] as const)('power page has no axe violations (%s)', async (theme) => {
  const { container } = page(tbWith(), { theme })
  await screen.findByLabelText('รวม 822 วัตต์')
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('power page with a broken meter has no axe violations (%s)', async (theme) => {
  const { container } = page(tbWith({ pump_power_w: null, pump_meter_fault: true, pump_voltage_v: 251 }), { theme })
  await screen.findByText(phrase('รวมเฉพาะที่วัดได้'))
  expect(await axe(container)).toHaveNoViolations()
})
