// Energy per bucket (board ค2): the chiller (--brand) at the bottom, the water pump (--gold) on top.
// A meter that sent nothing for a bucket leaves that part out; it is not a zero.
import type { EnergyBar } from '@/domain/history'

const W = 326
const H = 160
const TOP = 6

export function BarChart({ bars, label }: { bars: EnergyBar[]; label: string }) {
  const kwh = (b: EnergyBar) => ((b.pumpWh ?? 0) + (b.chillerWh ?? 0)) / 1000
  const drawn = bars.filter((b) => b.pumpWh !== null || b.chillerWh !== null)
  const totals = drawn.map(kwh)
  const max = Math.max(0, ...totals)
  const slot = W / (bars.length || 1)
  const barW = Math.min(28, slot * 0.7)
  const scale = max > 0 ? (H - TOP) / max : 0
  const name = drawn.length
    ? `${label} ต่ำสุด ${Math.min(...totals).toFixed(1)} ถึงสูงสุด ${max.toFixed(1)} kWh ต่อแท่ง`
    : `${label} ยังไม่มีข้อมูล`

  return (
    <svg className="chart" viewBox={`0 -6 ${W} ${H + 12}`} role="img" aria-label={name}>
      <line x1="0" y1={H} x2={W} y2={H} style={{ stroke: 'var(--line)' }} />
      {bars.map((b, i) => {
        const x = i * slot + (slot - barW) / 2
        const chiller = ((b.chillerWh ?? 0) / 1000) * scale
        const pump = ((b.pumpWh ?? 0) / 1000) * scale
        return (
          <g key={b.ts}>
            {b.chillerWh !== null && (
              <rect data-bar="chiller" x={x} y={H - chiller} width={barW} height={chiller} rx="3" style={{ fill: 'var(--brand)' }} />
            )}
            {b.pumpWh !== null && (
              <rect data-bar="pump" x={x} y={H - chiller - pump} width={barW} height={pump} rx="3" style={{ fill: 'var(--gold)' }} />
            )}
          </g>
        )
      })}
    </svg>
  )
}
