import { useEffect, useRef } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { DetailHost, PageFrame } from '@/app/frames'
import { useSession } from '@/app/session'
import { PondLiveProvider } from '@/pond/PondLive'
import { PondReadOnlyProvider } from '@/pond/preview'
import { usePumpJobSettle } from '@/pond/usePumpJobSettle'
import { rememberPond, usePonds } from '@/pond/usePonds'
import { pondName } from '@/tb/queries'
import { useToast } from '@/ui/Toast'
import { PondScreen } from './PondScreen'
import { WaterScreen, type WaterKind } from './WaterScreen'

/** The element of /pond/:pondId (doc 5 sections 4, 5, 9). It holds the pond's one live link for the page and its child
 *  pages. A matched child shows in place of the page on the phone and in a Drawer over it on narrow and desk (DetailHost);
 *  the provider stays mounted either way, so the socket outlives a resize or a step into a child. */
export function PondRoute() {
  const { pondId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const { role } = useSession()
  const { ponds, loading, fetching, error, retry } = usePonds()
  const pond = ponds.find((p) => p.id === pondId)
  const readOnly = (role === 'owner' || role === 'technician') && searchParams.get('preview') === '1'
  if (error) return <PageFrame title="บ่อ" state="loadError" onRetry={retry}>{null}</PageFrame>
  // a cached list may predate a pond just added (opened from an alert link): only a settled read can say it is not ours
  if (loading || (!pond && fetching)) return <PageFrame title="บ่อ" state="loading">{null}</PageFrame>
  if (!pond) return <NotFound to="/pond" />
  return (
    <PondLiveProvider key={pond.id} pondId={pond.id} name={pondName(pond)}>
      <PondReadOnlyProvider readOnly={readOnly} pondId={pond.id}>
        <PondOpen pondId={pond.id} />
      </PondReadOnlyProvider>
    </PondLiveProvider>
  )
}

function PondOpen({ pondId }: { pondId: string }) {
  useEffect(() => rememberPond(pondId), [pondId])
  usePumpJobSettle()
  return (
    <DetailHost>
      <PondScreen />
    </DetailHost>
  )
}

/** Doc 3 3.1 "ไม่พบ": back to the tab's main page with one Toast (StrictMode runs the effect twice; the ref keeps it to one). */
function NotFound({ to }: { to: string }) {
  const toast = useToast()
  const said = useRef(false)
  useEffect(() => {
    if (said.current) return
    said.current = true
    toast.show('ไม่พบหน้านี้')
  }, [toast])
  return <Navigate to={to} replace />
}

const WATER_TITLE: Record<string, string> = { temp: 'อุณหภูมิน้ำ', ph: 'ค่า pH' }

/** water/:kind: only temp and ph exist; anything else goes back to the pond page. */
export function WaterRoute() {
  const { pondId = '', kind = '' } = useParams()
  const title = WATER_TITLE[kind]
  if (!title) return <NotFound to={`/pond/${pondId}`} />
  return <WaterScreen kind={kind as WaterKind} />
}
