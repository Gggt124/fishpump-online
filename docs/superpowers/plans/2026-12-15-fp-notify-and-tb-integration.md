# Implementation Plan — `fp-notify` Service, ThingsBoard Integration & `192.168.1.51` Verification

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and test `notify/` (`fp-notify`, TypeScript + Node 24 + `node:sqlite`), update `thingsboard/` rule chains and RPC guards (direct block for shop rule IDs `1000–64999` + alarm event webhook to `fp-notify`), deploy both `fp-notify` and `frontend-app` onto `192.168.1.51` (`copter`), and verify every Phase 3–6 backend/ThingsBoard contract.

**Architecture:** `notify/` runs as a standalone TypeScript HTTP microservice backed by built-in `node:sqlite` (`DatabaseSync`) with pluggable Telegram (`poll`/`webhook`/`dryrun`) and SMTP (`smtp`/`dryrun`) transports inside Docker `node:24-alpine` on `tb_network`. `thingsboard/rule_chains/fishpump.json` blocks direct shop-range rule RPCs cleanly and posts alarm lifecycle events (`created` / `cleared` / `acked`) to `http://fp-notify:8787/events/alarm` with `X-FP-Secret` injected at deploy time by `tb_setup.py`.

**Tech Stack:** TypeScript 5.x, Node 24 (`node:http`, `node:sqlite`, `node:crypto`), Vitest, Docker Compose, Python 3.13 stdlib (`thingsboard/`).

**Constraints:**
- Stay on branch `feature/frontend-app-3a` (never merge to `main`).
- **NEVER** store passwords, `TG_BOT_TOKEN`, SMTP credentials, or `FP_NOTIFY_SECRET` in git — load strictly from env / host `.env` on `copter`.
- On Windows PowerShell, run `npm`, `npx`, `python`, `git commit`, `ssh`, `scp` with `BypassSandbox: true`.

---

## File Map

| Action | File | Responsibility |
| :--- | :--- | :--- |
| Create | `notify/package.json`, `notify/tsconfig.json`, `notify/vitest.config.ts` | Project config, scripts (`build`, `typecheck`, `test`, `start`), TS compilation |
| Create | `notify/.gitignore`, `notify/.env.example` | Ignore `node_modules`, `dist`, `data`, `.env`; document env vars cleanly |
| Create | `notify/src/types.ts`, `notify/src/config.ts` | Core domain types matching `frontend-app/src/notify/client.ts` & env config parsing |
| Create | `notify/src/db.ts`, `notify/src/db.test.ts` | `node:sqlite` schema (`telegram_links`, `link_codes`, `prefs`, `mutes`, `outbox`) + queries + retention cleanup |
| Create | `notify/src/tb.ts`, `notify/src/tb.test.ts` | ThingsBoard JWT auth cache (`<= 5 min`), device ACL check, service-account customer/staff recipient lookup, rule metadata check |
| Create | `notify/src/format.ts`, `notify/src/transport.ts`, `notify/src/outbox.ts`, `notify/src/telegram.ts` | Bangkok quiet hours, message templates, dedupe & backoff (`30s/2m/10m`), 403 `broken` email fallback, `poll`/`webhook`/`dryrun`, boot 1h critical catch-up |
| Create | `notify/src/outbox.test.ts`, `notify/src/telegram.test.ts` | Comprehensive unit tests for dedupe, quiet hours, 403 fallback, retries, `/start` linking |
| Create | `notify/src/server.ts`, `notify/src/index.ts`, `notify/src/server.test.ts` | HTTP endpoints (`/me/*`, `/ponds/:id/people`, `/events/alarm`, `/tg/webhook`, `/health`) + graceful shutdown |
| Create | `notify/Dockerfile`, `notify/docker-compose.yml` | Multi-stage `node:24-alpine` container (`fp-notify:8787`, `tb_network`, persistent volume) |
| Modify | `thingsboard/rpc_policy.json`, `thingsboard/rpc_policy.py`, `thingsboard/test_rpc_policy.py` | Add `shop_rule_methods` + `1000..64999` range guard (`is_dangerous`) |
| Modify | `frontend-app/src/domain/permissions.ts`, `frontend-app/src/domain/permissions.test.ts` | Sync `isDangerous` / `canSendDirect` with `shop_rule_methods` ID range `1000..64999` |
| Modify | `thingsboard/rule_chains/fishpump.json`, `thingsboard/tb_setup.py`, `thingsboard/test_rule_chains.py` | Block shop-range rules on direct RPC, post alarm lifecycle + `ALARM_ACK` to `fp-notify`, inject `X-FP-Secret` / URL cleanly in `tb_setup.py` |
| Modify | `thingsboard/rpc_guard_test.py` | Add G2e/G3b cases verifying `alarms.rules.set/delete` ID `1000` dropped direct & allowed via shop path |
| Create | `thingsboard/verify_contracts.py` | Live ThingsBoard CE 4.3.1 verification script for backlog Phase 3–6 contracts (`shop_ack`, `CUSTOMER_USER` `phone`, `shop_info`, `tech`, `rule_meta`, `onboarded_at`, `audit logs`, `/notify/events/alarm`) |
| Modify | `docs/backlog/after-frontend.md` | Mark completed server integration / CE 4.3.1 contract verification items and note findings |

