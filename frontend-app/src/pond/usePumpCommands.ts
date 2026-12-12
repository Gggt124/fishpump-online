// Stop (a sheet, then a Toast) and start (a job and its waiting page) for the pond page's pump switch (doc 3 3.4, 6.1).
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { explainError } from '@/domain/errors'
import { clockText } from '@/domain/format'
import { dryRunState, num } from '@/domain/values'
import { buzz, useDisplay } from '@/settings/useDisplay'
import { useTb } from '@/tb/context'
import { useToast } from '@/ui/Toast'
import { baselineOf, flowLimitMs, stopRequest, useCommand, type StopChoice } from './commands'
import { runJob, type JobKind } from './jobs'
import { usePondLive } from './usePondLive'

export function usePumpCommands() {
  const live = usePondLive()
  const { pondId } = live
  const tb = useTb()
  const navigate = useNavigate()
  const toast = useToast()
  const { display } = useDisplay()
  const { send, busy } = useCommand(pondId)
  const [stopOpen, setStopOpen] = useState(false)

  // a Toast outlives the page, so its "เปิดเลย" reads the newest values, not those of the render that made it
  const latest = useRef(live)
  useEffect(() => {
    latest.current = live
  })

  const startJob = (kind: JobKind) => {
    const now = latest.current
    // the board refuses pump.start while the guard waits (and drops the timed-stop resume first), so never send it then
    if (dryRunState(now.snapshot.telemetry.dry_run_state) === 'wait') return
    runJob((m, p) => tb.rpc(pondId, m, p), pondId, kind, () => baselineOf(now.latestSnapshot()), flowLimitMs(now.snapshot))
    navigate(`/pond/${pondId}/working/${kind}`)
  }

  const stop = async (choice: StopChoice) => {
    buzz(display)
    const req = stopRequest(choice, num(live.snapshot.client.contract_version))
    const r = await send(req.method, req.params)
    if (!r) return
    if (!r.ok) {
      toast.show(r.error === 'no_reply' ? 'บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง' : explainError(r.error).text, { level: 'bad' })
      return
    }
    const timed = choice === 'until_started' ? null : Date.now() + choice * 60_000
    const waiting = dryRunState(latest.current.snapshot.telemetry.dry_run_state) === 'wait'
    toast.show(timed === null ? 'หยุดปั๊มน้ำแล้ว' : `หยุดปั๊มน้ำแล้ว จะเปิดเองเวลา ${clockText(timed)}`, {
      level: 'done',
      action: waiting ? undefined : { label: 'เปิดเลย', onPress: () => startJob('start') },
    })
  }

  return { stopOpen, openStop: () => setStopOpen(true), closeStop: () => setStopOpen(false), stop, startJob, busy }
}
