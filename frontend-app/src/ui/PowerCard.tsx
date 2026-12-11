import { useState } from 'react'
import { Card } from './Card'
import { Phrases } from './Phrases'
import { StatusWord } from './StatusWord'
import { Ticker } from './Ticker'

function Row({ name, w, scale, tone, stale, fault }: { name: string; w: number | null; scale: number; tone: string; stale: boolean; fault: boolean }) {
  const pct = w === null ? 0 : Math.min(100, Math.max(0, (w / scale) * 100))
  return (
    <div className="prow">
      <span className="prl">
        <span className="pn">{name}</span>
        {w === null && fault ? (
          <StatusWord level="off">
            <Phrases text="มิเตอร์ไม่ตอบ" />
          </StatusWord>
        ) : (
          <span className="num">{w === null ? '–' : `${Math.round(w)} W`}</span>
        )}
      </span>
      <span className={stale ? 'bar off' : 'bar'} aria-hidden="true">
        <i style={{ width: `${pct.toFixed(0)}%`, background: tone }} />
      </span>
    </div>
  )
}

/** Doc 2 6.2: total W of the water pump and the chiller. Old values are named so and say since when. */
export function PowerCard({ pumpW, chillerW, stale, fault, since, todayKwh, todayPartial, onOpen }: {
  pumpW: number | null
  chillerW: number | null
  stale: boolean
  fault?: { pump: boolean; chiller: boolean }
  /** when the old value was read, e.g. "15:12 น." */
  since?: string
  /** energy used today, shown at the right of the head */
  todayKwh?: number
  /** only one meter had readings today: the figure is that one alone, and the card says so */
  todayPartial?: boolean
  /** opens the power graph: the head becomes the card's button */
  onOpen?: () => void
}) {
  const total = pumpW === null && chillerW === null ? null : Math.round((pumpW ?? 0) + (chillerW ?? 0))
  // one meter missing: the total is the other one alone, and the card says so
  const partial = (pumpW === null) !== (chillerW === null)
  // the number runs from the last total to the new one, never from 0 (spec 7.1)
  const [seen, setSeen] = useState<{ total: number | null; from?: number }>({ total })
  if (seen.total !== total) setSeen({ total, from: seen.total ?? seen.from })
  const from = seen.from
  const scale = Math.max(1200, pumpW ?? 0, chillerW ?? 0)
  const off = 'var(--tone-off)'
  // today's energy: in the head on the phone, under the total on the computer (CSS shows one)
  const kwh = todayKwh === undefined ? null : <>วันนี้ <span className="num">{todayKwh.toFixed(1)} kWh</span>{todayPartial && ' บางส่วน'}</>
  return (
    <Card
      title={stale ? 'ไฟฟ้าล่าสุด' : 'ไฟฟ้าตอนนี้'}
      icon="power"
      tone={stale ? 'off' : 'power'}
      onOpen={onOpen}
      aside={kwh && <span className="pkh">{kwh}</span>}
    >
      <div className="pbody">
        <span className="ptot">
          <span className={stale ? 'num pbig off' : 'num pbig'}>{total === null ? '–' : <Ticker value={total} from={from} />}</span>
          <span className="pu">W</span>
          {partial && <span className="psince"><Phrases text="รวมเฉพาะที่วัดได้" /></span>}
          {stale && since && <span className="psince">ค่าเมื่อ {since}</span>}
        </span>
        <div className="prows">
          <Row name="ปั๊มน้ำ" w={pumpW} scale={scale} tone={stale ? off : 'var(--tone-pump)'} stale={stale} fault={fault?.pump === true} />
          <Row name="ชิลเลอร์" w={chillerW} scale={scale} tone={stale ? off : 'var(--tone-cool)'} stale={stale} fault={fault?.chiller === true} />
        </div>
      </div>
      {kwh && <span className="pkwh">{kwh}</span>}
    </Card>
  )
}
