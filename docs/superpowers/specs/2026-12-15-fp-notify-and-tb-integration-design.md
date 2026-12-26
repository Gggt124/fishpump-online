# Design Spec — `fp-notify` Service, ThingsBoard Integration & LAN Verification (`192.168.1.51`)

**Date:** 2026-12-15  
**Status:** Draft for user review  
**References:**
- [`2026-12-10-f-system-design.md`](2026-12-10-f-system-design.md) (§6–§12)
- [`docs/backlog/after-frontend.md`](../../backlog/after-frontend.md) (Phase 3 Part 2, Phase 4, Phase 5, Phase 6 LAN checks)
- [`frontend-app/src/notify/client.ts`](../../../frontend-app/src/notify/client.ts)
- [`thingsboard/README.md`](../../../thingsboard/README.md)

---

## 1. Goal & Scope

Implement the server-side integration and LAN deployment needed to connect the completed F frontend (`frontend-app` on `feature/frontend-app-3a`) with live ThingsBoard CE 4.3.1 on `192.168.1.51` (`copter`):

1. **Create `notify/` (`fp-notify`, TypeScript + Node 24 + `node:sqlite`)** implementing the complete REST API, SQLite persistence, retry/outbox engine, Telegram Bot transport (`getUpdates` + webhook), email transport, and **Dry-run transport mode** when `TG_BOT_TOKEN` / `SMTP_HOST` are unset.
2. **Update `thingsboard/` rule chains, RPC policy, setup script, and tests** to forward alarm events (`created` / `cleared` / `acked`) to `fp-notify` with `X-FP-Secret`, enforce direct-RPC blocking for shop-range rules (`1000–64999`), and keep secrets out of git.
3. **Deploy to `192.168.1.51` (`copter` via Docker on `tb_network`) and verify** live ThingsBoard CE 4.3.1 contracts, rule chains, `/notify/` nginx proxy, WebSocket/PWA web app, and board connectivity (`192.168.1.43` if provisioned on `192.168.1.51`).

### Out of Scope (Remains in `docs/backlog/after-frontend.md`)
- Physical sensor bench tests (`bench-test-pending.md` Part B) and real Telegram/SMTP delivery until `TG_BOT_TOKEN` & SMTP credentials are supplied in `.env`
- Buzzer / Chiller guard firmware changes, VPS TLS/domain setup, NVS/Flash encryption, and merging `feature/frontend-app-3a` to `main`

---

## 2. `notify/` (`fp-notify`) Architecture

### 2.1 Runtime & Packaging
- **Stack:** TypeScript on Node 24 (`node:http`, built-in `node:sqlite` `DatabaseSync`, `node:crypto`) — zero native C++ addon compilation on Alpine or Windows.
- **Container:** `notify/Dockerfile` (`node:24-alpine`, multi-stage `tsc` build), `notify/docker-compose.yml` attaching to external Docker network `tb_network` with container name `fp-notify`, port `8787`, and persistent SQLite volume (`/app/data/notify.db`).
- **Config (`.env.example` / env vars):**
  - `PORT=8787`
  - `DB_PATH=/app/data/notify.db`
  - `TB_URL=http://tb-node:8080`
  - `FP_SERVICE_USER` / `FP_SERVICE_PASSWORD` (ThingsBoard tenant-level service account used solely to list customer users & device assignees; never stored in git)
  - `FP_NOTIFY_SECRET` (shared secret verified on `POST /events/alarm`)
  - `APP_PUBLIC_URL=http://192.168.1.51` (used in notification deep links `/alerts/{alarm_id}`)
  - `TG_BOT_TOKEN` (optional — when blank, Telegram transport runs in Dry-run mode)
  - `TG_BOT_USERNAME` (e.g., `fishpump_notify_bot` fallback in Dry-run link preview)
  - `TG_MODE=poll|webhook|dryrun` (defaults to `dryrun` if `TG_BOT_TOKEN` empty, `poll` if token present without `TG_WEBHOOK_SECRET`)
  - `TG_WEBHOOK_SECRET` (required in webhook mode on `POST /tg/webhook`)
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (optional — when `SMTP_HOST` is blank, email transport runs in Dry-run mode)

### 2.2 ThingsBoard Auth & Directory Integration
- Every user request authenticates Bearer JWT via `GET ${TB_URL}/api/auth/user` (cached up to 5 min or JWT `exp`, whichever is shorter).
- Access to `/me/mutes/:deviceId/:ruleId` and `/ponds/:deviceId/people` verifies device visibility by forwarding the caller's own JWT to `GET ${TB_URL}/api/device/${deviceId}`.
- `/ponds/:deviceId/people` and alarm recipient resolution use the ThingsBoard service account (`FP_SERVICE_USER` / `FP_SERVICE_PASSWORD`, auto-refreshed on 401) to read the device's `customerId`, all users belonging to that Customer, and tenant staff users (`TENANT_ADMIN`), returning strictly `{ id, name, role, telegram }` (never emails/phones on `/people`).

