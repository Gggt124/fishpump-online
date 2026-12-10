// The parts of the pond page (board ข1–ข3).
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { agoText, clockText } from '@/domain/format'
import { ageMs } from '@/domain/freshness'
import type { PondView } from '@/domain/pond'
import type { TileView } from '@/domain/tiles'
import { buzz, useDisplay } from '@/settings/useDisplay'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/legacy/Button'
import { Gauge } from '@/ui/legacy/Gauge'
import { Icon } from '@/ui/legacy/Icon'
import { MiniChart } from '@/ui/legacy/MiniChart'
import { Phrases } from '@/ui/Phrases'
import { SecH } from '@/ui/legacy/SecH'
import { Tile } from '@/ui/legacy/Tile'
import { qk } from '@/app/queryKeys'

const DAY_MS = 24 * 3_600_000
const GAP_MS = 5 * 60_000

/** The water picture with a short state chip. Red for danger, grey for offline (board ข1–ข3). */
export function PondPhoto({ view, now, since }: { view: PondView; now: number; since: number | null }) {
  const ago = view.lastTs === null ? null : agoText(ageMs(view.lastTs, now))
  let cls = 'pond'
  let icon: React.ReactNode
  let text: string
  if (!view.online) {
    cls = 'pond off'
    icon = <Icon name="wifioff" size={15} />
    text = ago ? `ออฟไลน์ · ${ago}` : 'ออฟไลน์'
  } else if (view.level === 'bad') {
    cls = 'pond bad'
    const when = since === null ? '' : ` ตั้งแต่ ${clockText(since)}`
    icon = <span className="dot bad" />
    text = view.dryRunLocked ? `น้ำไม่หมุนเวียน${when}` : `มีเรื่องต้องแก้${when}`
  } else if (view.noData) {
    icon = <span className="dot" />
    text = 'รอค่าแรกจากบอร์ด'
  } else if (view.linkLost && view.lastTs !== null) {
    icon = <Icon name="wifioff" size={15} />
    text = `มือถือหลุดเน็ต · ล่าสุด ${clockText(view.lastTs)}`
  } else if (view.stale && view.lastTs !== null) {
    icon = <Icon name="wifioff" size={15} />
    text = `ค่าเก่า · ล่าสุด ${clockText(view.lastTs)}`
  } else {
    icon = <span className="dot" />
    text = `ออนไลน์ · ${ago}`
  }
  return (
    <div className={cls} style={view.level === 'bad' && view.online ? { height: 150 } : undefined}>
      <span className="chip">{icon}<span><Phrases text={text} /></span></span>
    </div>
  )
}

/** Board ข2: what is wrong, how to fix it, and the one pulsing button. */
export function DangerCard({ view, phone, onUnlock }: { view: PondView; phone: string | null; onUnlock: () => void }) {
  const { display } = useDisplay()
  return (
    <section className="card" role="alert" style={{ gap: 16, border: '2px solid var(--bad)' }}>
      <div className="ahead">
        <span className="circ c56 bg-bad"><Icon name="alert" size={30} /></span>
        <div>
          <h3 style={{ fontSize: '1.375rem' }}>{view.title}</h3>
          <p>{view.detail}</p>
        </div>
      </div>
      {view.dryRunLocked && (
        <>
          <UnlockSteps />
          <Button variant="danger" pulse onClick={() => { buzz(display); onUnlock() }}>ปลดล็อกและเปิดปั๊ม</Button>
        </>
      )}
      {phone && <CallButton phone={phone} />}
    </section>
  )
}

/** The two things to do about a locked pump (board ข2, ค4). */
export function UnlockSteps() {
  return (
    <ol className="steps">
      <li><span className="n">1</span><span>ตรวจว่ามีน้ำในบ่อพัก และท่อหรือกรองไม่อุดตัน</span></li>
      <li><span className="n">2</span><span>แก้แล้วกดปุ่มด้านล่าง บอร์ดจะเปิดปั๊มแล้วเช็กว่าน้ำไหล</span></li>
    </ol>
  )
}

export function CallButton({ phone }: { phone: string }) {
  return (
    <a className="btn sec" href={`tel:${phone.replace(/[^\d+]/g, '')}`} style={{ textDecoration: 'none' }}>
      <Icon name="phone" size={20} />
      โทรหาช่าง
    </a>
  )
}

