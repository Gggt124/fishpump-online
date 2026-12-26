# Mock TB Control UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a self-contained Thai web control UI at `http://127.0.0.1:18080/__mock/` for `npm run dev:mock` that updates pond, alarm, RPC, server-scenario, Telegram, and onboarding states in real time.

**Architecture:** Extend `frontend-app/e2e/mock-tb/server.mjs` with a read-only `GET /__mock/state` snapshot endpoint, reversible `http500`/`html502`/`refreshFails` scenario toggles, and `GET /__mock` → `302 /__mock/` + `GET /__mock/` serving a standalone zero-dependency `frontend-app/e2e/mock-tb/control-ui.html` file. The UI uses `POST /__mock/push` for live WebSocket updates (`active`, telemetry) and `POST /__mock/device` for `alarms` and `ageSec`, keeping `frontend-app/src/` completely untouched.

**Tech Stack:** Node.js ESM (`node:http`, `node:fs`, `node:test`), plain HTML/CSS/vanilla JS (zero external dependencies, zero build step), Vitest for existing `devMockScript.test.ts` / `mockSimulate.test.ts`.

## Global Constraints

- Scope: touch ONLY `frontend-app/e2e/mock-tb/control-ui.html`, `frontend-app/e2e/mock-tb/server.mjs`, `frontend-app/scripts/dev-mock.mjs`, and `frontend-app/e2e/mock-tb/server.test.mjs`.
- Zero edits to `frontend-app/src/`, Vite config, `package.json`, `firmware/`, `thingsboard/`, or `notify/`.
- Zero external dependencies or CDN resources in `control-ui.html` (must work offline on `127.0.0.1`).
- Preserve 100% backward compatibility with existing `/api/*`, `/notify/*`, and `POST /__mock/*` contracts.
- Stay on branch `feature/frontend-app-3a` (no new branch/worktree, no push/merge/PR).
- Exact firmware enum values from `src/domain/values.ts`:
  - `dry_run_state`: `'monitor' | 'wait' | 'locked' | 'disabled'`
  - `pump_phase` / `wash_phase`: `'ON' | 'OFF' | 'IDLE'`
  - `cooling_mode_name`: `'auto' | 'test' | 'force_off'`
  - `cooling_sensor_state`: `'ok' | 'fault' | 'unknown'`
  - `cooling_fault_code`: `'none' | 'read_failed' | 'out_of_range' | 'config_invalid'`
- Windows PowerShell 5.1: no `&&`/`||`; run tests inside `frontend-app/`.
- Before running Playwright E2E (if ever requested), stop the `dev:mock` daemon (`task-988`) to avoid port `18080` collision; for `node --test e2e/mock-tb/server.test.mjs`, it uses `port: 0` so no collision occurs.

---

### Task 1: Add `GET /__mock/state`, reversible scenario toggles, and updated `dev:mock` banner

**Files:**
- Modify: `frontend-app/e2e/mock-tb/server.mjs:678-740`
- Modify: `frontend-app/scripts/dev-mock.mjs:27-35`
- Test: `frontend-app/e2e/mock-tb/server.test.mjs` (append new `describe('control ui api', ...)` block)

**Interfaces:**
- Consumes: existing `state`, `allUsers`, `send`, `readJson`, `isNum` inside `startMock` in `frontend-app/e2e/mock-tb/server.mjs`.
- Produces:
  - `GET /__mock/state` → `200 application/json`:
    ```ts
    {
      scenario: { down: boolean; slowMs: number; http500: boolean; html502: boolean; jwtTtlSec: number; refreshFails: number | null }
      devices: Array<{
        id: string
        label: string
        active: boolean
        ageSec: number
        rpcMode: string | { status: number; body?: unknown }
        alarms: Array<{ id: string; type: string; severity: string; acknowledged: boolean; cleared: boolean; clearTs: number | null; startTs: number; details: unknown }>
        telemetry: Record<string, unknown> // unwrapped values (or null if missing) for UI_TELEMETRY_KEYS
      }>
      notify: Record<'customer@e2e.test' | 'newcustomer@e2e.test', { state: 'none' | 'linked' | 'broken'; username: string | null }>
      onboarding: Record<'customer@e2e.test' | 'newcustomer@e2e.test', number | null>
    }
    ```
  - `POST /__mock/scenario`:
    - `{ name: 'http500', on?: boolean }` (`on` defaults to `true`)
    - `{ name: 'html502', on?: boolean }` (`on` defaults to `true`)
    - `{ name: 'refreshFails', status: number | null }` (`null` or `0` resets `refreshFails` to `null`)
  - `formatBanner` in `frontend-app/scripts/dev-mock.mjs` emits `Tip: open mock control UI at http://127.0.0.1:${mockPort}/__mock/`.

- [ ] **Step 1: Write failing tests in `frontend-app/e2e/mock-tb/server.test.mjs`**

Append to the end of `frontend-app/e2e/mock-tb/server.test.mjs`:

