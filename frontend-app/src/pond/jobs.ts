// Start and unlock run as a "job" the waiting screen (board ข10) watches. The job
// is started by the tap itself (never by a screen effect), so a page that mounts
// twice cannot send a command twice. Only a tap while the command is still being
// sent is ignored; any later tap is a new command with a new job.
import { useSyncExternalStore } from 'react'
import { explainError } from '@/domain/errors'
import type { RpcResult } from '@/tb/client'
import { findDryRunAlarmId, type FlowSeen } from './commands'

export type JobKind = 'start' | 'unlock'
export type StepId = 'ack' | 'start' | 'flow'
export type StepState = 'todo' | 'now' | 'done' | 'failed'

export interface Job {
  /** changes with every tap, so an old job's timer or answer never touches a newer job */
  id: number
  key: string
  deviceId: string
  kind: JobKind
  steps: Array<{ id: StepId; state: StepState }>
  /** unknown: the wait was not watched whole and the board's history did not settle it, so the app cannot say how it ended */
  phase: 'sending' | 'waiting_flow' | 'done' | 'failed' | 'unknown'
  error: string | null
  /** the board's error code behind `error` (no_reply, ...), for a screen that answers some of them with more than text */
  errorCode?: string
  /** set when the job ended well but without water: the board's own timer rested the pump first */
  note?: 'rested_no_flow'
  /** the pump was seen on (relay on or phase ON) after the baseline; a rest only counts after this */
  sawOn?: boolean
  /** the wait was not watched whole: the board went quiet, or no pond page was open for a while (a timeout then proves nothing, so it ends unknown) */
  gap?: boolean
  /** how long the flow wait lasts, and which timer may end it (a page opening on an unwatched wait stops the old one) */
  limitMs?: number
  /** the phone's clock when the board accepted the command: the limit counts from here */
  waitingSince?: number
  timerToken?: number
  /** the stretch nobody watched is being read from the board's history; live judging waits for it */
  checking?: boolean
  /** newest flow / dry-run value time before the job (see baselineOf) */
  baseline: number
}

type Rpc = (method: string, params?: object) => Promise<RpcResult>

/** without the board's prime + dry-trip times: their highest allowed sum (150 s) plus 60 s */
export const DEFAULT_FLOW_LIMIT_MS = 210_000

const jobs = new Map<string, Job>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
let nextId = 1

/** the code of a command that broke on the phone before any answer came (the session was lost, the request threw) */
export const REQUEST_BROKE = 'request_broke'

const watchers = new Map<string, number>()
let nextTimer = 1

/** The wait for water ends in a timeout only while a page of the pond is open to judge it. With nobody watching,
 *  the job stays waiting (with a gap), and whoever watches next judges it from the board's history (beginGapCheck). */
function armTimeout(key: string, id: number, ms: number) {
  const token = nextTimer++
  patch(key, id, { timerToken: token })
  setTimeout(() => {
    const cur = jobs.get(key)
    if (!cur || cur.id !== id || cur.phase !== 'waiting_flow' || cur.timerToken !== token) return
    if (watchers.get(key)) settleFlow(key, 'timeout', id)
    else patch(key, id, { gap: true })
  }, ms)
}

/** A page of the pond starts watching this job key; the returned function stops it. Leaving leaves a gap in the watch. */
export function watchJob(key: string): () => void {
  watchers.set(key, (watchers.get(key) ?? 0) + 1)
  return () => {
    const n = (watchers.get(key) ?? 1) - 1
    if (n > 0) {
      watchers.set(key, n)
      return
    }
    watchers.delete(key)
    const cur = jobs.get(key)
    if (cur?.phase === 'waiting_flow') markGap(key, cur.id)
  }
}

/** A page of the pond opens on a job that waited unwatched: stop its old timer while the board's history is read. */
export function beginGapCheck(key: string, id: number) {
  const cur = jobs.get(key)
  if (!cur || cur.id !== id || cur.phase !== 'waiting_flow') return
  patch(key, id, { gap: true, checking: true, timerToken: undefined })
}

/**
 * What the board's history showed for the stretch nobody watched (null: it could not be read).
 * An end it shows settles the job. Without one, a job past its limit (counted from the board's accept) is unknown;
 * one still inside it waits, watched again, for the rest of its limit. The gap stays: a board that was offline left no
 * history, so the read cannot prove the wait was seen whole, and a timeout still ends unknown.
 */
export function endGapCheck(key: string, id: number, seen: FlowSeen | null) {
  const cur = jobs.get(key)
  if (!cur || cur.id !== id || cur.phase !== 'waiting_flow' || !cur.checking) return
  if (!seen) return settleFlow(key, 'unknown', id)
  if (seen.sawOn) markSawOn(key, id)
  if (seen.outcome !== 'waiting') return settleFlow(key, seen.outcome, id)
  const left = (cur.waitingSince ?? 0) + (cur.limitMs ?? DEFAULT_FLOW_LIMIT_MS) - Date.now()
  if (left <= 0) return settleFlow(key, 'unknown', id)
  patch(key, id, { checking: false })
  armTimeout(key, id, left)
}

export const jobKey = (deviceId: string, kind: JobKind) => `${deviceId}/${kind}`

function patch(key: string, id: number, p: Partial<Job>) {
  const cur = jobs.get(key)
  if (!cur || cur.id !== id) return
  jobs.set(key, { ...cur, ...p })
  emit()
}

