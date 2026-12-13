import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { axe } from 'vitest-axe'
import type { TbAlarm } from '@/tb/client'
import { createFakeTb } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { lockedSnapshot, offlineSnapshot, okSnapshot } from '@/test/snapshots'

let NOW = Date.now()
beforeEach(() => {
  NOW = Date.now()
})
const POND = { id: 'p1', name: 'fishpump-000001', label: 'บ่อ ก' }

function history() {
  const points = Array.from({ length: 720 }, (_, i) => ({ ts: NOW - (719 - i) * 2 * 60_000, value: 26 + Math.sin(i / 60) / 2 }))
  return { p1: { pt100_temp_c: points } }
}

function alarm(n: number): TbAlarm {
  return {
    id: `a${n}`, type: `rule_${n}`, severity: 'MAJOR', acknowledged: false, startTs: NOW - n * 60_000, name: `เรื่องที่ ${n}`,
    ruleId: n, deviceId: 'p1', signal: 'pt100_temp_c', value: 29, status: 'ACTIVE', clearTs: null,
  }
}

function pond(alarms: TbAlarm[] = []) {
  return createFakeTb({ ponds: [POND], snapshots: { p1: okSnapshot(NOW) }, histories: history(), alarms: { p1: alarms } })
}

const desk = { layout: 'desk' as const }