### 2.3 HTTP Routes (Exact Frontend Contract)
Matches [`frontend-app/src/notify/client.ts`](../../../frontend-app/src/notify/client.ts) and §6.3:
- `GET /me/notify` -> `{ telegram: { state, username }, email, levels: { warning, info }, quiet: { on, from, to } }`
- `PUT /me/notify` -> validates boolean `levels.warning`/`info` (ignores `critical`) and `HH:MM` `quiet.from`/`to`; returns updated `NotifyMe`
- `POST /me/telegram/link` -> generates 16-char random code (`expiresAt = now + 10m`, single-use), returns `{ url: "https://t.me/<bot>?start=<code>", expiresAt }`
- `GET /me/telegram` -> `{ state: "none" | "linked" | "broken", username }`
- `POST /me/telegram/test` -> returns `{ ok: true }` or `{ ok: false, error: "not_linked" | "blocked" }`; in Dry-run mode records a test message if linked (plus allows `/me/telegram/dryrun-confirm` or `POST /tg/webhook` / internal helper only when `TG_MODE=dryrun` or via CLI/test)
- `DELETE /me/telegram` -> unlinks Telegram (`state = "none"`)
- `GET /me/mutes` -> `[{ deviceId, ruleId }]`
- `PUT /me/mutes/:deviceId/:ruleId` -> rejects critical or range (`outside`) rules with `400 { error: "cannot_mute_critical_or_range" }` by inspecting device `alarm_rules` attribute (`204` on success)
- `DELETE /me/mutes/:deviceId/:ruleId` -> unmutes rule (`204`)
- `GET /ponds/:deviceId/people` -> `[{ id, name, role, telegram }]`
- `POST /events/alarm` (`X-FP-Secret`) -> enqueues deliveries for `created` / `cleared` / `acked`
- `POST /tg/webhook` (`X-Telegram-Bot-Api-Secret-Token`) -> processes `/start <code>` linking
- `GET /health` -> `{ ok: true, mode, queuePending, dryRunCount, lastDeliveryAt }`

### 2.4 SQLite Schema & Delivery Engine
- **Tables (`data/notify.db`):**
  1. `telegram_links(user_id TEXT PK, chat_id TEXT, username TEXT, state TEXT, linked_at INTEGER, broken_at INTEGER)`
  2. `link_codes(code TEXT PK, user_id TEXT, expires_at INTEGER, used_at INTEGER)`
  3. `prefs(user_id TEXT PK, warning INTEGER, info INTEGER, quiet_on INTEGER, quiet_from TEXT, quiet_to TEXT, updated_at INTEGER)`
  4. `mutes(user_id TEXT, device_id TEXT, rule_id INTEGER, PRIMARY KEY(user_id, device_id, rule_id))`
  5. `outbox(id INTEGER PK AUTOINCREMENT, dedupe_key TEXT UNIQUE, alarm_id TEXT, device_id TEXT, rule_id INTEGER, user_id TEXT, channel TEXT, status TEXT, severity TEXT, payload TEXT, tries INTEGER, next_at INTEGER, sent_at INTEGER, tg_message_id TEXT, error TEXT)`
- **Delivery & Filtering Rules:**
  - Timezone fixed to `Asia/Bangkok` (`UTC+7`) for quiet hours comparisons (`quiet.from` / `quiet.to`).
  - Dedupe key `(alarm_id, status, user_id, channel)` ignores duplicate deliveries from rule chain retries.
  - Backoff schedule on failure: `30s`, `2m`, `10m`, then stop (`error` stored).
  - HTTP `403` from Telegram marks link `broken`, aborts retries for that row, and immediately queues email fallback to that user.
  - `created` CRITICAL bypasses quiet hours & mutes (`disabled_notification = false`); `cleared` sends Telegram only to recipients who received `created`; `acked` edits existing Telegram message via `editMessageText` (`รับทราบแล้วโดย ...`).
  - In **Dry-run** mode (no `TG_BOT_TOKEN` / `SMTP_HOST`), deliveries mark `sent_at` with prefix `[dryrun]` logged concisely to stdout + `dryrun_log` visibility in `/health` / unit tests, exercising the exact recipient selection, quiet-hour, mute, dedupe, and formatting pipeline.
  - **Housekeeping & Boot Recovery:** Prune expired `link_codes` hourly, `outbox` older than 90 days daily; on startup, query ThingsBoard active `CRITICAL` unacknowledged alarms from the last 1 hour and enqueue missing deliveries.