---

### Task 1: `notify/` Project Setup & SQLite Persistence (`db.ts`)

**Files:**
- Create: `notify/package.json`, `notify/tsconfig.json`, `notify/vitest.config.ts`, `notify/.gitignore`, `notify/.env.example`
- Create: `notify/src/types.ts`, `notify/src/config.ts`, `notify/src/db.ts`, `notify/src/db.test.ts`

- [ ] **Step 1: Scaffold `notify/` package configuration**

Write:
- `notify/package.json` (`"type": "module"`, scripts `build: "tsc"`, `typecheck: "tsc --noEmit"`, `test: "vitest run"`, `start: "node dist/index.js"`, devDependencies: `typescript`, `@types/node`, `vitest`)
- `notify/tsconfig.json` (`target: "ES2023"`, `module: "NodeNext"`, `moduleResolution: "NodeNext"`, `strict: true`, `outDir: "dist"`, `rootDir: "src"`)
- `notify/vitest.config.ts` (`environment: 'node'`, include `src/**/*.test.ts`)
- `notify/.gitignore` (`node_modules`, `dist`, `data`, `.env`)
- `notify/.env.example` documenting `PORT`, `DB_PATH`, `TB_URL`, `FP_SERVICE_USER`, `FP_SERVICE_PASSWORD`, `FP_NOTIFY_SECRET`, `APP_PUBLIC_URL`, `TG_BOT_TOKEN`, `TG_BOT_USERNAME`, `TG_MODE`, `TG_WEBHOOK_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

Install `devDependencies` via `Set-Location notify; npm install`.

- [ ] **Step 2: Write `notify/src/types.ts` and `notify/src/config.ts`**

Match exact field names expected by [`frontend-app/src/notify/client.ts`](../../../frontend-app/src/notify/client.ts):
- `TelegramState = 'none' | 'linked' | 'broken'`
- `NotifyMe`, `NotifyPrefsPatch`, `TelegramStatus`, `NotifyMute`, `NotifyPerson`
- `AlarmEventPayload` (`device`, `device_name`, `alarm_id`, `rule_id`, `severity`, `status`, `title`, `value`, `ack_by`, `ts`)
- `loadConfig(env)`: reads `process.env` with safe defaults (`PORT=8787`, `DB_PATH=./data/notify.db`, `TB_URL=http://localhost:8080`, `TG_MODE` auto-derived `'dryrun'` when `TG_BOT_TOKEN` empty).

- [ ] **Step 3: Write failing tests in `notify/src/db.test.ts`, then implement `notify/src/db.ts`**

