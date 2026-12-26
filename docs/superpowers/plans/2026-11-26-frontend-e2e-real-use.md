# Frontend real-use tests (e2e on a mock ThingsBoard) — design and plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Drive the real app in a real browser through every pass and fail path a person meets, and fix every place it hangs, lies or gets stuck.

**Why:** The user tried a wrong password and the button spun forever. The unit tests missed it because they did not render under StrictMode (fixed in 2e6799b). Unit tests mock the ThingsBoard client. These tests go through the real fetch, the real proxy and the real WebSocket, against a server that behaves like ThingsBoard.

**Architecture:**
- A small Node mock of ThingsBoard CE 4.3.1 (`frontend-app/e2e/mock-tb/`) serves the exact REST and WebSocket shapes the app uses.
- A control API on the mock lets a test pick a scenario: wrong password, locked account, server down, slow server, board offline, RPC timeout, stale values, dry-run lock, and so on.
- Playwright drives the Vite dev server, which proxies to the mock. It uses the installed Microsoft Edge (`channel: 'msedge'`), so no browser download is needed. The viewport is a phone, 375×812.

**Tech stack:**
- Node 24 with `node:http`.
- The `ws` package (dev dependency) for the WebSocket server.
- `@playwright/test` (dev dependency).

**Spec:** `docs/superpowers/specs/2026-11-24-frontend-app-design.md`. Plan 3a is `docs/superpowers/plans/2026-11-25-frontend-app-3a-login-pond.md`.

## Approaches considered

1. **Playwright with a mock ThingsBoard (chosen).** It is repeatable, covers fail paths that cannot be produced on demand on the real server, and stays in the repo as a regression suite.
2. **Clicking through by hand against the real ThingsBoard.** This is not allowed: Claude never types ThingsBoard passwords. It also cannot produce lockouts, 500s or timeouts on demand, and wrong passwords would count toward locking out the real account.
3. **More jsdom tests.** These would miss what a real browser does: the proxy, WebSocket framing, CSS covering the button, and focus.

## Global Constraints

- **Nothing in this plan talks to the real ThingsBoard.** The e2e config sets `FP_TB_URL=http://127.0.0.1:18080`. Never use 192.168.1.51.
- **Test accounts are test values** in `e2e/mock-tb/accounts.json`. Never use or ask for real passwords.
- **Ports:**
  - The mock listens on 127.0.0.1:18080.
  - The e2e Vite server runs on 5174 with `--strictPort`.
  - The user's own dev server stays on 5173. Do not stop it.
- **The mock copies what `src/tb/*.ts` actually sends and reads.** Read `src/tb/http.ts`, `auth.ts`, `queries.ts`, `rpc.ts`, `live.ts` and `client.ts`, plus `src/test/fakeTb.ts` and `src/test/snapshots.ts` for realistic board data, before writing it. Value shapes follow ThingsBoard:
  - Timeseries: `{key: [{ts, value: "string"}]}`.
  - Attributes: `[{key, value, lastUpdateTs}]`.
  - WebSocket frames: `{subscriptionId, data: {key: [[ts, "v"]]}}`.
- **App bugs are fixed TDD.**
  - First write a Vitest test in `src/` that fails for the same reason, and watch it fail.
  - Then fix the code and run the whole suite: `npm test` must pass 335 tests plus the new ones.
  - Then make the e2e spec pass.
  - Never weaken an e2e assertion to hide an app bug.
- **"Smooth" means all of these:**
  - After any failure, the button that started it is enabled again with its normal label within 2 s of the server's answer.
  - No spinner outlasts its request's timeout.
  - Every failure shows a Thai message that says what to do.
  - No uncaught page errors (`page.on('pageerror')`) in any spec.
- **Git:**
  - Commit per task with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - Never stage `firmware/.vscode/settings.json`, `docs/bench-test-alarms.md` or `.claude/`.
  - Never run `git stash`, `git reset` or `git checkout --`.
  - Never push.
