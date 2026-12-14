# F Phase 3 (แจ้งเตือน · กฎ · ช่องทาง · Telegram + Mock `/notify`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking progress.

**Goal:** Migrate `/alerts`, `/alerts/:alarmId`, `/alerts/rules*`, `/alerts/channels`, and `/alerts/telegram` to F design across `phone`, `narrow`, and `desk`; implement `src/notify/` client + hooks + `fakeNotify`; add Vite `/notify` proxy and `mock-tb` `/notify/*` routes (ready for later `fp-notify` deployment on `192.168.1.51`); add `family` role `can()` permissions, rule ID ownership + range migration, and deep-link redirect after login.

**Architecture:** `src/notify/client.ts` sits beside `src/tb/` as the sole caller of `/notify/*` (attaching TB JWT via `tb.token()`, retrying once on 401, degrading gracefully to `unavailable` without crashing pond or alert views). `AlertsScreen` mounts F tabs (`เรื่องแจ้ง`, `กฎ`, `ช่องทาง`) inside `PageFrame` + `DetailHost`, using `DataTable` + `Inspector` (with `InInspectorContext` preventing nested `AppShell`) on wide desktop and `Drawer` / full routes on narrow/phone.

**Tech Stack:** React 19, TypeScript, React Router, TanStack Query v5, F UI primitives (`PageFrame`, `DetailFrame`, `DetailHost`, `DataTable`, `Inspector`, `Drawer`, `FilterChip`, `Badge`, `StepSlider`, `Switch`, `SaveBar`, `Sheet`, `Dialog`), Vitest + Testing Library + `vitest-axe`, Playwright + `mock-tb`.

**Spec Reference:** [2026-12-14-f-phase3-alerts-notify-design.md](../specs/2026-12-14-f-phase3-alerts-notify-design.md)

**Repo Guardrails:**
- Stay on branch `feature/frontend-app-3a`. **Do NOT push, merge, or open a PR.**
- Never stage or commit forbidden files (`firmware/.vscode/settings.json`, `docs/bench-test-alarms.md`, `.claude/`, `.superpowers/`, `design/`, `frontend-app/e2e/zz-shots.spec.ts`, `docs/superpowers/handoff-2026-12-12-f-phase1.md`, `dist/`). Always `git add` explicit files.
- Deferred Phase 3 Part 2 (`notify/` service + `thingsboard/` rule chains on `192.168.1.51`) is tracked in `docs/backlog/after-frontend.md`; do NOT create `notify/` server or edit `thingsboard/` rule chains in this plan.
- `arch.test.ts` strict checks:
  - Only `src/tb/` and `src/notify/client.ts` call `fetch(...)`; ONLY `src/notify/client.ts` may mention `'/notify'`.
  - NEVER write `'แจ้งเตือนบนมือถือ'` in app source (`e2_alerts.py` copy is `'เด้งบนมือถือฉัน'`).
  - `src/ui/` imports NO data layer (`tb`, `pond`, `alerts`, `settings` except `useDisplay`, `shop`, `notify`, `app` except `useLayout`).
  - Zero hex colors `#...` in `ui/` or `screens/`, zero `<Icon style="duo" tone="off" />`, zero hardcoded RPC dangerous method literals.

---

### Task 1: Domain Permissions (`family` + `can`), Rules (`ruleOwner`, CRUD & Range Migration), and Alerts (`90d` + Detail Sections)

**Files:**
- Modify: `frontend-app/src/tb/types.ts`, `frontend-app/src/tb/auth.ts`
- Modify: `frontend-app/src/domain/permissions.ts`, `frontend-app/src/domain/rules.ts`, `frontend-app/src/domain/alerts.ts`
- Create: `frontend-app/src/domain/permissions.test.ts`, `frontend-app/src/domain/alerts.test.ts` (or extend existing)
- Modify: `frontend-app/src/domain/rules.test.ts`

