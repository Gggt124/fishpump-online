// Doc 3 6.5: the chiller in detail. The ring, the customer's two modes, the curve the technician set (read only).
// On the phone a page of its own; on narrow and desk the Drawer over the overview.
import { useState } from 'react'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useOnline } from '@/app/useOnline'
import { clockText } from '@/domain/format'
import { coolingStored } from '@/domain/shopForms'
import { bool, num, str } from '@/domain/values'
import { useCoolingMode, type CoolMode } from '@/pond/useCoolingMode'
import { usePondReadOnly } from '@/pond/preview'
import { usePondLive } from '@/pond/usePondLive'
import { useShopPhone } from '@/pond/useShopPhone'
import { buzz, useDisplay } from '@/settings/useDisplay'
import { Card } from '@/ui/Card'
import { Dialog } from '@/ui/Dialog'
import { KeyValueRow, List, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { CallShop } from './CallShop'
import { oldLine } from './pondText'
import { Segmented } from '@/ui/Segmented'
import { StatusWord, type StatusLevel } from '@/ui/StatusWord'

const RING = 320.4 // the circumference of the ring (r 51)

const OPTIONS: Array<{ value: CoolMode; text: string }> = [
  { value: 'auto', text: 'อัตโนมัติ' },
  { value: 'force_off', text: 'ปิดไว้' },
]

const OFFLINE_NOTE = 'บอร์ดออฟไลน์ สั่งความเย็นไม่ได้ตอนนี้ บอร์ดยังคุมความเย็นเองตามโหมดที่ตั้งไว้'

/** start: last temperature before the output rises; full: first temperature at the highest output */
function curveEnds(pts: Array<{ tempC: number; volts: number }>): { start: number; full: number } | null {
  if (pts.length < 2) return null
  const max = Math.max(...pts.map((p) => p.volts))
  if (max <= 0) return null
  const rise = pts.findIndex((p) => p.volts > 0)
  return { start: rise > 0 ? pts[rise - 1].tempC : pts[0].tempC, full: pts.find((p) => p.volts === max)!.tempC }
}

type Pt = { tempC: number; volts: number }

/** Doc 3 6.5 / the board's curve: strength (0 to 100 %) over temperature, flat before the first and after the last
 *  point, with a dot where the water is now. The words (0 %, 100 %, the start and full temperatures) are HTML on top
 *  of the drawing, so they keep their size and follow the large-text setting. Grey while nothing here is vouched for.
 *  `dot` is given only when both the temperature and the strength are really known. */
function Curve({ pts, ends, dot, grey }: { pts: Pt[]; ends: { start: number; full: number } | null; dot: { temp: number; duty: number } | null; grey: boolean }) {
  const t0 = pts[0].tempC
  const t1 = pts[pts.length - 1].tempC
  // two points at one temperature have no curve to draw
  if (!(t1 > t0)) return null
  const max = Math.max(...pts.map((p) => p.volts), 1)
  const pad = Math.max(1, (t1 - t0) / 2)
  const lo = t0 - pad
  const hi = t1 + pad
  const x = (t: number) => 40 + Math.min(1, Math.max(0, (t - lo) / (hi - lo))) * 290
  const y = (pct: number) => 130 - pct * 1.2
  const first = y((pts[0].volts / max) * 100)
  const last = y((pts[pts.length - 1].volts / max) * 100)
  const mid = pts.map((p) => `L${x(p.tempC).toFixed(1)},${y((p.volts / max) * 100).toFixed(1)}`).join(' ')
  const d = `M40,${first.toFixed(1)} ${mid} L330,${last.toFixed(1)}`
  const at = (vx: number) => `${Math.min(94, Math.max(6, (vx / 340) * 100)).toFixed(2)}%`
  return (
    <div className="pcw">
      <div className="pcb">
        <svg className={grey ? 'pcrv off' : 'pcrv'} viewBox="0 0 340 140" aria-hidden="true" focusable="false">
          <line className="pcl" x1="40" y1="130" x2="330" y2="130" />
          <line className="pcl dash" x1="40" y1="10" x2="330" y2="10" />
          <path className="pcp" d={d} />
          {dot && <circle className="pcd" cx={x(dot.temp).toFixed(1)} cy={y(Math.min(100, Math.max(0, dot.duty))).toFixed(1)} r="7" />}
        </svg>
        <span className="pcy" style={{ top: `${(10 / 140) * 100}%` }} aria-hidden="true">100%</span>
        <span className="pcy" style={{ top: `${(130 / 140) * 100}%` }} aria-hidden="true">0%</span>
      </div>
      {ends && (
        <div className="pcx" aria-hidden="true">
          <span style={{ left: at(x(ends.start)) }}>{`${ends.start.toFixed(1)}°`}</span>
          <span style={{ left: at(x(ends.full)) }}>{`${ends.full.toFixed(1)}°`}</span>
        </div>
      )}
    </div>
  )
}

export function CoolingScreen() {
  const live = usePondLive()
  const { pondId, view, snapshot } = live
  const t = snapshot.telemetry
  const cool = useCoolingMode(pondId)
  const phoneOnline = useOnline()
  const { display } = useDisplay()
  const { readOnly } = usePondReadOnly()
  const phone = useShopPhone()
  const [asking, setAsking] = useState(false)

  const frame: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const online = view.online
  const { mode, testing, busy } = cool

  const choose = (m: CoolMode) => {
    if (readOnly) return
    if (m === 'force_off') setAsking(true)
    else {
      buzz(display)
      void cool.set(m)
    }
  }

  const duty = num(t.cooling_duty_pct)
  const temp = view.temp.value
  const on = bool(t.cooling_on) === true
  const sensor = str(t.cooling_sensor_state)
  // in auto mode the board switches the chiller off while it cannot read the temperature
  const sensorDead = sensor === 'fault' || ['read_failed', 'out_of_range'].includes(str(t.cooling_fault_code) ?? '')
  // active but not current (over 90 s old, link lost, phone offline): the words below are the last known, never "now"
  const aged = oldLine(view, phoneOnline)
  const stopped = online && !aged && mode === 'auto' && sensorDead
  const tile = view.cool

  let word: { level: StatusLevel; text: string; icon?: 'clock' }
  let head: string
  let sub = ''
  if (!online) {
    word = { level: 'off', text: 'ไม่ทราบ' }
    head = view.lastTs === null ? 'ยังไม่เคยได้รับข้อมูลจากบอร์ด' : `ค่าล่าสุด ${clockText(view.lastTs)}`
  } else if (aged) {
    word = { level: 'off', text: 'ค่าเก่า', icon: 'clock' }
    head = aged
  } else if (testing) {
    word = { level: 'warn', text: 'ช่างกำลังทดสอบ' }
    head = 'ความเย็นอยู่ในโหมดทดสอบ'
  } else if (mode === 'force_off') {
    word = { level: 'off', text: 'ปิดไว้' }
    head = 'ปิดความเย็นไว้'
    sub = 'ไม่ทำความเย็นจนกว่าจะเปลี่ยนกลับ'
  } else if (stopped) {
    word = { level: 'bad', text: 'หยุดอยู่' }
    head = 'เซนเซอร์อุณหภูมิเสีย'
  } else if (tile.level === 'warn') {
    word = { level: 'warn', text: tile.state }
    head = tile.sub
  } else {
    word = on ? { level: 'ok', text: 'ทำงาน' } : { level: 'off', text: 'พัก' }
    head = on ? 'กำลังทำความเย็น' : 'น้ำเย็นพอแล้ว'
    sub = [duty !== null ? `แรง ${Math.round(duty)}%` : null, temp !== null ? `น้ำ ${temp.toFixed(1)}°` : null].filter(Boolean).join(' · ')
  }

  // the ring shows the strength only while the board is cooling by itself
  const showDuty = online && mode === 'auto' && !stopped && duty !== null
  const frac = showDuty ? Math.min(1, Math.max(0, duty / 100)) : 0
  const ringTone = online && !aged && word.level === 'ok' ? 'cool' : 'off'
  const ringLabel = showDuty ? `${aged ? 'ค่าเก่า ' : ''}แรงทำความเย็น ${Math.round(duty)} เปอร์เซ็นต์` : 'ไม่มีค่าแรงทำความเย็น'

  const stored = coolingStored(snapshot.client.cfg_cooling?.value)
  const pts = stored ? [...stored.points].sort((a, b) => a.tempC - b.tempC) : []
  const ends = curveEnds(pts)
  const restMin = stored?.minOffSec != null ? Math.max(1, Math.round(stored.minOffSec / 60)) : null
  const chillerW = view.powerW.chiller
  const sensorWord: { level: StatusLevel; text: string; icon?: 'clock' } = !online ? { level: 'off', text: 'ไม่ทราบ' } : aged ? { level: 'off', text: 'ค่าเก่า', icon: 'clock' } : sensor === 'ok' ? { level: 'ok', text: 'ปกติ' } : sensor === 'fault' ? { level: 'bad', text: 'เสีย' } : { level: 'off', text: 'ไม่ทราบ' }
  // grey while this is not the live, working, open chiller
  const grey = !online || !!aged || sensorDead || mode === 'force_off' || testing || mode === null

  return (
    <DetailFrame title="ชิลเลอร์" subtitle={live.name} state={frame} onRetry={live.reload}>
      <div className="pstack">
        <Card>
          <div className="prow2">
            <div className={`prng ${ringTone}`} role="img" aria-label={ringLabel}>
              <svg viewBox="0 0 112 112" aria-hidden="true" focusable="false">
                <circle className="rtk" cx="56" cy="56" r="51" />
                <circle className="rfl" cx="56" cy="56" r="51" style={{ strokeDashoffset: (RING * (1 - frac)).toFixed(1) }} />
              </svg>
              <div className="rvl" aria-hidden="true">
                <b className="num">{showDuty ? Math.round(duty) : '–'}</b>
                {showDuty && <small>%</small>}
              </div>
            </div>
            <div className="ptx2">
              <StatusWord level={word.level} icon={word.icon}>{word.text}</StatusWord>
              <b className="phead"><Phrases text={head} /></b>
              {sub && <span className="pcap"><Phrases text={sub} sep=" · " /></span>}
            </div>
          </div>
          <b className="pcap">โหมด</b>
          <Segmented
            label="โหมดชิลเลอร์"
            value={mode}
            options={OPTIONS}
            onChange={choose}
            disabled={readOnly || !online || !phoneOnline || testing || busy}
          />
          {busy ? (
            <span className="pcap" role="status">กำลังส่งไปที่บอร์ด…</span>
          ) : (
            <span className="pcap"><Phrases text="อัตโนมัติ: เย็นแรงขึ้นเมื่อน้ำอุ่นขึ้น · ปิดไว้: ไม่ทำความเย็นเลยจนกว่าจะเปลี่ยนกลับ" sep=" · " /></span>
          )}
          {testing && online && <Note level="warn">ช่างกำลังทดสอบความเย็นอยู่ เปลี่ยนโหมดไม่ได้ตอนนี้</Note>}
          {online && !aged && !testing && mode === 'force_off' && <Note level="warn">ปิดความเย็นไว้อยู่ ถ้าอากาศร้อน น้ำอาจร้อนเกินช่วงปกติ</Note>}
          {stopped && (
            <Note level="bad">
              <Phrases text={`เซนเซอร์อุณหภูมิไม่ส่งค่า ชิลเลอร์หยุดเองจนกว่าเซนเซอร์จะกลับมา${phone ? '' : ' โทรหาช่าง'}`} />
            </Note>
          )}
          {stopped && <CallShop phone={phone} />}
          {!online && <Note>{OFFLINE_NOTE}</Note>}
        </Card>

        <section aria-label="เย็นแรงแค่ไหน">
          <SectionHeader title="เย็นแรงแค่ไหน" note="ช่างตั้งไว้" />
          <Card>
            {pts.length >= 2 && (
              <Curve pts={pts} ends={ends} dot={showDuty && temp !== null ? { temp, duty } : null} grey={grey} />
            )}
            {ends ? (
              <Note>{`เริ่มเย็นที่ ${ends.start.toFixed(1)}° และเย็นแรงสุดที่ ${ends.full.toFixed(1)}° ถ้าอยากเปลี่ยน ติดต่อช่างประจำบ่อ`}</Note>
            ) : (
              <span className="pcap">ยังไม่มีข้อมูลความเย็นจากบอร์ด</span>
            )}
            {restMin !== null && (
              <span className="pcap"><Phrases text={`ระบบพักคอมเพรสเซอร์อย่างน้อย ${restMin} นาทีหลังปิดทุกครั้ง เพื่อไม่ให้เครื่องเสีย บางครั้งจึงเริ่มเย็นช้ากว่าที่คาด`} /></span>
            )}
          </Card>
        </section>

        <section aria-label="ตอนนี้">
          <SectionHeader title="ตอนนี้" note={aged ? (view.lastTs === null ? 'ค่าเก่า' : `ค่าเก่า · ${clockText(view.lastTs)}`) : undefined} />
          <List>
            <KeyValueRow label="เซนเซอร์" value={<StatusWord level={sensorWord.level} icon={sensorWord.icon}>{sensorWord.text}</StatusWord>} />
            <KeyValueRow label="อุณหภูมิน้ำ" value={online && temp !== null ? `${temp.toFixed(1)}°` : '–'} numeric />
            <KeyValueRow label="ไฟที่ชิลเลอร์ใช้" value={online && chillerW !== null ? `${Math.round(chillerW)} W` : '–'} numeric />
          </List>
        </section>
      </div>

      <Dialog
        open={asking}
        title="ปิดความเย็น?"
        detail="ชิลเลอร์จะไม่ทำความเย็นเลยจนกว่าจะเปลี่ยนกลับเป็นอัตโนมัติ ถ้าอากาศร้อน น้ำอาจร้อนเกินช่วงปกติ"
        confirm={{
          label: 'ปิดความเย็น',
          variant: 'danger',
          onClick: () => {
            setAsking(false)
            // the board may have gone away or been put in test while the question was open: send nothing then
            if (!online || testing || !phoneOnline) return
            buzz(display)
            void cool.set('force_off')
          },
        }}
        cancel={{ onClick: () => setAsking(false) }}
      />
    </DetailFrame>
  )
}
