import { readFileSync } from 'node:fs'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { Bucket } from '@/tb/client'
import { createFakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { offlineSnapshot, okSnapshot } from '@/test/snapshots'

const NOW = Date.now()
const POND = { id: 'p1', name: 'fishpump-000001', label: 'บ่อ ก' }

/** 5-minute buckets over the last 24 h, `base` plus a small wave, min and max a little either side */
function series(base: number, spread = 0.3) {
  const start = NOW - 24 * 3_600_000
  const at = (f: (i: number) => number): Bucket[] => Array.from({ length: 288 }, (_, i) => ({ ts: start + i * 300_000, value: f(i) }))
  return { AVG: at(() => base), MIN: at((i) => base - (i === 10 ? spread : 0)), MAX: at((i) => base + (i === 20 ? spread : 0)) }
}

function pond(extra: Record<string, unknown> = {}, buckets: Record<string, unknown> = { pt100_temp_c: series(26), water_ph: series(7.6, 0.2) }) {
  const tb = createFakeTb({ ponds: [POND], snapshots: { p1: okSnapshot(NOW, extra) } })
  tb.buckets = { p1: buckets } as typeof tb.buckets
  return tb
}

test('temp: value, range and the 24 h stats', async () => {
  renderApp(pond(), '/pond/p1/water/temp')
  const now = await screen.findByRole('group', { name: 'ตอนนี้' })
  expect(within(now).getByText('26.4')).toBeInTheDocument()
  expect(within(now).getByText('°C')).toBeInTheDocument()
  expect(within(now).getByText('ปกติ')).toBeInTheDocument()
  expect(within(now).getByText(/24–28/)).toBeInTheDocument()
  // the bar under the value: where 26.4 sits between the ends of the dial, ends named under it
  const fill = now.querySelector('.wtrack i') as HTMLElement
  const [lo, hi] = [...now.querySelectorAll('.wends span')].map((e) => parseFloat(e.textContent ?? ''))
  expect(parseFloat(fill.style.width)).toBeCloseTo(((26.4 - lo) / (hi - lo)) * 100, -1)
  const day = await screen.findByRole('region', { name: '24 ชม. ที่ผ่านมา' })
  await waitFor(() => expect(within(day).getByText('25.7')).toBeInTheDocument()) // min 26 - 0.3
  expect(within(day).getByText('26.0')).toBeInTheDocument() // avg
  expect(within(day).getByText('26.3')).toBeInTheDocument() // max
  expect(within(day).getByText('ต่ำสุด')).toBeInTheDocument()
  expect(within(day).getByText('เฉลี่ย')).toBeInTheDocument()
  expect(within(day).getByText('สูงสุด')).toBeInTheDocument()
})

test('ph out of range: the Note says why and current value turns bad', async () => {
  renderApp(pond({ water_ph: 8.6 }), '/pond/p1/water/ph')
  const now = await screen.findByRole('group', { name: 'ตอนนี้' })
  expect(within(now).getByText('8.6')).toHaveClass('pbigv', 'bad')
  expect(within(now).getByText(phrase(/^ค่า pH สูงกว่าปกติ · 8\.6 · ช่วงปกติ 7\.0–8\.2$/))).toBeInTheDocument()
})

test('danger 24 h stats mark only out-of-range numbers as bad; normal and old values stay unmarked', async () => {
  const css = readFileSync('src/styles/f/pond.css', 'utf8')
  expect(css).toMatch(/\.f \.wbig \.pbigv\.bad,\s*\.f \.wsum dd\.bad\s*\{\s*color:\s*var\(--bad\)/)

  // max 31.2 (> 28), min 25.0 (in 24–28), avg 27.5 (in 24–28)
  const start = NOW - 24 * 3_600_000
  const at = (f: (i: number) => number): Bucket[] => Array.from({ length: 12 }, (_, i) => ({ ts: start + i * 300_000, value: f(i) }))
  const buckets = {
    pt100_temp_c: {
      AVG: at(() => 27.5),
      MIN: at((i) => (i === 5 ? 25.0 : 27.0)),
      MAX: at((i) => (i === 10 ? 31.2 : 28.0)),
    },
  }
  const r = renderApp(pond({ pt100_temp_c: 31.2 }, buckets), '/pond/p1/water/temp')
  const nowCard = await screen.findByRole('group', { name: 'ตอนนี้' })
  expect(nowCard.querySelector('.wbig .pbigv')).toHaveClass('bad')
  const day = await screen.findByRole('region', { name: '24 ชม. ที่ผ่านมา' })
  await waitFor(() => expect(within(day).getByText('31.2')).toBeInTheDocument())
  expect(within(day).getByText('25.0')).not.toHaveClass('bad')
  expect(within(day).getByText('27.5')).not.toHaveClass('bad')
  expect(within(day).getByText('31.2')).toHaveClass('bad')
  r.unmount()

  // normal value is not bad
  const r2 = renderApp(pond({ pt100_temp_c: 26.4 }), '/pond/p1/water/temp')
  const okCard = await screen.findByRole('group', { name: 'ตอนนี้' })
  expect(okCard.querySelector('.wbig .pbigv')).not.toHaveClass('bad')
  r2.unmount()

  // old/offline out-of-range value is not bad
  const offSnap = offlineSnapshot(NOW)
  offSnap.telemetry.pt100_temp_c = { ts: NOW - 120_000, value: 31.2 }
  const tb = createFakeTb({ ponds: [POND], snapshots: { p1: offSnap } })
  tb.buckets = { p1: {} } as typeof tb.buckets
  renderApp(tb, '/pond/p1/water/temp')
  const oldCard = await screen.findByRole('group', { name: 'ตอนนี้' })
  expect(oldCard.querySelector('.wbig .pbigv')).not.toHaveClass('bad')
})

test('broken sensor: — and เซนเซอร์ไม่ส่งค่า', async () => {
  renderApp(pond({ water_ph: null, water_sensor_fault: true }, {}), '/pond/p1/water/ph')
  const now = await screen.findByRole('group', { name: 'ตอนนี้' })
  expect(within(now).getByText('—')).toBeInTheDocument()
  expect(within(now).getByText('เซนเซอร์ไม่ส่งค่า')).toBeInTheDocument()
})

test('broken sensor, as the board really sends it: the old pH stays on ThingsBoard but is not shown', async () => {
  const tb = pond({ water_ph: 7.6, water_sensor_fault: true }, {})
  tb.snapshots.p1.telemetry.water_ph.ts = NOW - 60_000
  tb.snapshots.p1.telemetry.water_sensor_fault.ts = NOW - 1000
  renderApp(tb, '/pond/p1/water/ph')
  const now = await screen.findByRole('group', { name: 'ตอนนี้' })
  expect(within(now).getByText('—')).toBeInTheDocument()
  expect(within(now).getByText('เซนเซอร์ไม่ส่งค่า')).toBeInTheDocument()
  expect(within(now).queryByText('7.6')).toBeNull()
})

test('graph link carries k and r', async () => {
  const { router } = renderApp(pond(), '/pond/p1/water/ph')
  await userEvent.click(await screen.findByRole('button', { name: /ดูกราฟ 7 วัน \/ 30 วัน/ }))
  expect(router.state.location.pathname + router.state.location.search).toBe('/graph?k=ph&r=7d')
})

test('the temp page links the graph with k=temp', async () => {
  const { router } = renderApp(pond(), '/pond/p1/water/temp')
  await userEvent.click(await screen.findByRole('button', { name: /ดูกราฟ 7 วัน/ }))
  expect(router.state.location.search).toBe('?k=temp&r=7d')
})

test('the rule row goes to /settings/:id/safe', async () => {
  const { router } = renderApp(pond(), '/pond/p1/water/temp')
  await userEvent.click(await screen.findByRole('button', { name: /ช่วงปกติและการแจ้งเตือน/ }))
  expect(router.state.location.pathname).toBe('/settings/p1/safe')
})

test('history fails: the chart card says โหลดข้อมูลไม่สำเร็จ with ลองใหม่, the live card still shows', async () => {
  const tb = pond()
  const real = tb.aggHistory
  tb.aggHistory = async () => { throw new Error('boom') }
  renderApp(tb, '/pond/p1/water/temp')
  const day = await screen.findByRole('region', { name: '24 ชม. ที่ผ่านมา' })
  expect(await within(day).findByText('โหลดข้อมูลไม่สำเร็จ')).toBeInTheDocument()
  expect(within(screen.getByRole('group', { name: 'ตอนนี้' })).getByText('26.4')).toBeInTheDocument()
  tb.aggHistory = real
  await userEvent.click(within(day).getByRole('button', { name: 'ลองใหม่' }))
  await waitFor(() => expect(within(day).queryByText('โหลดข้อมูลไม่สำเร็จ')).toBeNull())
  expect(await within(day).findByText('ต่ำสุด')).toBeInTheDocument()
})

describe('live link states on the phone', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'onLine')
  })

  test('phone offline: the strip says so and the page still shows', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    renderApp(pond(), '/pond/p1/water/temp', { layout: 'phone' })
    await screen.findByRole('group', { name: 'ตอนนี้' })
    expect(document.querySelector('.strip.off')).toHaveTextContent('มือถือไม่มีอินเทอร์เน็ต')
  })

  test('the first read fails: โหลดข้อมูลไม่สำเร็จ with ลองใหม่, no false "ไม่มีข้อมูล"', async () => {
    const tb = createFakeTb({ ponds: [POND] })
    tb.snapshot = async () => { throw new Error('boom') }
    renderApp(tb, '/pond/p1/water/ph', { layout: 'phone' })
    expect(await screen.findByText('โหลดข้อมูลไม่สำเร็จ')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ลองใหม่' })).toBeInTheDocument()
    expect(screen.queryByText('ไม่มีข้อมูล')).toBeNull()
  })
})

