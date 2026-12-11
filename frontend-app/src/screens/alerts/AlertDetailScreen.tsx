// Board ค4: one alert, what happened and what to do.
import { Link, useParams } from 'react-router'
import { useAckAlert, useAlerts } from '@/alerts/useAlerts'
import { valueText, type AlertView } from '@/domain/alerts'
import { explainError } from '@/domain/errors'
import { agoText, clockText } from '@/domain/format'
import { dryRunState } from '@/domain/values'
import { usePond } from '@/pond/usePond'
import { rememberPond } from '@/pond/usePonds'
import { useShopPhone } from '@/pond/useShopPhone'
import { usePumpActions } from '@/screens/legacy/pond/pumpActions'
import { CallButton, UnlockSteps } from '@/screens/legacy/pond/parts'
import { buzz, useDisplay } from '@/settings/useDisplay'
import type { TbAlarm } from '@/tb/client'
import { LoadError, Splash } from '@/app/theme'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { SecH } from '@/ui/legacy/SecH'
import { GraphLink, OFFLINE_NOTE } from './AlertCard'

const DRY_RUN_HAPPENED =
  'ระบบไม่เห็นน้ำไหลผ่านปั๊ม จึงตัดปั๊มกันมอเตอร์ไหม้ แล้วลองเปิดใหม่เองจนครบจำนวนครั้งที่ตั้งไว้ น้ำก็ยังไม่ไหล เลยล็อกปั๊มไว้จนกว่าจะมีคนมาดู'
const UNLOCK = 'ปลดล็อกและเปิดปั๊ม'
const UNLOCK_OFFLINE_NOTE = 'ติดต่อบ่อไม่ได้ตอนนี้ สั่งไม่ได้'
const DRY_RUN_AFTER = 'ถ้าปลดล็อกแล้วน้ำยังไม่ไหล ระบบจะตัดปั๊มอีกครั้ง ปั๊มไม่เสียหาย ลองตรวจใหม่หรือโทรหาช่าง'