```js
describe('control ui api', () => {
  it('GET /__mock/state returns live snapshot without mutating notify state', async () => {
    await ctl('push', { id: 'pond-a', active: false, telemetry: { pt100_temp_c: 31.2, dry_run_state: 'locked' } })
    await ctl('device', { id: 'pond-a', ageSec: 120, alarms: [{ type: 'rule_65001', severity: 'CRITICAL' }] })
    await ctl('rpc', { id: 'pond-a', mode: 'timeout' })
    await ctl('notify', { email: 'customer@e2e.test', state: 'linked', username: 'somchai' })
    await ctl('onboarding', { email: 'newcustomer@e2e.test', onboardedAt: null })
    await ctl('scenario', { name: 'slow', ms: 1500 })

    const res = await call('/__mock/state')
    assert.equal(res.status, 200)
    const snap = await res.json()
    assert.equal(snap.scenario.slowMs, 1500)
    assert.equal(snap.scenario.down, false)

    const pondA = snap.devices.find((d) => d.id === 'pond-a')
    assert.ok(pondA)
    assert.equal(pondA.active, false)
    assert.equal(pondA.ageSec, 120)
    assert.equal(pondA.rpcMode, 'timeout')
    assert.equal(pondA.alarms.length, 1)
    assert.equal(pondA.alarms[0].type, 'rule_65001')
    assert.equal(pondA.telemetry.pt100_temp_c, 31.2)
    assert.equal(pondA.telemetry.dry_run_state, 'locked')

    const pondB = snap.devices.find((d) => d.id === 'pond-b')
    assert.ok(pondB)
    assert.equal(pondB.rpcMode, 'ok')

    assert.deepEqual(snap.notify['customer@e2e.test'], { state: 'linked', username: 'somchai' })
    assert.deepEqual(snap.notify['newcustomer@e2e.test'], { state: 'none', username: null })
    assert.equal(typeof snap.onboarding['customer@e2e.test'], 'number')
    assert.equal(snap.onboarding['newcustomer@e2e.test'], null)
  })

  it('POST /__mock/scenario supports toggling http500, html502, and refreshFails off while keeping defaults', async () => {
    const token = await ownerToken()

    await ctl('scenario', { name: 'http500' })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 500)
    await ctl('scenario', { name: 'http500', on: false })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 200)

    await ctl('scenario', { name: 'html502' })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 502)
    await ctl('scenario', { name: 'html502', on: false })
    assert.equal((await call('/api/auth/user', { jwt: token })).status, 200)

    const { refreshToken } = await (await login()).json()
    await ctl('scenario', { name: 'refreshFails', status: 503 })
    assert.equal((await call('/api/auth/token', { method: 'POST', body: { refreshToken } })).status, 503)
    await ctl('scenario', { name: 'refreshFails', status: null })
    assert.equal((await call('/api/auth/token', { method: 'POST', body: { refreshToken } })).status, 200)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend-app/`): `node --test e2e/mock-tb/server.test.mjs`
Expected: FAIL on `control ui api` (`GET /__mock/state` returns 404; `http500` stays 500 after `on: false`).

- [ ] **Step 3: Implement `GET /__mock/state`, reversible `scenario`, and update `dev-mock.mjs` banner**

In `frontend-app/e2e/mock-tb/server.mjs`:
1. Add `UI_TELEMETRY_KEYS` and `UI_ACCOUNTS` constants just above `control` (line 677):
```js
  const UI_TELEMETRY_KEYS = [
    'pt100_temp_c', 'water_ph', 'pump_voltage_v',
    'dry_run_state', 'dry_run_trips', 'pump_is_running', 'relay1_on', 'flow_on',
    'wash_running', 'wash_phase', 'wash_countdown_sec',
    'cooling_mode_name', 'cooling_on', 'cooling_sensor_state', 'cooling_fault_code',
    'cooling_duty_pct', 'chiller_power_w', 'pump_power_w',
  ]
  const UI_ACCOUNTS = [accounts.customer.email, 'newcustomer@e2e.test']
```
2. Inside `control`, right after the `GET /__mock/devices` block (after line 705), add:
```js
    if (req.method === 'GET' && path === '/__mock/state') {
      const notify = {}
      const onboarding = {}
      for (const email of UI_ACCOUNTS) {
        const u = userByEmail(email)
        const rec = u ? state.notifyByUser.get(u.id) : null
        notify[email] = rec ? { state: rec.telegram.state, username: rec.telegram.username } : { state: 'none', username: null }
        const raw = state.userSettings.get(email)?.fishpump?.onboarded_at
        onboarding[email] = typeof raw === 'number' ? raw : null
      }
      return send(res, 200, {
        scenario: { ...state.scenario },
        devices: [...state.devices.values()].map((d) => ({
          id: d.id,
          label: d.label,
          active: d.active,
          ageSec: d.ageSec,
          rpcMode: state.rpcModes.get(d.id) ?? 'ok',
          alarms: d.alarms,
          telemetry: Object.fromEntries(UI_TELEMETRY_KEYS.map((k) => [k, d.telemetry[k]?.value ?? null])),
        })),
        notify,
        onboarding,
      })
    }
```
3. Inside `POST /__mock/scenario` (lines 730–736), replace those three cases with:
```js
        case 'http500': s.http500 = typeof body.on === 'boolean' ? body.on : true; break
        case 'html502': s.html502 = typeof body.on === 'boolean' ? body.on : true; break
        case 'jwtTtl':
          if (!isNum(body.sec)) return send(res, 400, { message: 'jwtTtl needs a number sec' })
          s.jwtTtlSec = body.sec
          break
        case 'refreshFails':
          s.refreshFails = body.status === null || body.status === 0 ? null : (Number(body.status) || 500)
          break
```

In `frontend-app/scripts/dev-mock.mjs` line 33, replace:
```js
    `  Tip: toggle mock states (e.g. offline/locked) via http://127.0.0.1:${mockPort}/__mock/`,
```
with:
```js
    `  Tip: open mock control UI at http://127.0.0.1:${mockPort}/__mock/`,
