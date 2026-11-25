// Sample board data for the pond page states on the design board (ข1, ข2, ข3) and a board with no data.
import { makeSnapshot } from './fakeTb'

export const RULES = [
  { id: 1, name: 'pH ผิดช่วง', signal: 'water_ph', condition: 'outside', lo: 7.0, hi: 8.2, enabled: true },
  { id: 2, name: 'น้ำร้อน', signal: 'pt100_temp_c', condition: 'outside', lo: 24, hi: 28, enabled: true },
]

const CFG_PROTECTION = {
  config_source: 'stored',
  limits: { prime_sec: [5, 120], dry_trip_sec: [3, 30], retry_wait_min: [1, 60], max_retries: [0, 5] },
  pump: { enabled: true, prime_sec: 15, dry_trip_sec: 10, retry_wait_min: 5, retry_backoff: true, max_retries: 3 },
}

const HEALTHY = {
  pt100_temp_c: 26.4, pt100_fault: false, water_temp_c: 25.9, water_ph: 7.6,
  relay1_on: true, pump_phase: 'on', pump_countdown_sec: 760, pump_resume_sec: 0,
  dry_run_state: 'monitoring', dry_run_trips: 0, dry_run_max_retries: 3, flow_on: true,
  cooling_mode_name: 'auto', cooling_on: true, cooling_fault_code: 'none',
  wash_running: false, wash_countdown_sec: 6300, pump_power_w: 180, chiller_power_w: 620,
}

/** ข1: everything normal, values 4 s old */
export function okSnapshot(now: number, extra: Record<string, unknown> = {}) {
  return makeSnapshot(
    { telemetry: { ...HEALTHY, ...extra }, client: { alarm_rules: RULES, contract_version: 2, cfg_protection: CFG_PROTECTION }, server: { active: true } },
    now - 4000,
  )
}

/** ข2: dry-run guard locked the pump after 3 tries */
export function lockedSnapshot(now: number) {
  return okSnapshot(now, { dry_run_state: 'locked', dry_run_trips: 3, relay1_on: false, pump_phase: 'idle', flow_on: false, pt100_temp_c: 29.3, water_ph: 7.4 })
}

/** ข3: the board went away 14 minutes ago */
export function offlineSnapshot(now: number) {
  return makeSnapshot(
    { telemetry: { ...HEALTHY, pt100_temp_c: 26.2 }, client: { alarm_rules: RULES, contract_version: 2, cfg_protection: CFG_PROTECTION }, server: { active: false } },
    now - 14 * 60_000,
  )
}

/** a new board: ThingsBoard knows it is connected, nothing else yet */
export function noDataSnapshot(now: number) {
  return makeSnapshot({ server: { active: true } }, now)
}