- **Copy:** user-facing text stays Thai. Do not change existing wording unless a spec shows it misleads.

## Review Focus

1. A failure while the request is still open: a slow server or a dropped connection leaves a spinner or a disabled button forever.
2. A failure after success: the session expires while on the pond page, or the refresh fails. The app must go back to login once, cleanly, with no loop.
3. WebSocket drops and reconnects: values freeze while the screen still says they are live.
4. Double taps on pump and unlock buttons send two RPCs.
5. Errors that come back as 200 with an error body, or as non-JSON bodies such as an HTML 502 page from a proxy.

---

### Task 1: Mock ThingsBoard

**Files:**
- Create: `frontend-app/e2e/mock-tb/server.mjs` (exports `startMock({port}) → {close()}`; runs when called directly).
- Create: `frontend-app/e2e/mock-tb/accounts.json`.
- Create: `frontend-app/e2e/mock-tb/server.test.mjs` (`node --test`).
- Modify: `frontend-app/package.json` (devDependencies `ws` and `@playwright/test`; scripts `mock-tb` and `e2e`).

**Interfaces it produces:**
- **Accounts:**
  - `owner@e2e.test` / `e2e-owner-pass`: `TENANT_ADMIN`, `additionalInfo.fishpump_role: "owner"`.
  - `customer@e2e.test` / `e2e-customer-pass`: `CUSTOMER_USER`, with a customerId.
  - `locked@e2e.test`: any password gets 401 with the message "User account is locked due to security policy".
- **Devices:**
  - `pond-a` "บ่อหน้าบ้าน" (healthy).
  - `pond-b` "บ่อหลังบ้าน" (healthy).
  - Both are `type: "fishpump"` and belong to the customer. The tenant list returns both.
- **Auth:**
  - Login returns a JWT `header.payload.sig`. The payload is base64url JSON with `exp` (seconds), `sub` = email, and `scopes`.
  - The refresh token is opaque.
  - `/api/auth/token` rotates both tokens.
  - A request with an expired or unknown JWT gets 401.
- **Control API** (plain JSON, on the same port, under `/__mock/`):
  - `POST /__mock/reset`: restore all defaults.
  - `POST /__mock/scenario {name, ...opts}`, where `name` is one of:
    - `down`: every `/api` request gets its socket destroyed.
    - `slow {ms}`: every `/api` response is delayed by that many ms.
    - `http500`: `/api` (except `/__mock`) returns 500.
    - `html502`: returns 502 with an HTML body.
    - `jwtTtl {sec}`: new JWTs expire after that many seconds.
    - `refreshFails {status}`: `/api/auth/token` returns that status.
  - `POST /__mock/device {id, telemetry?, attributes?, active?, alarms?, ageSec?}`: merge a device's state. `ageSec` makes every ts that many seconds old.
  - `POST /__mock/push {id, telemetry}`: send a WebSocket update to subscribers of that device.
  - `POST /__mock/rpc {id, mode}`, where `mode` is one of:
    - `ok`: 200 `{ok:true}`.
    - `offline`: 409.
    - `timeout`: 408 after 1 s.
    - `hang`: never answer.
    - `error`: 500.
    - `{status, body}`: answer with that status and body.
  - `POST /__mock/rpcEffect {id, method, telemetry}`: after a successful RPC of that method, push that telemetry. This simulates the board, for example `pump.start` → `relay1_on:true`, `flow_on:true`.
  - `GET /__mock/calls`: every RPC received, as `[{id, method, params, at}]`.
  - `GET /__mock/logins`: login attempts, as `[{username, ok}]`. Passwords are not logged.

