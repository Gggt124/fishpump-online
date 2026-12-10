// Board ค3 (the list) and ค5 (nothing to handle): the alerts tab.
import { useState } from 'react'
import { useAckAlert, useAlerts } from '@/alerts/useAlerts'
import { useMotionAllowed } from '@/settings/useDisplay'
import { pondName } from '@/tb/queries'
import { LoadError, Splash } from '@/app/theme'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { SecH } from '@/ui/legacy/SecH'
import { AlertCard } from './AlertCard'

function History({ rows, error, onRetry }: { rows: ReturnType<typeof useAlerts>['history']; error: boolean; onRetry: () => void }) {
  return (
    <section className="sec" aria-label="ก่อนหน้า">
      <SecH title="ก่อนหน้า" note="30 วันล่าสุด" />
      {error ? (
        <div className="card" style={{ gap: 12 }}>
          <p role="alert">โหลดประวัติไม่สำเร็จ</p>
          <Button variant="secondary" onClick={onRetry}>ลองอีกครั้ง</Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="when">ไม่มีเรื่องใน 30 วันล่าสุด</p>
      ) : (
        <div className="list">
          {rows.map((r, i) => (
            <div className="row" key={i}>
              <span className="circ c40 bg-ok"><Icon name="ccheck" size={22} /></span>
              <span className="rt"><b><Phrases text={r.title} /></b><small><Phrases text={r.sub} /></small></span>
              <span className="rv">{r.when}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function AlertsScreen() {
  const a = useAlerts()
  const ack = useAckAlert()
  const motion = useMotionAllowed()
  const [showHistory, setShowHistory] = useState(false)

  const header = (
    <header className="top">
      <div className="nm"><b role="heading" aria-level={1}>แจ้งเตือน</b><small>ทุกบ่อในบัญชี</small></div>
    </header>
  )
  if (a.error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดแจ้งเตือนไม่สำเร็จ" onRetry={a.refetch} /></main>
  if (a.loading) return <Splash />

  if (a.active.length === 0) {
    // No alarm is not the same as fine: a board that lost power raises none, and its pump has stopped too.
    const lost = a.ponds.filter((p) => p.view?.online === false).map(pondName)
    const unknown = a.ponds
      .filter((p) => p.view?.online !== false && (!p.view || p.view.stale || p.view.noData || p.view.linkLost))
      .map(pondName)
    const sure = lost.length === 0 && unknown.length === 0
    return (
      <>
        {header}
        <main className="empty" style={{ justifyContent: showHistory ? 'flex-start' : undefined }}>
          <span className={`circ c72 ${sure ? 'bg-ok' : lost.length ? 'bg-off' : 'bg-warn'}`} style={{ width: 96, height: 96 }}>
            <Icon name={sure ? 'ccheck' : lost.length ? 'wifioff' : 'alert'} size={32} />
          </span>
          <h2>{sure ? 'ไม่มีเรื่องค้าง' : 'ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ'}</h2>
          {sure ? (
            <p><Phrases text="ทุกบ่อปกติดี ถ้ามีเรื่องที่ต้องดู จะขึ้นที่นี่และที่หน้าบ่อ" /></p>
          ) : (
            <>
              {lost.length > 0 && <p><Phrases text={`ติดต่อ ${lost.join(', ')} ไม่ได้`} /></p>}
              {unknown.length > 0 && <p><Phrases text={`${unknown.join(', ')} ค่าเก่า ยังไม่รู้สถานะตอนนี้`} /></p>}
            </>
          )}
          <Button variant="ghost" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)} style={{ width: 'auto' }}>ดูประวัติ 30 วัน</Button>
          {showHistory && <div style={{ width: '100%', textAlign: 'left' }}><History rows={a.history} error={a.historyError} onRetry={a.refetchHistory} /></div>}
        </main>
        <BottomNav current="alerts" />
      </>
    )
  }

  return (
    <>
      {header}
      <main className="body">
        <section className="sec" aria-label="ต้องจัดการ">
          <SecH title="ต้องจัดการ" note={`${a.active.length} เรื่อง`} />
          <div className={motion ? 'al' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {a.active.map((v) => (
              <AlertCard
                key={v.id}
                alert={v}
                offline={a.offline.has(v.deviceId)}
                busy={ack.busy === v.id}
                error={ack.errors[v.id] ?? ''}
                onAck={() => void ack.ack(a.raw[v.id])}
              />
            ))}
          </div>
        </section>
        <History rows={a.history} error={a.historyError} onRetry={a.refetchHistory} />
      </main>
      <BottomNav current="alerts" />
    </>
  )
}
