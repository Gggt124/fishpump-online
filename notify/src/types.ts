export type TelegramState = 'none' | 'linked' | 'broken'

export interface TelegramStatus {
  state: TelegramState
  username: string | null
}

export type SeverityKey = 'critical' | 'warning' | 'info'
export type RuleOwnerKey = 'system' | 'shop' | 'range' | 'customer'

export interface SeverityLevels {
  critical: boolean
  warning: boolean
  info: boolean
}

export interface TelegramLevels {
  critical: boolean
  warning: false
  info: false
}

export interface RuleOwners {
  system: boolean
  shop: boolean
  range: boolean
  customer: boolean
}

export interface NotifyChannels {
  telegram: { enabled: boolean; levels: TelegramLevels }
  email: { enabled: boolean; levels: SeverityLevels }
  webPush: { enabled: boolean; levels: SeverityLevels; available: false }
}

export interface NotifyQuiet {
  on: boolean
  from: string
  to: string
  includeCritical: boolean
}

export interface NotifyPrefs {
  onlineEnabled: boolean
  defaultPondEnabled: boolean
  channels: NotifyChannels
  quiet: NotifyQuiet
  ruleOwners: RuleOwners
}

export interface NotifyChannelStatus {
  email: 'smtp' | 'dryrun'
  webPush: 'pending_https'
}

export interface NotifyMe extends NotifyPrefs {
  telegram: TelegramStatus
  email: string
  channelStatus: NotifyChannelStatus
}

export interface NotifyPrefsPatch {
  onlineEnabled?: boolean
  defaultPondEnabled?: boolean
  channels?: {
    telegram?: { enabled?: boolean; levels?: { critical?: boolean; warning?: boolean; info?: boolean } }
    email?: { enabled?: boolean; levels?: Partial<SeverityLevels> }
    webPush?: { enabled?: boolean; levels?: Partial<SeverityLevels> }
  }
  quiet?: Partial<NotifyQuiet>
  ruleOwners?: Partial<RuleOwners>
}

export type TelegramPauseReason = 'online_off' | 'channel_off' | 'critical_off'

export interface TelegramLinkResult {
  url: string
  expiresAt: number
}

export interface TelegramTestResult {
  ok: boolean
  error?: string
  deliveryPaused?: boolean
  pauseReason?: TelegramPauseReason
}

export interface PondNotifyOverrideInput {
  enabled: boolean
  levels: SeverityLevels
  ruleOwners: RuleOwners
}

export interface PondNotifyOverride extends PondNotifyOverrideInput {
  deviceId: string
  updatedAt: number
}

export interface NotifyMute {
  deviceId: string
  ruleId: number
}

export type NotifyPersonRole = 'owner' | 'technician' | 'customer' | 'family'

export interface NotifyPerson {
  id: string
  name: string
  role: NotifyPersonRole
  telegram: TelegramState
}

export interface TbUserProfile {
  id: string
  email: string
  firstName: string
  lastName: string
  name: string
  phone: string | null
  authority: string
  customerId: string | null
  role: NotifyPersonRole
}

export type AlarmEventStatus = 'created' | 'cleared' | 'acked'

export interface AlarmEventPayload {
  device: string
  device_name?: string
  alarm_id: string
  rule_id?: number | null
  severity?: string
  status: AlarmEventStatus
  title?: string
  value?: string | number | null
  ack_by?: string | null
  ts?: number
}

export type DeliveryChannel = 'telegram' | 'email'

export interface TelegramLinkRecord {
  userId: string
  chatId: string
  username: string | null
  state: TelegramState
  linkedAt: number | null
  brokenAt: number | null
}

export interface LinkCodeRecord {
  code: string
  userId: string
  expiresAt: number
  usedAt: number | null
}

export interface OutboxRecord {
  id: number
  dedupeKey: string
  alarmId: string
  deviceId: string
  ruleId: number | null
  userId: string
  channel: DeliveryChannel
  status: AlarmEventStatus
  severity: string
  payload: string
  tries: number
  nextAt: number
  sentAt: number | null
  tgMessageId: string | null
  error: string | null
}