- [ ] **Step 1: Read existing `permissions.ts`, `rules.ts`, `rules.test.ts`, `alerts.ts`, `tb/auth.ts`, and any `alerts.test.ts` (`Select-String` if present)**

- [ ] **Step 2: Write failing tests first (TDD)**
  - `domain/permissions.test.ts`: test `roleOf(user)` for `'customer'`, `'family'` (`CUSTOMER_USER` + `fishpump_role: 'family'`), `'owner'`, `'technician'`, and missing `fishpumpRole` fallback; test full `can(role, action)` matrix (`rules.editOwn`, `rules.editRange`, `rules.deleteOwn`, `rules.editShop`, `shop.pondEdit`, `shop.techs`, `notify.editSelf`, `alerts.ackCustomer`).
  - `domain/rules.test.ts`: test `ruleOwner` (`1–99` range, `100–999` customer, `1000–64999` shop, `>=65000` system), `nextCustomerRuleId` (finds free ID in `100..999`, returns `null` at 8 customer rules), `rangeMigrationPlan` (emits new ID `1`/`2` + delete old ID when range rule ID is outside `1–99`), `parseRuleMeta`, `RULE_SIGNALS`, `ruleSentence`, `ruleSummaryText`, and `ruleToForm`/`formToRule`.
  - `domain/alerts.test.ts`: test `HISTORY_DAYS = 90`, `HISTORY_PAGE_SIZE = 30`, `ruleMeta` attribution, and `alertDetailSections(alarm, view)` generating `happened`, `boardDid`, and `whatNext` in Thai (both for active/cleared normal alarms and dry-run locks).

- [ ] **Step 3: Run focused tests to verify RED failure**
  Run `npm test -- src/domain/permissions.test.ts src/domain/rules.test.ts src/domain/alerts.test.ts` inside `frontend-app/`.

- [ ] **Step 4: Implement `tb/types.ts`, `tb/auth.ts`, `domain/permissions.ts`, `domain/rules.ts`, `domain/alerts.ts`**
  - Keep existing `isDangerous`, `canSendDirect`, `canChange`, `SHOP_METHOD` intact in `permissions.ts`.
  - Keep all existing `findRangeRule`, `findVoltageRange`, `rangeFormFrom`, `rangeRuleRequests` intact in `rules.ts`.

- [ ] **Step 5: Run tests & commit explicitly**
  `npm test -- src/domain/permissions.test.ts src/domain/rules.test.ts src/domain/alerts.test.ts src/arch.test.ts`, `npm run typecheck`, `npm run lint`.
  Commit: `feat(domain): add family permissions, rule ownership/migration, and alert details`

---

### Task 2: `TbClient.token()`, `src/notify/` Client + Hooks + `fakeNotify`, and Deep-Link Login Redirect

**Files:**
- Modify: `frontend-app/src/tb/client.ts`, `frontend-app/src/test/fakeTb.ts`, `frontend-app/src/app/queryKeys.ts`
- Create: `frontend-app/src/notify/client.ts`, `frontend-app/src/notify/client.test.ts`
- Create: `frontend-app/src/notify/context.tsx`, `frontend-app/src/notify/useNotify.ts`, `frontend-app/src/notify/useNotifyWrite.ts`
- Create: `frontend-app/src/test/fakeNotify.ts`, `frontend-app/src/app/deepLink.test.tsx`
- Modify: `frontend-app/src/app/App.tsx`, `frontend-app/src/main.tsx`, `frontend-app/src/test/renderApp.tsx`, `frontend-app/src/app/routes.tsx`, `frontend-app/src/app/session.tsx`