function setStep(key: string, id: number, step: StepId, state: StepState) {
  const cur = jobs.get(key)
  if (!cur || cur.id !== id) return
  patch(key, id, { steps: cur.steps.map((s) => (s.id === step ? { ...s, state } : s)) })
}

function fail(key: string, id: number, step: StepId, text: string, errorCode?: string) {
  setStep(key, id, step, 'failed')
  patch(key, id, { phase: 'failed', error: text, errorCode })
}

/**
 * Run a start or unlock. A tap while the last one for this pond is still being sent is ignored.
 * flowLimitMs: how long to wait for water before giving up, even with no screen open.
 */
export function runJob(
  rpc: Rpc,
  deviceId: string,
  kind: JobKind,
  baseline: number | (() => number),
  flowLimitMs = DEFAULT_FLOW_LIMIT_MS,
): void {
  const key = jobKey(deviceId, kind)
  if (jobs.get(key)?.phase === 'sending') return
  const readBaseline = typeof baseline === 'function' ? baseline : () => baseline
  const id = nextId++
  const ids: StepId[] = kind === 'unlock' ? ['ack', 'start', 'flow'] : ['start', 'flow']
  jobs.set(key, {
    id, key, deviceId, kind, baseline: readBaseline(), error: null, phase: 'sending',
    steps: ids.map((s, i) => ({ id: s, state: i === 0 ? 'now' : 'todo' })),
  })
  emit()
  let step: StepId = ids[0]
  void (async () => {
    try {
      if (kind === 'unlock') {
        const st = await rpc('alarms.status')
        if (!st.ok) return fail(key, id, 'ack', explainError(st.error).text, st.error)
        const alarm = findDryRunAlarmId(st.reply)
        if (alarm !== null) {
          const ack = await rpc('alarms.ack', { id: alarm })
          if (!ack.ok) return fail(key, id, 'ack', explainError(ack.error).text, ack.error)
        }
        setStep(key, id, 'ack', 'done')
        setStep(key, id, 'start', 'now')
        step = 'start'
        // refresh after ack so a periodic 30 s locked resend during ack is not treated as post-start
        const cur = jobs.get(key)
        patch(key, id, { baseline: Math.max(cur?.baseline ?? 0, readBaseline()) })
      }
      const r = await rpc('pump.start')
      if (!r.ok) return fail(key, id, 'start', explainError(r.error).text, r.error)
      setStep(key, id, 'start', 'done')
      setStep(key, id, 'flow', 'now')
      patch(key, id, { phase: 'waiting_flow', limitMs: flowLimitMs, waitingSince: Date.now() })
      armTimeout(key, id, flowLimitMs)
    } catch {
      // the session was lost or the request broke: never leave the job "sending"
      fail(key, id, step, explainError('rpc_failed').text, REQUEST_BROKE)
    }
  })()
}

/** The flow check saw a result. `id` limits it to one job (the store's own timer passes it).
 *  A timeout over a wait that was not watched whole proves nothing, so it ends unknown, not failed. */
export function settleFlow(key: string, outcome: 'flowing' | 'stopped_again' | 'rested_no_flow' | 'timeout' | 'unknown', id?: number) {
  const cur = jobs.get(key)
  if (!cur || cur.phase !== 'waiting_flow' || (id !== undefined && cur.id !== id)) return
  if (outcome === 'unknown' || (outcome === 'timeout' && cur.gap)) {
    setStep(key, cur.id, 'flow', 'todo')
    patch(key, cur.id, { phase: 'unknown', checking: false })
  } else if (outcome === 'flowing') {
    setStep(key, cur.id, 'flow', 'done')
    patch(key, cur.id, { phase: 'done' })
  } else if (outcome === 'rested_no_flow') {
    setStep(key, cur.id, 'flow', 'done')
    patch(key, cur.id, { phase: 'done', note: 'rested_no_flow' })
  } else if (outcome === 'stopped_again') {
    fail(key, cur.id, 'flow', 'น้ำยังไม่ไหล บอร์ดหยุดปั๊มเองแล้ว ตรวจท่อและกรองอีกครั้ง', 'stopped_again')
  } else {
    fail(key, cur.id, 'flow', 'ยังไม่เห็นผลจากบอร์ด ดูสถานะปั๊มที่หน้าบ่อ', 'timeout')
  }
}

/** The flow check saw the pump on after the baseline. */
export function markSawOn(key: string, id: number) {
  const cur = jobs.get(key)
  if (!cur || cur.id !== id || cur.sawOn) return
  patch(key, id, { sawOn: true })
}

/** Advance baseline monotonically while still sending (e.g. a new pond mount sees pre-start locked state). */
export function advanceBaseline(key: string, id: number, ts: number) {
  const cur = jobs.get(key)
  if (!cur || cur.id !== id || cur.phase !== 'sending' || ts <= cur.baseline) return
  patch(key, id, { baseline: ts })
}

/** The flow wait was not watched whole (see Job.gap). */
export function markGap(key: string, id: number) {
  const cur = jobs.get(key)
  if (!cur || cur.id !== id || cur.gap) return
  patch(key, id, { gap: true })
}

export function getJob(key: string): Job | undefined {
  return jobs.get(key)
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

/** Forget every job (on sign-out, and between tests). */
export function resetJobs() {
  jobs.clear()
  emit()
}
