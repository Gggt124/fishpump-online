import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ackShopAlert } from '@/alerts/ack'
import { useAlerts } from '@/alerts/useAlerts'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk, qkRoot } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { useOnline } from '@/app/useOnline'
import { alertDetailSections, valueText, type AlertView } from '@/domain/alerts'
import { explainError } from '@/domain/errors'
import { agoText, clockText } from '@/domain/format'
import { useShopPonds } from '@/shop/useShopPonds'
import type { TbAlarm } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { useEmbedded } from '@/ui/embedded'
import { Icon } from '@/ui/Icon'
import { List, ListRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { useToast } from '@/ui/Toast'

export interface ShopDeviceCustomer {
  title: string | null
  phone: string | null
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^0-9+*#]/g, '')}`
}

/** Shop alert detail view (`/shop/alerts/:alarmId`): 3-part narrative, pond/customer context, and `shop_ack` action. */
export function ShopAlertDetailPanel({
  alarmId: propAlarmId,
  customerByDevice: propCustomerByDevice,
}: {
  alarmId?: string
  customerByDevice?: Record<string, ShopDeviceCustomer>
}) {
  const params = useParams()
  const navigate = useNavigate()
  const phoneOnline = useOnline()
  const embedded = useEmbedded()
  const tb = useTb()
  const { user } = useSession()
  const a = useAlerts()
  const shop = useShopPonds()
  const customers = useQuery({
    queryKey: qk.customers(),
    queryFn: () => tb.listCustomers(),
    enabled: !!user && !propCustomerByDevice,
  })

  const alarmId = propAlarmId ?? params.alarmId ?? ''

  const frameState: FrameState = a.error
    ? 'loadError'
    : a.loading || a.clearedLoading
      ? 'loading'
      : embedded || phoneOnline
        ? 'ready'
        : 'phoneOffline'

  if (a.error || a.loading || a.clearedLoading) {
    return (
      <DetailFrame title="แจ้งเตือน" backTo="/shop/alerts" state={frameState} onRetry={a.refetch}>
        {null}
      </DetailFrame>
    )
  }

  const view = a.active.find((v) => v.id === alarmId)
  if (!view) {
    const clearedItem = a.clearedItems.find((c) => c.id === alarmId)
    const cleared = !!clearedItem || a.clearedIds.has(alarmId)
    return (
      <DetailFrame title="แจ้งเตือน" backTo="/shop/alerts" state={frameState}>
        <div className="empty" role="status">
          <Icon name={cleared ? 'ok' : 'info'} size={34} style={cleared ? 'duo' : 'line'} tone={cleared ? 'guard' : undefined} />
          <h2>{cleared ? 'เรื่องนี้กลับมาปกติแล้ว' : 'ไม่พบเรื่องนี้ในรายการที่ยังค้าง'}</h2>
          <div className="shop-empty-acts">
            {clearedItem && (
              <Button variant="secondary" full={false} onClick={() => navigate(`/shop/pond/${clearedItem.deviceId}`, { state: { backTo: `/shop/alerts/${alarmId}` } })}>
                เปิดบ่อ
              </Button>
            )}
            {!embedded && (
              <Button variant="primary" full={false} onClick={() => navigate('/shop/alerts')}>
                กลับไปแจ้งเตือน
              </Button>
            )}
          </div>
        </div>
      </DetailFrame>
    )
  }

  let customer: ShopDeviceCustomer | undefined = propCustomerByDevice?.[view.deviceId]
  if (!customer) {
    const pond = shop.ponds.find((p) => p.id === view.deviceId)
    const cust = pond?.customerId ? customers.data?.find((c) => c.id === pond.customerId) : undefined
    customer = {
      title: cust?.title ?? pond?.customerTitle ?? null,
      phone: cust?.phone ?? null,
    }
  }

  return (
    <DetailBody
      key={view.id}
      view={view}
      alarm={a.raw[view.id]}
      meta={a.ruleMeta[view.deviceId]}
      customer={customer}
      phoneOnline={phoneOnline}
    />
  )
}

function DetailBody({
  view,
  alarm,
  meta,
  customer,
  phoneOnline,
}: {
  view: AlertView
  alarm: TbAlarm
  meta: ReturnType<typeof useAlerts>['ruleMeta'][string]
  customer: ShopDeviceCustomer
  phoneOnline: boolean
}) {
  const navigate = useNavigate()
  const tb = useTb()
  const qc = useQueryClient()
  const toast = useToast()
  const layout = useLayout()
  const embedded = useEmbedded()
  const { user } = useSession()
  const [acking, setAcking] = useState(false)
  const [ackError, setAckError] = useState<string | null>(null)
  const [now] = useState(() => Date.now())

  const sections = alertDetailSections(alarm, view, meta)
  const reading = valueText(alarm)
  const subtitle = customer.title ? `${view.pondName} · ${customer.title}` : view.pondName
  const detailLine = [subtitle, reading, `ตั้งแต่ ${clockText(view.since)} (${agoText(now - view.since)})`].filter(Boolean).join(' · ')

  const nowStatusText =
    alarm.status === 'CLEARED'
      ? 'กลับมาปกติแล้ว'
      : view.isDryRun
        ? 'ปั๊มถูกล็อกจนกว่าจะมีคนปลดล็อก · ตรวจน้ำในบ่อ ตะกร้ากรอง และวาล์ว แล้วปลดล็อกในหน้าบ่อ'
        : `เรื่องนี้ยังเป็นอยู่${reading ? ` (${reading})` : ''} · ${view.acked ? 'ลูกค้ากดรับทราบแล้ว' : 'ลูกค้ายังเห็นเรื่องนี้เป็นเรื่องใหม่'}`

  const onShopAck = async () => {
    if (acking || !user) return
    setAcking(true)
    setAckError(null)
    try {
      const res = await ackShopAlert(tb, alarm, {
        id: user.id,
        name: user.firstName || user.email || 'ร้าน',
      })
      if (res.ok) {
        await Promise.all([
          qc.invalidateQueries({ queryKey: qkRoot('alarms') }),
          qc.invalidateQueries({ queryKey: qkRoot('ponds') }),
        ])
        toast.show('รับทราบแล้ว', { level: 'done' })
      } else {
        setAckError(explainError(res.error).text)
      }
    } finally {
      setAcking(false)
    }
  }

  const headIcon: { name: 'bad' | 'warn' | 'info'; tone: 'bad' | 'warn' | 'blue'; cls: string } =
    view.level === 'bad'
      ? { name: 'bad', tone: 'bad', cls: 'bad' }
      : view.level === 'warn'
        ? { name: 'warn', tone: 'warn', cls: 'warn' }
        : { name: 'info', tone: 'blue', cls: 'info' }

  const shopAcked = view.shopAck !== null
  const stateClass = shopAcked ? 'ok' : view.level === 'bad' ? 'bad' : view.level === 'warn' ? 'warn' : 'off'
  const customerPhone = customer.phone?.trim() ? customer.phone : null
  const dualActions = !shopAcked && !!customerPhone

  return (
    <DetailFrame title={view.title} subtitle={subtitle} backTo="/shop/alerts" state={embedded || phoneOnline ? 'ready' : 'phoneOffline'}>
      <div className="al-stack">
        <section className="al-det-head" aria-label={view.title}>
          <span className={`al-det-ico ${headIcon.cls}`} aria-hidden="true">
            <Icon name={headIcon.name} size={28} style="duo" tone={headIcon.tone} />
          </span>
          <div className="al-det-meta">
            <h2>{view.title}</h2>
            <span className="al-det-sub"><Phrases text={detailLine} /></span>
            <span className={`al-det-state ${stateClass}`}>
              {view.shopAck
                ? `รับทราบโดย ${view.shopAck.name} · ${clockText(view.shopAck.at)} (${agoText(now - view.shopAck.at)})`
                : 'ยังไม่มีใครรับทราบ'}
            </span>
          </div>
        </section>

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
              <h2>ร้านควรทำอะไรต่อ</h2>
              <p><Phrases text={nowStatusText} /></p>
            </div>
          </section>
        </div>

        <List>
          <ListRow
            icon="pond"
            tone="blue"
            title="เปิดหน้าบ่อนี้"
            detail={subtitle}
            trailing="chevron"
            onClick={() => navigate(`/shop/pond/${view.deviceId}`, { state: { backTo: `/shop/alerts/${view.id}` } })}
          />
        </List>

        <div className="al-stack">
          {view.shopAck && (
            <Note level="info">ร้านรับทราบแล้ว ลูกค้ายังเห็นเรื่องนี้เป็นเรื่องใหม่จนกว่าจะกดเอง</Note>
          )}
          {!shopAcked && !phoneOnline && (
            <Note level="info">เครื่องนี้ไม่มีอินเทอร์เน็ต บันทึกรับทราบไม่ได้ตอนนี้</Note>
          )}
          {ackError && <Note level="bad">{ackError}</Note>}

          <div className={dualActions ? 'al-acts pair' : 'al-acts'}>
            {!shopAcked && (
              <Button
                variant="primary"
                full={false}
                busy={acking}
                busyText="กำลังบันทึก…"
                disabled={!phoneOnline}
                onClick={() => void onShopAck()}
              >
                รับทราบ
              </Button>
            )}
            {customerPhone && (
              <a
                className={layout === 'phone' && !dualActions ? 'btn btns full' : 'btn btns'}
                href={telHref(customerPhone)}
              >
                <Icon name="phone" size={20} style="line" />
                โทรหาลูกค้า
              </a>
            )}
          </div>
        </div>
      </div>
    </DetailFrame>
  )
}
