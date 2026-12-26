import { Outlet, useNavigate, useOutlet, useParams } from 'react-router'
import { useAlerts } from '@/alerts/useAlerts'
import { DetailHost, PageFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useCustomerBell } from '@/app/shells/customerChrome'
import { useOnline } from '@/app/useOnline'
import { Tabs } from '@/ui/Tabs'
import { AlertsFeedTab } from './AlertsFeedTab'
import { ChannelsTab } from './ChannelsTab'
import { RulesTab } from './RulesTab'

export type AlertsTab = 'feed' | 'rules' | 'channels'

export function AlertsScreen({ tab = 'feed' }: { tab?: AlertsTab }) {
  const layout = useLayout()
  const phone = layout === 'phone'
  const navigate = useNavigate()
  const outlet = useOutlet()
  const params = useParams()
  const phoneOnline = useOnline()
  const { bell, popover } = useCustomerBell()
  const a = useAlerts()

  if (phone && outlet) return <Outlet />

  const frameState: FrameState = a.error ? 'loadError' : a.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'

  return (
    <PageFrame
      title="แจ้งเตือน"
      description={phone ? undefined : 'ทุกบ่อของคุณ · เรื่องใหม่ส่งเข้า Telegram ทันที'}
      state={frameState}
      onRetry={a.refetch}
      bell={phone ? undefined : bell}
    >
      {!phone && popover}
      <div className="al-stack">
        <Tabs
          label="หมวดแจ้งเตือน"
          value={tab}
          onChange={(next) => navigate(next === 'feed' ? '/alerts' : `/alerts/${next}`)}
          tabs={[
            { value: 'feed', text: 'เรื่องแจ้ง', count: a.unacked > 0 ? a.unacked : undefined },
            { value: 'rules', text: 'กฎ' },
            { value: 'channels', text: 'ช่องทาง' },
          ]}
        />
        <div key={tab} className="rm-fade">
          {tab === 'feed' && <AlertsFeedTab a={a} selectedId={params.alarmId ?? null} />}
          {tab === 'rules' && (
            <DetailHost>
              <RulesTab />
            </DetailHost>
          )}
          {tab === 'channels' && <ChannelsTab />}
        </div>
      </div>
    </PageFrame>
  )
}
