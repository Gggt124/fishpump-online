import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DetailFrame, type FrameState } from '@/app/frames'
import { qk } from '@/app/queryKeys'
import { useOnline } from '@/app/useOnline'
import { useLayout } from '@/app/layout'
import { DRY_RUN_ALARM_TYPE } from '@/domain/pond'
import { durationText } from '@/domain/settingsText'
import { usePond } from '@/pond/usePond'
import { usePonds } from '@/pond/usePonds'
import { useShop } from '@/settings/useShop'
import { useTb } from '@/tb/context'
import { pondName } from '@/tb/queries'
import { Card } from '@/ui/Card'
import { Empty } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { KeyValueRow, List, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { StatusWord } from '@/ui/StatusWord'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const DAY_MS = 86_400_000

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : undefined)
const whole = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function GuardBody({ deviceId, pondTitle }: { deviceId: string; pondTitle: string }) {
  const live = usePond(deviceId)
  const phoneOnline = useOnline()
  const isPhone = useLayout() === 'phone'
  const tb = useTb()
  const { name: shopName, phone } = useShop()
  const [since] = useState(() => Date.now() - 30 * DAY_MS)
  const locks = useQuery({
    queryKey: qk.alarmCount(deviceId, DRY_RUN_ALARM_TYPE, since),
    queryFn: () => tb.alarmCountSince(deviceId, DRY_RUN_ALARM_TYPE, since),
    staleTime: 60_000,
  })

  const cfg = obj(live.snapshot.client.cfg_protection?.value)
  const pump = obj(cfg?.pump)
  const source = cfg?.config_source
  const tile = live.view.guard
  const secs = (v: unknown) => (whole(v) === null ? '–' : durationText(whole(v)!))
  const wait = whole(pump?.retry_wait_min)
  const backoff = pump?.retry_backoff
  const max = whole(pump?.max_retries)
  const frameState: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'

  return (
    <DetailFrame title="กันปั๊มเดินแห้ง" subtitle={pondTitle} backTo="/settings" state={frameState} onRetry={live.reload}>
      <div className="st-stack">
        <Card>
          <div className="st-acts">
            <span className="rico">
              <Icon name="guard" size={26} style="duo" tone={tile.level === 'bad' ? 'bad' : tile.level === 'warn' ? 'warn' : 'guard'} />
            </span>
            <div>
              <StatusWord level={tile.level === 'idle' ? 'off' : tile.level}>{tile.state}</StatusWord>
              <p className="st-hint">{tile.sub}</p>
            </div>
          </div>
          <p className="st-hint" style={{ marginTop: 'var(--sp-8)' }}>
            <Phrases text="ถ้าน้ำไม่ไหลผ่านปั๊ม ระบบตัดปั๊มทันที เพราะปั๊มที่หมุนโดยไม่มีน้ำจะร้อนจนไหม้ได้ภายในไม่กี่นาที" />
          </p>
        </Card>

        <Note level="info">ค่าเหล่านี้ช่างตั้งให้เหมาะกับปั๊มและท่อของบ่อคุณ ถ้าคิดว่าควรเปลี่ยน โทรหาช่างประจำบ่อ</Note>

        {(source === 'clamped' || source === 'defaults_after_error') && (
          <Note level="warn">ค่าบางตัวในบอร์ดเคยตั้งไว้นอกขีดปลอดภัย บอร์ดปรับให้อยู่ในขีดแล้ว แจ้งช่างให้ตรวจ</Note>
        )}
        {source === 'defaults' && <Note level="warn">บอร์ดยังใช้ค่าตั้งต้น ช่างยังไม่ได้ตั้งให้เหมาะกับบ่อนี้</Note>}

        {!pump ? (
          <Note level="warn">{MISSING}</Note>
        ) : (
          <section className="st-sec" aria-label="ค่าที่ช่างตั้ง">
            <SectionHeader title="ค่าที่ตั้งไว้" note="ช่างตั้งไว้ · ดูอย่างเดียว" />
            <List>
              <KeyValueRow label="รอน้ำขึ้นหลังเปิดปั๊ม" value={secs(pump.prime_sec)} />
              <KeyValueRow label="ตัดปั๊มเมื่อไม่มีน้ำนาน" value={secs(pump.dry_trip_sec)} />
              <KeyValueRow label="รอแล้วลองเปิดใหม่" value={wait === null ? '–' : `${wait} นาที`} />
              <KeyValueRow label="เว้นนานขึ้นทุกครั้งที่ลอง" value={typeof backoff === 'boolean' ? (backoff ? 'ใช่' : 'ไม่') : '–'} />
              <KeyValueRow label="ลองใหม่ได้สูงสุด" value={max === null ? '–' : `${max} ครั้ง แล้วล็อก`} />
              <KeyValueRow label="ล็อกปั๊มใน 30 วัน" value={locks.data === undefined ? '–' : `${locks.data} ครั้ง`} />
            </List>
          </section>
        )}

        {phone && (
          <div>
            <a className={isPhone ? 'btn btns full' : 'btn btns'} href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
              <Icon name="phone" size={18} />
              <span>{`โทรหา${shopName ?? 'ช่าง'}`}</span>
            </a>
          </div>
        )}
      </div>
    </DetailFrame>
  )
}

export function GuardScreen() {
  const { deviceId = '' } = useParams()
  const navigate = useNavigate()
  const { ponds, loading, error, retry } = usePonds()

  if (loading || error) {
    return (
      <DetailFrame title="กันปั๊มเดินแห้ง" backTo="/settings" state={error ? 'loadError' : 'loading'} onRetry={retry}>
        <div />
      </DetailFrame>
    )
  }

  const pond = ponds.find((p) => p.id === deviceId)
  if (!pond) {
    return (
      <DetailFrame title="กันปั๊มเดินแห้ง" backTo="/settings">
        <Empty
          icon="pond"
          tone="idle"
          title="ไม่พบบ่อนี้ในบัญชี"
          detail="เปิดตั้งค่าจากหน้าตั้งค่า แล้วเลือกบ่อที่ต้องการ"
          action={{ label: 'กลับไปตั้งค่า', onClick: () => navigate('/settings') }}
        />
      </DetailFrame>
    )
  }

  return <GuardBody key={pond.id} deviceId={pond.id} pondTitle={pondName(pond)} />
}
