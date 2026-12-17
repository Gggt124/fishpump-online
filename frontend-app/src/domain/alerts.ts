// What the alert screens show for one ThingsBoard alarm (board ค3, ค4).
import type { ShopAck, TbAlarm } from '@/tb/queries'
import { clockText } from './format'
import { DRY_RUN_ALARM_TYPE } from './pond'
import { formatRuleValue, signalSpec, type RuleMetaMap } from './rules'

export { DRY_RUN_ALARM_TYPE }

export const HISTORY_DAYS = 90
export const HISTORY_PAGE_SIZE = 30

export interface AlertView {
  id: string
  deviceId: string
  pondName: string
  ruleId: number | null
  ruleBy: string | null
  level: 'bad' | 'warn' | 'info'
  title: string
  sub: string
  acked: boolean
  canAck: boolean
  isDryRun: boolean
  graph: 'water' | null
  since: number
  shopAck: ShopAck | null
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

export function alertView(a: TbAlarm, pondName: string, meta?: RuleMetaMap): AlertView {
  const isDryRun = a.type === DRY_RUN_ALARM_TYPE
  const value = valueText(a)
  const entry = a.ruleId !== null && meta ? meta[String(a.ruleId)] : undefined
  return {
    id: a.id,
    deviceId: a.deviceId,
    pondName,
    ruleId: a.ruleId,
    ruleBy: entry?.name ?? entry?.by ?? null,
    level: levelOf(a),
    title: titleOf(a),
    sub: [pondName, value, `ตั้งแต่ ${clockText(a.startTs)}`].filter((x) => x !== null).join(' · '),
    acked: a.acknowledged,
    // acknowledging the dry-run lock is unlocking it (board ข10); the board also needs the rule id to ack
    canAck: !isDryRun && !a.acknowledged && a.ruleId !== null,
    isDryRun,
    graph: a.signal !== null && (TEMP_SIGNALS.includes(a.signal) || a.signal === 'water_ph') ? 'water' : null,
    since: a.startTs,
    shopAck: a.shopAck,
  }
}

export interface AlertDetailSections {
  happened: string
  boardDid: string
  whatNext: string
}

const DRY_RUN_HAPPENED =
  'ระบบไม่เห็นน้ำไหลผ่านปั๊ม จึงตัดปั๊มกันมอเตอร์ไหม้ แล้วลองเปิดใหม่เองจนครบจำนวนครั้งที่ตั้งไว้ น้ำก็ยังไม่ไหล เลยล็อกปั๊มไว้จนกว่าจะมีคนมาดู'
const DRY_RUN_BOARD_DID = 'บอร์ดตัดปั๊มทุกครั้ง แล้วล็อกปั๊มไว้ไม่ให้เปิดเองจนกว่าจะมีคนปลดล็อก'
const DRY_RUN_WHAT_NEXT = 'ดูน้ำในบ่อ ตะกร้ากรองหน้าปั๊ม และวาล์ว แล้วกดปลดล็อกและเปิดปั๊ม ถ้าไม่แน่ใจ โทรหาร้าน'

const POWER_SIGNALS = new Set(['pump_power_w', 'chiller_power_w', 'pump_voltage_v', 'pump_current_a'])

function readingText(a: TbAlarm): string | null {
  const short = valueText(a)
  if (short) return short
  if (a.value === null || a.signal === null) return null
  const spec = signalSpec(a.signal)
  if (!spec || spec.type === 'boolean') return null
  return formatRuleValue(a.signal, a.value, true)
}

/** Three-part Thai explanation for /alerts/:alarmId (board ค4 / F spec §6.10). */
export function alertDetailSections(alarm: TbAlarm, view: AlertView, meta?: RuleMetaMap): AlertDetailSections {
  if (view.isDryRun) {
    if (alarm.status === 'CLEARED') {
      return {
        happened: `ปั๊มน้ำถูกล็อก ตั้งแต่ ${clockText(alarm.startTs)} และกลับมาปกติแล้ว`,
        boardDid: 'บอร์ดปลดล็อกแล้ว',
        whatNext: 'ไม่ต้องทำอะไรแล้ว',
      }
    }
    return {
      happened: DRY_RUN_HAPPENED,
      boardDid: DRY_RUN_BOARD_DID,
      whatNext: DRY_RUN_WHAT_NEXT,
    }
  }

  const reading = readingText(alarm)
  const entry = alarm.ruleId !== null && meta ? meta[String(alarm.ruleId)] : undefined
  const by = entry?.name ?? entry?.by ?? view.ruleBy
  const cleared = alarm.status === 'CLEARED'
  const clearNote = cleared
    ? alarm.clearTs !== null
      ? `กลับมาปกติ ${clockText(alarm.clearTs)}`
      : 'กลับมาปกติแล้ว'
    : null

  const happened = [
    view.title,
    reading ? `ค่าที่บอร์ดเห็น ${reading}` : null,
    `ตั้งแต่ ${clockText(alarm.startTs)}`,
    clearNote,
    by ? `(กฎจาก ${by})` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const sig = alarm.signal
  const isTemp = sig !== null && TEMP_SIGNALS.includes(sig)
  const isFault = sig !== null && (sig.endsWith('_fault') || signalSpec(sig)?.type === 'boolean')

  let boardDid: string
  if (cleared) {
    boardDid = isTemp
      ? 'บอร์ดคุมปั๊มและชิลเลอร์ตามที่ตั้งไว้ จนค่าน้ำกลับมาปกติ'
      : 'บอร์ดเฝ้าตรวจตามกฎที่ตั้งไว้ จนค่ากลับมาปกติ'
  } else if (sig === 'pt100_fault') {
    boardDid = 'ชิลเลอร์หยุดทำความเย็นชั่วคราวจนกว่าเซนเซอร์อุณหภูมิจะกลับมา ปั๊มยังทำงานตามรอบ'
  } else if (isFault) {
    boardDid = 'บอร์ดแจ้งเตือนและข้ามค่าจากเซนเซอร์ที่ผิดพลาด ปั๊มยังทำงานตามรอบที่ตั้งไว้'
  } else if (isTemp && view.level === 'bad') {
    boardDid = 'บอร์ดคุมชิลเลอร์และปั๊มตามการตั้งค่าอัตโนมัติ พร้อมส่งแจ้งเตือนทันที'
  } else {
    boardDid = 'บอร์ดส่งแจ้งเตือนตามกฎที่ตั้งไว้ โดยไม่ได้สั่งตัดเครื่อง'
  }

  let whatNext: string
  if (cleared) {
    whatNext = 'ไม่ต้องทำอะไรแล้ว'
  } else if (isFault) {
    whatNext = 'ตรวจสอบสายเซนเซอร์หรือมิเตอร์ ถ้ายังขึ้นไม่ตอบให้โทรหาร้าน'
  } else if (isTemp) {
    whatNext = 'ดูว่าชิลเลอร์ทำงานปกติและน้ำหมุนเวียนดีไหม ถ้าค่ายังผิดปกติให้โทรหาร้าน'
  } else if (sig === 'water_ph') {
    whatNext = 'ตรวจค่าน้ำในบ่อและอุปกรณ์วัด pH หากผิดปกติต่อเนื่องให้โทรหาร้าน'
  } else if (sig !== null && POWER_SIGNALS.has(sig)) {
    whatNext = 'ตรวจสอบเครื่องและปลั๊กไฟที่บ่อ ถ้าค่าผิดปกติต่อเนื่องให้โทรหาร้าน'
  } else if (view.level === 'info') {
    whatNext = 'แจ้งเพื่อทราบ ไม่ต้องทำอะไร'
  } else {
    whatNext = 'ตรวจสอบสถานะที่บ่อ หรือกดรับทราบเมื่อตรวจดูแล้ว'
  }

  return { happened, boardDid, whatNext }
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
