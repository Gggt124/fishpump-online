import type { GaugeView } from '@/domain/pond'
import { Empty } from './Feedback'
import { StatusWord, type StatusLevel } from './StatusWord'
import { fmtNum } from './chartMath'

// Half-circle dial, centre (70,72), radius 60: the left end is the low end of the scale (the board's garc()).
const CX = 70
const CY = 72
const R = 60

export function arc(f: number): string {
  const a = Math.PI * (1 - f)
  return `M${CX - R},${CY} A${R},${R} 0 0 1 ${(CX + R * Math.cos(a)).toFixed(2)},${(CY - R * Math.sin(a)).toFixed(2)}`
}

export function frac(v: number, [a, b]: [number, number]): number {
  if (b === a) return 0.5 // a scale with no width: the needle sits in the middle
  return Math.min(1, Math.max(0, (v - a) / (b - a)))
}

/** Doc 2 5.7, drawn as the board's pond card: a ticked half ring lit from the left to the value in the value's tone
 *  (out of range the whole gauge is bad, no dot), the value and unit inside, the scale ends under it, then the status
 *  word left and "ช่วง lo–hi" right. The name is the card's title; here it only names the image. */
export function Gauge({ name, view }: { name: string; view: GaugeView }) {
  const { value, unit, range, scale } = view
  const [lo, hi] = range
  const ph = unit === 'pH'
  const deg = unit === '°C' ? '°' : ''
  const num = (n: number) => (ph ? n.toFixed(1) : fmtNum(n))
  const noValue = view.fault ? 'เซนเซอร์ไม่ตอบ' : 'ยังไม่มีข้อมูล'

  let level: StatusLevel
  let word: string
  if (value === null) {
    level = 'off'
    word = view.fault ? 'เซนเซอร์ไม่ตอบ' : 'ไม่มีข้อมูล'
  } else if (view.stale) {
    level = 'off'
    word = 'ค่าเก่า'
  } else if (view.level === 'warn') {
    level = 'bad'
    word = value > hi ? 'สูงเกิน' : 'ต่ำเกิน'
  } else {
    level = 'ok'
    word = 'ปกติ'
  }

  const where = value === null ? '' : value > hi ? 'สูงกว่าช่วงปกติ' : value < lo ? 'ต่ำกว่าช่วงปกติ' : 'อยู่ในช่วงปกติ'
  const label = value === null ? `${name} ${noValue}` : `${name} ${value.toFixed(1)} ${unit} ${word} ${where}`
  const tone = level === 'bad' ? 'var(--tone-bad)' : level === 'off' ? 'var(--tone-off)' : ph ? 'var(--tone-ph)' : 'var(--tone-temp)'
  const f = value === null ? 0 : frac(value, scale)

  return (
    <div className={`gauge ${level}`}>
      {value === null ? (
        <Empty icon="cloudx" tone="off" title={noValue} />
      ) : (
        <>
          <div className="gd" role="img" aria-label={label}>
            <svg viewBox="0 -4 140 86" aria-hidden="true" focusable="false">
              <path className="gt" d={arc(1)} />
              {f > 0.004 && <path className="gf" d={arc(f)} style={{ stroke: tone }} />}
            </svg>
            <div className="gv">
              <b className="num">{value.toFixed(1)}</b>
              {!ph && <small>{unit}</small>}
            </div>
          </div>
          <div className="ge" aria-hidden="true">
            <span className="num">{scale[0]}{deg}</span>
            <span className="num">{scale[1]}{deg}</span>
          </div>
        </>
      )}
      <div className={value === null ? 'gr only' : 'gr'}>
        {value !== null && <StatusWord level={level} icon={view.stale && value !== null ? 'clock' : undefined}>{word}</StatusWord>}
        <span className="grr">
          ช่วง <span className="num">{num(lo)}–{num(hi)}{deg}</span>
          {view.rangeSet ? '' : ' · ยังไม่ได้ตั้ง'}
        </span>
      </div>
    </div>
  )
}
