// Board ค2: energy used by the water pump and the chiller, and what it costs.
import { useQuery } from '@tanstack/react-query'
import { barLabel, compareText, costBaht, DAY, energyBars, hasGaps, HOUR, RANGES, rangeWindow, totalKwh, type EnergyBar, type RangeId } from '@/domain/history'
import { useDisplay } from '@/settings/useDisplay'
import { useTb } from '@/tb/context'
import type { Bucket } from '@/tb/queries'
import { LoadError } from '@/app/theme'
import { BarChart } from '@/ui/legacy/BarChart'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { qk } from '@/app/queryKeys'

const KEYS = ['pump_energy_wh', 'chiller_energy_wh']

interface Meter { min: Bucket[]; max: Bucket[] }

interface PowerData {
  start: number
  end: number
  bars: EnergyBar[]
  before: EnergyBar[]
}

export function PowerGraph({ deviceId, range }: { deviceId: string; range: RangeId }) {
  const tb = useTb()
  const q = useQuery({
    queryKey: qk.graph(deviceId, range, 'power'),
    staleTime: 60_000,
    queryFn: async (): Promise<PowerData> => {
      const now = Date.now()
      const { spanMs, energyBucketMs } = RANGES[range]
      // hourly bars start on the hour; the 7 day window already starts at midnight
      const start = energyBucketMs === HOUR ? Math.floor((now - spanMs) / HOUR) * HOUR : rangeWindow(range, now).start
      const end = now
      // the stretch before is exactly as long as this window, so the two totals can be compared
      const prevStart = start - (end - start)
      const bars = async (from: number, to: number): Promise<EnergyBar[]> => {
        const ask = (agg: 'MIN' | 'MAX') => tb.aggHistory(deviceId, KEYS, from, to, energyBucketMs, agg)
        const [min, max] = await Promise.all([ask('MIN'), ask('MAX')])
        const meter = (key: string): Meter => ({ min: min[key] ?? [], max: max[key] ?? [] })
        return energyBars(from, to, energyBucketMs, meter('pump_energy_wh'), meter('chiller_energy_wh'))
      }
      const [current, before] = await Promise.all([bars(start, end), bars(prevStart, start)])
      return { start, end, bars: current, before }
    },
  })
  if (q.data) return <PowerCards data={q.data} range={range} />
  if (q.isError) return <LoadError title="โหลดกราฟไม่สำเร็จ" onRetry={() => void q.refetch()} />
  return <div className="empty" role="status"><p>กำลังโหลดกราฟ…</p></div>
}

function sumKwh(bars: EnergyBar[], part: 'pumpWh' | 'chillerWh'): number | null {
  const got = bars.map((b) => b[part]).filter((v): v is number => v !== null)
  return got.length ? got.reduce((a, b) => a + b, 0) / 1000 : null
}

const kwhText = (v: number | null) => (v === null ? '–' : v.toFixed(1))

function PowerCards({ data, range }: { data: PowerData; range: RangeId }) {
  const { display } = useDisplay()
  const { label, energyBucketMs } = RANGES[range]
  const total = totalKwh(data.bars)
  if (total === null) {
    return (
      <div className="note">
        <Icon name="info" size={22} />
        <span><Phrases text="ยังไม่มีข้อมูลไฟฟ้าช่วงนี้ ตรวจว่ามิเตอร์ไฟต่ออยู่" /></span>
      </div>
    )
  }
  const daily = energyBucketMs >= DAY
  const drawn = data.bars
    .filter((b) => b.pumpWh !== null || b.chillerWh !== null)
    .map((b) => ({ label: barLabel(b.ts, energyBucketMs), kwh: ((b.pumpWh ?? 0) + (b.chillerWh ?? 0)) / 1000 }))
  const most = drawn.reduce((a, b) => (b.kwh > a.kwh ? b : a), drawn[0])
  const least = drawn.reduce((a, b) => (b.kwh < a.kwh ? b : a), drawn[0])
  // a hole in either window makes both totals too low by an unknown amount, so they are not compared
  const gaps = hasGaps(data.bars, data.before)
  const versus = gaps ? null : compareText(total, totalKwh(data.before))
  const title = `ไฟที่ใช้${daily ? 'รายวัน' : 'รายชั่วโมง'}`
  const marks = daily
    ? data.bars.map((b) => barLabel(b.ts, energyBucketMs))
    : [data.bars[0], data.bars[Math.floor(data.bars.length / 2)], data.bars[data.bars.length - 1]].map((b) => barLabel(b.ts, energyBucketMs))

  return (
    <>
      <section className="g2">
        <div className="card">
          <span className="when"><Phrases text={`ไฟที่ใช้ ${label}`} /></span>
          <span className="big">{total.toFixed(1)}<small>kWh</small></span>
          {gaps && <span className="when"><Phrases text="ข้อมูลไม่ครบบางช่วง" /></span>}
        </div>
        <div className="card">
          <span className="when"><Phrases text="ค่าไฟประมาณ" /></span>
          <span className="big">{costBaht(total, display.unitPrice)}<small>บาท</small></span>
        </div>
      </section>
      <section className="card" style={{ gap: 14 }} aria-labelledby="g-energy">
        <div className="phead canwrap">
          <span className="circ c40 bg-gold"><Icon name="zap" size={22} /></span>
          <h3 id="g-energy" aria-level={2}>{title}</h3>
        </div>
        <BarChart bars={data.bars} label={`กราฟแท่ง${title} ${label}`} />
        <div className="axis">{marks.map((m, i) => <span key={i}>{m}</span>)}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 20, rowGap: 6, fontSize: '.9375rem', color: 'var(--ink2)' }}>
          <Legend color="var(--brand)" text={`Chiller ${kwhText(sumKwh(data.bars, 'chillerWh'))} kWh`} />
          <Legend color="var(--gold)" text={`ปั๊มน้ำ ${kwhText(sumKwh(data.bars, 'pumpWh'))} kWh`} />
        </div>
      </section>
      {(drawn.length > 1 || versus) && (
        <section className="card" style={{ gap: 0 }}>
          {drawn.length > 1 && <Row name="ใช้มากที่สุด" value={`${most.label} ${most.kwh.toFixed(1)} kWh`} />}
          {drawn.length > 1 && <Row name="ใช้น้อยที่สุด" value={`${least.label} ${least.kwh.toFixed(1)} kWh`} />}
          {versus && <Row name={`เทียบ ${label} ก่อน`} value={versus.text} color={versus.level === 'ok' ? 'var(--ok)' : 'var(--warn)'} />}
        </section>
      )}
      <p className="when">
        <Phrases
          text={`ค่าไฟคิดจาก ${display.unitPrice.toFixed(2)} บาทต่อหน่วย แก้ได้ที่ ตั้งค่า › ค่าไฟต่อหน่วย ตัวเลขเป็นค่าประมาณ อาจไม่ตรงกับบิลการไฟฟ้า`}
        />
      </p>
    </>
  )
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: 4, background: color, flex: 'none' }} />
      <span><Phrases text={text} /></span>
    </span>
  )
}

function Row({ name, value, color }: { name: string; value: string; color?: string }) {
  return (
    <div className="kv">
      <span><Phrases text={name} /></span>
      <b style={color ? { color } : undefined}><Phrases text={value} /></b>
    </div>
  )
}