test('desk: the four Kpi widgets, the chart, other devices, recent alerts and settings in use', async () => {
  renderApp(pond(), '/pond/p1', desk)
  expect(await screen.findByRole('button', { name: 'อุณหภูมิน้ำ' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ค่า pH' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ไฟฟ้าตอนนี้' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ปั๊มน้ำ' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'ตั้งเวลา' })).toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'อุณหภูมิน้ำ 24 ชม.' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /เปิดหน้ากราฟ อ่านค่าทีละช่วง/ })).toBeInTheDocument()
  const others = screen.getByRole('group', { name: 'อุปกรณ์อื่น' })
  for (const t of ['ชิลเลอร์', 'ล้างกรอง', 'กันเดินแห้ง']) expect(within(others).getByText(t)).toBeInTheDocument()
  expect(screen.getByText('บอร์ดคุมเอง', { exact: false })).toBeInTheDocument()
  expect(screen.getByRole('grid', { name: /แจ้งเตือนล่าสุด/ })).toBeInTheDocument()
  const used = screen.getByRole('group', { name: 'ค่าที่บ่อนี้ใช้อยู่' })
  for (const t of ['ช่วงอุณหภูมิ', 'ช่วง pH', 'รอบปั๊ม', 'ล้างกรอง', 'กันเดินแห้ง']) expect(within(used).getByText(t)).toBeInTheDocument()
  expect(within(used).getByText('24–28 °C')).toBeInTheDocument()
  expect(within(used).getByRole('button', { name: 'ตั้งค่า' })).toBeInTheDocument()
})

test('desk: a widget opens its page in a Drawer over the overview; closing goes back to /pond/p1', async () => {
  const { router } = renderApp(pond(), '/pond/p1', desk)
  await userEvent.click(await screen.findByRole('button', { name: 'ไฟฟ้าตอนนี้' }))
  const drawer = await screen.findByRole('dialog', { name: 'ไฟฟ้า' })
  expect(drawer).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/pond/p1/power')
  // the overview is still there behind the Drawer
  expect(screen.getByRole('group', { name: 'อุปกรณ์อื่น' })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('desk: the pump widget goes to /pond/p1/pump, its link to the timer settings', async () => {
  const { router } = renderApp(pond(), '/pond/p1', desk)
  await userEvent.click(await screen.findByRole('button', { name: 'ปั๊มน้ำ' }))
  expect(router.state.location.pathname).toBe('/pond/p1/pump')
  expect(await screen.findByRole('dialog', { name: 'ปั๊มน้ำ' })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
  await userEvent.click(screen.getByRole('button', { name: 'ตั้งเวลา' }))
  expect(router.state.location.pathname).toBe('/settings/p1/pump')
})

test('desk: a deep link to /pond/p1/cooling opens the overview with the Drawer open', async () => {
  const { router } = renderApp(pond(), '/pond/p1/cooling', desk)
  expect(await screen.findByRole('dialog')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/pond/p1/cooling')
  expect(screen.getByRole('group', { name: 'อุปกรณ์อื่น' })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1'))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('phone: a child route still replaces the overview', async () => {
  renderApp(pond(), '/pond/p1/power')
  expect(await screen.findByRole('heading', { name: 'ไฟฟ้า' })).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'อุปกรณ์อื่น' })).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('narrow: Kpi two per row (6 columns); desk has 12', async () => {
  const narrow = renderApp(pond(), '/pond/p1', { layout: 'narrow' })
  await screen.findByRole('group', { name: 'อุปกรณ์อื่น' })
  expect(narrow.container.querySelector('.bento')).toHaveAttribute('data-cols', '6')
  narrow.unmount()
  const wide = renderApp(pond(), '/pond/p1', desk)
  await screen.findByRole('group', { name: 'อุปกรณ์อื่น' })
  expect(wide.container.querySelector('.bento')).toHaveAttribute('data-cols', '12')
})

test('desk: recent alerts shows at most 5 rows and ดูทั้งหมด goes to /alerts', async () => {
  const { router } = renderApp(pond([1, 2, 3, 4, 5, 6, 7].map(alarm)), '/pond/p1', desk)
  const table = await screen.findByRole('grid', { name: /แจ้งเตือนล่าสุด/ })
  await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(6)) // header + 5
  expect(within(table).queryByText('เรื่องที่ 6')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /ดูทั้งหมด/ }))
  expect(router.state.location.pathname).toBe('/alerts')
})

test('desk: the bad hero keeps its ดู button on the danger look (no primary hover, no surface fill)', async () => {
  const tb = createFakeTb({ ponds: [POND], snapshots: { p1: okSnapshot(NOW, { pt100_temp_c: 31.2 }) }, histories: history(), alarms: { p1: [{ ...alarm(9), severity: 'CRITICAL', name: 'น้ำร้อนเกิน' }] } })
  renderApp(tb, '/pond/p1', desk)
  expect(await screen.findByText(phrase('ต้องแก้ตอนนี้: น้ำร้อนเกิน'))).toBeInTheDocument()
  const css = readFileSync('src/styles/f/status.css', 'utf8')
  // a hero's button is a small primary: on a computer `.f.fd .btnsm.btnp` (4 classes) and `.f .btnp:hover` would win
  // over a 3-class `.f .status .go`, so the hero rules carry the button's own classes too
  expect(css).toMatch(/\.f \.status\.bad \.go\.btnp\b/)
  expect(css).toMatch(/\.f \.status\.bad \.go\.btnp:hover/)
  expect(css).toMatch(/\.f \.status\.warn \.go\.btnp\b/)
  expect(css).not.toMatch(/!important/)
})

test('desk: a locked pump shows the warn-free danger hero and the page has one primary', async () => {
  const tb = createFakeTb({ ponds: [POND], snapshots: { p1: lockedSnapshot(NOW) }, histories: history() })
  const { container } = renderApp(tb, '/pond/p1', desk)
  expect(await screen.findByRole('button', { name: 'ดู' })).toBeInTheDocument()
  expect(container.querySelectorAll('.btnp')).toHaveLength(1)
})

test.each(['light', 'dark'] as const)('desk: pond overview has no axe violations (%s)', async (theme) => {
  const { container } = renderApp(pond([1, 2, 3].map(alarm)), '/pond/p1', { layout: 'desk', theme })
  await screen.findByRole('grid', { name: /แจ้งเตือนล่าสุด/ })
  await waitFor(() => expect(container.querySelector('.lc .lc-plot')).not.toBeNull())
  expect(await axe(container)).toHaveNoViolations()
})

test('recent alerts are this pond\'s own: a same-named pond with 30+ newer cleared alarms neither mixes in nor pushes them out', async () => {
  const cleared = (id: string, dev: string, n: number): TbAlarm => ({
    ...alarm(n), id, deviceId: dev, status: 'CLEARED', name: `${dev} เรื่อง ${n}`, startTs: NOW - 3_600_000 * n, clearTs: NOW - 3_600_000 * n + 60_000,
  })
  const tb = createFakeTb({
    ponds: [POND, { id: 'p2', name: 'fishpump-000002', label: 'บ่อ ก' }],
    snapshots: { p1: okSnapshot(NOW), p2: okSnapshot(NOW) },
    histories: history(),
  })
  tb.clearedAlarmList.p1 = [cleared('c1', 'p1', 50)]
  tb.clearedAlarmList.p2 = Array.from({ length: 35 }, (_, i) => cleared(`o${i}`, 'p2', i + 1))
  renderApp(tb, '/pond/p1', desk)
  const table = await screen.findByRole('grid', { name: /แจ้งเตือนล่าสุด/ })
  expect(await within(table).findByText(/p1 เรื่อง 50/)).toBeInTheDocument()
  expect(within(table).queryByText(/p2 เรื่อง/)).toBeNull()
})

test('narrow: the account button is in the TopBar; desk has it in the menu footer too', async () => {
  const narrow = renderApp(pond(), '/pond/p1', { layout: 'narrow' })
  await screen.findByRole('group', { name: 'อุปกรณ์อื่น' })
  expect(screen.getAllByRole('button', { name: /สมชาย/ })).toHaveLength(1)
  narrow.unmount()
  renderApp(pond(), '/pond/p1', desk)
  await screen.findByRole('group', { name: 'อุปกรณ์อื่น' })
  expect(screen.getAllByRole('button', { name: /สมชาย/ })).toHaveLength(2)
})

describe('desk power Kpi follows the partial rule', () => {
  const widget = () => screen.getByRole('button', { name: 'ไฟฟ้าตอนนี้' }).closest('.wg') as HTMLElement

  test('a meter that does not answer: the one that does, said so, level warn', async () => {
    const s = okSnapshot(NOW, { pump_power_w: 182, pump_meter_fault: true })
    // real firmware: the power key keeps its old value and the fault key is newer
    s.telemetry.pump_power_w.ts = NOW - 60_000
    s.telemetry.pump_meter_fault.ts = NOW - 1000
    renderApp(createFakeTb({ ponds: [POND], snapshots: { p1: s }, histories: history() }), '/pond/p1', desk)
    await screen.findByRole('button', { name: 'ไฟฟ้าตอนนี้' })
    expect(within(widget()).getByText('620')).toBeInTheDocument()
    expect(within(widget()).getByText(phrase('รวมเฉพาะที่วัดได้'))).toBeInTheDocument()
    expect(widget().querySelector('.kpi.warn')).not.toBeNull()
  })

  test('both meters broken: –, level off', async () => {
    const s = okSnapshot(NOW, { pump_power_w: null, chiller_power_w: null, pump_meter_fault: true, chiller_meter_fault: true })
    renderApp(createFakeTb({ ponds: [POND], snapshots: { p1: s }, histories: history() }), '/pond/p1', desk)
    await screen.findByRole('button', { name: 'ไฟฟ้าตอนนี้' })
    expect(widget().querySelector('.kpi.off')).not.toBeNull()
    expect(within(widget()).getByText('มิเตอร์ไม่ตอบ')).toBeInTheDocument()
  })

  test('both answer: the full total, level ok, no partial words', async () => {
    renderApp(pond(), '/pond/p1', desk)
    await screen.findByRole('button', { name: 'ไฟฟ้าตอนนี้' })
    expect(within(widget()).getByText('800')).toBeInTheDocument()
    expect(widget().querySelector('.kpi.ok')).not.toBeNull()
    expect(within(widget()).queryByText(/เฉพาะที่วัดได้/)).toBeNull()
  })
})

test('desk: each other-device row opens its page, the wash row reads the countdown, the chiller row its ring', async () => {
  const snap = okSnapshot(NOW)
  snap.telemetry.cooling_duty_pct = { ts: NOW - 1000, value: 50 }
  snap.telemetry.wash_running = { ts: NOW - 1000, value: true }
  snap.telemetry.wash_phase = { ts: NOW - 1000, value: 'OFF' }
  snap.telemetry.wash_countdown_sec = { ts: NOW - 1000, value: 9600 }
  const { router } = renderApp(createFakeTb({ ponds: [POND], snapshots: { p1: snap }, histories: history(), alarms: { p1: [] } }), '/pond/p1', desk)
  const others = await screen.findByRole('group', { name: 'อุปกรณ์อื่น' })
  expect(within(others).getByRole('img', { name: 'แรงทำความเย็น 50%' })).toBeInTheDocument()
  expect(within(others).getByRole('img', { name: /^ล้างรอบถัดไปในอีก/ })).toHaveTextContent('2:39')
  await userEvent.click(within(others).getByRole('button', { name: /ล้างกรอง/ }))
  expect(router.state.location.pathname).toBe('/pond/p1/wash')
})

test('desk: เครื่องทำงานช่วงนี้ adds up how long each machine ran from the history', async () => {
  const h = history()
  const on = (_key: string, value: unknown) => [{ ts: NOW - 5 * 3_600_000, value }, { ts: NOW - 3 * 3_600_000, value: false }].map((p, i) => (i === 0 ? { ...p, value } : p))
  const tb = createFakeTb({
    ponds: [POND], snapshots: { p1: okSnapshot(NOW) }, alarms: { p1: [] },
    histories: { p1: { ...h.p1, relay1_on: on('', true), cooling_on: on('', true), wash_phase: [] } },
  })
  renderApp(tb, '/pond/p1', desk)
  const runs = await screen.findByRole('group', { name: 'เครื่องทำงานช่วงนี้' })
  await waitFor(() => expect(within(runs).getAllByText('2 ชม.')).toHaveLength(2)) // pump and chiller: 5 h ago to 3 h ago
  expect(within(runs).getByText('0 ครั้ง')).toBeInTheDocument()
})

test('desk: the top bar has the crumbs, the avatar and a search that finds this pond\'s pages and goes there', async () => {
  const { router } = renderApp(pond(), '/pond/p1', desk)
  await screen.findByRole('group', { name: 'อุปกรณ์อื่น' })
  const crumb = screen.getByRole('navigation', { name: 'ทางเดิน' })
  expect(within(crumb).getByText('ภาพรวม')).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('button', { name: /บัญชีของฉัน/ })).toBeInTheDocument()
  await userEvent.type(screen.getByRole('searchbox', { name: 'ค้นหา' }), 'ไฟ')
  await userEvent.click(within(await screen.findByRole('list', { name: 'ผลค้นหา' })).getByRole('button', { name: /ไฟฟ้า/ }))
  expect(router.state.location.pathname).toBe('/pond/p1/power')
})

test('desk: a search that finds nothing says so', async () => {
  renderApp(pond(), '/pond/p1', desk)
  await screen.findByRole('group', { name: 'อุปกรณ์อื่น' })
  await userEvent.type(screen.getByRole('searchbox', { name: 'ค้นหา' }), 'zzzz')
  expect(await screen.findByText(/^ไม่พบ/)).toBeInTheDocument()
})

test('desk: the page header offers ช่วงปกติ and the menu calls the first tab ภาพรวม', async () => {
  const { router } = renderApp(pond(), '/pond/p1', desk)
  await userEvent.click(await screen.findByRole('button', { name: 'ช่วงปกติ' }))
  expect(router.state.location.pathname).toBe('/settings/p1/safe')
})

describe('desk gauge Kpi in danger and healthy', () => {
  const widget = (name: string) => screen.getByRole('button', { name }).closest('.wg') as HTMLElement

  test('high temperature turns the widget alarm + red icon/dial and splits สูงเกิน from ช่วงปกติ 24–28°', async () => {
    const tb = createFakeTb({
      ponds: [POND],
      snapshots: { p1: okSnapshot(NOW, { pt100_temp_c: 31.2 }) },
      histories: history(),
      alarms: { p1: [{ ...alarm(9), severity: 'CRITICAL', name: 'น้ำร้อนเกิน' }] },
    })
    renderApp(tb, '/pond/p1', desk)
    await screen.findByRole('button', { name: 'อุณหภูมิน้ำ' })
    const w = widget('อุณหภูมิน้ำ')
    expect(w).toHaveClass('alarm')
    expect(w.querySelector('.wh svg')).toHaveClass('t-bad')
    expect(w.querySelector('.kpi.bad')).not.toBeNull()
    expect(w.querySelector('.kst')).toHaveTextContent('สูงเกิน')
    expect(w.querySelector('.kcap')).toHaveTextContent('ช่วงปกติ 24–28°')
    expect(w.querySelector<SVGPathElement>('.kdial .gf')?.style.stroke).toBe('var(--tone-bad)')
    expect(widget('ค่า pH').querySelector('.kcap')).toHaveTextContent('ช่วงปกติ 7.0–8.2')
  })

  test('low temperature reads ต่ำเกิน with ช่วงปกติ 24–28° on its own line', async () => {
    const tb = createFakeTb({
      ponds: [POND],
      snapshots: { p1: okSnapshot(NOW, { pt100_temp_c: 22.1 }) },
      histories: history(),
    })
    renderApp(tb, '/pond/p1', desk)
    await screen.findByRole('button', { name: 'อุณหภูมิน้ำ' })
    const w = widget('อุณหภูมิน้ำ')
    expect(w).toHaveClass('alarm')
    expect(w.querySelector('.kst')).toHaveTextContent('ต่ำเกิน')
    expect(w.querySelector('.kcap')).toHaveTextContent('ช่วงปกติ 24–28°')
  })

  test('stale or offline gauge Kpi shows ค่าเก่า with the clock icon', async () => {
    const s = okSnapshot(NOW)
    s.server.active = { ts: NOW, value: false }
    renderApp(createFakeTb({ ponds: [POND], snapshots: { p1: s }, histories: history() }), '/pond/p1', desk)
    await screen.findByRole('button', { name: 'อุณหภูมิน้ำ' })
    for (const title of ['อุณหภูมิน้ำ', 'ค่า pH']) {
      const sword = widget(title).querySelector('.kst .sword.off')!
      expect(sword).toHaveTextContent('ค่าเก่า')
      expect(sword.querySelector('svg circle[cx="12"][cy="12"][r="10"]')).not.toBeNull()
      expect(sword.querySelector('svg path[d="M12 8V12L14.5 14.5"]')).not.toBeNull()
    }
  })
})

test('desk: clicking the round pump button when running opens StopSheet dialog and sends stop RPC', async () => {
  const tb = pond()
  renderApp(tb, '/pond/p1', desk)
  const btn = await screen.findByRole('button', { name: 'ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด' })
  expect(btn).toHaveClass('pbtn', 'on')
  expect(btn).toHaveAttribute('aria-pressed', 'true')
  const wg = btn.closest('.wg') as HTMLElement
  expect(within(wg).getByText('กันเดินแห้ง')).toBeInTheDocument()
  expect(within(wg).getByText('เฝ้าอยู่')).toBeInTheDocument()
  await userEvent.click(btn)
  const sheet = await screen.findByRole('dialog', { name: 'หยุดปั๊มนานเท่าไร' })
  await userEvent.click(within(sheet).getByRole('radio', { name: /^30 นาที/ }))
  expect(tb.rpcCalls).toEqual([{ deviceId: 'p1', method: 'pump.control', params: { system: 'water', action: 'stop', resume_after_min: 30 } }])
})

test('desk: clicking the round pump button when stopped starts pump job and opens Pump Drawer on working step', async () => {
  const tb = createFakeTb({
    ponds: [POND],
    snapshots: { p1: okSnapshot(NOW, { relay1_on: false, pump_phase: 'IDLE', flow_on: false }) },
    histories: history(),
  })
  const { router } = renderApp(tb, '/pond/p1', desk)
  const btn = await screen.findByRole('button', { name: 'ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด' })
  expect(btn).toHaveClass('pbtn', 'off')
  expect(btn).toHaveAttribute('aria-pressed', 'false')
  await userEvent.click(btn)
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1/working/start'))
  const drawer = await screen.findByRole('dialog', { name: 'ปั๊มน้ำ' })
  expect(within(drawer).getByRole('heading', { name: 'กำลังเปิดปั๊มน้ำ' })).toBeInTheDocument()
  expect(tb.rpcCalls.map((c) => c.method)).toEqual(['pump.start'])
})

test('desk: clicking the round pump button when locked opens the Pump Drawer', async () => {
  const tb = createFakeTb({ ponds: [POND], snapshots: { p1: lockedSnapshot(NOW) }, histories: history() })
  const { router } = renderApp(tb, '/pond/p1', desk)
  const btn = await screen.findByRole('button', { name: 'ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก' })
  expect(btn).toHaveClass('pbtn', 'locked')
  expect(btn).toBeEnabled()
  await userEvent.click(btn)
  await waitFor(() => expect(router.state.location.pathname).toBe('/pond/p1/pump'))
  expect(await screen.findByRole('dialog', { name: 'ปั๊มน้ำ' })).toBeInTheDocument()
  expect(tb.rpcCalls).toHaveLength(0)
})

test('desk: offline board disables the round pump button on desktop and shows why', async () => {
  const tb = createFakeTb({ ponds: [POND], snapshots: { p1: offlineSnapshot(NOW) }, histories: history() })
  renderApp(tb, '/pond/p1', desk)
  const btn = await screen.findByRole('button', { name: 'ปั๊มน้ำ สั่งไม่ได้ตอนนี้' })
  expect(btn).toHaveClass('pbtn', 'dead')
  expect(btn).toBeDisabled()
  expect(screen.getByText(phrase('บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'))).toBeInTheDocument()
  await userEvent.click(btn)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(tb.rpcCalls).toHaveLength(0)
})