```

- [ ] **Step 4: Run `server.test.mjs` and `devMockScript.test.ts`**

Run (in `frontend-app/`):
- `node --test e2e/mock-tb/server.test.mjs`
- `npx vitest run src/test/devMockScript.test.ts src/test/mockSimulate.test.ts`
Expected: ALL PASS.

- [ ] **Step 5: Commit Task 1**

```bash
git add frontend-app/e2e/mock-tb/server.mjs frontend-app/e2e/mock-tb/server.test.mjs frontend-app/scripts/dev-mock.mjs
git commit -m "feat(mock): add /__mock/state snapshot and reversible scenario toggles"
```

---

### Task 2: Add standalone Thai `control-ui.html` and serve it at `GET /__mock/`

**Files:**
- Create: `frontend-app/e2e/mock-tb/control-ui.html`
- Modify: `frontend-app/e2e/mock-tb/server.mjs:678-680,1833`
- Test: `frontend-app/e2e/mock-tb/server.test.mjs` (add route tests inside `describe('control ui api', ...)`)

**Interfaces:**
- Consumes:
  - `GET /__mock/state`
  - `POST /__mock/push` (`{ id, active?, telemetry? }`)
  - `POST /__mock/device` (`{ id, ageSec?, alarms? }`)
  - `POST /__mock/rpc` (`{ id, mode }`)
  - `POST /__mock/scenario` (`{ name, on?, ms?, status? }`)
  - `POST /__mock/notify` (`{ email, state }`)
  - `POST /__mock/onboarding` (`{ email, onboardedAt }`)
  - `POST /__mock/reset` (`{}`)
- Produces:
  - `GET /__mock` → `302` with `Location: /__mock/`
  - `GET /__mock/` → `200 text/html; charset=utf-8` with `Cache-Control: no-store`, body read fresh from `control-ui.html`

- [ ] **Step 1: Write failing route tests in `frontend-app/e2e/mock-tb/server.test.mjs`**

Add inside `describe('control ui api', ...)`:

```js
  it('GET /__mock redirects to /__mock/ and GET /__mock/ serves Thai control UI HTML', async () => {
    const redir = await fetch(base + '/__mock', { redirect: 'manual' })
    assert.equal(redir.status, 302)
    assert.equal(redir.headers.get('location'), '/__mock/')

    const page = await call('/__mock/')
    assert.equal(page.status, 200)
    assert.match(page.headers.get('content-type') ?? '', /text\/html/i)
    assert.equal(page.headers.get('cache-control'), 'no-store')
    const html = await page.text()
    assert.ok(html.includes('Mock TB Control'))
    assert.ok(html.includes('/__mock/state'))
    assert.ok(html.includes('rule_65001'))
  })

  it('GET /__mock/ stays reachable while scenario is down', async () => {
    await ctl('scenario', { name: 'down' })
    const page = await call('/__mock/')
    assert.equal(page.status, 200)
    const snap = await call('/__mock/state')
    assert.equal(snap.status, 200)
    assert.equal((await snap.json()).scenario.down, true)
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend-app/`): `node --test e2e/mock-tb/server.test.mjs`
Expected: FAIL (`GET /__mock` returns 404; `GET /__mock/` returns 404).

- [ ] **Step 3: Create `frontend-app/e2e/mock-tb/control-ui.html`**

Self-contained Thai HTML file with inline CSS (light/dark via `@media (prefers-color-scheme: dark)` using CSS custom properties, responsive 2-column grid on desktop) and inline vanilla JS covering every section in the spec:
1. Header bar (`Mock TB Control`, link to `http://localhost:5173`, live scenario badge, `Refresh`, `Reset ทั้งหมด` with `confirm()`).
2. Pond selector (`pond-a` / `pond-b` with `ออนไลน์`/`ออฟไลน์`/`ล็อก` badges).
3. Connection & RPC (`Online`/`Offline` via `/__mock/push`, `ageSec` 0/120/3600 via `/__mock/device`, `rpcMode` ok/offline/timeout/error/hang via `/__mock/rpc`).
4. 5 Pond Presets (`ปกติ`, `ปั๊มล็อก (Dry-run)`, `กำลังล้างกรอง`, `ชิลเลอร์เสีย`, `แรงดันไฟต่ำ`) using exact enum values from `src/domain/values.ts`.
   - `ปกติ` sends healthy telemetry via `/__mock/push` AND marks active `rule_65001` alarms as `{ ...a, cleared: true, clearTs: Date.now() }` via `/__mock/device` (if any exist).
   - `ปั๊มล็อก (Dry-run)` sends locked pump telemetry via `/__mock/push` AND appends active `rule_65001` (`CRITICAL`) via `/__mock/device` (deduped).
   - `แรงดันไฟต่ำ` pushes `pump_voltage_v: 185` AND appends active `rule_3` (`WARNING`) via `/__mock/device` (deduped).
5. Sensor numeric inputs (`pt100_temp_c`, `water_ph`, `pump_voltage_v`) with finite-number validation + `Apply` buttons via `/__mock/push`, plus quick alarm buttons (`เพิ่มน้ำร้อน (rule_2)`, `เพิ่ม pH ผิดช่วง (rule_1)`, `เพิ่ม Dry-run (rule_65001)`, `ล้าง Alarm ทั้งหมด`) and active alarm list.
6. Global server scenario toggles (`ปกติ`, `ล่ม (down)`, `ช้า 1.5s`, `HTTP 500`, `HTML 502`).
7. Telegram & Onboarding (`customer@e2e.test`, `newcustomer@e2e.test`; Telegram `none`/`linked`/`broken`; Onboarding `ผ่านแล้ว`/`ยังไม่ผ่าน (/start)`).
8. Status toast (bottom-right, auto-dismisses after 3s on success, persists until dismissed or replaced on error).

Full source of `frontend-app/e2e/mock-tb/control-ui.html`:

```html
<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Mock TB Control</title>
  <style>
    :root {
      --bg: #f3f5f9;
      --surface: #ffffff;
      --surface-alt: #eef2f7;
      --text: #142033;
      --muted: #5a6a82;
      --border: #d5dce6;
      --accent: #0f62fe;
      --accent-soft: #e6f0ff;
      --ok: #12805c;
      --ok-soft: #e3f5ee;
      --warn: #b25e09;
      --warn-soft: #fff2e0;
      --bad: #c92a2a;
      --bad-soft: #ffe8e8;
      --radius: 12px;
      --shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0f1623;
        --surface: #172133;
        --surface-alt: #1f2b40;
        --text: #e6edf7;
        --muted: #93a3ba;
        --border: #2c3a52;
        --accent: #5b9dff;
        --accent-soft: #1a2d4d;
        --ok: #38c996;
        --ok-soft: #133229;
        --warn: #f4a442;
        --warn-soft: #3a2a14;
        --bad: #ff7070;
        --bad-soft: #3e1b1f;
        --shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.45;
    }
    .wrap { max-width: 1040px; margin: 0 auto; padding: 16px; }
    header {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 12px; padding: 14px 16px; background: var(--surface);
      border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow);
      margin-bottom: 14px;
    }
    .title-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: 18px; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    @media (max-width: 760px) { .grid { grid-template-columns: 1fr; } }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius); padding: 14px 16px; box-shadow: var(--shadow);
    }
    .card.wide { grid-column: 1 / -1; }
    .card h2 { margin: 0 0 10px; font-size: 15px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .sub { color: var(--muted); font-size: 12px; font-weight: 500; }
    .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
    .row:last-child { margin-bottom: 0; }
    .label { font-size: 13px; color: var(--muted); min-width: 104px; }
    button, a.btn {
      appearance: none; border: 1px solid var(--border); background: var(--surface-alt);
      color: var(--text); border-radius: 8px; padding: 7px 12px; font-size: 13px;
      font-weight: 600; cursor: pointer; text-decoration: none; display: inline-flex;
      align-items: center; gap: 6px; transition: background 0.12s, border-color 0.12s;
    }
    button:hover, a.btn:hover { border-color: var(--accent); }
    button:disabled { opacity: 0.55; cursor: wait; }
    button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    button.danger { background: var(--bad-soft); border-color: var(--bad); color: var(--bad); }
    button.ok { background: var(--ok-soft); border-color: var(--ok); color: var(--ok); }
    button.warn { background: var(--warn-soft); border-color: var(--warn); color: var(--warn); }
    button.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
    button.ok.active { background: var(--ok); border-color: var(--ok); color: #fff; }
    button.warn.active { background: var(--warn); border-color: var(--warn); color: #fff; }
    button.danger.active { background: var(--bad); border-color: var(--bad); color: #fff; }
    .badge {
      display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px;
      border-radius: 999px; font-size: 12px; font-weight: 600;
      background: var(--surface-alt); color: var(--muted); border: 1px solid var(--border);
    }
    .badge.ok { background: var(--ok-soft); color: var(--ok); border-color: var(--ok); }
    .badge.warn { background: var(--warn-soft); color: var(--warn); border-color: var(--warn); }
    .badge.bad { background: var(--bad-soft); color: var(--bad); border-color: var(--bad); }
    .pond-tab { padding: 9px 14px; font-size: 14px; }
    .sensor-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
    @media (max-width: 600px) { .sensor-grid { grid-template-columns: 1fr; } }
    .field { display: flex; flex-direction: column; gap: 4px; }
    .field label { font-size: 12px; color: var(--muted); }
    .field-inline { display: flex; gap: 6px; }
    input[type="number"] {
      width: 100%; min-width: 0; padding: 7px 9px; border-radius: 8px;
      border: 1px solid var(--border); background: var(--bg); color: var(--text); font-size: 13px;
    }
    .alarms-box {
      margin-top: 8px; padding: 8px 10px; border-radius: 8px;
      background: var(--surface-alt); font-size: 12px; color: var(--muted);
    }
    .toast {
      position: fixed; right: 16px; bottom: 16px; max-width: min(420px, calc(100vw - 32px));
      padding: 10px 14px; border-radius: 10px; font-size: 13px; font-weight: 600;
      background: var(--text); color: var(--surface); box-shadow: 0 6px 20px rgba(0,0,0,0.25);
      display: none; align-items: center; gap: 10px; z-index: 20;
    }
    .toast.show { display: flex; }
    .toast.err { background: var(--bad); color: #fff; }
    .toast.ok { background: var(--ok); color: #fff; }
    .toast button { padding: 2px 6px; background: rgba(255,255,255,0.2); border: 0; color: inherit; font-size: 12px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="title-row">
        <h1>Mock TB Control</h1>
        <span id="scenario-badge" class="badge">กำลังโหลด...</span>
      </div>
      <div class="actions">
        <a class="btn" href="http://localhost:5173" target="_blank" rel="noreferrer">เปิดแอป (localhost:5173)</a>
        <button id="btn-refresh" type="button">Refresh</button>
        <button id="btn-reset" type="button" class="danger">Reset ทั้งหมด</button>
      </div>
    </header>

    <div class="grid">
      <section class="card wide">
        <h2>
          <span>เลือกบ่อ</span>
          <span id="pond-summary" class="sub"></span>
        </h2>
        <div id="pond-tabs" class="row"></div>
      </section>

      <section class="card">
        <h2>การเชื่อมต่อ &amp; คำสั่ง <span class="sub">บ่อที่เลือก</span></h2>
        <div class="row">
          <span class="label">สถานะบ่อ</span>
          <button id="btn-online" type="button">Online</button>
          <button id="btn-offline" type="button">Offline</button>
        </div>
        <div class="row">
          <span class="label">ความสดข้อมูล</span>
          <button data-age="0" type="button">สด (0s)</button>
          <button data-age="120" type="button">เก่า (120s)</button>
          <button data-age="3600" type="button">เก่ามาก (1 ชม.)</button>
        </div>
        <div class="row">
          <span class="label">RPC mode</span>
          <button data-rpc="ok" type="button">ok</button>
          <button data-rpc="offline" type="button">offline</button>
          <button data-rpc="timeout" type="button">timeout</button>
          <button data-rpc="error" type="button">error</button>
          <button data-rpc="hang" type="button">hang</button>
        </div>
      </section>

      <section class="card">
        <h2>Preset สถานะบ่อ <span class="sub">ส่ง push ทันที</span></h2>
        <div class="row">
          <button id="preset-normal" type="button" class="ok">ปกติ</button>
          <button id="preset-locked" type="button" class="danger">ปั๊มล็อก (Dry-run)</button>
          <button id="preset-wash" type="button">กำลังล้างกรอง</button>
          <button id="preset-chiller" type="button" class="warn">ชิลเลอร์เสีย</button>
          <button id="preset-voltage" type="button" class="warn">แรงดันไฟต่ำ</button>
        </div>
        <div class="sub">ใช้ค่า enum จริงจาก firmware และอัปเดตหน้าแอปผ่าน WebSocket ทันที</div>
      </section>

      <section class="card wide">
        <h2>ปรับค่าเซนเซอร์ &amp; Alarm <span class="sub">บ่อที่เลือก</span></h2>
        <div class="sensor-grid">
          <div class="field">
            <label for="in-temp">อุณหภูมิ pt100_temp_c (°C)</label>
            <div class="field-inline">
              <input id="in-temp" type="number" step="0.1" />
              <button data-apply="pt100_temp_c" type="button">Apply</button>
            </div>
          </div>
          <div class="field">
            <label for="in-ph">ค่า pH water_ph</label>
            <div class="field-inline">
              <input id="in-ph" type="number" step="0.1" />
              <button data-apply="water_ph" type="button">Apply</button>
            </div>
          </div>
          <div class="field">
            <label for="in-volt">แรงดันไฟ pump_voltage_v (V)</label>
            <div class="field-inline">
              <input id="in-volt" type="number" step="1" />
              <button data-apply="pump_voltage_v" type="button">Apply</button>
            </div>
          </div>
        </div>
        <div class="row">
          <span class="label">Alarm ลัด</span>
          <button id="alarm-temp" type="button" class="warn">เพิ่มน้ำร้อน (rule_2)</button>
          <button id="alarm-ph" type="button" class="warn">เพิ่ม pH ผิดช่วง (rule_1)</button>
          <button id="alarm-dry" type="button" class="danger">เพิ่ม Dry-run (rule_65001)</button>
          <button id="alarm-clear" type="button">ล้าง Alarm ทั้งหมด</button>
        </div>
        <div id="alarms-box" class="alarms-box">ยังไม่มี Alarm ที่ทำงานอยู่</div>
      </section>

      <section class="card">
        <h2>จำลองเซิร์ฟเวอร์ <span class="sub">ทั้งระบบ</span></h2>
        <div class="row">
          <button id="sc-normal" type="button" class="ok">ปกติ</button>
          <button id="sc-down" type="button" class="danger">ล่ม (down)</button>
          <button id="sc-slow" type="button" class="warn">ช้า 1.5s</button>
          <button id="sc-500" type="button" class="danger">HTTP 500</button>
          <button id="sc-502" type="button" class="danger">HTML 502</button>
        </div>
        <div id="scenario-detail" class="sub"></div>
      </section>

      <section class="card">
        <h2>Telegram &amp; Onboarding</h2>
        <div class="row">
          <span class="label">บัญชี</span>
          <button data-acct="customer@e2e.test" type="button">customer@e2e.test</button>
          <button data-acct="newcustomer@e2e.test" type="button">newcustomer@e2e.test</button>
        </div>
        <div class="row">
          <span class="label">Telegram</span>
          <button data-tg="none" type="button">ยังไม่เชื่อม (none)</button>
          <button data-tg="linked" type="button">เชื่อมแล้ว (linked)</button>
          <button data-tg="broken" type="button">เสีย (broken)</button>
        </div>
        <div class="row">
          <span class="label">Onboarding</span>
          <button id="ob-done" type="button">ผ่านแล้ว</button>
          <button id="ob-reset" type="button">ยังไม่ผ่าน (/start)</button>
        </div>
      </section>
    </div>
  </div>

  <div id="toast" class="toast" role="status" aria-live="polite">
    <span id="toast-msg"></span>
    <button id="toast-close" type="button" aria-label="ปิด">×</button>
  </div>

  <script>
    const SENSOR_INPUTS = {
      pt100_temp_c: document.getElementById('in-temp'),
      water_ph: document.getElementById('in-ph'),
      pump_voltage_v: document.getElementById('in-volt'),
    };
    const toastEl = document.getElementById('toast');
    const toastMsg = document.getElementById('toast-msg');
    let toastTimer = null;
    let state = null;
    let selectedPond = 'pond-a';
    let selectedAccount = 'customer@e2e.test';

    function showToast(text, kind = 'ok') {
      if (toastTimer) clearTimeout(toastTimer);
      toastEl.className = 'toast show ' + kind;
      toastMsg.textContent = text;
      if (kind !== 'err') {
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3000);
      }
    }
    document.getElementById('toast-close').onclick = () => toastEl.classList.remove('show');

    async function api(path, body) {
      const opts = body === undefined
        ? { method: 'GET' }
        : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
      const res = await fetch(path, opts);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || ('HTTP ' + res.status));
      return data;
    }

    async function loadState() {
      state = await api('/__mock/state');
      if (!state.devices.some((d) => d.id === selectedPond) && state.devices[0]) {
        selectedPond = state.devices[0].id;
      }
      render();
    }

    async function run(label, fn) {
      try {
        await fn();
        await loadState();
        showToast(label, 'ok');
      } catch (err) {
        showToast('ผิดพลาด: ' + (err.message || err), 'err');
      }
    }

    function currentDev() {
      return state?.devices.find((d) => d.id === selectedPond) || null;
    }

    function activeAlarmsOf(dev) {
      return (dev?.alarms || []).filter((a) => !a.cleared);
    }

    function ensureAlarm(dev, type, severity) {
      const list = [...(dev.alarms || [])];
      if (list.some((a) => a.type === type && !a.cleared)) return list;
      list.push({ type, severity, acknowledged: false, cleared: false, startTs: Date.now() });
      return list;
    }

    function scenarioLabels(s) {
      const tags = [];
      if (s.down) tags.push('ล่ม (down)');
      if (s.slowMs > 0) tags.push('ช้า ' + s.slowMs + 'ms');
      if (s.http500) tags.push('HTTP 500');
      if (s.html502) tags.push('HTML 502');
      if (s.refreshFails) tags.push('refresh ' + s.refreshFails);
      return tags;
    }

    function render() {
      if (!state) return;
      const s = state.scenario;
      const tags = scenarioLabels(s);
      const scBadge = document.getElementById('scenario-badge');
      scBadge.textContent = tags.length ? tags.join(' · ') : 'เซิร์ฟเวอร์ปกติ';
      scBadge.className = 'badge ' + (s.down || s.http500 || s.html502 ? 'bad' : tags.length ? 'warn' : 'ok');
      document.getElementById('scenario-detail').textContent = tags.length
        ? 'กำลังจำลอง: ' + tags.join(', ')
        : 'ตอบปกติทุกคำขอ (0ms)';

      const scNormal = tags.length === 0;
      document.getElementById('sc-normal').classList.toggle('active', scNormal);
      document.getElementById('sc-down').classList.toggle('active', s.down);
      document.getElementById('sc-slow').classList.toggle('active', s.slowMs >= 1500);
      document.getElementById('sc-500').classList.toggle('active', s.http500);
      document.getElementById('sc-502').classList.toggle('active', s.html502);

      const tabsEl = document.getElementById('pond-tabs');
      tabsEl.innerHTML = '';
      for (const d of state.devices) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pond-tab' + (d.id === selectedPond ? ' active' : '');
        const bText = document.createElement('span');
        bText.textContent = d.label + ' (' + d.id + ')';
        btn.appendChild(bText);

        const st = document.createElement('span');
        const locked = d.telemetry.dry_run_state === 'locked';
        st.className = 'badge ' + (!d.active ? 'bad' : locked ? 'warn' : 'ok');
        st.textContent = !d.active ? 'ออฟไลน์' : locked ? 'ล็อก' : 'ออนไลน์';
        btn.appendChild(st);
        btn.onclick = () => { selectedPond = d.id; render(); };
        tabsEl.appendChild(btn);
      }

      const dev = currentDev();
      if (dev) {
        const t = dev.telemetry;
        document.getElementById('pond-summary').textContent =
          `dry_run: ${t.dry_run_state ?? '-'} · wash: ${t.wash_running ? 'ON' : 'OFF'} · cooling: ${t.cooling_fault_code ?? '-'}`;
        document.getElementById('btn-online').classList.toggle('active', dev.active);
        document.getElementById('btn-offline').classList.toggle('active', !dev.active);
        document.querySelectorAll('[data-age]').forEach((el) => {
          el.classList.toggle('active', Number(el.dataset.age) === dev.ageSec);
        });
        document.querySelectorAll('[data-rpc]').forEach((el) => {
          el.classList.toggle('active', el.dataset.rpc === dev.rpcMode);
        });
        for (const [k, input] of Object.entries(SENSOR_INPUTS)) {
          if (document.activeElement !== input && t[k] !== null && t[k] !== undefined) {
            input.value = t[k];
          }
        }
        const actives = activeAlarmsOf(dev);
        document.getElementById('alarms-box').textContent = actives.length
          ? `Alarm ที่ทำงานอยู่ (${actives.length}): ` + actives.map((a) => `${a.type} [${a.severity}]`).join(', ')
          : 'ยังไม่มี Alarm ที่ทำงานอยู่';
      }

      document.querySelectorAll('[data-acct]').forEach((el) => {
        el.classList.toggle('active', el.dataset.acct === selectedAccount);
      });
      const tg = state.notify[selectedAccount]?.state ?? 'none';
      document.querySelectorAll('[data-tg]').forEach((el) => {
        el.classList.toggle('active', el.dataset.tg === tg);
      });
      const ob = state.onboarding[selectedAccount];
      document.getElementById('ob-done').classList.toggle('active', typeof ob === 'number');
      document.getElementById('ob-reset').classList.toggle('active', ob === null);
    }

    document.getElementById('btn-refresh').onclick = () => run('อัปเดตสถานะล่าสุดแล้ว', () => Promise.resolve());
    document.getElementById('btn-reset').onclick = () => {
      if (!confirm('รีเซ็ต Mock TB ทั้งหมดกลับค่าเริ่มต้น?')) return;
      run('รีเซ็ต Mock TB แล้ว', () => api('/__mock/reset', {}));
    };

    document.getElementById('btn-online').onclick = () =>
      run(`ตั้ง ${selectedPond} เป็น Online`, () => api('/__mock/push', { id: selectedPond, active: true }));
    document.getElementById('btn-offline').onclick = () =>
      run(`ตั้ง ${selectedPond} เป็น Offline`, () => api('/__mock/push', { id: selectedPond, active: false }));

    document.querySelectorAll('[data-age]').forEach((el) => {
      el.onclick = () => {
        const ageSec = Number(el.dataset.age);
        run(`ตั้ง ageSec = ${ageSec}s`, () => api('/__mock/device', { id: selectedPond, ageSec }));
      };
    });
    document.querySelectorAll('[data-rpc]').forEach((el) => {
      el.onclick = () => {
        const mode = el.dataset.rpc;
        run(`ตั้ง RPC mode = ${mode}`, () => api('/__mock/rpc', { id: selectedPond, mode }));
      };
    });

    document.getElementById('preset-normal').onclick = () => run(`ตั้ง ${selectedPond} เป็นปกติ`, async () => {
      const dev = currentDev();
      await api('/__mock/push', {
        id: selectedPond,
        active: true,
        telemetry: {
          relay1_on: true, pump_is_running: true, pump_phase: 'ON', pump_countdown_sec: 760, pump_resume_sec: 0,
          flow_on: true, dry_run_state: 'monitor', dry_run_trips: 0, pump_power_w: 180,
          wash_running: false, wash_phase: 'OFF', wash_countdown_sec: 6300,
          cooling_mode_name: 'auto', cooling_on: true, cooling_fault_code: 'none', cooling_sensor_state: 'ok',
          cooling_duty_pct: 60, chiller_power_w: 620,
          pt100_temp_c: 26.4, water_ph: 7.6, pump_voltage_v: 228,
        },
      });
      if (dev && dev.alarms.some((a) => a.type === 'rule_65001' && !a.cleared)) {
        const nextAlarms = dev.alarms.map((a) =>
          a.type === 'rule_65001' && !a.cleared ? { ...a, cleared: true, clearTs: Date.now() } : a
        );
        await api('/__mock/device', { id: selectedPond, alarms: nextAlarms });
      }
    });

    document.getElementById('preset-locked').onclick = () => run(`จำลอง ${selectedPond} ปั๊มล็อก (Dry-run)`, async () => {
      const dev = currentDev();
      await api('/__mock/push', {
        id: selectedPond,
        telemetry: {
          relay1_on: false, pump_is_running: false, pump_phase: 'IDLE', pump_countdown_sec: 0,
          flow_on: false, dry_run_state: 'locked', dry_run_trips: 3, pump_power_w: 0,
        },
      });
      if (dev) {
        await api('/__mock/device', { id: selectedPond, alarms: ensureAlarm(dev, 'rule_65001', 'CRITICAL') });
      }
    });

    document.getElementById('preset-wash').onclick = () => run(`จำลอง ${selectedPond} กำลังล้างกรอง`, () =>
      api('/__mock/push', { id: selectedPond, telemetry: { wash_running: true, wash_phase: 'ON', wash_countdown_sec: 180 } })
    );

    document.getElementById('preset-chiller').onclick = () => run(`จำลอง ${selectedPond} ชิลเลอร์เสีย`, () =>
      api('/__mock/push', {
        id: selectedPond,
        telemetry: { cooling_sensor_state: 'fault', cooling_fault_code: 'read_failed', cooling_on: false, cooling_duty_pct: 0, chiller_power_w: 0 },
      })
    );

    document.getElementById('preset-voltage').onclick = () => run(`จำลอง ${selectedPond} แรงดันไฟต่ำ`, async () => {
      const dev = currentDev();
      await api('/__mock/push', { id: selectedPond, telemetry: { pump_voltage_v: 185 } });
      if (dev) {
        await api('/__mock/device', { id: selectedPond, alarms: ensureAlarm(dev, 'rule_3', 'WARNING') });
      }
    });

    document.querySelectorAll('[data-apply]').forEach((el) => {
      el.onclick = () => {
        const key = el.dataset.apply;
        const val = Number(SENSOR_INPUTS[key].value);
        if (!Number.isFinite(val)) return showToast('กรุณาใส่ตัวเลขที่ถูกต้อง', 'err');
        run(`ตั้ง ${key} = ${val}`, () => api('/__mock/push', { id: selectedPond, telemetry: { [key]: val } }));
      };
    });

    document.getElementById('alarm-temp').onclick = () => run('เพิ่ม Alarm น้ำร้อน (rule_2)', () =>
      api('/__mock/device', { id: selectedPond, alarms: ensureAlarm(currentDev(), 'rule_2', 'MAJOR') })
    );
    document.getElementById('alarm-ph').onclick = () => run('เพิ่ม Alarm pH ผิดช่วง (rule_1)', () =>
      api('/__mock/device', { id: selectedPond, alarms: ensureAlarm(currentDev(), 'rule_1', 'MAJOR') })
    );
    document.getElementById('alarm-dry').onclick = () => run('เพิ่ม Alarm Dry-run (rule_65001)', () =>
      api('/__mock/device', { id: selectedPond, alarms: ensureAlarm(currentDev(), 'rule_65001', 'CRITICAL') })
    );
    document.getElementById('alarm-clear').onclick = () => run('ล้าง Alarm ทั้งหมดแล้ว', () =>
      api('/__mock/device', { id: selectedPond, alarms: [] })
    );

    document.getElementById('sc-normal').onclick = () => run('เซิร์ฟเวอร์กลับเป็นปกติ', () => Promise.all([
      api('/__mock/scenario', { name: 'up' }),
      api('/__mock/scenario', { name: 'slow', ms: 0 }),
      api('/__mock/scenario', { name: 'http500', on: false }),
      api('/__mock/scenario', { name: 'html502', on: false }),
      api('/__mock/scenario', { name: 'refreshFails', status: null }),
    ]));
    document.getElementById('sc-down').onclick = () => run('จำลองเซิร์ฟเวอร์ล่ม (down)', () => api('/__mock/scenario', { name: 'down' }));
    document.getElementById('sc-slow').onclick = () => run('จำลองเซิร์ฟเวอร์ช้า 1.5s', () => api('/__mock/scenario', { name: 'slow', ms: 1500 }));
    document.getElementById('sc-500').onclick = () => run('จำลอง HTTP 500', () => api('/__mock/scenario', { name: 'http500', on: true }));
    document.getElementById('sc-502').onclick = () => run('จำลอง HTML 502', () => api('/__mock/scenario', { name: 'html502', on: true }));

    document.querySelectorAll('[data-acct]').forEach((el) => {
      el.onclick = () => { selectedAccount = el.dataset.acct; render(); };
    });
    document.querySelectorAll('[data-tg]').forEach((el) => {
      el.onclick = () => {
        const tgState = el.dataset.tg;
        run(`ตั้ง Telegram (${selectedAccount}) = ${tgState}`, () =>
          api('/__mock/notify', { email: selectedAccount, state: tgState })
        );
      };
    });
    document.getElementById('ob-done').onclick = () => run(`ตั้ง Onboarding (${selectedAccount}) = ผ่านแล้ว`, () =>
      api('/__mock/onboarding', { email: selectedAccount, onboardedAt: Date.now() })
    );
    document.getElementById('ob-reset').onclick = () => run(`ตั้ง Onboarding (${selectedAccount}) = ยังไม่ผ่าน`, () =>
      api('/__mock/onboarding', { email: selectedAccount, onboardedAt: null })
    );

    loadState().catch((err) => showToast('โหลดสถานะไม่สำเร็จ: ' + (err.message || err), 'err'));
  </script>
</body>
</html>
```

- [ ] **Step 4: Wire `GET /__mock` redirect and `GET /__mock/` handler in `frontend-app/e2e/mock-tb/server.mjs`**

1. Inside `control`, at the very top (line 679), add:
```js
    if (req.method === 'GET' && path === '/__mock/') {
      const html = readFileSync(new URL('./control-ui.html', import.meta.url), 'utf8')
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-length': Buffer.byteLength(html),
      })
      return res.end(html)
    }
```
2. Inside the `createServer` request handler (line 1833), right before `if (url.pathname.startsWith('/__mock/'))`, add:
```js
      if (req.method === 'GET' && url.pathname === '/__mock') {
        res.writeHead(302, { location: '/__mock/' })
        return res.end()
      }
```

- [ ] **Step 5: Run full mock test suite and restart live `dev:mock` preview**

Run (in `frontend-app/`):
- `node --test e2e/mock-tb/server.test.mjs`
- `npx vitest run src/test/devMockScript.test.ts src/test/mockSimulate.test.ts`
Expected: ALL PASS.

Then restart the `dev:mock` daemon (`manage_task` kill `task-988` → start `Set-Location frontend-app; npm run dev:mock` with `BypassSandbox: true`, `IsDaemon: true`) and probe `GET http://127.0.0.1:18080/__mock/` (`200 OK text/html`) and `GET http://127.0.0.1:18080/__mock/state` (`200 OK application/json`).

- [ ] **Step 6: Commit Task 2**

```bash
git add frontend-app/e2e/mock-tb/control-ui.html frontend-app/e2e/mock-tb/server.mjs frontend-app/e2e/mock-tb/server.test.mjs
git commit -m "feat(mock): serve standalone Thai control UI at GET /__mock/"
```

---

## Self-Review

- Spec coverage:
  - `GET /__mock` → `302 /__mock/`: Task 2
  - `GET /__mock/` serving `control-ui.html` (`no-store`): Task 2
  - `GET /__mock/state` snapshot (non-mutating): Task 1
  - Reversible `http500`/`html502`/`refreshFails` with backward compatibility: Task 1
  - `dev-mock.mjs` banner update keeping `/__mock/`: Task 1
  - All 8 UI sections + exact enum values + live WS push vs `device` endpoint: Task 2
  - Tests & restart `dev:mock`: Tasks 1 & 2
- Placeholder scan: none. Every code block is complete.
- Consistency: `UI_TELEMETRY_KEYS`, `UI_ACCOUNTS`, `/__mock/state` shape, alarm types (`rule_1`, `rule_2`, `rule_3`, `rule_65001`), and scenario payload keys match between Tasks 1 and 2.
