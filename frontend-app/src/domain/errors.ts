// Thai text for board and transport error codes (spec 7.2). Codes come from
// docs/firmware/device-api.md sections 1.3 and 2–8, plus the app's own
// no_reply, board_offline, network, not_allowed and rpc_failed (src/tb/rpc.ts).
// Plans 3b and 3c add the codes of the settings screens here.

export interface ErrorText {
  text: string
  action: 'goto_danger' | 'call_shop' | 'retry_later' | null
}

const RETRY: ErrorText = { text: 'บอร์ดยังไม่ตอบ ยังไม่ได้ทำ ลองใหม่อีกครั้งในอีกสักครู่', action: 'retry_later' }
const FAILED: ErrorText = { text: 'บอร์ดทำคำสั่งนี้ไม่สำเร็จ ลองใหม่ ถ้ายังไม่ได้ให้โทรหาช่าง', action: 'call_shop' }
const SHOP: ErrorText = { text: 'คำสั่งนี้ต้องให้ช่างทำ', action: 'call_shop' }
const MALFORMED: ErrorText = { text: 'แอปส่งคำสั่งผิดรูปแบบ แจ้งช่าง', action: 'call_shop' }
const BROKEN: ErrorText = { text: 'ระบบขัดข้อง ยังไม่ได้ทำ ลองใหม่อีกครั้ง', action: 'retry_later' }

const TABLE: Record<string, ErrorText> = {
  no_reply: RETRY,
  unavailable: { text: 'บอร์ดยังไม่พร้อม ลองใหม่อีกครั้งในอีกสักครู่', action: 'retry_later' },
  busy: RETRY,
  board_offline: { text: 'ติดต่อบอร์ดไม่ได้ ยังไม่ได้ทำ', action: null },
  network: { text: 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตของมือถือ แล้วลองอีกครั้ง', action: 'retry_later' },
  dry_run_locked: { text: 'ปั๊มถูกล็อก ต้องปลดล็อกก่อน', action: 'goto_danger' },
  dry_run_waiting: { text: 'ปั๊มกำลังรอลองใหม่เอง รอให้ครบเวลาก่อน', action: null },
  measuring: { text: 'ช่างกำลังวัดเวลาน้ำเข้าท่อ รอให้วัดเสร็จก่อน', action: null },
  status_unavailable: FAILED,
  start_failed: FAILED,
  stop_failed: FAILED,
  control_failed: FAILED,
  mode_change_failed: FAILED,
  not_found: { text: 'ไม่พบเรื่องนี้ในบอร์ดแล้ว อาจหายไปเองแล้ว', action: null },
  not_allowed: SHOP,
  local_only: SHOP,
  invalid_resume: MALFORMED,
  value_out_of_range: MALFORMED,
  invalid_action: MALFORMED,
  invalid_json: MALFORMED,
  invalid_body: MALFORMED,
  too_large: MALFORMED,
  memory: BROKEN,
  out_of_memory: BROKEN,
  internal_error: BROKEN,
  rpc_failed: BROKEN,
}

export function explainError(code: string): ErrorText {
  return TABLE[code] ?? { text: `บอร์ดตอบว่าทำไม่ได้ (${code})`, action: 'call_shop' }
}
