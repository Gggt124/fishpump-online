// Doc 3 6.7: the power page. The total and the two meters (water pump, chiller), what today cost at the unit price,
// and the house voltage. A meter that does not answer shows "—" and never counts as 0 W: a total that lost one says so.
// On the phone a page of its own; on narrow and desk the Drawer over the overview.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { archived } from '@/app/features'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useOnline } from '@/app/useOnline'
import { powerTotal } from '@/domain/power'
import { findVoltageRange, rulesFrom } from '@/domain/rules'
import { usePondLive } from '@/pond/usePondLive'
import { usePondReadOnly } from '@/pond/preview'
import { usePower } from '@/pond/usePower'
import { Card } from '@/ui/Card'
import { Icon } from '@/ui/Icon'
import { KeyValueRow, List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { oldLine } from './pondText'
import { StatusWord } from '@/ui/StatusWord'
import { UnitPriceSheet } from './UnitPriceSheet'

const watts = (w: number | null) => (w === null ? '—' : `${Math.round(w)} W`)

/** one meter: its icon, name and watts over a bar of its share; an old, broken or unknown reading says so in a word */
function MeterBar({ label, icon, tone, w, scale, fault, online, aged }: {
  label: string
  icon: 'pump' | 'cool'
  tone: 'pump' | 'cool'
  w: number | null
  scale: number
  fault: boolean
  online: boolean
  aged: boolean
}) {
  const known = online && w !== null
  const pct = known ? Math.min(100, Math.max(0, ((w as number) / scale) * 100)) : 0
  const dull = !known || aged
  return (
    <div className="pmrow">
      <span className="pmh">
        <Icon name={icon} size={20} style={dull ? 'line' : 'duo'} tone={dull ? undefined : tone} />
        <span className="pmn">{label}</span>
        <span className="pmv">
          {known && aged ? (
            <StatusWord level="off" icon="clock">ค่าเก่า</StatusWord>
          ) : !known ? (
            <StatusWord level="off">{online && fault ? 'มิเตอร์ไม่ตอบ' : 'ไม่ทราบ'}</StatusWord>
          ) : null}
          <span className="num pmw">{watts(known ? w : null)}</span>
        </span>
      </span>
      <span className="pwbar" aria-hidden="true">
        <i style={{ width: `${pct.toFixed(0)}%`, background: dull ? 'var(--tone-off)' : `var(--tone-${tone})` }} />
      </span>
    </div>
  )
}

export function PowerScreen() {
  const live = usePondLive()
  const { pondId, view, now } = live
  const phoneOnline = useOnline()
  const navigate = useNavigate()
  const power = usePower(pondId, now)
  const { readOnly } = usePondReadOnly()
  const [pricing, setPricing] = useState(false)

  const frame: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const online = view.online
  const aged = oldLine(view, phoneOnline)
  // the same as the other detail pages: a board that is not there says nothing about now
  const pumpW = online ? power.pumpW : null
  const chillerW = online ? power.chillerW : null
  const { totalW: total, partial } = powerTotal(pumpW, chillerW)

  const [voltLo, voltHi] = findVoltageRange(rulesFrom(live.snapshot.client.alarm_rules?.value) ?? [])
  const volts = online ? power.volts : null
  const voltWord = volts === null ? { level: 'off' as const, text: 'ไม่ทราบ' } : aged ? { level: 'off' as const, text: 'ค่าเก่า', icon: 'clock' as const } : volts >= voltLo && volts <= voltHi ? { level: 'ok' as const, text: 'ปกติ' } : { level: 'warn' as const, text: 'นอกช่วง' }

  const totalLabel = total === null ? 'รวม ไม่ทราบ' : `รวม ${total} วัตต์${partial ? ' เฉพาะที่วัดได้' : ''}`
  const scale = Math.max(1200, pumpW ?? 0, chillerW ?? 0)

  const costArchived = archived('powerCost')

  return (
    <DetailFrame title="ไฟฟ้า" subtitle={live.name} state={frame} onRetry={live.reload}>
      <div className="pstack">
        <Card title="ไฟฟ้าตอนนี้" icon="power" tone={aged || !online ? 'off' : 'power'}>
          <div className="ptot2" role="img" aria-label={totalLabel}>
            <span className={total === null ? 'pbigv num dash' : 'pbigv num'} aria-hidden="true">{total === null ? '—' : total}</span>
            <span className="pu" aria-hidden="true">{total === null ? '' : 'W'}</span>
          </div>
          {partial && <span className="pcap"><Phrases text="รวมเฉพาะที่วัดได้" /></span>}
          {aged && (
            <>
              <StatusWord level="off" icon="clock">ค่าเก่า</StatusWord>
              <span className="pcap"><Phrases text={aged} /></span>
            </>
          )}
          {!online && <Note>{costArchived ? 'บอร์ดออฟไลน์ ไม่ทราบกำลังไฟตอนนี้' : 'บอร์ดออฟไลน์ ไม่ทราบค่าไฟตอนนี้'}</Note>}
          <div className="pmeters">
            <MeterBar label="ปั๊มน้ำ" icon="pump" tone="pump" w={pumpW} scale={scale} fault={power.fault.pump} online={online} aged={!!aged} />
            <MeterBar label="ชิลเลอร์" icon="cool" tone="cool" w={chillerW} scale={scale} fault={power.fault.chiller} online={online} aged={!!aged} />
          </div>
          <span className="pcap"><Phrases text="มิเตอร์วัดไฟของปั๊มน้ำกับชิลเลอร์ ส่วนล้างกรองไม่มีมิเตอร์" /></span>
        </Card>

        <section aria-label={costArchived ? 'การใช้ไฟ' : 'ค่าไฟโดยประมาณ'}>
          <SectionHeader title={costArchived ? 'การใช้ไฟ' : 'ค่าไฟโดยประมาณ'} note={costArchived ? undefined : `฿ ${power.unitPrice} ต่อหน่วย`} />
          <div className="grid grid-cols-2 gap-2.5">
            <div className="ptile">
              <span className="pcap">วันนี้</span>
              {costArchived ? (
                <span className="ptb num">{power.todayKwh === null ? '—' : `${power.todayKwh.toFixed(1)} kWh`}</span>
              ) : (
                <>
                  <span className="ptb num">{power.todayBaht === null ? '—' : `฿ ${power.todayBaht}`}</span>
                  {power.todayKwh !== null && <span className="pcap num">{power.todayKwh.toFixed(1)} kWh</span>}
                </>
              )}
            </div>
            <div className="ptile">
              <span className="pcap">เดือนนี้ถึงวันนี้</span>
              {costArchived ? (
                <span className="ptb num">{power.monthKwh === null ? '—' : `${power.monthKwh.toFixed(1)} kWh`}</span>
              ) : (
                <>
                  <span className="ptb num">{power.monthBaht === null ? '—' : `฿ ${power.monthBaht}`}</span>
                  {power.monthKwh !== null && <span className="pcap num">{power.monthKwh.toFixed(1)} kWh</span>}
                </>
              )}
            </div>
          </div>
          {power.todayPartial && <p className="pcap pnote"><Phrases text="วันนี้นับเฉพาะมิเตอร์ที่มีข้อมูล" /></p>}
          {power.monthPartial && <p className="pcap pnote"><Phrases text="เดือนนี้นับเฉพาะมิเตอร์หรือวันที่มีข้อมูล" /></p>}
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
            <KeyValueRow label="ช่วงที่บอร์ดเตือน" value={`${voltLo}–${voltHi} V`} numeric />
          </List>
        </section>

        <List>
          <ListRow icon="graph" tone="blue" title="ดูกราฟไฟฟ้า" detail="24 ชม. / 7 วัน / 30 วัน" trailing="chevron" onClick={() => navigate('/graph?k=power')} />
          {!costArchived && (
            <ListRow icon="wallet" tone="power" title="ค่าไฟต่อหน่วย" detail={`${power.unitPrice} บาท`} trailing={readOnly ? undefined : 'chevron'} onClick={readOnly ? undefined : () => setPricing(true)} />
          )}
        </List>
      </div>
      {!costArchived && <UnitPriceSheet open={pricing} onClose={() => setPricing(false)} />}
    </DetailFrame>
  )
}
