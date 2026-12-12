// Doc 3 6.7: the power page. The total and the two meters (water pump, chiller), what today cost at the unit price,
// and the house voltage. A meter that does not answer shows "—" and never counts as 0 W: a total that lost one says so.
// On the phone a page of its own; on narrow and desk the Drawer over the overview.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useOnline } from '@/app/useOnline'
import { powerTotal } from '@/domain/power'
import { usePondLive } from '@/pond/usePondLive'
import { usePower } from '@/pond/usePower'
import { Card } from '@/ui/Card'
import { KeyValueRow, List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { oldLine } from './pondText'
import { StatusWord } from '@/ui/StatusWord'
import { UnitPriceSheet } from './UnitPriceSheet'

// the band the board warns outside of (doc 3 6.7)
const VOLT_LO = 200
const VOLT_HI = 245

const watts = (w: number | null) => (w === null ? '—' : `${Math.round(w)} W`)

function MeterRow({ label, w, fault, online, aged }: { label: string; w: number | null; fault: boolean; online: boolean; aged: boolean }) {
  const known = online && w !== null
  return (
    <KeyValueRow
      label={label}
      value={
        <span className="pmv">
          {known && aged ? (
            <StatusWord level="off" icon="clock">ค่าเก่า</StatusWord>
          ) : known ? (
            <StatusWord level="ok">ปกติ</StatusWord>
          ) : (
            <StatusWord level="off">{online && fault ? 'มิเตอร์ไม่ตอบ' : 'ไม่ทราบ'}</StatusWord>
          )}
          <span className="num">{watts(known ? w : null)}</span>
        </span>
      }
    />
  )
}

export function PowerScreen() {
  const live = usePondLive()
  const { pondId, view, now } = live
  const phoneOnline = useOnline()
  const navigate = useNavigate()
  const power = usePower(pondId, now)
  const [pricing, setPricing] = useState(false)

  const frame: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const online = view.online
  const aged = oldLine(view, phoneOnline)
  // the same as the other detail pages: a board that is not there says nothing about now
  const pumpW = online ? power.pumpW : null
  const chillerW = online ? power.chillerW : null
  const { totalW: total, partial } = powerTotal(pumpW, chillerW)

  const volts = online ? power.volts : null
  const voltWord = volts === null ? { level: 'off' as const, text: 'ไม่ทราบ' } : aged ? { level: 'off' as const, text: 'ค่าเก่า', icon: 'clock' as const } : volts >= VOLT_LO && volts <= VOLT_HI ? { level: 'ok' as const, text: 'ปกติ' } : { level: 'warn' as const, text: 'นอกช่วง' }

  const totalLabel = total === null ? 'รวม ไม่ทราบ' : `รวม ${total} วัตต์${partial ? ' เฉพาะที่วัดได้' : ''}`
  const today = power.todayKwh === null || power.todayBaht === null ? '—' : `฿ ${power.todayBaht} · ${power.todayKwh.toFixed(1)} kWh`

  return (
    <DetailFrame title="ไฟฟ้า" subtitle={live.name} state={frame} onRetry={live.reload}>
      <div className="pstack">
        <Card>
          <div className="ptot2" role="img" aria-label={totalLabel}>
            <span className={total === null ? 'pbigv num dash' : 'pbigv num'} aria-hidden="true">{total === null ? '—' : total}</span>
            <span className="pu" aria-hidden="true">{total === null ? '' : 'W'}</span>
          </div>
          <span className="pcap"><Phrases text={partial ? 'รวมเฉพาะที่วัดได้' : 'รวมปั๊มน้ำกับชิลเลอร์'} /></span>
          {aged && (
            <>
              <StatusWord level="off" icon="clock">ค่าเก่า</StatusWord>
              <span className="pcap"><Phrases text={aged} /></span>
            </>
          )}
          {!online && <Note>บอร์ดออฟไลน์ ไม่ทราบค่าไฟตอนนี้</Note>}
        </Card>

        <section aria-label="มิเตอร์">
          <List>
            <MeterRow label="ปั๊มน้ำ" w={pumpW} fault={power.fault.pump} online={online} aged={!!aged} />
            <MeterRow label="ชิลเลอร์" w={chillerW} fault={power.fault.chiller} online={online} aged={!!aged} />
          </List>
          <p className="pcap pnote"><Phrases text="มิเตอร์วัดไฟของปั๊มน้ำกับชิลเลอร์ ส่วนล้างกรองไม่มีมิเตอร์" /></p>
        </section>

        <section aria-label="ค่าไฟโดยประมาณ">
          <SectionHeader title="ค่าไฟโดยประมาณ" note={`฿ ${power.unitPrice} ต่อหน่วย`} />
          <List>
            <KeyValueRow label="วันนี้" value={today} numeric />
          </List>
          {power.todayPartial && <p className="pcap pnote"><Phrases text="วันนี้นับเฉพาะมิเตอร์ที่มีข้อมูล" /></p>}
        </section>

        <section aria-label="ไฟบ้าน">
          <SectionHeader title="ไฟบ้าน" />
          <List>
            <KeyValueRow
              label="แรงดันไฟ"
              value={
                <span className="pmv">
                  <StatusWord level={voltWord.level} icon={'icon' in voltWord ? voltWord.icon : undefined}>{voltWord.text}</StatusWord>
                  <span className="num">{volts === null ? '—' : `${Math.round(volts)} V`}</span>
                </span>
              }
            />
            <KeyValueRow label="ช่วงที่บอร์ดเตือน" value={`${VOLT_LO}–${VOLT_HI} V`} numeric />
          </List>
        </section>

        <List>
          <ListRow icon="chart" tone="power" title="ดูกราฟไฟฟ้า" trailing="chevron" onClick={() => navigate('/graph?k=power')} />
          <ListRow icon="wallet" tone="blue" title="ค่าไฟต่อหน่วย" detail={`${power.unitPrice} บาท`} trailing="chevron" onClick={() => setPricing(true)} />
        </List>
      </div>
      <UnitPriceSheet open={pricing} onClose={() => setPricing(false)} />
    </DetailFrame>
  )
}