test('the rule row names the delay from the rule', async () => {
  const tb = pond()
  tb.snapshots.p1.client.alarm_rules = { ts: NOW, value: [{ id: 1, name: 'pH', signal: 'water_ph', condition: 'outside', lo: 7, hi: 8.2, enabled: true, severity: 'MAJOR', delay_sec: 300 }] }
  renderApp(tb, '/pond/p1/water/ph')
  expect(await screen.findByText(/แจ้งเมื่อออกนอกช่วงนาน 5 นาที/)).toBeInTheDocument()
})

test('a board that went away: ค่าเก่า and ค่าล่าสุด', async () => {
  const tb = createFakeTb({ ponds: [POND], snapshots: { p1: offlineSnapshot(NOW) } })
  tb.buckets = { p1: {} } as typeof tb.buckets
  renderApp(tb, '/pond/p1/water/temp')
  const now = await screen.findByRole('group', { name: 'ตอนนี้' })
  expect(within(now).getByText('ค่าเก่า')).toBeInTheDocument()
  expect(within(now).getByText(/^ค่าล่าสุด \d\d:\d\d น\.$/)).toBeInTheDocument()
})

test('phone: a page of its own with a back arrow', async () => {
  const { router } = renderApp(pond(), '/pond/p1/water/temp', { layout: 'phone' })
  await screen.findByRole('group', { name: 'ตอนนี้' })
  expect(screen.getByRole('heading', { name: 'อุณหภูมิน้ำ' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /กลับ/ }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
})

test.each(['narrow', 'desk'] as const)('%s: a Drawer named by the title; closing returns to the pond', async (layout) => {
  const { router } = renderApp(pond(), '/pond/p1/water/ph', { layout })
  expect(await screen.findByRole('dialog', { name: 'ค่า pH' })).toBeInTheDocument()
  await screen.findByRole('group', { name: 'ตอนนี้' })
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
})

test('a wrong kind goes back to the pond page', async () => {
  const { router } = renderApp(pond(), '/pond/p1/water/salt')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
})

test.each(['light', 'dark'] as const)('no axe violations (%s)', async (theme) => {
  const { container } = renderApp(pond({ water_ph: 8.6 }), '/pond/p1/water/ph', { theme })
  const day = await screen.findByRole('region', { name: '24 ชม. ที่ผ่านมา' })
  await within(day).findByText('ต่ำสุด')
  expect(await axe(container)).toHaveNoViolations()
})
