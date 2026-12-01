// Board ง4: the dry-run guard, read only. The values are the technician's; the owner can see them and call.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { DRY_RUN_ALARM_TYPE } from '@/domain/pond'
import { durationText } from '@/domain/settingsText'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import { PondLoading } from '@/screens/pond/PondLoading'
import { useShop } from '@/settings/useShop'
import { useTb } from '@/tb/context'
import { LoadError, Splash } from '@/theme'
import { BottomNav } from '@/ui/BottomNav'
import { Icon } from '@/ui/Icon'
import { Phrases } from '@/ui/Phrases'
import { SecH } from '@/ui/SecH'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const DAY_MS = 86_400_000
const CIRC = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', idle: 'bg-off', off: 'bg-off' } as const

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : undefined)
const whole = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function Warning({ text }: { text: string }) {
  return (
    <div className="note warn">
      <Icon name="alert" size={22} />
      <span><Phrases text={text} /></span>
    </div>
  )
}

function Body({ deviceId }: { deviceId: string }) {
  const live = usePond(deviceId)
  const tb = useTb()
  const { phone } = useShop()
  // one month back from the moment the screen opened
  const [since] = useState(() => Date.now() - 30 * DAY_MS)
  const locks = useQuery({
    queryKey: ['alarmCount', deviceId, DRY_RUN_ALARM_TYPE, since],
    queryFn: () => tb.alarmCountSince(deviceId, DRY_RUN_ALARM_TYPE, since),
    staleTime: 60_000,
  })
  if (live.loading) return <PondLoading live={live} />

  const cfg = obj(live.snapshot.client.cfg_protection?.value)
  const pump = obj(cfg?.pump)
  const source = cfg?.config_source
  const tile = live.view.guard
  const secs = (v: unknown) => (whole(v) === null ? '–' : durationText(whole(v)!))
  const wait = whole(pump?.retry_wait_min)
  const backoff = pump?.retry_backoff
  const max = whole(pump?.max_retries)

  return (
    <main className="body" style={{ gap: 20 }}>
      <section className="card" style={{ gap: 14 }}>
        <div className="phead">
          <span className={`circ c56 ${CIRC[tile.level]}`}><Icon name="guard" size={30} /></span>
          <div style={{ flex: 1 }}>
            <h2 style={{ fontSize: '1.375rem' }}>{tile.state}</h2>
            <span className="when">{tile.sub}</span>
          </div>
        </div>
        <p style={{ color: 'var(--ink2)' }}>
          <Phrases text="ถ้าน้ำไม่ไหลผ่านปั๊ม ระบบตัดปั๊มทันที เพราะปั๊มที่หมุนโดยไม่มีน้ำจะร้อนจนไหม้ได้ภายในไม่กี่นาที" />
        </p>
      </section>
      <div className="note">
        <span style={{ color: 'var(--ink2)' }}><Icon name="lock" size={22} /></span>
        <span><Phrases text="ค่าเหล่านี้ช่างตั้งให้เหมาะกับปั๊มและท่อของบ่อคุณ ถ้าคิดว่าควรเปลี่ยน โทรหาช่างประจำบ่อ" /></span>
      </div>
      {(source === 'clamped' || source === 'defaults_after_error') && (
        <Warning text="ค่าบางตัวในบอร์ดเคยตั้งไว้นอกขีดปลอดภัย บอร์ดปรับให้อยู่ในขีดแล้ว แจ้งช่างให้ตรวจ" />
      )}
      {source === 'defaults' && <Warning text="บอร์ดยังใช้ค่าตั้งต้น ช่างยังไม่ได้ตั้งให้เหมาะกับบ่อนี้" />}
      {!pump ? (
        <div className="note"><span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span><span><Phrases text={MISSING} /></span></div>
      ) : (
        <section className="sec">
          <SecH title="ค่าที่ตั้งไว้" note="ตั้งโดยช่าง" />
          <div className="card" style={{ gap: 0 }}>
            <div className="kv"><span>รอน้ำขึ้นหลังเปิดปั๊ม</span><b>{secs(pump.prime_sec)}</b></div>
            <div className="kv"><span>ตัดปั๊มเมื่อไม่มีน้ำนาน</span><b>{secs(pump.dry_trip_sec)}</b></div>
            <div className="kv"><span>รอแล้วลองเปิดใหม่</span><b>{wait === null ? '–' : `${wait} นาที`}</b></div>
            <div className="kv"><span>เว้นนานขึ้นทุกครั้งที่ลอง</span><b>{typeof backoff === 'boolean' ? (backoff ? 'ใช่' : 'ไม่') : '–'}</b></div>
            <div className="kv"><span>ลองใหม่ได้สูงสุด</span><b>{max === null ? '–' : `${max} ครั้ง แล้วล็อก`}</b></div>
          </div>
        </section>
      )}
      <section className="card" style={{ gap: 0 }}>
        <div className="kv"><span>ล็อกปั๊มใน 30 วัน</span><b>{locks.data === undefined ? '–' : `${locks.data} ครั้ง`}</b></div>
      </section>
      {phone && (
        <a className="btn sec" href={`tel:${phone.replace(/[^\d+]/g, '')}`} style={{ textDecoration: 'none' }}>
          <Icon name="phone" size={20} />โทรหาช่าง
        </a>
      )}
    </main>
  )
}

export function GuardScreen() {
  const { pond, loading, error, retry } = useCurrentPond()
  if (error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดรายชื่อบ่อไม่สำเร็จ" onRetry={retry} /></main>
  if (loading) return <Splash />
  return (
    <>
      <header className="appbar">
        <Link className="back" to="/settings" aria-label="กลับไปตั้งค่า" style={{ color: 'inherit' }}><Icon name="chevl" size={26} /></Link>
        <h1>กันปั๊มเดินแห้ง</h1>
      </header>
      {pond && <Body key={pond.id} deviceId={pond.id} />}
      <BottomNav current="settings" />
    </>
  )
}
