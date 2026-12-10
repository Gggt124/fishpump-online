import { useState } from 'react'
import { Card } from './Card'
import { Phrases } from './Phrases'
import { StatusWord } from './StatusWord'
import { Ticker } from './Ticker'

function Row({ name, w, scale, stale, fault }: { name: string; w: number | null; scale: number; stale: boolean; fault: boolean }) {
  const pct = w === null ? 0 : Math.min(100, Math.max(0, (w / scale) * 100))
  return (
    <div className="prow">
      <span className="pn">{name}</span>
      {w === null && fault ? (
        <span className="pf">
          <StatusWord level="off">
            <Phrases text="มิเตอร์ไม่ตอบ" />
          </StatusWord>
        </span>
      ) : (
        <>
          <span className={stale ? 'bar off' : 'bar'} aria-hidden="true">
            <i style={{ width: `${pct.toFixed(0)}%` }} />
          </span>
          <b className="num">{w === null ? '–' : `${Math.round(w)} W`}</b>
        </>
      )}
    </div>
  )
}

/** Doc 2 6.2: total W of the water pump and the chiller. Old values are named so and say since when. */
export function PowerCard({ pumpW, chillerW, stale, fault, since }: {
  pumpW: number | null
  chillerW: number | null
  stale: boolean
  fault?: { pump: boolean; chiller: boolean }
  /** when the old value was read, e.g. "15:12 น." */
  since?: string
}) {
  const total = pumpW === null && chillerW === null ? null : Math.round((pumpW ?? 0) + (chillerW ?? 0))
  // the number runs from the last total to the new one, never from 0 (spec 7.1)
  const [seen, setSeen] = useState<{ total: number | null; from?: number }>({ total })
  if (seen.total !== total) setSeen({ total, from: seen.total ?? seen.from })
  const from = seen.from
  const scale = Math.max(1000, pumpW ?? 0, chillerW ?? 0)
  return (
    <Card title={stale ? 'ไฟฟ้าล่าสุด' : 'ไฟฟ้าตอนนี้'} icon="power" tone={stale ? 'off' : 'power'}>
      <span className="ptot">
        <span className={stale ? 'num pbig off' : 'num pbig'}>{total === null ? '–' : <Ticker value={total} from={from} />}</span>
        <span className="pu">W</span>
        {stale && since && <span className="psince">ค่าเมื่อ {since}</span>}
      </span>
      <Row name="ปั๊มน้ำ" w={pumpW} scale={scale} stale={stale} fault={fault?.pump === true} />
      <Row name="ชิลเลอร์" w={chillerW} scale={scale} stale={stale} fault={fault?.chiller === true} />
    </Card>
  )
}
