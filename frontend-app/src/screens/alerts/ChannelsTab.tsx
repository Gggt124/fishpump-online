import { NotifyPrefsSections } from './NotifyPrefsSections'

export function ChannelsTab({ telegramTo = '/alerts/telegram' }: { telegramTo?: string }) {
  return <NotifyPrefsSections audience="customer" telegramTo={telegramTo} />
}