TDD test coverage in `notify/src/db.test.ts` (using `:memory:` `DatabaseSync`):
1. Schema creates all 5 tables cleanly and sets `WAL` + foreign-key/busy-timeout pragmas on file DBs.
2. `getOrCreatePrefs` / `savePrefs` defaults `{ warning: true, info: false, quiet: { on: false, from: '22:00', to: '07:00' } }` and persists updates.
3. `createLinkCode` / `consumeLinkCode` generates 16-char alphanumeric code (`expiresAt = now + 10m`), rejects expired or already-used codes cleanly, sets `telegram_links` to `linked`, and supports `markTelegramBroken` / `unlinkTelegram`.
4. `listMutes` / `setMute` / `removeMute` toggles `(user_id, device_id, rule_id)` idempotently.
5. `enqueueOutbox` enforces `dedupe_key` (`(alarm_id, status, user_id, channel)`) ignoring duplicates, supports retry backoff timestamps, `listDueOutbox`, `markOutboxSent`, `markOutboxFailed`, and `findCreatedTelegramReceipts(alarm_id)` for `cleared` & `acked` updates.
6. `cleanupOldRecords(now)` deletes expired `link_codes` and `outbox` rows older than 90 days.

Run `Set-Location notify; npm test` -> verify RED then implement `db.ts` -> verify GREEN.

- [ ] **Step 4: Commit Task 1**

Run: `git add notify; git commit -m "feat(notify): scaffold service config, types, and node:sqlite persistence"`

---

### Task 2: ThingsBoard Auth Cache & Directory Client (`notify/src/tb.ts`)

**Files:**
- Create: `notify/src/tb.ts`, `notify/src/tb.test.ts`

- [ ] **Step 1: Write failing unit tests in `notify/src/tb.test.ts`**

Cover with mocked `fetch`:
1. `verifyUser(jwt)` calls `GET ${TB_URL}/api/auth/user` with `X-Authorization: Bearer <jwt>`, caches user profile for `min(5m, exp - now)`, maps `authority` + `additionalInfo.fishpump_role` -> `'owner' | 'technician' | 'customer' | 'family'`, and rejects invalid/401 JWTs.
2. `canAccessDevice(jwt, deviceId)` calls `GET ${TB_URL}/api/device/${deviceId}` with caller's JWT (returns `true` on `200`, `false` on `403`/`404`).
3. `listPondPeople(deviceId)` logs in service account (`POST /api/auth/login`), caches token (re-logging in once on `401`), fetches device `customerId`, lists `/api/customer/${cid}/users` + `/api/tenant/users` (`TENANT_ADMIN` staff), and returns clean recipient records (`id`, `name`, `email`, `phone`, `role`).
4. `isRuleCriticalOrRange(deviceId, ruleId)` fetches `CLIENT_SCOPE` `alarm_rules` for `deviceId` (or `active` alarm severity) and detects critical/range rules accurately.
5. `recentUnackedCriticalAlarms(sinceMs)` fetches tenant active critical unacked alarms for startup catch-up.

- [ ] **Step 2: Run Vitest (expect FAIL), then implement `notify/src/tb.ts` and verify PASS**

Run: `Set-Location notify; npx vitest run src/tb.test.ts`
Expected: All `tb.test.ts` tests pass cleanly.

- [ ] **Step 3: Commit Task 2**

Run: `git add notify/src/tb.ts notify/src/tb.test.ts; git commit -m "feat(notify): add ThingsBoard JWT cache, ACL checks, and recipient resolver"`

---

### Task 3: Notification Formatter, Outbox Worker, Telegram & Dry-Run Transports

**Files:**
- Create: `notify/src/format.ts`, `notify/src/transport.ts`, `notify/src/outbox.ts`, `notify/src/telegram.ts`
- Create: `notify/src/outbox.test.ts`, `notify/src/telegram.test.ts`

- [ ] **Step 1: Implement Bangkok quiet-hours check & Thai notification formatting (`notify/src/format.ts`)**

- `inQuietHours(nowMs, quiet)`: evaluates `Asia/Bangkok` (`Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false })`), handling overnight ranges like `22:00` -> `07:00` as well as same-day ranges.
- `formatTelegramText(event)` & `formatTelegramReplyMarkup(event, appPublicUrl, customerPhone)`: Thai message with `[CRITICAL]`/`[WARNING]`/`[INFO]` tone, pond name, rule title, value, timestamp (`Asia/Bangkok`), `"เปิดบ่อในแอป"` (`${APP_PUBLIC_URL}/alerts/${alarm_id}`), and `"โทรหาลูกค้า"` when recipient is shop staff and customer phone exists (zero secrets like Wi-Fi passwords/tokens).
- `formatAckedText(originalText, ackBy)` for `editMessageText`.

