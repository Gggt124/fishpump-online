// Stop (sheet + toast) and start/unlock (job + waiting screen), shared by the pond page and the pump page.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { clockText } from '@/domain/format'
import { dryRunState, num } from '@/domain/values'
import { baselineOf, flowLimitMs } from '@/pond/commands'
import { runJob, type JobKind } from '@/pond/jobs'
import type { PondLive } from '@/pond/usePond'
import { useTb } from '@/tb/context'
import { Toast } from '@/ui/legacy/Toast'
import { StopSheet } from './StopSheet'

export function usePumpActions(deviceId: string, live: PondLive) {
  const tb = useTb()
  const navigate = useNavigate()
  const [stopping, setStopping] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 10_000)
    return () => clearTimeout(t)
  }, [toast])

  // the board refuses pump.start while the guard waits (and drops the timed-stop resume first), so never send it then
  const waiting = dryRunState(live.snapshot.telemetry.dry_run_state) === 'wait'

  const startJob = (kind: JobKind) => {
    if (waiting) return
    runJob((m, p) => tb.rpc(deviceId, m, p), deviceId, kind, baselineOf(live.snapshot), flowLimitMs(live.snapshot))
    navigate(`/pond/${deviceId}/working/${kind}`)
  }

  const elements = (
    <>
      {stopping && (
        <StopSheet
          open
          onClose={() => setStopping(false)}
          deviceId={deviceId}
          contractVersion={num(live.snapshot.client.contract_version)}
          onStopped={(resumeAt) => setToast(resumeAt === null ? 'หยุดปั๊มน้ำแล้ว' : `หยุดปั๊มน้ำแล้ว จะเปิดเองเวลา ${clockText(resumeAt)}`)}
        />
      )}
      {toast && (
        <Toast action={waiting ? undefined : { label: 'เปิดเลย', onPress: () => { setToast(null); startJob('start') } }}>{toast}</Toast>
      )}
    </>
  )

  // the toast sits over the sheet's buttons, so opening the sheet again takes it away
  const openStop = () => {
    setToast(null)
    setStopping(true)
  }

  return { openStop, startJob, elements }
}
