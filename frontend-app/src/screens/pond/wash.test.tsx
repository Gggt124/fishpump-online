import { vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import type { RpcResult } from '@/tb/client'
import { startOfToday } from '@/domain/today'
import { beginWait, finishWait, OUTCOME_MAX_AGE_MS, WAIT_MS } from '@/pond/commandWait'
import { createFakeTb, makeSnapshot } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { offlineSnapshot, okSnapshot } from '@/test/snapshots'
import { setViewportWidth } from '@/test/setup'

const NOW = Date.now()
const CFG = { wash_on: 180, wash_off: 14400, wash_start_phase: 'off', wash_auto_start: true }

/** the board's wash keys over the healthy snapshot; waiting for the next round by default */
function withWash(tel: Record<string, unknown> = {}, cfg: Record<string, unknown> | null = CFG) {
  const s = okSnapshot(NOW, { wash_running: true, wash_phase: 'OFF', wash_countdown_sec: 6300, ...tel })
  if (cfg) s.client.cfg_pump = { ts: NOW, value: cfg }
  return s
}
const washing = (extra: Record<string, unknown> = {}) => withWash({ wash_running: true, wash_phase: 'ON', wash_countdown_sec: 160, ...extra })
const stopped = (extra: Record<string, unknown> = {}, cfg: Record<string, unknown> | null = CFG) =>
  withWash({ wash_running: false, wash_phase: 'IDLE', wash_countdown_sec: 0, ...extra }, cfg)

function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

const page = (tb: ReturnType<typeof createFakeTb>, opts: Parameters<typeof renderApp>[2] = {}) => renderApp(tb, '/pond/d1/wash', opts)
const BUSY = 'กำลังส่งไปที่บอร์ด…'
const stopBtn = () => screen.findByRole('button', { name: 'หยุดรอบล้างกรอง' })
const startBtn = () => screen.findByRole('button', { name: 'เริ่มรอบล้างกรอง' })
const report = (tb: ReturnType<typeof createFakeTb>, tel: Record<string, unknown>, ts = NOW + 1000) => act(() => tb.push('d1', makeSnapshot({ telemetry: tel }, ts)))

describe('the three states', () => {
  test('washing: the time left in the ring, the line says when it stops, the stop button', async () => {
    page(createFakeTb({ snapshots: { d1: washing() } }))
    expect(await screen.findByRole('heading', { name: 'ล้างกรอง' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /เวลาล้างที่เหลือ 2:\d\d นาที/ })).toBeInTheDocument()
    expect(screen.getByText('กำลังล้าง')).toBeInTheDocument()
    expect(screen.getByText(phrase('หยุดเองเมื่อครบ 3 นาที แล้วเว้น 4 ชั่วโมง'))).toBeInTheDocument()
    await stopBtn()
    expect(screen.queryByRole('button', { name: 'เริ่มรอบล้างกรอง' })).toBeNull()
  })

  test('waiting: the countdown in the ring, the cycle line, the stop button', async () => {
    page(createFakeTb({ snapshots: { d1: withWash() } }))
    expect(await screen.findByRole('img', { name: /ถึงรอบถัดไป 1 ชม\. \d+ นาที/ })).toBeInTheDocument()
    expect(screen.getByText('รอรอบถัดไป')).toBeInTheDocument()
    expect(screen.getByText(phrase('ล้างครั้งละ 3 นาที ทุก 4 ชั่วโมง'))).toBeInTheDocument()
    await stopBtn()
  })

  test('stopped: an empty ring, the start button with its line, and the note', async () => {
    page(createFakeTb({ snapshots: { d1: stopped() } }))
    expect(await screen.findByText('หยุดรอบไว้')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /ไม่ได้ล้างตามรอบ/ })).toBeInTheDocument()
    expect(screen.getByText(phrase('ไม่ได้ล้างตามรอบตอนนี้'))).toBeInTheDocument()
    await startBtn()
    expect(screen.getByText(phrase('เริ่มด้วยการเว้น 4 ชั่วโมง แล้วค่อยล้าง'))).toBeInTheDocument()
    expect(screen.getByText(phrase('ระหว่างหยุด บอร์ดไม่ล้างกรองตามรอบ จนกว่าจะกดเริ่มรอบอีกครั้ง'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'หยุดรอบล้างกรอง' })).toBeNull()
  })

  test('start phase on: the start line says washing first', async () => {
    page(createFakeTb({ snapshots: { d1: stopped({}, { ...CFG, wash_start_phase: 'on' }) } }))
    expect(await screen.findByText(phrase('เริ่มด้วยการล้างทันที 3 นาที แล้วเว้น 4 ชั่วโมง'))).toBeInTheDocument()
  })

  test('auto start on: the power-back line shows; off: it does not', async () => {
    const { unmount } = page(createFakeTb({ snapshots: { d1: stopped() } }))
    expect(await screen.findByText(phrase('ถ้าไฟดับแล้วกลับมา บอร์ดเริ่มรอบเอง'))).toBeInTheDocument()
    unmount()
    page(createFakeTb({ snapshots: { d1: stopped({}, { ...CFG, wash_auto_start: false }) } }))
    await startBtn()
    expect(screen.queryByText(phrase('ถ้าไฟดับแล้วกลับมา บอร์ดเริ่มรอบเอง'))).toBeNull()
  })

  test('stopped with no cfg: no start line is guessed, the button still works', async () => {
    page(createFakeTb({ snapshots: { d1: stopped({}, null) } }))
    await startBtn()
    expect(screen.queryByText(/เริ่มด้วยการ/)).toBeNull()
  })

  test('unknown (old firmware): ไม่ทราบ with StatusWord off, no buttons, no crash', async () => {
    const s = okSnapshot(NOW)
    delete s.telemetry.wash_running
    const { container } = page(createFakeTb({ snapshots: { d1: s } }))
    expect(await screen.findByRole('heading', { name: 'ล้างกรอง' })).toBeInTheDocument()
    const word = screen.getByText('ไม่ทราบ')
    expect(word.closest('[class*="sw"]')).not.toBeNull()
    expect(word.closest('[class*="sw"]')!.className).toMatch(/off/)
    expect(screen.queryByRole('button', { name: /รอบล้างกรอง/ })).toBeNull()
    expect(container.querySelector('.rvl b')).toHaveTextContent('–')
  })

  test('running with no phase is unknown too, not washing', async () => {
    page(createFakeTb({ snapshots: { d1: withWash({ wash_phase: undefined }) } }))
    expect(await screen.findByText('ไม่ทราบ')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /รอบล้างกรอง/ })).toBeNull()
  })
})

