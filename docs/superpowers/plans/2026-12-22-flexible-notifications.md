# Flexible Notifications (Customer & Shop) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver fully independent notification channel & severity controls (with Telegram locked to `critical` only, confirmable `critical` disable, no `"ปิดเสียง"` ambiguity, quiet hours editing + `includeCritical`, and shop global `defaultPondEnabled`/`ruleOwners` + per-pond override) across `notify/` (`fp-notify`) and `frontend-app/`.

**Architecture:** All notification policy, schema migration, rule-owner classification (`system | range | shop | customer`), and outbound filtering live in `notify/` (`fp-notify` SQLite + `OutboxEngine` + `ThingsBoardClient`). `thingsboard/` rule chains and `rpc_policy.json` are untouched. `frontend-app/` shares a single `NotifyPrefsSections` component between customer (`ChannelsTab`) and shop (`ShopChannelsTab`), updates `RuleEditScreen` / `RulesTab` / `ShopRulesPanel` / `TelegramLinkScreen` / `StartScreen`, and mirrors the full API in `e2e/mock-tb/server.mjs`.

**Tech Stack:** TypeScript, Node 24 (`node:sqlite`, `node:http`, `node:test`), Vitest, React 19, TanStack Query, React Router, `.f` CSS design tokens, `vitest-axe`, Playwright.

**Spec:** [`docs/superpowers/specs/2026-12-22-flexible-notifications-design.md`](../specs/2026-12-22-flexible-notifications-design.md) (commit `4b35bcf`, Q1–Q12 locked)

## Global Constraints

- **Do NOT edit `thingsboard/` or `firmware/`.** Zero rule-chain or `rpc_policy.json` changes.
- **Preserve existing uncommitted changes** in the working tree (`notify/src/server.ts` `/ponds/:deviceId/people` name masking, `frontend-app/src/screens/alerts/ChannelsTab.tsx` `telegramTo` prop, `docs/frontend/history.md`, etc.). Stage only the specific files touched in each commit; never run `git add .`, `git add -A`, `git stash`, `git reset`, or `git checkout --`.
- **No branch/worktree creation, no push/PR/merge.** Stay directly on `feature/frontend-app-3a`.
- **Web Push stays `available: false`** (`400 webpush_unavailable` if `enabled: true` is sent). No VAPID/SW implementation in this plan.
- **Telegram is hard-locked to `critical` only:** `warning: false, info: false` enforced by server (`400 telegram_critical_only`) and disabled UI rows with `Badge` `ล็อกปิด` (never pass `Switch locked` for locked-OFF rows because `src/ui/Switch.tsx` hardcodes sr-only `"เปิดเสมอ"`).
- **Email default & legacy migration (`Q1`):** `{ enabled: true, levels: { critical: true, warning: false, info: false } }` for both new users and migrated rows where `config_json IS NULL`. Email follows its own switches 100% — zero forced email on Telegram `403`.
- **Quiet hours (`Q11`):** reject `from === to` after merge with `400 invalid_quiet_hours` (and inline UI error `'เวลาเริ่มและเวลาจบต้องไม่เท่ากัน'`). Default: `{ on: false, from: '22:00', to: '07:00', includeCritical: false }`.
- **Confirmation `Dialog` required on every action that stops `critical` delivery (`Q6`, `Q8`, `Q10`):**
  1. Turning `onlineEnabled` OFF while any enabled channel has `levels.critical === true`
  2. Turning `channels.telegram.enabled` OFF while `levels.critical === true`
  3. Turning `channels.email.enabled` OFF while `levels.critical === true`
  4. Turning `channels.telegram.levels.critical` or `channels.email.levels.critical` OFF
  5. Turning `quiet.includeCritical` ON
  6. Shop: turning `defaultPondEnabled` OFF
  7. Shop: turning global `ruleOwners.system` OFF
  8. Shop per-pond Sheet: clicking `บันทึก` when the override disables `enabled`, `levels.critical`, or `ruleOwners.system`
  9. `RuleEditScreen`: turning `ส่งแจ้งเตือนออนไลน์ให้ฉัน` OFF on a `critical` shop rule
- **UI copy rule:** Avoid ambiguous `"ปิดเสียง"` for online alerts. Use `รับแจ้งเตือนออนไลน์` / `ส่งแจ้งเตือนออนไลน์ให้ฉัน` / `ไม่ส่งแจ้งเตือนออนไลน์` / `ไม่ส่งให้ฉัน` with explicit note `ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง`. Update `StartScreen` and `TelegramLinkScreen` copy to say **`เรื่องอันตราย`**.
- **Per-rule mute UI (`Q7`):** Keep mute toggle UI strictly on `RuleEditScreen` (`owner === 'shop'`). Do not add mute toggles to `SafeRangeScreen` or `GuardScreen`. Unlock API `PUT /me/mutes/:deviceId/:ruleId` for all rule IDs.
- **Re-link Telegram (`Q12`):** Never auto-enable `onlineEnabled` or `channels.telegram.enabled` on link/re-link; show `<Note level="warn">` on `TelegramLinkScreen` linked view if paused.
- **Frontend invariants (`frontend-app/AGENTS.md`):** Tokens only in CSS (`src/styles/f/alerts.css`, zero `#hex`/`rgb`/`rgba`/`hsl`/`!important`), `<Icon />` only, zero `vitest-axe` violations, phone tap targets `>= 44 px`, text `>= 12 px`, TanStack Query keys only in `src/app/queryKeys.ts`, `fetch` only in `src/tb/` and `src/notify/client.ts`.
- **Keep `dev:mock` interactive:** `frontend-app/e2e/mock-tb/server.mjs` must support the complete new API contract.
- **Do NOT deploy to `192.168.1.51`** unless explicitly asked by the user.

## File Structure

- `notify/src/types.ts` — Shared backend preference, channel status, test pause, rule-owner, and pond-override types
- `notify/src/db.ts` — Idempotent `prefs.config_json` migration, deep-merge `savePrefs`, `pond_prefs` table & CRUD
- `notify/src/db.test.ts` — Migration, defaults, deep-merge, and `pond_prefs` unit tests
- `notify/src/tb.ts` — `getRuleOwner(deviceId, ruleId)` with 30s cache, `SERVER_SCOPE`→`CLIENT_SCOPE` fallback, exact `rules.ts` parity
- `notify/src/tb.test.ts` — `getRuleOwner` parity, cache, fallback, and error tests
- `notify/src/outbox.ts` — `canDeliverToPerson`, channel-independent `created`, full-eligibility `cleared`, always-edit `acked`, no 403 email fallback
- `notify/src/outbox.test.ts` — Delivery matrix, quiet hours, Telegram `403`, mute, shop global/override, `cleared` vs `acked`, boot recovery tests
- `notify/src/server.ts` — Validation (`telegram_critical_only`, `webpush_unavailable`, `invalid_quiet_hours`), test pause status, unlock mute, pond override REST endpoints
- `notify/src/server.test.ts` — Endpoint validation, authz (`403` customer on pond routes), test pause metadata, unlocked critical mute tests
- `frontend-app/src/notify/client.ts` — Updated frontend types, `pondPrefs`, `savePondPref`, `resetPondPref`
- `frontend-app/src/app/queryKeys.ts` — Add `qk.notifyPondPrefs()`
- `frontend-app/src/notify/useNotify.ts` — Add `usePondNotifyPrefs()`
- `frontend-app/src/notify/useNotifyWrite.ts` — Add `savePondPref`, `resetPondPref`, pause-aware `testTelegram` toast, updated mute toast copy
- `frontend-app/src/test/fakeNotify.ts` — Updated fake implementing the full new `NotifyClient`
- `frontend-app/src/notify/client.test.ts` — Client contract tests
- `frontend-app/e2e/mock-tb/server.mjs` + `server.test.mjs` — Interactive mock server parity
- `frontend-app/src/styles/f/alerts.css` — Token-only `.f` styles for channel cards, time inputs, owner/pond lists, and Sheet layout
- `frontend-app/src/screens/alerts/NotifyPrefsSections.tsx` — New shared component for both customer and shop notification settings (including confirmation dialogs & shop per-pond override Sheet)
- `frontend-app/src/screens/alerts/ChannelsTab.tsx` — Thin customer wrapper over `NotifyPrefsSections` (keeps `telegramTo` prop)
- `frontend-app/src/screens/shop/ShopAlertsScreen.tsx` — Replace duplicated `ShopChannelsTab` body with `NotifyPrefsSections` (`audience="shop"`)
- `frontend-app/src/screens/alerts/RulesTab.tsx`, `RuleEditScreen.tsx`, `frontend-app/src/screens/shop/ShopRulesPanel.tsx` — Unlock shop critical mute with confirmation dialog and unambiguous Thai copy
- `frontend-app/src/screens/alerts/TelegramLinkScreen.tsx`, `frontend-app/src/screens/start/StartScreen.tsx` — Copy `เรื่องอันตราย` + warning note if linked while paused
- `frontend-app/src/screens/alerts/channels.test.tsx`, `rules.test.tsx`, `frontend-app/src/screens/shop/shopAlerts.test.tsx`, `frontend-app/src/screens/start/start.test.tsx`, `frontend-app/e2e/alerts.spec.ts` — Tests covering all new behaviors & copy
- `docs/frontend/history.md`, `docs/frontend/map.md` — Document `NotifyPrefsSections`, `usePondNotifyPrefs`, and OpenDesign exception

---

### Task 1: `notify/` Preference Types, `config_json` Migration & `pond_prefs` Table

**Files:**
- Modify: `notify/src/types.ts`
- Modify: `notify/src/db.ts`
- Test: `notify/src/db.test.ts`

