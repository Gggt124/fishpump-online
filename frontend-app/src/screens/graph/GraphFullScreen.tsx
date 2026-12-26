import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useLayout } from '@/app/layout'
import { RANGES, type RangeId } from '@/domain/history'
import { askedPond, useCurrentPond } from '@/pond/useCurrentPond'
import { useGraphData } from '@/pond/useGraphData'
import { useDisplay } from '@/settings/useDisplay'
import { pondName } from '@/tb/queries'
import { AppBar } from '@/ui/AppBar'
import { Button } from '@/ui/Button'
import { Empty, Skeleton } from '@/ui/Feedback'
import { IconButton } from '@/ui/IconButton'
import { Note } from '@/ui/Note'
import { Segmented } from '@/ui/Segmented'
import {
  GRAPH_META,
  RANGE_OPTIONS,
  resolveKind,
  resolveRange,
  saveRange,
} from './graphHelpers'
import { GraphChartContent } from './GraphViews'

export function GraphFullScreen() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const kind = resolveKind(searchParams.get('k'))
  const range = resolveRange(searchParams.get('r'))
  const { pond, loading: pondsLoading, error: pondsError, retry: pondsRetry } = useCurrentPond(askedPond(state))
  const { display } = useDisplay()

  const phone = useLayout() === 'phone'
  const meta = GRAPH_META[kind]
  const backTo = `/graph?k=${kind}&r=${range}`

  const pickRange = (next: RangeId) => {
    saveRange(next)
    setSearchParams({ k: kind, r: next })
  }

  const header = (subtitle?: string, onClose?: () => void) => {
    const close = onClose ?? (() => navigate(backTo))
    if (phone) {
      return (
        <div className="gfull-abar">
          <AppBar title={meta.title} subtitle={subtitle} left="back" onBack={close} />
        </div>
      )
    }
    return (
      <header className="gfull-hd">
        <div className="gfull-txt">
          <h1>{meta.title}</h1>
          {subtitle && <span className="pcap">{subtitle}</span>}
        </div>
        <IconButton icon="close" label="ปิด" onClick={close} />
      </header>
    )
  }

  if (pondsError) {
    return (
      <div className="gfull">
        {header()}
        <main className="gfull-bd">
          <Note level="bad">โหลดข้อมูลไม่สำเร็จ</Note>
          <Button variant="secondary" onClick={pondsRetry}>ลองใหม่</Button>
        </main>
      </div>
    )
  }

  if (pondsLoading) {
    return (
      <div className="gfull">
        {header()}
        <main className="gfull-bd" aria-busy="true">
          <Skeleton w="100%" h={280} r={14} />
        </main>
      </div>
    )
  }

  if (!pond) {
    return (
      <div className="gfull">
        {header()}
        <main className="gfull-bd">
          <Empty icon="pond" tone="blue" title="ยังไม่มีบ่อในบัญชีนี้" />
        </main>
      </div>
    )
  }

  return (
    <GraphFullBody
      pondId={pond.id}
      pondLabel={pondName(pond)}
      view={pond.view}
      kind={kind}
      range={range}
      unitPrice={display.unitPrice}
      onRange={pickRange}
      onClose={() => navigate(backTo, { state: { pondId: pond.id } })}
      header={header}
    />
  )
}

function GraphFullBody({ pondId, pondLabel, view, kind, range, unitPrice, onRange, onClose, header }: {
  pondId: string
  pondLabel: string
  view: ReturnType<typeof useCurrentPond>['pond'] extends infer P ? P extends { view: infer V } ? V : never : never
  kind: ReturnType<typeof resolveKind>
  range: RangeId
  unitPrice: number
  onRange: (r: RangeId) => void
  onClose: () => void
  header: (subtitle?: string, onClose?: () => void) => React.ReactNode
}) {
  const band = kind === 'temp' ? view?.temp.range : kind === 'ph' ? view?.ph.range : undefined
  const data = useGraphData(pondId, kind, range, {
    tempKey: view?.tempKey,
    band,
    unitPrice,
  })

  return (
    <div className="gfull">
      {header(`${pondLabel} · ${RANGES[range].label}`, onClose)}
      <main className="gfull-bd">
        <div className="gfull-pick">
          <Segmented label="ช่วงเวลา" value={range} options={RANGE_OPTIONS} onChange={onRange} />
        </div>
        <div className="gfull-chart">
          <GraphChartContent
            kind={kind}
            range={range}
            data={data}
            band={band}
            unitPrice={unitPrice}
            table={false}
            showPowerHeader
            showValueIcon
          />
        </div>
      </main>
    </div>
  )
}

export default GraphFullScreen
