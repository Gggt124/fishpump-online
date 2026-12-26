import { useId } from 'react'
import { clockText } from '@/domain/format'
import { Empty } from './Feedback'
import { finitePoints, fmtNum, segmentsOf } from './chartMath'

/** a sample: the same shape as the data layer's TsValue, declared here so ui/ stays free of @/tb */
type TsValue = { ts: number; value: unknown }

const W = 326

/** the left end of a 24 h chart: "เมื่อวาน 21:45" when it is the day before, else the clock */
function edge(start: number, end: number): string {
  const a = new Date(start), b = new Date(end)
  const clock = clockText(start).replace(' น.', '')
  return a.toDateString() === b.toDateString() ? clock : `เมื่อวาน ${clock}`
}

/** Doc 2 5.7: 2px accent line over a faint fill, the normal range as a chart-band, time labels at both ends. */
export function MiniChart({ points, range, gapMs, start, end, label, unit, height = 120, bandLabels }: {
  points: TsValue[]
  range: [number, number]
  /** two points further apart than this are a gap */
  gapMs: number
  start: number
  end: number
  label: string
  unit: string
  /** drawing height in px (made rem) */
  height?: number
  /** text for the band in the key, instead of the range with its unit */
  bandLabels?: [string, string]
}) {
  const gid = useId()
  const hotId = `${gid.replace(/:/g, '')}hot`
  const H = height
  const pts = finitePoints(points)
  if (pts.length === 0) return <Empty icon="chart" tone="off" title="ยังไม่มีข้อมูล" />

  const values = pts.map((p) => p.value)
  const span = range[1] - range[0] || 1
  const lo = Math.min(range[0], ...values) - span * 0.6
  const hi = Math.max(range[1], ...values) + span * 0.6
  const x = (ts: number) => Math.min(W, Math.max(0, ((ts - start) / (end - start || 1)) * W))
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H

  const segments = segmentsOf(pts, gapMs)
  const gaps: Array<[number, number, number, number]> = []
  for (let i = 1; i < segments.length; i++) {
    const a = segments[i - 1][segments[i - 1].length - 1]
    const b = segments[i][0]
    gaps.push([x(a.ts), y(a.value), x(b.ts), y(b.value)])
  }
  const last = pts[pts.length - 1]
  if (end - last.ts > gapMs) gaps.push([x(last.ts), y(last.value), W, y(last.value)])

  const bandText = bandLabels ? `${bandLabels[0]}–${bandLabels[1]}` : `${fmtNum(range[0])}–${fmtNum(range[1])} ${unit}`
  const name = `${label} ล่าสุด ${fmtNum(last.value)} ${unit} ช่วงปกติ ${bandText}`
  const line = (seg: typeof pts) => seg.map((p) => `${x(p.ts).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const anyOut = pts.some((p) => p.value > range[1] || p.value < range[0])
  const sig = `${pts.length}:${last.ts}:${last.value}`

  return (
    <div className="mc">
      <span className="mc-k">
        <i aria-hidden="true" />
        ช่วงปกติ <span className="num">{bandText}</span>
      </span>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={name}
        style={{ height: `${H / 16}rem` }}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="mc-s1" />
            <stop offset="1" className="mc-s2" />
          </linearGradient>
        </defs>
        {anyOut && (
          <clipPath id={hotId}>
            <rect x="0" y="0" width={W} height={Math.max(0, y(range[1]))} />
            <rect x="0" y={y(range[0])} width={W} height={Math.max(0, H - y(range[0]))} />
          </clipPath>
        )}
        <rect className="bd" x="0" y={y(range[1])} width={W} height={Math.max(0, y(range[0]) - y(range[1]))} />
        <g key={sig} className="draw">
          {segments.map((seg, i) =>
            seg.length > 1 ? (
              <g key={i}>
                <polygon className="fl" points={`${x(seg[0].ts).toFixed(1)},${H} ${line(seg)} ${x(seg[seg.length - 1].ts).toFixed(1)},${H}`} fill={`url(#${gid})`} />
                <polyline className="ln" data-line="" points={line(seg)} />
                {anyOut && <polyline className="ln hot" data-hot="" clipPath={`url(#${hotId})`} points={line(seg)} />}
              </g>
            ) : (
              <circle key={i} className="pt" data-dot="" cx={x(seg[0].ts)} cy={y(seg[0].value)} r="2" />
            ),
          )}
        </g>
        {gaps.map(([x1, y1, x2, y2], i) => (
          <line key={i} className="gp" data-gap="" x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
      </svg>
      <div className="mc-t">
        <span className="num">{edge(start, end)}</span>
        <span className="num">ตอนนี้</span>
      </div>
    </div>
  )
}
