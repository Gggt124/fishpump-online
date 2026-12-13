import { barLabel, type EnergyBar } from '@/domain/energy'
import type { RangeId } from '@/domain/history'
import { Empty } from './Feedback'

const W = 326
const H = 160
const AX_H = 18
const TOP = 6
const GAP = 2
const DAY_MS = 24 * 3_600_000

/** Doc 2 5.7: energy per bucket in the power colour, 4px round tops, 2px gaps. The chiller is at the bottom, the water pump on top.
 *  A meter that sent nothing for a bucket leaves that part out; it is not a zero. */
export function BarChart({ bars, label, rangeId }: { bars: EnergyBar[]; label: string; rangeId?: RangeId }) {
  const drawn = bars.filter((b) => b.pumpWh !== null || b.chillerWh !== null)
  if (drawn.length === 0) return <Empty icon="chart2" tone="off" title="ยังไม่มีข้อมูล" />

  const totals = drawn.map((b) => ((b.pumpWh ?? 0) + (b.chillerWh ?? 0)) / 1000)
  const max = Math.max(0, ...totals)
  const slot = W / bars.length
  const barW = Math.max(1, Math.min(28, slot - GAP))
  const scale = max > 0 ? (H - TOP) / max : 0
  const name = `${label} ต่ำสุด ${Math.min(...totals).toFixed(1)} ถึงสูงสุด ${max.toFixed(1)} kWh ต่อแท่ง`

  const bucketMs = bars.length >= 2 ? Math.max(1, bars[1].ts - bars[0].ts) : (rangeId === '7d' || rangeId === '30d' ? DAY_MS : 3_600_000)
  const effectiveRange: RangeId | undefined = rangeId ?? (bucketMs >= DAY_MS ? (bars.length > 10 ? '30d' : '7d') : undefined)
  const step = bars.length > 12 ? Math.ceil(bars.length / 6) : 1
  const showLabel = (i: number) =>
    bars.length <= 12 ||
    i === 0 ||
    i === bars.length - 1 ||
    (i % step === 0 && bars.length - 1 - i >= Math.ceil(step / 2))

  return (
    <div className="bc">
      <svg viewBox={`0 0 ${W} ${H + AX_H}`} role="img" aria-label={name}>
        <line className="ax" x1="0" y1={H} x2={W} y2={H} />
        {bars.map((b, i) => {
          const x = i * slot + (slot - barW) / 2
          const chiller = ((b.chillerWh ?? 0) / 1000) * scale
          const pump = ((b.pumpWh ?? 0) / 1000) * scale
          return (
            <g key={b.ts} data-bar-col={i}>
              {b.chillerWh !== null && <rect className="b1" data-bar="chiller" x={x} y={H - chiller} width={barW} height={chiller} rx="4" />}
              {b.pumpWh !== null && <rect className="b2" data-bar="pump" x={x} y={H - chiller - pump} width={barW} height={pump} rx="4" />}
            </g>
          )
        })}
        <g aria-hidden="true">
          {bars.map((b, i) => {
            if (!showLabel(i)) return null
            const x = i * slot + (slot - barW) / 2
            const cx = i * slot + slot / 2
            const anchor = bars.length > 1 && cx < 16 ? 'start' : bars.length > 1 && cx > W - 16 ? 'end' : 'middle'
            const tx = anchor === 'start' ? Math.max(0, x) : anchor === 'end' ? Math.min(W, x + barW) : cx
            return (
              <text key={b.ts} className="bc-lbl" x={tx} y={H + 13} textAnchor={anchor}>
                {barLabel(b.ts, bucketMs, effectiveRange)}
              </text>
            )
          })}
        </g>
      </svg>
      <div className="bc-k">
        <span><i className="b1" aria-hidden="true" />ชิลเลอร์</span>
        <span><i className="b2" aria-hidden="true" />ปั๊มน้ำ</span>
      </div>
    </div>
  )
}
