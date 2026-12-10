// Board ค1: water temperature and pH over 6 h, 24 h or 7 days.
import { useQuery } from '@tanstack/react-query'
import { clockText } from '@/domain/format'
import { barLabel, DAY, HOUR, outOfRange, RANGES, rangeWindow, seriesStats, type RangeId } from '@/domain/history'
import { derivePond, type GaugeView } from '@/domain/pond'
import { useTb } from '@/tb/context'
import type { Bucket } from '@/tb/queries'
import { LoadError } from '@/app/theme'
import { Icon, type IconName } from '@/ui/legacy/Icon'
import { MiniChart } from '@/ui/legacy/MiniChart'
import { Phrases } from '@/ui/Phrases'
import { SecH } from '@/ui/legacy/SecH'
import { Tag } from '@/ui/legacy/Tag'
import { qk } from '@/app/queryKeys'

const KEYS = ['pt100_temp_c', 'water_temp_c', 'water_ph']

type Series = Record<string, Bucket[]>

interface WaterData {
  start: number
  end: number
  avg: Series
  min: Series
  max: Series
  temp: GaugeView
  ph: GaugeView
}

export function WaterGraph({ deviceId, range }: { deviceId: string; range: RangeId }) {
  const tb = useTb()
  const q = useQuery({
    queryKey: qk.graph(deviceId, range, 'water'),
    staleTime: 60_000,
    queryFn: async (): Promise<WaterData> => {
      const now = Date.now()
      const { start, end } = rangeWindow(range, now)
      const ask = (agg: 'AVG' | 'MIN' | 'MAX') => tb.aggHistory(deviceId, KEYS, start, end, RANGES[range].bucketMs, agg)
      const [avg, min, max, snapshot] = await Promise.all([ask('AVG'), ask('MIN'), ask('MAX'), tb.snapshot(deviceId)])
      const view = derivePond(snapshot, [], now)
      return { start, end, avg, min, max, temp: view.temp, ph: view.ph }
    },
  })
  if (q.data) return <WaterCards data={q.data} range={range} />
  if (q.isError) return <LoadError title="โหลดกราฟไม่สำเร็จ" onRetry={() => void q.refetch()} />
  return <div className="empty" role="status"><p>กำลังโหลดกราฟ…</p></div>
}

interface Measure {
  id: string
  title: string
  icon: IconName
  gauge: GaugeView
  key: string
  fmt: (v: number) => string
  bandLabels: [string, string]
  height: number
}