export function AlertDetailScreen() {
  const { alarmId = '' } = useParams()
  const a = useAlerts()
  if (a.error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดแจ้งเตือนไม่สำเร็จ" onRetry={a.refetch} /></main>
  if (a.loading || a.clearedLoading) return <Splash />
  const view = a.active.find((v) => v.id === alarmId)
  if (!view) {
    // only an alarm seen in the cleared history is known to be over; anything else may be a stale link or a failed read
    const cleared = a.clearedIds.has(alarmId)
    return (
      <>
        <header className="appbar">
          <Link className="back" to="/alerts" aria-label="กลับไปหน้าแจ้งเตือน" style={{ color: 'inherit' }}><Icon name="chevl" /></Link>
          <h1>แจ้งเตือน</h1>
        </header>
        <main className="empty">
          <span className={`circ c72 ${cleared ? 'bg-ok' : 'bg-off'}`} style={{ width: 96, height: 96 }}><Icon name={cleared ? 'ccheck' : 'info'} size={32} /></span>
          <h2>{cleared ? 'เรื่องนี้กลับมาปกติแล้ว' : 'ไม่พบเรื่องนี้ในรายการที่ยังค้าง'}</h2>
          <Link className="btn pri" to="/alerts" style={{ textDecoration: 'none', width: 'auto' }}>กลับไปแจ้งเตือน</Link>
        </main>
        <BottomNav current="alerts" />
      </>
    )
  }
  return <Detail view={view} offline={a.offline.has(view.deviceId)} alarm={a.raw[view.id]} />
}

function Detail({ view, offline, alarm }: { view: AlertView; offline: boolean; alarm: TbAlarm }) {
  const ack = useAckAlert()
  const phone = useShopPhone()
  const bad = view.level === 'bad'
  const circ = bad ? 'bg-bad' : view.level === 'warn' ? 'bg-warn' : 'bg-s2'
  const icon = bad ? 'alert' : view.level === 'warn' ? 'calert' : 'info'
  const value = valueText(alarm)
  const happened = [view.title, value ? `ค่าที่บอร์ดเห็น ${value}` : null, `ตั้งแต่ ${clockText(view.since)}`].filter(Boolean).join(' ')
  return (
    <>
      <header className="appbar">
        <Link className="back" to="/alerts" aria-label="กลับไปหน้าแจ้งเตือน" style={{ color: 'inherit' }}><Icon name="chevl" /></Link>
        <h2 style={{ fontSize: '1.375rem', lineHeight: 1.3, flex: 1 }}><Phrases text={view.title} /></h2>
      </header>
      <main className="body">
        <div className={bad ? 'hero bad' : 'hero'} role={bad ? 'alert' : undefined}>
          <span className={`circ c56 ${circ}`}><Icon name={icon} size={30} /></span>
          <div>
            <h1 style={{ fontSize: '1.3125rem' }}>{view.acked ? 'รับทราบแล้ว' : 'ยังไม่แก้'}</h1>
            <p><Phrases text={`${view.pondName} · ตั้งแต่ ${clockText(view.since)} (${agoText(Date.now() - view.since)})`} /></p>
          </div>
        </div>
        {view.isDryRun ? (
          <DryRunBody view={view} phone={phone} />
        ) : (
          <section className="sec">
            <SecH title="เกิดอะไรขึ้น" />
            <div className="card" style={{ gap: 14 }}>
              <p><Phrases text={happened} /></p>
              {view.canAck && (
                <Button variant="secondary" busy={ack.busy === view.id} disabled={offline} onClick={() => void ack.ack(alarm)}>รับทราบ</Button>
              )}
              {view.canAck && offline && <p className="when">{OFFLINE_NOTE}</p>}
              {ack.errors[view.id] && <p role="alert" style={{ color: 'var(--bad)' }}>{ack.errors[view.id]}</p>}
              {view.graph === 'water' && <GraphLink deviceId={view.deviceId} />}
              <Link className="btn ghost" to={`/pond/${view.deviceId}`} onClick={() => rememberPond(view.deviceId)} style={{ textDecoration: 'none' }}>ดูหน้าบ่อ</Link>
              {phone && <CallButton phone={phone} />}
            </div>
          </section>
        )}
      </main>
      <BottomNav current="alerts" />
    </>
  )
}

/** The dry-run lock: the same two steps as the pond page, and the one button that unlocks (board ข10). */
function DryRunBody({ view, phone }: { view: AlertView; phone: string | null }) {
  const live = usePond(view.deviceId)
  const actions = usePumpActions(view.deviceId, live)
  const { display } = useDisplay()
  return (
    <>
      <section className="sec">
        <SecH title="เกิดอะไรขึ้น" />
        <div className="card"><p><Phrases text={DRY_RUN_HAPPENED} /></p></div>
      </section>
      <section className="sec">
        <SecH title="ต้องทำอะไร" />
        <div className="card alert" style={{ gap: 16 }}>
          <UnlockSteps />
          {live.view.dryRunLocked && live.view.online && !live.loading ? (
            <Button variant="danger" pulse onClick={() => { buzz(display); actions.startJob('unlock') }}>{UNLOCK}</Button>
          ) : live.loading || !live.view.online ? (
            <>
              <Button variant="danger" disabled>{UNLOCK}</Button>
              {!live.loading && <p className="when">{UNLOCK_OFFLINE_NOTE}</p>}
            </>
          ) : (
            <>
              {dryRunState(live.snapshot.telemetry.dry_run_state) === 'wait' && <p>{explainError('dry_run_waiting').text}</p>}
              <Link className="btn ghost" to={`/pond/${view.deviceId}`} onClick={() => rememberPond(view.deviceId)} style={{ textDecoration: 'none' }}>ดูหน้าบ่อ</Link>
            </>
          )}
          {phone && <CallButton phone={phone} />}
        </div>
      </section>
      <p className="when"><Phrases text={DRY_RUN_AFTER} /></p>
      {actions.elements}
    </>
  )
}
