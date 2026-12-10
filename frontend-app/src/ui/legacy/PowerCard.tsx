import { useEffect, useRef } from 'react'
import { Icon } from './Icon'
import { Phrases } from '@/ui/Phrases'
import { Ticker } from '@/ui/Ticker'

function Row({ name, w, scale, stale, fault }: { name: string; w: number | null; scale: number; stale: boolean; fault: boolean }) {
  const pct = w === null ? 0 : Math.min(100, Math.max(0, (w / scale) * 100))
  return (
    <div className="prow">
      <span>{name}</span>
      {w === null && fault ? (
        <b className="pfault"><Phrases text="มิเตอร์ไม่ตอบ" /></b>
      ) : (
        <>
          <span className={stale ? 'bar off' : 'bar'} aria-hidden="true"><i style={{ width: `${pct.toFixed(0)}%` }} /></span>
          <b>{w === null ? '–' : `${Math.round(w)} W`}</b>
        </>
      )}
    </div>
  )
}

/** "ไฟฟ้าตอนนี้": total of the pump and chiller meters. */
export function PowerCard({ pumpW, chillerW, stale, fault }: { pumpW: number | null; chillerW: number | null; stale: boolean; fault?: { pump: boolean; chiller: boolean } }) {
  const total = pumpW === null && chillerW === null ? null : Math.round((pumpW ?? 0) + (chillerW ?? 0))
  const prev = useRef<number | undefined>(undefined)
  const from = prev.current
  useEffect(() => {
    if (total !== null) prev.current = total
  }, [total])
  const scale = Math.max(1000, pumpW ?? 0, chillerW ?? 0)
  return (
    <section className={stale ? 'card pwrc stale' : 'card pwrc'} aria-label={stale ? 'ไฟฟ้าล่าสุด' : 'ไฟฟ้าตอนนี้'}>
      <div className="phead canwrap">
        <span className="circ c48 pad pwr"><Icon name="zap" size={22} /></span>
        <h3><Phrases text={stale ? 'ไฟฟ้าล่าสุด' : 'ไฟฟ้าตอนนี้'} /></h3>
        <span className="big">
          {total === null ? '–' : <Ticker value={total} from={from} />}
          <small>W</small>
        </span>
      </div>
      <Row name="ปั๊มน้ำ" w={pumpW} scale={scale} stale={stale} fault={fault?.pump === true} />
      <Row name="Chiller" w={chillerW} scale={scale} stale={stale} fault={fault?.chiller === true} />
    </section>
  )
}
