import { useEffect } from 'react'
import { sawPumpOn, unlockProgress } from './commands'
import { getJob, jobKey, markGap, markSawOn, rearmJob, settleFlow, useJob, watchJob, type JobKind } from './jobs'
import { usePondLive } from './usePondLive'

function useSettle(kind: JobKind): void {
  const { pondId, snapshot, view } = usePondLive()
  const online = view.online
  const key = jobKey(pondId, kind)
  const job = useJob(key)
  useEffect(() => {
    if (!job || job.phase !== 'waiting_flow') return
    if (!online) return markGap(key, job.id)
    // a rest only counts once the pump was seen on after the command (the ack alone can flip locked to monitor)
    const sawOn = job.sawOn === true || sawPumpOn(snapshot, job.baseline)
    if (sawOn && !job.sawOn) markSawOn(key, job.id)
    const p = unlockProgress(snapshot, job.baseline, sawOn)
    if (p !== 'waiting') settleFlow(key, p)
  }, [job, snapshot, online, key])
  // A job already waiting when this mounts was started before anyone was watching here: the judging above has just read
  // the live state (done, or stopped again); what is left gets a fresh limit counted from now. Leaving marks a gap.
  useEffect(() => {
    const j = getJob(key)
    if (j?.phase === 'waiting_flow') {
      markGap(key, j.id)
      rearmJob(key)
    }
    return watchJob(key)
  }, [key])
}

/** Judges a start or an unlock while the pond is open, whichever page is showing (or none): the pump seen on, then the
 *  flow check's end. Mount it once under PondLiveProvider. A wait that begins with no one watching, or in which the
 *  board goes quiet, is marked as having a gap, so a timeout never blames a step it could not see. */
export function usePumpJobSettle(): void {
  useSettle('start')
  useSettle('unlock')
}
