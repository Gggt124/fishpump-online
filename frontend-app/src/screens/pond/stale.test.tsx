// Never show a guess as fact: the detail pages say ค่าเก่า when the board is active but its values are over 90 s old,
// and when the phone has lost its link, instead of a live state word.
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { createFakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { lockedSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()
const OLD = NOW - 120_000 // TB says active; the latest value is 2 minutes old

/** a real-shaped healthy snapshot whose every telemetry value came 2 minutes ago */
function oldSnap(extra: Record<string, unknown> = {}) {
  const s = okSnapshot(NOW, { pump_power_w: 182, chiller_power_w: 640, pump_voltage_v: 231, cooling_duty_pct: 45, cooling_sensor_state: 'ok', ...extra })
  for (const v of Object.values(s.telemetry)) v.ts = OLD
  return s
}
const WASH = { wash_on: 180, wash_off: 14400, wash_start_phase: 'off', wash_auto_start: true }
function withCfg(s: ReturnType<typeof okSnapshot>) {
  s.client.cfg_pump = { ts: NOW, value: WASH }
  s.client.cfg_cooling = { ts: NOW, value: { points: [{ temp_c: 26, output_mv: 0 }, { temp_c: 28, output_mv: 10000 }], min_off_sec: 180, mode: 'auto' } }
  return s
}
const tb = (s: ReturnType<typeof okSnapshot>) => createFakeTb({ snapshots: { d1: s } })
/** the word beside the ring: the page's one live state word */
const heroWord = () => document.querySelector('.prow2 .sword')?.textContent ?? null
const AT = /^ข้อมูลล่าสุดเมื่อ \d\d:\d\d น\.$/

const PAGES: Array<[string, string, string, Record<string, unknown>, string[]]> = [
  ['pump', '/pond/d1/pump', 'ปั๊มน้ำ', {}, ['ทำงาน']],
  ['cooling', '/pond/d1/cooling', 'ชิลเลอร์', {}, ['ทำงาน']],
  ['wash', '/pond/d1/wash', 'ล้างกรอง', { wash_running: true, wash_phase: 'ON', wash_countdown_sec: 160 }, ['กำลังล้าง', 'รอรอบถัดไป']],
  ['power', '/pond/d1/power', 'ไฟฟ้า', {}, ['ปกติ']],
]

afterEach(() => { Reflect.deleteProperty(navigator, 'onLine') })

describe('values over 90 s old while ThingsBoard says active', () => {
  test.each(PAGES)('%s: ค่าเก่า and the time, no live state word', async (_k, path, title, tel, live) => {
    renderApp(tb(withCfg(oldSnap(tel))), path)
    await screen.findByRole('heading', { name: title })
    expect((await screen.findAllByText('ค่าเก่า')).length).toBeGreaterThan(0)
    expect(screen.getByText(phrase(AT))).toBeInTheDocument()
    for (const w of live) expect(screen.queryByText(w)).toBeNull()
    if (_k !== 'power') expect(heroWord()).toBe('ค่าเก่า')
  })
})

describe('the phone has lost its link, values are fresh', () => {
  test.each(PAGES)('%s: ค่าเก่า, no live state word', async (_k, path, title, tel, live) => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    renderApp(tb(withCfg(okSnapshot(NOW, { pump_power_w: 182, chiller_power_w: 640, pump_voltage_v: 231, cooling_duty_pct: 45, cooling_sensor_state: 'ok', ...tel }))), path)
    await screen.findByRole('heading', { name: title })
    expect((await screen.findAllByText('ค่าเก่า')).length).toBeGreaterThan(0)
    expect(screen.getByText(phrase(AT))).toBeInTheDocument()
    for (const w of live) expect(screen.queryByText(w)).toBeNull()
    if (_k !== 'power') expect(heroWord()).toBe('ค่าเก่า')
  })
})

test('wash: the countdown has passed zero and no new report came: not "กำลังล้าง"', async () => {
  // 40 s left, reported 80 s ago: fresh enough to trust, but the end of the wash is already past
  const s = withCfg(okSnapshot(NOW, { wash_running: true, wash_phase: 'ON', wash_countdown_sec: 40 }))
  for (const v of Object.values(s.telemetry)) v.ts = NOW - 80_000
  renderApp(tb(s), '/pond/d1/wash')
  await screen.findByRole('heading', { name: 'ล้างกรอง' })
  expect(screen.getByText('ค่าเก่า')).toBeInTheDocument()
  expect(screen.queryByText('กำลังล้าง')).toBeNull()
  expect(screen.getByText(phrase(AT))).toBeInTheDocument()
})

test('pump: the old watts keep their number and read as old', async () => {
  renderApp(tb(withCfg(oldSnap())), '/pond/d1/pump')
  await screen.findByRole('heading', { name: 'ปั๊มน้ำ' })
  const row = screen.getByText('กำลังไฟล่าสุด').closest('.kv') as HTMLElement
  expect(within(row).getByText('182 W')).toBeInTheDocument()
})

test('pump: old values keep no countdown on the ring', async () => {
  renderApp(tb(withCfg(oldSnap({ pump_phase: 'ON', pump_countdown_sec: 700, pump_cycle_sec: 900 }))), '/pond/d1/pump')
  await screen.findByRole('heading', { name: 'ปั๊มน้ำ' })
  expect(screen.getByRole('img', { name: 'ค่าเก่า ไม่มีเวลานับถอยหลัง' })).toBeInTheDocument()
  expect(document.querySelector('.prng .rvl .num')?.textContent).toBe('–')
})

test('pump: a lock seen in old values says so inside the lock card, and keeps the unlock button', async () => {
  const s = withCfg(lockedSnapshot(NOW))
  for (const v of Object.values(s.telemetry)) v.ts = OLD
  renderApp(tb(s), '/pond/d1/pump')
  const card = (await screen.findByText('ปั๊มถูกล็อก')).closest('.card') as HTMLElement
  expect(within(card).getByText(phrase(/^ค่าเก่า · ข้อมูลล่าสุดเมื่อ \d\d:\d\d น\.$/))).toBeInTheDocument()
  expect(within(card).getByRole('button', { name: 'ปลดล็อกและเปิดปั๊ม' })).toBeInTheDocument()
})

test('wash: old values show no next round, no stopped note and a marked section', async () => {
  renderApp(tb(withCfg(oldSnap({ wash_running: false, wash_phase: 'IDLE' }))), '/pond/d1/wash')
  await screen.findByRole('heading', { name: 'ล้างกรอง' })
  const row = screen.getByText('รอบถัดไป').closest('.kv') as HTMLElement
  expect(within(row).getByText('–')).toBeInTheDocument()
  expect(screen.queryByText('หยุดอยู่')).toBeNull()
  expect(screen.queryByText(phrase('ระหว่างหยุด บอร์ดไม่ล้างกรองตามรอบ จนกว่าจะกดเริ่มรอบอีกครั้ง'))).toBeNull()
  expect(screen.getByText(/^ค่าเก่า · \d\d:\d\d/)).toBeInTheDocument()
})

const expectClockIcon = (sword: Element | null) => {
  expect(sword?.querySelector('svg circle[cx="12"][cy="12"][r="10"]'), 'clock circle').not.toBeNull()
  expect(sword?.querySelector('svg path[d="M12 8V12L14.5 14.5"]'), 'clock hands').not.toBeNull()
}

test('every ค่าเก่า word carries the clock icon (detail and pond gauges)', async () => {
  const first = renderApp(tb(withCfg(oldSnap())), '/pond/d1/cooling')
  await screen.findByRole('heading', { name: 'ชิลเลอร์' })
  const words = (await screen.findAllByText('ค่าเก่า')).filter((e) => e.closest('.sword'))
  expect(words.length).toBeGreaterThan(0)
  for (const w of words) expectClockIcon(w.closest('.sword'))
  first.unmount()

  renderApp(tb(withCfg(oldSnap())), '/pond/d1')
  const gaugeWords = (await screen.findAllByText('ค่าเก่า')).filter((e) => e.closest('.sword'))
  expect(gaugeWords.length).toBeGreaterThanOrEqual(2)
  for (const w of gaugeWords) expectClockIcon(w.closest('.sword'))
})