describe('the ring never shows a fill it cannot prove', () => {
  const offset = (c: HTMLElement) => Number(c.querySelector<SVGCircleElement>('.rfl')!.style.strokeDashoffset)
  test('washing: against the wash time', async () => {
    // half of an hour-long wash left (the seconds that pass during the test move it by a hair)
    const { container } = page(createFakeTb({ snapshots: { d1: withWash({ wash_phase: 'ON', wash_countdown_sec: 1800 }, { ...CFG, wash_on: 3600 }) } }))
    await stopBtn()
    expect(offset(container)).toBeCloseTo(320.4 * 0.5, -1)
    expect(container.querySelector('.prng')).toHaveClass('wash')
  })
  test('waiting: against the rest time', async () => {
    const { container } = page(createFakeTb({ snapshots: { d1: withWash({ wash_countdown_sec: 7200 }) } }))
    await stopBtn()
    expect(offset(container)).toBeCloseTo(320.4 * 0.5, 0)
  })
  test('no cfg: a full neutral ring, the number carries it', async () => {
    const { container } = page(createFakeTb({ snapshots: { d1: withWash({}, null) } }))
    await stopBtn()
    expect(offset(container)).toBe(0)
    expect(container.querySelector('.prng')).not.toHaveClass('wash')
    expect(container.querySelector('.rvl b')).toHaveTextContent(/^1:\d\d$/)
    // the lines that need the cfg are not made up
    expect(screen.queryByText(phrase(/^ล้างครั้งละ .+ ทุก /))).toBeNull()
  })
  test('stopped: an empty ring', async () => {
    const { container } = page(createFakeTb({ snapshots: { d1: stopped() } }))
    await startBtn()
    expect(offset(container)).toBeCloseTo(320.4, 0)
    expect(container.querySelector('.rvl b')).toHaveTextContent('–')
  })
})

