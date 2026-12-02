// "ประวัติของบ่อนี้" (board จ2): board alarms and ThingsBoard audit rows as one list of plain lines.
import type { AuditRow, TbAlarm } from '@/tb/client'
import { SHOP_METHOD } from './permissions'

export interface HistoryLine {
  ts: number
  text: string
  by: string
  result: { text: string; level: 'ok' | 'warn' | 'bad' | 'off' }
}

export const METHOD_WORD: Record<string, string> = {
  'pump.start': 'เปิดปั๊มน้ำ',
  'pump.stop': 'หยุดปั๊มน้ำ',
  'pump.control': 'หยุดปั๊มน้ำแบบตั้งเวลา',
  'pump.config.set': 'ตั้งเวลาปั๊ม',
  'alarms.rules.set': 'ช่วงปลอดภัย',
  'alarms.ack': 'รับทราบแจ้งเตือน',
  'cooling.mode.set': 'โหมดความเย็น',
  [SHOP_METHOD.protection]: 'กันปั๊มเดินแห้ง',
  [SHOP_METHOD.measure]: 'วัดเวลาน้ำขึ้น',
  [SHOP_METHOD.cooling]: 'กราฟความเย็น',
  'wifi.connect': 'เปลี่ยน Wi‑Fi',
}

const word = (method: string) => METHOD_WORD[method] ?? method

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null => {
  let x = v
  if (typeof x === 'string') {
    try {
      x = JSON.parse(x)
    } catch {
      return null
    }
  }
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null
}

const RESULT = {
  ok: { text: 'สำเร็จ', level: 'ok' },
  bad: { text: 'ไม่สำเร็จ', level: 'bad' },
} as const

/** One audit row as a line, or null when it is not something the shop needs to read.
 *  assetId is the shop asset the rows were read from: a row that names another entity is not this pond's. */
export function auditLine(a: AuditRow, assetId: string): HistoryLine | null {
  const data = obj(a.data)
  const make = (text: string): HistoryLine => ({ ts: a.ts, text, by: a.user ?? 'ระบบ', result: a.ok ? RESULT.ok : RESULT.bad })
  switch (a.action) {
    case 'RPC_CALL': {
      const m = data?.method
      return typeof m === 'string' && m ? make(`สั่ง ${word(m)}`) : null
    }
    case 'ATTRIBUTES_UPDATED': {
      const entity = obj(data?.entityId)?.id
      if (typeof entity === 'string' && entity !== assetId) return null
      const req = obj(obj(data?.attributes)?.apply_request)
      const m = req?.method
      return typeof m === 'string' && m ? make(`ช่างแก้ ${word(m)}`) : null
    }
    case 'ASSIGNED_TO_CUSTOMER':
      return make('มอบบ่อให้ลูกค้า')
    case 'UNASSIGNED_FROM_CUSTOMER':
      return make('ถอนบ่อจากลูกค้า')
    case 'UPDATED':
      return make('แก้ชื่อบ่อ')
    default:
      return null
  }
}

/** Board alarms: the ones still open, then the ones that went away. */
export function alarmLines(active: TbAlarm[], cleared: TbAlarm[]): HistoryLine[] {
  const text = (a: TbAlarm) => a.name ?? 'บอร์ดแจ้งเตือน'
  return [
    ...active.map((a): HistoryLine => ({ ts: a.startTs, text: text(a), by: 'บอร์ด', result: { text: 'ยังไม่แก้', level: 'bad' } })),
    ...cleared.map((a): HistoryLine => ({ ts: a.clearTs ?? a.startTs, text: text(a), by: 'บอร์ด', result: { text: 'กลับมาปกติ', level: 'ok' } })),
  ]
}

/** newest first, at most `max` lines */
export function recentHistory(lines: HistoryLine[], max = 30): HistoryLine[] {
  return [...lines].sort((a, b) => b.ts - a.ts).slice(0, max)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "วันนี้ 14:02", "เมื่อวาน 09:05", else "28/11 09:05" */
export function historyTime(ts: number, now: number): string {
  const d = new Date(ts)
  const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const day = (t: Date) => new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()
  const diff = Math.round((day(new Date(now)) - day(d)) / 86_400_000)
  if (diff === 0) return `วันนี้ ${clock}`
  if (diff === 1) return `เมื่อวาน ${clock}`
  return `${d.getDate()}/${d.getMonth() + 1} ${clock}`
}
