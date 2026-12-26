import { archived } from '@/app/features'
import { durationText, signalWord } from '@/domain/settingsText'
import { num, str } from '@/domain/values'
import { washDuration } from '@/domain/wash'
import { usePondPeople } from '@/notify/useNotify'
import { usePond } from '@/pond/usePond'
import type { IconName, Tone } from '@/ui/Icon'

export const SETTINGS_MISSING = 'ยังไม่ได้ค่าจากบอร์ด'

export const NON_POND_SETTINGS: ReadonlySet<string> = new Set([
  'notify',
  'telegram',
  'contact',
  'phone',
  'display',
  'password',
  'unit-price',
])

export const CUST_BACK_LABELS: Record<string, string> = {
  '/settings': 'กลับไปหน้าตั้งค่า',
  '/settings/notify': 'กลับไปการแจ้งเตือน',
  '/start?step=3': 'กลับไปตั้งค่าเริ่มต้น',
  '/shop/add': 'กลับไปเพิ่มบ่อ',
  '/shop/add?step=4': 'กลับไปเพิ่มบ่อ',
}

export interface SettingsCategoryMeta {
  key: string
  icon: IconName
  tone: Tone
  title: string
  description: string
}

export const CUST_SETTINGS_META: Record<string, SettingsCategoryMeta> = {
  safe: {
    key: 'safe',
    icon: 'temp',
    tone: 'temp',
    title: 'ช่วงปกติของน้ำ',
    description: 'แอปจะแจ้งเตือนเมื่อน้ำออกนอกช่วงนี้นานเกิน 5 นาที และแถบเขียวในกราฟใช้ช่วงนี้',
  },
  pump: {
    key: 'pump',
    icon: 'pump',
    tone: 'pump',
    title: 'ตั้งเวลาปั๊ม',
    description: 'ตั้งรอบทำงานและพักของปั๊มน้ำทั้ง 2 ชุดเวลา พร้อมการทำงานเมื่อไฟกลับมา',
  },
  wash: {
    key: 'wash',
    icon: 'wash',
    tone: 'wash',
    title: 'ตั้งเวลาล้างกรอง',
    description: 'กำหนดระยะเวลาล้างกรองแต่ละรอบ และระยะเว้นระหว่างรอบ',
  },
  guard: {
    key: 'guard',
    icon: 'guard',
    tone: 'guard',
    title: 'กันปั๊มเดินแห้ง',
    description: 'ค่าป้องกันนี้ร้านตั้งไว้เพื่อความปลอดภัยของปั๊มและปลา หากต้องการปรับกรุณาติดต่อร้าน',
  },
  wifi: {
    key: 'wifi',
    icon: 'wifi',
    tone: 'blue',
    title: 'Wi‑Fi ของบอร์ด',
    description: 'เลือกเครือข่าย Wi‑Fi ที่บอร์ดจะใช้ส่งข้อมูลเข้าแอป',
  },
  people: {
    key: 'people',
    icon: 'users',
    tone: 'blue',
    title: 'คนที่ดูบ่อนี้ได้',
    description: 'รายชื่อคนที่มีสิทธิ์ดูสถานะและรับแจ้งเตือนของบ่อนี้',
  },
  notify: {
    key: 'notify',
    icon: 'bell',
    tone: 'blue',
    title: 'การแจ้งเตือน',
    description: 'Telegram, อีเมล, ช่วงเงียบ',
  },
  telegram: {
    key: 'telegram',
    icon: 'tg',
    tone: 'blue',
    title: 'เชื่อม Telegram',
    description: 'รับข้อความเตือนบนมือถือทันที แม้ไม่ได้เปิดแอป',
  },
  contact: {
    key: 'contact',
    icon: 'shop',
    tone: 'power',
    title: 'ช่องทางติดต่อ',
    description: 'รวมเบอร์โทร Facebook และ Line ของร้านที่ดูแลบ่อของคุณ',
  },
  phone: {
    key: 'phone',
    icon: 'phone',
    tone: 'blue',
    title: 'เบอร์โทร',
    description: 'เบอร์มือถือของคุณสำหรับให้ร้านติดต่อกรณีฉุกเฉิน',
  },
  display: {
    key: 'display',
    icon: 'sun',
    tone: 'cool',
    title: 'หน้าตาแอป',
    description: 'เลือกธีมสี ขนาดตัวอักษร และการเคลื่อนไหวของแอปในบัญชีนี้',
  },
  password: {
    key: 'password',
    icon: 'lock',
    tone: 'blue',
    title: 'เปลี่ยนรหัสผ่าน',
    description: 'รหัสผ่านใหม่ต้องยาวอย่างน้อย 6 ตัวอักษร',
  },
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : undefined)

export function usePondSettingsSummary(deviceId: string) {
  const live = usePond(deviceId)
  const peopleEnabled = !archived('pondPeople')
  const { people, unavailable: peopleDown } = usePondPeople(deviceId, peopleEnabled)
  const { client, telemetry: t } = live.snapshot
  const { temp, ph } = live.view

  const rangeText = `${temp.range[0]}–${temp.range[1]}° · pH ${ph.range[0].toFixed(1)}–${ph.range[1].toFixed(1)}`
  const range = !client.alarm_rules ? SETTINGS_MISSING : temp.rangeSet && ph.rangeSet ? rangeText : `${rangeText} · ยังไม่ได้ตั้ง`

  const cfg = obj(client.cfg_pump?.value)
  const set = num(t.pump_active_set) ?? 1
  const on = Number(cfg?.[`water_set${set}_on`])
  const off = Number(cfg?.[`water_set${set}_off`])
  const pump = cfg && on > 0 && off > 0 ? `เปิด ${durationText(on)} · พัก ${durationText(off)}` : SETTINGS_MISSING

  const washOn = Number(cfg?.wash_on ?? cfg?.wash_on_sec)
  const washOff = Number(cfg?.wash_off ?? cfg?.wash_off_sec)
  const wash = cfg && washOn > 0 && washOff > 0 ? `ล้าง ${washDuration(washOn)} · เว้น ${durationText(washOff)}` : SETTINGS_MISSING

  const enabled = obj(obj(client.cfg_protection?.value)?.pump)?.enabled
  const guard = typeof enabled === 'boolean' ? (enabled ? 'เปิดอยู่ · ร้านตั้งไว้' : 'ปิดอยู่ · ติดต่อร้าน') : SETTINGS_MISSING

  const ssid = str({ ts: 0, value: obj(client.wifi?.value)?.ssid })
  const wifi = ssid ? `${ssid} · ${signalWord(num(t.wifi_rssi_dbm)).word}` : SETTINGS_MISSING

  const peopleSub = !peopleEnabled
    ? ''
    : peopleDown
      ? 'ติดต่อระบบไม่ได้ตอนนี้'
      : people.length > 0
        ? `${people.length} คน`
        : 'ดูรายชื่อคนในบ่อ'
  const fw = str({ ts: 0, value: obj(client.tb_link?.value)?.fw_version })

  return { range, pump, wash, guard, wifi, people: peopleSub, fw }
}