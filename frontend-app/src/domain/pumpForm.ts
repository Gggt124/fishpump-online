// The pump and wash timer form (board ง2) and the pump.config.set request built from it.
// The board takes a full replacement of the editable keys, so the request is the stored config with the form's values on top.

export const DURATION_LADDER = [5, 10, 15, 20, 30, 45, 60, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200, 10800, 14400, 21600, 28800, 43200, 86400]

/** The next value on the ladder in that direction; a value between two rungs goes to the nearest rung that way. Stays in 5..86400. */
export function stepDuration(sec: number, dir: -1 | 1): number {
  const first = DURATION_LADDER[0]
  const last = DURATION_LADDER[DURATION_LADDER.length - 1]
  if (dir === 1) return DURATION_LADDER.find((r) => r > sec) ?? last
  return [...DURATION_LADDER].reverse().find((r) => r < sec) ?? first
}

export type StartPhase = 'on' | 'off'

export interface PumpForm {
  set1On: number
  set1Off: number
  set1Start: StartPhase
  set2On: number
  set2Off: number
  set2Start: StartPhase
  /** null when the board has no wash timer */
  washOn: number | null
  washOff: number | null
  autoStart: boolean
}

type Cfg = Record<string, unknown>

const MIN_SEC = 5
const MAX_SEC = 86400

function sec(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v >= MIN_SEC && v <= MAX_SEC ? v : null
}

function phase(v: unknown): StartPhase | null {
  const s = typeof v === 'string' ? v.toLowerCase() : ''
  return s === 'on' || s === 'off' ? s : null
}

const polarity = (v: unknown) => v === 'active_low' || v === 'active_high'

/** The form from a pump.config.get reply or the cfg_pump attribute; null when a key the save needs is missing or the wrong kind. */
export function pumpFormFrom(cfg: unknown): PumpForm | null {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return null
  const c = cfg as Cfg
  const set1On = sec(c.water_set1_on)
  const set1Off = sec(c.water_set1_off)
  const set2On = sec(c.water_set2_on)
  const set2Off = sec(c.water_set2_off)
  const set1Start = phase(c.water_set1_start_phase)
  const set2Start = phase(c.water_set2_start_phase)
  if (set1On === null || set1Off === null || set2On === null || set2Off === null || set1Start === null || set2Start === null) return null
  if (typeof c.water_auto_start !== 'boolean' || !polarity(c.relay1_polarity)) return null
  const washOn = sec(c.wash_on)
  const washOff = sec(c.wash_off)
  const wash = washOn !== null && washOff !== null
  return {
    set1On, set1Off, set1Start, set2On, set2Off, set2Start,
    washOn: wash ? washOn : null,
    washOff: wash ? washOff : null,
    autoStart: c.water_auto_start,
  }
}

const SEC_KEYS = ['water_set1_on', 'water_set1_off', 'water_set2_on', 'water_set2_off', 'wash_on', 'wash_off']

/** A timer the board stores is a number outside what the app can edit (5 s to 24 h): the config is there, the form just cannot take it. */
export function pumpCfgOutOfRange(cfg: unknown): boolean {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return false
  const c = cfg as Cfg
  return SEC_KEYS.some((k) => typeof c[k] === 'number' && Number.isFinite(c[k]) && sec(c[k]) === null)
}

export function samePumpForm(a: PumpForm, b: PumpForm): boolean {
  return (Object.keys(a) as Array<keyof PumpForm>).every((k) => a[k] === b[k])
}

/**
 * The params of pump.config.set: the form's values, the polarity the board already stores (the board refuses
 * any other), and the kept optional keys. Read-only keys and aliases are never copied, so it stays under 511 bytes.
 */
export function pumpConfigRequest(cfg: Cfg, form: PumpForm): Record<string, unknown> {
  const req: Record<string, unknown> = {
    water_set1_on: form.set1On,
    water_set1_off: form.set1Off,
    water_set2_on: form.set2On,
    water_set2_off: form.set2Off,
    water_set1_start_phase: form.set1Start,
    water_set2_start_phase: form.set2Start,
    water_auto_start: form.autoStart,
    relay1_polarity: cfg.relay1_polarity,
  }
  if (form.washOn !== null && form.washOff !== null) {
    req.wash_on = form.washOn
    req.wash_off = form.washOff
    // the switch is the water pump's; the stored wash auto start goes back unchanged (omitted when the board has none)
    if (typeof cfg.wash_auto_start === 'boolean') req.wash_auto_start = cfg.wash_auto_start
    const p = phase(cfg.wash_start_phase)
    if (p) req.wash_start_phase = p
  }
  if (typeof cfg.min_dwell_sec === 'number') req.min_dwell_sec = cfg.min_dwell_sec
  return req
}
