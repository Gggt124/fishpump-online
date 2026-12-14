// The filter wash cycle as the board reports it (doc 3 6.6; firmware pump_control.c): `wash_running` is the cycle
// being on, `wash_phase` on is washing now and off is waiting for the next round. Nothing here is guessed: a key the
// board did not send makes the state unknown.
import type { TsValue } from '@/tb/live'
import { transitions } from './today'
import { bool, phaseOf, remainingSec } from './values'

export type WashState = 'washing' | 'waiting' | 'stopped' | 'unknown'
type Tel = Record<string, TsValue>

export interface WashView {
  state: WashState
  /** seconds to the end of this wash or rest; null when stopped, unknown or not sent */
  leftSec: number | null
  onSec: number | null
  offSec: number | null
  startPhase: 'on' | 'off' | null
  autoStart: boolean | null
}

const cfgSec = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)

export function washView(t: Tel, cfg: unknown, now: number): WashView {
  const c: Record<string, unknown> = cfg && typeof cfg === 'object' && !Array.isArray(cfg) ? (cfg as Record<string, unknown>) : {}
  const start = typeof c.wash_start_phase === 'string' ? c.wash_start_phase.toLowerCase() : ''
  const rest = {
    onSec: cfgSec(c.wash_on ?? c.wash_on_sec),
    offSec: cfgSec(c.wash_off ?? c.wash_off_sec),
    startPhase: start === 'on' || start === 'off' ? start : null,
    autoStart: typeof c.wash_auto_start === 'boolean' ? c.wash_auto_start : null,
  } as const
  const running = bool(t.wash_running)
  if (running === null) return { state: 'unknown', leftSec: null, ...rest }
  if (!running) return { state: 'stopped', leftSec: null, ...rest }
  const phase = phaseOf(t.wash_phase)
  if (phase !== 'on' && phase !== 'off') return { state: 'unknown', leftSec: null, ...rest }
  const left = remainingSec(t.wash_countdown_sec, now)
  return { state: phase === 'on' ? 'washing' : 'waiting', leftSec: left !== null && left > 0 ? left : null, ...rest }
}

/** the countdown as a big clock and its unit: 9600 -> 2:40 ชม., 165 -> 2:45 นาที */
export function washClock(sec: number): { value: string; unit: string } {
  const s = Math.max(0, Math.floor(sec))
  const pad = (n: number) => String(n).padStart(2, '0')
  return s < 3600 ? { value: `${Math.floor(s / 60)}:${pad(s % 60)}`, unit: 'นาที' } : { value: `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}`, unit: 'ชม.' }
}

/** 180 -> "3 นาที", 14400 -> "4 ชั่วโมง", 5400 -> "1 ชั่วโมง 30 นาที": the wash words spell the hour out (durationText says ชม.) */
export function washDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return `${s} วินาที`
  if (s < 3600) return `${Math.floor(s / 60)} นาที${s % 60 ? ` ${s % 60} วินาที` : ''}`
  const m = Math.floor((s % 3600) / 60)
  return `${Math.floor(s / 3600)} ชั่วโมง${m ? ` ${m} นาที` : ''}`
}

/** "ล้างครั้งละ 3 นาที ทุก 4 ชั่วโมง" */
export function washCycleText(onSec: number, offSec: number): string {
  return `ล้างครั้งละ ${washDuration(onSec)} ทุก ${washDuration(offSec)}`
}

/** What pressing "เริ่มรอบล้างกรอง" does first, by wash_start_phase. */
export function washStartText(startPhase: 'on' | 'off', onSec: number, offSec: number): string {
  return startPhase === 'on'
    ? `เริ่มด้วยการล้างทันที ${washDuration(onSec)} แล้วเว้น ${washDuration(offSec)}`
    : `เริ่มด้วยการเว้น ${washDuration(offSec)} แล้วค่อยล้าง`
}

// the board reports about every 30 s (same as usePumpDay): a longer silence means we did not see what happened
const HEARTBEAT_MS = 35_000

export interface WashEvent {
  ts: number
  kind: 'start' | 'stop' | 'wash'
  what: string
  /** null when the board's history does not prove why (never a guess) */
  why: string | null
}

/** What the cycle did since midnight, newest first (at most 5). A cycle start or stop says what and when: from the app,
 *  a reboot or the power coming back all look the same in the history. A wash is "ตามรอบ" only when the report just before it
 *  (within a heartbeat) was a rest and the cycle never switched off in between. */