describe('commands (the page follows the board, not the request)', () => {
  test('waiting: หยุดรอบล้างกรอง sends one pump.control wash stop; it stays busy and unchanged until the board reports, then toasts', async () => {
    const tb = createFakeTb({ snapshots: { d1: withWash() } })
    const d = deferred()
    tb.onRpc('pump.control', () => d.promise)
    page(tb)
    await userEvent.click(await stopBtn())
    expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'pump.control', params: { system: 'wash', action: 'stop' } }])
    expect(await screen.findByText(BUSY)).toBeInTheDocument()
    await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
    // ok is not the report: still waiting for the next round, still busy, no Toast
    expect(screen.getByText(BUSY)).toBeInTheDocument()
    expect(screen.getByText('รอรอบถัดไป')).toBeInTheDocument()
    expect(screen.queryByText(phrase('หยุดรอบล้างกรองแล้ว'))).toBeNull()
    report(tb, { wash_running: false, wash_phase: 'IDLE', wash_countdown_sec: 0 })
    expect(await screen.findByText(phrase('หยุดรอบล้างกรองแล้ว'))).toBeInTheDocument()
    expect(screen.queryByText(BUSY)).toBeNull()
    expect(await startBtn()).toBeEnabled()
    expect(tb.rpcCalls).toHaveLength(1)
  })

  test('stopped: เริ่มรอบล้างกรอง sends action start once; the Toast waits for the report', async () => {
    const tb = createFakeTb({ snapshots: { d1: stopped() } })
    page(tb)
    await userEvent.click(await startBtn())
    expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'pump.control', params: { system: 'wash', action: 'start' } }])
    await screen.findByText(BUSY)
    expect(screen.queryByText(phrase('เริ่มรอบล้างกรองแล้ว'))).toBeNull()
    report(tb, { wash_running: true, wash_phase: 'OFF', wash_countdown_sec: 14400 })
    expect(await screen.findByText(phrase('เริ่มรอบล้างกรองแล้ว'))).toBeInTheDocument()
    await stopBtn()
    expect(tb.rpcCalls).toHaveLength(1)
  })

  test('double tap sends one command', async () => {
    const tb = createFakeTb({ snapshots: { d1: withWash() } })
    const d = deferred()
    tb.onRpc('pump.control', () => d.promise)
    page(tb)
    await userEvent.dblClick(await stopBtn())
    expect(tb.rpcCalls).toHaveLength(1)
    await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
    // and a tap after the ok, before the report, sends nothing either
    await userEvent.click(screen.getByText(BUSY))
    expect(tb.rpcCalls).toHaveLength(1)
  })

  test('the board never reports: after the wait it says so and the button comes back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const tb = createFakeTb({ snapshots: { d1: withWash() } })
      page(tb)
      await userEvent.click(await stopBtn())
      await screen.findByText(BUSY)
      await act(async () => { await vi.advanceTimersByTimeAsync(WAIT_MS + 500) })
      expect(await screen.findByText(phrase('บอร์ดยังไม่ยืนยัน ลองดูอีกครั้ง'))).toBeInTheDocument()
      expect(screen.queryByText(BUSY)).toBeNull()
      expect(screen.queryByText(phrase('หยุดรอบล้างกรองแล้ว'))).toBeNull()
      expect(await stopBtn()).toBeEnabled()
    } finally {
      vi.useRealTimers()
    }
  })

  test('board drops offline while stop is out: busy settles, no toast says it stopped', async () => {
    const tb = createFakeTb({ snapshots: { d1: withWash() } })
    const d = deferred()
    tb.onRpc('pump.control', () => d.promise)
    page(tb)
    await userEvent.click(await stopBtn())
    await screen.findByText(BUSY)
    act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, NOW + 1000)))
    await act(async () => d.resolve({ ok: false, error: 'board_offline', reply: null }))
    await waitFor(() => expect(screen.queryByText(BUSY)).toBeNull())
    expect(screen.queryByText(phrase('หยุดรอบล้างกรองแล้ว'))).toBeNull()
    expect(screen.getByText(phrase('บอร์ดออฟไลน์ สั่งไม่ได้ตอนนี้ บอร์ดยังล้างตามรอบเอง'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /รอบล้างกรอง/ })).toBeNull()
  })

  test('the board goes offline after its ok: the wait ends and nothing is claimed', async () => {
    const tb = createFakeTb({ snapshots: { d1: withWash() } })
    page(tb)
    await userEvent.click(await stopBtn())
    await screen.findByText(BUSY)
    await waitFor(() => expect(tb.rpcCalls).toHaveLength(1))
    act(() => tb.push('d1', makeSnapshot({ server: { active: false } }, NOW + 1000)))
    await waitFor(() => expect(screen.queryByText(BUSY)).toBeNull())
    expect(screen.queryByText(phrase('หยุดรอบล้างกรองแล้ว'))).toBeNull()
  })

  test('desk to phone mid-wait: still busy, no second command, and exactly one Toast after the report', async () => {
    const tb = createFakeTb({ snapshots: { d1: withWash() } })
    page(tb, { layout: 'desk' })
    await userEvent.click(await stopBtn())
    await screen.findByText(BUSY)
    await act(async () => setViewportWidth(390))
    await screen.findByRole('button', { name: 'กลับ' })
    expect(screen.getByText(BUSY)).toBeInTheDocument()
    expect(tb.rpcCalls).toHaveLength(1)
    report(tb, { wash_running: false, wash_phase: 'IDLE', wash_countdown_sec: 0 })
    await waitFor(() => expect(screen.queryByText(BUSY)).toBeNull())
    expect(await screen.findAllByText(phrase('หยุดรอบล้างกรองแล้ว'))).toHaveLength(1)
    expect(tb.rpcCalls).toHaveLength(1)
  })

  test('an outcome nobody showed for over two minutes is dropped, not toasted later', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      beginWait('d1/wash', 'stop')
      finishWait('d1/wash', 'timeout')
      vi.setSystemTime(Date.now() + OUTCOME_MAX_AGE_MS + 5000)
      page(createFakeTb({ snapshots: { d1: withWash() } }))
      await stopBtn()
      expect(screen.queryByText(phrase('บอร์ดยังไม่ยืนยัน ลองดูอีกครั้ง'))).toBeNull()
      expect(screen.queryByText(phrase('หยุดรอบล้างกรองแล้ว'))).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  test('a refused command says why in a Toast and the page is unchanged', async () => {
    const tb = createFakeTb({ snapshots: { d1: withWash() } })
    tb.onRpc('pump.control', { ok: false, error: 'mode_change_failed', reply: null })
    page(tb)
    await userEvent.click(await stopBtn())
    expect(await screen.findByText(phrase('บอร์ดทำคำสั่งนี้ไม่สำเร็จ ลองใหม่ ถ้ายังไม่ได้ให้โทรหาร้าน'))).toBeInTheDocument()
    expect(screen.queryByText(BUSY)).toBeNull()
    expect(screen.getByText('รอรอบถัดไป')).toBeInTheDocument()
  })

  test('a timeout says the board did not answer', async () => {
    const tb = createFakeTb({ snapshots: { d1: stopped() } })
    tb.onRpc('pump.control', { ok: false, error: 'no_reply', reply: null })
    page(tb)
    await userEvent.click(await startBtn())
    expect(await screen.findByText(phrase('บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง'))).toBeInTheDocument()
    expect(screen.queryByText(phrase('เริ่มรอบล้างกรองแล้ว'))).toBeNull()
  })
})