**Interfaces:**
- Produces in `notify/src/types.ts`:
  - `SeverityKey = 'critical' | 'warning' | 'info'`
  - `RuleOwnerKey = 'system' | 'shop' | 'range' | 'customer'`
  - `SeverityLevels`, `TelegramLevels`, `RuleOwners`, `NotifyChannels`, `NotifyQuiet`, `NotifyPrefs`, `NotifyPrefsPatch`, `NotifyChannelStatus`, `NotifyMe`, `TelegramTestResult` (with `deliveryPaused?: boolean; pauseReason?: 'online_off' | 'channel_off' | 'critical_off'`), `PondNotifyOverride`, `PondNotifyOverrideInput`
- Produces in `notify/src/db.ts`:
  - `DEFAULT_NOTIFY_PREFS: NotifyPrefs` (factory `defaultNotifyPrefs(quiet?: Partial<NotifyQuiet>): NotifyPrefs`)
  - `db.getOrCreatePrefs(userId: string, now?: number): NotifyPrefs`
  - `db.savePrefs(userId: string, patch: NotifyPrefsPatch, now?: number): NotifyPrefs`
  - `db.listPondPrefs(userId: string): PondNotifyOverride[]`
  - `db.getPondPref(userId: string, deviceId: string): PondNotifyOverride | null`
  - `db.savePondPref(userId: string, deviceId: string, input: PondNotifyOverrideInput, now?: number): PondNotifyOverride`
  - `db.deletePondPref(userId: string, deviceId: string): void`

- [ ] **Step 1: Write failing tests in `notify/src/db.test.ts`**

Update the existing `defaults prefs and persists partial updates` test and add migration + `pond_prefs` tests:

```ts
import { DatabaseSync } from 'node:sqlite'
```

```ts
  it('defaults prefs with email warning off and deep-merges partial updates', () => {
    const db = new NotifyDb(':memory:')
    try {
      const initial = db.getOrCreatePrefs('user-1')
      expect(initial).toEqual({
        onlineEnabled: true,
        defaultPondEnabled: true,
        channels: {
          telegram: { enabled: true, levels: { critical: true, warning: false, info: false } },
          email: { enabled: true, levels: { critical: true, warning: false, info: false } },
          webPush: { enabled: false, levels: { critical: true, warning: false, info: false }, available: false },
        },
        quiet: { on: false, from: '22:00', to: '07:00', includeCritical: false },
        ruleOwners: { system: true, shop: true, range: false, customer: false },
      })

      const updated = db.savePrefs('user-1', {
        onlineEnabled: false,
        defaultPondEnabled: false,
        channels: {
          telegram: { enabled: false },
          email: { levels: { info: true } },
          webPush: { levels: { warning: true } },
        },
        quiet: { on: true, from: '23:30', includeCritical: true },
        ruleOwners: { range: true },
      })
      expect(updated).toEqual({
        onlineEnabled: false,
        defaultPondEnabled: false,
        channels: {
          telegram: { enabled: false, levels: { critical: true, warning: false, info: false } },
          email: { enabled: true, levels: { critical: true, warning: false, info: true } },
          webPush: { enabled: false, levels: { critical: true, warning: true, info: false }, available: false },
        },
        quiet: { on: true, from: '23:30', to: '07:00', includeCritical: true },
        ruleOwners: { system: true, shop: true, range: true, customer: false },
      })
      expect(db.getOrCreatePrefs('user-1')).toEqual(updated)
    } finally {
      db.close()
    }
  })

  it('migrates legacy prefs table without config_json and keeps email warning false (Q1)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fp-notify-mig-'))
    tempDirs.push(dir)
    const dbPath = join(dir, 'notify.db')

    const legacy = new DatabaseSync(dbPath)
    legacy.exec(`
      CREATE TABLE prefs (
        user_id TEXT PRIMARY KEY,
        warning INTEGER NOT NULL,
        info INTEGER NOT NULL,
        quiet_on INTEGER NOT NULL,
        quiet_from TEXT NOT NULL,
        quiet_to TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      INSERT INTO prefs (user_id, warning, info, quiet_on, quiet_from, quiet_to, updated_at)
      VALUES ('old-user', 1, 1, 1, '21:00', '06:30', 1000);
    `)
    legacy.close()

    const db = new NotifyDb(dbPath)
    try {
      expect(db.listTableNames()).toContain('pond_prefs')
      const migrated = db.getOrCreatePrefs('old-user')
      expect(migrated.channels.email.levels).toEqual({ critical: true, warning: false, info: false })
      expect(migrated.channels.telegram.levels).toEqual({ critical: true, warning: false, info: false })
      expect(migrated.quiet).toEqual({ on: true, from: '21:00', to: '06:30', includeCritical: false })
      expect(migrated.onlineEnabled).toBe(true)
      expect(migrated.defaultPondEnabled).toBe(true)
      expect(migrated.ruleOwners).toEqual({ system: true, shop: true, range: false, customer: false })
    } finally {
      db.close()
    }
  })

  it('manages pond_prefs CRUD per user and device', () => {
    const db = new NotifyDb(':memory:')
    try {
      expect(db.listPondPrefs('u-shop')).toEqual([])
      expect(db.getPondPref('u-shop', 'd1')).toBeNull()

      const saved = db.savePondPref(
        'u-shop',
        'd1',
        {
          enabled: true,
          levels: { critical: true, warning: true, info: false },
          ruleOwners: { system: true, shop: true, range: true, customer: false },
        },
        5000,
      )
      expect(saved).toEqual({
        deviceId: 'd1',
        enabled: true,
        levels: { critical: true, warning: true, info: false },
        ruleOwners: { system: true, shop: true, range: true, customer: false },
        updatedAt: 5000,
      })
      expect(db.getPondPref('u-shop', 'd1')).toEqual(saved)
      expect(db.listPondPrefs('u-shop')).toEqual([saved])
      expect(db.listPondPrefs('u-other')).toEqual([])

      db.deletePondPref('u-shop', 'd1')
      expect(db.getPondPref('u-shop', 'd1')).toBeNull()
      expect(db.listPondPrefs('u-shop')).toEqual([])
    } finally {
      db.close()
    }
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `notify/`): `npm test -- src/db.test.ts`
Expected: FAIL because `defaultPondEnabled`, `channels`, `ruleOwners`, `pond_prefs`, and `savePondPref` do not match/exist yet.

- [ ] **Step 3: Implement `notify/src/types.ts` and `notify/src/db.ts`**

Replace preference interfaces in `notify/src/types.ts`:

```ts
export type SeverityKey = 'critical' | 'warning' | 'info'
export type RuleOwnerKey = 'system' | 'shop' | 'range' | 'customer'

export interface SeverityLevels {
  critical: boolean
  warning: boolean
  info: boolean
}

export interface TelegramLevels {
  critical: boolean
  warning: false
  info: false
}

export interface RuleOwners {
  system: boolean
  shop: boolean
  range: boolean
  customer: boolean
}

export interface NotifyChannels {
  telegram: { enabled: boolean; levels: TelegramLevels }
  email: { enabled: boolean; levels: SeverityLevels }
  webPush: { enabled: boolean; levels: SeverityLevels; available: false }
}

export interface NotifyQuiet {
  on: boolean
  from: string
  to: string
  includeCritical: boolean
}

export interface NotifyPrefs {
  onlineEnabled: boolean
  defaultPondEnabled: boolean
  channels: NotifyChannels
  quiet: NotifyQuiet
  ruleOwners: RuleOwners
}

export interface NotifyChannelStatus {
  email: 'smtp' | 'dryrun'
  webPush: 'pending_https'
}

export interface NotifyMe extends NotifyPrefs {
  telegram: TelegramStatus
  email: string
  channelStatus: NotifyChannelStatus
}

export interface NotifyPrefsPatch {
  onlineEnabled?: boolean
  defaultPondEnabled?: boolean
  channels?: {
    telegram?: { enabled?: boolean; levels?: { critical?: boolean; warning?: boolean; info?: boolean } }
    email?: { enabled?: boolean; levels?: Partial<SeverityLevels> }
    webPush?: { enabled?: boolean; levels?: Partial<SeverityLevels> }
  }
  quiet?: Partial<NotifyQuiet>
  ruleOwners?: Partial<RuleOwners>
}

export type TelegramPauseReason = 'online_off' | 'channel_off' | 'critical_off'

export interface TelegramTestResult {
  ok: boolean
  error?: string
  deliveryPaused?: boolean
  pauseReason?: TelegramPauseReason
}

export interface PondNotifyOverrideInput {
  enabled: boolean
  levels: SeverityLevels
  ruleOwners: RuleOwners
}

export interface PondNotifyOverride extends PondNotifyOverrideInput {
  deviceId: string
  updatedAt: number
}
```

In `notify/src/db.ts`:
- Import `NotifyPrefs`, `PondNotifyOverride`, `PondNotifyOverrideInput`, `RuleOwners`, `SeverityLevels` from `./types.js` and remove the old duplicate `export interface NotifyPrefs`.
- Add `defaultNotifyPrefs(quiet?: Partial<NotifyQuiet>): NotifyPrefs` and `normalizePrefs(raw: unknown, fallbackQuiet?: Partial<NotifyQuiet>): NotifyPrefs` (always forcing `telegram.levels.warning = false`, `telegram.levels.info = false`, `webPush.enabled = false`, `webPush.available = false`).
- In `initSchema()`:
  - Keep `CREATE TABLE IF NOT EXISTS prefs (...)` adding `config_json TEXT`
  - Inspect `PRAGMA table_info(prefs)` — if no row has `name === 'config_json'`, execute `ALTER TABLE prefs ADD COLUMN config_json TEXT;`
  - Add `CREATE TABLE IF NOT EXISTS pond_prefs (user_id TEXT NOT NULL, device_id TEXT NOT NULL, enabled INTEGER NOT NULL, levels_json TEXT NOT NULL, rule_owners_json TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, device_id));`
- `getOrCreatePrefs(userId, now)`:
  - `SELECT warning, info, quiet_on, quiet_from, quiet_to, config_json FROM prefs WHERE user_id = ?`
  - If `row.config_json` parses cleanly, return `normalizePrefs(JSON.parse(row.config_json), legacyQuiet)`.
  - If `row` exists with `config_json === null`, return `defaultNotifyPrefs({ on: Boolean(row.quiet_on), from: row.quiet_from, to: row.quiet_to })` (email warning/info strictly `false` per `Q1`).
  - If no `row`, insert defaults with `config_json = JSON.stringify(defaults)`, `warning = 0, info = 0, quiet_on = 0, quiet_from = '22:00', quiet_to = '07:00'`, and return `defaults`.
- `savePrefs(userId, patch, now)`:
  - Deep-merge `patch` onto `current` (forcing `telegram.levels.warning = false`, `telegram.levels.info = false`, `webPush.enabled = false`, `webPush.available = false`).
  - Upsert `prefs` writing both `config_json` and legacy columns (`warning = next.channels.email.levels.warning ? 1 : 0`, `info = next.channels.email.levels.info ? 1 : 0`, `quiet_on`, `quiet_from`, `quiet_to`, `updated_at`).
- Add `listPondPrefs`, `getPondPref`, `savePondPref`, `deletePondPref` querying `pond_prefs` with `ORDER BY device_id`.

```ts
export function defaultNotifyPrefs(quiet?: Partial<NotifyQuiet>): NotifyPrefs {
  return {
    onlineEnabled: true,
    defaultPondEnabled: true,
    channels: {
      telegram: { enabled: true, levels: { critical: true, warning: false, info: false } },
      email: { enabled: true, levels: { critical: true, warning: false, info: false } },
      webPush: { enabled: false, levels: { critical: true, warning: false, info: false }, available: false },
    },
    quiet: {
      on: quiet?.on ?? false,
      from: quiet?.from ?? '22:00',
      to: quiet?.to ?? '07:00',
      includeCritical: quiet?.includeCritical ?? false,
    },
    ruleOwners: { system: true, shop: true, range: false, customer: false },
  }
}