function WaterCards({ data, range }: { data: WaterData; range: RangeId }) {
  const { bucketMs, label } = RANGES[range]
  // same choice as the gauge on the pond page: the PT100 while it has data, else the pH head's own sensor
  const tempKey = (data.avg.pt100_temp_c ?? []).length > 0 ? 'pt100_temp_c' : 'water_temp_c'
  const measures: Measure[] = [
    {
      id: 'temp', title: 'อุณหภูมิน้ำ', icon: 'temp', gauge: data.temp, key: tempKey, height: 160,
      fmt: (v) => `${v.toFixed(1)}°`,
      bandLabels: [`${data.temp.range[0]}°`, `${data.temp.range[1]}°`],
    },
    {
      id: 'ph', title: 'ค่า pH', icon: 'drop', gauge: data.ph, key: 'water_ph', height: 110,
      fmt: (v) => v.toFixed(1),
      bandLabels: [data.ph.range[0].toFixed(1), data.ph.range[1].toFixed(1)],
    },
  ]
  const rows = measures.map((m) => {
    const avg = data.avg[m.key] ?? []
    const min = data.min[m.key] ?? []
    const max = data.max[m.key] ?? []
    const stats = seriesStats(avg, min, max)
    const spans = outOfRange(min, max, m.gauge.range, bucketMs).map((s) => ({ ...s, end: Math.min(s.end, data.end) }))
    return { m, avg, stats, spans }
  })
  const anyData = rows.some((r) => r.stats !== null)
  const spans = rows
    .flatMap((r) => r.spans.map((s) => ({ ...s, m: r.m })))
    .sort((a, b) => a.start - b.start)

  return (
    <>
      {rows.map(({ m, avg, stats, spans: own }) => {
        const range2 = `${m.fmt(m.gauge.range[0])} ถึง ${m.fmt(m.gauge.range[1])}`
        const chartLabel = `กราฟ${m.title} ${label} ${
          stats ? `อยู่ระหว่าง ${m.fmt(stats.min)} ถึง ${m.fmt(stats.max)}` : 'ยังไม่มีข้อมูล'
        }${stats ? (own.length ? ` ออกนอกช่วงปกติ ${own.length} ครั้ง` : ' อยู่ในช่วงปกติตลอด') : ''} ช่วงปกติ ${range2}`
        return (
          <section key={m.id} className="card" style={{ gap: 14 }} aria-labelledby={`g-${m.id}`}>
            <div className="phead canwrap">
              <span className="circ c40 bg-s2"><Icon name={m.icon} size={22} /></span>
              <h3 id={`g-${m.id}`} aria-level={2}><Phrases text={m.title} /></h3>
              {!stats ? <Tag level="off"><Phrases text="ยังไม่มีข้อมูลช่วงนี้" /></Tag>
                : own.length === 0 ? <Tag level="ok"><Phrases text={`ปกติตลอด ${label}`} /></Tag>
                  : <Tag level="warn"><Phrases text={`ออกนอกช่วง ${own.length} ครั้ง`} /></Tag>}
            </div>
            <MiniChart
              points={avg} range={m.gauge.range} gapMs={2 * bucketMs} start={data.start} end={data.end}
              label={chartLabel} unit="" height={m.height} bandLabels={m.bandLabels}
            />
            <Axis start={data.start} end={data.end} range={range} />
            {!m.gauge.rangeSet && (
              <span className="when"><Phrases text={`ช่วงปกติ ${range2} · ยังไม่ได้ตั้ง`} /></span>
            )}
            <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(5.5rem, 1fr))' }}>
              {([['ต่ำสุด', stats?.min], ['เฉลี่ย', stats?.avg], ['สูงสุด', stats?.max]] as const).map(([name, v]) => (
                <div key={name}>
                  <span className="when">{name}</span>
                  <div className="big">{v === undefined ? '–' : m.fmt(v)}</div>
                </div>
              ))}
            </div>
          </section>
        )
      })}
      <section className="sec">
        <SecH title="ช่วงที่ออกนอกช่วงปกติ" />
        {!anyData ? (
          <div className="note"><Icon name="info" size={22} /><span><Phrases text="ยังไม่มีข้อมูลช่วงนี้ จึงยังบอกไม่ได้ว่ามีช่วงไหนออกนอกช่วงปกติ" /></span></div>
        ) : spans.length === 0 ? (
          <div className="note ok"><Icon name="ccheck" size={22} /><span><Phrases text={`${label} นี้ไม่มีช่วงไหนออกนอกช่วงปกติ`} /></span></div>
        ) : (
          <div className="list">
            {spans.map((s) => (
              <div key={`${s.m.id}-${s.start}`} className="row">
                <span className="circ c40 bg-warn"><Icon name={s.m.icon} size={22} /></span>
                <span className="rt">
                  <b><Phrases text={`${s.side === 'high' ? 'สูงกว่าปกติ' : 'ต่ำกว่าปกติ'} · ${s.m.fmt(s.worst)}`} /></b>
                  <small><Phrases text={s.m.title} /></small>
                  <small><Phrases text={`${when(s.start, range)} – ${when(s.end, range)}`} /></small>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

/** a time on a span: the clock, with the day's name in front on the 7 day view */
function when(ts: number, range: RangeId): string {
  return range === '7d' ? `${barLabel(ts, DAY)} ${clockText(ts)}` : clockText(ts)
}

/** Day names under the 7 day view, otherwise the start, the middle and the end of the range. */
function Axis({ start, end, range }: { start: number; end: number; range: RangeId }) {
  const marks =
    range === '7d'
      ? Array.from({ length: 7 }, (_, k) => barLabel(start + k * DAY, DAY))
      : [start, (start + end) / 2, end].map((ts) => barLabel(ts, HOUR))
  return (
    <div className="axis">
      {marks.map((m, i) => <span key={i}>{m}</span>)}
    </div>
  )
}
