import { useMemo, useState } from 'react'
import { Empty } from './Feedback'
import { IconButton } from './IconButton'
import { finitePoints, fmtNum, segmentsOf, stampText } from './chartMath'

const W = 1000
const H = 200

/** Doc 2 5.7, the full chart: value axis, time axis and the normal band; touch or point to read a value (crosshair + box)
 *  or step with the arrows; run bars under it on the same time axis; a table of every value is always there. */
export function LineChart({ series, band, unit, label, runs, gapMs }: {
  series: { ts: number; value: number }[]
  /** normal range, drawn as a chart-band */
  band?: [number, number]
  unit: string
  label: string
  /** when the pump, chiller or wash ran, drawn under the chart */
  runs?: { label: string; spans: [number, number][] }[]
  /** two points further apart than this are a gap: the line breaks there */
  gapMs?: number
}) {
  const pts = useMemo(() => finitePoints(series), [series])
  const [sel, setSel] = useState<number | null>(null)
  if (pts.length === 0) return <Empty icon="chart" tone="off" title="ยังไม่มีข้อมูล" />

  const t0 = pts[0].ts
  const t1 = pts[pts.length - 1].ts
  const tSpan = t1 - t0 || 1
  const vals = pts.map((p) => p.value)
  let vLo = Math.min(...vals, ...(band ?? []))
  let vHi = Math.max(...vals, ...(band ?? []))
  const pad = (vHi - vLo || 1) * 0.12
  vLo -= pad
  vHi += pad
  const fx = (ts: number) => Math.min(1, Math.max(0, (ts - t0) / tSpan))
  const fy = (v: number) => (vHi - v) / (vHi - vLo)
  const last = pts[pts.length - 1]
  const idx = sel === null ? null : Math.min(sel, pts.length - 1)
  const cur = idx === null ? null : pts[idx]
  const shown = cur ?? last
  const step = (d: number) => setSel(Math.min(pts.length - 1, Math.max(0, (idx ?? pts.length - 1) + d)))

  const readAt = (e: { clientX: number; currentTarget: Element }) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (!r.width) return
    const ts = t0 + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * tSpan
    let best = 0
    pts.forEach((p, i) => {
      if (Math.abs(p.ts - ts) < Math.abs(pts[best].ts - ts)) best = i
    })
    setSel(best)
  }

  const segments = gapMs === undefined ? [pts] : segmentsOf(pts, gapMs)
  const ticks = [vHi - pad, (vHi + vLo) / 2, vLo + pad]
  const timeTicks = [t0, t0 + tSpan / 2, t1]
  const bandText = band ? `${fmtNum(band[0])}–${fmtNum(band[1])} ${unit}` : ''
  const name = `${label} ล่าสุด ${fmtNum(last.value)} ${unit}${band ? ` ช่วงปกติ ${bandText}` : ''}`
  const point = (p: { ts: number; value: number }) => `${(fx(p.ts) * W).toFixed(1)},${(fy(p.value) * H).toFixed(1)}`

  return (
    <div className="lc">
      <div className="lc-top">
        <div className="lc-read" aria-live="polite">
          <span className="lc-rv">
            <b className="num">{fmtNum(shown.value)}</b> <small>{unit}</small>
          </span>
          <span className="lc-rt num">{cur ? stampText(cur.ts, tSpan) : `ล่าสุด ${stampText(last.ts, tSpan)}`}</span>
        </div>
        {band && (
          <span className="lc-key">
            <i aria-hidden="true" />
            ช่วงปกติ <span className="num">{bandText}</span>
          </span>
        )}
        <div className="lc-step">
          <IconButton icon="back" label="ก่อนหน้า" onClick={() => step(-1)} disabled={idx === 0} />
          <IconButton icon="right" label="ถัดไป" onClick={() => step(1)} disabled={idx === null || idx === pts.length - 1} />
        </div>
      </div>

      <div className="lc-body">
        <div className="lc-y num" aria-hidden="true">
          {ticks.map((v, i) => (
            <span key={i} style={{ top: `${fy(v) * 100}%` }}>{fmtNum(Math.round(v * 10) / 10)}</span>
          ))}
        </div>
        <div className="lc-plot" onPointerDown={readAt} onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) readAt(e)
        }}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={name}>
            {ticks.map((v, i) => (
              <line key={i} className="lc-grid" x1="0" x2={W} y1={fy(v) * H} y2={fy(v) * H} />
            ))}
            {band && <rect className="lc-band" x="0" y={fy(band[1]) * H} width={W} height={Math.max(0, (fy(band[0]) - fy(band[1])) * H)} />}
            <g key={`${pts.length}:${last.ts}:${last.value}`} className="draw">
              {segments.map((seg, i) =>
                seg.length > 1 ? (
                  <polyline key={i} className="lc-line" points={seg.map(point).join(' ')} />
                ) : (
                  <circle key={i} className="lc-one" cx={fx(seg[0].ts) * W} cy={fy(seg[0].value) * H} r="4" />
                ),
              )}
            </g>
            {cur && <line className="lc-cross" x1={fx(cur.ts) * W} x2={fx(cur.ts) * W} y1="0" y2={H} />}
          </svg>
          {cur && (
            <span className="lc-tip num" style={{ left: `${Math.min(88, Math.max(12, fx(cur.ts) * 100))}%` }} aria-hidden="true">
              {fmtNum(cur.value)} {unit}
            </span>
          )}
        </div>
      </div>

      <div className="lc-x num" aria-hidden="true">
        {timeTicks.map((t, i) => (
          <span key={i}>{stampText(t, tSpan)}</span>
        ))}
      </div>

      {runs?.map((r) => (
        <div className="lc-run" key={r.label}>
          <span className="lc-rl">{r.label}</span>
          <div className="lc-rb" role="img" aria-label={`${r.label} ทำงาน ${r.spans.length} ช่วง`}>
            {r.spans.map(([a, b], i) => (
              <i key={i} style={{ left: `${fx(a) * 100}%`, width: `${Math.max(0.5, (fx(b) - fx(a)) * 100)}%` }} />
            ))}
          </div>
        </div>
      ))}

      <details className="lc-tbl">
        <summary>ตารางค่า</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">เวลา</th>
              <th scope="col">ค่า ({unit})</th>
            </tr>
          </thead>
          <tbody>
            {pts.map((p) => (
              <tr key={p.ts}>
                <td className="num">{stampText(p.ts, tSpan)}</td>
                <td className="num">{fmtNum(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}