/** Board ข3: the board still runs on its own; what to check at home. */
export function OfflineCard({ phone }: { phone: string | null }) {
  return (
    <section className="card" style={{ gap: 16 }}>
      <div className="ahead">
        <span className="circ c48 bg-off"><Icon name="wifioff" size={26} /></span>
        <div>
          <h3>บอร์ดยังทำงานตามที่ตั้งไว้</h3>
          <p>ปั๊มและความเย็นยังทำงานเองได้ แต่ตอนนี้แอปดูและสั่งงานไม่ได้ ลองเช็กที่บ้าน</p>
        </div>
      </div>
      <ul className="steps off">
        <li><span className="n ok"><Icon name="check" size={18} /></span><span>ไฟที่บ้านดับหรือเบรกเกอร์ตัดไหม</span></li>
        <li><span className="n ok"><Icon name="check" size={18} /></span><span>อินเทอร์เน็ตหรือเราเตอร์ที่บ้านยังใช้ได้ไหม</span></li>
      </ul>
      {phone && <CallButton phone={phone} />}
    </section>
  )
}

export function WaterSection({ view, now }: { view: PondView; now: number }) {
  let note = 'อัปเดตทุก 30 วินาที'
  if (view.noData) note = 'รอค่าแรกจากบอร์ด'
  else if (!view.online && view.lastTs !== null) note = `ค่าเมื่อ ${agoText(ageMs(view.lastTs, now))}`
  else if (view.stale && view.lastTs !== null) note = `ค่าเมื่อ ${clockText(view.lastTs)}`
  return (
    <section className="sec">
      <SecH title="คุณภาพน้ำ" note={note} />
      <div className="g2">
        <Gauge name="อุณหภูมิน้ำ" view={view.temp} />
        <Gauge name="ค่า pH" view={view.ph} />
      </div>
    </section>
  )
}

export function DevicesSection({ view, onPump, onOpen }: {
  view: PondView
  onPump?: (action: 'stop' | 'start') => void
  onOpen: (page: 'pump' | 'cooling') => void
}) {
  let hint = 'แตะปั๊มน้ำเพื่อเปิดหรือหยุด'
  if (!view.online) hint = 'สั่งงานไม่ได้ตอนนี้'
  else if (view.dryRunLocked) hint = 'ปั๊มน้ำรอการแก้ไข'
  else if (view.noData) hint = 'รอข้อมูลจากบอร์ด'
  const press = (t: TileView, open: 'pump' | 'cooling', pump?: boolean) => {
    if (t.action === 'open') return () => onOpen(open)
    if (pump && (t.action === 'stop' || t.action === 'start') && onPump) return () => onPump(t.action as 'stop' | 'start')
    return undefined
  }
  const off = !view.online
  return (
    <section className="sec">
      <SecH title="อุปกรณ์" note={hint} />
      <div className="g2">
        <Tile kind="pump" view={view.pump} disabled={off} onPress={press(view.pump, 'pump', true)} />
        <Tile kind="cool" view={view.cool} disabled={off} onPress={press(view.cool, 'cooling')} />
        <Tile kind="filter" view={view.wash} disabled={off} onPress={press(view.wash, 'pump')} />
        <Tile kind="guard" view={view.guard} disabled={off} onPress={press(view.guard, 'pump')} />
      </div>
    </section>
  )
}

/** 24 hours of water temperature with the normal band (board ข1, ข3). The full graphs come in plan 3b. */
export function TempChartCard({ deviceId, view, now }: { deviceId: string; view: PondView; now: number }) {
  const tb = useTb()
  const key = view.tempKey
  const q = useQuery({
    queryKey: qk.history(deviceId, key),
    queryFn: () => {
      const end = Date.now()
      return tb.history(deviceId, [key], end - DAY_MS, end)
    },
    refetchInterval: 5 * 60_000,
  })
  const points = q.data?.[key] ?? []
  const last = view.temp.value
  const start = now - DAY_MS
  const [lo, hi] = view.temp.range
  const label = `กราฟอุณหภูมิน้ำ 24 ชั่วโมง${last !== null ? ` ล่าสุด ${last.toFixed(1)} องศา` : ''} ช่วงปกติ ${lo} ถึง ${hi}`
  return (
    <section className="sec">
      <SecH title={view.online ? 'อุณหภูมิน้ำ' : 'อุณหภูมิน้ำ 24 ชั่วโมง'} note="เส้นประคือช่วงที่ไม่มีข้อมูล" />
      <Link className="card" to="/graph" style={{ color: 'inherit', textDecoration: 'none', gap: 14 }}>
        <MiniChart points={points} range={view.temp.range} gapMs={GAP_MS} start={start} end={now} label={label} unit="°" />
        <div className="axis">
          <span>{`เมื่อวาน ${clockText(start)}`}</span>
          <span>
            {view.online
              ? last !== null ? `ตอนนี้ ${last.toFixed(1)}°` : 'ตอนนี้'
              : view.lastTs !== null ? `ข้อมูลหยุดเมื่อ ${clockText(view.lastTs)}` : ''}
          </span>
        </div>
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 48, fontWeight: 600, color: 'var(--brand)' }}>
          ดูกราฟทั้งหมด<Icon name="chevr" size={20} />
        </span>
      </Link>
    </section>
  )
}
