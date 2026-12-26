import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { useAckAll, useAlerts } from './useAlerts'
import { DetailFrame, PageFrame } from '@/app/frames'
import { SessionProvider } from '@/app/session'
import { ShellProvider } from '@/app/shells/ShellContext'
import { HISTORY_DAYS, HISTORY_PAGE_SIZE } from '@/domain/alerts'
import type { TbAlarm } from '@/tb/client'
import { TbProvider } from '@/tb/context'
import { CUSTOMER, createFakeTb, makeSnapshot, type FakeTb } from '@/test/fakeTb'
import { setViewportWidth } from '@/test/setup'
import { Inspector } from '@/ui/Inspector'

const NOW = Date.now()
const alarm = (id: string, ruleId: number | null, extra: Partial<TbAlarm> = {}): TbAlarm => ({
  id,
  type: ruleId ? `rule_${ruleId}` : 'other',
  severity: 'MAJOR',
  acknowledged: false,
  startTs: NOW - 10_000,
  name: `เตือน ${id}`,
  ruleId,
  deviceId: 'd1',
  signal: 'water_ph',
  value: 8.6,
  status: 'ACTIVE',
  clearTs: null,
  shopAck: null,
  ...extra,
})

function wrap(tb: FakeTb) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } })
  return ({ children }: { children: ReactNode }) => (
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <TbProvider client={tb}>
          <SessionProvider>{children}</SessionProvider>
        </TbProvider>
      </QueryClientProvider>
    </MemoryRouter>
  )
}

test('useAlerts queries 90-day cleared history, paginates in 30-row batches, and exposes ruleMeta', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot({
        telemetry: { pt100_temp_c: 26.5, water_ph: 7.5 },
        server: { active: true, rule_meta: { '1000': { by: 'shop', name: 'ร้านปลาสวย', at: NOW } } },
      }, NOW),
    },
  })
  tb.clearedAlarmList = {
    d1: Array.from({ length: 45 }, (_, i) =>
      alarm(`c-${i}`, 1, { status: 'CLEARED', acknowledged: true, startTs: NOW - (i + 1) * 86_400_000, clearTs: NOW - i * 86_400_000 }),
    ),
  }
  const calls: number[] = []
  const origCleared = tb.clearedAlarms
  tb.clearedAlarms = async (id, sinceTs) => {
    calls.push(sinceTs)
    return origCleared(id, sinceTs)
  }

  const { result } = renderHook(() => useAlerts(), { wrapper: wrap(tb) })
  await waitFor(() => {
    expect(result.current.loading).toBe(false)
    expect(result.current.clearedLoading).toBe(false)
    expect(calls.length).toBeGreaterThan(0)
  })

  expect(HISTORY_DAYS).toBe(90)
  expect(HISTORY_PAGE_SIZE).toBe(30)
  expect(calls[0]).toBeLessThanOrEqual(NOW - 89 * 86_400_000)
  expect(result.current.history).toHaveLength(30)
  expect(result.current.hasMore).toBe(true)

  act(() => result.current.showMore())
  expect(result.current.history).toHaveLength(45)
  expect(result.current.hasMore).toBe(false)

  await waitFor(() => expect(result.current.ruleMeta.d1?.['1000']?.name).toBe('ร้านปลาสวย'))
})

test('useAckAll acks eligible unacked alarms sequentially once, skips dry-run, and reports partial failures', async () => {
  const dry = alarm('a-dry', 65001, { severity: 'CRITICAL', name: 'ปั๊มเดินแห้ง' })
  const a1 = alarm('a-1', 13, { name: 'น้ำอุ่น' })
  const a2 = alarm('a-2', 14, { name: 'ไฟตก' })
  const a3 = alarm('a-3', 15, { acknowledged: true, name: 'รับแล้ว' })
  const tb = createFakeTb({ user: CUSTOMER, alarms: { d1: [dry, a1, a2, a3] } })

  const { result } = renderHook(() => useAckAll(), { wrapper: wrap(tb) })
  await act(async () => {
    const res = await result.current.ackAll([dry, a1, a2, a3])
    expect(res).toEqual({ total: 2, acked: 2, failed: [] })
  })
  expect(tb.acked).toEqual(['a-1', 'a-2'])
  expect(tb.rpcCalls.map((c) => c.params)).toEqual([{ id: 13 }, { id: 14 }])

  // stops/tracks error without resending already-acked items cleanly
  tb.acked = []
  tb.rpcCalls = []
  let callN = 0
  tb.onRpc('alarms.ack', () => {
    callN += 1
    if (callN === 2) return { ok: false, error: 'offline', reply: null }
    return { ok: true, reply: { ok: true } }
  })
  await act(async () => {
    const res = await result.current.ackAll([a1, a2])
    expect(res.total).toBe(2)
    expect(res.acked).toBe(1)
    expect(res.failed).toHaveLength(1)
    expect(res.failed[0].alarm.id).toBe('a-2')
  })
  expect(tb.acked).toEqual(['a-1'])
})

test('DetailFrame inside Inspector on desktop omits AppShell (no nested nav or duplicate header)', () => {
  setViewportWidth(1280)
  const router = createMemoryRouter([{
    path: '/',
    element: (
      <ShellProvider kind="customer" tabs={[{ to: '/alerts', icon: 'bell', label: 'แจ้งเตือน' }]}>
        <PageFrame title="แจ้งเตือน">
          <div>ตาราง</div>
          <Inspector title="รายละเอียด" onClose={() => {}}>
            <DetailFrame title="น้ำอุ่น">
              <p>เนื้อหาในตัวตรวจ</p>
            </DetailFrame>
          </Inspector>
        </PageFrame>
      </ShellProvider>
    ),
  }])
  const { container } = render(<RouterProvider router={router} />)
  expect(screen.getByText('เนื้อหาในตัวตรวจ')).toBeInTheDocument()
  // Only one top navigation/header from PageFrame, never a second shell inside the inspector aside
  expect(container.querySelectorAll('.insp .tbar')).toHaveLength(0)
  expect(container.querySelectorAll('.insp .bnav')).toHaveLength(0)
  expect(container.querySelectorAll('header')).toHaveLength(1)
})