- [ ] **Step 2: Write failing tests in `notify/src/outbox.test.ts` & `notify/src/telegram.test.ts`**

Verify:
1. Recipient selection on `created`: `critical` ignores mutes & quiet hours (`silent = false`); `warning`/`info` respect per-user `levels`, per-rule `mutes`, and `quiet` (`disable_notification = true` for silent Telegram); email sent when `critical`, unlinked, or `telegram.state === 'broken'`.
2. Dedupe ignores repeated `POST /events/alarm` with same `(alarm_id, status)`.
3. Delivery failure schedules retry backoff `[30_000, 120_000, 600_000]` and stops after 3 retries.
4. Telegram `403` sets `telegram.state = 'broken'`, cancels retry, and immediately enqueues `email` fallback to the user.
5. `cleared` sends Telegram only to recipients recorded as receiving `created` for that `alarm_id`.
6. `acked` edits prior Telegram message (`editMessageText`) with `"รับทราบแล้วโดย ..."` instead of sending a new message.
7. Telegram `/start <code>` handling (via webhook secret or `getUpdates` poller) validates code once, binds `chat_id` & `username`, replies in chat (`"เชื่อมแล้ว"`), and rejects invalid/expired codes.
8. Dry-run mode succeeds without `TG_BOT_TOKEN`/`SMTP_HOST`, increments `dryRunCount`, and stores formatted message logs.

- [ ] **Step 3: Implement `transport.ts`, `outbox.ts`, and `telegram.ts`; run Vitest to GREEN**

Run: `Set-Location notify; npm test`
Expected: All `notify/` tests pass (`db`, `tb`, `outbox`, `telegram`).

- [ ] **Step 4: Commit Task 3**

Run: `git add notify/src; git commit -m "feat(notify): implement outbox retry engine, quiet hours, Telegram/email and dry-run transports"`

---

### Task 4: HTTP Server, Entrypoint & Docker Packaging (`notify/`)

**Files:**
- Create: `notify/src/server.ts`, `notify/src/index.ts`, `notify/src/server.test.ts`
- Create: `notify/Dockerfile`, `notify/docker-compose.yml`

- [ ] **Step 1: Write HTTP integration tests in `notify/src/server.test.ts`**

Test every route over HTTP (`createNotifyServer` on ephemeral port `:0`):
- Rejects missing/invalid Bearer JWT (`401`), wrong `X-FP-Secret` (`403`), wrong `X-Telegram-Bot-Api-Secret-Token` (`403`), non-JSON (`400`)
- Full round-trip: `GET /me/notify`, `PUT /me/notify` (warning/info/quiet; ignores `critical: false`), `POST /me/telegram/link`, `GET /me/telegram`, `POST /me/telegram/test`, `DELETE /me/telegram`, `GET /me/mutes`, `PUT /me/mutes/:dev/:rule` (`400 cannot_mute_critical_or_range` & `204`), `DELETE /me/mutes/:dev/:rule`, `GET /ponds/:dev/people` (returns id/name/role/telegram, never email/phone), `POST /events/alarm`, `POST /tg/webhook`, `GET /health`
- Returns `403` when user lacks ThingsBoard access to `:deviceId`.

- [ ] **Step 2: Implement `notify/src/server.ts`, `notify/src/index.ts`, `notify/Dockerfile`, `notify/docker-compose.yml`**

- `Dockerfile`: `FROM node:24-alpine` multi-stage build (`npm ci`, `npm run build`, prune devDependencies, `USER node`, `EXPOSE 8787`, `CMD ["node", "dist/index.js"]`).
- `docker-compose.yml`: service `fp-notify`, `container_name: fp-notify`, `restart: unless-stopped`, `env_file: .env`, volume `fp-notify-data:/app/data`, external network `tb_network`.

