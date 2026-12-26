// The board's words are fixed in its C sources. If firmware adds or renames one, the app's lists must follow.
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COOLING_FAULT_CODES, COOLING_MODES, COOLING_SENSOR_STATES, DRY_RUN_STATES, PHASES } from './values'

// (not `new URL(.., import.meta.url)`: Vite would try to bundle that as an asset)
const here = dirname(fileURLToPath(import.meta.url))
const firmware = (rel: string) => readFileSync(resolve(here, '../../../firmware', rel), 'utf8')

/** The string literals a C function returns, in source order, without duplicates. */
function returnedWords(source: string, fn: string): string[] {
  const at = source.search(new RegExp(String.raw`\b${fn}\s*\([^)]*\)\s*\{`))
  expect(at, `${fn} not found`).toBeGreaterThanOrEqual(0)
  const open = source.indexOf('{', at)
  let depth = 0
  let end = open
  for (; end < source.length; end++) {
    if (source[end] === '{') depth++
    else if (source[end] === '}' && --depth === 0) break
  }
  const body = source.slice(open, end)
  return [...new Set([...body.matchAll(/return\s+"([^"]*)"\s*;/g)].map((m) => m[1]))]
}

const sorted = (a: readonly string[]) => [...a].sort()

test('dry_run_state words are the ones api_json.c sends', () => {
  expect(sorted(returnedWords(firmware('main/api_json.c'), 'dry_run_state_name'))).toEqual(sorted(DRY_RUN_STATES))
})

test('pump_phase and wash_phase words are the ones dapi_pump.c sends (the app reads them in lower case)', () => {
  const words = returnedWords(firmware('main/dapi_pump.c'), 'api_pump_timer_phase_name_upper')
  expect(sorted(words.map((w) => w.toLowerCase()))).toEqual(sorted(PHASES))
  expect(words.every((w) => w === w.toUpperCase())).toBe(true)
})

// cooling_mode_name is built by cooling.status in dapi_cooling.c; app_main.c cooling_mode_name() is log text only (it says test_on)
test('cooling_mode_name words are the ones dapi_cooling.c sends', () => {
  expect(sorted(returnedWords(firmware('main/dapi_cooling.c'), 'api_cooling_mode_name'))).toEqual(sorted(COOLING_MODES))
})

// cooling_sensor_state and cooling_fault_code are uplinked from dapi_cooling.c (app_main.c has log-only copies of the same words)
test('cooling_sensor_state words are the ones dapi_cooling.c sends', () => {
  expect(sorted(returnedWords(firmware('main/dapi_cooling.c'), 'api_cooling_sensor_state_name'))).toEqual(sorted(COOLING_SENSOR_STATES))
  expect(sorted(returnedWords(firmware('main/app_main.c'), 'cooling_sensor_state_name'))).toEqual(sorted(COOLING_SENSOR_STATES))
})

test('cooling_fault_code words are the ones dapi_cooling.c sends', () => {
  expect(sorted(returnedWords(firmware('main/dapi_cooling.c'), 'api_cooling_fault_code_name'))).toEqual(sorted(COOLING_FAULT_CODES))
  expect(sorted(returnedWords(firmware('main/app_main.c'), 'cooling_fault_name'))).toEqual(sorted(COOLING_FAULT_CODES))
})
