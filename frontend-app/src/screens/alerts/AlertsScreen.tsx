// Board ค3 (the list) and ค5 (nothing to handle): the alerts tab.
import { useState } from 'react'
import { useAckAlert, useAlerts } from '@/alerts/useAlerts'
import { useMotionAllowed } from '@/settings/useDisplay'
import { LoadError, Splash } from '@/theme'
import { BottomNav } from '@/ui/BottomNav'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Phrases } from '@/ui/Phrases'
import { SecH } from '@/ui/SecH'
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
    return (
      <>
        {header}
        <main className="empty" style={{ justifyContent: showHistory ? 'flex-start' : undefined }}>
          <span className="circ c72 bg-ok" style={{ width: 96, height: 96 }}><Icon name="ccheck" size={32} /></span>
          <h2>ไม่มีเรื่องค้าง</h2>
          <p><Phrases text="ทุกบ่อปกติดี ถ้ามีเรื่องที่ต้องดู จะขึ้นที่นี่และที่หน้าบ่อ" /></p>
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
