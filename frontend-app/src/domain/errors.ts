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
const REFUSED: ErrorText = { text: 'แอปส่งค่าที่บอร์ดไม่รับ แจ้งช่าง', action: 'call_shop' }
const NOT_SAVED: ErrorText = { text: 'บอร์ดบันทึกค่าไม่สำเร็จ ลองใหม่อีกครั้ง', action: 'retry_later' }
const BROKEN: ErrorText = { text: 'ระบบขัดข้อง ยังไม่ได้ทำ ลองใหม่อีกครั้ง', action: 'retry_later' }

const UNAVAILABLE: ErrorText = { text: 'บอร์ดยังไม่พร้อม ลองใหม่อีกครั้งในอีกสักครู่', action: 'retry_later' }

const SCAN_FAILED: ErrorText = { text: 'บอร์ดค้นหา Wi‑Fi ไม่สำเร็จ กดค้นหาอีกครั้ง', action: 'retry_later' }
const BAD_SSID: ErrorText = { text: 'ชื่อ Wi‑Fi นี้ใช้ไม่ได้ เลือกจากรายชื่อที่บอร์ดเห็น', action: null }
const BAD_PASSWORD: ErrorText = { text: 'รหัส Wi‑Fi ยาวเกินไปหรือมีตัวอักษรที่ใช้ไม่ได้', action: null }

const NO_SHOP: ErrorText = { text: 'บอร์ดนี้ยังไม่ได้ผูกกับร้าน ผูกบอร์ดใหม่จากหน้าเพิ่มบ่อ', action: null }

const BAD_CURVE: ErrorText = { text: 'กราฟความเย็นนี้บอร์ดไม่รับ ตรวจจุดแล้วลองใหม่', action: null }

const TABLE: Record<string, ErrorText> = {
  hardware_safety: { text: 'พักคอมเพรสเซอร์สั้นเกินไป บอร์ดไม่รับ', action: null },
  invalid_points_count: BAD_CURVE,
  invalid_point: BAD_CURVE,
  invalid_curve_points: BAD_CURVE,
  invalid_curve_type: BAD_CURVE,
  invalid_cooling_mode: BAD_CURVE,
  test_mode_not_persistent: BAD_CURVE,
  flow_already_on: { text: 'น้ำไหลอยู่แล้ว วัดเวลาน้ำขึ้นไม่ได้ หยุดปั๊มก่อนแล้ววัดใหม่', action: null },
  measure_unavailable: { text: 'วัดได้เฉพาะตอนปั๊มหยุดอยู่และไม่ถูกกันเดินแห้งล็อกไว้ ตรวจปั๊มแล้ววัดใหม่', action: null },
  flow_unavailable: { text: 'บอร์ดอ่านเซ็นเซอร์น้ำไหลไม่ได้ ตรวจสายเซ็นเซอร์', action: 'call_shop' },
  unknown_result: { text: 'ยังไม่รู้ผลจากบอร์ด ตรวจค่าในบอร์ดก่อนสั่งใหม่', action: null },
  no_shop_asset: NO_SHOP,
  no_board: NO_SHOP,
  bad_request: { text: 'แอปส่งคำขอผิดรูปแบบ แจ้งผู้พัฒนา', action: null },
  no_asset_profile: { text: 'ThingsBoard ยังไม่ได้ตั้งทางของร้าน ให้ผู้พัฒนารัน tb_setup.py', action: null },
  no_reply: RETRY,
  unavailable: UNAVAILABLE,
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
  value_out_of_range: REFUSED,
  invalid_action: MALFORMED,
  invalid_json: MALFORMED,
  invalid_body: MALFORMED,
  too_large: MALFORMED,
  duration_out_of_range: { text: 'เวลาต้องอยู่ระหว่าง 5 วินาทีถึง 24 ชั่วโมง', action: null },
  invalid_start_phase: { text: 'บอร์ดนี้เริ่มรอบด้วยแบบที่เลือกไม่ได้', action: null },
  read_only_field: REFUSED,
  missing_or_invalid_field: REFUSED,
  invalid_type: REFUSED,
  missing_field: REFUSED,
  min_dwell_out_of_range: REFUSED,
  invalid_relay_polarity: REFUSED,
  settings_save_failed: NOT_SAVED,
  settings_apply_failed: NOT_SAVED,
  settings_load_failed: NOT_SAVED,
  storage_failed: NOT_SAVED,
  memory: BROKEN,
  out_of_memory: UNAVAILABLE,
  rules_full: { text: 'บอร์ดเก็บกฎแจ้งเตือนได้เต็มแล้ว แจ้งช่างให้ลบกฎที่ไม่ใช้', action: 'call_shop' },
  internal_error: BROKEN,
  rpc_failed: BROKEN,
  scan_busy: { text: 'บอร์ดกำลังค้นหา Wi‑Fi อยู่ รอสักครู่แล้วกดค้นหาอีกครั้ง', action: 'retry_later' },
  scan_failed: SCAN_FAILED,
  scan_timeout: SCAN_FAILED,
  staging_active: { text: 'บอร์ดกำลังเปลี่ยน Wi‑Fi อยู่แล้ว รอให้เสร็จก่อน', action: null },
  measure_running: { text: 'ช่างกำลังวัดเวลาน้ำเข้าท่อ รอให้วัดเสร็จก่อน', action: null },
  in_use: { text: 'Wi‑Fi ที่บอร์ดใช้อยู่ตอนนี้แก้หรือลบจากแอปไม่ได้', action: null },
  invalid_ssid: BAD_SSID,
  ssid_too_long: BAD_SSID,
  missing_ssid: BAD_SSID,
  invalid_password: BAD_PASSWORD,
  password_too_long: BAD_PASSWORD,
  stage_failed: FAILED,
  connect_error: FAILED,
  forget_failed: FAILED,
}

export function explainError(code: string): ErrorText {
  return TABLE[code] ?? { text: `บอร์ดตอบว่าทำไม่ได้ (${code})`, action: 'call_shop' }
}