- [ ] **Step 1:** Write `server.test.mjs`. It starts the mock on a random port and asserts:
  - Login with good test credentials gives 200 with `token` and `refreshToken`.
  - A bad password gives 401 with `message`.
  - The locked account gives a 401 message matching `/locked/i`.
  - `/api/auth/user` with the JWT returns the user. Without it, 401.
  - `/api/tenant/devices?pageSize=100&page=0&type=fishpump` returns 2 devices.
  - Latest timeseries for `pond-a` include `pt100_temp_c`.
  - Scenario `http500` makes `/api/auth/user` return 500, and reset clears it.
  - A WebSocket `authCmd` plus subscribe gets a first data frame for the subscriptionId.
  - Run with `node --test e2e/mock-tb/` and watch it fail.
- [ ] **Step 2:** Implement `server.mjs` until the test passes. Check the exact query parameters and paths against `src/tb/queries.ts` and `src/tb/live.ts`, not against memory.
- [ ] **Step 3:** Smoke test: run `FP_TB_URL=http://127.0.0.1:18080 npx vite --port 5174 --strictPort` with the mock running. Then `curl http://localhost:5174/api/noauth/userPasswordPolicy` must return 200. Stop both.
- [ ] **Step 4:** Commit: `test(app): mock ThingsBoard for real-browser tests`.

### Task 2: Playwright setup and login specs

**Files:**
- Create: `frontend-app/playwright.config.ts`.
  - `testDir: 'e2e'`, `testMatch: '**/*.spec.ts'`.
  - `use: {channel: 'msedge', viewport: {width: 375, height: 812}, locale: 'th-TH', baseURL: 'http://localhost:5174'}`.
  - `workers: 1`, `retries: 0`.
  - `webServer` starts two things: the mock (`node e2e/mock-tb/server.mjs`, url `http://127.0.0.1:18080/__mock/health`) and Vite (`npx vite --port 5174 --strictPort` with env `FP_TB_URL=http://127.0.0.1:18080`, url `http://localhost:5174`).
- Create: `frontend-app/e2e/helpers.ts`.
  - `mock(request, path, body)`.
  - `resetMock()`.
  - `signIn(page, account)`.
  - `watchErrors(page)`: collects `pageerror` events, and the spec asserts the list is empty.
  - `expectSettled(button)`: the button is enabled, has its normal name and has no `aria-busy`, within 2 s.
- Create: `frontend-app/e2e/login.spec.ts`.
- Modify: `vitest.config` or `vite.config.ts` test `exclude` so Vitest ignores `e2e/**`.
- Modify: `tsconfig` if needed so `tsc -b` still passes.

Specs (each starts with `resetMock`):
- **L1** Correct owner login → pond page heading "ปลาปลอดภัย", and the URL is `/pond/pond-…`.
- **L2** Wrong password:
  - The banner says "อีเมลหรือรหัสผ่านไม่ถูกต้อง".
  - The button settles back to "เข้าสู่ระบบ".
  - The fields stay editable.
  - Fixing the password and submitting again signs in. This is the user's own bug.
