// Board ข1–ข4: the pond page. Task 10 lays out the frame; Task 11 fills the sections.
import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { usePond } from '@/pond/usePond'
import { usePonds } from '@/pond/usePonds'
import { pondName } from '@/tb/queries'
import { Splash } from '@/theme'
import { BottomNav } from '@/ui/BottomNav'
import { StatusHero } from '@/ui/StatusHero'
import { PondHeader } from './PondHeader'
import { PondSwitch } from './PondSwitch'

export function PondScreen() {
  const { deviceId = '' } = useParams()
  const { ponds, loading } = usePonds()
  const pond = ponds.find((p) => p.id === deviceId)
  if (!loading && !pond) return <Navigate to="/pond" replace />
  if (!pond) return <Splash />
  return <PondPage key={pond.id} deviceId={pond.id} name={pondName(pond)} ponds={ponds} />
}

function PondPage({ deviceId, name, ponds }: { deviceId: string; name: string; ponds: ReturnType<typeof usePonds>['ponds'] }) {
  const live = usePond(deviceId)
  const [switching, setSwitching] = useState(false)
  const badge = live.alarms.filter((a) => !a.acknowledged).length
  const v = live.view
  return (
    <>
      <PondHeader name={name} count={ponds.length} badge={badge} onSwitch={() => setSwitching(true)} />
      <main className="body">
        {live.loading ? <Splash /> : <StatusHero level={v.level} title={v.title} detail={v.detail} />}
      </main>
      <BottomNav current="pond" badge={badge} />
      <PondSwitch open={switching} onClose={() => setSwitching(false)} ponds={ponds} current={deviceId} />
    </>
  )
}
