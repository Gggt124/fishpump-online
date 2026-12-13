import type { ReactNode } from 'react'
import { pondLook } from '@/app/shells/customerChrome'
import { barLabel, costBaht, type EnergyBar, type RangeEnergySummary } from '@/domain/energy'
import { clockText, durationText } from '@/domain/format'
import { DAY, RANGES, type RangeId, type SeriesStats, type Span as OutSpan } from '@/domain/history'
import { spanSeconds, type DailyRunHours } from '@/domain/runs'
import type { GraphData, GraphKind } from '@/pond/useGraphData'
import { sortedPonds, type PondItem } from '@/pond/usePonds'
import type { Runs } from '@/pond/useRuns'
import { pondName } from '@/tb/queries'
import { BarChart } from '@/ui/BarChart'
import { Button } from '@/ui/Button'
import { Empty, Skeleton } from '@/ui/Feedback'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { LineChart } from '@/ui/LineChart'
import { KeyValueRow, List, OptionRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/Sheet'
import { StatusWord } from '@/ui/StatusWord'
import { DeviceRow } from '@/ui/Widget'

export const RANGE_KEY = 'fp.range'
const RANGE_IDS = Object.keys(RANGES) as RangeId[]

export const GRAPH_META: Record<GraphKind, { title: string; icon: 'temp' | 'ph' | 'power'; tone: 'temp' | 'ph' | 'power'; unit: string }> = {
  temp: { title: 'อุณหภูมิน้ำ', icon: 'temp', tone: 'temp', unit: '°C' },
  ph: { title: 'ค่า pH', icon: 'ph', tone: 'ph', unit: 'pH' },
  power: { title: 'ไฟฟ้า', icon: 'power', tone: 'power', unit: 'kWh' },
}

export const METRIC_OPTIONS: Array<{ value: GraphKind; text: string; icon: IconName; tone: Tone }> = [
  { value: 'temp', text: 'อุณหภูมิ', icon: 'temp', tone: 'temp' },
  { value: 'ph', text: 'pH', icon: 'ph', tone: 'ph' },
  { value: 'power', text: 'ไฟฟ้า', icon: 'power', tone: 'power' },
]

export const RANGE_OPTIONS: Array<{ value: RangeId; text: string }> = RANGE_IDS.map((id) => ({
  value: id,
  text: RANGES[id].label,
}))

export function parseKind(raw: string | null): GraphKind {
  if (raw === 'ph' || raw === 'power' || raw === 'temp') return raw
  return 'temp'
}

export function parseRange(raw: string | null): RangeId | null {
  return RANGE_IDS.find((id) => id === raw) ?? null
}

export function savedRange(): RangeId {
  try {
    return parseRange(sessionStorage.getItem(RANGE_KEY)) ?? '24h'
  } catch {
    return '24h'
  }
}

export function saveRange(id: RangeId): void {
  try {
    sessionStorage.setItem(RANGE_KEY, id)
  } catch {
    // private mode or blocked storage: range still updates in URL
  }
}

export function resolveRange(param: string | null): RangeId {
  return parseRange(param) ?? savedRange()
}

export function fmtMetric(kind: 'temp' | 'ph', value: number): string {
  return kind === 'temp' ? `${value.toFixed(1)}°` : value.toFixed(1)
}

export function fmtBand(kind: 'temp' | 'ph', band: [number, number]): string {
  return kind === 'temp' ? `${band[0]}–${band[1]}°` : `${band[0].toFixed(1)}–${band[1].toFixed(1)}`
}

export function whenText(ts: number, range: RangeId): string {
  if (range === '24h') return clockText(ts)
  return `${barLabel(ts, DAY, range)} ${clockText(ts)}`
}

export function toRunsLanes(runs24: Runs | null, range: RangeId) {
  if (range !== '24h' || !runs24) return undefined
  return [
    { label: 'ปั๊มน้ำ', icon: 'pump' as const, tone: 'pump' as const, spans: runs24.pump },
    { label: 'ชิลเลอร์', icon: 'cool' as const, tone: 'cool' as const, spans: runs24.chiller },
    { label: 'ล้างกรอง', icon: 'wash' as const, tone: 'wash' as const, ticks: true, spans: runs24.wash },
  ]
}

export function finiteSeries(points: GraphData['points']): Array<{ ts: number; value: number }> {
  return points.filter((p): p is { ts: number; value: number } => typeof p.value === 'number' && Number.isFinite(p.value))
}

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
export function WaterStatsStrip({ kind, stats, band }: {
  kind: 'temp' | 'ph'
  stats: SeriesStats | null
  band?: [number, number]
}) {
  const items: Array<[string, number | undefined]> = [
    ['ต่ำสุด', stats?.min],
    ['เฉลี่ย', stats?.avg],
    ['สูงสุด', stats?.max],
  ]
  return (
    <dl className="wsum">
      {items.map(([label, v]) => {
        const out = v !== undefined && band !== undefined && (v < band[0] || v > band[1])
        return (
          <div key={label}>
            <dt className="pcap">{label}</dt>
            <dd className={`num${out ? ' bad' : ''}`}>{v === undefined ? '–' : fmtMetric(kind, v)}</dd>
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
            <span className="rico">
              <Icon name={kind} size={22} style="duo" tone="warn" />
            </span>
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

function summarizeDaily(days: DailyRunHours[], key: 'pumpHrs' | 'chillerHrs' | 'washHrs') {
  const valid = days.map((d) => d[key]).filter((v): v is number => v !== null && Number.isFinite(v))
  if (valid.length === 0) return null
  const total = valid.reduce((a, b) => a + b, 0)
  return { avg: total / valid.length, total, days: valid.length }
}

function fmtHours(hrs: number | null): string {
  return hrs === null ? '–' : `${hrs.toFixed(1)} ชม.`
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

  const pump = summarizeDaily(dailyRuns, 'pumpHrs')
  const chiller = summarizeDaily(dailyRuns, 'chillerHrs')
  const wash = summarizeDaily(dailyRuns, 'washHrs')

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
      {dailyRuns.length > 0 && (
        <details className="gr-days">
          <summary>ดูรายวัน ({dailyRuns.length} วัน)</summary>
          <div className="gr-daylist">
            {[...dailyRuns].reverse().map((d) => (
              <div key={d.ts} className="gr-dayrow num">
                <span>{d.label}</span>
                <span>ปั๊ม {fmtHours(d.pumpHrs)} · ชิลเลอร์ {fmtHours(d.chillerHrs)} · ล้าง {fmtHours(d.washHrs)}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  )
}

/** Power details rows: unit price, peak/low bars, and prior-period comparison or incomplete notice. */
export function PowerDetailsRows({ range, energy, bars, unitPrice }: {
  range: RangeId
  energy: RangeEnergySummary
  bars: EnergyBar[]
  unitPrice: number
}) {
  const { label, energyBucketMs } = RANGES[range]
  const drawn = bars
    .filter((b) => b.pumpWh !== null || b.chillerWh !== null)
    .map((b) => ({ label: barLabel(b.ts, energyBucketMs, range), kwh: ((b.pumpWh ?? 0) + (b.chillerWh ?? 0)) / 1000 }))
  const most = drawn.length > 0 ? drawn.reduce((a, b) => (b.kwh > a.kwh ? b : a), drawn[0]) : null
  const least = drawn.length > 0 ? drawn.reduce((a, b) => (b.kwh < a.kwh ? b : a), drawn[0]) : null
  const incomplete = energy.hasGaps || energy.incompleteBefore || !energy.compare

  return (
    <div className="gr-pwr-meta">
      <List>
        <KeyValueRow label="ปั๊มน้ำ" value={energy.pumpKwh !== null ? `${energy.pumpKwh.toFixed(1)} kWh` : '—'} numeric />
        <KeyValueRow label="ชิลเลอร์" value={energy.chillerKwh !== null ? `${energy.chillerKwh.toFixed(1)} kWh` : '—'} numeric />
        {drawn.length > 1 && most && <KeyValueRow label="ใช้มากที่สุด" value={`${most.label} · ${most.kwh.toFixed(1)} kWh`} numeric />}
        {drawn.length > 1 && least && <KeyValueRow label="ใช้น้อยที่สุด" value={`${least.label} · ${least.kwh.toFixed(1)} kWh`} numeric />}
        {!incomplete && energy.compare && (
          <KeyValueRow
            label={`เทียบ ${label} ก่อน`}
            value={<StatusWord level={energy.compare.level}>{energy.compare.text}</StatusWord>}
          />
        )}
      </List>
      {incomplete && (
        <Note level="info">ข้อมูลไม่ครบบางช่วง</Note>
      )}
      <p className="pcap gr-rate">
        <Phrases text={`ค่าไฟคิดจาก ${unitPrice.toFixed(2)} บาทต่อหน่วย แก้ได้ที่ ตั้งค่า › ค่าไฟต่อหน่วย ตัวเลขเป็นค่าประมาณ อาจไม่ตรงกับบิลการไฟฟ้า`} />
      </p>
    </div>
  )
}

/** Shared chart renderer (loading, error, empty power, BarChart, or LineChart) used on /graph and /graph/full. */
export function GraphChartContent({ kind, range, data, band, unitPrice, table = true, showPowerHeader = false, extraBelow }: {
  kind: GraphKind
  range: RangeId
  data: GraphData
  band?: [number, number]
  unitPrice: number
  table?: boolean
  showPowerHeader?: boolean
  extraBelow?: ReactNode
}) {
  const meta = GRAPH_META[kind]
  const label = RANGES[range].label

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
    if (!data.energy || data.energy.totalKwh === null) {
      return (
        <Empty
          icon="power"
          tone="off"
          title="ยังไม่มีข้อมูลไฟฟ้าช่วงนี้ ตรวจว่ามิเตอร์ไฟต่ออยู่"
        />
      )
    }
    const cost = data.energy.costBaht ?? costBaht(data.energy.totalKwh, unitPrice)
    return (
      <div className="gbody">
        {showPowerHeader && (
          <div className="gpwr">
            <span className="gpwr-main">
              <b className="num">{data.energy.totalKwh.toFixed(1)} kWh</b>
              <span className="gpwr-cost num">ประมาณ {cost} บาท</span>
            </span>
            <span className="pcap num">หน่วยละ {unitPrice.toFixed(2)} บาท</span>
          </div>
        )}
        <BarChart bars={data.bars} label={`กราฟแท่ง${meta.title} ${label}`} rangeId={range} />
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
        runs={toRunsLanes(data.runs24, range)}
        table={table}
      />
      {extraBelow}
    </>
  )
}
