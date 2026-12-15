import { durationText } from '@/domain/format'

export interface CoolingChartPoint {
  tempC: number
  pct: number
}

const W = 340
const H = 150
const DEFAULT_TICKS = [24, 26, 28, 30, 32] as const

/** Accessible SVG cooling curve chart (`24°–32°` X axis, `0–100%` Y axis) using semantic F CSS variables. */
export function CoolingCurveChart({
  points,
  minOffSec,
}: {
  points: CoolingChartPoint[]
  minOffSec?: number | null
}) {
  const sorted = [...points].sort((a, b) => a.tempC - b.tempC)
  const minTemp = sorted.length ? Math.min(24, Math.floor(sorted[0].tempC)) : 24
  const maxTemp = sorted.length ? Math.max(32, Math.ceil(sorted[sorted.length - 1].tempC)) : 32
  const span = Math.max(1, maxTemp - minTemp)

  const x = (tempC: number) => Math.max(0, Math.min(W, ((tempC - minTemp) / span) * W))
  const y = (pct: number) => H - (Math.max(0, Math.min(100, pct)) / 100) * (H - 12) - 6

  const coords = sorted.map((p) => ({ cx: x(p.tempC), cy: y(p.pct), tempC: p.tempC, pct: p.pct }))
  const pathPoints =
    coords.length > 0
      ? [
          `0,${coords[0].cy.toFixed(1)}`,
          ...coords.map((c) => `${c.cx.toFixed(1)},${c.cy.toFixed(1)}`),
          `${W},${coords[coords.length - 1].cy.toFixed(1)}`,
        ].join(' ')
      : ''

  const areaPoints = coords.length > 0 ? `0,${H} ${pathPoints} ${W},${H}` : ''

  const ticks = minTemp === 24 && maxTemp === 32
    ? [...DEFAULT_TICKS]
    : Array.from({ length: 5 }, (_, i) => Math.round((minTemp + (span * i) / 4) * 10) / 10)

  const summary = sorted.length >= 2
    ? `กราฟความเย็น ${sorted.length} จุด ตั้งแต่ ${sorted[0].tempC.toFixed(1)}° (${sorted[0].pct}%) ถึง ${sorted[sorted.length - 1].tempC.toFixed(1)}° (${sorted[sorted.length - 1].pct}%)${minOffSec ? ` พักคอมเพรสเซอร์ ${durationText(minOffSec)}` : ''}`
    : 'กราฟความเย็นตามอุณหภูมิน้ำ'

  return (
    <div className="shop-curve">
      <div className="shop-curve-hd">
        <span>แรงทำความเย็น</span>
        <span>ตามอุณหภูมิน้ำ</span>
      </div>
      <div className="shop-curve-plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="shop-curve-svg">
          {[0, 50, 100].map((pct) => {
            const yy = y(pct)
            return (
              <line
                key={pct}
                x1="0"
                y1={yy}
                x2={W}
                y2={yy}
                className={pct === 50 ? 'shop-curve-grid dash' : 'shop-curve-grid'}
              />
            )
          })}
          {areaPoints && <polygon points={areaPoints} className="shop-curve-area" />}
          {pathPoints && <polyline points={pathPoints} className="shop-curve-line" />}
          {coords.map((c, i) => (
            <circle key={i} cx={c.cx} cy={c.cy} r="5" className="shop-curve-dot" />
          ))}
        </svg>
      </div>
      <div className="shop-curve-x num" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t}>{`${t}°`}</span>
        ))}
      </div>
      <div className="shop-curve-ycap num" aria-hidden="true">
        <span>ล่างสุด 0%</span>
        <span>บนสุด 100%</span>
      </div>
    </div>
  )
}
