// What the alert screens show for one ThingsBoard alarm (board ค3, ค4).
import type { TbAlarm } from '@/tb/queries'
import { clockText } from './format'
import { DRY_RUN_ALARM_TYPE } from './pond'

export { DRY_RUN_ALARM_TYPE }

export interface AlertView {
  id: string
  deviceId: string
  pondName: string
  level: 'bad' | 'warn' | 'info'
  title: string
  sub: string
  acked: boolean
  canAck: boolean
  isDryRun: boolean
  graph: 'water' | null
  since: number
}

const TEMP_SIGNALS = ['pt100_temp_c', 'water_temp_c']

function levelOf(a: TbAlarm): AlertView['level'] {
  if (a.severity === 'CRITICAL') return 'bad'
  if (a.severity === 'MAJOR' || a.severity === 'MINOR' || a.severity === 'WARNING') return 'warn'
  return 'info'
}

/** "29.3°" for a temperature, "pH 6.8" for pH, nothing for anything else */
export function valueText(a: TbAlarm): string | null {
  if (a.value === null) return null
  if (a.signal !== null && TEMP_SIGNALS.includes(a.signal)) return `${a.value.toFixed(1)}°`
  if (a.signal === 'water_ph') return `pH ${a.value.toFixed(1)}`
  return null
}

function titleOf(a: TbAlarm): string {
  if (a.type === DRY_RUN_ALARM_TYPE) return 'ปั๊มน้ำถูกล็อก'
  return a.name ?? `เรื่องจากบอร์ด (${a.type})`
}

export function alertView(a: TbAlarm, pondName: string): AlertView {
  const isDryRun = a.type === DRY_RUN_ALARM_TYPE
  const value = valueText(a)
  return {
    id: a.id,
    deviceId: a.deviceId,
    pondName,
    level: levelOf(a),
    title: titleOf(a),
    sub: [pondName, value, `ตั้งแต่ ${clockText(a.startTs)}`].filter((x) => x !== null).join(' · '),
    acked: a.acknowledged,
    // acknowledging the dry-run lock is unlocking it (board ข10); the board also needs the rule id to ack
    canAck: !isDryRun && !a.acknowledged && a.ruleId !== null,
    isDryRun,
    graph: a.signal !== null && (TEMP_SIGNALS.includes(a.signal) || a.signal === 'water_ph') ? 'water' : null,
    since: a.startTs,
  }
}

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

function dayLabel(ts: number, now: number): string {
  const startOf = (t: number) => new Date(t).setHours(0, 0, 0, 0)
  const days = Math.round((startOf(now) - startOf(ts)) / 86_400_000)
  if (days <= 0) return 'วันนี้'
  if (days === 1) return 'เมื่อวาน'
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export function historyRow(a: TbAlarm, pondName: string, now: number): { title: string; sub: string; when: string; pond: string; at: number } {
  const value = valueText(a)
  const title = value ? `${titleOf(a)} ${value}` : titleOf(a)
  const back = a.clearTs === null ? 'กลับมาปกติ' : `กลับมาปกติ ${clockText(a.clearTs)}`
  return { title, sub: `${pondName} · ${back}`, when: dayLabel(a.clearTs ?? a.startTs, now), pond: pondName, at: a.clearTs ?? a.startTs }
}
