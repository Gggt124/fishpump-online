import type { ReactNode } from 'react'
import { archived } from '@/app/features'
import { pondLook } from '@/app/shells/customerChrome'
import { costBaht, type RangeEnergySummary } from '@/domain/energy'
import { clockText, durationText } from '@/domain/format'
import { RANGES, type RangeId, type SeriesStats, type Span as OutSpan } from '@/domain/history'
import { spanSeconds, type DailyRunHours } from '@/domain/runs'
import type { GraphData, GraphKind, PowerPeak } from '@/pond/useGraphData'
import { sortedPonds, type PondItem } from '@/pond/usePonds'
import type { Runs } from '@/pond/useRuns'
import { pondName } from '@/tb/queries'
import { Button } from '@/ui/Button'
import { Empty, Skeleton } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { LineChart } from '@/ui/LineChart'
import { KeyValueRow, List, OptionRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/Sheet'
import { StatusWord } from '@/ui/StatusWord'
import { DeviceRow } from '@/ui/Widget'
import {
  finiteSeries,
  fmtMetric,
  formatHours,
  GRAPH_META,
  summarizeDailyRuns,
  toRunsLanes,
  whenText,
} from './graphHelpers'

/** Pond switcher modal/sheet that keeps the user on /graph and updates the selected pond. */
export function PondSwitchSheet({ open, onClose, ponds, current, onPick }: {
  open: boolean
  onClose: () => void
  ponds: PondItem[]
  current: string
  onPick: (id: string) => void
}) {
  return (
    <Sheet open={open} onClose={onClose} title="เลือกบ่อ">
      <div role="radiogroup" aria-label="บ่อ">
        {sortedPonds(ponds).map((p) => {
          const look = pondLook(p)
          return (
            <OptionRow
              key={p.id}
              icon={look.icon}
              tone={look.tone}
              title={pondName(p)}
              detail={look.line}
              selected={p.id === current}
              onSelect={() => {
                onPick(p.id)
                onClose()
              }}
            />
          )
        })}
      </div>
      <p className="shcap">
        <Phrases text="อยากเพิ่มบ่อใหม่ ให้ร้านที่ดูแลเพิ่มให้ แล้วบ่อจะขึ้นในรายการนี้เอง" />
      </p>
    </Sheet>
  )
}

/** Min / Avg / Max strip for temperature and pH; renders dashes (never 0.0) when data is missing. */
export function WaterStatsStrip({ kind, range, stats, band }: {
  kind: 'temp' | 'ph'
  range: RangeId
  stats: SeriesStats | null
  band?: [number, number]
}) {
  const items: Array<{ label: string; value: number | undefined; ts: number | undefined }> = [
    { label: 'ต่ำสุด', value: stats?.min, ts: stats?.minTs },
    { label: 'เฉลี่ย', value: stats?.avg, ts: undefined },
    { label: 'สูงสุด', value: stats?.max, ts: stats?.maxTs },
  ]
  return (
    <dl className="wsum">
      {items.map(({ label, value: v, ts }) => {
        const out = v !== undefined && band !== undefined && (v < band[0] || v > band[1])
        return (
          <div key={label}>
            <dt className="pcap">{label}</dt>
            <dd className={`num${out ? ' bad' : ''}`}>{v === undefined ? '–' : fmtMetric(kind, v)}</dd>
            {ts !== undefined && <dd className="pcap num wsum-t">{whenText(ts, range)}</dd>}
          </div>
        )
      })}
    </dl>
  )
}

/** Out-of-range events list or clean normal/empty state. */
export function OutOfRangeContent({ kind, range, stats, outEvents }: {
  kind: 'temp' | 'ph'
  range: RangeId
  stats: SeriesStats | null
  outEvents: OutSpan[]
}) {
  const label = RANGES[range].label
  if (!stats) {
    return (
      <Empty
        icon="info"
        tone="off"
        title="ยังไม่มีข้อมูลช่วงนี้ จึงยังบอกไม่ได้ว่ามีช่วงไหนออกนอกช่วงปกติ"
      />
    )
  }
  if (outEvents.length === 0) {
    return (
      <div className="gr-ok">
        <StatusWord level="ok">
          <Phrases text={`${label} นี้ไม่มีช่วงไหนออกนอกช่วงปกติ`} />
        </StatusWord>
      </div>
    )
  }
  return (
    <div className="gr-out">
      <StatusWord level="warn">
        <Phrases text={`ออกนอกช่วง ${outEvents.length} ครั้ง`} />
      </StatusWord>
      <List>
        {outEvents.map((s) => (
          <div key={`${s.side}-${s.start}`} className="row">
            <span className="rtx">
              <span className="rt">
                <Phrases text={`${s.side === 'high' ? 'สูงกว่าปกติ' : 'ต่ำกว่าปกติ'} · ${fmtMetric(kind, s.worst)}`} />
              </span>
              <span className="rd num">
                <Phrases text={`${whenText(s.start, range)} – ${whenText(s.end, range)}`} />
              </span>
            </span>
          </div>
        ))}
      </List>
    </div>
  )
}

/** Machine runs summary: 24h spans/wash counts, or 7d/30d daily run hours per machine. */
export function RunsContent({ range, runs24, dailyRuns, now }: {
  range: RangeId
  runs24: Runs | null
  dailyRuns: DailyRunHours[]
  now: number
}) {
  if (range === '24h') {
    if (!runs24) return null
    const state = (spans: Array<[number, number]>) => {
      const last = spans.at(-1)
      if (!last) return 'ไม่ได้ทำงานในช่วงนี้'
      return last[1] >= now - 60_000 ? 'ทำงานอยู่ตอนนี้' : `หยุดล่าสุด ${clockText(last[1])}`
    }
    return (
      <>
        <DeviceRow icon="pump" tone="pump" on title="ปั๊มน้ำ" detail={state(runs24.pump)} control={<span className="num dvv">{durationText(spanSeconds(runs24.pump))}</span>} />
        <DeviceRow icon="cool" tone="cool" on title="ชิลเลอร์" detail={state(runs24.chiller)} control={<span className="num dvv">{durationText(spanSeconds(runs24.chiller))}</span>} />
        <DeviceRow
          icon="wash"
          tone="wash"
          on
          title="ล้างกรอง"
          detail={runs24.wash.length ? `ล่าสุด ${clockText(runs24.wash[runs24.wash.length - 1][0])}` : 'ยังไม่ได้ล้างในช่วงนี้'}
          control={<span className="num dvv">{runs24.wash.length} ครั้ง</span>}
        />
      </>
    )
  }

  const pump = summarizeDailyRuns(dailyRuns, 'pumpHrs')
  const chiller = summarizeDailyRuns(dailyRuns, 'chillerHrs')
  const wash = summarizeDailyRuns(dailyRuns, 'washHrs')
  const anyDaily = Boolean(pump || chiller || wash)

  return (
    <>
      <DeviceRow
        icon="pump"
        tone={pump ? 'pump' : 'off'}
        on={!!pump}
        title="ปั๊มน้ำ"
        detail={pump ? `รวม ${pump.total.toFixed(1)} ชม. (${pump.days} วัน)` : 'ยังไม่มีข้อมูลช่วงนี้'}
        control={<span className="num dvv">{pump ? `${pump.avg.toFixed(1)} ชม./วัน` : '—'}</span>}
      />
      <DeviceRow
        icon="cool"
        tone={chiller ? 'cool' : 'off'}
        on={!!chiller}
        title="ชิลเลอร์"
        detail={chiller ? `รวม ${chiller.total.toFixed(1)} ชม. (${chiller.days} วัน)` : 'ยังไม่มีข้อมูลช่วงนี้'}
        control={<span className="num dvv">{chiller ? `${chiller.avg.toFixed(1)} ชม./วัน` : '—'}</span>}
      />
      <DeviceRow
        icon="wash"
        tone={wash ? 'wash' : 'off'}
        on={!!wash}
        title="ล้างกรอง"
        detail={wash ? `รวม ${wash.total.toFixed(1)} ชม. (${wash.days} วัน)` : 'ยังไม่มีข้อมูลช่วงนี้'}
        control={<span className="num dvv">{wash ? `${wash.avg.toFixed(1)} ชม./วัน` : '—'}</span>}
      />
      {anyDaily && (
        <details className="gr-days">
          <summary>ดูรายวัน ({dailyRuns.length} วัน)</summary>
          <div className="gr-daylist">
            {[...dailyRuns].reverse().map((d) => (
              <div key={d.ts} className="gr-dayrow num">
                <span>{d.label}</span>
                <span>ปั๊ม {formatHours(d.pumpHrs)} · ชิลเลอร์ {formatHours(d.chillerHrs)} · ล้าง {formatHours(d.washHrs)}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  )
}

/** Power details rows: kWh split, total + cost, peak Watt timestamp, comparison or incomplete notice. */
export function PowerDetailsRows({ range, energy, powerPeak, unitPrice }: {
  range: RangeId
  energy: RangeEnergySummary | null
  powerPeak: PowerPeak | null
  unitPrice: number
}) {
  const costArchived = archived('powerCost')
  const { label } = RANGES[range]
  const hasEnergy = !!energy && energy.totalKwh !== null
  const incomplete = hasEnergy && (energy.hasGaps || energy.incompleteBefore || !energy.compare)
  const totalCost = !costArchived && hasEnergy ? (energy.costBaht ?? costBaht(energy.totalKwh!, unitPrice)) : null
  const totalText = hasEnergy
    ? totalCost !== null
      ? `${energy.totalKwh!.toFixed(1)} kWh · ประมาณ ${totalCost} บาท`
      : `${energy.totalKwh!.toFixed(1)} kWh`
    : null

  return (
    <div className="gr-pwr-meta">
      <List>
        {hasEnergy && (
          <>
            <KeyValueRow label="ปั๊มน้ำ" value={energy.pumpKwh !== null ? `${energy.pumpKwh.toFixed(1)} kWh` : '—'} numeric />
            <KeyValueRow label="ชิลเลอร์" value={energy.chillerKwh !== null ? `${energy.chillerKwh.toFixed(1)} kWh` : '—'} numeric />
            {totalText && <KeyValueRow label="รวมทั้งหมด" value={totalText} numeric />}
          </>
        )}
        {powerPeak !== null && (
          <KeyValueRow label="กำลังไฟสูงสุด" value={`${whenText(powerPeak.ts, range)} · ${Math.round(powerPeak.totalW)} W`} numeric />
        )}
        {hasEnergy && !incomplete && energy.compare && (
          <KeyValueRow
            label={`เทียบ ${label} ก่อน`}
            value={<StatusWord level={energy.compare.level}>{energy.compare.text}</StatusWord>}
          />
        )}
      </List>
      {incomplete && (
        <Note level="info">ข้อมูลไม่ครบบางช่วง</Note>
      )}
      {!costArchived && hasEnergy && (
        <p className="pcap gr-rate">
          <Phrases text={`ค่าไฟคิดจาก ${unitPrice.toFixed(2)} บาทต่อหน่วย แก้ได้ที่ ตั้งค่า › ค่าไฟต่อหน่วย ตัวเลขเป็นค่าประมาณ อาจไม่ตรงกับบิลการไฟฟ้า`} />
        </p>
      )}
    </div>
  )
}

/** Shared chart renderer (loading, error, empty power, or LineChart) used on /graph and /graph/full. */
export function GraphChartContent({ kind, range, data, band, unitPrice, table = true, showPowerHeader = false, showValueIcon = false, extraBelow }: {
  kind: GraphKind
  range: RangeId
  data: GraphData
  band?: [number, number]
  unitPrice: number
  table?: boolean
  showPowerHeader?: boolean
  showValueIcon?: boolean
  extraBelow?: ReactNode
}) {
  const meta = GRAPH_META[kind]
  const valueIcon = showValueIcon ? { name: meta.icon, tone: meta.tone } : undefined
  const runs = toRunsLanes(data.runs24, data.dailyRuns, range)

  if (data.loading) {
    return (
      <div className="cload" aria-busy="true">
        <Skeleton w="100%" h={220} r={12} />
        <Skeleton w="55%" h={18} />
      </div>
    )
  }

  if (data.error) {
    return (
      <div className="flex flex-col gap-3">
        <Note level="bad">โหลดกราฟไม่สำเร็จ</Note>
        <Button variant="secondary" onClick={data.retry}>ลองใหม่</Button>
      </div>
    )
  }

  if (kind === 'power') {
    const pumpSeries = finiteSeries(data.powerLines.pump)
    const chillerSeries = finiteSeries(data.powerLines.chiller)
    const hasLines = pumpSeries.length > 0 || chillerSeries.length > 0
    const hasEnergy = !!data.energy && data.energy.totalKwh !== null
    if (!hasEnergy && !hasLines) {
      return (
        <Empty
          icon="power"
          tone="off"
          title="ยังไม่มีข้อมูลไฟฟ้าช่วงนี้ ตรวจว่ามิเตอร์ไฟต่ออยู่"
        />
      )
    }
    const costArchived = archived('powerCost')
    const cost = !costArchived && hasEnergy ? (data.energy!.costBaht ?? costBaht(data.energy!.totalKwh!, unitPrice)) : null
    const showPowerHdr = showPowerHeader && hasEnergy && !!data.energy && data.energy.totalKwh !== null
    const showPowerIco = showValueIcon && showPowerHdr
    return (
      <div className="gbody">
        {showPowerHdr && data.energy && data.energy.totalKwh !== null && (
          <div className="gpwr">
            <span className="gpwr-main">
              {showPowerIco && (
                <span className="gpwr-ico" aria-hidden="true">
                  <Icon name={meta.icon} size={20} style="duo" tone={meta.tone} />
                </span>
              )}
              <b className="num">{data.energy.totalKwh.toFixed(1)} kWh</b>
              {cost !== null && <span className="gpwr-cost num">ประมาณ {cost} บาท</span>}
            </span>
            {!costArchived && <span className="pcap num">หน่วยละ {unitPrice.toFixed(2)} บาท</span>}
          </div>
        )}
        {hasLines ? (
          <LineChart
            series={pumpSeries}
            secondary={{ label: 'ชิลเลอร์', series: chillerSeries, gapMs: RANGES[range].gapMs }}
            primaryLabel="ปั๊มน้ำ"
            unit="W"
            label={meta.title}
            gapMs={RANGES[range].gapMs}
            runs={runs}
            table={table}
            valueIcon={showPowerIco ? undefined : valueIcon}
          />
        ) : (
          <Note level="info">ยังไม่มีประวัติกำลังไฟ (W) ช่วงนี้ · ดูสรุปหน่วยไฟด้านล่าง</Note>
        )}
        {extraBelow}
      </div>
    )
  }

  return (
    <>
      <LineChart
        series={finiteSeries(data.points)}
        band={band}
        unit={meta.unit}
        label={meta.title}
        gapMs={RANGES[range].gapMs}
        runs={runs}
        table={table}
        valueIcon={valueIcon}
      />
      {extraBelow}
    </>
  )
}