---

## 3. ThingsBoard Rule Chains & RPC Policy (`thingsboard/`)

### 3.1 Shop Rule ID Guard (`1000..64999`)
- Extend `thingsboard/rpc_policy.json` with:
  - `"shop_rule_methods": ["alarms.rules.set", "alarms.rules.delete"]`
  - `"shop_rule_min_id": 1000`, `"shop_rule_max_id": 64999`
- Mirror logic in:
  1. `thingsboard/rpc_policy.py` (`is_dangerous(method, params)`) + `thingsboard/test_rpc_policy.py`
  2. `thingsboard/rule_chains/fishpump.json` node `"Direct RPC allowed?"`: when `method` is in `shop_rule_methods` (and `fp_bench_allow_direct != "true"`), inspect `msg.params` (handling both JSON string and object; fail-closed `false` on unparseable params) and return `false` if numeric `id` is in `[1000, 64999]`; missing/null `id` or `id < 1000` (customer/range rules) returns `true`.
  3. `frontend-app/src/domain/permissions.ts` (`isDangerous` keeps `policy` alignment cleanly so `canSendDirect` refuses customer-direct shop rule IDs `1000..64999` too while allowing `id < 1000` or omitted `id`).

### 3.2 Alarm Lifecycle -> `fp-notify` (`rule_chains/fishpump.json`)
- Route alarm creation (`Create Alarm CRITICAL` / `WARNING` / `INDETERMINATE` via `Created`, `Updated`), clearing (`Clear Alarm` via `Cleared`), and acknowledgment (`Message Type Switch` via `ALARM_ACK`) through a transform node (`"Build notify event"`) building `{ device, device_name, alarm_id, rule_id, severity, status: "created"|"cleared"|"acked", title, value, ack_by, ts }` into `TbRestApiCallNode` (`"Post to fp-notify"`, `POST http://fp-notify:8787/events/alarm` with header `X-FP-Secret`).
- **Secret Hygiene:** `fishpump.json` stores a harmless placeholder header `X-FP-Secret: "__FP_NOTIFY_SECRET__"`. `thingsboard/tb_setup.py` reads `FP_NOTIFY_SECRET` (or `--notify-secret`) and optional `--notify-url` from env/args and substitutes them in-memory right before uploading `fishpump` rule chain metadata to ThingsBoard.
- Verify exact `ALARM_ACK` routing behavior on live ThingsBoard CE 4.3.1 (`192.168.1.51`) during bench testing (confirming whether device profile rule chain receives `ALARM_ACK` directly or needs root-chain forwarding).

---

## 4. Live Verification & Deployment Plan (`192.168.1.51`)

1. **Deploy onto `copter` (`192.168.1.51`):**
   - Deploy `notify/` to `~/infra/fp-notify/` on `copter` (`docker compose up -d` joining external `tb_network`, host-local `.env` filled by user or interactive session env without committing secrets).
   - Run updated `frontend-app/deploy/deploy.sh` to update `fishpump-app` on `copter` with the Phase 6 production bundle (`< 250 KB` gzip) and nginx `/notify/` proxy (`fp-notify:8787`).
2. **ThingsBoard Setup & Automated Live Bench Scripts:**
   - Run `python thingsboard/tb_setup.py` (with `FP_NOTIFY_SECRET`), `python thingsboard/tb_event_test.py`, and extended `python thingsboard/rpc_guard_test.py` (covering shop rule ID `1000..64999` direct drop vs shop path).
3. **Verify Backlog Contracts on Live TB CE 4.3.1 (`192.168.1.51`):**
   - Prove `POST /api/alarm` updating `details.shop_ack` without acknowledging/clearing customer alarm
   - Prove `CUSTOMER_USER` permissions for `POST /api/user` (`phone` update), Customer `SERVER_SCOPE` `shop_info` read, Device `SERVER_SCOPE` `rule_meta` write, `PUT /api/user/settings` (`fishpump.onboarded_at` merge), `/api/audit/logs/entity/DEVICE/{id}` contents, and rule chain -> `/notify/events/alarm` end-to-end delivery into `fp-notify` SQLite outbox.
   - Verify live web UI via `http://192.168.1.51` (plus `/notify/me/notify`, `/notify/ponds/:id/people`, `/notify/me/mutes`, `/notify/me/telegram/link`).
   - Update [`docs/backlog/after-frontend.md`](../../backlog/after-frontend.md) with verified checkmarks and exact findings (e.g., whether `CUSTOMER_USER` can call `POST /api/user` or needs fallback).
