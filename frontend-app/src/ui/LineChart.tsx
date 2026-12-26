import { type CSSProperties, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Empty } from './Feedback'
import { Icon, type IconName, type Tone } from './Icon'
import { IconButton } from './IconButton'
import {
  areAllMidnight,
  axisTickText,
  finitePoints,
  fmtNum,
  niceAxis,
  type Pt,
  segmentsOf,
  selectVisibleTickIndices,
  stampText,
  tickAnchorPct,
  timeTicks,
} from './chartMath'

const W = 1000
const H = 200
const TICK_GAP_PX = 10

let measureCanvas: HTMLCanvasElement | null = null
function measureLabelWidth(text: string, font: string, fontSizePx: number): number {
  try {
    measureCanvas ??= document.createElement('canvas')
    const ctx = measureCanvas.getContext('2d')
    if (ctx) {
      ctx.font = font
      return Math.ceil(ctx.measureText(text).width) + 2
    }
  } catch {
    // Fallback below when canvas 2D measurement is unavailable
  }
  return Math.ceil(text.length * fontSizePx * 0.65)
}

function nearestWithin(list: Pt[], ts: number, maxDist: number): Pt | null {
  if (list.length === 0) return null
  let best = list[0]
  let bestDist = Math.abs(best.ts - ts)
  for (let i = 1; i < list.length; i++) {
    const d = Math.abs(list[i].ts - ts)
    if (d < bestDist) {
      best = list[i]
      bestDist = d
    }
  }
  return bestDist <= maxDist ? best : null
}

/** Doc 2 5.7, the full chart: value axis, time axis and the normal band; touch or point to read a value (crosshair + box)
 *  or step with the arrows; run bars under it on the same time axis; a table of every value is always there. */
