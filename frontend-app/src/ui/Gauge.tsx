import type { GaugeView } from '@/domain/pond'
import { Empty } from './Feedback'
import { StatusWord, type StatusLevel } from './StatusWord'
import { fmtNum } from './chartMath'

// Half-circle dial, centre (70,72), radius 60: the left end is the low end of the scale.
const CX = 70
const CY = 72
const R = 60

function arc(f: number): string {
  const a = Math.PI * (1 - f)
  return `M${CX - R},${CY} A${R},${R} 0 0 1 ${(CX + R * Math.cos(a)).toFixed(2)},${(CY - R * Math.sin(a)).toFixed(2)}`
}

function frac(v: number, [a, b]: [number, number]): number {
  return Math.min(1, Math.max(0, (v - a) / (b - a)))
}

/** Doc 2 5.7: half-ring filled from the left to the value in the value's tone; out of range the whole gauge is bad; no dot. */
export function Gauge({ name, view }: { name: string; view: GaugeView }) {
  const { value, unit, range, scale } = view
  const [lo, hi] = range
  const deg = unit === '°C' ? '°' : ''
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
    word = value > hi ? 'สูง' : 'ต่ำ'
  } else {
    level = 'ok'
    word = 'ปกติ'
  }

  const where = value === null ? '' : value > hi ? 'สูงกว่าช่วงปกติ' : value < lo ? 'ต่ำกว่าช่วงปกติ' : 'อยู่ในช่วงปกติ'
  const label = value === null ? `${name} ${noValue}` : `${name} ${value.toFixed(1)} ${unit} ${word} ${where}`
  const tone = level === 'bad' ? 'var(--tone-bad)' : level === 'off' ? 'var(--tone-off)' : unit === 'pH' ? 'var(--tone-ph)' : 'var(--tone-temp)'
  const f = value === null ? 0 : frac(value, scale)

  return (
    <div className={`gauge ${level}`}>
      <div className="gh">
        <span className="gn">{name}</span>
        <StatusWord level={level}>{word}</StatusWord>
      </div>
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
              <small>{unit}</small>
            </div>
          </div>
          <div className="ge" aria-hidden="true">
            <span className="num">{scale[0]}{deg}</span>
            <span className="num">{scale[1]}{deg}</span>
          </div>
        </>
      )}
      <div className="gr">
        ช่วงปกติ <span className="num">{fmtNum(lo)}–{fmtNum(hi)}{deg}</span>
        {view.rangeSet ? '' : ' · ยังไม่ได้ตั้ง'}
      </div>
    </div>
  )
}
