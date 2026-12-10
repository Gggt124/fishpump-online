import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { vi } from 'vitest'
import type { Role } from '@/domain/permissions'
import type { RpcResult } from '@/tb/client'
import { AuthLostError } from '@/tb/http'
import { TbProvider } from '@/tb/context'
import { createFakeTb } from '@/test/fakeTb'
import { useShopSave } from './useShopSave'

let role: Role | null = 'owner'
vi.mock('@/app/session', () => ({ useSession: () => ({ role }) }))

const PARAMS = { pump: { enabled: true, prime_sec: 30, dry_trip_sec: 20, retry_wait_min: 10, retry_backoff: true, max_retries: 3 } }
const METHOD = 'protection.set'

function setup() {
  const tb = createFakeTb()
  const wrapper = ({ children }: { children: ReactNode }) => <TbProvider client={tb}>{children}</TbProvider>
  return { tb, ...renderHook(() => useShopSave('d1'), { wrapper }) }
}

beforeEach(() => {
  role = 'owner'
})

test('useShopSave sends once per press through the shop path', async () => {
  const { tb, result } = setup()
  let resolve: (r: RpcResult) => void = () => {}
  tb.onShop(METHOD, () => new Promise<RpcResult>((r) => (resolve = r)))
  let a!: Promise<RpcResult>
  let b!: Promise<RpcResult>
  act(() => {
    a = result.current.save(METHOD, PARAMS)
    b = result.current.save(METHOD, PARAMS)
  })
  expect(a).toBe(b)
  expect(result.current.busy).toBe(true)
  await act(async () => resolve({ ok: true, reply: { ok: true } }))
  expect((await a).ok).toBe(true)
  expect(tb.shopCalls).toEqual([{ deviceId: 'd1', method: METHOD, params: PARAMS }])
  expect(tb.rpcCalls).toEqual([])
  expect(result.current).toMatchObject({ busy: false, done: true, error: null })
})

test('useShopSave never sends for a customer', async () => {
  role = 'customer'
  const { tb, result } = setup()
  let r!: RpcResult
  await act(async () => {
    r = await result.current.save(METHOD, PARAMS)
  })
  expect(r).toEqual({ ok: false, error: 'not_allowed', reply: null })
  expect(tb.shopCalls).toEqual([])
  expect(tb.rpcCalls).toEqual([])
  expect(result.current.error).toMatch(/^ยังไม่ได้บันทึก /)
})

test('a technician may send', async () => {
  role = 'technician'
  const { tb, result } = setup()
  await act(async () => {
    await result.current.save(METHOD, PARAMS)
  })
  expect(tb.shopCalls).toHaveLength(1)
})

test('a refusal says not saved with the reason', async () => {
  const { tb, result } = setup()
  tb.onShop(METHOD, { ok: false, error: 'hardware_safety', reply: null })
  await act(async () => {
    await result.current.save(METHOD, PARAMS)
  })
  expect(result.current.error).toBe('ยังไม่ได้บันทึก พักคอมเพรสเซอร์สั้นเกินไป บอร์ดไม่รับ')
  expect(result.current.done).toBe(false)
})

test('unknown_result is shown as not known, not as not saved', async () => {
  const { tb, result } = setup()
  tb.onShop(METHOD, { ok: false, error: 'unknown_result', reply: null })
  await act(async () => {
    await result.current.save(METHOD, PARAMS)
  })
  expect(result.current.error).toBe('ยังไม่รู้ผลจากบอร์ด ตรวจค่าในบอร์ดก่อนสั่งใหม่')
  expect(tb.shopCalls).toHaveLength(1)
})

test('a request that throws is reported as no connection', async () => {
  const { tb, result } = setup()
  tb.applyViaShop = async () => {
    throw new Error('boom')
  }
  await act(async () => {
    await result.current.save(METHOD, PARAMS)
  })
  expect(result.current.error).toMatch(/^ยังไม่ได้บันทึก ติดต่อเซิร์ฟเวอร์ไม่ได้/)
})

test('an auth loss while waiting for the result is shown as not known, not as not saved', async () => {
  const { tb, result } = setup()
  tb.applyViaShop = async () => {
    throw new AuthLostError()
  }
  await act(async () => {
    await result.current.save(METHOD, PARAMS)
  })
  expect(result.current.error).toBe('ยังไม่รู้ผลจากบอร์ด ตรวจค่าในบอร์ดก่อนสั่งใหม่')
})

test('no_reply from the rule chain is shown as not known, not as not saved', async () => {
  const { tb, result } = setup()
  tb.onShop(METHOD, { ok: false, error: 'no_reply', reply: null })
  await act(async () => {
    const r = await result.current.save(METHOD, PARAMS)
    expect(r).toMatchObject({ error: 'no_reply' })
  })
  expect(result.current.error).toBe('ยังไม่รู้ผลจากบอร์ด ตรวจค่าในบอร์ดก่อนสั่งใหม่')
})