- **L3** Wrong password three times in a row: each attempt shows the banner, and the button settles every time.
- **L4** Locked account → the locked banner, and the button settles.
- **L5** Scenario `down` → the banner "ติดต่อเซิร์ฟเวอร์ไม่ได้", and the button settles. Then reset, and the next submit signs in.
- **L6** Scenario `http500`, and then `html502` → the server banner, and the button settles.
- **L7** Scenario `slow {ms: 25000}` → the network banner after about 20 s (the app's timeout), and the button settles. Give this one test a timeout of 40 s.
- **L8** Empty fields and a bad email → field errors, no request sent (`/__mock/logins` is empty), and focus on the first bad field.
- **L9** Forgot password → the sent screen. Resend is blocked, and the countdown is visible.
- **L10** Signed in, then reload → still signed in, with no flash of the login page.
- **L11** Signed in, then sign out from the settings tab → login welcome. Then back → still the login page.
- **L12** `jwtTtl {sec: 65}`, then sign in and wait about 10 s on the pond page → the app refreshes silently and stays on the pond page.
- **L13** Signed in, then `refreshFails {status: 401}` and the JWT expires → back to login once, with no loop. Assert there are at most 2 `/api/auth/token` calls in the request log.
- **L14** Startup with scenario `down` and a stored session → the retry screen, not login. Reset, tap "ลองอีกครั้ง", and the pond page appears.

- [ ] **Step 1:** Write the config, helpers and specs. Run `npx playwright test e2e/login.spec.ts`.
- [ ] **Step 2:** Handle each failing spec.
  - If the spec itself is wrong, fix the spec.
  - If the app is wrong, do the TDD fix from the Global Constraints, then rerun.
  - Record every app bug found as `BUG: <what a person saw> — <root cause> — <test name>`.
- [ ] **Step 3:** All of these must pass: `npx playwright test e2e/login.spec.ts`, `npm test` and `npx tsc -b`.
- [ ] **Step 4:** Commit: `test(app): real-browser login tests on a mock ThingsBoard`.

### Task 3: Pond and pump specs

**Files:**
- Create: `frontend-app/e2e/pond.spec.ts`.
- Create: `frontend-app/e2e/pump.spec.ts`.

Specs (signed in as owner unless noted):
- **P1 Healthy pond:**
  - Shows the temperature and pH from the mock.
  - Shows "ปลาปลอดภัย".
  - Pushing a new `pt100_temp_c` over the WebSocket changes the number on screen within 3 s, with no reload.
- **P2 Stale values:** `ageSec: 200` → "ค่าเก่า ยังไม่รู้สถานะตอนนี้", and never "ปลาปลอดภัย".
- **P3 Board offline:** `active: false` → the offline card.
- **P4 Customer account:** sees only its own ponds. The switcher lists both, opening each changes the page, and the choice is remembered after reload.
- **P5 Pond list fails:** scenario `http500` before load → "โหลดรายการบ่อไม่สำเร็จ" and a retry button. Reset, tap retry, and the pond appears.
- **P6 Server drops while watching:** `down` → within 15 s the page shows it is not live (link down or stale wording), not "ปลาปลอดภัย" forever. Reset, and it comes back by itself within about 40 s through the WebSocket reconnect.
- **P7 Dry-run lock:** `dry_run_state: "locked"` plus the `rule_65001` alarm → the red danger card. Unlock:
  - With `rpc ok` and `rpcEffect` the state goes back to monitoring → success, and the card clears.
  - The RPC log shows exactly the methods the app should send, once each.
- **P8 Unlock, board offline:** `rpc offline` → a Thai message, the button settles, and there is no success claim.
- **P9 Pump start:**
  - With `rpc ok` and `rpcEffect pump.start` → relay on and flow on → the working screen shows success.
  - Double-tapping start sends one `pump.start` (check `/__mock/calls`).
- **P10 Pump start, RPC timeout:** the "board did not reply" message, the button settles, and nothing says the pump is running.
- **P11 Pump start, RPC hangs:** the app gives up by its own timeout (about 20 s) with a message. The button settles. Give this test a timeout of 45 s.
- **P12 Stop sheet:** open it, pick each choice, and confirm → one stop RPC with the chosen params. Cancel → no RPC.
- **P13 Cooling page:** opens, shows the mock's cooling values, and the back link returns to the pond.
- **P14 Every screen above:** no `pageerror`, and no horizontal scroll at 375 px (`document.documentElement.scrollWidth <= 375`).

- [ ] **Step 1:** Write the specs and run them.
- [ ] **Step 2:** Handle each failure as in Task 2 Step 2, recording each app bug as a `BUG:` line.
- [ ] **Step 3:** All of these must pass: `npx playwright test`, `npm test` and `npx tsc -b`.
- [ ] **Step 4:** Commit: `test(app): real-browser pond and pump tests`.

### Task 4: Docs

- [ ] Add a "Real-browser tests" section to `frontend-app/README.md`. It covers:
  - What the tests cover.
  - `npm run e2e`.
  - That they need Microsoft Edge.
  - That they never touch the real ThingsBoard.
- [ ] Commit: `docs(app): how to run the real-browser tests`.
