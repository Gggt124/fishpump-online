export type TelegramState = 'none' | 'linked' | 'broken'

export interface TelegramStatus {
  state: TelegramState
  username: string | null
}

export interface NotifyLevels {
  warning: boolean
  info: boolean
}

export interface NotifyQuiet {
  on: boolean
  from: string
  to: string
}

export interface NotifyMe {
  telegram: TelegramStatus
  email: string
  levels: NotifyLevels
  quiet: NotifyQuiet
}

export interface NotifyPrefsPatch {
  levels?: Partial<NotifyLevels>
  quiet?: Partial<NotifyQuiet>
}

export interface TelegramLinkResult {
  url: string
  expiresAt: number
}

export interface TelegramTestResult {
  ok: boolean
  error?: string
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
