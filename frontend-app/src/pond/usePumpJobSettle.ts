import { useEffect, useRef } from 'react'
import type { DeviceSnapshot, TsValue } from '@/tb/live'
import { useTb } from '@/tb/context'
import { FLOW_KEYS, replayFlow, sawPumpOn, unlockProgress } from './commands'
import { advanceBaseline, beginGapCheck, DEFAULT_FLOW_LIMIT_MS, endGapCheck, getJob, jobKey, markGap, markSawOn, settleFlow, useJob, watchJob, type JobKind } from './jobs'
import { dryRunState } from '@/domain/values'
import { usePondLive } from './usePondLive'

// read a little from before the baseline, so the replay starts from the values the board had at the command
const SEED_MS = 10 * 60_000
// a phone clock a little behind the board's must not cut off the newest stored values
const CLOCK_SLACK_MS = 60_000

/** The stored series with the live values added, in case the newest has not reached the history read yet. */
function withLive(hist: Record<string, TsValue[]>, s: DeviceSnapshot): Record<string, TsValue[]> {
  return Object.fromEntries(FLOW_KEYS.map((k) => {
    const live = s.telemetry[k]
    return [k, live ? [...(hist[k] ?? []), live] : (hist[k] ?? [])]
  }))
}

function useSettle(kind: JobKind): void {
  const { pondId, snapshot, view, linkUp, loading, snapshotSeq = 0, snapshotFailed = false, loadFailed } = usePondLive()
  const tb = useTb()
  const online = view.online
  const key = jobKey(pondId, kind)
  const job = useJob(key)
  const snap = useRef(snapshot)
  useEffect(() => {
    snap.current = snapshot
  }, [snapshot])
  const prevOnline = useRef(online)
  const checkGate = useRef<{ id: number; seq: number; hadLiveLink: boolean } | null>(null)

  // A job already waiting when this mounts went unwatched for a while (the pond was left): its gap is judged from the
  // board's history first, never from the newest values alone. Leaving marks a gap.
  useEffect(() => {
    const j = getJob(key)
    if (j?.phase === 'waiting_flow') {
      checkGate.current = { id: j.id, seq: snapshotSeq, hadLiveLink: linkUp }
      beginGapCheck(key, j.id)
    }
    return watchJob(key)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only capture gate state when subscribing to a job key
  }, [key])

  // Live judging of a watched wait. getJob, not `job`: on mount the gap check above has just begun.
  useEffect(() => {
    const wasOnline = prevOnline.current
    prevOnline.current = online
    const j = getJob(key)
    if (j?.phase === 'sending') {
      const dry = snapshot.telemetry.dry_run_state
      const st = dryRunState(dry)
      if (dry && (st === 'locked' || st === 'wait')) advanceBaseline(key, j.id, dry.ts)
      return
    }
    if (!j || j.phase !== 'waiting_flow' || j.checking) return
    if (!online) return markGap(key, j.id)
    if (!wasOnline && online && j.gap) {
      checkGate.current = { id: j.id, seq: snapshotSeq, hadLiveLink: linkUp }
      return beginGapCheck(key, j.id)
    }
    // a rest only counts once the pump was seen on after the command (the ack alone can flip locked to monitor)
    const sawOn = j.sawOn === true || sawPumpOn(snapshot, j.baseline)
    if (sawOn && !j.sawOn) markSawOn(key, j.id)
    const p = unlockProgress(snapshot, j.baseline, sawOn)
    if (p !== 'waiting') settleFlow(key, p)
  }, [job, snapshot, online, key])

  // The gap check: the stored values from the baseline up to the command's window, replayed in time order. A failed read ends unknown.
  // When returning to a pond whose socket closed during the absence, wait for a fresh WS frame or REST snapshot before replaying with live values.
  const checkId = job?.phase === 'waiting_flow' && job.checking ? job.id : null
  const gate = checkId !== null && checkGate.current?.id === checkId ? checkGate.current : null
  const freshSinceCheck = !gate || gate.hadLiveLink || linkUp || snapshotFailed || snapshotSeq > gate.seq
  const ready = (!loading && freshSinceCheck) || loadFailed
  useEffect(() => {
    const j = getJob(key)
    if (checkId === null || !ready || !j || j.id !== checkId) return
    let gone = false
    const until = Math.max(j.baseline, j.waitingSince ?? Date.now()) + (j.limitMs ?? DEFAULT_FLOW_LIMIT_MS) + CLOCK_SLACK_MS
    tb.history(pondId, [...FLOW_KEYS], j.baseline - SEED_MS, Math.min(Date.now() + CLOCK_SLACK_MS, until)).then(
      (hist) => {
        if (!gone) endGapCheck(key, checkId, replayFlow(withLive(hist, snap.current), j.baseline, until))
      },
      () => {
        if (!gone) endGapCheck(key, checkId, null)
      },
    )
    return () => {
      gone = true
    }
  }, [checkId, ready, key, pondId, tb])
}

/** Judges a start or an unlock while the pond is open, whichever page is showing (or none): the pump seen on, then the
 *  flow check's end. Mount it once under PondLiveProvider. A wait that begins with no one watching, or in which the
 *  board goes quiet, is marked as having a gap, so a timeout never blames a step it could not see; a stretch with no
 *  page open is read back from the board's history when a page opens again. */
export function usePumpJobSettle(): void {
  useSettle('start')
  useSettle('unlock')
}