- [ ] **Step 3: Run `npm run typecheck; npm test; npm run build` inside `notify/`**

Run: `Set-Location notify; npm run typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm run build`
Expected: Zero TS errors, all tests pass, `dist/` builds cleanly.

- [ ] **Step 4: Commit Task 4**

Run: `git add notify; git commit -m "feat(notify): add HTTP server, lifecycle runner, and Docker packaging"`

---

### Task 5: ThingsBoard Rule Chains, RPC Guard & Contract Script (`thingsboard/` + `frontend-app`)

**Files:**
- Modify: `thingsboard/rpc_policy.json`, `thingsboard/rpc_policy.py`, `thingsboard/test_rpc_policy.py`
- Modify: `frontend-app/src/domain/permissions.ts`, `frontend-app/src/domain/permissions.test.ts`
- Modify: `thingsboard/rule_chains/fishpump.json`, `thingsboard/tb_setup.py`, `thingsboard/test_rule_chains.py`
- Modify: `thingsboard/rpc_guard_test.py`
- Create: `thingsboard/verify_contracts.py`

- [ ] **Step 1: Extend `rpc_policy.json`, `rpc_policy.py`, and `permissions.ts` for shop-range rule IDs (`1000–64999`)**

1. Add `"shop_rule_methods": ["alarms.rules.set", "alarms.rules.delete"]`, `"shop_rule_min_id": 1000`, `"shop_rule_max_id": 64999` to `thingsboard/rpc_policy.json`.
2. Update `is_dangerous(method, params, policy)` in `thingsboard/rpc_policy.py`: for `method in policy["shop_rule_methods"]`, parse `params` (string or dict); fail closed (`True`) if unreadable JSON or non-dict, return `True` when `id` is an integer/numeric string in `[shop_rule_min_id, shop_rule_max_id]`, `False` when omitted/null/`< 1000` (customer/range rules).
3. Update `isDangerous(method, params)` in `frontend-app/src/domain/permissions.ts` with matching check so `canSendDirect('alarms.rules.set', { id: 1000 }) === false` while `canSendDirect('alarms.rules.set', {}) === true`.
4. Add unit tests in `thingsboard/test_rpc_policy.py` and `frontend-app/src/domain/permissions.test.ts`.

- [ ] **Step 2: Update `thingsboard/rule_chains/fishpump.json`, `tb_setup.py`, `test_rule_chains.py`, and `rpc_guard_test.py`**

1. Update `"Direct RPC allowed?"` in `fishpump.json` to block `alarms.rules.set` & `alarms.rules.delete` when `id` is in `1000..64999` (or unparseable `params`), unless `metadata.fp_bench_allow_direct == "true"`.
2. Add alarm webhook nodes in `fishpump.json`:
   - Route `Create Alarm *` (`Created`, `Updated`), `Clear Alarm` (`Cleared`), and `Message Type Switch` (`ALARM_ACK`) -> `"Build notify event"` (`TbTransformMsgNode`) -> `"Post to fp-notify"` (`TbRestApiCallNode`, `POST http://fp-notify:8787/events/alarm`, header `X-FP-Secret: __FP_NOTIFY_SECRET__`).
3. Update `tb_setup.py` to support `--notify-url` (default `http://fp-notify:8787/events/alarm`) and `--notify-secret` / `FP_NOTIFY_SECRET` env, substituting placeholders cleanly in memory before uploading rule chain metadata (warning loudly if secret is empty on live run).
4. Add structural offline assertions to `thingsboard/test_rule_chains.py` verifying shop-rule ID checks in TBEL and alarm/ack webhook routing + clean `tb_setup.preflight()`.
5. Add G2e/G3b cases to `thingsboard/rpc_guard_test.py`:
   - Direct `alarms.rules.set` with `{"id": 1000, ...}` and `alarms.rules.delete` with `{"id": 1000}` are dropped.
   - Direct `alarms.rules.set` with `{"id": 150, ...}` or `{}` reaches the board.
   - Shop path `apply_request` for `alarms.rules.set` `id: 1000` reaches the board.

