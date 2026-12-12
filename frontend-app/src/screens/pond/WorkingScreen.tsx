// Doc 3 6.4: the steps of a start or an unlock (route working/:job). On the phone a page of its own;
// on narrow and desk the pump Drawer shows them where its buttons were (PumpScreen with `job`).
import { useParams } from 'react-router'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useOnline } from '@/app/useOnline'
import { jobKey, useJob, type JobKind } from '@/pond/jobs'
import { usePondLive } from '@/pond/usePondLive'
import { useShopPhone } from '@/pond/useShopPhone'
import { JobSteps } from './JobSteps'
import { PumpScreen } from './PumpScreen'

export function WorkingScreen() {
  const { job = '' } = useParams()
  const kind: JobKind = job === 'unlock' ? 'unlock' : 'start'
  const layout = useLayout()
  const live = usePondLive()
  const phoneOnline = useOnline()
  const phone = useShopPhone()
  const running = useJob(jobKey(live.pondId, kind))
  if (layout !== 'phone') return <PumpScreen job={kind} />
  const frame: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  return (
    <DetailFrame title={kind === 'unlock' ? 'ปลดล็อกปั๊ม' : 'เปิดปั๊ม'} subtitle={live.name} state={frame} onRetry={live.reload}>
      <JobSteps kind={kind} job={running} phone={phone} />
    </DetailFrame>
  )
}
