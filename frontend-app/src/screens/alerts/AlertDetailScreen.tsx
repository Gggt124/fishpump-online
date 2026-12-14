import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useAckAlert, useAlerts } from '@/alerts/useAlerts'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { useOnline } from '@/app/useOnline'
import { alertDetailSections, valueText, type AlertView } from '@/domain/alerts'
import { explainError } from '@/domain/errors'
import { agoText, clockText } from '@/domain/format'
import { can } from '@/domain/permissions'
import { dryRunState, num } from '@/domain/values'
import { baselineOf, flowLimitMs } from '@/pond/commands'
import { runJob } from '@/pond/jobs'
import { usePond } from '@/pond/usePond'
import { rememberPond } from '@/pond/usePonds'
import { useShopPhone } from '@/pond/useShopPhone'
import { useDisplay, buzz } from '@/settings/useDisplay'
import type { TbAlarm } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { useEmbedded } from '@/ui/embedded'
import { Icon } from '@/ui/Icon'
import { List, ListRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { StatusHero } from '@/ui/StatusHero'
import { useToast } from '@/ui/Toast'

const OFFLINE_NOTE = 'ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'
const UNLOCK = 'ปลดล็อกและเปิดปั๊ม'
const UNLOCK_OFFLINE_NOTE = 'ติดต่อบ่อไม่ได้ตอนนี้ สั่งไม่ได้'
const DRY_RUN_CHECKS = ['น้ำในบ่อท่วมปากท่อดูด', 'ตะกร้ากรองหน้าปั๊มไม่ตัน', 'วาล์วท่อดูดและท่อส่งเปิดอยู่']

function telHref(phone: string) {
  return `tel:${phone.replace(/[^0-9+*#]/g, '')}`
}

export function AlertDetailScreen({ alarmId: propAlarmId }: { alarmId?: string }) {
  const params = useParams()
  const navigate = useNavigate()
  const phoneOnline = useOnline()
  const alarmId = propAlarmId ?? params.alarmId ?? ''
  const embedded = useEmbedded()
  const a = useAlerts()

  const frameState: FrameState = a.error
    ? 'loadError'
    : a.loading || a.clearedLoading
      ? 'loading'
      : !phoneOnline
        ? 'phoneOffline'
        : 'ready'

  if (a.error || a.loading || a.clearedLoading) {
    return (
      <DetailFrame title="แจ้งเตือน" state={frameState} onRetry={a.refetch}>
        {null}
      </DetailFrame>
    )
  }

  const view = a.active.find((v) => v.id === alarmId)
  if (!view) {
    const cleared = a.clearedIds.has(alarmId)
    return (
      <DetailFrame title="แจ้งเตือน">
        <div className="empty" role="status">
          <Icon name={cleared ? 'ok' : 'info'} size={34} style={cleared ? 'duo' : 'line'} tone={cleared ? 'guard' : undefined} />
          <h2>{cleared ? 'เรื่องนี้กลับมาปกติแล้ว' : 'ไม่พบเรื่องนี้ในรายการที่ยังค้าง'}</h2>
          {!embedded && (
            <Button variant="primary" full={false} onClick={() => navigate('/alerts')}>
              กลับไปแจ้งเตือน
            </Button>
          )}
        </div>
      </DetailFrame>
    )
  }

  return (
    <DetailBody
      view={view}
      offline={a.offline.has(view.deviceId)}
      alarm={a.raw[view.id]}
      meta={a.ruleMeta[view.deviceId]}
    />
  )
}

function DetailBody({
  view,
  offline,
  alarm,
  meta,
}: {
  view: AlertView
  offline: boolean
  alarm: TbAlarm
  meta: ReturnType<typeof useAlerts>['ruleMeta'][string]
}) {
  const navigate = useNavigate()
  const ack = useAckAlert()
  const toast = useToast()
  const phone = useShopPhone()
  const layout = useLayout()
  const { role } = useSession()
  const canAckRole = role === null || can(role, 'alerts.ackCustomer')
  const [now] = useState(() => Date.now())

  const sections = alertDetailSections(alarm, view, meta)
  const heroLevel = view.acked ? 'off' : view.level === 'bad' ? 'bad' : view.level === 'warn' ? 'warn' : 'off'
  const val = valueText(alarm)
  const detailLine = [view.pondName, val, `ตั้งแต่ ${clockText(view.since)} (${agoText(now - view.since)})`].filter(Boolean).join(' · ')

  const onAck = async () => {
    if (await ack.ack(alarm)) toast.show('รับทราบแล้ว', { level: 'done' })
  }

  const links = (
    <List>
      {view.ruleId !== null && !view.isDryRun && (
        <ListRow
          icon="tune"
          tone="blue"
          title="กฎที่แจ้ง"
          detail={view.ruleBy ? `ตั้งโดย ${view.ruleBy}` : undefined}
          trailing="chevron"
          onClick={() => navigate(`/alerts/rules/${view.ruleId}?pond=${view.deviceId}`)}
        />
      )}
      {view.graph === 'water' && (
        <ListRow
          icon="chart"
          tone="blue"
          title="ดูกราฟค่าน้ำ"
          trailing="chevron"
          onClick={() => {
            rememberPond(view.deviceId)
            navigate('/graph', { state: { pondId: view.deviceId } })
          }}
        />
      )}
      <ListRow
        icon="pond"
        tone="blue"
        title="ดูหน้าบ่อ"
        trailing="chevron"
        onClick={() => {
          rememberPond(view.deviceId)
          navigate(`/pond/${view.deviceId}`)
        }}
      />
    </List>
  )

  const headIcon: { name: 'bad' | 'warn' | 'info'; tone: 'bad' | 'warn' | 'blue'; cls: string } =
    view.level === 'bad'
      ? { name: 'bad', tone: 'bad', cls: 'bad' }
      : view.level === 'warn'
        ? { name: 'warn', tone: 'warn', cls: 'warn' }
        : { name: 'info', tone: 'blue', cls: 'info' }
  const stateClass = view.acked ? 'ok' : view.level === 'bad' ? 'bad' : view.level === 'warn' ? 'warn' : 'off'
  const dualActions = (view.canAck && canAckRole) && !!phone

  return (
    <DetailFrame title={view.title} subtitle={view.pondName}>
      <div className="al-stack">
        {view.isDryRun ? (
          <StatusHero level={heroLevel} title={view.acked ? 'รับทราบแล้ว' : 'ยังไม่แก้'} detail={detailLine} />
        ) : (
          <section className="al-det-head" aria-label={view.title}>
            <span className={`al-det-ico ${headIcon.cls}`} aria-hidden="true">
              <Icon name={headIcon.name} size={28} style="duo" tone={headIcon.tone} />
            </span>
            <div className="al-det-meta">
              <h2>{view.title}</h2>
              <span className="al-det-sub"><Phrases text={detailLine} /></span>
              <span className={`al-det-state ${stateClass}`}>{view.acked ? 'รับทราบแล้ว' : 'ยังไม่แก้'}</span>
            </div>
          </section>
        )}

        <div className="al-steps">
          <section className="al-step">
            <span className="al-step-ic"><Icon name="info" size={20} style="duo" tone="blue" /></span>
            <div className="al-step-tx">
              <h2>เกิดอะไรขึ้น</h2>
              <p><Phrases text={sections.happened} /></p>
            </div>
          </section>
          <section className="al-step">
            <span className="al-step-ic"><Icon name="cpu" size={20} style="duo" tone="guard" /></span>
            <div className="al-step-tx">
              <h2>บอร์ดทำอะไรไปแล้ว</h2>
              <p><Phrases text={sections.boardDid} /></p>
            </div>
          </section>
          <section className="al-step">
            <span className="al-step-ic"><Icon name="todo" size={20} style="duo" tone="blue" /></span>
            <div className="al-step-tx">
              <h2>ควรทำอะไรต่อ</h2>
              <p><Phrases text={sections.whatNext} /></p>
            </div>
          </section>
        </div>

        {links}

        {view.isDryRun ? (
          <DryRunUnlock view={view} phone={phone} />
        ) : (
          <div className="al-stack">
            {view.canAck && canAckRole && offline && <Note level="info">{OFFLINE_NOTE}</Note>}
            {ack.errors[view.id] && <Note level="bad">{ack.errors[view.id]}</Note>}
            <div className={dualActions ? 'al-acts pair' : 'al-acts'}>
              {view.canAck && canAckRole ? (
                <Button variant="primary" full={false} busy={ack.busy === view.id} disabled={offline} onClick={() => void onAck()}>
                  รับทราบ
                </Button>
              ) : view.acked ? (
                <Button variant="done" icon="ok">
                  รับทราบแล้ว
                </Button>
              ) : null}
              {phone && (
                <a className={layout === 'phone' && !dualActions ? 'btn btns full' : 'btn btns'} href={telHref(phone)}>
                  <Icon name="phone" size={20} style="line" />
                  โทรหาช่าง
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </DetailFrame>
  )
}

function DryRunUnlock({ view, phone }: { view: AlertView; phone: string | null }) {
  const tb = useTb()
  const navigate = useNavigate()
  const layout = useLayout()
  const { display } = useDisplay()
  const live = usePond(view.deviceId)
  const trips = num(live.snapshot.telemetry.dry_run_trips) ?? 0
  const waiting = dryRunState(live.snapshot.telemetry.dry_run_state) === 'wait'

  const unlock = () => {
    if (waiting) return
    buzz(display)
    runJob(
      (m, p) => tb.rpc(view.deviceId, m, p),
      view.deviceId,
      'unlock',
      () => baselineOf(live.latestSnapshot()),
      flowLimitMs(live.snapshot),
    )
    navigate(`/pond/${view.deviceId}/working/unlock`)
  }

  return (
    <div className="al-stack">
      <div className="al-box">
        {trips > 0 && (
          <p><Phrases text={`กันเดินแห้งตัดปั๊ม ${trips} ครั้งติด ก่อนปลดล็อก ตรวจให้แน่ใจว่า`} /></p>
        )}
        <ul className="pchk">
          {DRY_RUN_CHECKS.map((c) => (
            <li key={c}>
              <Icon name="ok" size={20} style="duo" tone="guard" />
              <span><Phrases text={c} /></span>
            </li>
          ))}
        </ul>
      </div>
      {live.view.dryRunLocked && live.view.online && !live.loading ? (
        <Button variant="primary" pulse icon="unlock" onClick={unlock}>
          {UNLOCK}
        </Button>
      ) : live.loading || !live.view.online ? (
        <>
          <Button variant="primary" disabled>
            {UNLOCK}
          </Button>
          {!live.loading && <Note level="info">{UNLOCK_OFFLINE_NOTE}</Note>}
        </>
      ) : (
        waiting && <Note level="warn">{explainError('dry_run_waiting').text}</Note>
      )}
      {phone && (
        <a className={layout === 'phone' ? 'btn btns full' : 'btn btns'} href={telHref(phone)}>
          <Icon name="phone" size={20} style="line" />
          โทรหาช่าง
        </a>
      )}
    </div>
  )
}
