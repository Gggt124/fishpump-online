import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { RpcResult } from '@/tb/client'
import { TbProvider } from '@/tb/context'
import { createFakeTb } from '@/test/fakeTb'
import { useBoardSave } from './useBoardSave'

function setup() {
  const tb = createFakeTb()
  const wrapper = ({ children }: { children: ReactNode }) => <TbProvider client={tb}>{children}</TbProvider>
  const hook = renderHook(() => useBoardSave('d1'), { wrapper })
  return { tb, ...hook }
}

function deferred() {
  let resolve: (r: RpcResult) => void = () => {}
  const promise = new Promise<RpcResult>((r) => (resolve = r))
  return { promise, resolve }
}

test('a double tap sends one rpc and both calls get the same answer', async () => {
  const { tb, result } = setup()
  const d = deferred()
  tb.onRpc('pump.config.set', () => d.promise)
  let a!: Promise<RpcResult>
  let b!: Promise<RpcResult>
  act(() => {
    a = result.current.save('pump.config.set', { x: 1 })
    b = result.current.save('pump.config.set', { x: 1 })
  })
  expect(a).toBe(b)
  expect(result.current.busy).toBe(true)
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  expect(await a).toEqual({ ok: true, reply: { ok: true } })
  expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'pump.config.set', params: { x: 1 } }])
  expect(result.current).toMatchObject({ busy: false, done: true, error: null })
})

test('a refused save says not saved with the reason, and never resends', async () => {
  const { tb, result } = setup()
  tb.onRpc('pump.config.set', { ok: false, error: 'duration_out_of_range', reply: null })
  await act(async () => {
    await result.current.save('pump.config.set', {})
  })
  expect(result.current.error).toBe('ยังไม่ได้บันทึก เวลาต้องอยู่ระหว่าง 5 วินาทีถึง 24 ชั่วโมง')
  expect(result.current).toMatchObject({ busy: false, done: false })
  await new Promise((r) => setTimeout(r, 50))
  expect(tb.rpcCalls).toHaveLength(1)
})

test('a new save clears the old error', async () => {
  const { tb, result } = setup()
  tb.onRpc('pump.config.set', { ok: false, error: 'no_reply', reply: null })
  await act(async () => {
    await result.current.save('pump.config.set', {})
  })
  expect(result.current.error).toMatch(/^ยังไม่ได้บันทึก /)
  const d = deferred()
  tb.onRpc('pump.config.set', () => d.promise)
  act(() => {
    void result.current.save('pump.config.set', {})
  })
  expect(result.current.error).toBeNull()
  await act(async () => d.resolve({ ok: true, reply: { ok: true } }))
  await waitFor(() => expect(result.current.done).toBe(true))
  expect(tb.rpcCalls).toHaveLength(2)
})

test('a request that throws is reported as no connection', async () => {
  const { tb, result } = setup()
  tb.rpc = async () => {
    throw new Error('boom')
  }
  await act(async () => {
    await result.current.save('pump.config.set', {})
  })
  expect(result.current.error).toBe('ยังไม่ได้บันทึก ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตของมือถือ แล้วลองอีกครั้ง')
})
