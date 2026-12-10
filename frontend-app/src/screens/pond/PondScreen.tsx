// Board ข1–ข4: the pond page.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { DRY_RUN_ALARM_TYPE } from '@/domain/pond'
import { usePond } from '@/pond/usePond'
import { usePonds, type PondItem } from '@/pond/usePonds'
import { useSession } from '@/app/session'
import { useTb } from '@/tb/context'
import { pondName } from '@/tb/queries'
import { Splash } from '@/app/theme'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { PowerCard } from '@/ui/legacy/PowerCard'
import { StatusHero } from '@/ui/legacy/StatusHero'
import { PondHeader } from './PondHeader'
import { PondLoading } from './PondLoading'
import { PondSwitch } from './PondSwitch'
import { usePumpActions } from './pumpActions'
import { DangerCard, DevicesSection, OfflineCard, PondPhoto, TempChartCard, WaterSection } from './sections'
import { qk } from '@/app/queryKeys'

export function PondScreen() {
  const { deviceId = '' } = useParams()
  const { ponds, loading, error } = usePonds()
  const pond = ponds.find((p) => p.id === deviceId)
  if (error) return <Navigate to="/pond" replace />
  if (!loading && !pond) return <Navigate to="/pond" replace />
  if (!pond) return <Splash />
  return <PondPage key={pond.id} deviceId={pond.id} name={pondName(pond)} ponds={ponds} />
}

/** The shop's phone for "โทรหาช่าง", from the customer's attributes (plan 3c writes it). */
export function useShopPhone(): string | null {
  const tb = useTb()
  const { user } = useSession()
  const cid = user?.customerId ?? null
  const q = useQuery({ queryKey: qk.shopContact(cid), queryFn: () => tb.shopContact(cid!), enabled: !!cid, staleTime: 10 * 60_000 })
  return q.data?.phone ?? null
}

function PondPage({ deviceId, name, ponds }: { deviceId: string; name: string; ponds: PondItem[] }) {
  const live = usePond(deviceId)
  const navigate = useNavigate()
  const phone = useShopPhone()
  const [switching, setSwitching] = useState(false)
  const actions = usePumpActions(deviceId, live)
  const badge = live.alarms.filter((a) => !a.acknowledged).length
  const v = live.view
  // a lock is dated by its dry-run alarm: dry_run_state comes again every 30 s, so its time is only the last report
  const since = v.dryRunLocked
    ? (live.alarms.find((a) => a.type === DRY_RUN_ALARM_TYPE && a.status !== 'CLEARED')?.startTs ?? null)
    : (v.dangerAlarm?.startTs ?? null)

  return (
    <>
      <PondHeader name={name} count={ponds.length} badge={badge} onSwitch={() => setSwitching(true)} />
      <main className="body">
        {live.loading ? (
          <PondLoading live={live} />
        ) : (
          <>
            {v.level === 'bad' && v.online && (
              <DangerCard view={v} phone={phone} onUnlock={() => actions.startJob('unlock')} />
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
              onPump={(action) => (action === 'stop' ? actions.openStop() : actions.startJob('start'))}
              onOpen={(page) => navigate(`/pond/${deviceId}/${page}`)}
            />
            <PowerCard pumpW={v.powerW.pump} chillerW={v.powerW.chiller} stale={!v.online || v.stale} fault={v.powerFault} />
            <TempChartCard deviceId={deviceId} view={v} now={live.now} />
          </>
        )}
      </main>
      <BottomNav current="pond" />
      <PondSwitch open={switching} onClose={() => setSwitching(false)} ponds={ponds} current={deviceId} />
      {actions.elements}
    </>
  )
}
