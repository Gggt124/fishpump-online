import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { archived } from '@/app/features'
import { PageFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { useCustomerBell } from '@/app/shells/customerChrome'
import { useOnline } from '@/app/useOnline'
import { RANGES, type RangeId } from '@/domain/history'
import { askedPond, useCurrentPond } from '@/pond/useCurrentPond'
import { useGraphData, type GraphKind } from '@/pond/useGraphData'
import { statusLine } from '@/screens/pond/pondText'
import { useDisplay } from '@/settings/useDisplay'
import { pondName } from '@/tb/queries'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Empty } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { Phrases } from '@/ui/Phrases'
import { Segmented } from '@/ui/Segmented'
import { StatusWord } from '@/ui/StatusWord'
import { Kpi, Widget } from '@/ui/Widget'
import {
  finiteSeries,
  fmtBand,
  GRAPH_META,
  METRIC_OPTIONS,
  parseKind,
  RANGE_OPTIONS,
  resolveRange,
  saveRange,
  whenText,
} from './graphHelpers'
import {
  GraphChartContent,
  OutOfRangeContent,
  PondSwitchSheet,
  PowerDetailsRows,
  RunsContent,
  WaterStatsStrip,
} from './GraphViews'

export function GraphScreen() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const kind = parseKind(searchParams.get('k'))
  const range = resolveRange(searchParams.get('r'))
  const { pond, ponds, loading: pondsLoading, error: pondsError, retry: pondsRetry, choose } = useCurrentPond(askedPond(state))
  const { signOut, user } = useSession()
  const { display } = useDisplay()
  const layout = useLayout()
  const phone = layout === 'phone'
  const phoneOnline = useOnline()
  const { bell, popover } = useCustomerBell()
  const [picking, setPicking] = useState(false)

  const pickKind = (next: GraphKind) => {
    setSearchParams({ k: next, r: range })
  }

  const pickRange = (next: RangeId) => {
    saveRange(next)
    setSearchParams({ k: kind, r: next })
  }

  const view = pond?.view ?? null
  const band = kind === 'temp' ? view?.temp.range : kind === 'ph' ? view?.ph.range : undefined
  const rangeSet = kind === 'temp' ? (view?.temp.rangeSet ?? true) : kind === 'ph' ? (view?.ph.rangeSet ?? true) : true
  const data = useGraphData(pond?.id ?? '', kind, range, {
    tempKey: view?.tempKey,
    band,
    unitPrice: display.unitPrice,
    enabled: !!pond && !pondsLoading && !pondsError,
  })

  const frameState: FrameState = pondsError ? 'loadError' : pondsLoading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'

  if (pondsError || pondsLoading) {
    return (
      <PageFrame title="กราฟ" state={frameState} onRetry={pondsRetry} bell={bell}>
        {popover}
      </PageFrame>
    )
  }

  if (!pond) {
    return (
      <PageFrame
        title="กราฟ"
        state={frameState}
        bell={bell}
        actions={<Button variant="link" icon="logout" onClick={signOut}>ออกจากระบบ</Button>}
      >
        <Empty
          icon="pond"
          tone="blue"
          title="ยังไม่มีบ่อในบัญชีนี้"
          detail="เมื่อผู้ติดตั้งผูกบ่อกับบัญชีของคุณแล้ว บ่อจะขึ้นที่นี่เอง"
          action={{ label: 'ออกจากระบบ', onClick: signOut }}
        />
        {popover}
      </PageFrame>
    )
  }

  const name = pondName(pond)
  const meta = GRAPH_META[kind]
  const tone = view && !view.online ? ('off' as const) : meta.tone
  const metricPicker = <Segmented label="เลือกค่าที่ดู" value={kind} options={METRIC_OPTIONS} onChange={pickKind} />
  const rangePicker = <Segmented label="ช่วงเวลา" value={range} options={RANGE_OPTIONS} onChange={pickRange} />
  const fullHref = `/graph/full?k=${kind}&r=${range}`
  const fullLink = (
    <Link className="btn lnk btnsm" to={fullHref} state={{ pondId: pond.id }}>
      เต็มจอ
      <Icon name="right" size={16} />
    </Link>
  )

  const hasPowerEnergy = !!data.energy && data.energy.totalKwh !== null
  const hasPowerLines = finiteSeries(data.powerLines.pump).length > 0 || finiteSeries(data.powerLines.chiller).length > 0
  const powerMissing = kind === 'power' && !data.loading && !data.error && !hasPowerEnergy && !hasPowerLines
  const hasChartData = !data.loading && !data.error && (kind === 'power' ? !powerMissing : finiteSeries(data.points).length > 0)
  const waterStatus = kind !== 'power' && !data.loading && !data.error
    ? !data.stats
      ? { level: 'off' as const, text: 'ยังไม่มีข้อมูลช่วงนี้' }
      : data.outEvents.length === 0
        ? { level: 'ok' as const, text: `ปกติตลอด ${RANGES[range].label}` }
        : { level: 'warn' as const, text: `ออกนอกช่วง ${data.outEvents.length} ครั้ง` }
    : null

  return (
    <PageFrame
      title={phone ? 'กราฟ' : `กราฟ · ${name}`}
      subtitle={phone ? name : undefined}
      description={!phone && view ? statusLine(view) : undefined}
      onTitle={phone ? () => setPicking(true) : undefined}
      crumbs={!phone ? [{ text: name, onClick: () => setPicking(true) }, { text: 'กราฟ' }] : undefined}
      actions={!phone ? (
        <div className="gr-acts">
          {metricPicker}
          <div className="ghd-sm">{rangePicker}</div>
        </div>
      ) : undefined}
      bell={bell}
      account={{ name: user?.firstName || user?.email || '', onClick: () => navigate('/settings') }}
      state={frameState}
      onRetry={pondsRetry}
    >
      {phone ? (
        <div className="gr-stack">
          {metricPicker}
          {rangePicker}

          {kind === 'power' && data.energy && data.energy.totalKwh !== null && !data.loading && !data.error && (
            <div className={archived('powerCost') ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
              {!archived('powerCost') && (
                <div className="ptile">
                  <span className="pcap">ค่าไฟช่วงนี้ประมาณ</span>
                  <span className="ptb num">{data.energy.costBaht} บาท</span>
                  <span className="pcap num">หน่วยละ {display.unitPrice.toFixed(2)} บาท</span>
                </div>
              )}
              <div className="ptile">
                <span className="pcap">ใช้ไฟรวม</span>
                <span className="ptb num">{data.energy.totalKwh.toFixed(1)} kWh</span>
                <span className="pcap num">
                  {`ปั๊มน้ำ ${data.energy.pumpKwh !== null ? data.energy.pumpKwh.toFixed(1) : '–'} · ชิลเลอร์ ${data.energy.chillerKwh !== null ? data.energy.chillerKwh.toFixed(1) : '–'} kWh`}
                </span>
              </div>
            </div>
          )}

          <Card
            title={meta.title}
            icon={meta.icon}
            tone={tone}
            aside={hasChartData ? fullLink : undefined}
          >
            {waterStatus && (
              <div className="gr-status">
                <StatusWord level={waterStatus.level}>
                  <Phrases text={waterStatus.text} />
                </StatusWord>
                {band && !rangeSet && (
                  <span className="pcap">
                    <Phrases text={`ช่วงปกติ ${fmtBand(kind as 'temp' | 'ph', band)} · ยังไม่ได้ตั้ง`} />
                  </span>
                )}
              </div>
            )}
            <GraphChartContent
              kind={kind}
              range={range}
              data={data}
              band={band}
              unitPrice={display.unitPrice}
              extraBelow={
                kind === 'power' && (hasPowerEnergy || data.powerPeak !== null) ? (
                  <PowerDetailsRows range={range} energy={data.energy} powerPeak={data.powerPeak} unitPrice={display.unitPrice} />
                ) : kind !== 'power' ? (
                  <WaterStatsStrip kind={kind} range={range} stats={data.stats} band={band} />
                ) : undefined
              }
            />
          </Card>

          {kind !== 'power' && !data.loading && !data.error && (
            <Card
              title="ช่วงที่ออกนอกปกติ"
              icon="warn"
              tone={!data.stats ? 'off' : data.outEvents.length > 0 ? 'warn' : 'guard'}
            >
              <OutOfRangeContent kind={kind} range={range} stats={data.stats} outEvents={data.outEvents} />
            </Card>
          )}

          {!data.loading && !data.error && (
            <Card title="เครื่องทำงานช่วงนี้" icon="timer" tone="blue" aside={RANGES[range].label}>
              <RunsContent range={range} runs24={data.runs24} dailyRuns={data.dailyRuns} now={data.end} />
            </Card>
          )}
        </div>
      ) : (
        <div className="gr-desk">
          {!data.loading && !data.error && !powerMissing && (
            <div className="bento">
              {kind === 'power' && hasPowerEnergy && data.energy && data.energy.totalKwh !== null ? (
                <>
                  {!archived('powerCost') && (
                    <Widget title="ค่าไฟช่วงนี้ประมาณ" icon="wallet" tone="power" span={3}>
                      <Kpi
                        value={String(data.energy.costBaht ?? 0)}
                        unit="บาท"
                        level="ok"
                        status={`หน่วยละ ${display.unitPrice.toFixed(2)} บาท`}
                      />
                    </Widget>
                  )}
                  <Widget title="ใช้ไฟรวม" icon="power" tone="power" span={archived('powerCost') ? 4 : 3}>
                    <Kpi
                      value={data.energy.totalKwh.toFixed(1)}
                      unit="kWh"
                      level={data.energy.compare?.level ?? 'off'}
                      status={data.energy.compare ? data.energy.compare.text : 'ข้อมูลไม่ครบบางช่วง'}
                    />
                  </Widget>
                  <Widget title="ปั๊มน้ำ" icon="pump" tone={data.energy.pumpKwh !== null ? 'pump' : 'off'} span={archived('powerCost') ? 4 : 3}>
                    <Kpi
                      value={data.energy.pumpKwh !== null ? data.energy.pumpKwh.toFixed(1) : '–'}
                      unit={data.energy.pumpKwh !== null ? 'kWh' : undefined}
                      level={data.energy.pumpKwh !== null ? 'ok' : 'off'}
                      status={data.energy.pumpKwh !== null ? RANGES[range].label : 'ไม่มีข้อมูล'}
                    />
                  </Widget>
                  <Widget title="ชิลเลอร์" icon="cool" tone={data.energy.chillerKwh !== null ? 'cool' : 'off'} span={archived('powerCost') ? 4 : 3}>
                    <Kpi
                      value={data.energy.chillerKwh !== null ? data.energy.chillerKwh.toFixed(1) : '–'}
                      unit={data.energy.chillerKwh !== null ? 'kWh' : undefined}
                      level={data.energy.chillerKwh !== null ? 'ok' : 'off'}
                      status={data.energy.chillerKwh !== null ? RANGES[range].label : 'ไม่มีข้อมูล'}
                    />
                  </Widget>
                </>
              ) : kind === 'power' && data.powerPeak !== null ? (
                <Widget title="กำลังไฟสูงสุด" icon="power" tone="power" span={3}>
                  <Kpi
                    value={String(Math.round(data.powerPeak.totalW))}
                    unit="W"
                    level="ok"
                    status={whenText(data.powerPeak.ts, range)}
                  />
                </Widget>
              ) : kind !== 'power' ? (
                <>
                  {(['min', 'avg', 'max'] as const).map((statKey) => {
                    const statLabel = statKey === 'min' ? 'ต่ำสุด' : statKey === 'avg' ? 'เฉลี่ย' : 'สูงสุด'
                    const v = data.stats?.[statKey]
                    const ts = statKey === 'min' ? data.stats?.minTs : statKey === 'max' ? data.stats?.maxTs : undefined
                    const bandCaption = band ? `ช่วงปกติ ${fmtBand(kind, band)}` : undefined
                    const caption = statKey === 'avg'
                      ? bandCaption
                      : ts !== undefined
                        ? (bandCaption ? `${whenText(ts, range)} · ${bandCaption}` : whenText(ts, range))
                        : bandCaption
                    const out = v !== undefined && band !== undefined && (v < band[0] || v > band[1])
                    return (
                      <Widget key={statKey} title={statLabel} icon={meta.icon} tone={v === undefined ? 'off' : out ? 'bad' : meta.tone} span={3}>
                        <Kpi
                          value={v === undefined ? '–' : v.toFixed(1)}
                          unit={v === undefined ? undefined : meta.unit}
                          level={v === undefined ? 'off' : out ? 'bad' : 'ok'}
                          status={v === undefined ? 'ยังไม่มีข้อมูล' : out ? 'ออกนอกช่วง' : 'ปกติ'}
                          caption={caption}
                        />
                      </Widget>
                    )
                  })}
                  <Widget
                    title="ออกนอกช่วงปกติ"
                    icon="warn"
                    tone={!data.stats ? 'off' : data.outEvents.length === 0 ? 'guard' : 'bad'}
                    span={3}
                  >
                    <Kpi
                      value={data.stats ? String(data.outEvents.length) : '–'}
                      unit={data.stats ? 'ครั้ง' : undefined}
                      level={!data.stats ? 'off' : data.outEvents.length === 0 ? 'ok' : 'bad'}
                      status={!data.stats ? 'ยังไม่มีข้อมูล' : data.outEvents.length === 0 ? `ปกติตลอด ${RANGES[range].label}` : 'พบช่วงออกนอกปกติ'}
                    />
                  </Widget>
                </>
              ) : null}
            </div>
          )}

          <div className="bento">
            <section className="wg c8 fcol" role="group" aria-label={meta.title} aria-busy={data.loading ? 'true' : undefined}>
              <div className="wh">
                <Icon name={meta.icon} size={20} style={tone === 'off' ? 'line' : 'duo'} tone={tone === 'off' ? undefined : tone} />
                <span className="wt">{meta.title}</span>
                <span className="mut">· {RANGES[range].label}</span>
                {hasChartData && (
                  <Link className="wlk" to={fullHref} state={{ pondId: pond.id }}>
                    เต็มจอ
                    <Icon name="right" size={16} />
                  </Link>
                )}
              </div>
              <GraphChartContent kind={kind} range={range} data={data} band={band} unitPrice={display.unitPrice} />
            </section>

            <div className="gr-side">
              <Widget title="เครื่องทำงานช่วงนี้" icon="timer" tone="blue" span={4} note={`· ${RANGES[range].label}`} loading={data.loading}>
                {!data.loading && !data.error && (
                  <RunsContent range={range} runs24={data.runs24} dailyRuns={data.dailyRuns} now={data.end} />
                )}
              </Widget>

              {kind === 'power' ? (
                !data.loading && !data.error && (hasPowerEnergy || data.powerPeak !== null) && (
                  <Widget title="รายละเอียดมิเตอร์" icon="wallet" tone="power" span={4}>
                    <PowerDetailsRows range={range} energy={data.energy} powerPeak={data.powerPeak} unitPrice={display.unitPrice} />
                  </Widget>
                )
              ) : (
                !data.loading && !data.error && (
                  <Widget
                    title="ช่วงที่ออกนอกปกติ"
                    icon="warn"
                    tone={!data.stats ? 'off' : data.outEvents.length > 0 ? 'warn' : 'guard'}
                    span={4}
                  >
                    <OutOfRangeContent kind={kind} range={range} stats={data.stats} outEvents={data.outEvents} />
                  </Widget>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {popover}
      <PondSwitchSheet
        open={picking}
        onClose={() => setPicking(false)}
        ponds={ponds}
        current={pond.id}
        onPick={choose}
      />
    </PageFrame>
  )
}