export function LineChart({ series, band, unit, label, primaryLabel, secondary, runs, gapMs, table = true, valueIcon }: {
  series: { ts: number; value: number }[]
  /** normal range, drawn as a chart-band */
  band?: [number, number]
  unit: string
  label: string
  /** label for the primary series when shown alongside a secondary series */
  primaryLabel?: string
  /** optional second series drawn on the same time and value axes (e.g. pump vs chiller power) */
  secondary?: { label: string; series: { ts: number; value: number }[]; gapMs?: number }
  /** when the pump, chiller or wash ran, drawn under the chart: a lane per machine led by its icon (the board's lanes);
   *  `ticks` draws each span's start as a tick (the wash); `cells` draws normalized 0..1 daily intensity blocks */
  runs?: { label: string; icon?: IconName; tone?: Tone; ticks?: boolean; spans?: [number, number][]; cells?: number[] }[]
  /** two points further apart than this are a gap: the line breaks there */
  gapMs?: number
  /** show collapsible raw value table below the chart (default true; pass false in overview widgets) */
  table?: boolean
  /** optional icon shown immediately before the live reading value */
  valueIcon?: { name: IconName; tone: Tone }
}) {
  const hasSecondary = !!secondary
  const pts = useMemo(() => finitePoints(series), [series])
  const pts2 = useMemo(() => (secondary ? finitePoints(secondary.series) : []), [secondary])
  const { t0, t1, tSpan } = useMemo(() => {
    const all = pts2.length > 0 ? [...pts, ...pts2] : pts
    if (all.length === 0) return { t0: 0, t1: 0, tSpan: 0 }
    let minTs = all[0].ts
    let maxTs = all[0].ts
    for (const p of all) {
      if (p.ts < minTs) minTs = p.ts
      if (p.ts > maxTs) maxTs = p.ts
    }
    return { t0: minTs, t1: maxTs, tSpan: maxTs - minTs || 1 }
  }, [pts, pts2])

  const map1 = useMemo(() => new Map(pts.map((p) => [p.ts, p.value])), [pts])
  const map2 = useMemo(() => new Map(pts2.map((p) => [p.ts, p.value])), [pts2])
  const navTs = useMemo(() => {
    if (!hasSecondary) return pts.map((p) => p.ts)
    const set = new Set<number>()
    for (const p of pts) set.add(p.ts)
    for (const p of pts2) set.add(p.ts)
    return [...set].sort((a, b) => a - b)
  }, [hasSecondary, pts, pts2])

  const [sel, setSel] = useState<number | null>(null)
  const [showAll, setShowAll] = useState(false)
  const hasData = pts.length > 0 || pts2.length > 0
  const axisRef = useRef<HTMLDivElement>(null)
  const [axisMetrics, setAxisMetrics] = useState({ width: 0, labelFontPx: 12, font: '12px sans-serif' })
  useLayoutEffect(() => {
    const el = axisRef.current
    if (!el || !hasData) return
    const sync = () => {
      const width = el.clientWidth
      if (width <= 0) return
      const cs = getComputedStyle(el)
      const labelFontPx = parseFloat(cs.fontSize) || 12
      const font = cs.font || `${cs.fontWeight || '400'} ${labelFontPx}px ${cs.fontFamily || 'sans-serif'}`
      setAxisMetrics((prev) =>
        prev.width === width && prev.labelFontPx === labelFontPx && prev.font === font
          ? prev
          : { width, labelFontPx, font },
      )
    }
    sync()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null
    ro?.observe(el)
    let cancelled = false
    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) sync()
      })
    }
    return () => {
      cancelled = true
      ro?.disconnect()
    }
  }, [hasData])
  const [viewAnchor, setViewAnchor] = useState(() => ({ label, unit, span: tSpan }))
  let expanded = showAll
  const spanChanged =
    navTs.length > 0 && viewAnchor.span > 0 && Math.abs(tSpan - viewAnchor.span) > viewAnchor.span * 0.1
  if (label !== viewAnchor.label || unit !== viewAnchor.unit || spanChanged) {
    setViewAnchor({ label, unit, span: tSpan })
    if (showAll) setShowAll(false)
    expanded = false
  } else if (navTs.length > 0 && viewAnchor.span === 0 && tSpan > 0) {
    setViewAnchor({ label, unit, span: tSpan })
  }
  const uid = useId().replace(/:/g, '')
  const fillId = `lcfill${uid}`
  const hotId = `lchot${uid}`
  const tblId = `lctbl${uid}`
  if (pts.length === 0 && pts2.length === 0) return <Empty icon="chart" tone="off" title="ยังไม่มีข้อมูล" />

  const vals = pts.map((p) => p.value)
  const vals2 = pts2.map((p) => p.value)
  // round-number axis (the board: 30 28 26 24); its ends are the outer ticks
  const axis = niceAxis(Math.min(...vals, ...vals2, ...(band ?? [])), Math.max(...vals, ...vals2, ...(band ?? [])))
  // the board leaves half a step of plot under the lowest tick, so its label clears the lanes below
  const vLo = axis.lo - (axis.ticks[1] - axis.ticks[0]) / 2
  const vHi = axis.hi
  const fx = (ts: number) => Math.min(1, Math.max(0, (ts - t0) / tSpan))
  const fy = (v: number) => (vHi - v) / (vHi - vLo)

  const idx = sel === null ? null : Math.min(sel, navTs.length - 1)
  const curTs = idx === null ? null : navTs[idx]
  const lastTs = navTs[navTs.length - 1]
  const activeTs = curTs ?? lastTs

  const last = pts.at(-1) ?? null
  const last2 = pts2.at(-1) ?? null
  const cur = !hasSecondary && idx !== null ? pts[idx] : null
  const shown = !hasSecondary ? (cur ?? last!) : null
  const p1Label = primaryLabel ?? 'หลัก'
  const shown1 = hasSecondary ? nearestWithin(pts, activeTs, gapMs ?? Infinity) : null
  const shown2 = hasSecondary ? nearestWithin(pts2, activeTs, secondary.gapMs ?? gapMs ?? Infinity) : null

  // out of the normal range: the value reads red, and so does the line where it is out
  const out = !!band && !!shown && (shown.value > band[1] || shown.value < band[0])
  const anyOut = !hasSecondary && !!band && pts.some((p) => p.value > band[1] || p.value < band[0])
  const step = (d: number) => setSel(Math.min(navTs.length - 1, Math.max(0, (idx ?? navTs.length - 1) + d)))

  const readAt = (e: { clientX: number; currentTarget: Element }) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (!r.width || navTs.length === 0) return
    const ts = t0 + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * tSpan
    let best = 0
    navTs.forEach((t, i) => {
      if (Math.abs(t - ts) < Math.abs(navTs[best] - ts)) best = i
    })
    setSel(best)
  }

  const segments = pts.length > 0 ? (gapMs === undefined ? [pts] : segmentsOf(pts, gapMs)) : []
  const secGap = secondary?.gapMs ?? gapMs
  const segments2 = pts2.length > 0 ? (secGap === undefined ? [pts2] : segmentsOf(pts2, secGap)) : []
  const ticks = axis.ticks
  const tTicks = timeTicks(t0, t1)
  const dateOnlyTicks = areAllMidnight(tTicks)
  const tickMeta = tTicks.map((t) => {
    const text = axisTickText(t, tSpan, dateOnlyTicks)
    const x = fx(t)
    const widthPx = axisMetrics.width > 0 ? measureLabelWidth(text, axisMetrics.font, axisMetrics.labelFontPx) : 0
    return { t, fx: x, text, widthPx }
  })
  const visibleIdx = selectVisibleTickIndices(tickMeta, axisMetrics.width, TICK_GAP_PX)
  const shownTicks = visibleIdx.map((i) => tickMeta[i])
  const bandText = band ? `${fmtNum(band[0])}–${fmtNum(band[1])} ${unit}` : ''
  const name = hasSecondary
    ? `${label} ${p1Label} ล่าสุด ${last ? fmtNum(last.value) : '–'} ${unit} ${secondary.label} ล่าสุด ${last2 ? fmtNum(last2.value) : '–'} ${unit}`
    : `${label} ล่าสุด ${fmtNum(last!.value)} ${unit}${band ? ` ช่วงปกติ ${bandText}` : ''}`
  const point = (p: { ts: number; value: number }) => `${(fx(p.ts) * W).toFixed(1)},${(fy(p.value) * H).toFixed(1)}`
  const tableTs = expanded || navTs.length <= 12 ? navTs : navTs.slice(-12)
  const drawKey = `${pts.length}:${last?.ts ?? 0}:${last?.value ?? 0}:${pts2.length}:${last2?.ts ?? 0}:${last2?.value ?? 0}`

  const readingIcon = valueIcon ? (
    <span className="lc-rv-ico" aria-hidden="true">
      <Icon name={valueIcon.name} size={20} style={valueIcon.tone === 'off' ? 'line' : 'duo'} tone={valueIcon.tone === 'off' ? undefined : valueIcon.tone} />
    </span>
  ) : null

  return (
    <div className="lc">
      <div className="lc-top">
        <div className="lc-read" aria-live="polite">
          {hasSecondary ? (
            <span className="lc-rv dual">
              {readingIcon}
              <span className="lc-rv-item">
                <span className="lc-rv-lbl">{p1Label}:</span>{' '}
                <b className="num">{shown1 ? fmtNum(shown1.value) : '–'}</b>
                {shown1 && <small> {unit}</small>}
              </span>
              <span className="lc-rv-sep" aria-hidden="true"> · </span>
              <span className="lc-rv-item">
                <span className="lc-rv-lbl">{secondary.label}:</span>{' '}
                <b className="num">{shown2 ? fmtNum(shown2.value) : '–'}</b>
                {shown2 && <small> {unit}</small>}
              </span>
            </span>
          ) : (
            <span className="lc-rv">
              {readingIcon}
              <b className={out ? 'num bad' : 'num'}>{fmtNum(shown!.value)}</b> <small>{unit}</small>
            </span>
          )}
          <span className="lc-rt num">{curTs !== null ? stampText(curTs, tSpan) : `ล่าสุด ${stampText(lastTs, tSpan)}`}</span>
        </div>
        {hasSecondary && (
          <span className="lc-keys">
            <span className="lc-key p1"><i aria-hidden="true" />{p1Label}</span>
            <span className="lc-key p2"><i aria-hidden="true" />{secondary.label}</span>
          </span>
        )}
        {band && (
          <span className="lc-key">
            <i aria-hidden="true" />
            ช่วงปกติ <span className="num">{bandText}</span>
          </span>
        )}
        <div className="lc-step">
          <IconButton icon="back" label="ก่อนหน้า" onClick={() => step(-1)} disabled={idx === 0} />
          <IconButton icon="right" label="ถัดไป" onClick={() => step(1)} disabled={idx === null || idx === navTs.length - 1} />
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
            {shownTicks.map(({ t }, i) => (
              <line key={i} className="lc-vg" x1={fx(t) * W} x2={fx(t) * W} y1="0" y2={H} />
            ))}
            {band && <rect className="lc-band" x="0" y={fy(band[1]) * H} width={W} height={Math.max(0, (fy(band[0]) - fy(band[1])) * H)} />}
            {!hasSecondary && (
              <defs>
                <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" className="lc-fs0" />
                  <stop offset="1" className="lc-fs1" />
                </linearGradient>
              </defs>
            )}
            {band && anyOut && (
              <clipPath id={hotId}>
                <rect x="0" y="0" width={W} height={Math.max(0, fy(band[1]) * H)} />
                <rect x="0" y={fy(band[0]) * H} width={W} height={Math.max(0, H - fy(band[0]) * H)} />
              </clipPath>
            )}
            <g key={drawKey} className="draw">
              {!hasSecondary && segments.map((seg, i) =>
                seg.length > 1 ? (
                  <path key={`a${i}`} className="lc-area" fill={`url(#${fillId})`}
                    d={`M${(fx(seg[0].ts) * W).toFixed(1)},${H} L${seg.map(point).join(' L')} L${(fx(seg[seg.length - 1].ts) * W).toFixed(1)},${H} Z`} />
                ) : null,
              )}
              {segments.map((seg, i) =>
                seg.length > 1 ? (
                  <polyline key={i} className={hasSecondary ? 'lc-line p1' : 'lc-line'} points={seg.map(point).join(' ')} />
                ) : (
                  <circle key={i} className={hasSecondary ? 'lc-one p1' : 'lc-one'} cx={fx(seg[0].ts) * W} cy={fy(seg[0].value) * H} r="4" />
                ),
              )}
              {hasSecondary && segments2.map((seg, i) =>
                seg.length > 1 ? (
                  <polyline key={`s${i}`} className="lc-line p2" points={seg.map(point).join(' ')} />
                ) : (
                  <circle key={`s${i}`} className="lc-one p2" cx={fx(seg[0].ts) * W} cy={fy(seg[0].value) * H} r="4" />
                ),
              )}
              {band && anyOut && segments.map((seg, i) =>
                seg.length > 1 ? (
                  <polyline key={`h${i}`} className="lc-line hot" clipPath={`url(#${hotId})`} points={seg.map(point).join(' ')} />
                ) : null,
              )}
            </g>
            {curTs !== null && (
              <>
                <line className="lc-cross" x1={fx(curTs) * W} x2={fx(curTs) * W} y1="0" y2={H} />
                {hasSecondary && shown1 && (
                  <circle className="lc-dot p1" cx={fx(shown1.ts) * W} cy={fy(shown1.value) * H} r="4" />
                )}
                {hasSecondary && shown2 && (
                  <circle className="lc-dot p2" cx={fx(shown2.ts) * W} cy={fy(shown2.value) * H} r="4" />
                )}
              </>
            )}
          </svg>
          {curTs !== null && (
            <span className="lc-tip num" style={{ left: `${Math.min(88, Math.max(12, fx(curTs) * 100))}%` }} aria-hidden="true">
              {hasSecondary
                ? `${p1Label}: ${shown1 ? fmtNum(shown1.value) : '–'} · ${secondary.label}: ${shown2 ? fmtNum(shown2.value) : '–'} ${unit}`
                : `${fmtNum(cur!.value)} ${unit}`}
            </span>
          )}
        </div>
      </div>

      {runs && runs.length > 0 && (
        <div className="lc-runs">
          {runs.map((r) => (
            <div className="lc-run" key={r.label}>
              <span className="lc-ri">
                {r.icon ? <Icon name={r.icon} size={16} style={r.tone === 'off' ? 'line' : 'duo'} tone={r.tone === 'off' ? undefined : r.tone} /> : null}
              </span>
              {r.cells && r.cells.length > 0 ? (
                <div
                  className={r.cells.length > 10 ? 'lc-rb hcc sm' : 'lc-rb hcc'}
                  role="img"
                  aria-label={`${r.label} รายวัน ${r.cells.length} วัน`}
                >
                  {r.cells.map((c, i) => {
                    const clamped = Number.isFinite(c) ? Math.min(1, Math.max(0, c)) : 0
                    return <i key={i} style={{ '--a': clamped } as CSSProperties} />
                  })}
                </div>
              ) : (
                <div className={r.ticks ? 'lc-rb tk' : 'lc-rb'} role="img" aria-label={`${r.label} ทำงาน ${(r.spans ?? []).length} ${r.ticks ? 'ครั้ง' : 'ช่วง'}`}>
                  {(r.spans ?? []).map(([a, b], i) =>
                    r.ticks ? (
                      <b key={i} style={{ left: `${fx(a) * 100}%` }} />
                    ) : (
                      <i key={i} style={{ left: `${fx(a) * 100}%`, width: `${Math.max(0.5, (fx(b) - fx(a)) * 100)}%` }} />
                    ),
                  )}
                </div>
              )}
            </div>
          ))}
          <div className="lc-rvg" aria-hidden="true">
            {shownTicks.map(({ fx: x }, i) => (
              <i key={i} style={{ left: `${x * 100}%` }} />
            ))}
          </div>
        </div>
      )}

      <div ref={axisRef} className="lc-x num" aria-hidden="true">
        {shownTicks.map(({ fx: x, text, widthPx }, i) => (
          // centred on its tick; one near an edge leans inwards so it never runs past the plot
          <span key={i} style={{ left: `${x * 100}%`, transform: `translateX(${tickAnchorPct(x, widthPx, axisMetrics.width)}%)` }}>
            {text}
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
                {hasSecondary ? (
                  <>
                    <th scope="col">{p1Label} ({unit})</th>
                    <th scope="col">{secondary.label} ({unit})</th>
                  </>
                ) : (
                  <th scope="col">ค่า ({unit})</th>
                )}
              </tr>
            </thead>
            <tbody>
              {tableTs.map((ts) => (
                <tr key={ts}>
                  <td className="num">{stampText(ts, tSpan)}</td>
                  {hasSecondary ? (
                    <>
                      <td className="num">{map1.has(ts) ? fmtNum(map1.get(ts)!) : '–'}</td>
                      <td className="num">{map2.has(ts) ? fmtNum(map2.get(ts)!) : '–'}</td>
                    </>
                  ) : (
                    <td className="num">{fmtNum(map1.get(ts)!)}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {navTs.length > 12 && (
            <button
              type="button"
              className="lc-more"
              aria-expanded={expanded}
              aria-controls={tblId}
              onClick={() => setShowAll((v) => !v)}
            >
              {expanded ? 'ย่อตาราง' : `ดูทั้งหมด (${navTs.length} แถว)`}
            </button>
          )}
        </details>
      )}
    </div>
  )
}
