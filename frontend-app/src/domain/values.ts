import type { TsValue } from '@/tb/live'

/** A finite number, or null for anything else (missing, text, NaN). */
export function num(v: TsValue | undefined): number | null {
  const x = v?.value
  return typeof x === 'number' && Number.isFinite(x) ? x : null
}

export function bool(v: TsValue | undefined): boolean | null {
  const x = v?.value
  return typeof x === 'boolean' ? x : null
}

export function str(v: TsValue | undefined): string | null {
  const x = v?.value
  return typeof x === 'string' ? x : null
}

/** The words the board sends (firmware api_json.c, dapi_pump.c, dapi_cooling.c, app_main.c). firmwareContract.test.ts keeps these in step. */
export const DRY_RUN_STATES = ['monitor', 'wait', 'locked', 'disabled'] as const
export const PHASES = ['on', 'off', 'idle'] as const
export const COOLING_MODES = ['auto', 'test', 'force_off'] as const

export const COOLING_SENSOR_STATES = ['ok', 'fault', 'unknown'] as const
export const COOLING_FAULT_CODES = ['none', 'read_failed', 'out_of_range', 'config_invalid'] as const

export type DryRunState = (typeof DRY_RUN_STATES)[number]
export type Phase = (typeof PHASES)[number]

/** dry_run_state as one of the board's four words, or null for anything else. */
export function dryRunState(v: TsValue | undefined): DryRunState | null {
  const s = str(v)
  return (DRY_RUN_STATES as readonly string[]).includes(s ?? '') ? (s as DryRunState) : null
}

/** cooling_mode_name as one of the board's three words, or null for anything else. */
export type CoolingMode = (typeof COOLING_MODES)[number]
export function coolingMode(v: TsValue | undefined): CoolingMode | null {
  const s = str(v)
  return (COOLING_MODES as readonly string[]).includes(s ?? '') ? (s as CoolingMode) : null
}

/** pump_phase / wash_phase (the board sends ON, OFF, IDLE) in lower case, or null. */
export function phaseOf(v: TsValue | undefined): Phase | null {
  const s = str(v)?.toLowerCase() ?? ''
  return (PHASES as readonly string[]).includes(s) ? (s as Phase) : null
}

/** Seconds left on a countdown sent at v.ts, as of now. */
export function remainingSec(v: TsValue | undefined, now: number): number | null {
  const s = num(v)
  if (s === null || !v) return null
  return Math.max(0, s - Math.max(0, now - v.ts) / 1000)
}
