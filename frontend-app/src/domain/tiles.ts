// The four device tiles on the pond page (board ข1–ข3).
import type { TsValue } from '@/tb/live'
import { clockText, countdownText } from './format'
import { washView } from './wash'
import { bool, coolingMode, dryRunState, num, phaseOf, remainingSec, str } from './values'

export interface TileView {
  level: 'ok' | 'idle' | 'warn' | 'bad' | 'off'
  state: string
  sub: string
  /** what a tap does: stop or start the pump, open the detail page, or nothing */
  action: 'stop' | 'start' | 'open' | null
  /** the values behind it are older than 90 s: no live animation, the sub line says so */
  stale?: boolean
}

type Tel = Record<string, TsValue>

export function pumpTile(t: Tel, now: number): TileView {
  if (dryRunState(t.dry_run_state) === 'locked') {
    // dry_run_state comes again every 30 s, so its time is the last report, not when the pump locked
    return { level: 'bad', state: 'ล็อกอยู่', sub: 'ต้องปลดล็อกก่อนเปิด', action: 'open' }
  }
  const resume = num(t.pump_resume_sec)
  if (resume !== null && resume > 0) {
    // the board refuses a start while the guard waits, so no start is offered then
    if (dryRunState(t.dry_run_state) === 'wait') {
      const wait = remainingSec(t.dry_run_wait_sec, now)
      const sub = wait !== null && wait > 0 ? `รอลองใหม่ถึง ${clockText(now + wait * 1000)}` : 'บอร์ดจะลองเปิดเองอีกครั้ง'
      return { level: 'warn', state: 'หยุดชั่วคราว', sub, action: 'open' }
    }
    return { level: 'idle', state: 'หยุดชั่วคราว', sub: `เปิดเองเวลา ${clockText(t.pump_resume_sec.ts + resume * 1000)}`, action: 'start' }
  }
  const phase = phaseOf(t.pump_phase)
  const raw = remainingSec(t.pump_countdown_sec, now)
  const left = raw !== null && raw > 0 ? raw : null
  if (bool(t.relay1_on) === true) {
    const sub = phase === 'on' && left !== null ? `พักในอีก ${countdownText(left)}` : 'เปิดอยู่'
    return { level: 'ok', state: 'ทำงาน', sub, action: 'stop' }
  }
  if (dryRunState(t.dry_run_state) === 'wait') {
    const wait = remainingSec(t.dry_run_wait_sec, now)
    if (bool(t.pump_is_running) === false) {
      // the owner stopped it: the board will not retry, and refuses a start until the wait ends
      const sub = wait !== null && wait > 0 ? `เปิดได้หลัง ${clockText(now + wait * 1000)}` : 'เปิดได้เมื่อครบเวลารอ'
      return { level: 'warn', state: 'หยุดอยู่', sub, action: 'open' }
    }
    const sub = wait !== null && wait > 0 ? `บอร์ดจะลองเปิดเองในอีก ${countdownText(wait)}` : 'บอร์ดจะลองเปิดเองอีกครั้ง'
    return { level: 'warn', state: 'รอลองใหม่', sub, action: 'stop' }
  }
  if (bool(t.pump_is_running) === true) {
    return { level: 'idle', state: 'พัก', sub: phase === 'off' && left !== null ? `เปิดในอีก ${countdownText(left)}` : 'รอรอบเปิด', action: 'stop' }
  }
  if (phase === 'off') {
    return { level: 'idle', state: 'พัก', sub: left !== null ? `เปิดในอีก ${countdownText(left)}` : 'รอรอบเปิด', action: 'start' }
  }
  return { level: 'idle', state: 'หยุดอยู่', sub: 'แตะเพื่อเปิด', action: 'start' }
}

export function coolTile(t: Tel): TileView {
  const fault = str(t.cooling_fault_code)
  if (fault && fault !== 'none') {
    const sub =
      fault === 'read_failed' || fault === 'out_of_range' ? 'เซนเซอร์อุณหภูมิเสีย'
        : fault === 'config_invalid' ? 'ค่าตั้งความเย็นผิด ติดต่อช่าง'
          : 'ความเย็นมีปัญหา'
    return { level: 'warn', state: 'ระวัง', sub, action: 'open' }
  }
  const mode = coolingMode(t.cooling_mode_name)
  if (mode === 'force_off') return { level: 'idle', state: 'ปิดไว้', sub: 'ไม่ทำความเย็นจนกว่าจะเปลี่ยนกลับ', action: 'open' }
  if (mode === 'test') return { level: 'warn', state: 'ช่างกำลังทดสอบ', sub: 'ความเย็นอยู่ในโหมดทดสอบ', action: 'open' }
  if (bool(t.cooling_on) === true) return { level: 'ok', state: 'ทำงาน', sub: 'อัตโนมัติ กำลังทำความเย็น', action: 'open' }
  return { level: 'idle', state: 'พัก', sub: 'อัตโนมัติ น้ำเย็นพอแล้ว', action: 'open' }
}

export function washTile(t: Tel, now: number): TileView {
  const w = washView(t, undefined, now)
  switch (w.state) {
    case 'washing':
      return { level: 'ok', state: 'กำลังล้าง', sub: w.leftSec !== null ? `เสร็จในอีก ${countdownText(w.leftSec)}` : 'กำลังล้างกรอง', action: 'open' }
    case 'waiting':
      return { level: 'idle', state: 'รอรอบถัดไป', sub: w.leftSec !== null ? `รอบถัดไปในอีก ${countdownText(w.leftSec)}` : 'ยังไม่มีเวลานับถอยหลัง', action: 'open' }
    case 'stopped':
      return { level: 'idle', state: 'หยุด', sub: 'แตะเพื่อเริ่มรอบ', action: 'open' }
    default:
      return { level: 'idle', state: 'ไม่ทราบ', sub: 'ยังไม่มีข้อมูล', action: 'open' }
  }
}

export function guardTile(t: Tel, now: number): TileView {
  const trips = num(t.dry_run_trips) ?? 0
  const max = num(t.dry_run_max_retries)
  const ofMax = max !== null ? ` จาก ${max}` : ''
  switch (dryRunState(t.dry_run_state)) {
    case 'monitor':
      return {
        level: 'ok',
        state: 'เฝ้าอยู่',
        sub: bool(t.flow_on) === true ? 'น้ำไหลผ่านปั๊มปกติ' : bool(t.relay1_on) === true ? 'ยังไม่เห็นน้ำไหล' : 'รอปั๊มเปิด',
        action: 'open',
      }
    case 'wait': {
      const left = remainingSec(t.dry_run_wait_sec, now)
      const wait = left !== null ? `อีก ${countdownText(left)} · ` : ''
      return { level: 'warn', state: 'รอลองใหม่', sub: `${wait}ครั้งที่ ${trips}${ofMax}`, action: 'open' }
    }
    case 'locked':
      return { level: 'bad', state: 'ตัดปั๊มแล้ว', sub: `ครบ ${trips}${ofMax} ครั้ง`, action: 'open' }
    case 'disabled':
      return { level: 'warn', state: 'ปิดอยู่', sub: 'ปั๊มไม่มีตัวกันเดินแห้ง ติดต่อช่าง', action: 'open' }
    default:
      return { level: 'idle', state: 'ไม่ทราบ', sub: 'ยังไม่มีข้อมูล', action: 'open' }
  }
}
