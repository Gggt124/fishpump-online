import { alertDetailSections, alertView, DRY_RUN_ALARM_TYPE, HISTORY_DAYS, HISTORY_PAGE_SIZE, historyRow, valueText } from './alerts'
import { clockText } from './format'
import type { TbAlarm } from '@/tb/queries'

const NOW = new Date(2026, 10, 30, 15, 12, 0).getTime()

function alarm(over: Partial<TbAlarm> = {}): TbAlarm {
  return {
    id: 'a1', type: 'rule_2', severity: 'MAJOR', acknowledged: false, startTs: NOW - 3_600_000, name: 'น้ำอุ่นกว่าปกติ',
    ruleId: 2, deviceId: 'd1', signal: 'pt100_temp_c', value: 29.3, status: 'ACTIVE', clearTs: null, shopAck: null, ...over,
  }
}

const SEVERITY_ROWS: Array<[TbAlarm['severity'], 'bad' | 'warn' | 'info']> = [
  ['CRITICAL', 'bad'], ['MAJOR', 'warn'], ['MINOR', 'warn'], ['WARNING', 'warn'], ['INDETERMINATE', 'info'],
]

test.each(SEVERITY_ROWS)('alertView maps %s to %s', (severity, level) => {
  expect(alertView(alarm({ severity }), 'บ่อหน้าบ้าน').level).toBe(level)
})

test('title is the rule name, or names the type when the board sent none', () => {
  expect(alertView(alarm(), 'บ่อ').title).toBe('น้ำอุ่นกว่าปกติ')
  expect(alertView(alarm({ name: null, type: 'rule_9' }), 'บ่อ').title).toBe('เรื่องจากบอร์ด (rule_9)')
})

test('sub joins pond, value and the start time', () => {
  const v = alertView(alarm(), 'บ่อหน้าบ้าน')
  expect(v.sub).toBe(`บ่อหน้าบ้าน · 29.3° · ตั้งแต่ ${clockText(NOW - 3_600_000)}`)
  expect(alertView(alarm({ signal: 'pump_power_w', value: 5 }), 'บ่อหน้าบ้าน').sub).toBe(`บ่อหน้าบ้าน · ตั้งแต่ ${clockText(NOW - 3_600_000)}`)
})

test('the dry-run alarm cannot be acknowledged from the list', () => {
  const v = alertView(alarm({ type: DRY_RUN_ALARM_TYPE, severity: 'CRITICAL', name: 'x', signal: null, value: null, ruleId: 65001 }), 'บ่อ')
  expect(v.isDryRun).toBe(true)
  expect(v.canAck).toBe(false)
  expect(v.title).toBe('ปั๊มน้ำถูกล็อก')
})

test('an acknowledged alarm, or one without a board rule, cannot be acknowledged again', () => {
  expect(alertView(alarm(), 'บ่อ').canAck).toBe(true)
  expect(alertView(alarm({ acknowledged: true }), 'บ่อ').canAck).toBe(false)
  expect(alertView(alarm({ ruleId: null }), 'บ่อ').canAck).toBe(false)
})

test('valueText shows degrees for temperature and pH for pH only', () => {
  expect(valueText(alarm({ signal: 'pt100_temp_c', value: 29.34 }))).toBe('29.3°')
  expect(valueText(alarm({ signal: 'water_temp_c', value: 21 }))).toBe('21.0°')
  expect(valueText(alarm({ signal: 'water_ph', value: 6.8 }))).toBe('pH 6.8')
  expect(valueText(alarm({ signal: 'pump_power_w', value: 180 }))).toBeNull()
  expect(valueText(alarm({ signal: 'water_ph', value: null }))).toBeNull()
})

test('the graph button is for the water signals only', () => {
  expect(alertView(alarm({ signal: 'water_ph' }), 'บ่อ').graph).toBe('water')
  expect(alertView(alarm({ signal: 'water_temp_c' }), 'บ่อ').graph).toBe('water')
  expect(alertView(alarm({ signal: null }), 'บ่อ').graph).toBeNull()
})

