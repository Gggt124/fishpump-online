import { explainError } from './errors'

const RETRY = 'บอร์ดยังไม่ตอบ ยังไม่ได้ทำ ลองใหม่อีกครั้งในอีกสักครู่'
const FAILED = 'บอร์ดทำคำสั่งนี้ไม่สำเร็จ ลองใหม่ ถ้ายังไม่ได้ให้โทรหาช่าง'
const SHOP = 'คำสั่งนี้ต้องให้ช่างทำ'
const MALFORMED = 'แอปส่งคำสั่งผิดรูปแบบ แจ้งช่าง'
const BROKEN = 'ระบบขัดข้อง ยังไม่ได้ทำ ลองใหม่อีกครั้ง'

test.each([
  ['no_reply', RETRY, 'retry_later'],
  ['busy', RETRY, 'retry_later'],
  ['unavailable', 'บอร์ดยังไม่พร้อม ลองใหม่อีกครั้งในอีกสักครู่', 'retry_later'],
  ['board_offline', 'ติดต่อบอร์ดไม่ได้ ยังไม่ได้ทำ', null],
  ['network', 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตของมือถือ แล้วลองอีกครั้ง', 'retry_later'],
  ['dry_run_locked', 'ปั๊มถูกล็อก ต้องปลดล็อกก่อน', 'goto_danger'],
  ['dry_run_waiting', 'ปั๊มกำลังรอลองใหม่เอง รอให้ครบเวลาก่อน', null],
  ['measuring', 'ช่างกำลังวัดเวลาน้ำเข้าท่อ รอให้วัดเสร็จก่อน', null],
  ['status_unavailable', FAILED, 'call_shop'],
  ['start_failed', FAILED, 'call_shop'],
  ['stop_failed', FAILED, 'call_shop'],
  ['control_failed', FAILED, 'call_shop'],
  ['mode_change_failed', FAILED, 'call_shop'],
  ['not_found', 'ไม่พบเรื่องนี้ในบอร์ดแล้ว อาจหายไปเองแล้ว', null],
  ['not_allowed', SHOP, 'call_shop'],
  ['local_only', SHOP, 'call_shop'],
  ['invalid_resume', MALFORMED, 'call_shop'],
  ['value_out_of_range', MALFORMED, 'call_shop'],
  ['invalid_action', MALFORMED, 'call_shop'],
  ['invalid_json', MALFORMED, 'call_shop'],
  ['invalid_body', MALFORMED, 'call_shop'],
  ['too_large', MALFORMED, 'call_shop'],
  ['memory', BROKEN, 'retry_later'],
  ['out_of_memory', BROKEN, 'retry_later'],
  ['internal_error', BROKEN, 'retry_later'],
  ['rpc_failed', BROKEN, 'retry_later'],
])('%s', (code, text, action) => {
  expect(explainError(code)).toEqual({ text, action })
})

test('unknown code keeps the code in the text', () => {
  expect(explainError('settings_save_failed')).toEqual({ text: 'บอร์ดตอบว่าทำไม่ได้ (settings_save_failed)', action: 'call_shop' })
})
