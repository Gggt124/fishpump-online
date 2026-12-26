import { DetailFrame } from '@/app/frames'
import { useOnline } from '@/app/useOnline'
import { ChannelsTab } from '@/screens/alerts/ChannelsTab'

export function NotifySettingsScreen({ backTo = '/settings' }: { backTo?: string }) {
  const online = useOnline()
  return (
    <DetailFrame
      title="การแจ้งเตือน"
      subtitle="Telegram, อีเมล, ช่วงเงียบ"
      backTo={backTo}
      state={online ? 'ready' : 'phoneOffline'}
    >
      <ChannelsTab telegramTo="/settings/notify/telegram" />
    </DetailFrame>
  )
}
