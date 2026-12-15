import type { RpcResult } from '@/tb/client'
import { AuthLostError } from '@/tb/http'
import { advanceBaseline, beginGapCheck, endGapCheck, getJob, jobKey, resetJobs, runJob, settleFlow, watchJob } from './jobs'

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

test('advanceBaseline updates baseline monotonically during sending without going backwards', async () => {
  let resolve: (r: RpcResult) => void = () => {}
  const { rpc } = rpcLog(async (m) => (m === 'alarms.ack' ? new Promise<RpcResult>((r) => (resolve = r)) : { ok: true, reply: { active: [{ rule_id: 65001, dry_run: true }] } }))
  const key = jobKey('d1', 'unlock')
  runJob(rpc, 'd1', 'unlock', () => 10)
  await flush()
  const j = getJob(key)!
  expect(j.phase).toBe('sending')
  advanceBaseline(key, j.id, 50)
  expect(getJob(key)?.baseline).toBe(50)
  advanceBaseline(key, j.id, 25)
  expect(getJob(key)?.baseline).toBe(50)
  resolve(OK)
  await flush()
  expect(getJob(key)?.baseline).toBe(50)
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

test('the give-up timer fails a start only while a page of the pond watches', async () => {
  vi.useFakeTimers()
  try {
    const { rpc } = rpcLog()
    const stop = watchJob(jobKey('d1', 'start'))
    runJob(rpc, 'd1', 'start', 0, 60_000)
    await vi.advanceTimersByTimeAsync(0)
    expect(getJob(jobKey('d1', 'start'))?.phase).toBe('waiting_flow')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(getJob(jobKey('d1', 'start'))?.phase).toBe('failed')
    stop()
  } finally {
    vi.useRealTimers()
  }
})

test('with nobody watching the timer leaves the job waiting, with a gap; a gap job that times out while watched ends unknown', async () => {
  vi.useFakeTimers()
  try {
    const { rpc } = rpcLog()
    const key = jobKey('d1', 'start')
    runJob(rpc, 'd1', 'start', 0, 60_000)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(getJob(key)).toMatchObject({ phase: 'waiting_flow', gap: true })
    const stop = watchJob(key)
    settleFlow(key, 'timeout')
    const j = getJob(key)
    expect(j).toMatchObject({ phase: 'unknown', error: null })
    expect(j?.steps.some((s) => s.state === 'failed')).toBe(false)
    expect(j?.steps.find((s) => s.id === 'flow')?.state).toBe('todo')
    stop()
  } finally {
    vi.useRealTimers()
  }
})

test('a gap check that saw nothing ends unknown past the limit, and within it waits for the rest of the limit counted from the tap', async () => {
  vi.useFakeTimers()
  try {
    const { rpc } = rpcLog()
    const key = jobKey('d1', 'start')
    runJob(rpc, 'd1', 'start', 0, 60_000)
    await vi.advanceTimersByTimeAsync(20_000)
    const stop = watchJob(key)
    beginGapCheck(key, getJob(key)!.id)
    // the old timer is gone while the check runs
    await vi.advanceTimersByTimeAsync(45_000)
    expect(getJob(key)).toMatchObject({ phase: 'waiting_flow', checking: true })
    endGapCheck(key, getJob(key)!.id, { outcome: 'waiting', sawOn: true })
    expect(getJob(key)).toMatchObject({ phase: 'unknown', sawOn: true })
    stop()

    runJob(rpc, 'd1', 'start', 0, 60_000)
    await vi.advanceTimersByTimeAsync(20_000)
    const again = watchJob(key)
    beginGapCheck(key, getJob(key)!.id)
    endGapCheck(key, getJob(key)!.id, { outcome: 'waiting', sawOn: false })
    // watched again, it waits for the rest of the limit counted from the tap; the gap stays, so the end is unknown
    expect(getJob(key)).toMatchObject({ phase: 'waiting_flow', gap: true, checking: false })
    await vi.advanceTimersByTimeAsync(39_000)
    expect(getJob(key)?.phase).toBe('waiting_flow')
    await vi.advanceTimersByTimeAsync(2_000)
    expect(getJob(key)).toMatchObject({ phase: 'unknown', error: null })
    again()
  } finally {
    vi.useRealTimers()
  }
})

test('a gap check that found an end settles the job with it', async () => {
  const { rpc } = rpcLog()
  const key = jobKey('d1', 'start')
  runJob(rpc, 'd1', 'start', 0)
  await flush()
  beginGapCheck(key, getJob(key)!.id)
  endGapCheck(key, getJob(key)!.id, { outcome: 'flowing', sawOn: true })
  expect(getJob(key)).toMatchObject({ phase: 'done', sawOn: true })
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