- [ ] **Step 1: Write failing tests first (TDD)**
  - `src/notify/client.test.ts`: using `fakeFetch`, verifies every `NotifyClient` endpoint (`/notify/me/notify`, `PUT /notify/me/notify`, `POST /notify/me/telegram/link`, `GET /notify/me/telegram`, `POST /notify/me/telegram/test`, `DELETE /notify/me/telegram`, `GET /notify/me/mutes`, `PUT/DELETE /notify/me/mutes/{device}/{ruleId}`, `GET /notify/ponds/{device}/people`), attaches `Authorization: Bearer <jwt>` from `tb.token()`, refreshes & retries ONCE on 401, and throws typed `NotifyUnavailableError` on 502/503/network error (never crashing caller).
  - `src/app/deepLink.test.tsx`: navigating to `/alerts/al-42?tab=1` while signed out redirects to `/login` preserving `state.from`; signing in navigates straight back to `/alerts/al-42?tab=1` (and rejects open redirects like `//evil.com` or `https://evil.com`).

- [ ] **Step 2: Run failing tests to verify RED**
  Run `npm test -- src/notify/client.test.ts src/app/deepLink.test.tsx`.

- [ ] **Step 3: Implement**
  - `tb/client.ts` & `fakeTb.ts`: expose `token: () => http.token()` on `TbClient` (`async () => 'fake-jwt'` on `FakeTb`).
  - `queryKeys.ts`: add `notify()`, `notifyTelegram()`, `notifyMutes()`, `pondPeople(deviceId)`, `ruleMeta(pondId)`.
  - `src/notify/`: `client.ts`, `context.tsx` (`NotifyProvider`, `useNotifyClient`), `useNotify.ts` (`useNotifyPrefs`, `useTelegramStatus`, `useTelegramLinkPoll` every 3s while linking with 10m timeout, `useMutes`, `usePondPeople`), `useNotifyWrite.ts` (single-flight save/mute/test/unlink, invalidating `qkRoot('notify')` + showing Thai `useToast()`).
  - `src/test/fakeNotify.ts` + `App.tsx` / `main.tsx` / `renderApp.tsx`: wire optional `notify?: NotifyClient` on `App` (`createFakeNotify()` default in `renderApp`, `createBrowserNotifyClient(tb)` in `main.tsx`).
  - `routes.tsx` & `session.tsx`: deep-link `from` helper (`safeFrom(location)` rejecting external/protocol-relative paths) forwarded by `RequireSession` and consumed by `LoginRoute` after sign-in (`setUser` sets `fresh = false` or navigates directly to `from` without flashing home!).

- [ ] **Step 4: Run tests & commit explicitly**
  `npm test -- src/notify/client.test.ts src/app/deepLink.test.tsx src/app/queryKeys.test.ts src/arch.test.ts`, `npm run typecheck`, `npm run lint`.
  Commit: `feat(notify): add NotifyClient, hooks, fakeNotify, and login deep-link redirect`

---

### Task 3: Vite `/notify` Proxy & `e2e/mock-tb/server.mjs` `/notify/*` Routes

**Files:**
- Modify: `frontend-app/vite.config.ts`
- Modify: `frontend-app/scripts/dev-mock.mjs`
- Modify: `frontend-app/playwright.config.ts`
- Modify: `frontend-app/e2e/mock-tb/server.mjs`
- Modify: `frontend-app/e2e/mock-tb/server.test.mjs`, `frontend-app/src/test/mockSimulate.test.ts`, `frontend-app/src/test/devMockScript.test.ts`

- [ ] **Step 1: Add failing tests in `e2e/mock-tb/server.test.mjs` and `src/test/mockSimulate.test.ts`**
  - Test `/notify/me/notify` and rewritten `/me/notify` (`GET` defaults, `PUT` updates levels/quiet keeping critical forced on), `POST /me/telegram/link`, `GET /me/telegram` poll, `/__mock/notify` state switcher (`none` / `linked` / `broken` / `unavailable: true`), `POST /me/telegram/test` (`not_linked` / `blocked` / `ok`), `DELETE /me/telegram`, `PUT/DELETE /me/mutes/{device}/{ruleId}` (rejects critical/range rule), `GET /ponds/{device}/people`.
  - Verify `simulate=true` can simulate linking completion cleanly for interactive `dev:mock` testing (e.g. a mock `/start` completion or timer when `linkTelegram` is triggered in `simulate=true`, or documented helper) without affecting `simulate=false` E2E tests!

