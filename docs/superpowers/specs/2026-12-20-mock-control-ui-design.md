# Mock TB Control UI Design (`/__mock/`)

**Date:** 2026-12-20
**Branch:** `feature/frontend-app-3a`
**Status:** Approved (approach A)

## Goal

Provide an easy-to-use Thai web UI at `http://127.0.0.1:18080/__mock/` during `npm run dev:mock` so developers and testers can toggle mock ThingsBoard device, alarm, server-scenario, Telegram, and onboarding states with one click—and see live updates immediately in `http://localhost:5173`.

## Scope & Constraints

- **Mock tooling only:** touch only:
  - `frontend-app/e2e/mock-tb/control-ui.html` (new)
  - `frontend-app/e2e/mock-tb/server.mjs`
  - `frontend-app/scripts/dev-mock.mjs`
  - `frontend-app/e2e/mock-tb/server.test.mjs`
- **Zero app bundle impact:** do not touch `frontend-app/src/`, Vite config, `package.json`, `firmware/`, `thingsboard/`, or `notify/`.
- **Zero external dependencies:** plain HTML + CSS + vanilla JS in one self-contained file (no CDN, no external fonts, works offline on `127.0.0.1`).
- **Backward compatibility:** existing `/api/*`, `/notify/*`, and `POST /__mock/*` contracts used by `server.test.mjs` and Playwright E2E remain unchanged.

## Server Changes (`frontend-app/e2e/mock-tb/server.mjs`)

1. **Redirect bare path:** `GET /__mock` responds `302` with `Location: /__mock/`.
2. **Serve HTML UI:** `GET /__mock/` reads and serves `control-ui.html` (relative via `new URL('./control-ui.html', import.meta.url)`) with `200`, `Content-Type: text/html; charset=utf-8`, and `Cache-Control: no-store`.
3. **Add `GET /__mock/state`:** returns a live JSON snapshot of:
   - `scenario`: `{ down, slowMs, http500, html502, jwtTtlSec, refreshFails }`
   - `devices`: array of `{ id, label, active, ageSec, rpcMode, alarms, telemetry }` where:
     - `rpcMode` is `state.rpcModes.get(d.id) ?? 'ok'`
     - `telemetry` contains unwrapped values (or `null` when missing) for `pt100_temp_c`, `water_ph`, `pump_voltage_v`, `dry_run_state`, `dry_run_trips`, `pump_is_running`, `relay1_on`, `flow_on`, `wash_running`, `wash_phase`, `wash_countdown_sec`, `cooling_mode_name`, `cooling_on`, `cooling_sensor_state`, `cooling_fault_code`, `cooling_duty_pct`, `chiller_power_w`, `pump_power_w`
   - `notify`: map for `customer@e2e.test` and `newcustomer@e2e.test` containing `{ state, username }` from `notifyOf(user).telegram`
   - `onboarding`: map for `customer@e2e.test` and `newcustomer@e2e.test` containing `onboarded_at` number or `null`
4. **Allow turning off scenario faults in `POST /__mock/scenario`:**
   - `http500`: `s.http500 = typeof body.on === 'boolean' ? body.on : true`
   - `html502`: `s.html502 = typeof body.on === 'boolean' ? body.on : true`
   - `refreshFails`: `s.refreshFails = body.status === null || body.status === 0 ? null : (Number(body.status) || 500)`
   - Existing callers sending `{ name: 'http500' }`, `{ name: 'html502' }`, or `{ name: 'refreshFails', status: 503 }` behave identically to before.
5. **Bypass scenario checks automatically:** `/__mock` and `/__mock/*` are handled before `state.scenario.down` / `slowMs` / `html502` / `http500`, so the UI stays reachable even while simulating server outages.

## Banner Update (`frontend-app/scripts/dev-mock.mjs`)

- Change line 33 tip from:
  `Tip: toggle mock states (e.g. offline/locked) via http://127.0.0.1:${mockPort}/__mock/`
  to:
  `Tip: open mock control UI at http://127.0.0.1:${mockPort}/__mock/`
- Keeps `/__mock/` so `src/test/devMockScript.test.ts` continues to pass.

## UI Design (`frontend-app/e2e/mock-tb/control-ui.html`)

Language: Thai (with concise English technical keys in parentheses where helpful). Supports light/dark via `@media (prefers-color-scheme: dark)` using CSS custom properties. Responsive single-column on narrow screens, 2-column card grid on desktop.

Every mutation uses `fetch` against same-origin `/__mock/*`, shows a brief status toast (success or error message), and re-fetches `GET /__mock/state` so active pills/badges stay truthful.

### Real-Time Push Rule

- Telemetry and `active` changes are sent through `POST /__mock/push` so open WebSocket subscribers in `http://localhost:5173` update immediately without reloading.
- `alarms` and `ageSec` are sent through `POST /__mock/device` (as `/__mock/push` only handles `telemetry`, `attributes`, and `active`).

### Sections

1. **Header bar**
   - Title: `Mock TB Control`
   - Link button: `เปิดแอป (localhost:5173)` (`target="_blank" rel="noreferrer"`)
   - Live server scenario badge (`ปกติ`, `ล่ม`, `ช้า <ms>ms`, `HTTP 500`, `HTML 502`)
   - Buttons: `Refresh`, `Reset ทั้งหมด` (guarded with `confirm()`)
