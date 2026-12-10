// Round gauge with the normal range as a green arc (board ข1, "Animated Circular
// Progress Bar" as adapted in fp.css). The arc moves from the old value to the new one.
import type { GaugeView } from '@/domain/pond'
import { Phrases } from '@/ui/Phrases'
import { Tag, type TagLevel } from './Tag'

const ARC = 254.5 // 270° of r = 54

function frac(v: number, [a, b]: [number, number]) {
  return Math.min(1, Math.max(0, (v - a) / (b - a)))
}

/** 24 -> "24", 24.5 -> "24.5" for °C; always one decimal for pH */
function fmt(v: number, unit: GaugeView['unit']) {
  if (unit === 'pH') return v.toFixed(1)
  return Number.isInteger(v) ? String(v) : v.toFixed(1)
}

export function Gauge({ name, view }: { name: string; view: GaugeView }) {
  const { value, unit, range, scale } = view
  const deg = unit === '°C' ? '°' : ''
  const spoken = unit === '°C' ? ' องศา' : ''
  const [lo, hi] = range

  let tag: { level: TagLevel; word: string }
  if (value === null) tag = { level: 'off', word: view.fault ? 'เซนเซอร์ไม่ตอบ' : 'ไม่มีข้อมูล' }
  else if (view.stale) tag = { level: 'off', word: 'ค่าเก่า' }
  else if (view.level === 'warn') tag = { level: 'warn', word: value > hi ? 'สูง' : 'ต่ำ' }
  else tag = { level: 'ok', word: 'ปกติ' }

  const noValue = view.fault ? 'เซนเซอร์ไม่ตอบ' : 'ยังไม่มีข้อมูล'
  const where = value === null ? '' : value > hi ? 'สูงกว่าช่วงปกติ' : value < lo ? 'ต่ำกว่าช่วงปกติ' : 'อยู่ในช่วงปกติ'
  const label = value === null
    ? `${name} ${noValue}`
    : `${name} ${value.toFixed(1)}${spoken} ${where} ${fmt(lo, unit)} ถึง ${fmt(hi, unit)}${view.stale ? ' เป็นค่าเก่า' : ''}`

  const zoneStart = frac(lo, scale) * ARC
  const zoneLen = frac(hi, scale) * ARC - zoneStart
  const ringClass = value === null || view.stale ? 'rg off' : view.level === 'warn' ? 'rg warn' : 'rg'
  const cardClass = ['card', 'gcard', view.stale ? 'stale' : '', view.level === 'warn' && !view.stale ? 'warnbg' : ''].filter(Boolean).join(' ')

  return (
    <div className={cardClass} style={{ gap: 8, padding: 16 }}>
      <div className="mtop canwrap">
        <span className="mname nb">{name}</span>
        {!(value === null && view.fault) && <Tag level={tag.level}>{tag.word}</Tag>}
      </div>
      <div className={ringClass} role="img" aria-label={label}>
        <svg viewBox="0 0 128 128" aria-hidden="true">
          <circle className="tr" cx="64" cy="64" r="54" />
          <circle className="zn" cx="64" cy="64" r="54" style={{ strokeDasharray: `${zoneLen.toFixed(1)} 400`, strokeDashoffset: -zoneStart.toFixed(1) }} />
          {value !== null && (
            <circle className="vl" cx="64" cy="64" r="54" style={{ ['--v' as string]: (frac(value, scale) * ARC).toFixed(1) }} />
          )}
        </svg>
        <div className="ctr">
          {value === null ? (
            <>
              <b>–</b>
              <small><Phrases text={noValue} /></small>
            </>
          ) : (
            <>
              <b>{value.toFixed(1)}</b>
              <small>{unit}</small>
            </>
          )}
        </div>
      </div>
      <div className="rgl" aria-hidden="true">
        <span>{scale[0]}{deg}</span>
        <span>{scale[1]}{deg}</span>
      </div>
      <div className="glbl" style={{ justifyContent: 'center' }}>
        <b><Phrases text={`ปกติ ${fmt(lo, unit)}–${fmt(hi, unit)}${deg}${view.rangeSet ? '' : ' · ยังไม่ได้ตั้ง'}`} sep=" · " /></b>
      </div>
    </div>
  )
}