export function washEvents(series: { wash_running?: TsValue[]; wash_phase?: TsValue[] }, midnight: number, onSec: number | null = null): WashEvent[] {
  const running = [...(series.wash_running ?? [])].sort((a, b) => a.ts - b.ts)
  const phases = [...(series.wash_phase ?? [])].sort((a, b) => a.ts - b.ts)
  const out: WashEvent[] = transitions(running)
    .filter((e) => e.ts >= midnight)
    .map((e): WashEvent => (e.on ? { ts: e.ts, kind: 'start', what: 'เริ่มรอบล้างกรอง', why: null } : { ts: e.ts, kind: 'stop', what: 'หยุดรอบล้างกรอง', why: null }))
  phases.forEach((p, i) => {
    const prev = phases[i - 1]
    if (!prev || p.ts < midnight || phaseOf(p) !== 'on' || phaseOf(prev) !== 'off') return
    // a quiet stretch longer than a heartbeat is an outage, and a power-back auto start looks like a round: say nothing
    if (p.ts - prev.ts > HEARTBEAT_MS) return
    // the cycle was switched off between the two samples: this is not the next round
    if (running.some((r) => r.ts > prev.ts && r.ts <= p.ts && r.value === false)) return
    out.push({ ts: p.ts, kind: 'wash', what: onSec !== null ? `ล้างกรอง ${washDuration(onSec)}` : 'ล้างกรอง', why: 'ตามรอบ' })
  })
  return out.sort((a, b) => b.ts - a.ts).slice(0, 5)
}

export interface WashForm {
  onSec: number
  offSec: number
  startPhase: 'on' | 'off'
  autoStart: boolean
}

const MIN_WASH_SEC = 5
const MAX_WASH_SEC = 86400
const validWashSec = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= MIN_WASH_SEC && v <= MAX_WASH_SEC ? v : null
const validPhase = (v: unknown): 'on' | 'off' | null => {
  const s = typeof v === 'string' ? v.toLowerCase() : ''
  return s === 'on' || s === 'off' ? s : null
}

/** The wash timer form from cfg_pump; null when any required wash setting is missing or invalid. */
export function washFormFrom(cfg: unknown): WashForm | null {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return null
  const c = cfg as Record<string, unknown>
  const onSec = validWashSec(c.wash_on ?? c.wash_on_sec)
  const offSec = validWashSec(c.wash_off ?? c.wash_off_sec)
  const startPhase = validPhase(c.wash_start_phase)
  if (onSec === null || offSec === null || startPhase === null || typeof c.wash_auto_start !== 'boolean') return null
  return { onSec, offSec, startPhase, autoStart: c.wash_auto_start }
}

/** True when cfg_pump carries a numeric wash duration outside the supported 5 s..24 h range. */
export function washCfgOutOfRange(cfg: unknown): boolean {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return false
  const c = cfg as Record<string, unknown>
  return ['wash_on', 'wash_off'].some((k) => typeof c[k] === 'number' && Number.isFinite(c[k]) && validWashSec(c[k]) === null)
}

export function sameWashForm(a: WashForm, b: WashForm): boolean {
  return a.onSec === b.onSec && a.offSec === b.offSec && a.startPhase === b.startPhase && a.autoStart === b.autoStart
}

/** Full pump.config.set payload updating wash settings while keeping water pump and polarity keys under 511 bytes. */
export function washConfigRequest(cfg: Record<string, unknown>, form: WashForm): Record<string, unknown> {
  const req: Record<string, unknown> = {
    water_set1_on: cfg.water_set1_on,
    water_set1_off: cfg.water_set1_off,
    water_set2_on: cfg.water_set2_on,
    water_set2_off: cfg.water_set2_off,
    water_set1_start_phase: validPhase(cfg.water_set1_start_phase) ?? 'on',
    water_set2_start_phase: validPhase(cfg.water_set2_start_phase) ?? 'off',
    water_auto_start: Boolean(cfg.water_auto_start),
    relay1_polarity: cfg.relay1_polarity,
    wash_on: form.onSec,
    wash_off: form.offSec,
    wash_start_phase: form.startPhase,
    wash_auto_start: form.autoStart,
  }
  if (typeof cfg.min_dwell_sec === 'number') req.min_dwell_sec = cfg.min_dwell_sec
  return req
}
