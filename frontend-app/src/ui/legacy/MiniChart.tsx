// Small history chart (board ข1, ข3): normal range as a green band, a solid line
// where data came, a dashed line where it did not.
import type { TsValue } from '@/tb/live'

const W = 326

interface Props {
  points: TsValue[]
  range: [number, number]
  /** two points further apart than this are a gap */
  gapMs: number
  start: number
  end: number
  label: string
  unit: string
  /** drawing height; the viewBox keeps the width, so a taller chart is a taller picture */
  height?: number
  /** text for the lower and upper edge of the green band, instead of the range with its unit */
  bandLabels?: [string, string]
}

export function MiniChart({ points, range, gapMs, start, end, label, unit, height = 120, bandLabels }: Props) {
  const H = height
  const pts = points.filter((p): p is { ts: number; value: number } => typeof p.value === 'number' && Number.isFinite(p.value))
  const values = pts.map((p) => p.value)
  const span = range[1] - range[0] || 1
  const lo = Math.min(range[0], ...values) - span * 0.6
  const hi = Math.max(range[1], ...values) + span * 0.6
  const x = (ts: number) => Math.min(W, Math.max(0, ((ts - start) / (end - start || 1)) * W))
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H

  const segments: Array<typeof pts> = []
  for (const p of pts) {
    const seg = segments[segments.length - 1]
    if (seg && p.ts - seg[seg.length - 1].ts <= gapMs) seg.push(p)
    else segments.push([p])
  }
  const gaps: Array<[number, number, number, number]> = []
  for (let i = 1; i < segments.length; i++) {
    const a = segments[i - 1][segments[i - 1].length - 1]
    const b = segments[i][0]
    gaps.push([x(a.ts), y(a.value), x(b.ts), y(b.value)])
  }
  const last = pts[pts.length - 1]
  if (last && end - last.ts > gapMs) gaps.push([x(last.ts), y(last.value), W, y(last.value)])

  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))
  const line = { fill: 'none', stroke: 'var(--p-pump-i)', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

  return (
    <svg className="chart" viewBox={`0 -6 ${W} ${H + 12}`} role="img" aria-label={label}>
      <rect x="0" y={y(range[1])} width={W} height={y(range[0]) - y(range[1])} rx="10" style={{ fill: 'var(--ok-bg)' }} />
      <text x="6" y={y(range[1]) - 6} style={{ fill: 'var(--ok)', fontSize: '.8125rem', fontWeight: 600 }}>{bandLabels ? bandLabels[1] : `${fmt(range[1])}${unit}`}</text>
      <text x="6" y={y(range[0]) + 17} style={{ fill: 'var(--ok)', fontSize: '.8125rem', fontWeight: 600 }}>{bandLabels ? bandLabels[0] : `${fmt(range[0])}${unit}`}</text>
      {segments.map((seg, i) =>
        seg.length > 1 ? (
          <polyline key={i} data-line="" points={seg.map((p) => `${x(p.ts).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')} style={line} />
        ) : (
          <circle key={i} data-dot="" cx={x(seg[0].ts)} cy={y(seg[0].value)} r="3" style={{ fill: 'var(--p-pump-i)' }} />
        ),
      )}
      {gaps.map(([x1, y1, x2, y2], i) => (
        <line key={i} data-gap="" x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: 'var(--off)', strokeWidth: 2, strokeDasharray: '4 6' }} />
      ))}
      {last && <circle cx={x(last.ts)} cy={y(last.value)} r="6" style={{ fill: 'var(--p-pump-i)', stroke: 'var(--surface)', strokeWidth: 3 }} />}
      {pts.length === 0 && (
        <text x={W / 2} y={H / 2} textAnchor="middle" style={{ fill: 'var(--ink3)', fontSize: '.9375rem' }}>ยังไม่มีข้อมูล</text>
      )}
    </svg>
  )
}