- [ ] **Step 2: Implement Vite proxy, env forwarding, & mock-tb `/notify/*` routes**
  - `vite.config.ts`: add `'/notify': { target: process.env.FP_NOTIFY_URL ?? 'http://localhost:8787', changeOrigin: true, rewrite: (p) => p.replace(/^\/notify/, '') }`.
  - `scripts/dev-mock.mjs` & `playwright.config.ts`: pass `FP_NOTIFY_URL: http://127.0.0.1:${mockPort}` (note `dev-mock.mjs` spawns Vite with `FP_TB_URL` & `FP_NOTIFY_URL`).
  - `e2e/mock-tb/server.mjs`: isolate notify state per user (`notifyByUser` keyed by token user ID), support `/notify/*` and stripped paths, support `/__mock/notify` + reset on `/__mock/reset`.

- [ ] **Step 3: Run tests & commit explicitly**
  `node --test e2e/mock-tb/server.test.mjs`, `npm test -- src/test/mockSimulate.test.ts src/test/devMockScript.test.ts`, `npm run typecheck`, `npm run lint`.
  Commit: `feat(mock): add /notify Vite proxy and mock-tb /notify endpoints`

---

### Task 4: `DataTable` Empty A11y Fix, `InInspectorContext` (`I4`), `useAlerts` 90d + `ackAll`, & Range Migration

**Files:**
- Modify: `frontend-app/src/ui/DataTable.tsx`, `frontend-app/src/ui/lists.test.tsx`
- Modify: `frontend-app/src/ui/Inspector.tsx`, `frontend-app/src/app/frames.tsx`
- Modify: `frontend-app/src/alerts/useAlerts.ts`, `frontend-app/src/alerts/ack.ts`, `frontend-app/src/alerts/ack.test.ts`
- Create: `frontend-app/src/alerts/useRangeMigration.ts`, `frontend-app/src/alerts/useAlerts.test.ts`

- [ ] **Step 1: Write failing tests first (TDD)**
  - `ui/lists.test.tsx`: `DataTable` with `rows={[]}` and `onRowClick` passes `axe()` (`aria-required-children`) cleanly.
  - `alerts/useAlerts.test.ts`:
    - `useAlerts` fetches 90-day cleared history (`HISTORY_DAYS = 90`), supports paginating `hasMore` / `showMore` in 30-row batches (`HISTORY_PAGE_SIZE = 30`).
    - `ackAll` calls `ackAlert` sequentially once per unacked eligible alarm (`canAck`), skips dry-run locks, stops/reports individual failures cleanly without resending already-acked alarms.
    - `useRangeMigration`: detects range rule outside `1..99`, sends `alarms.rules.set` at `id=1`/`2`, then `alarms.rules.delete` on old ID; aborts delete if `set` fails!
    - `DetailFrame` inside `<Inspector>` omits `AppShell` (only renders content area, zero duplicate `header` / `nav`).