describe('offline', () => {
  test('offline: no buttons and the offline Note, the state is ไม่ทราบ', async () => {
    page(createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } }))
    expect(await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งไม่ได้ตอนนี้ บอร์ดยังล้างตามรอบเอง'))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /รอบล้างกรอง/ })).toBeNull()
    expect(screen.getByText('ไม่ทราบ')).toBeInTheDocument()
  })
})

describe('the cycle and today', () => {
  test('รอบล้าง rows read the cfg and the board; the schedule row is below them', async () => {
    page(createFakeTb({ snapshots: { d1: withWash() } }))
    const cycle = await screen.findByRole('region', { name: 'รอบล้าง' })
    const row = (label: string) => within(cycle).getByText(label).closest('.kv') as HTMLElement
    expect(row('ล้างครั้งละ')).toHaveTextContent('3 นาที')
    expect(row('เว้นระหว่างรอบ')).toHaveTextContent('4 ชั่วโมง')
    expect(row('เริ่มรอบด้วย')).toHaveTextContent('เว้นก่อน')
    expect(row('เริ่มรอบเองเมื่อไฟกลับมา')).toHaveTextContent('เปิด')
    expect(row('รอบถัดไป')).toHaveTextContent(/น\. · อีก 1 ชม\. \d+ นาที/)
    expect(screen.getByRole('button', { name: /ตั้งเวลาล้างกรอง/ })).toBeInTheDocument()
  })

  test('stopped: the next round says it is stopped; with no cfg the rows are –', async () => {
    page(createFakeTb({ snapshots: { d1: stopped({}, null) } }))
    const cycle = await screen.findByRole('region', { name: 'รอบล้าง' })
    expect(within(cycle).getByText('รอบถัดไป').closest('.kv')).toHaveTextContent('หยุดอยู่')
    expect(within(cycle).getByText('ล้างครั้งละ').closest('.kv')).toHaveTextContent('–')
    expect(within(cycle).getByText('เริ่มรอบด้วย').closest('.kv')).toHaveTextContent('–')
  })

  test('วันนี้: a round after a rest says ตามรอบ; a start and a stop say what and when, never why', async () => {
    const t0 = startOfToday(NOW)
    const at = (m: number) => t0 + m * 60_000
    const tb = createFakeTb({
      snapshots: { d1: withWash() },
      histories: { d1: {
        wash_running: [{ ts: at(1), value: true }, { ts: at(2), value: true }, { ts: at(4), value: false }, { ts: at(5), value: true }],
        wash_phase: [{ ts: at(1), value: 'OFF' }, { ts: at(2) - 1000, value: 'OFF' }, { ts: at(2), value: 'ON' }, { ts: at(4), value: 'IDLE' }, { ts: at(5), value: 'OFF' }],
      } },
    })
    page(tb)
    const today = await screen.findByRole('region', { name: 'วันนี้' })
    await waitFor(() => expect(within(today).getAllByRole('listitem').length).toBe(3))
    const items = within(today).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('เริ่มรอบล้างกรอง')
    expect(items[1]).toHaveTextContent('หยุดรอบล้างกรอง')
    expect(items[2]).toHaveTextContent('ล้างกรอง')
    expect(items[2]).toHaveTextContent('ล้างกรอง 3 นาที')
    expect(items[2]).toHaveTextContent('ตามรอบ')
    expect(items[0]).not.toHaveTextContent('ตามรอบ')
    expect(items[1]).not.toHaveTextContent('สั่ง')
  })

  test('วันนี้: nothing yet says so', async () => {
    page(createFakeTb({ snapshots: { d1: withWash() } }))
    expect(await screen.findByText(phrase('วันนี้ยังไม่มีการล้างกรอง'))).toBeInTheDocument()
  })
})

