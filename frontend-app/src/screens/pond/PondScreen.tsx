// Board ข1–ข4: the pond page.
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { clockText } from '@/domain/format'
import { num } from '@/domain/values'
import { baselineOf } from '@/pond/commands'
import { runJob, type JobKind } from '@/pond/jobs'
import { usePond } from '@/pond/usePond'
import { usePonds, type PondItem } from '@/pond/usePonds'
import { useSession } from '@/session'
import { useTb } from '@/tb/context'
import { pondName } from '@/tb/queries'
import { Splash } from '@/theme'
import { BottomNav } from '@/ui/BottomNav'
import { PowerCard } from '@/ui/PowerCard'
import { StatusHero } from '@/ui/StatusHero'
import { Toast } from '@/ui/Toast'
import { PondHeader } from './PondHeader'
import { PondSwitch } from './PondSwitch'
import { StopSheet } from './StopSheet'
import { DangerCard, DevicesSection, OfflineCard, PondPhoto, TempChartCard, WaterSection } from './sections'

export function PondScreen() {
  const { deviceId = '' } = useParams()
  const { ponds, loading } = usePonds()
  const pond = ponds.find((p) => p.id === deviceId)
  if (!loading && !pond) return <Navigate to="/pond" replace />
  if (!pond) return <Splash />
  return <PondPage key={pond.id} deviceId={pond.id} name={pondName(pond)} ponds={ponds} />
}

/** The shop's phone for "โทรหาช่าง", from the customer's attributes (plan 3c writes it). */
export function useShopPhone(): string | null {
  const tb = useTb()
  const { user } = useSession()
  const cid = user?.customerId ?? null
  const q = useQuery({ queryKey: ['shop', cid], queryFn: () => tb.shopContact(cid!), enabled: !!cid, staleTime: 10 * 60_000 })
  return q.data?.phone ?? null
}

function PondPage({ deviceId, name, ponds }: { deviceId: string; name: string; ponds: PondItem[] }) {
  const live = usePond(deviceId)
  const tb = useTb()
  const navigate = useNavigate()
  const phone = useShopPhone()
  const [switching, setSwitching] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 10_000)
    return () => clearTimeout(t)
  }, [toast])

  const startJob = (kind: JobKind) => {
    runJob((m, p) => tb.rpc(deviceId, m, p), deviceId, kind, baselineOf(live.snapshot))
    navigate(`/pond/${deviceId}/working/${kind}`)
  }
  const contract = num(live.snapshot.client.contract_version)
  const badge = live.alarms.filter((a) => !a.acknowledged).length
  const v = live.view
  const since = v.dryRunLocked ? (live.snapshot.telemetry.dry_run_state?.ts ?? null) : (v.dangerAlarm?.startTs ?? null)

  return (
    <>
      <PondHeader name={name} count={ponds.length} badge={badge} onSwitch={() => setSwitching(true)} />
      <main className="body">
        {live.loading ? (
          <Splash />
        ) : (
          <>
            {v.level === 'bad' && v.online && (
              <DangerCard view={v} phone={phone} onUnlock={() => startJob('unlock')} />
            )}
            {v.level === 'bad' && v.online ? (
              <PondPhoto view={v} now={live.now} since={since} />
            ) : (
              <section className="sec" aria-label="สถานะบ่อ">
                <PondPhoto view={v} now={live.now} since={since} />
                <StatusHero level={v.level} title={v.title} detail={v.detail} />
              </section>
            )}
            {!v.online && <OfflineCard phone={phone} />}
            <WaterSection view={v} now={live.now} />
            <DevicesSection
              view={v}
              onPump={(action) => (action === 'stop' ? setStopping(true) : startJob('start'))}
              onOpen={(page) => navigate(`/pond/${deviceId}/${page}`)}
            />
            <PowerCard pumpW={v.powerW.pump} chillerW={v.powerW.chiller} stale={!v.online || v.stale} />
            <TempChartCard deviceId={deviceId} view={v} now={live.now} />
          </>
        )}
      </main>
      <BottomNav current="pond" badge={badge} />
      <PondSwitch open={switching} onClose={() => setSwitching(false)} ponds={ponds} current={deviceId} />
      {stopping && (
        <StopSheet
        open
        onClose={() => setStopping(false)}
        deviceId={deviceId}
        contractVersion={contract}
        onStopped={(resumeAt) => setToast(resumeAt === null ? 'หยุดปั๊มน้ำแล้ว' : `หยุดปั๊มน้ำแล้ว จะเปิดเองเวลา ${clockText(resumeAt)}`)}
        />
      )}
      {toast && (
        <Toast action={{ label: 'เปิดเลย', onPress: () => { setToast(null); startJob('start') } }}>{toast}</Toast>
      )}
    </>
  )
}