- [ ] **Step 3: Create `thingsboard/verify_contracts.py` for live CE 4.3.1 backlog checks**

Write clean standalone Python verification script testing live ThingsBoard CE 4.3.1 contracts (cleaning up temporary test alarms/users/attributes safely or operating on a dedicated ephemeral test device/customer):
- `POST /api/alarm` writing `details.shop_ack` without mutating `acknowledged`/`cleared`
- `CUSTOMER_USER` calling `POST /api/user` (`phone`) + reading Customer `SERVER_SCOPE` `shop_info` + writing Device `SERVER_SCOPE` `rule_meta`
- `TENANT_ADMIN` writing Device `SERVER_SCOPE` `tech` and Customer `SERVER_SCOPE` `shop_info`
- `PUT /api/user/settings` preserving `fishpump.onboarded_at`
- `GET /api/audit/logs/entity/DEVICE/{id}` verification
- Full MQTT alarm event -> `fishpump` rule chain -> `fp-notify` `/events/alarm` delivery -> verified in `/health` / outbox!

- [ ] **Step 4: Run all offline Python & Frontend tests**

Run:
1. `python -m unittest discover -s thingsboard -p "test_*.py"; python thingsboard/tb_setup.py --check; python thingsboard/rpc_guard_test.py --selftest`
2. `Set-Location frontend-app; npx vitest run src/domain/permissions.test.ts`

Expected: All tests PASS cleanly.

- [ ] **Step 5: Commit Task 5**

Run: `git add thingsboard frontend-app/src/domain/permissions.ts frontend-app/src/domain/permissions.test.ts; git commit -m "feat(thingsboard): enforce shop rule range guard and forward alarm events to fp-notify"`

---

### Task 6: Deploy & Live Verification on `192.168.1.51` (`copter`)

**Note on Credentials (Mandatory):** Ask the user for / load via local env only (`TB_USER`, `TB_PASSWORD`, `TB_CUSTOMER_USER`, `TB_CUSTOMER_PASSWORD`, `FP_SERVICE_USER`, `FP_SERVICE_PASSWORD`, `FP_NOTIFY_SECRET`) — NEVER guess or persist secrets in the repo.

- [ ] **Step 1: Deploy `fp-notify` & updated `frontend-app` onto `copter` (`192.168.1.51`)**

- Ensure `~/infra/fp-notify` on `copter` has `.env` (strict `chmod 600`) with `TB_URL=http://tb-node:8080`, `FP_SERVICE_USER`, `FP_SERVICE_PASSWORD`, `FP_NOTIFY_SECRET`, `APP_PUBLIC_URL=http://192.168.1.51`, `TG_MODE=dryrun`.
- Copy `notify/` to `copter:~/infra/fp-notify/` and run `docker compose up -d --build`.
- Verify `docker exec fishpump-app wget -qO- http://fp-notify:8787/health` returns `{"ok":true,...}`.
- Deploy `frontend-app` via `bash deploy/deploy.sh` (`frontend-app/dist` + updated `nginx.conf` with `location /notify/`) and verify `curl -s http://192.168.1.51/notify/health` returns `200 OK`!

- [ ] **Step 2: Configure ThingsBoard & run live bench scripts against `192.168.1.51`**

Run (with `FP_NOTIFY_SECRET`, `TB_USER`, `TB_PASSWORD` in env):
- `python thingsboard/tb_setup.py --user $TB_USER`
- `python thingsboard/tb_event_test.py --user $TB_USER`
- `python thingsboard/rpc_guard_test.py --user $TB_USER --customer-user ...`
- `python thingsboard/verify_contracts.py --user $TB_USER --notify-url http://192.168.1.51/notify`

- [ ] **Step 3: Inspect board (`192.168.1.43`) / customer web UI on `http://192.168.1.51` & update `docs/backlog/after-frontend.md`**

Record exact live test results (PASS/FAIL, findings on `CUSTOMER_USER` `POST /api/user` phone & `rule_meta` writes, rule chain `ALARM_ACK` verification) in `docs/backlog/after-frontend.md` and commit docs update cleanly on `feature/frontend-app-3a`.