- [ ] **Step 2: Implement cleanly and verify**
  - `DataTable.tsx`: render `.tempty` outside `<div role="grid"|"table">` when `data.length === 0 && !loading`.
  - `app/frames.tsx` & `ui/Inspector.tsx`: add `InEmbeddedContext` (used by `DetailHost`'s `Drawer` AND `Inspector` — keeping `ui/Inspector.tsx` free of `@/app/frames` import via a lightweight shared UI callback/prop or pure context in `ui/` per `arch.test.ts`!). *Check `arch.test.ts`: `ui/` CANNOT import from `@/app/` except `useLayout`! So keep `InEmbeddedContext` in `src/ui/` or provide via `InspectorProvider` in `src/ui/` and read it in `DetailFrame` (`src/app/frames.tsx` CAN import from `src/ui/`!).*
  - `useAlerts.ts`, `useRangeMigration.ts`.

- [ ] **Step 3: Run tests & commit explicitly**
  `npm test -- src/ui/lists.test.tsx src/alerts/ack.test.ts src/alerts/useAlerts.test.ts src/arch.test.ts`, `npm run typecheck`, `npm run lint`.
  Commit: `feat(alerts): fix DataTable empty a11y, support Inspector DetailFrame, 90d history, ackAll, and range migration`

---

### Task 5: F Customer `/alerts` (`เรื่องแจ้ง`) & `/alerts/:alarmId` (Phone + Narrow + Desk)

**Files:**
- Modify: `frontend-app/src/app/routes.tsx`
- Modify: `frontend-app/src/screens/alerts/AlertsScreen.tsx`, `frontend-app/src/screens/alerts/AlertDetailScreen.tsx`
- Create: `frontend-app/src/screens/alerts/AlertsFeedTab.tsx`, `frontend-app/src/styles/f/alerts.css`, `frontend-app/src/styles/index.ts` (or `FRoot` CSS import)
- Remove: `frontend-app/src/screens/alerts/AlertCard.tsx` (once superseded)
- Modify: `frontend-app/src/screens/alerts/alerts.test.tsx`

- [ ] **Step 1: Read remaining lines of `AlertDetailScreen.tsx`, `alerts.test.tsx`, and CSS imports in `src/styles/`**
- [ ] **Step 2: Update `src/screens/alerts/alerts.test.tsx` first with comprehensive F tests across `phone`, `narrow`, and `desk`**
  - Verify `FilterChip` pond & severity filters + `"ล้างตัวกรอง"`
  - Verify `"ใหม่ · n"`, `"รับทราบทั้งหมด"` sequential ack, `"รับทราบแล้ว"` (90d load-more), empty states (`ไม่มีเรื่องค้าง`, offline/stale ponds, `"ไม่มีเรื่องตามตัวกรองนี้"`)
  - Verify `/alerts/:alarmId` 3 sections (`เกิดอะไรขึ้น`, `บอร์ดทำอะไรไปแล้ว`, `ควรทำอะไรต่อ`), ack button turning to `"รับทราบแล้ว"`, dry-run unlock link, `โทรหาช่าง`, link to graph, and cleared/unknown alarm screen
  - Verify Desktop (`desk`): `DataTable` + `Inspector` showing selected alarm (default first alert) without nested `AppShell`, and Narrow (`narrow`) opening `Drawer`
  - Verify `vitest-axe` passes on `phone` and `desk`

- [ ] **Step 3: Implement `/alerts` Feed Tab & `AlertDetailScreen` under `<CustomerF>`**
  - Use F `PageFrame` + `Tabs` (`เรื่องแจ้ง`, `กฎ`, `ช่องทาง` navigating to `/alerts`, `/alerts/rules`, `/alerts/channels`), `DetailHost` on `/alerts` (with `/alerts/:alarmId` as child route, OR desk split with `DataTable` + `Inspector` syncing selection/route!).
  - Notice `routes.tsx`: nested child routes `/alerts/:alarmId` inside `/alerts` works cleanly with BOTH mobile page (`DetailFrame` full page), narrow (`DetailHost` / `Inspector` -> `Drawer`), and desk (`Inspector` side pane)!

- [ ] **Step 4: Run tests & commit explicitly**
  `npm test -- src/screens/alerts/alerts.test.tsx src/app.test.tsx src/arch.test.ts`, `npm run typecheck`, `npm run lint`.
  Commit: `feat(alerts): migrate /alerts feed and /alerts/:alarmId to F design`

---

### Task 6: Rules Tab (`/alerts/rules`) & Rule Editor / Shop Rule View (`/alerts/rules/new`, `/alerts/rules/:ruleId`)

**Files:**
- Modify: `frontend-app/src/app/routes.tsx`, `frontend-app/src/screens/alerts/AlertsScreen.tsx`
- Create: `frontend-app/src/screens/alerts/RulesTab.tsx`, `frontend-app/src/screens/alerts/RuleEditorScreen.tsx`, `frontend-app/src/screens/alerts/ShopRuleScreen.tsx`, `frontend-app/src/screens/alerts/rules.test.tsx`
- Modify: `frontend-app/src/styles/f/alerts.css`

- [ ] **Step 1: Write failing tests in `src/screens/alerts/rules.test.tsx` (across `phone`, `narrow`, `desk`)**
  - Rules Tab displays note, `"กฎของฉัน · ใช้ไป n/8"`, `"เพิ่มกฎ"` (disabled `"เต็มแล้ว"` at 8), `"กฎจากร้าน · {ร้าน}ตั้งไว้ · แก้ไม่ได้"` (badges `"ไม่เด้ง"` when muted, `"ร้านปิดไว้"` when disabled, `"เปิดเสมอ"` when critical/range), and `"กฎของระบบ · กันปั๊มเดินแห้ง"`.
  - Pond switcher / selector when customer owns multiple ponds (rules belong per pond; default `lastPond()` / `choosePond`).
  - Toggle switch on own rule sends `alarms.rules.set` once; `'family'` role hides add/edit/delete controls cleanly.
  - Rule Editor (`/alerts/rules/new`, `/alerts/rules/:ruleId`): live Thai summary banner, `TextField` name, signal picker Sheet (`alarms.signals` + live telemetry), condition `Segmented`, threshold `Stepper`s, `StepSlider` delay, severity `Segmented`, collapsible `"ตั้งค่าขั้นสูง"`, `SaveBar` + `useUnsavedGuard`, delete Dialog + `alarms.rules.delete`.
  - Shop Rule View (`/alerts/rules/:ruleId` for shop ID `1000–64999`): attribution `"ตั้งโดย {ร้าน} · {วันที่}"`, `Switch "เด้งบนมือถือฉัน"` calling `useNotifyWrite().setMute` (locked when `CRITICAL` / `range`), `"โทรหา{ร้าน}"`, graceful note when `fp-notify` is `unavailable`.
  - Never contains `"แจ้งเตือนบนมือถือ"`.

- [ ] **Step 2: Implement `RulesTab.tsx`, `RuleEditorScreen.tsx`, `ShopRuleScreen.tsx`, routes, and styles**

- [ ] **Step 3: Run tests & commit explicitly**
  `npm test -- src/screens/alerts/rules.test.tsx src/screens/alerts/alerts.test.tsx src/arch.test.ts`, `npm run typecheck`, `npm run lint`.
  Commit: `feat(alerts): implement F rules tab, rule editor, and shop rule mute view`

---

### Task 7: Channels Tab (`/alerts/channels`), Telegram Link (`/alerts/telegram`), & Pond Overview Telegram Card

**Files:**
- Modify: `frontend-app/src/app/routes.tsx`, `frontend-app/src/screens/alerts/AlertsScreen.tsx`
- Create: `frontend-app/src/screens/alerts/ChannelsTab.tsx`, `frontend-app/src/screens/alerts/TelegramLinkScreen.tsx`, `frontend-app/src/screens/alerts/channels.test.tsx`
- Modify: `frontend-app/src/screens/pond/PondScreen.tsx`, `frontend-app/src/screens/pond/PondDesk.tsx`, `frontend-app/src/screens/pond/pond.test.tsx`, `frontend-app/src/screens/pond/pondDesk.test.tsx`
- Modify: `frontend-app/src/styles/f/alerts.css`

- [ ] **Step 1: Write failing tests first (TDD)**
  - `channels.test.tsx`:
    - Displays Telegram status (`none`, `linked @username`, `broken`), read-only email + help note, severity switches (`อันตราย` locked on), quiet hours `22:00–06:00`, desktop Telegram preview card.
    - Toggling warning/info/quiet calls `PUT /notify/me/notify` immediately + shows Toast (no SaveBar).
    - Clicking `"ส่งทดสอบ"` calls `POST /notify/me/telegram/test` and reports success/error (`not_linked`/`blocked`); `"เลิกเชื่อม Telegram"` opens confirmation Dialog -> `DELETE /notify/me/telegram`.
    - When `fp-notify` returns unavailable: renders `"ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง"` cleanly without crashing.
    - `/alerts/telegram`: Step 1 (`เปิด Telegram` -> calls `POST /notify/me/telegram/link`), Step 2 (waiting spinner polls `GET /notify/me/telegram` every 3s using fake timers), Step 3 (`เชื่อมแล้ว @...` + `ส่งข้อความทดสอบ` + `เสร็จ`).
  - `pond.test.tsx` & `pondDesk.test.tsx`:
    - When `telegram.state === 'none'`, shows Telegram invite card linking to `/alerts/telegram`.
    - When `telegram.state === 'broken'`, shows `"Telegram หลุด"` strip linking to `/alerts/telegram`.
    - When `fp-notify` is unavailable, shows neither card/strip and leaves pond screen 100% functional.

- [ ] **Step 2: Implement `ChannelsTab.tsx`, `TelegramLinkScreen.tsx`, routes, and `PondScreen`/`PondDesk` Telegram banner**

- [ ] **Step 3: Run tests & commit explicitly**
  `npm test -- src/screens/alerts/channels.test.tsx src/screens/pond/pond.test.tsx src/screens/pond/pondDesk.test.tsx src/arch.test.ts`, `npm run typecheck`, `npm run lint`.
  Commit: `feat(alerts): add F channels tab, Telegram link flow, and pond Telegram banner`

---

### Task 8: `e2e/alerts.spec.ts` Expansion & Full Suite Verification

**Files:**
- Modify: `frontend-app/e2e/alerts.spec.ts`
- Modify: `frontend-app/e2e/layout.spec.ts`, `frontend-app/e2e/bench.spec.ts` (only if legacy `/alerts` selectors changed)

- [ ] **Step 1: Expand `e2e/alerts.spec.ts`**
  Cover phone (`375x812`) and desktop (`1280x800`):
  - `N1/N1b/N1c/N2`: alarm list, ack on board + TB, badge drop, board refusal error, dry-run lock unlock flow, empty all-ok / offline states.
  - `N3`: `รับทราบทั้งหมด` sequential ack + pond/severity FilterChips.
  - `N4`: My Rules create / toggle / delete + 8-rule limit + `family` role hiding add/edit buttons.
  - `N5`: Shop Rule mute (`ไม่เด้ง`) persisting across reload + disabled mute on `CRITICAL` rule.
  - `N6`: Channels toggles (`warn`/`info`/`quiet`), Telegram link flow (`/alerts/telegram` polling + `/__mock/notify` state transition to `linked`), test send, and unlink Dialog.
  - `N7`: Deep-link `/alerts/al-hot` when signed out -> login -> lands directly back on `/alerts/al-hot`.
  - `N8`: `fp-notify` unavailable (`/__mock/notify` `unavailable: true`) leaves pond & alarm feed working while Channels shows `"ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้"`.

- [ ] **Step 2: Check port `18080` / `5173` (kill `dev:mock` daemon if listening cleanly) & run full verification**
  - `node --test e2e/mock-tb/server.test.mjs`
  - `npm test` (full Vitest suite)
  - `npm run typecheck`
  - `npm run lint`
  - `npm run build`
  - `npx playwright test e2e/alerts.spec.ts` (plus `e2e/graph.spec.ts`, `e2e/pond.spec.ts`, `e2e/layout.spec.ts --grep "L1|L5"`)

- [ ] **Step 3: Commit explicitly & run Final Whole-Branch Review**
  Stage touched E2E files explicitly and commit: `feat(e2e): update alerts Playwright tests for F Phase 3 alerts, rules, channels, and Telegram`.
  Run Final Whole-Branch Reviewer + report cleanly in Thai!
