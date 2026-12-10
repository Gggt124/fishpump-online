import { Link } from 'react-router'
import type { AlertView } from '@/domain/alerts'
import { rememberPond } from '@/pond/usePonds'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { Tag } from '@/ui/legacy/Tag'

const ICON = { bad: 'alert', warn: 'calert', info: 'info' } as const
const CIRC = { bad: 'bg-bad', warn: 'bg-warn', info: 'bg-s2' } as const

/** Opens the graph of the alarm's own pond, whichever pond the graph tab showed before. */
export function GraphLink({ deviceId, style }: { deviceId: string; style?: React.CSSProperties }) {
  return (
    <Link className="btn ghost" to="/graph" state={{ pondId: deviceId }} onClick={() => rememberPond(deviceId)} style={{ height: 52, textDecoration: 'none', ...style }}>
      ดูกราฟ
    </Link>
  )
}

export const OFFLINE_NOTE = 'ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'

/** One thing that needs attention (board ค3): red card with the way to fix it, or a yellow card with acknowledge. */
export function AlertCard({ alert, offline, busy, error, onAck }: {
  alert: AlertView
  offline: boolean
  busy: boolean
  error: string
  onAck: () => void
}) {
  const bad = alert.level === 'bad'
  return (
    <div>
      <section
        className="card"
        aria-label={alert.title}
        style={{ gap: 14, ...(bad ? { border: '2px solid var(--bad)' } : alert.level === 'warn' ? { background: 'var(--warn-bg)' } : {}) }}
      >
        <div className="ahead">
          <span className={`circ c48 ${CIRC[alert.level]}`}><Icon name={ICON[alert.level]} size={26} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3><Phrases text={alert.title} /></h3>
            <p><Phrases text={alert.sub} /></p>
          </div>
        </div>
        {bad ? (
          <Link className="btn red" to={`/alerts/${alert.id}`} style={{ height: 52, textDecoration: 'none' }}>ดูวิธีแก้</Link>
        ) : (
          <>
            {alert.acked && <div><Tag level="ok">รับทราบแล้ว</Tag></div>}
            {(alert.canAck || alert.graph) && (
              <div style={{ display: 'flex', gap: 10 }}>
                {alert.canAck && (
                  <Button variant="secondary" style={{ height: 52 }} busy={busy} disabled={offline} onClick={onAck}>รับทราบ</Button>
                )}
                {alert.graph === 'water' && <GraphLink deviceId={alert.deviceId} />}
              </div>
            )}
            {alert.canAck && offline && <p className="when">{OFFLINE_NOTE}</p>}
            <Link to={`/alerts/${alert.id}`} style={{ display: 'flex', alignItems: 'center', minHeight: 48, color: 'var(--ink2)', fontSize: '1rem' }}>ดูรายละเอียด</Link>
          </>
        )}
      </section>
      {error && <p role="alert" style={{ margin: '8px 4px 0', color: 'var(--bad)' }}>{error}</p>}
    </div>
  )
}
