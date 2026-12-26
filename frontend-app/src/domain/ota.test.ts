import type { DeviceFirmware } from '@/tb/client'
import { compareVersion, otaRow } from './ota'

test.each([
  ['0.10.0', '0.9.1', 1],
  ['v0.4.0', '0.4.0', 0],
  ['0.3.2', '0.4.0', -1],
  ['0.4', '0.4.0', 0],
])('compareVersion(%s, %s)', (a, b, want) => {
  expect(Math.sign(compareVersion(a, b))).toBe(want)
})

const fw = (over: Partial<DeviceFirmware> = {}): DeviceFirmware => ({
  running: '0.3.2', state: null, error: null, stateTs: null, keyFp: null, devKey: false, ...over,
})

test('no job and a finished job are both fine', () => {
  expect(otaRow(null, fw(), true)).toEqual({ text: 'ไม่มีงานอัปเดต', level: 'ok', note: '', busy: false })
  expect(otaRow('0.4.0', fw({ running: '0.4.0', state: 'UPDATED' }), true)).toEqual({
    text: 'อัปเดตแล้ว', level: 'ok', note: 'รีสตาร์ต 1 ครั้ง ประมาณ 20 วินาที', busy: false,
  })
})

test('an offline board with a pending update waits for the board', () => {
  const r = otaRow('0.4.0', fw(), false)
  expect(r).toMatchObject({ text: 'รอบอร์ดออนไลน์', level: 'off', note: 'จะเริ่มเองเมื่อบอร์ดกลับมา', busy: false })
})

test.each([
  ['DOWNLOADING', 'กำลังดาวน์โหลด', 'ปั๊มและความเย็นทำงานต่อระหว่างดาวน์โหลด'],
  ['DOWNLOADED', 'ตรวจไฟล์แล้ว รอติดตั้ง', ''],
  ['VERIFIED', 'ตรวจไฟล์แล้ว รอติดตั้ง', ''],
  ['UPDATING', 'กำลังติดตั้ง', 'บอร์ดจะรีสตาร์ต 1 ครั้ง'],
])('%s is in progress', (state, text, note) => {
  expect(otaRow('0.4.0', fw({ state }), true)).toEqual({ text, level: 'warn', note, busy: true })
})

test('a board that rolled back says it is still running the old version', () => {
  const r = otaRow('0.4.0', fw({ state: 'FAILED', error: 'rolled_back' }), true)
  expect(r).toMatchObject({ text: 'กลับไปรุ่นเดิม', level: 'bad', busy: false })
  expect(r.note).toBe('รุ่นใหม่ต่อเซิร์ฟเวอร์ไม่ได้ใน 5 นาที บอร์ดยังทำงานปกติด้วยรุ่น 0.3.2')
})

test('a known fw_error code is said in Thai and an unknown one shows its code', () => {
  const bad = otaRow('0.4.0', fw({ state: 'FAILED', error: 'checksum_mismatch' }), true)
  expect(bad).toMatchObject({ text: 'อัปเดตไม่สำเร็จ', level: 'bad' })
  expect(bad.note).toContain('ไฟล์เสียหาย')
  expect(otaRow('0.4.0', fw({ state: 'FAILED', error: 'weird_code' }), true).note).toBe('รหัส weird_code')
  expect(otaRow('0.4.0', fw({ state: 'FAILED', error: null }), true).note).toBe('ไม่ได้รับรหัสสาเหตุจากบอร์ด')
})

test('a job that has not started waits', () => {
  expect(otaRow('0.4.0', fw({ state: 'UPDATED' }), true)).toEqual({
    text: 'รอเริ่ม', level: 'warn', note: 'บอร์ดจะเริ่มเมื่อเห็นงานอัปเดต', busy: false,
  })
})

test.each(['QUEUED', 'INITIATED'])('%s from ThingsBoard means waiting to start', (state) => {
  expect(otaRow('0.4.0', fw({ state }), true)).toMatchObject({ text: 'รอเริ่ม', level: 'warn', busy: false })
})

test('a cancelled job that the board is still installing says it will finish', () => {
  const r = otaRow(null, fw({ state: 'UPDATING' }), true)
  expect(r).toEqual({ text: 'กำลังติดตั้ง', level: 'warn', note: 'ยกเลิกแล้ว บอร์ดติดตั้งรุ่นนี้ต่อจนจบ', busy: true })
  expect(otaRow(null, fw({ state: 'DOWNLOADING' }), true).note).toBe('ยกเลิกแล้ว บอร์ดติดตั้งรุ่นนี้ต่อจนจบ')
  expect(otaRow(null, fw({ state: 'FAILED', error: 'rolled_back' }), true).text).toBe('ไม่มีงานอัปเดต')
})
