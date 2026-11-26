import type { RpcResult } from '@/tb/client'
import { AuthLostError } from '@/tb/http'
import { getJob, jobKey, resetJobs, runJob, settleFlow } from './jobs'

const OK: RpcResult = { ok: true, reply: { ok: true } }
const flush = () => new Promise((r) => setTimeout(r, 0))

function rpcLog(answer: (m: string) => Promise<RpcResult> = async () => OK) {
  const calls: string[] = []
  const rpc = (m: string) => {
    calls.push(m)
    return answer(m)
  }
  return { calls, rpc }
}

test('a tap while the command is being sent is ignored', async () => {
  let resolve: (r: RpcResult) => void = () => {}
  const { calls, rpc } = rpcLog(() => new Promise((r) => (resolve = r)))
  runJob(rpc, 'd1', 'start', 0)
  runJob(rpc, 'd1', 'start', 0)
  expect(calls).toEqual(['pump.start'])
  resolve(OK)
  await flush()
})

test('a new tap after the board accepted the last one starts a new job', async () => {
  const { calls, rpc } = rpcLog()
  runJob(rpc, 'd1', 'start', 0)
  await flush()
  expect(getJob(jobKey('d1', 'start'))?.phase).toBe('waiting_flow')
  runJob(rpc, 'd1', 'start', 5)
  await flush()
  expect(calls).toEqual(['pump.start', 'pump.start'])
  expect(getJob(jobKey('d1', 'start'))?.baseline).toBe(5)
})

test('a thrown rpc fails the step instead of hanging, and the next tap sends again', async () => {
  let first = true
  const { calls, rpc } = rpcLog(async () => {
    if (first) {
      first = false
      throw new AuthLostError()
    }
    return OK
  })
  runJob(rpc, 'd1', 'start', 0)
  await flush()
  const j = getJob(jobKey('d1', 'start'))!
  expect(j.phase).toBe('failed')
  expect(j.steps.find((s) => s.id === 'start')?.state).toBe('failed')
  runJob(rpc, 'd1', 'start', 0)
  await flush()
  expect(calls).toEqual(['pump.start', 'pump.start'])
})

test('the give-up timer runs in the store even with no screen open', async () => {
  vi.useFakeTimers()
  try {
    const { rpc } = rpcLog()
    runJob(rpc, 'd1', 'start', 0, 60_000)
    await vi.advanceTimersByTimeAsync(0)
    expect(getJob(jobKey('d1', 'start'))?.phase).toBe('waiting_flow')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(getJob(jobKey('d1', 'start'))?.phase).toBe('failed')
  } finally {
    vi.useRealTimers()
  }
})

test('an old job timer does not settle a newer job', async () => {
  vi.useFakeTimers()
  try {
    const { rpc } = rpcLog()
    runJob(rpc, 'd1', 'start', 0, 60_000)
    await vi.advanceTimersByTimeAsync(30_000)
    runJob(rpc, 'd1', 'start', 1, 60_000)
    await vi.advanceTimersByTimeAsync(31_000)
    expect(getJob(jobKey('d1', 'start'))?.phase).toBe('waiting_flow')
  } finally {
    vi.useRealTimers()
  }
})

test('resetJobs forgets every job', async () => {
  const { rpc } = rpcLog()
  runJob(rpc, 'd1', 'start', 0)
  await flush()
  resetJobs()
  expect(getJob(jobKey('d1', 'start'))).toBeUndefined()
})

test('a start that rests on schedule ends done with the rested note, not failed', async () => {
  runJob(rpcLog().rpc, 'd1', 'start', 0)
  await flush()
  expect(getJob('d1/start')?.phase).toBe('waiting_flow')
  settleFlow('d1/start', 'rested_no_flow')
  const j = getJob('d1/start')
  expect(j?.phase).toBe('done')
  expect(j?.note).toBe('rested_no_flow')
  expect(j?.error).toBeNull()
})
