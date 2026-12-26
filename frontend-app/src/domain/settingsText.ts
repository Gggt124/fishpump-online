// Words the settings screens share (home, timers, Wi-Fi).
export { durationText } from './format'

/** The Wi-Fi signal in a word. 0 or no value means the board is not on Wi-Fi. */
export function signalWord(dbm: number | null): { word: string; level: 'ok' | 'warn' | 'off' } {
  if (dbm === null || dbm === 0) return { word: 'ไม่ได้ต่อ', level: 'off' }
  if (dbm >= -60) return { word: 'สัญญาณดี', level: 'ok' }
  if (dbm >= -70) return { word: 'สัญญาณพอใช้', level: 'ok' }
  return { word: 'สัญญาณอ่อน', level: 'warn' }
}

/** A display setting or the unit price took effect on this phone, but the account copy could not be saved. */
export const LOCAL_ONLY_TEXT = "ใช้ในเครื่องนี้แล้ว แต่ยังบันทึกลงบัญชีไม่ได้ ลองอีกครั้งภายหลัง"