test('historyRow names the alarm with its value, when it came back, and the day', () => {
  const clearTs = NOW - 3_600_000
  const row = historyRow(alarm({ status: 'CLEARED', clearTs, signal: 'water_ph', value: 6.8, name: 'ค่า pH ต่ำกว่าปกติ' }), 'บ่อหลังบ้าน', NOW)
  expect(row).toEqual({ title: 'ค่า pH ต่ำกว่าปกติ pH 6.8', sub: `บ่อหลังบ้าน · กลับมาปกติ ${clockText(clearTs)}`, when: 'วันนี้', pond: 'บ่อหลังบ้าน', at: clearTs })
})

test('historyRow says yesterday, and gives a short date after that', () => {
  const at = (day: number) => new Date(2026, 10, day, 22, 28).getTime()
  expect(historyRow(alarm({ clearTs: at(29) }), 'บ่อ', NOW).when).toBe('เมื่อวาน')
  expect(historyRow(alarm({ clearTs: at(20) }), 'บ่อ', NOW).when).toBe('20 พ.ย.')
})

test('history constants use 90 days and 30 rows per page', () => {
  expect(HISTORY_DAYS).toBe(90)
  expect(HISTORY_PAGE_SIZE).toBe(30)
})

test('alertView includes ruleId and optional rule_meta attribution', () => {
  const v = alertView(alarm({ ruleId: 1005 }), 'บ่อหน้าบ้าน', { '1005': { by: 'shop', name: 'ร้านปลาสวย' } })
  expect(v.ruleId).toBe(1005)
  expect(v.ruleBy).toBe('ร้านปลาสวย')
})

test('alertDetailSections produces happened, boardDid, and whatNext for normal, fault, cleared, and dry-run alarms', () => {
  const tempAlarm = alarm({ signal: 'pt100_temp_c', value: 31.2, severity: 'CRITICAL', name: 'น้ำร้อนเกิน' })
  const tempSec = alertDetailSections(tempAlarm, alertView(tempAlarm, 'บ่อหน้าบ้าน'))
  expect(tempSec.happened).toContain('31.2°')
  expect(tempSec.boardDid.length).toBeGreaterThan(0)
  expect(tempSec.whatNext).toContain('ชิลเลอร์')

  const powerAlarm = alarm({ signal: 'pump_power_w', value: 1160, severity: 'WARNING', name: 'ไฟฟ้ารวมสูง', ruleId: 1001 })
  const powerSec = alertDetailSections(powerAlarm, alertView(powerAlarm, 'บ่อหน้าบ้าน'), { '1001': { name: 'ร้านปลาสวย' } })
  expect(powerSec.happened).toContain('1160 W')
  expect(powerSec.happened).toContain('ร้านปลาสวย')
  expect(powerSec.boardDid).toContain('แจ้งเตือน')
  expect(powerSec.whatNext.length).toBeGreaterThan(0)

  const faultAlarm = alarm({ signal: 'pt100_fault', value: null, severity: 'CRITICAL', name: 'เซนเซอร์ PT100 ไม่ตอบ' })
  const faultSec = alertDetailSections(faultAlarm, alertView(faultAlarm, 'บ่อหน้าบ้าน'))
  expect(faultSec.boardDid).toContain('ชิลเลอร์')
  expect(faultSec.whatNext).toContain('โทรหาร้าน')

  const clearedAlarm = alarm({ status: 'CLEARED', clearTs: NOW - 60_000 })
  const clearedSec = alertDetailSections(clearedAlarm, alertView(clearedAlarm, 'บ่อหน้าบ้าน'))
  expect(clearedSec.happened).toContain('กลับมาปกติ')
  expect(clearedSec.whatNext).toContain('ไม่ต้องทำอะไร')

  const dryRun = alarm({ type: DRY_RUN_ALARM_TYPE, severity: 'CRITICAL', name: 'x', signal: null, value: null, ruleId: 65001 })
  const drySec = alertDetailSections(dryRun, alertView(dryRun, 'บ่อหน้าบ้าน'))
  expect(drySec.happened).toContain('ไม่เห็นน้ำไหล')
  expect(drySec.boardDid).toContain('ล็อกปั๊ม')
  expect(drySec.whatNext).toContain('ปลดล็อก')
})

test('alertView carries shopAck from TbAlarm', () => {
  const shopAck = { by: 'u2', name: 'ช่างเอก', at: NOW - 1000 }
  expect(alertView(alarm(), 'บ่อหน้าบ้าน').shopAck).toBeNull()
  expect(alertView(alarm({ shopAck }), 'บ่อหน้าบ้าน').shopAck).toEqual(shopAck)
})
