import { useId, useMemo, useState } from 'react'
import { Empty } from './Feedback'
import { Icon, type IconName, type Tone } from './Icon'
import { IconButton } from './IconButton'
import { finitePoints, fmtNum, niceAxis, segmentsOf, stampText, timeTicks } from './chartMath'

const W = 1000
const H = 200

/** Doc 2 5.7, the full chart: value axis, time axis and the normal band; touch or point to read a value (crosshair + box)
 *  or step with the arrows; run bars under it on the same time axis; a table of every value is always there. */
export function LineChart({ series, band, unit, label, runs, gapMs, table = true }: {
  series: { ts: number; value: number }[]
  /** normal range, drawn as a chart-band */
  band?: [number, number]
  unit: string
  label: string
  /** when the pump, chiller or wash ran, drawn under the chart: a lane per machine led by its icon (the board's lanes);
   *  `ticks` draws each span's start as a tick (the wash) */
  runs?: { label: string; icon?: IconName; tone?: Tone; ticks?: boolean; spans: [number, number][] }[]
  /** two points further apart than this are a gap: the line breaks there */
  gapMs?: number
  /** show collapsible raw value table below the chart (default true; pass false in overview widgets) */
  table?: boolean
}) {
  const pts = useMemo(() => finitePoints(series), [series])
  const t0 = pts.length > 0 ? pts[0].ts : 0
  const t1 = pts.length > 0 ? pts[pts.length - 1].ts : 0
  const tSpan = pts.length > 0 ? (t1 - t0 || 1) : 0
  const [sel, setSel] = useState<number | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [viewAnchor, setViewAnchor] = useState(() => ({ label, unit, span: tSpan }))
  let expanded = showAll
  const spanChanged =
    pts.length > 0 && viewAnchor.span > 0 && Math.abs(tSpan - viewAnchor.span) > viewAnchor.span * 0.1
  if (label !== viewAnchor.label || unit !== viewAnchor.unit || spanChanged) {
    setViewAnchor({ label, unit, span: tSpan })
    if (showAll) setShowAll(false)
    expanded = false
  } else if (pts.length > 0 && viewAnchor.span === 0 && tSpan > 0) {
    setViewAnchor({ label, unit, span: tSpan })
  }
  const uid = useId().replace(/:/g, '')
  const fillId = `lcfill${uid}`
  const hotId = `lchot${uid}`
  const tblId = `lctbl${uid}`
  if (pts.length === 0) return <Empty icon="chart" tone="off" title="ยังไม่มีข้อมูล" />
  const vals = pts.map((p) => p.value)
  // round-number axis (the board: 30 28 26 24); its ends are the outer ticks
  const axis = niceAxis(Math.min(...vals, ...(band ?? [])), Math.max(...vals, ...(band ?? [])))
  // the board leaves half a step of plot under the lowest tick, so its label clears the lanes below
  const vLo = axis.lo - (axis.ticks[1] - axis.ticks[0]) / 2
  const vHi = axis.hi
  const fx = (ts: number) => Math.min(1, Math.max(0, (ts - t0) / tSpan))
  const fy = (v: number) => (vHi - v) / (vHi - vLo)
  const last = pts[pts.length - 1]
  const idx = sel === null ? null : Math.min(sel, pts.length - 1)
  const cur = idx === null ? null : pts[idx]
  const shown = cur ?? last
  // out of the normal range: the value reads red, and so does the line where it is out
  const out = !!band && (shown.value > band[1] || shown.value < band[0])
  const anyOut = !!band && pts.some((p) => p.value > band[1] || p.value < band[0])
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
  const ticks = axis.ticks
  const tTicks = timeTicks(t0, t1)
  const bandText = band ? `${fmtNum(band[0])}–${fmtNum(band[1])} ${unit}` : ''
  const name = `${label} ล่าสุด ${fmtNum(last.value)} ${unit}${band ? ` ช่วงปกติ ${bandText}` : ''}`
  const point = (p: { ts: number; value: number }) => `${(fx(p.ts) * W).toFixed(1)},${(fy(p.value) * H).toFixed(1)}`
  const tableRows = expanded || pts.length <= 12 ? pts : pts.slice(-12)

  return (
    <div className="lc">
      <div className="lc-top">
        <div className="lc-read" aria-live="polite">
          <span className="lc-rv">
            <b className={out ? 'num bad' : 'num'}>{fmtNum(shown.value)}</b> <small>{unit}</small>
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
            <span key={i} style={{ top: `${fy(v) * 100}%` }}>{fmtNum(v)}</span>
          ))}
        </div>
        <div className="lc-plot" onPointerDown={readAt} onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) readAt(e)
        }}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={name}>
            {ticks.map((v, i) => (
              <line key={i} className="lc-grid" x1="0" x2={W} y1={fy(v) * H} y2={fy(v) * H} />
            ))}
            {tTicks.map((t, i) => (
              <line key={i} className="lc-vg" x1={fx(t) * W} x2={fx(t) * W} y1="0" y2={H} />
            ))}
            {band && <rect className="lc-band" x="0" y={fy(band[1]) * H} width={W} height={Math.max(0, (fy(band[0]) - fy(band[1])) * H)} />}
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="lc-fs0" />
                <stop offset="1" className="lc-fs1" />
              </linearGradient>
            </defs>
            {band && anyOut && (
              <clipPath id={hotId}>
                <rect x="0" y="0" width={W} height={Math.max(0, fy(band[1]) * H)} />
                <rect x="0" y={fy(band[0]) * H} width={W} height={Math.max(0, H - fy(band[0]) * H)} />
              </clipPath>
            )}
            <g key={`${pts.length}:${last.ts}:${last.value}`} className="draw">
              {segments.map((seg, i) =>
                seg.length > 1 ? (
                  <path key={`a${i}`} className="lc-area" fill={`url(#${fillId})`}
                    d={`M${(fx(seg[0].ts) * W).toFixed(1)},${H} L${seg.map(point).join(' L')} L${(fx(seg[seg.length - 1].ts) * W).toFixed(1)},${H} Z`} />
                ) : null,
              )}
              {segments.map((seg, i) =>
                seg.length > 1 ? (
                  <polyline key={i} className="lc-line" points={seg.map(point).join(' ')} />
                ) : (
                  <circle key={i} className="lc-one" cx={fx(seg[0].ts) * W} cy={fy(seg[0].value) * H} r="4" />
                ),
              )}
              {band && anyOut && segments.map((seg, i) =>
                seg.length > 1 ? (
                  <polyline key={`h${i}`} className="lc-line hot" clipPath={`url(#${hotId})`} points={seg.map(point).join(' ')} />
                ) : null,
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

      {runs && runs.length > 0 && (
        <div className="lc-runs">
          {runs.map((r) => (
            <div className="lc-run" key={r.label}>
              <span className="lc-ri">{r.icon ? <Icon name={r.icon} size={16} style="duo" tone={r.tone} /> : null}</span>
              <div className={r.ticks ? 'lc-rb tk' : 'lc-rb'} role="img" aria-label={`${r.label} ทำงาน ${r.spans.length} ${r.ticks ? 'ครั้ง' : 'ช่วง'}`}>
                {r.spans.map(([a, b], i) =>
                  r.ticks ? (
                    <b key={i} style={{ left: `${fx(a) * 100}%` }} />
                  ) : (
                    <i key={i} style={{ left: `${fx(a) * 100}%`, width: `${Math.max(0.5, (fx(b) - fx(a)) * 100)}%` }} />
                  ),
                )}
              </div>
            </div>
          ))}
          <div className="lc-rvg" aria-hidden="true">
            {tTicks.map((t, i) => (
              <i key={i} style={{ left: `${fx(t) * 100}%` }} />
            ))}
          </div>
        </div>
      )}

      <div className="lc-x num" aria-hidden="true">
        {tTicks.map((t, i) => (
          // centred on its tick; one at an edge leans inwards so it never runs past the plot
          <span key={i} style={{ left: `${fx(t) * 100}%`, transform: `translateX(${fx(t) < 0.06 ? 0 : fx(t) > 0.94 ? -100 : -50}%)` }}>
            {stampText(t, tSpan)}
          </span>
        ))}
      </div>

      {table && (
        <details className="lc-tbl">
          <summary>ตารางค่า</summary>
          <table id={tblId}>
            <thead>
              <tr>
                <th scope="col">เวลา</th>
                <th scope="col">ค่า ({unit})</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map((p) => (
                <tr key={p.ts}>
                  <td className="num">{stampText(p.ts, tSpan)}</td>
                  <td className="num">{fmtNum(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pts.length > 12 && (
            <button
              type="button"
              className="lc-more"
              aria-expanded={expanded}
              aria-controls={tblId}
              onClick={() => setShowAll((v) => !v)}
            >
              {expanded ? 'ย่อตาราง' : `ดูทั้งหมด (${pts.length} แถว)`}
            </button>
          )}
        </details>
      )}
    </div>
  )
}