2. **Pond selector**
   - Segmented buttons for each device from `state.devices` (`บ่อหน้าบ้าน (pond-a)`, `บ่อหลังบ้าน (pond-b)`)
   - Badges showing `ออนไลน์` / `ออฟไลน์` and `ล็อก` (when `dry_run_state === 'locked'`)
   - Remember selected pond ID in-memory (fallback to first device after reset)
3. **การเชื่อมต่อ & คำสั่ง (selected pond)**
   - `Online / Offline` buttons → `POST /__mock/push` `{ id, active }`
   - Freshness (`ageSec`) buttons: `สด (0s)`, `เก่า (120s)`, `เก่ามาก (1 ชม.)` → `POST /__mock/device` `{ id, ageSec }`
   - `RPC mode` buttons: `ok`, `offline`, `timeout`, `error`, `hang` → `POST /__mock/rpc` `{ id, mode }`
4. **Preset สถานะบ่อ (selected pond — exact values from `src/domain/values.ts`)**
   - **ปกติ:** push `{ relay1_on: true, pump_is_running: true, pump_phase: 'ON', pump_countdown_sec: 760, pump_resume_sec: 0, flow_on: true, dry_run_state: 'monitor', dry_run_trips: 0, pump_power_w: 180, wash_running: false, wash_phase: 'OFF', wash_countdown_sec: 6300, cooling_mode_name: 'auto', cooling_on: true, cooling_fault_code: 'none', cooling_sensor_state: 'ok', cooling_duty_pct: 60, chiller_power_w: 620, pt100_temp_c: 26.4, water_ph: 7.6, pump_voltage_v: 228 }` and clear any un-cleared `rule_65001` alarms (set `cleared: true`, `clearTs: Date.now()`).
   - **ปั๊มล็อก (Dry-run):** push `{ relay1_on: false, pump_is_running: false, pump_phase: 'IDLE', pump_countdown_sec: 0, flow_on: false, dry_run_state: 'locked', dry_run_trips: 3, pump_power_w: 0 }` and append active `rule_65001` alarm (`severity: 'CRITICAL'`, `acknowledged: false`, `cleared: false`, if no active `rule_65001` exists).
   - **กำลังล้างกรอง:** push `{ wash_running: true, wash_phase: 'ON', wash_countdown_sec: 180 }`.
   - **ชิลเลอร์เสีย:** push `{ cooling_sensor_state: 'fault', cooling_fault_code: 'read_failed', cooling_on: false, cooling_duty_pct: 0, chiller_power_w: 0 }`.
   - **แรงดันไฟต่ำ:** push `{ pump_voltage_v: 185 }` and append active `rule_3` alarm (`severity: 'WARNING'`, if no active `rule_3` exists).
5. **ปรับค่าเซนเซอร์ & Alarm (selected pond)**
   - Numeric inputs + `Apply` buttons for:
     - `pt100_temp_c` (°C, step `0.1`)
     - `water_ph` (pH, step `0.1`)
     - `pump_voltage_v` (V, step `1`)
   - Client validates finite numbers before calling `POST /__mock/push`.
   - Quick Alarm buttons:
     - `เพิ่มน้ำร้อน (rule_2)` (`MAJOR`, dedupe if active)
     - `เพิ่ม pH ผิดช่วง (rule_1)` (`MAJOR`, dedupe if active)
     - `เพิ่ม Dry-run (rule_65001)` (`CRITICAL`, dedupe if active)
     - `ล้าง Alarm ทั้งหมด` (`alarms: []`)
   - Lists active alarm count and types for the selected pond.
6. **จำลองเซิร์ฟเวอร์ (global)**
   - `ปกติ` (fires `up`, `slow` `0`, `http500` `on: false`, `html502` `on: false`, `refreshFails` `status: null`)
   - `ล่ม (down)` (`name: 'down'`)
   - `ช้า 1.5s` (`name: 'slow'`, `ms: 1500`)
   - `HTTP 500` (`name: 'http500'`, `on: true`)
   - `HTML 502` (`name: 'html502'`, `on: true`)
7. **Telegram & Onboarding**
   - Account selector: `customer@e2e.test`, `newcustomer@e2e.test`
   - Telegram state buttons: `ยังไม่เชื่อม (none)`, `เชื่อมแล้ว (linked)`, `เสีย (broken)` → `POST /__mock/notify` `{ email, state }`
   - Onboarding buttons: `ผ่านแล้ว` (`onboardedAt: Date.now()`), `ยังไม่ผ่าน (/start)` (`onboardedAt: null`) → `POST /__mock/onboarding` `{ email, onboardedAt }`
8. **Status toast**
   - Fixed bottom-right message banner showing Thai confirmation or error text for 3 seconds (stays readable on error until dismissed or replaced).

## Verification

- `node --test e2e/mock-tb/server.test.mjs` covering:
  - `GET /__mock` returns `302` with `Location: /__mock/`
  - `GET /__mock/` returns `200` `text/html` containing `Mock TB Control`
  - `GET /__mock/state` reflects live `scenario`, `devices`, `notify`, `onboarding`
  - `POST /__mock/scenario` toggles `http500`, `html502`, and `refreshFails` off (`on: false` / `status: null`) and preserves default-on backward compatibility
- `npx vitest run src/test/devMockScript.test.ts src/test/mockSimulate.test.ts`
- Restart `npm run dev:mock` and verify `http://127.0.0.1:18080/__mock/` loads cleanly in browser.
