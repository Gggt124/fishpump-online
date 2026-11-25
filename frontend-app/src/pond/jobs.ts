// Start and unlock run as a "job" the waiting screen (board ข10) watches. The job
// is started by the tap itself (never by a screen effect), so a page that mounts
// twice cannot send a command twice.
import { useSyncExternalStore } from 'react'
import { explainError } from '@/domain/errors'
import type { RpcResult } from '@/tb/client'
import { findDryRunAlarmId } from './commands'

export type JobKind = 'start' | 'unlock'
export type StepId = 'ack' | 'start' | 'flow'
export type StepState = 'todo' | 'now' | 'done' | 'failed'

export interface Job {
  key: string
  deviceId: string
  kind: JobKind
  steps: Array<{ id: StepId; state: StepState }>
  phase: 'sending' | 'waiting_flow' | 'done' | 'failed'
  error: string | null
  /** newest flow / dry-run value time before the job (see baselineOf) */
  baseline: number
  /** when the board accepted pump.start (phone clock), for the give-up timer */
  startedAt: number | null
}

type Rpc = (method: string, params?: object) => Promise<RpcResult>

const jobs = new Map<string, Job>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const jobKey = (deviceId: string, kind: JobKind) => `${deviceId}/${kind}`

function patch(key: string, p: Partial<Job>) {
  const cur = jobs.get(key)
  if (!cur) return
  jobs.set(key, { ...cur, ...p })
  emit()
}

function setStep(key: string, id: StepId, state: StepState) {
  const cur = jobs.get(key)
  if (!cur) return
  patch(key, { steps: cur.steps.map((s) => (s.id === id ? { ...s, state } : s)) })
}

function fail(key: string, id: StepId, text: string) {
  setStep(key, id, 'failed')
  patch(key, { phase: 'failed', error: text })
}

/** Run a start or unlock. A second call while one runs for the same pond is ignored. */
export function runJob(rpc: Rpc, deviceId: string, kind: JobKind, baseline: number): void {
  const key = jobKey(deviceId, kind)
  const cur = jobs.get(key)
  if (cur && (cur.phase === 'sending' || cur.phase === 'waiting_flow')) return
  const ids: StepId[] = kind === 'unlock' ? ['ack', 'start', 'flow'] : ['start', 'flow']
  jobs.set(key, {
    key, deviceId, kind, baseline, startedAt: null, error: null, phase: 'sending',
    steps: ids.map((id, i) => ({ id, state: i === 0 ? 'now' : 'todo' })),
  })
  emit()
  void (async () => {
    if (kind === 'unlock') {
      const st = await rpc('alarms.status')
      if (!st.ok) return fail(key, 'ack', explainError(st.error).text)
      const id = findDryRunAlarmId(st.reply)
      if (id !== null) {
        const ack = await rpc('alarms.ack', { id })
        if (!ack.ok) return fail(key, 'ack', explainError(ack.error).text)
      }
      setStep(key, 'ack', 'done')
      setStep(key, 'start', 'now')
    }
    const r = await rpc('pump.start')
    if (!r.ok) return fail(key, 'start', explainError(r.error).text)
    setStep(key, 'start', 'done')
    setStep(key, 'flow', 'now')
    patch(key, { phase: 'waiting_flow', startedAt: Date.now() })
  })()
}

/** The waiting screen saw the result of the flow check. */
export function settleFlow(key: string, outcome: 'flowing' | 'stopped_again' | 'timeout') {
  const cur = jobs.get(key)
  if (!cur || cur.phase !== 'waiting_flow') return
  if (outcome === 'flowing') {
    setStep(key, 'flow', 'done')
    patch(key, { phase: 'done' })
  } else if (outcome === 'stopped_again') {
    fail(key, 'flow', 'น้ำยังไม่ไหล บอร์ดหยุดปั๊มเองแล้ว ตรวจท่อและกรองอีกครั้ง')
  } else {
    fail(key, 'flow', 'ยังไม่เห็นผลจากบอร์ด ดูสถานะปั๊มที่หน้าบ่อ')
  }
}

export function useJob(key: string): Job | undefined {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => jobs.get(key),
  )
}

/** Tests only: forget every job. */
export function resetJobs() {
  jobs.clear()
  emit()
}