describe('layouts', () => {
  test('phone: a page of its own with a back arrow', async () => {
    page(createFakeTb({ snapshots: { d1: withWash() } }))
    expect(await screen.findByRole('heading', { name: 'ล้างกรอง' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test.each(['narrow', 'desk'] as const)('%s: the Drawer named ล้างกรอง; closing goes back to /pond/d1', async (layout) => {
    const { router } = page(createFakeTb({ snapshots: { d1: withWash() } }), { layout })
    const drawer = await screen.findByRole('dialog', { name: 'ล้างกรอง' })
    expect(await within(drawer).findByRole('button', { name: 'หยุดรอบล้างกรอง' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d1'))
    expect(screen.queryByRole('dialog', { name: 'ล้างกรอง' })).toBeNull()
  })
})

describe('the pond page tiles read the board the same way', () => {
  test('the card says หยุด and แตะเพื่อเริ่มรอบ when the cycle is stopped', async () => {
    renderApp(createFakeTb({ snapshots: { d1: stopped() } }), '/pond/d1')
    expect(await screen.findByText('แตะเพื่อเริ่มรอบ')).toBeInTheDocument()
  })
})

test.each(['light', 'dark'] as const)('wash page has no axe violations (%s)', async (theme) => {
  const { container } = page(createFakeTb({ snapshots: { d1: withWash() } }), { theme })
  await stopBtn()
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('stopped wash page has no axe violations (%s)', async (theme) => {
  const { container } = page(createFakeTb({ snapshots: { d1: stopped() } }), { theme })
  await startBtn()
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('washing page has no axe violations (%s)', async (theme) => {
  const { container } = page(createFakeTb({ snapshots: { d1: washing() } }), { theme })
  await stopBtn()
  expect(await axe(container)).toHaveNoViolations()
})

test.each(['light', 'dark'] as const)('offline wash page has no axe violations (%s)', async (theme) => {
  const { container } = page(createFakeTb({ snapshots: { d1: offlineSnapshot(NOW) } }), { theme })
  await screen.findByText(phrase('บอร์ดออฟไลน์ สั่งไม่ได้ตอนนี้ บอร์ดยังล้างตามรอบเอง'))
  expect(await axe(container)).toHaveNoViolations()
})
