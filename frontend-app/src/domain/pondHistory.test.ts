import type { AuditRow } from '@/tb/client'
import type { TbAlarm } from '@/tb/client'
import { alarmLines, auditLine, historyTime, METHOD_WORD, recentHistory } from './pondHistory'
import { SHOP_METHOD } from './permissions'

const row = (over: Partial<AuditRow>): AuditRow => ({ ts: 1000, user: 'tech@shop.co', action: 'RPC_CALL', data: { method: 'pump.start' }, ok: true, ...over })

// bench 2026-12-02: ThingsBoard audits every two-way RPC, so the app's own reads
// (protection.measure.get on opening จ2, alarms.status) filled the history as "สั่ง …"
test('auditLine drops RPCs that only read the board', () => {
  for (const m of ['protection.get', 'protection.measure.get', 'alarms.status', 'alarms.summary', 'alarms.values', 'alarms.signals',
    'cooling.status', 'pump.status', 'status.get', 'sensors.get', 'wifi.scan', 'wifi.profiles.get', 'uplink.preview']) {
    expect(auditLine(row({ data: { method: m } }), 'a1')).toBeNull()
  }
  expect(auditLine(row({ data: { method: 'pump.stop' } }), 'a1')?.text).toBe('สั่ง หยุดปั๊มน้ำ')
  expect(auditLine(row({ data: { method: 'water.offset' } }), 'a1')?.text).toBe('สั่ง water.offset')
})

test('auditLine names who did what and drops actions nobody needs', () => {
  expect(auditLine(row({}), 'a1')).toEqual({ ts: 1000, text: 'สั่ง เปิดปั๊มน้ำ', by: 'tech@shop.co', result: { text: 'ส่งคำสั่งแล้ว', level: 'off' } })
  expect(auditLine(row({ ok: false }), 'a1')?.result).toEqual({ text: 'ไม่สำเร็จ', level: 'bad' })
  expect(auditLine(row({ action: 'ASSIGNED_TO_CUSTOMER', data: null }), 'a1')?.text).toBe('มอบบ่อให้ลูกค้า')
  expect(auditLine(row({ action: 'UNASSIGNED_FROM_CUSTOMER', data: null }), 'a1')?.text).toBe('ถอนบ่อจากลูกค้า')
  expect(auditLine(row({ action: 'UPDATED', data: null }), 'a1')?.text).toBe('แก้ชื่อบ่อ')
  expect(auditLine(row({ action: 'LOGIN', data: null }), 'a1')).toBeNull()
  expect(auditLine(row({ action: 'ATTRIBUTES_UPDATED', data: { attributes: { other: 1 } } }), 'a1')).toBeNull()
  expect(auditLine(row({ user: null }), 'a1')?.by).toBe('ระบบ')
  expect(auditLine(row({ data: { method: 'weird.method' } }), 'a1')?.text).toBe('สั่ง weird.method')
  expect(auditLine(row({ data: null }), 'a1')).toBeNull()
})

test('only rows the board never confirms say sent; other successes still say สำเร็จ', () => {
  const req = { attributes: { apply_request: { method: SHOP_METHOD.protection } } }
  expect(auditLine(row({ action: 'ATTRIBUTES_UPDATED', data: req }), 'a1')?.result).toEqual({ text: 'ส่งคำสั่งแล้ว', level: 'off' })
  expect(auditLine(row({ action: 'ATTRIBUTES_UPDATED', data: req, ok: false }), 'a1')?.result).toEqual({ text: 'ไม่สำเร็จ', level: 'bad' })
  expect(auditLine(row({ action: 'UPDATED', data: null }), 'a1')?.result).toEqual({ text: 'สำเร็จ', level: 'ok' })
  expect(auditLine(row({ action: 'ASSIGNED_TO_CUSTOMER', data: null }), 'a1')?.result).toEqual({ text: 'สำเร็จ', level: 'ok' })
})

test('a shop change on the asset is written as a technician change', () => {
  const asObject = row({ action: 'ATTRIBUTES_UPDATED', data: { attributes: { apply_request: { request_id: 'r', method: SHOP_METHOD.protection, params: {} } } } })
  expect(auditLine(asObject, 'a1')?.text).toBe('ช่างแก้ กันปั๊มเดินแห้ง')
  const asText = row({ action: 'ATTRIBUTES_UPDATED', data: { attributes: { apply_request: JSON.stringify({ method: SHOP_METHOD.cooling }) } } })
  expect(auditLine(asText, 'a1')?.text).toBe('ช่างแก้ กราฟความเย็น')
})

test('METHOD_WORD has the Thai names of the brief', () => {
  expect(METHOD_WORD[SHOP_METHOD.measure]).toBe('วัดเวลาน้ำขึ้น')
  expect(METHOD_WORD['pump.control']).toBe('หยุดปั๊มน้ำแบบตั้งเวลา')
  expect(METHOD_WORD['wifi.connect']).toBe('เปลี่ยน Wi‑Fi')
})

const alarm = (over: Partial<TbAlarm>): TbAlarm => ({
  id: 'x', type: 't', severity: 'MAJOR', acknowledged: false, startTs: 500, name: 'น้ำร้อน', ruleId: 1, deviceId: 'd1', signal: null, value: null, status: 'ACTIVE', clearTs: null, shopAck: null, ...over,
})

test('history mixes alarms and audit rows, newest first', () => {
  const lines = alarmLines([alarm({ startTs: 2000 })], [alarm({ id: 'y', status: 'CLEARED', startTs: 100, clearTs: 900, name: 'ค่า pH' })])
  expect(lines[0]).toEqual({ ts: 2000, text: 'น้ำร้อน', by: 'บอร์ด', result: { text: 'ยังไม่แก้', level: 'bad' } })
  expect(lines[1]).toMatchObject({ ts: 900, text: 'ค่า pH', result: { text: 'กลับมาปกติ', level: 'ok' } })
  const all = recentHistory([...lines, auditLine(row({ ts: 1500 }), 'a1')!])
  expect(all.map((l) => l.ts)).toEqual([2000, 1500, 900])
  const many = Array.from({ length: 40 }, (_, i) => ({ ...lines[0], ts: i }))
  expect(recentHistory(many)).toHaveLength(30)
})

test('historyTime says today, yesterday or the date', () => {
  const now = new Date(2026, 11, 2, 15, 0).getTime()
  expect(historyTime(new Date(2026, 11, 2, 14, 2).getTime(), now)).toBe('วันนี้ 14:02')
  expect(historyTime(new Date(2026, 11, 1, 9, 5).getTime(), now)).toBe('เมื่อวาน 09:05')
  expect(historyTime(new Date(2026, 10, 28, 9, 5).getTime(), now)).toBe('28/11 09:05')
})