const boolOr = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback)
const strOr = (v: unknown, fallback: string): string => (typeof v === 'string' && v ? v : fallback)

function normalizePrefs(raw: unknown, legacyQuiet?: Partial<NotifyQuiet>): NotifyPrefs {
  const base = defaultNotifyPrefs(legacyQuiet)
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  const ch = (r.channels && typeof r.channels === 'object' ? r.channels : {}) as Record<string, unknown>
  const tg = (ch.telegram && typeof ch.telegram === 'object' ? ch.telegram : {}) as Record<string, unknown>
  const tgLvl = (tg.levels && typeof tg.levels === 'object' ? tg.levels : {}) as Record<string, unknown>
  const em = (ch.email && typeof ch.email === 'object' ? ch.email : {}) as Record<string, unknown>
  const emLvl = (em.levels && typeof em.levels === 'object' ? em.levels : {}) as Record<string, unknown>
  const wp = (ch.webPush && typeof ch.webPush === 'object' ? ch.webPush : {}) as Record<string, unknown>
  const wpLvl = (wp.levels && typeof wp.levels === 'object' ? wp.levels : {}) as Record<string, unknown>
  const q = (r.quiet && typeof r.quiet === 'object' ? r.quiet : {}) as Record<string, unknown>
  const ro = (r.ruleOwners && typeof r.ruleOwners === 'object' ? r.ruleOwners : {}) as Record<string, unknown>

  return {
    onlineEnabled: boolOr(r.onlineEnabled, base.onlineEnabled),
    defaultPondEnabled: boolOr(r.defaultPondEnabled, base.defaultPondEnabled),
    channels: {
      telegram: {
        enabled: boolOr(tg.enabled, base.channels.telegram.enabled),
        levels: { critical: boolOr(tgLvl.critical, base.channels.telegram.levels.critical), warning: false, info: false },
      },
      email: {
        enabled: boolOr(em.enabled, base.channels.email.enabled),
        levels: {
          critical: boolOr(emLvl.critical, base.channels.email.levels.critical),
          warning: boolOr(emLvl.warning, base.channels.email.levels.warning),
          info: boolOr(emLvl.info, base.channels.email.levels.info),
        },
      },
      webPush: {
        enabled: false,
        levels: {
          critical: boolOr(wpLvl.critical, base.channels.webPush.levels.critical),
          warning: boolOr(wpLvl.warning, base.channels.webPush.levels.warning),
          info: boolOr(wpLvl.info, base.channels.webPush.levels.info),
        },
        available: false,
      },
    },
    quiet: {
      on: boolOr(q.on, base.quiet.on),
      from: strOr(q.from, base.quiet.from),
      to: strOr(q.to, base.quiet.to),
      includeCritical: boolOr(q.includeCritical, base.quiet.includeCritical),
    },
    ruleOwners: {
      system: boolOr(ro.system, base.ruleOwners.system),
      shop: boolOr(ro.shop, base.ruleOwners.shop),
      range: boolOr(ro.range, base.ruleOwners.range),
      customer: boolOr(ro.customer, base.ruleOwners.customer),
    },
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run (in `notify/`): `npm test -- src/db.test.ts`
Expected: PASS (all tests in `src/db.test.ts`).

- [ ] **Step 5: Commit Task 1**

```bash
git add notify/src/types.ts notify/src/db.ts notify/src/db.test.ts
git commit -m "feat(notify): add flexible prefs schema migration and pond_prefs table"
```

---

### Task 2: `notify/` Rule Owner Classification (`tb.ts`)

**Files:**
- Modify: `notify/src/tb.ts:265-320`
- Test: `notify/src/tb.test.ts`

**Interfaces:**
- Consumes: `RuleOwnerKey` from `notify/src/types.ts`
- Produces: `ThingsBoardClient.getRuleOwner(deviceId: string, ruleId: number | null): Promise<RuleOwnerKey>`

- [ ] **Step 1: Write failing tests in `notify/src/tb.test.ts`**

Add tests covering:
- `null`, `0`, `-1`, `65000`, `65001` → `'system'` (no extra fetch required)
- Temp (`pt100_temp_c` / `water_temp_c`) and pH (`water_ph`) `condition: 'outside'` → `'range'` (even when ID is `1..12` or `13..999`)
- Voltage (`pump_voltage_v` / `chiller_voltage_v`) `condition: 'outside'` with ID `5` or `1005` → `'shop'` (`Q9`)
- `rule_meta` in `SERVER_SCOPE` overriding `owner: 'shop'` or `by: 'customer'`, and fallback to `CLIENT_SCOPE` when `SERVER_SCOPE` has no `rule_meta`
- `1..12` and `1000..64999` → `'shop'`; `13..999` → `'customer'`
- 30s cache avoids duplicate GET requests within 30s and refreshes after 30s
- HTTP failure on attribute fetch falls back cleanly to ID-range classification and does NOT cache the error

```ts
  it('classifies rule owners matching frontend domain/rules.ts with SERVER_SCOPE->CLIENT_SCOPE fallback and 30s cache', async () => {
    let now = 1_700_000_000_000
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/api/auth/login')) return jsonRes({ token: fakeJwt(Math.floor((now + 3600_000) / 1000)) })
      if (url.includes('/CLIENT_SCOPE?keys=alarm_rules')) {
        return jsonRes([
          {
            key: 'alarm_rules',
            value: [
              { id: 1, signal: 'pt100_temp_c', condition: 'outside', enabled: true },
              { id: 2, signal: 'water_ph', condition: 'outside', enabled: true },
              { id: 5, signal: 'pump_voltage_v', condition: 'outside', enabled: true },
              { id: 15, signal: 'water_ph', condition: 'above', enabled: true },
              { id: 16, signal: 'pump_power_w', condition: 'above', enabled: true },
              { id: 1001, signal: 'chiller_power_w', condition: 'above', enabled: true },
            ],
          },
        ])
      }
      if (url.includes('/SERVER_SCOPE?keys=rule_meta')) {
        return jsonRes([])
      }
      if (url.includes('/CLIENT_SCOPE?keys=rule_meta')) {
        return jsonRes([{ key: 'rule_meta', value: { '16': { owner: 'shop' } } }])
      }
      return jsonRes({}, 404)
    })

    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
      nowFn: () => now,
    })

    expect(await client.getRuleOwner('d1', null)).toBe('system')
    expect(await client.getRuleOwner('d1', 65001)).toBe('system')
    expect(await client.getRuleOwner('d1', 1)).toBe('range')
    expect(await client.getRuleOwner('d1', 2)).toBe('range')
    expect(await client.getRuleOwner('d1', 5)).toBe('shop') // voltage outside stays shop (Q9)
    expect(await client.getRuleOwner('d1', 15)).toBe('customer')
    expect(await client.getRuleOwner('d1', 16)).toBe('shop') // meta override from CLIENT_SCOPE fallback
    expect(await client.getRuleOwner('d1', 1001)).toBe('shop')

    const callsAfterFirst = fetchMock.mock.calls.length
    now += 29_000
    expect(await client.getRuleOwner('d1', 15)).toBe('customer')
    expect(fetchMock).toHaveBeenCalledTimes(callsAfterFirst)

    now += 2_000
    expect(await client.getRuleOwner('d1', 15)).toBe('customer')
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsAfterFirst)
  })

  it('falls back to ID range when ThingsBoard attribute fetch fails without caching the error', async () => {
    let fail = true
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/api/auth/login')) return jsonRes({ token: fakeJwt(Math.floor(Date.now() / 1000) + 3600) })
      if (fail) return jsonRes({ message: 'boom' }, 500)
      if (url.includes('/CLIENT_SCOPE?keys=alarm_rules')) {
        return jsonRes([{ key: 'alarm_rules', value: [{ id: 1, signal: 'pt100_temp_c', condition: 'outside', enabled: true }] }])
      }
      return jsonRes([])
    })

    const client = new ThingsBoardClient({
      tbUrl: 'http://tb-node:8080',
      serviceUser: 'notify@shop.th',
      servicePassword: 'pw',
      fetchFn: fetchMock,
    })

    expect(await client.getRuleOwner('d1', 1)).toBe('shop')
    expect(await client.getRuleOwner('d1', 13)).toBe('customer')
    expect(await client.getRuleOwner('d1', 1001)).toBe('shop')
    expect(await client.getRuleOwner('d1', 65001)).toBe('system')

    fail = false
    expect(await client.getRuleOwner('d1', 1)).toBe('range')
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `notify/`): `npm test -- src/tb.test.ts`
Expected: FAIL with `client.getRuleOwner is not a function`.

- [ ] **Step 3: Implement `getRuleOwner` in `notify/src/tb.ts`**

Add constant `const RULE_CACHE_MS = 30_000`, extend `RawAlarmRule` with `signal?: unknown; enabled?: unknown`, add `private readonly ruleCache = new Map<string, { rules: RawAlarmRule[]; meta: Record<string, { owner?: string; by?: string }>; expiresAt: number }>()`, and implement:
- `parseAlarmRulesAttr(value: unknown): RawAlarmRule[]` (handles JSON string, array, `{ alarm_rules: [...] }`)
- `parseRuleMetaAttr(value: unknown): Record<string, { owner?: string; by?: string }>` (handles JSON string or object)
- `findRangeRuleId(rules: RawAlarmRule[], signals: string[]): number | null` (prefers enabled `outside` rule, matching `frontend-app/src/domain/rules.ts:54-61`)
- `classifyRuleOwner(ruleId: number | null, rules: RawAlarmRule[], meta: Record<string, { owner?: string; by?: string }>): RuleOwnerKey`:
  1. `ruleId === null || !Number.isInteger(ruleId) || ruleId < 1 || ruleId >= 65_000` → `'system'`
  2. Match `findRangeRuleId(rules, ['pt100_temp_c', 'water_temp_c']) === ruleId || findRangeRuleId(rules, ['water_ph']) === ruleId` → `'range'`
  3. `const tag = meta[String(ruleId)]?.owner ?? meta[String(ruleId)]?.by` → `'shop'` / `'customer'`
  4. `ruleId <= 12 || ruleId >= 1000` → `'shop'`
  5. Otherwise `'customer'`
- `getRuleOwner(deviceId, ruleId)`: return `'system'` immediately when `ruleId === null || !Number.isInteger(ruleId) || ruleId < 1 || ruleId >= 65_000`; otherwise check `ruleCache`, fetch `CLIENT_SCOPE?keys=alarm_rules` and `SERVER_SCOPE?keys=rule_meta` (if empty fallback to `CLIENT_SCOPE?keys=rule_meta`), cache for `RULE_CACHE_MS` on success, and on error return `classifyRuleOwner(ruleId, [], {})` without caching.

- [ ] **Step 4: Run test to verify it passes**

Run (in `notify/`): `npm test -- src/tb.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add notify/src/tb.ts notify/src/tb.test.ts
git commit -m "feat(notify): add cached getRuleOwner matching frontend rules.ts"
```

---

### Task 3: `notify/` Delivery Engine (`outbox.ts`)

**Files:**
- Modify: `notify/src/outbox.ts`
- Test: `notify/src/outbox.test.ts`

**Interfaces:**
- Consumes: `NotifyDb` (`getOrCreatePrefs`, `getPondPref`, `isMuted`, `getTelegramLink`, `markTelegramBroken`), `ThingsBoardClient` (`listPondPeople`, `getRuleOwner`, `recentUnackedCriticalAlarms`, `getAlarmAckInfo`), `SeverityKey`, `RuleOwnerKey`, `NotifyPrefs`, `PondNotifyOverride`
- Produces: updated `OutboxEngine` enforcing `onlineEnabled`, `defaultPondEnabled`, per-channel `enabled` + `levels`, Telegram critical-only, independent Email (no `403` fallback), `quiet.includeCritical`, critical mute, `cleared` full eligibility (`Q4`, `Q11`), `acked` always edits existing bubble (`Q4`).

- [ ] **Step 1: Write failing tests in `notify/src/outbox.test.ts`**

Add `getRuleOwner: vi.fn(async (_d: string, ruleId: number | null) => ...)` to `makeMockTb` (defaulting to ID-range helper so existing tests keep clean defaults). Update any old tests expecting Telegram `WARNING`/`INFO` or forced Email fallback on `403`, and add focused tests for:
1. `onlineEnabled = false` blocks both Telegram and Email even on `CRITICAL`
2. Telegram hard-locks to `CRITICAL` only (does NOT send `WARNING` or `INFO` even when Email has them enabled)
3. Email is 100% independent: when `email.enabled = false` or `email.levels.critical = false`, NO email is sent on `CRITICAL` and NO fallback email is queued on Telegram HTTP `403` (still marks Telegram `broken` and stops retries)
4. Email sends `WARNING` when `email.enabled = true && email.levels.warning = true`, even when Telegram is linked
5. Quiet hours: `CRITICAL` is loud (`disableNotification: false`) when `includeCritical: false`, and silent (`disableNotification: true`) when `includeCritical: true`
6. Per-rule mute blocks even `CRITICAL` alerts for that user only
7. Shop `defaultPondEnabled = false` skips non-overridden ponds, while overridden `enabled = true` ponds still receive
8. Shop `ruleOwners`: default skips `customer` and `range` rules, sends `system` and `shop`; override enables `customer`/`range` or disables `system`/`shop`
9. Shop per-pond override `levels` acts as AND gate with channel levels (override `warning: true` still does NOT email when global `email.levels.warning = false`)
10. `cleared` checks full eligibility (skips if user turned off `onlineEnabled`, `telegram.enabled`, `telegram.levels.critical`, muted rule, or disabled pond), while `acked` still calls `editTelegramMessage` (`Q4`, `Q11`)
11. `recoverRecentCriticalAlarms()` respects `onlineEnabled = false` and channel toggles

```ts
  it('blocks Telegram WARNING/INFO and sends Email independently without 403 fallback', async () => {
    const db = new NotifyDb(':memory:')
    const users = [makeUsers()[0]] // u-cust
    const { code } = db.createLinkCode('u-cust')
    db.consumeLinkCode(code, 'tg-1', 'cust')
    db.savePrefs('u-cust', {
      channels: {
        telegram: { enabled: true, levels: { critical: true } },
        email: { enabled: true, levels: { critical: true, warning: true, info: false } },
      },
    })
    const transport = makeMockTransport()
    const engine = new OutboxEngine({ db, tb: makeMockTb(users), transport, appPublicUrl: 'http://192.168.1.51' })

    await engine.handleAlarmEvent({ device: 'd1', alarm_id: 'a-warn', rule_id: 13, severity: 'WARNING', status: 'created', title: 'น้ำอุ่น' })
    await engine.flushOnce()
    expect(transport.tgSent).toHaveLength(0)
    expect(transport.emailsSent).toHaveLength(1)

    // Now disable Email and force Telegram 403 -> NO fallback email queued
    db.savePrefs('u-cust', { channels: { email: { enabled: false } } })
    vi.mocked(transport.sendTelegram).mockResolvedValueOnce({ ok: false, blocked: true, status: 403, error: 'Forbidden' })
    await engine.handleAlarmEvent({ device: 'd1', alarm_id: 'a-crit', rule_id: 65001, severity: 'CRITICAL', status: 'created', title: 'ล็อก' })
    await engine.flushOnce()
    expect(db.getTelegramStatus('u-cust').state).toBe('broken')
    expect(transport.emailsSent).toHaveLength(1)
  })

  it('enforces shop defaultPondEnabled, ruleOwners, and per-pond override AND gate', async () => {
    const db = new NotifyDb(':memory:')
    const shop = makeUsers()[2] // u-tech (technician/staff)
    const { code } = db.createLinkCode(shop.id)
    db.consumeLinkCode(code, 'tg-shop', 'tech')
    db.savePrefs(shop.id, {
      defaultPondEnabled: false,
      channels: { email: { enabled: true, levels: { critical: true, warning: false } } },
      ruleOwners: { system: true, shop: true, range: false, customer: false },
    })
    const tb = makeMockTb([shop])
    vi.mocked(tb.getRuleOwner).mockImplementation(async (_d, id) => (id === 13 ? 'customer' : id === 1 ? 'range' : id === 1001 ? 'shop' : 'system'))
    const transport = makeMockTransport()
    const engine = new OutboxEngine({ db, tb, transport, appPublicUrl: 'http://192.168.1.51' })

    // Non-overridden pond with defaultPondEnabled=false -> skipped
    await engine.handleAlarmEvent({ device: 'd-off', alarm_id: 'a1', rule_id: 1001, severity: 'CRITICAL', status: 'created' })
    await engine.flushOnce()
    expect(transport.tgSent).toHaveLength(0)

    // Override d-vip enabled=true, warning=true (global email warning=false -> still blocked by AND gate), customer=false
    db.savePondPref(shop.id, 'd-vip', {
      enabled: true,
      levels: { critical: true, warning: true, info: false },
      ruleOwners: { system: true, shop: true, range: false, customer: false },
    })
    await engine.handleAlarmEvent({ device: 'd-vip', alarm_id: 'a2', rule_id: 13, severity: 'CRITICAL', status: 'created' })
    await engine.handleAlarmEvent({ device: 'd-vip', alarm_id: 'a3', rule_id: 1001, severity: 'WARNING', status: 'created' })
    await engine.handleAlarmEvent({ device: 'd-vip', alarm_id: 'a4', rule_id: 1001, severity: 'CRITICAL', status: 'created' })
    await engine.flushOnce()
    expect(transport.tgSent).toHaveLength(1)
    expect(transport.emailsSent).toHaveLength(1)
  })

  it('checks full eligibility on cleared while acked still edits existing Telegram message (Q4, Q11)', async () => {
    const db = new NotifyDb(':memory:')
    const cust = makeUsers()[0]
    const { code } = db.createLinkCode(cust.id)
    db.consumeLinkCode(code, 'tg-1', 'cust')
    const transport = makeMockTransport()
    const engine = new OutboxEngine({ db, tb: makeMockTb([cust]), transport, appPublicUrl: 'http://192.168.1.51' })

    await engine.handleAlarmEvent({ device: 'd1', alarm_id: 'a-life', rule_id: 65001, severity: 'CRITICAL', status: 'created', title: 'ล็อก' })
    await engine.flushOnce()
    expect(transport.tgSent).toHaveLength(1)

    // Disable telegram channel after created was sent
    db.savePrefs(cust.id, { channels: { telegram: { enabled: false } } })
    await engine.handleAlarmEvent({ device: 'd1', alarm_id: 'a-life', rule_id: 65001, severity: 'CRITICAL', status: 'cleared', title: 'ล็อก' })
    await engine.handleAlarmEvent({ device: 'd1', alarm_id: 'a-life', rule_id: 65001, severity: 'CRITICAL', status: 'acked', ack_by: 'owner' })
    await engine.flushOnce()
    expect(transport.tgSent).toHaveLength(1) // no new cleared message
    expect(transport.tgEdited).toHaveLength(1) // existing bubble still edited
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `notify/`): `npm test -- src/outbox.test.ts`
Expected: FAIL because `OutboxEngine` still reads old `prefs.levels`, forces Email on critical/403, and skips `getRuleOwner`/`pond_prefs`/`cleared` checks.

- [ ] **Step 3: Implement `notify/src/outbox.ts`**

Add helper `sevToKey(sev: 'CRITICAL' | 'WARNING' | 'INFO'): SeverityKey`, helper `isStaffRole(role: string): boolean` (`role === 'owner' || role === 'technician'`), and helper `canDeliverToPerson`:

```ts
function canDeliverToPerson(args: {
  role: string
  prefs: NotifyPrefs
  override: PondNotifyOverride | null
  muted: boolean
  owner: RuleOwnerKey
  sevKey: SeverityKey
}): boolean {
  if (!args.prefs.onlineEnabled) return false
  if (args.muted) return false
  if (args.role === 'owner' || args.role === 'technician') {
    if (args.override) {
      if (!args.override.enabled) return false
      if (!args.override.ruleOwners[args.owner]) return false
      if (!args.override.levels[args.sevKey]) return false
    } else {
      if (!args.prefs.defaultPondEnabled) return false
      if (!args.prefs.ruleOwners[args.owner]) return false
    }
  }
  return true
}
```

- In `handleAlarmEvent` (`created`):
  - Resolve `owner = await this.tb.getRuleOwner(event.device, ruleId)`.
  - Compute `sevKey = sev === 'CRITICAL' ? 'critical' : sev === 'WARNING' ? 'warning' : 'info'`.
  - For each `person`, check `canDeliverToPerson(...)` using `muted = ruleId !== null && this.db.isMuted(person.id, event.device, ruleId)` and `override = isStaffRole(person.role) ? this.db.getPondPref(person.id, event.device) : null`.
  - Compute `silent = inQuietHours(now, prefs.quiet) && (sev !== 'CRITICAL' || prefs.quiet.includeCritical)`.
  - Enqueue Telegram only if `tgLinked && prefs.channels.telegram.enabled && sev === 'CRITICAL' && prefs.channels.telegram.levels.critical` (remove `fallbackEmail` / `fallbackSubject` / `fallbackText` fields from `TelegramOutboxPayload`).
  - Enqueue Email only if `Boolean(person.email) && prefs.channels.email.enabled && prefs.channels.email.levels[sevKey]`.
- In `enqueueCleared`:
  - Fetch `people = await this.tb.listPondPeople(event.device)` and `owner = await this.tb.getRuleOwner(event.device, ruleId)` once if `receipts.length > 0`.
  - Map `roleById = new Map(people.map((p) => [p.id, p.role]))`.
  - For each receipt, require `tgLink.state === 'linked'`, `prefs.channels.telegram.enabled`, `sev === 'CRITICAL'`, `prefs.channels.telegram.levels.critical`, and `canDeliverToPerson(...)` (with `role = roleById.get(r.userId) ?? 'customer'`, `muted`, `override`).
  - Compute `silent = inQuietHours(now, prefs.quiet) && (sev !== 'CRITICAL' || prefs.quiet.includeCritical)`.
- In `enqueueAcked`: keep editing existing Telegram bubble whenever `r.tgMessageId` and `tgLink.state === 'linked'`.
- In `deliverRow` on `res.blocked`: call `this.db.markTelegramBroken(row.userId, now)` and `this.db.markOutboxFailed(row.id, -now, res.error, row.tries + 1)` and `return false` (no fallback email!).

- [ ] **Step 4: Run test to verify it passes**

Run (in `notify/`): `npm test -- src/outbox.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add notify/src/outbox.ts notify/src/outbox.test.ts
git commit -m "feat(notify): enforce channel-level prefs, telegram critical-only, and pond overrides"
```

---

### Task 4: `notify/` HTTP Endpoints, Validation & Pause Diagnostics (`server.ts`)

**Files:**
- Modify: `notify/src/server.ts` (keep existing uncommitted changes in `/ponds/:deviceId/people` lines 324–338 untouched!)
- Test: `notify/src/server.test.ts`

**Interfaces:**
- Consumes: Task 1–3 types & `NotifyDb` methods (`listPondPrefs`, `savePondPref`, `deletePondPref`)
- Produces:
  - `GET /me/notify` → `NotifyMe` (includes `channelStatus: { email: config.emailMode, webPush: 'pending_https' }`)
  - `PUT /me/notify` → validates `onlineEnabled`, `defaultPondEnabled`, `channels`, `quiet` (`from === to` → `400 invalid_quiet_hours`), `ruleOwners`; rejects `telegram.levels.warning === true || info === true` with `400 telegram_critical_only`; rejects `webPush.enabled === true` with `400 webpush_unavailable`
  - `POST /me/telegram/test` → attaches `deliveryPaused: true, pauseReason: 'online_off' | 'channel_off' | 'critical_off'` when `sent.ok === true` and prefs pause Telegram (`Q5`)
  - `PUT /me/mutes/:deviceId/:ruleId` → unlocked (removes `isRuleCriticalOrRange` check; returns `204`)
  - `GET /me/ponds/notify` → staff only (`owner | technician`, else `403`), returns `PondNotifyOverride[]`
  - `PUT /me/ponds/:deviceId/notify` → staff + `requireDeviceAccess`, validates `{ enabled, levels, ruleOwners }`, returns `PondNotifyOverride`
  - `DELETE /me/ponds/:deviceId/notify` → staff + `requireDeviceAccess`, returns `204`

- [ ] **Step 1: Write failing tests in `notify/src/server.test.ts`**

Update old `PUT /me/notify` payload expectations and add tests for:
1. `GET /me/notify` returns new shape + `channelStatus: { email: 'dryrun', webPush: 'pending_https' }`
2. `PUT /me/notify` rejects `channels.telegram.levels.warning = true` and `info = true` with `400 telegram_critical_only`
3. `PUT /me/notify` rejects `channels.webPush.enabled = true` with `400 webpush_unavailable`
4. `PUT /me/notify` rejects `quiet.from === quiet.to` (both in one patch and when merged with existing `quiet.to`) with `400 invalid_quiet_hours`
5. `POST /me/telegram/test` sends normally and returns `deliveryPaused: true` + exact `pauseReason` (`'online_off'`, `'channel_off'`, `'critical_off'`)
6. `PUT /me/mutes/d1/10` (previously blocked critical/range ID) now returns `204`
7. `GET /me/ponds/notify`, `PUT /me/ponds/d1/notify`, `DELETE /me/ponds/d1/notify` return `403` for `customer` JWT and succeed for `technician` / `owner` JWT

- [ ] **Step 2: Run test to verify it fails**

Run (in `notify/`): `npm test -- src/server.test.ts`
Expected: FAIL on new validation codes, `channelStatus`, `pauseReason`, unlocked mute, and pond notify routes.

- [ ] **Step 3: Implement validation & endpoints in `notify/src/server.ts`**

- Replace `validatePrefsPatch` with deep validator supporting `onlineEnabled`, `defaultPondEnabled`, `channels` (`telegram`, `email`, `webPush`), `quiet` (`on`, `from`, `to`, `includeCritical`), `ruleOwners` (`system`, `shop`, `range`, `customer`). Throw:
  - `new HttpError(400, 'telegram_critical_only')` when `tg.levels.warning === true || tg.levels.info === true`
  - `new HttpError(400, 'webpush_unavailable')` when `wp.enabled === true`
  - `new HttpError(400, 'invalid_quiet_hours')` when `HHMM_RE` fails OR merged `nextFrom === nextTo`
- Update `buildNotifyMe(db, config, userId, email)` to return `{ ...prefs, telegram, email, channelStatus: { email: config.emailMode, webPush: 'pending_https' } }`.
- In `POST /me/telegram/test`, after `sent.ok`, compute pause reason:
  ```ts
  const prefs = db.getOrCreatePrefs(user.id)
  const pauseReason = !prefs.onlineEnabled
    ? 'online_off'
    : !prefs.channels.telegram.enabled
      ? 'channel_off'
      : !prefs.channels.telegram.levels.critical
        ? 'critical_off'
        : undefined
  sendJson(res, 200, pauseReason ? { ok: true, deliveryPaused: true, pauseReason } : { ok: true })
  ```
- In `PUT /me/mutes/:deviceId/:ruleId`, remove the `if (await tb.isRuleCriticalOrRange(...))` block.
- Add `requireStaff(user)` (`owner | technician`, else `403 forbidden`) and routes:
  - `GET /me/ponds/notify`
  - `PUT /me/ponds/:deviceId/notify` (validate `{ enabled: boolean, levels: { critical, warning, info }, ruleOwners: { system, shop, range, customer } }`)
  - `DELETE /me/ponds/:deviceId/notify`
- Keep `/ponds/:deviceId/people` name-masking lines completely untouched!

- [ ] **Step 4: Run full `notify/` verification**

Run (in `notify/`): `npm run typecheck; npm run build; npm test`
Expected: PASS across `db.test.ts`, `tb.test.ts`, `outbox.test.ts`, `server.test.ts`, `telegram.test.ts`.

- [ ] **Step 5: Commit Task 4**

Notice `notify/src/server.ts` already had an uncommitted hunk on `/ponds/:deviceId/people` — DO NOT stage unrelated files, and note in the commit message if that hunk is included in `server.ts` (or inspect `git diff notify/src/server.ts` before committing and tell the user clearly). Better: commit `notify/src/server.ts` and `notify/src/server.test.ts` cleanly using `git add notify/src/server.ts notify/src/server.test.ts` (never discard the user's `/ponds/:deviceId/people` improvement).

```bash
git add notify/src/server.ts notify/src/server.test.ts
git commit -m "feat(notify): add prefs validation, pause status, unlocked mutes, and pond notify API"
```

---

### Task 5: `frontend-app/` Notify Client, Hooks, Fake & Interactive `dev:mock`

**Files:**
- Modify: `frontend-app/src/notify/client.ts`
- Modify: `frontend-app/src/app/queryKeys.ts`
- Modify: `frontend-app/src/notify/useNotify.ts`
- Modify: `frontend-app/src/notify/useNotifyWrite.ts`
- Modify: `frontend-app/src/test/fakeNotify.ts`
- Modify: `frontend-app/src/notify/client.test.ts`
- Modify: `frontend-app/e2e/mock-tb/server.mjs` (notify section around lines 1740–1870)
- Modify: `frontend-app/e2e/mock-tb/server.test.mjs`

**Interfaces:**
- Produces in `frontend-app/src/notify/client.ts`:
  - `SeverityKey`, `RuleOwnerKey`, `SeverityLevels`, `TelegramLevels`, `RuleOwners`, `NotifyChannels`, `NotifyQuiet`, `NotifyChannelStatus`, `TelegramPauseReason`, `NotifyMe`, `NotifyPrefsPatch`, `TelegramTestResult`, `PondNotifyOverride`, `PondNotifyOverrideInput`
  - `NotifyClient.pondPrefs(): Promise<PondNotifyOverride[]>`
  - `NotifyClient.savePondPref(deviceId: string, body: PondNotifyOverrideInput): Promise<PondNotifyOverride>`
  - `NotifyClient.resetPondPref(deviceId: string): Promise<void>`
- Produces in `frontend-app/src/app/queryKeys.ts`: `qk.notifyPondPrefs()` → `['notify', 'pond-prefs'] as const`
- Produces in `frontend-app/src/notify/useNotify.ts`: `usePondNotifyPrefs()` returning `{ ...query, overrides, overrideOf(deviceId), unavailable }`
- Produces in `frontend-app/src/notify/useNotifyWrite.ts`: `savePondPref`, `resetPondPref`, updated `testTelegram` toast (warns on `deliveryPaused`), updated `setMute` toast (`'หยุดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว'` / `'เปิดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว'`)

- [ ] **Step 1: Write failing tests in `frontend-app/src/notify/client.test.ts` and `frontend-app/e2e/mock-tb/server.test.mjs`**

Update `client.test.ts` to expect the new `NotifyMe` shape and verify `GET /notify/me/ponds/notify`, `PUT /notify/me/ponds/d%2F1/notify`, and `DELETE /notify/me/ponds/d%2F1/notify`. Add a test in `e2e/mock-tb/server.test.mjs` verifying:
- `GET /notify/me/notify` returns new structure with `email.levels.warning === false`
- `PUT /notify/me/notify` returns `400 telegram_critical_only`, `400 webpush_unavailable`, `400 invalid_quiet_hours` (`from === to`)
- `PUT /notify/me/mutes/:deviceId/:criticalRuleId` returns `204`
- `POST /notify/me/telegram/test` returns `deliveryPaused`/`pauseReason` when paused
- Shop JWT can `GET / PUT / DELETE` `/notify/me/ponds/:deviceId/notify`; customer JWT gets `403`

- [ ] **Step 2: Run targeted tests to verify they fail**

Run (in `frontend-app/`): `npx vitest run src/notify/client.test.ts; node --test e2e/mock-tb/server.test.mjs`
Expected: FAIL on missing `pondPrefs`/`savePondPref`/`resetPondPref` and old mock responses.

- [ ] **Step 3: Implement client, queryKeys, hooks, fakeNotify, and mock-tb server**

- Update `src/notify/client.ts` types to match `notify/src/types.ts` 1:1 and add:
  ```ts
  pondPrefs: async () => normalizePondPrefs(await request<unknown>('/me/ponds/notify')),
  savePondPref: (deviceId, body) =>
    request<PondNotifyOverride>(`/me/ponds/${encodeURIComponent(deviceId)}/notify`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  resetPondPref: (deviceId) =>
    request<void>(`/me/ponds/${encodeURIComponent(deviceId)}/notify`, { method: 'DELETE' }),
  ```
- Add `notifyPondPrefs: () => ['notify', 'pond-prefs'] as const` in `src/app/queryKeys.ts`.
- Add `usePondNotifyPrefs()` in `src/notify/useNotify.ts` (`staleTime: STALE_MS, retry: false`).
- Update `src/notify/useNotifyWrite.ts`:
  - `testTelegram`: when `res.ok && res.deliveryPaused`, show `toast.show(msg, { level: 'warn' })`:
    - `'online_off'`: `'ส่งทดสอบแล้ว (ตอนนี้ปิดรับแจ้งเตือนออนไลน์อยู่)'`
    - `'channel_off'`: `'ส่งทดสอบแล้ว (ตอนนี้ปิดช่องทาง Telegram อยู่)'`
    - `'critical_off'`: `'ส่งทดสอบแล้ว (ตอนนี้ปิดระดับอันตรายใน Telegram อยู่)'`
  - `setMute`: `'หยุดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว'` / `'เปิดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว'`
  - Add `savePondPref` (`'บันทึกแจ้งเตือนบ่อนี้แล้ว'`) and `resetPondPref` (`'กลับไปใช้ค่าเริ่มต้นของร้านแล้ว'`), invalidating `qkRoot('notify')`.
- Update `src/test/fakeNotify.ts` with `defaultNotifyMe(over?)` helper, `pondPrefsList`, `savePondPrefCalls`, `resetPondPrefCalls`, deep-merge `savePrefs`, and pause-aware `testTelegram`.
- Update `e2e/mock-tb/server.mjs`:
  - Replace `notifyOf(user)` default with the full new `NotifyMe` shape + `pondPrefs: new Map()` + `channelStatus: { email: 'dryrun', webPush: 'pending_https' }`.
  - Add `/me/ponds/notify` and `/me/ponds/` to `isNotifyPath`.
  - Validate `telegram_critical_only`, `webpush_unavailable`, `invalid_quiet_hours` (`from === to`).
  - Unlock `PUT /me/mutes/:deviceId/:ruleId` (remove `isRuleCriticalOrRange` rejection).
  - Return `deliveryPaused`/`pauseReason` from `POST /me/telegram/test`.
  - Handle `GET /me/ponds/notify`, `PUT /me/ponds/:deviceId/notify`, `DELETE /me/ponds/:deviceId/notify` (checking `user.authority === 'TENANT_ADMIN'` → `403 forbidden` for customers).

- [ ] **Step 4: Run targeted tests to verify they pass**

Run (in `frontend-app/`): `npx vitest run src/notify/client.test.ts; node --test e2e/mock-tb/server.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit Task 5**

```bash
git add frontend-app/src/notify/client.ts frontend-app/src/app/queryKeys.ts frontend-app/src/notify/useNotify.ts frontend-app/src/notify/useNotifyWrite.ts frontend-app/src/test/fakeNotify.ts frontend-app/src/notify/client.test.ts frontend-app/e2e/mock-tb/server.mjs frontend-app/e2e/mock-tb/server.test.mjs
git commit -m "feat(frontend): update notify client, hooks, fakeNotify, and mock server"
```

---

### Task 6: Shared `NotifyPrefsSections`, CSS Tokens & Customer/Shop Channel Screens

**Files:**
- Modify: `frontend-app/src/styles/f/alerts.css`
- Create: `frontend-app/src/screens/alerts/NotifyPrefsSections.tsx`
- Modify: `frontend-app/src/screens/alerts/ChannelsTab.tsx` (preserve `telegramTo = '/alerts/telegram'` prop!)
- Modify: `frontend-app/src/screens/shop/ShopAlertsScreen.tsx` (replace body of `ShopChannelsTab` while preserving export & `telegramTo = '/shop/alerts/telegram'` prop!)
- Test: `frontend-app/src/screens/alerts/channels.test.tsx`
- Test: `frontend-app/src/screens/shop/shopAlerts.test.tsx`

**Interfaces:**
- Consumes: `useNotifyPrefs`, `usePondNotifyPrefs`, `useNotifyWrite`, `useShopPonds`, `Dialog`, `Sheet`, `Segmented`, `Switch`, `Badge`, `AlertStrip`, `List`, `ListRow`, `Note`, `Button`, `SectionHeader`, `Skeleton`, `Icon`, `Phrases`
- Produces: `NotifyPrefsSections({ audience: 'customer' | 'shop', telegramTo: string })`

- [ ] **Step 1: Write failing tests in `channels.test.tsx` and `shopAlerts.test.tsx`**

In `channels.test.tsx`:
- Master toggle `รับแจ้งเตือนออนไลน์` shows confirmation `Dialog` (`ปิดรับแจ้งเตือนออนไลน์ทั้งหมดไหม?`) when turning OFF while critical is active; confirming calls `savePrefs({ onlineEnabled: false })`.
- Linked Telegram shows `Switch` `เปิดช่องทาง Telegram`, `Switch` `รับเรื่องอันตรายทาง Telegram` (both open confirmation `Dialog` before turning OFF!), and disabled rows for `เตือน` & `ข้อมูล` with visible `ล็อกปิด` badge (and `aria-disabled` / `disabled`, NOT `"เปิดเสมอ"` sr-only text).
- Unlinked Telegram hides channel on/off and Telegram level rows (shows `เชื่อม Telegram` button).
- Email card shows `รอตั้งค่า SMTP` badge when `channelStatus.email === 'dryrun'`, independent `เปิดช่องทาง Email` (confirm when `levels.critical === true`), and 3 independent level switches (`warning` default `false`, `critical` confirms on OFF).
- Web Push card shows `รอ HTTPS` badge and disabled switch.
- Quiet hours: changing `เวลาเริ่ม` and `เวลาจบ` saves via `PUT /me/notify`; setting `from === to` shows inline error `'เวลาเริ่มและเวลาจบต้องไม่เท่ากัน'` without calling `savePrefs`; turning ON `รวมเรื่องอันตรายด้วย` opens confirmation `Dialog`.
- Desk preview shows only **`อันตราย`** example (no `เตือน` example, no `"ส่ง email ซ้ำด้วยเสมอ"`).
- `vitest-axe` passes on phone and desk.

In `shopAlerts.test.tsx`:
- Shop tab renders `NotifyPrefsSections` (`audience="shop"`): `เปิดรับบ่อที่ใช้ค่าเริ่มต้น` (`defaultPondEnabled`, confirm on OFF), `กลุ่มกฎที่รับแจ้งเตือน` (`system` confirm on OFF, `shop`, `range`, `customer`).
- Non-overridden pond badge shows `ใช้ค่าเริ่มต้น` when `defaultPondEnabled === true`, and `ใช้ค่าเริ่มต้น (ปิดอยู่)` when `false`.
- Clicking a pond opens `<Sheet>` with `Segmented` (`ใช้ค่าเริ่มต้นของร้าน` / `กำหนดเองเฉพาะบ่อ`). Switching to `กำหนดเองเฉพาะบ่อ` pre-fills current global values (`enabled`, effective channel levels, `ruleOwners`).
- Enabling `เตือน` on pond while global Email `warning` is `false` shows `<Note level="info">` inside the Sheet (no leave-page button that drops edits).
- Clicking `บันทึก` with `enabled = false` or `levels.critical = false` or `ruleOwners.system = false` opens confirmation `Dialog` before calling `savePondPref`.
- Clicking `กลับไปใช้ค่าเริ่มต้น` calls `resetPondPref`.
- `vitest-axe` passes on desk and phone.

- [ ] **Step 2: Run targeted tests to verify they fail**

Run (in `frontend-app/`): `npx vitest run src/screens/alerts/channels.test.tsx src/screens/shop/shopAlerts.test.tsx`
Expected: FAIL on missing master toggle, channel cards, `ล็อกปิด`, `รอตั้งค่า SMTP`, `รอ HTTPS`, time inputs, and shop global/per-pond override UI.

- [ ] **Step 3: Add token-only `.f` CSS in `frontend-app/src/styles/f/alerts.css`**

Append clean `.f`-scoped classes using only existing `tokens.css` variables (`--surface`, `--line`, `--hair`, `--ink`, `--ink2`, `--ink3`, `--r-md`, `--r-card-phone`, `--r-card-desk`, `--shadow-ring-card`, `--fs-small`, `--fs-body`, `--bad`, `--primary-ink`, `--th-bg`):
- `.f .al-ch-sub` — indented sub-rows for per-channel levels inside channel card (`border-top: 1px solid var(--line)`)
- `.f .al-time-row` — 2-column grid for quiet hours `เริ่ม` / `จบ` `<input type="time">` with `min-height: 2.75rem` (44 px tap target!), token background/border/ink, focus ring
- `.f .al-time-field` — label + time input stack
- `.f .al-err` — inline error text (`font-size: var(--fs-small); color: var(--bad); margin: 0 .25rem;`)
- `.f .al-pond-meta` — flex row for pond override badge + chevron

- [ ] **Step 4: Create `frontend-app/src/screens/alerts/NotifyPrefsSections.tsx` and wire `ChannelsTab.tsx` + `ShopAlertsScreen.tsx`**

Key implementation rules inside `NotifyPrefsSections.tsx`:
- Keep one `confirmState: { title: string; detail: string; confirmLabel: string; variant: 'danger' | 'primary'; run: () => Promise<void> } | null` state driving a single `<Dialog>` instance (clean, DRY, zero duplicate modals!).
- Extract small pure helpers at top of file:
  - `hasActiveCritical(me: NotifyMe): boolean` — `(me.channels.telegram.enabled && me.channels.telegram.levels.critical) || (me.channels.email.enabled && me.channels.email.levels.critical)`
  - `globalSupportsLevel(me: NotifyMe, key: SeverityKey): boolean`:
    - `'critical'`: `hasActiveCritical(me)`
    - `'warning'`: `me.channels.email.enabled && me.channels.email.levels.warning`
    - `'info'`: `me.channels.email.enabled && me.channels.email.levels.info`
  - `prefillPondDraft(me: NotifyMe): PondNotifyOverrideInput`:
    ```ts
    {
      enabled: me.defaultPondEnabled,
      levels: {
        critical: globalSupportsLevel(me, 'critical'),
        warning: globalSupportsLevel(me, 'warning'),
        info: globalSupportsLevel(me, 'info'),
      },
      ruleOwners: { ...me.ruleOwners },
    }
    ```
- Sections rendered in exact spec order:
  1. `รับแจ้งเตือนออนไลน์` (`Switch` + explicit LED/buzzer note)
  2. `ช่องทางส่งแจ้งเตือน` (`Telegram` card, `Email` card, `Web Push` card — with `Badge` `ล็อกปิด` / `รอตั้งค่า SMTP` / `รอ HTTPS`, never `Switch locked`)
  3. `ช่วงเงียบ` (`Switch`, `from`/`to` `<input type="time">` validating `from !== to` inline before saving, `รวมเรื่องอันตรายด้วย` confirm on ON)
  4. Shop only (`audience === 'shop'`):
     - `ค่าเริ่มต้นของร้าน`: `เปิดรับบ่อที่ใช้ค่าเริ่มต้น` (`defaultPondEnabled`, confirm on OFF) + `กลุ่มกฎที่รับแจ้งเตือน` (`system` confirm on OFF, `shop`, `range`, `customer`)
     - `ตั้งค่าแจ้งเตือนรายบ่อ`: list from `useShopPonds()`, badge showing `ใช้ค่าเริ่มต้น` / `ใช้ค่าเริ่มต้น (ปิดอยู่)` / `กำหนดเอง` / `ปิดรับบ่อนี้`, opens `<Sheet>` with `Segmented` (`ใช้ค่าเริ่มต้นของร้าน` / `กำหนดเองเฉพาะบ่อ`), pre-filled draft, warning `<Note level="info">` when `warning`/`info` enabled without supporting global channel, explicit `บันทึก` (confirm when turning off `enabled`/`levels.critical`/`ruleOwners.system`) + `กลับไปใช้ค่าเริ่มต้น`
- Desktop preview (`layout === 'desk'`): single `อันตราย` bubble only (no `เตือน` bubble, no `"ส่ง email ซ้ำด้วยเสมอ"`).
- `ChannelsTab.tsx`: render `<NotifyPrefsSections audience="customer" telegramTo={telegramTo} />`.
- `ShopAlertsScreen.tsx`: replace `ShopChannelsTab` body with `<NotifyPrefsSections audience="shop" telegramTo={telegramTo} />`.

- [ ] **Step 5: Run targeted tests + guard checks**

Run (in `frontend-app/`): `npm run guard; npx vitest run src/screens/alerts/channels.test.tsx src/screens/shop/shopAlerts.test.tsx`
Expected: PASS (zero token/arch/css/axe violations).

- [ ] **Step 6: Commit Task 6**

```bash
git add frontend-app/src/styles/f/alerts.css frontend-app/src/screens/alerts/NotifyPrefsSections.tsx frontend-app/src/screens/alerts/ChannelsTab.tsx frontend-app/src/screens/shop/ShopAlertsScreen.tsx frontend-app/src/screens/alerts/channels.test.tsx frontend-app/src/screens/shop/shopAlerts.test.tsx
git commit -m "feat(frontend): add flexible NotifyPrefsSections for customer and shop channels"
```

---

### Task 7: Rule Mute Unlock, Unambiguous Copy & Telegram Link/Start Warnings

**Files:**
- Modify: `frontend-app/src/screens/alerts/RulesTab.tsx:250-275`
- Modify: `frontend-app/src/screens/alerts/RuleEditScreen.tsx:210-299`
- Modify: `frontend-app/src/screens/shop/ShopRulesPanel.tsx:140-150`
- Modify: `frontend-app/src/screens/alerts/TelegramLinkScreen.tsx`
- Modify: `frontend-app/src/screens/start/StartScreen.tsx:140-155`
- Test: `frontend-app/src/screens/alerts/rules.test.tsx`
- Test: `frontend-app/src/screens/alerts/channels.test.tsx`
- Test: `frontend-app/src/screens/start/start.test.tsx`

**Interfaces:**
- Consumes: `useNotifyPrefs`, `useNotifyWrite` (`setMute`), `Dialog`, `Note`, `Switch`, `Badge`
- Produces: unlocked critical shop-rule mute with confirmation `Dialog`, copy free of `"ปิดเสียง"`, `เรื่องอันตราย` copy in `TelegramLinkScreen`/`StartScreen`, paused-delivery `<Note level="warn">` on `TelegramLinkScreen` when linked (`Q12`).

- [ ] **Step 1: Write failing tests**

- In `rules.test.tsx`:
  - Update badge assertion `'ไม่เด้ง'` → `'ไม่ส่งให้ฉัน'` (and verify muted critical shop rule shows `'ไม่ส่งให้ฉัน'` too)
  - Update switch label `'เด้งบนมือถือฉัน'` → `'ส่งแจ้งเตือนออนไลน์ให้ฉัน'`
  - Verify critical shop rule (`SHOP_CRIT`) switch is **unlocked** (no `aria-disabled="true"`), clicking OFF opens confirmation `Dialog`, confirming calls `notify.setMute('d1', criticalId, true)`, and note contains `'ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง'`
- In `channels.test.tsx`:
  - Verify `TelegramLinkScreen` description says `'เรื่องอันตรายของบ่อจะเด้งถึงมือถือทันที แม้ไม่ได้เปิดแอป'`
  - Verify when linked while `channels.telegram.enabled === false` (or `onlineEnabled === false` or `levels.critical === false`), `TelegramLinkScreen` displays `<Note level="warn">` saying `'เชื่อมติดแล้ว แต่ตอนนี้ปิดรับแจ้งเตือนทาง Telegram อยู่'` and does NOT call `savePrefs` automatically (`Q12`)
- In `start.test.tsx`:
  - Verify Step 1 description says `'เรื่องอันตรายของบ่อจะเด้งถึงมือถือทันที แม้ไม่ได้เปิดแอป'`

- [ ] **Step 2: Run targeted tests to verify they fail**

Run (in `frontend-app/`): `npx vitest run src/screens/alerts/rules.test.tsx src/screens/alerts/channels.test.tsx src/screens/start/start.test.tsx`
Expected: FAIL on old copy (`ไม่เด้ง`, `เด้งบนมือถือฉัน`, `เรื่องสำคัญ`) and locked critical switch.

- [ ] **Step 3: Implement updates in `RulesTab.tsx`, `RuleEditScreen.tsx`, `ShopRulesPanel.tsx`, `TelegramLinkScreen.tsx`, `StartScreen.tsx`**

- `RulesTab.tsx`:
  - Change line 256 to `const muted = r.id !== undefined && !mutes.unavailable && mutes.isMuted(pondId, r.id)`
  - Show `<Badge level="off">ไม่ส่งให้ฉัน</Badge>` when `muted` (checked before `critical ? <Badge level="lock" />` — or remove `lock` badge on unmuted critical shop rule and show `<Badge level="bad">อันตราย</Badge>` / `<Badge level="ok">เปิดอยู่</Badge>` so users know it can be muted!).
- `RuleEditScreen.tsx` (`ShopOrReadOnlyRuleView`):
  - Add `[confirmMuteCrit, setConfirmMuteCrit] = useState(false)`.
  - Remove `locked` branch for `critical`; render `Switch` labeled `'ส่งแจ้งเตือนออนไลน์ให้ฉัน'`, `checked={!muted}`, `onChange={(send) => { if (!send && critical) setConfirmMuteCrit(true); else void notifyWrite.setMute(pondId, ruleId, !send) }}`.
  - Description: `'เฉพาะบัญชีของคุณ · ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง'`.
  - Add `<Dialog open={confirmMuteCrit} title="หยุดส่งแจ้งเตือนกฎอันตรายนี้ไหม?" detail="จะไม่ส่งแจ้งเตือนออนไลน์สำหรับกฎนี้ในบัญชีของคุณ (ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง)" confirm={{ label: 'หยุดส่ง', variant: 'danger', busy: notifyWrite.busy, onClick: async () => { if (await notifyWrite.setMute(pondId, ruleId, true)) setConfirmMuteCrit(false) } }} cancel={{ onClick: () => setConfirmMuteCrit(false), disabled: notifyWrite.busy }} />`.
- `ShopRulesPanel.tsx`:
  - Line 145: `<Note level="info">บอร์ดตรวจกฎเหล่านี้เองตลอดเวลา ลูกค้าเห็นกฎ และปิดการส่งแจ้งเตือนออนไลน์ของบัญชีตัวเองได้ (ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง)</Note>`.
- `TelegramLinkScreen.tsx`:
  - Default `description = 'เรื่องอันตรายของบ่อจะเด้งถึงมือถือทันที แม้ไม่ได้เปิดแอป'`.
  - Read `const prefs = useNotifyPrefs()`; compute `const paused = !!prefs.data && (!prefs.data.onlineEnabled || !prefs.data.channels.telegram.enabled || !prefs.data.channels.telegram.levels.critical)`.
  - Inside `isLinked` branch, if `paused`, render `<Note level="warn">เชื่อมติดแล้ว แต่ตอนนี้ปิดรับแจ้งเตือนทาง Telegram อยู่</Note>` (never auto-enable!).
- `StartScreen.tsx`:
  - Line 149: `<p>เรื่องอันตรายของบ่อจะเด้งถึงมือถือทันที แม้ไม่ได้เปิดแอป</p>`.

- [ ] **Step 4: Run targeted tests to verify they pass**

Run (in `frontend-app/`): `npx vitest run src/screens/alerts/rules.test.tsx src/screens/alerts/channels.test.tsx src/screens/start/start.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit Task 7**

```bash
git add frontend-app/src/screens/alerts/RulesTab.tsx frontend-app/src/screens/alerts/RuleEditScreen.tsx frontend-app/src/screens/shop/ShopRulesPanel.tsx frontend-app/src/screens/alerts/TelegramLinkScreen.tsx frontend-app/src/screens/start/StartScreen.tsx frontend-app/src/screens/alerts/rules.test.tsx frontend-app/src/screens/alerts/channels.test.tsx frontend-app/src/screens/start/start.test.tsx
git commit -m "feat(frontend): unlock critical rule mute and clarify telegram/online copy"
```

---

### Task 8: E2E Assertions, Living Docs & Final Verification Gate

**Files:**
- Modify: `frontend-app/e2e/alerts.spec.ts` (update stale `'เด้งบนมือถือฉัน'` / `'ไม่เด้ง'` / quiet-hours selector assertions)
- Modify: `docs/frontend/map.md` (mention `NotifyPrefsSections.tsx` and `usePondNotifyPrefs`)
- Modify: `docs/frontend/history.md` (add 2026-12-22 ADR documenting approved divergence from `f-cust-*.html` / `f-shop-*.html` OpenDesign boards and Q1–Q12 decisions)

- [ ] **Step 1: Update `frontend-app/e2e/alerts.spec.ts` selectors**

Replace `'เด้งบนมือถือฉัน'` → `'ส่งแจ้งเตือนออนไลน์ให้ฉัน'`, `'ไม่เด้ง'` → `'ไม่ส่งให้ฉัน'`, and align N7 channel/quiet toggle names with the new switches in `NotifyPrefsSections.tsx`.

- [ ] **Step 2: Update `docs/frontend/map.md` and `docs/frontend/history.md`**

- `docs/frontend/map.md`: update `src/notify/` and `src/screens/alerts/` entries to list `NotifyPrefsSections.tsx` and `usePondNotifyPrefs`.
- `docs/frontend/history.md`: prepend a `[2026-12-22] Product/UX · ระบบตั้งค่าแจ้งเตือนแบบอิสระ (ลูกค้า & ร้านค้า)` entry referencing `docs/superpowers/specs/2026-12-22-flexible-notifications-design.md` and noting the intentional divergence from OpenDesign boards (`f-cust-*.html`, `f-shop-*.html`).

- [ ] **Step 3: Run Fast Gate verification across both `notify/` and `frontend-app/`**

Run (in `notify/`):
```bash
npm run typecheck; npm run build; npm test
```
Run (in `frontend-app/`):
```bash
npm run typecheck; npm run lint; npm run guard; npx vitest run src/notify/client.test.ts src/screens/alerts/channels.test.tsx src/screens/alerts/rules.test.tsx src/screens/shop/shopAlerts.test.tsx src/screens/start/start.test.tsx; node --test e2e/mock-tb/server.test.mjs; npm run build; npm run size
```
Expected: ALL pass, bundle size remains `< 250 KB` gzip.

- [ ] **Step 4: Commit Task 8**

```bash
git add frontend-app/e2e/alerts.spec.ts docs/frontend/map.md docs/frontend/history.md
git commit -m "docs: update E2E assertions and living docs for flexible notifications"
```

- [ ] **Step 5: Offer optional slow/deep checks & live `dev:mock` preview**

Do NOT auto-run slow suites or deploy to `192.168.1.51`. Report exact pass/fail counts and offer:
- Full Vitest (`npm test` ~4–7.5 min)
- Targeted Playwright E2E (`npx playwright test e2e/alerts.spec.ts e2e/shop.spec.ts` ~3–5 min)
- OpenDesign Look Check (`390x844` & `1440x900`, light & dark)
- Interactive `npm run dev:mock` (`BypassSandbox: true` on Windows)
