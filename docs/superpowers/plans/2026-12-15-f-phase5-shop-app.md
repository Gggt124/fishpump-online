# Phase 5: Shop App (`/shop*`, F Design System) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the entire Shop App (`/shop*`) from `<OldLook>` into the **F Design System** (`<ShopF>`), implement all missing Phase 5 screens (`ShopPondsScreen`, `ShopPondScreen` + technician `Drawer`/sub-routes, `ShopRules`, `ShopCustomersScreen` + `family` invite, `ShopAlertsScreen` + `shop_ack`, `ShopSettingsScreen` + `FirmwareScreen` / `TechsScreen` / `ShopInfoEditPanel` / `RolesScreen`, `AddPondScreen`), add read-only customer preview (`/pond/:id?preview=1`), extend `mock-tb`, and pass Canvas Look Check + full verification.

**Architecture:** All `/shop*` routes move out of `<OldLook>` into a lazy-loaded `<ShopF>` route shell wrapping `<FRoot>` + `<ShellProvider kind="shop" tabs={SHOP_TABS}>`. Shop dangerous commands (`guard`, `cooling`, shop rules `1000–64999`) use `useShopSave` (`applyViaShop`), alert acknowledgment uses separate `ackShopAlarm` (`details.shop_ack`), and shop info / technician assignments sync directly with Phase 4 readers (`shop_info`, `tech`).

**Tech Stack:** React 19, React Router 8, TanStack Query 5, TypeScript, Vite 8, Tailwind v4 CSS variables (`src/styles/f/`), Vitest + Testing Library + vitest-axe, Playwright (`mock-tb`).

## Global Constraints

- **F Design System & CSS rules (`arch.test.ts`):**
  - Zero imports of `@/ui/legacy/*`, `@/screens/legacy/*`, or `@/app/theme` inside `src/screens/shop/` or `src/app/shells/ShopF.tsx`.
  - Zero hex colour literals (`#xxx`) or Tailwind palette utility classes (`bg-red-500`, `text-white`, etc.) in `src/ui/` or `src/screens/`. Use CSS tokens under `.f` in `src/styles/f/shop.css`.
  - Never spell out dangerous method names (`protection.set`, `cooling.config.set`, `protection.measure.set`, etc.) in `src/screens/` or `src/domain/`; read them via `SHOP_METHOD` (`@/domain/permissions`).
  - Only `src/tb/` and `src/shop/useShopSave.ts` may reference `applyViaShop`. Screens call `useShopSave`.
  - Only `src/app/queryKeys.ts` defines query keys (`queryKey: [...]`).
  - No UI text promises `"แจ้งเตือนบนมือถือ"` or `"2 วินาที"`.
- **Bundle budget:** `/shop*` route chunk must be dynamically imported (`lazy`) so customer initial JS stays under 250 KB gzip.
- **Language:** UI copy, labels, dialogs, notes, and error text in natural Thai per `docs/superpowers/specs/2026-12-10-f-screens.md` §7; TypeScript symbols, comments, and commits in English.
- **Git & Windows rules:** Work strictly on branch `feature/frontend-app-3a` (do not push, merge, or open PRs). Run `npm --prefix frontend-app ...`, `vitest`, `playwright`, and `git commit` with `BypassSandbox: true` on Windows.

---

## File Structure

| File | Action | Responsibility |
|---|---|---|
| `frontend-app/src/domain/rules.ts` | Modify | Add `SHOP_RULE_MIN_ID`, `SHOP_RULE_MAX_ID`, `nextShopRuleId` |
| `frontend-app/src/domain/alerts.ts` | Modify | Add `ShopAck` type and `AlertView.shopAck` parsed from `TbAlarm` |
| `frontend-app/src/domain/roles.ts` | Modify | Extend `copyToCustomers` to propagate `shop_info` alongside `name`/`phone` |
| `frontend-app/src/tb/queries.ts` | Modify | Add `TbAlarm.shopAck` (`details.shop_ack`) + `ackShopAlarm` (`POST /api/alarm`) |
| `frontend-app/src/tb/shopAdmin.ts` | Modify | Add `ShopProfile.hours`/`afterHours`, `setPondTech`, `writeCustomerShop` with `shop_info`, `inviteUser({ family })` |
| `frontend-app/src/tb/client.ts` | Modify | Expose `ackShopAlarm` and `setPondTech` on `TbClient` |
| `frontend-app/src/alerts/ack.ts` | Modify | Add `ackShopAlert` helper writing `details.shop_ack` via `tb.ackShopAlarm` |
| `frontend-app/src/alerts/useAlerts.ts` | Modify | Include `shopAck` metadata cleanly on active & cleared shop views |
| `frontend-app/src/app/queryKeys.ts` | Modify | Ensure keys exist for customer detail (`customerPonds`) or shop queries without ad-hoc arrays |
| `frontend-app/src/test/fakeTb.ts` | Modify | Track `shopAcked`, `techWrites`, `family` invites, `shop_info` writes |
| `frontend-app/e2e/mock-tb/server.mjs` | Modify | Support `POST /api/alarm` (`shop_ack`), `alarms.rules.*` `1000..64999` via `apply_request`, `tech`, `shop_info`, `family` invite |
| `frontend-app/src/styles/f/shop.css` | Create | F tokens & layout rules for Shop overview, KPIs, Bento, DataTable grid, CoolingCurveChart, Roles matrix, AddPond wizard |
| `frontend-app/src/index.css` | Modify | Import `./styles/f/shop.css` |
| `frontend-app/src/pond/preview.tsx` | Create | `PondReadOnlyProvider` & `usePondReadOnly` context for `/pond/:id?preview=1` |
| `frontend-app/src/app/shells/nav.ts` | Modify | Add `also: ['/shop/firmware']` on `SHOP_TABS` `'ร้าน'` |
| `frontend-app/src/app/shells/CustomerF.tsx` | Modify | Keep `kind="shop"` and `SHOP_TABS` when staff opens `/pond/:id?preview=1` |
| `frontend-app/src/app/shells/shopChrome.tsx` | Create | Shared Shop sidebar sections (`งานของร้าน`), store summary, un-`shopAck` bell popover, `Ctrl+K` search |
| `frontend-app/src/app/shells/ShopF.tsx` | Create | Lazy-loadable `<ShopF>` shell (`FRoot` + `ShellProvider kind="shop"`) + `RequireShop` F guard |
| `frontend-app/src/app/routes.tsx` | Modify | Move `/shop*` under lazy `<ShopF>` with nested pond/customer/alert/settings/add routes |
| `frontend-app/src/screens/pond/PondRoute.tsx` | Modify | Wire `PondReadOnlyProvider` + `"กำลังดูแบบที่ลูกค้าเห็น"` return banner on `?preview=1` |
| `frontend-app/src/screens/pond/PondScreen.tsx` & control screens | Modify | Disable interactive commands cleanly when `usePondReadOnly()` is true |
| `frontend-app/src/shop/usePondTech.ts` | Create | Hook wrapping `tb.setPondTech` + query invalidation (`snapshot`, `ponds`) |
| `frontend-app/src/screens/shop/ShopPondsScreen.tsx` | Create | F `/shop` ponds overview (Phone list + Desk `DataTable` / right panel) |
| `frontend-app/src/screens/shop/ShopPondScreen.tsx` | Modify | Migrate `/shop/pond/:deviceId` to F 4 tabs (`ภาพรวม`, `ตั้งค่าช่าง`, `บอร์ด`, `ประวัติ`) + `tech` editor + `DetailHost` |
| `frontend-app/src/screens/shop/BoardPanel.tsx` | Modify | Migrate to F `Card` + `KeyValueRow` + `Note` |
| `frontend-app/src/screens/shop/ProtectionPanel.tsx` | Modify | Migrate to F `FormFrame`/`Drawer` + `Switch` + `Dialog` + `Stepper` + live water measure |
| `frontend-app/src/screens/shop/CoolingCurveChart.tsx` | Create | Accessible F SVG cooling curve (`24°–32°`, `0–100%`) using F CSS variables |
| `frontend-app/src/screens/shop/CoolingPanel.tsx` | Modify | Migrate to F `CoolingCurveChart` + point `Stepper`s + `useShopSave` |
| `frontend-app/src/screens/shop/ShopRulesPanel.tsx` | Create | `/shop/pond/:deviceId/rules` (+ `new` & `:ruleId`) for `1000..64999` rules via `useShopSave` |
| `frontend-app/src/screens/shop/CustomersScreen.tsx` | Modify | Migrate `/shop/customers` to F (`DataTable` + `Inspector` / phone `ListRow`) |
| `frontend-app/src/screens/shop/CustomerDetailPanel.tsx` | Create | `/shop/customers/:userId` Inspector/Page with ponds + household `family` list & invite |
| `frontend-app/src/screens/shop/InviteDrawer.tsx` | Modify | Migrate add-customer & invite-family modal to F `Sheet`/`Drawer` + LAN copy button |
| `frontend-app/src/screens/shop/ShopAlertsScreen.tsx` | Create | `/shop/alerts` (`เรื่องแจ้ง` with un-`shopAck` + `ตั้งค่าแจ้งของฉัน` Telegram/prefs) |
| `frontend-app/src/screens/shop/ShopAlertDetailPanel.tsx` | Create | `/shop/alerts/:alarmId` 3-part narrative + `ackShopAlert` + call customer |
| `frontend-app/src/screens/shop/ShopSettingsScreen.tsx` | Modify | Migrate `/shop/settings` to F Phone Hub + Desktop `SettingsLayout` shell |
| `frontend-app/src/screens/shop/FirmwareScreen.tsx` | Modify | Migrate multi-board OTA updater (`/shop/settings/firmware`) + `5s` polling + cancel to F |
| `frontend-app/src/screens/shop/FirmwareSheets.tsx` | Modify | Replace legacy confirm sheet with F `Dialog` |
| `frontend-app/src/screens/shop/TechnicianAccounts.tsx` | Modify | Migrate `/shop/settings/techs` + invite drawer + delete confirm `Dialog` to F |
| `frontend-app/src/screens/shop/ShopInfoEditPanel.tsx` | Create | `/shop/settings/info` editing `name`, `phone`, `server`, `hours`, `afterHours` + `copyToCustomers` |
| `frontend-app/src/screens/shop/RolesScreen.tsx` | Create | `/shop/settings/roles` static capability matrix from `ROLE_ROWS` + counts |
| `frontend-app/src/screens/shop/AddPondScreen.tsx` | Modify | Migrate 4-step add-pond wizard (`/shop/add`) to F + `useUnsavedGuard` |
| `frontend-app/src/arch.test.ts` | Modify | Enforce F-only imports check on `screens/shop/` and `app/shells/ShopF.tsx` |
| `frontend-app/e2e/shop.spec.ts` | Modify | Update E2E specs for `<ShopF>` + add Phase 5 scenarios at `390`, `768`, `1440` |
| `docs/backlog/after-frontend.md` | Modify | Append Phase 5 `192.168.1.51` + Rule Chain verification items |

---

### Task 1: Shop Domain & ThingsBoard/Mock Contracts

**Files:**
- Modify: `frontend-app/src/domain/rules.ts`, `frontend-app/src/domain/rules.test.ts`
- Modify: `frontend-app/src/domain/alerts.ts`, `frontend-app/src/domain/alerts.test.ts`
- Modify: `frontend-app/src/domain/roles.ts`, `frontend-app/src/domain/roles.test.ts`
- Modify: `frontend-app/src/tb/queries.ts`, `frontend-app/src/tb/queries.test.ts`
- Modify: `frontend-app/src/tb/shopAdmin.ts`, `frontend-app/src/tb/shopAdmin.test.ts`
- Modify: `frontend-app/src/tb/client.ts`
- Modify: `frontend-app/src/alerts/ack.ts`, `frontend-app/src/alerts/ack.test.ts`, `frontend-app/src/alerts/useAlerts.ts`
- Modify: `frontend-app/src/test/fakeTb.ts`
- Modify: `frontend-app/e2e/mock-tb/server.mjs`

**Interfaces:**
- Produces:
  - `SHOP_RULE_MIN_ID = 1000`, `SHOP_RULE_MAX_ID = 64_999`, `nextShopRuleId(rules: AlarmRule[]): number | null` in `@/domain/rules`
  - `ShopAck = { by: string; name: string; at: number }`, `TbAlarm.shopAck: ShopAck | null`, `AlertView.shopAck: ShopAck | null`
  - `tb.ackShopAlarm(alarm: TbAlarm, by: { id: string; name: string }): Promise<void>` and `ackShopAlert(tb, alarm, by)` in `@/alerts/ack`
  - `ShopProfile = { name: string | null; phone: string | null; server: string | null; hours?: string | null; afterHours?: string | null }`
  - `tb.setPondTech(deviceId: string, tech: { name: string | null; phone: string | null }): Promise<void>`
  - `tb.writeCustomerShop(customerId: string, p: { name: string | null; phone: string | null; info?: { since?: string | null; hours?: string | null; afterHours?: string | null } }): Promise<void>`
  - `tb.inviteUser(u: { email: string; firstName: string | null; customerId?: string; technician?: boolean; family?: boolean })`

- [ ] **Step 1: Write failing unit tests for shop rule IDs, `shop_ack`, `shop_info` & `tech`, and `family` invites**

Add tests in `src/domain/rules.test.ts`, `src/tb/queries.test.ts`, `src/alerts/ack.test.ts`, and `src/tb/shopAdmin.test.ts`:

```ts
// src/domain/rules.test.ts
test('nextShopRuleId starts at 1000 and increments within 1000..64999', () => {
  expect(nextShopRuleId([])).toBe(1000)
  expect(nextShopRuleId([{ id: 13, name: 'x', enabled: true, signal: 'pt100_temp_c', condition: 'above', severity: 'warning' }])).toBe(1000)
  expect(nextShopRuleId([{ id: 1005, name: 's', enabled: true, signal: 'water_ph', condition: 'above', severity: 'warning' }])).toBe(1006)
  expect(nextShopRuleId([{ id: 64999, name: 'max', enabled: true, signal: 'water_ph', condition: 'above', severity: 'warning' }])).toBeNull()
})

// src/tb/queries.test.ts
test('ackShopAlarm posts details.shop_ack without touching acknowledged', async () => {
  const { ff, tb } = mk()
  ff.push(200, {})
  const alarm: TbAlarm = {
    id: 'al1', type: 'rule_2', severity: 'CRITICAL', acknowledged: false, startTs: 1000,
    name: 'น้ำร้อน', ruleId: 2, deviceId: 'dev1', signal: 'pt100_temp_c', value: 31, status: 'ACTIVE', clearTs: null, shopAck: null,
  }
  await tb.ackShopAlarm(alarm, { id: 'u2', name: 'ช่างเอก' })
  expect(ff.calls[0].path).toBe('/api/alarm')
  const sent = ff.calls[0].body as Record<string, unknown>
  expect((sent.details as Record<string, unknown>).shop_ack).toMatchObject({ by: 'u2', name: 'ช่างเอก' })
  expect(sent.acknowledged).toBe(false)
})

// src/tb/shopAdmin.test.ts
test('setPondTech writes SERVER_SCOPE tech attribute and inviteUser sets family role', async () => {
  const { ff, tb } = mk()
  ff.push(200, {}) // POST SERVER_SCOPE
  await tb.setPondTech('d1', { name: 'ช่างเอก', phone: '0891112222' })
  expect(ff.calls[0].path).toBe('/api/plugins/telemetry/DEVICE/d1/SERVER_SCOPE')
  expect(ff.calls[0].body).toEqual({ tech: { name: 'ช่างเอก', phone: 'tel:0891112222' } })
})
```

- [ ] **Step 2: Run targeted tests to verify they fail**

Run (with `BypassSandbox: true`):
`npx --prefix frontend-app vitest run src/domain/rules.test.ts src/tb/queries.test.ts src/alerts/ack.test.ts src/tb/shopAdmin.test.ts`
Expected: FAIL (`nextShopRuleId`, `ackShopAlarm`, `setPondTech` not defined).

- [ ] **Step 3: Implement domain, `tb/`, `alerts/`, `fakeTb`, and `mock-tb/server.mjs` contracts**

1. In `src/domain/rules.ts`:
```ts
export const SHOP_RULE_MIN_ID = 1000
export const SHOP_RULE_MAX_ID = 64_999

export function nextShopRuleId(rules: Pick<AlarmRule, 'id'>[]): number | null {
  let maxId = SHOP_RULE_MIN_ID - 1
  for (const r of rules) {
    if (typeof r.id === 'number' && Number.isInteger(r.id) && r.id >= SHOP_RULE_MIN_ID && r.id <= SHOP_RULE_MAX_ID) {
      if (r.id > maxId) maxId = r.id
    }
  }
  return maxId >= SHOP_RULE_MAX_ID ? null : maxId + 1
}
```
2. In `src/tb/queries.ts` & `src/domain/alerts.ts`:
- Add `export interface ShopAck { by: string; name: string; at: number }`.
- Parse `details.shop_ack` cleanly in `toAlarm(a)` and pass `shopAck` into `AlertView`.
- Add `ackShopAlarm(alarm: TbAlarm, by: { id: string; name: string }): Promise<void>` in `createQueries`:
```ts
async ackShopAlarm(alarm: TbAlarm, by: { id: string; name: string }): Promise<void> {
  const details: Record<string, unknown> = {
    ...(alarm.name ? { name: alarm.name } : {}),
    ...(alarm.ruleId !== null ? { rule_id: alarm.ruleId } : {}),
    ...(alarm.signal ? { signal: alarm.signal } : {}),
    ...(alarm.value !== null ? { value: alarm.value } : {}),
    shop_ack: { by: by.id, name: by.name, at: Date.now() },
  }
  const res = await http.post('/api/alarm', {
    id: { id: alarm.id, entityType: 'ALARM' },
    originator: { id: alarm.deviceId, entityType: 'DEVICE' },
    type: alarm.type,
    severity: alarm.severity,
    status: alarm.status === 'CLEARED' ? 'CLEARED_UNACK' : 'ACTIVE_UNACK',
    acknowledged: alarm.acknowledged,
    startTs: alarm.startTs,
    ...(alarm.clearTs !== null ? { clearTs: alarm.clearTs } : {}),
    details,
  })
  if (res.status < 200 || res.status >= 300) throw new HttpError(res.status, res.body)
}
```
3. In `src/alerts/ack.ts`:
```ts
export async function ackShopAlert(tb: TbClient, alarm: TbAlarm, by: { id: string; name: string }): Promise<AckOutcome> {
  try {
    await tb.ackShopAlarm(alarm, by)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof HttpError && e.status !== 0 ? 'rpc_failed' : 'network' }
  }
}
```
4. In `src/tb/shopAdmin.ts`, `src/tb/client.ts`, `src/domain/roles.ts`:
- Extend `ShopProfile` with `hours?: string | null; afterHours?: string | null` (`shop_hours`, `shop_after_hours` on `PROFILE_ASSET` `PROFILE_KEYS`).
- Extend `writeCustomerShop(customerId, p)` to optionally merge `shop_info: { ...(p.info.since ? { since: p.info.since } : {}), hours: p.info.hours ?? '', after_hours: p.info.afterHours ?? '' }` when `p.info` is provided.
- Add `setPondTech(deviceId, tech)` posting `{ tech: { name: tech.name?.trim() || '', phone: phoneToAttr(tech.phone) } }` to `/api/plugins/telemetry/DEVICE/${deviceId}/SERVER_SCOPE`.
- Extend `inviteUser`: when `u.customerId` and `u.family`, include `additionalInfo: { fishpump_role: 'family' }`.
5. Update `src/test/fakeTb.ts` (`shopAcked`, `techWrites`, `invitedUsers`, mock `ackShopAlarm` & `setPondTech`) and `e2e/mock-tb/server.mjs` (`POST /api/alarm` merging `details.shop_ack`, `apply_request` shop asset allowing `alarms.rules.set/delete` with `1000..64999` IDs, `tech` on Device `SERVER_SCOPE`, `shop_info` on Customer/Asset `SERVER_SCOPE`, and `fishpump_role: 'family'` preservation).

- [ ] **Step 4: Run tests to verify all unit suites pass**

Run (with `BypassSandbox: true`):
`npx --prefix frontend-app vitest run src/domain/rules.test.ts src/domain/alerts.test.ts src/domain/roles.test.ts src/tb/queries.test.ts src/alerts/ack.test.ts src/tb/shopAdmin.test.ts`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit Task 1**

```bash
git add frontend-app/src/domain/rules.ts frontend-app/src/domain/rules.test.ts frontend-app/src/domain/alerts.ts frontend-app/src/domain/alerts.test.ts frontend-app/src/domain/roles.ts frontend-app/src/domain/roles.test.ts frontend-app/src/tb/queries.ts frontend-app/src/tb/queries.test.ts frontend-app/src/tb/shopAdmin.ts frontend-app/src/tb/shopAdmin.test.ts frontend-app/src/tb/client.ts frontend-app/src/alerts/ack.ts frontend-app/src/alerts/ack.test.ts frontend-app/src/alerts/useAlerts.ts frontend-app/src/test/fakeTb.ts frontend-app/e2e/mock-tb/server.mjs
git commit -m "feat(shop): add phase 5 contracts for shop_ack, shop rules, pond tech, shop_info, and family invite"
```

---

### Task 2: `<ShopF>` Shell, Routing, Read-Only Customer Preview & F Shop CSS

**Files:**
- Create: `frontend-app/src/styles/f/shop.css`
- Modify: `frontend-app/src/index.css`
- Create: `frontend-app/src/pond/preview.tsx`
- Create: `frontend-app/src/app/shells/shopChrome.tsx`
- Create: `frontend-app/src/app/shells/ShopF.tsx`
- Create: `frontend-app/src/app/shells/ShopF.test.tsx`
- Modify: `frontend-app/src/app/shells/nav.ts`
- Modify: `frontend-app/src/app/shells/CustomerF.tsx`
- Modify: `frontend-app/src/app/routes.tsx`
- Modify: `frontend-app/src/screens/pond/PondRoute.tsx`, `frontend-app/src/screens/pond/PondScreen.tsx`, `frontend-app/src/screens/pond/PumpScreen.tsx`, `frontend-app/src/screens/pond/CoolingScreen.tsx`, `frontend-app/src/screens/pond/WashScreen.tsx`

**Interfaces:**
- Consumes: `AppShell`, `SHOP_TABS`, `useShopPonds`, `useActiveAlerts`, `useShopProfile`, `useCustomers`
- Produces:
  - `ShopF` lazy route layout + `RequireShop`
  - `PondReadOnlyProvider({ readOnly, pondId, children })` & `usePondReadOnly(): { readOnly: boolean; shopPondTo: string | null }`

- [ ] **Step 1: Write failing tests for `<ShopF>` shell chrome and read-only `/pond/:id?preview=1` mode**

Create `src/app/shells/ShopF.test.tsx` testing:
1. Owner renders `SHOP_TABS` (`บ่อ`, `ลูกค้า`, `แจ้งเตือน`, `ร้าน`), sidebar section `งานของร้าน` (`อัปเดตบอร์ด`, `เพิ่มบ่อ`, `การแจ้งเตือนของฉัน`), and bell popover showing un-`shopAck` alarms (`"ยังไม่มีใครรับทราบ"`).
2. Staff user navigating to `/pond/d1?preview=1` sees `"กำลังดูหน้าบ่อแบบที่ลูกค้าเห็น"` banner + link back to `/shop/pond/d1`, keeps `SHOP_TABS`, and sees pump/chiller/wash command switches disabled.

- [ ] **Step 2: Run test to verify it fails**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/app/shells/ShopF.test.tsx`
Expected: FAIL (`ShopF` and `preview` missing).

- [ ] **Step 3: Implement `<ShopF>`, `shopChrome.tsx`, `shop.css`, `preview.tsx`, and wire lazy `/shop*` routes**

1. Add `also: ['/shop/firmware']` to the `'ร้าน'` item of `SHOP_TABS` in `src/app/shells/nav.ts`.
2. Create `src/pond/preview.tsx`:
```tsx
import { createContext, useContext, type ReactNode } from 'react'

export interface PondPreviewState {
  readOnly: boolean
  shopPondTo: string | null
}

const Ctx = createContext<PondPreviewState>({ readOnly: false, shopPondTo: null })

export function PondReadOnlyProvider({ readOnly, pondId, children }: { readOnly: boolean; pondId: string; children: ReactNode }) {
  return <Ctx.Provider value={{ readOnly, shopPondTo: readOnly ? `/shop/pond/${pondId}` : null }}>{children}</Ctx.Provider>
}

export function usePondReadOnly() {
  return useContext(Ctx)
}
```
3. In `src/app/shells/CustomerF.tsx`, check `useSearchParams()` (`preview === '1'`) when `staff`: pass `tabs={SHOP_TABS}` when in preview mode. In `PondRoute.tsx`, wrap `<PondOpen>` in `<PondReadOnlyProvider>` and render an `AlertStrip` banner (`"กำลังดูหน้าบ่อแบบที่ลูกค้าเห็น (ดูอย่างเดียว)"` + `"กลับหน้าบ่อร้าน"`) above `<PondScreen />`. In `PondScreen.tsx`, `PumpScreen.tsx`, `CoolingScreen.tsx`, and `WashScreen.tsx`, pass `disabled={readOnly || ...}` on interactive command buttons/switches.
4. Create `src/app/shells/shopChrome.tsx` building shop sidebar store box (`{shop.name}`, `{ponds.length} บ่อ · {customers.length} ราย`), `navSections` (`งานของร้าน`: `อัปเดตบอร์ด` + outdated badge, `เพิ่มบ่อ`, `การแจ้งเตือนของฉัน`), global `Ctrl+K` search across ponds/customers/alerts, and `bell` state counting active alarms where `a.shopAck === null` (`useShopBellPopover`).
5. Create `src/app/shells/ShopF.tsx` wrapping `<FRoot>` + `<ShellProvider kind="shop" tabs={SHOP_TABS} ...>` + lazy router module export in `src/app/routes.tsx` moving `/shop`, `/shop/ponds`, `/shop/pond/:deviceId/*`, `/shop/customers/*`, `/shop/alerts/*`, `/shop/add`, `/shop/settings/*`, `/shop/firmware` out of `<OldLook>`.
6. Create `src/styles/f/shop.css` (using semantic F tokens `--bg`, `--card`, `--card2`, `--bdr`, `--ink`, `--ink2`, `--blue`, `--ok`, `--warn`, `--bad`, `--off`) and import it in `src/index.css`.

- [ ] **Step 4: Run tests to verify `ShopF.test.tsx` and customer pond tests pass**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/app/shells/ShopF.test.tsx src/screens/pond/pond.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add frontend-app/src/styles/f/shop.css frontend-app/src/index.css frontend-app/src/pond/preview.tsx frontend-app/src/app/shells/nav.ts frontend-app/src/app/shells/shopChrome.tsx frontend-app/src/app/shells/ShopF.tsx frontend-app/src/app/shells/ShopF.test.tsx frontend-app/src/app/shells/CustomerF.tsx frontend-app/src/app/routes.tsx frontend-app/src/screens/pond/
git commit -m "feat(shop): add lazy ShopF shell, chrome navigation, and read-only customer preview mode"
```

---

### Task 3: Shop Ponds Overview `/shop` (`ShopPondsScreen`)

**Files:**
- Create: `frontend-app/src/screens/shop/ShopPondsScreen.tsx`
- Modify: `frontend-app/src/app/routes.tsx` (point `/shop` index to `ShopPondsScreen`, keep `/shop/ponds` redirect)
- Create/Update Test: `frontend-app/src/screens/shop/overview.test.tsx`

**Interfaces:**
- Consumes: `useShopPonds`, `useActiveAlerts`, `ackShopAlert`, `PageFrame`, `PageHeader`, `FilterTile`, `DataTable`, `List`, `ListRow`, `AlertStrip`, `Badge`, `Button`, `Empty`
- Produces: `ShopPondsScreen` covering `phone`, `narrow`, `desk` layouts

- [ ] **Step 1: Write failing tests for F `/shop` overview across `phone`, `narrow`, `desk`**

Update `src/screens/shop/overview.test.tsx` covering:
- 4 `FilterTile` filters toggling on tap/untap (`อันตราย`, `เตือน`, `ไม่ตอบ`, `ปกติ`).
- Outdated firmware banner (`"บอร์ดรุ่นใหม่ ..."` + `"อัปเดต"` button to `/shop/settings/firmware`).
- Phone: priority `"ต้องดูก่อน"`, `"ปกติ"` collapsed to 5 rows + `"ดูทุกบ่อ"` button expanding all rows, empty & no-match states.
- Desk & Narrow: `DataTable` hiding `"ติดต่อล่าสุด"` and `"รุ่นบอร์ด"` on `narrow` (`hideNarrow: true`), right/bottom panel `"ต้องดูตอนนี้ · n"` with `"เปิดบ่อ"` link and `"รับทราบ"` button calling `tb.ackShopAlarm`.

- [ ] **Step 2: Run test to verify failure**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/screens/shop/overview.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `ShopPondsScreen.tsx` using F components and wire `/shop`**

- Use `PageFrame` + `useShopChrome` so `AppBar`/`TopBar` and Bell Popover work identically across tabs.
- Implement `FilterTile` bar (`bad`, `warn`, `off`, `ok`) updating active filter state (`null` when clicked twice).
- Implement Phone grouped `List` (`ต้องดูก่อน` sorted by `shopOrder`, `ปกติ` sliced to `5` unless `showAll` toggled).
- Implement Narrow/Desk `DataTable` (`บ่อ`, `สถานะ`, `น้ำ`, `pH`, `ปั๊มน้ำ`, `ติดต่อล่าสุด` [`hideNarrow`], `รุ่นบอร์ด` [`hideNarrow`]) + side column (`ต้องดูตอนนี้` with `"เปิดบ่อ"` + `"รับทราบ"`, and `"เหตุการณ์ล่าสุด · ทุกบ่อ"`).

- [ ] **Step 4: Run `overview.test.tsx` + axe checks**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/screens/shop/overview.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add frontend-app/src/screens/shop/ShopPondsScreen.tsx frontend-app/src/screens/shop/overview.test.tsx frontend-app/src/app/routes.tsx
git commit -m "feat(shop): migrate ponds overview /shop screen to F components"
```

---

### Task 4: Shop Pond Detail `/shop/pond/:deviceId` & Tech Edit Drawers (`guard`, `cooling`, `rules`, `tech`)

**Files:**
- Create: `frontend-app/src/shop/usePondTech.ts`
- Create: `frontend-app/src/screens/shop/CoolingCurveChart.tsx`
- Create: `frontend-app/src/screens/shop/ShopRulesPanel.tsx`
- Modify: `frontend-app/src/screens/shop/ShopPondScreen.tsx`
- Modify: `frontend-app/src/screens/shop/BoardPanel.tsx`
- Modify: `frontend-app/src/screens/shop/ProtectionPanel.tsx`
- Modify: `frontend-app/src/screens/shop/CoolingPanel.tsx`
- Modify/Create Tests: `frontend-app/src/screens/shop/shopPond.test.tsx`, `frontend-app/src/screens/shop/shopRules.test.tsx`

**Interfaces:**
- Consumes: `PondLiveProvider`, `DetailHost`, `Tabs`, `Drawer`, `Stepper`, `Switch`, `Card`, `KeyValueRow`, `StatusHero`, `MiniChart`, `useShopSave`, `nextShopRuleId`, `SHOP_METHOD`, `pondTech`
- Produces:
  - `ShopPondScreen` with 4 tabs (`ภาพรวม`, `ตั้งค่าช่าง`, `บอร์ด`, `ประวัติ`) + child routes (`guard`, `cooling`, `rules`, `rules/new`, `rules/:ruleId`)
  - `usePondTech(deviceId)` saving `tb.setPondTech`
  - `CoolingCurveChart({ points, minOffSec })`

- [ ] **Step 1: Write failing tests for Shop Pond 4 tabs, `tech` edit, `guard` Drawer/page, `cooling` curve chart, and `shop` rules (`1000..64999`)**

Write unit/screen tests verifying:
1. All 4 tabs render F views (`ภาพรวม` unlock/telemetry/devices/24h MiniChart, `ตั้งค่าช่าง` split into `ช่างตั้ง` + `ลูกค้าตั้งเอง · ดูอย่างเดียว` + edit `ช่างประจำบ่อ` calling `tb.setPondTech`, `บอร์ด`, `ประวัติ` 7-day timeline).
2. `"ดูแบบที่ลูกค้าเห็น"` links to `/pond/:id?preview=1`.
3. Opening `guard`, `cooling`, `rules` renders full child route on `phone` and `Drawer` on `desk`.
4. `ShopGuardPanel`: disabling protection opens confirmation `Dialog`, measurement flow sends `SHOP_METHOD.measure` via `useShopSave`, save sends `SHOP_METHOD.protection` via `useShopSave`.
5. `ShopCoolingPanel`: renders SVG `CoolingCurveChart` (`24°–32°` / `0–100%`), adds/edits/removes points, saves `SHOP_METHOD.cooling` via `useShopSave`.
6. `ShopRulesPanel`: creates rule ID `1000+` via `useShopSave` (`alarms.rules.set`) and deletes via confirm `Dialog` (`alarms.rules.delete`).
7. When board is offline, all command/save controls are disabled.

- [ ] **Step 2: Run tests to verify failure**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/screens/shop/shopPond.test.tsx src/screens/shop/shopRules.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `usePondTech`, `CoolingCurveChart`, `ShopRulesPanel`, and F migrations of `ShopPondScreen`, `BoardPanel`, `ProtectionPanel`, `CoolingPanel`**

- Wrap `ShopPondScreen` in `<PondLiveProvider>` + `<DetailHost>` so nested routes (`guard`, `cooling`, `rules`, `rules/new`, `rules/:ruleId`) stay live and render in `Drawer` on `narrow`/`desk` and in-place via `FormFrame`/`DetailFrame` on `phone`.
- Implement `CoolingCurveChart.tsx` as pure SVG (`0..100%` Y axis, `24°..32°` X axis) using CSS tokens (`--blue`, `--bdr`, `--ink2`) with accessible `role="img"` summary & tabular point editor below.
- Implement `ShopRulesPanel.tsx` using `ruleOwner(r) === 'shop'`, `nextShopRuleId(rules)`, `formToRule(form)`, `useShopSave`, and `Dialog` confirmation on delete.
- Implement `usePondTech(deviceId)` with inline `tech.name` + `tech.phone` form inside `ตั้งค่าช่าง` tab saving via `tb.setPondTech` + toast `"บันทึกช่างประจำบ่อแล้ว"`.

- [ ] **Step 4: Run tests to verify `shopPond.test.tsx` and `shopRules.test.tsx` pass**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/screens/shop/shopPond.test.tsx src/screens/shop/shopRules.test.tsx`
Expected: PASS (0 axe violations).

- [ ] **Step 5: Commit Task 4**

```bash
git add frontend-app/src/shop/usePondTech.ts frontend-app/src/screens/shop/CoolingCurveChart.tsx frontend-app/src/screens/shop/ShopRulesPanel.tsx frontend-app/src/screens/shop/ShopPondScreen.tsx frontend-app/src/screens/shop/BoardPanel.tsx frontend-app/src/screens/shop/ProtectionPanel.tsx frontend-app/src/screens/shop/CoolingPanel.tsx frontend-app/src/screens/shop/shopPond.test.tsx frontend-app/src/screens/shop/shopRules.test.tsx
git commit -m "feat(shop): migrate shop pond detail, guard, cooling curve, tech assignment, and shop rules to F"
```

---

### Task 5: Customers `/shop/customers` & Customer Detail + Family Invite

**Files:**
- Create: `frontend-app/src/screens/shop/CustomerDetailPanel.tsx`
- Modify: `frontend-app/src/screens/shop/CustomersScreen.tsx`
- Modify: `frontend-app/src/screens/shop/InviteDrawer.tsx`
- Modify: `frontend-app/src/screens/shop/inviteRecovery.tsx`
- Modify Test: `frontend-app/src/screens/shop/customers.test.tsx`

**Interfaces:**
- Consumes: `DataTable`, `Inspector`, `List`, `ListRow`, `Sheet`, `Drawer`, `TextField`, `OptionRow`, `Button`, `Note`, `tb.inviteUser`, `tb.activationLink`, `tb.resendInvite`
- Produces: `CustomersScreen`, `CustomerDetailPanel` (`/shop/customers/:userId`), F `InviteSheet`/`Drawer` supporting `addCustomer` and `inviteFamily`

- [ ] **Step 1: Write failing tests for Customers list, detail, `family` invite, and LAN copy-link**

Test in `customers.test.tsx`:
- Renders `ListRow` on `phone`, `DataTable` + `Inspector` on `desk` / `Drawer` on `narrow`.
- Search filters by customer name, phone, or email.
- Adding a customer creates customer + user and copies link via clipboard button (no raw link URL text displayed on screen).
- Inside Customer Detail (`/shop/customers/:userId`): displays assigned ponds linking to `/shop/pond/:id`, lists `"คนที่ดูบ่อได้"`, triggers `"เชิญคนในบ้าน"` calling `tb.inviteUser({ ..., customerId, family: true })`.

- [ ] **Step 2: Run test to verify failure**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/screens/shop/customers.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `CustomersScreen`, `CustomerDetailPanel`, and F `InviteDrawer` / `inviteRecovery`**

- Keep the LAN-safe clipboard helper (`execCommand('copy')` fallback when `navigator.clipboard` is missing on HTTP LAN).
- Never render the raw activation URL string on screen — show `"คัดลอกลิงก์เปิดบัญชี"` button + success copy note/toast `"คัดลอกแล้ว"`.

- [ ] **Step 4: Run `customers.test.tsx` to verify pass**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/screens/shop/customers.test.tsx`
Expected: PASS (all 3 layouts + axe).

- [ ] **Step 5: Commit Task 5**

```bash
git add frontend-app/src/screens/shop/CustomersScreen.tsx frontend-app/src/screens/shop/CustomerDetailPanel.tsx frontend-app/src/screens/shop/InviteDrawer.tsx frontend-app/src/screens/shop/inviteRecovery.tsx frontend-app/src/screens/shop/customers.test.tsx
git commit -m "feat(shop): migrate customers, customer detail inspector, and family invite to F"
```

---

### Task 6: Shop Alerts `/shop/alerts` & `/shop/alerts/:alarmId` (`shop_ack`)

**Files:**
- Create: `frontend-app/src/screens/shop/ShopAlertsScreen.tsx`
- Create: `frontend-app/src/screens/shop/ShopAlertDetailPanel.tsx`
- Create Test: `frontend-app/src/screens/shop/shopAlerts.test.tsx`

**Interfaces:**
- Consumes: `useAlerts`, `ackShopAlert`, `useNotify`, `useNotifyWrite`, `Tabs`, `DataTable`, `Inspector`, `DetailFrame`, `List`, `ListRow`, `Note`, `Button`
- Produces: `ShopAlertsScreen` (`/shop/alerts`), `ShopAlertDetailPanel` (`/shop/alerts/:alarmId`)

- [ ] **Step 1: Write failing tests for Shop Alerts feed, `shop_ack`, and Personal Channels tab**

Test in `shopAlerts.test.tsx`:
- Groups un-`shopAck` alarms under `"ยังไม่มีใครรับทราบ · n"` even if customer already `acknowledged`.
- Pressing `"รับทราบ"` in detail panel calls `tb.ackShopAlarm` (`details.shop_ack`), **not** `tb.ackAlarm` or `tb.rpc('alarms.ack')`, and shows `"ร้านรับทราบแล้ว ลูกค้ายังเห็นเรื่องนี้เป็นเรื่องใหม่จนกว่าจะกดเอง"`.
- `"ตั้งค่าแจ้งของฉัน"` tab links Telegram and saves level/quiet preferences via `notify` client with shop sample copy + Telegram preview on `desk`.

- [ ] **Step 2: Run test to verify failure**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/screens/shop/shopAlerts.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `ShopAlertsScreen.tsx` and `ShopAlertDetailPanel.tsx`**

- Use `Tabs` (`เรื่องแจ้ง` · `ตั้งค่าแจ้งของฉัน`).
- On `desk`, split `เรื่องแจ้ง` into `DataTable` + `Inspector`; on `phone`, list groups navigating to `/shop/alerts/:alarmId`.
- Provide graceful `Note` when `fp-notify` is unavailable without breaking the alert feed.

- [ ] **Step 4: Run `shopAlerts.test.tsx` to verify pass**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/screens/shop/shopAlerts.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit Task 6**

```bash
git add frontend-app/src/screens/shop/ShopAlertsScreen.tsx frontend-app/src/screens/shop/ShopAlertDetailPanel.tsx frontend-app/src/screens/shop/shopAlerts.test.tsx
git commit -m "feat(shop): add F shop alerts feed, shop_ack detail panel, and staff channels tab"
```

---

### Task 7: Shop Settings Hub, Firmware Multi-Updater, Techs, Shop Info (`shop_info`), Roles & Add Pond Wizard

**Files:**
- Modify: `frontend-app/src/screens/shop/ShopSettingsScreen.tsx`
- Modify: `frontend-app/src/screens/shop/FirmwareScreen.tsx`
- Modify: `frontend-app/src/screens/shop/FirmwareSheets.tsx`
- Modify: `frontend-app/src/screens/shop/TechnicianAccounts.tsx`
- Create: `frontend-app/src/screens/shop/ShopInfoEditPanel.tsx`
- Create: `frontend-app/src/screens/shop/RolesScreen.tsx`
- Modify: `frontend-app/src/screens/shop/AddPondScreen.tsx`
- Modify: `frontend-app/src/arch.test.ts` (add `shop` to F-only `screens/` guard + ensure `ShopF.tsx` has zero legacy imports)
- Update/Add Tests: `shopSettings.test.tsx`, `firmware.test.tsx`, `addPond.test.tsx`, `roles.test.tsx`, `shell.test.tsx`

**Interfaces:**
- Consumes: `SettingsLayout`, `SettingsNav`, `SettingsCard`, `SettingsPane`, `ROLE_ROWS`, `copyToCustomers`, `useShopProfile`, `useUnsavedGuard`, `Progress`, `Checkbox`, `Dialog`, `SaveBar`, `DisplayScreen`, `PasswordPanel`
- Produces: Complete `/shop/settings*` suite, `/shop/settings/roles`, `/shop/settings/info` (editing `shop_info` `hours`/`afterHours`), `/shop/add` 4-step F wizard, and full `arch.test.ts` compliance for all `screens/shop/`

- [ ] **Step 1: Write failing tests for F Shop Settings hub/nav, owner-only locks, Firmware batch updater, Shop Info `shop_info`, Roles matrix, Add Pond 4 steps, and `arch.test.ts`**

Test across `shopSettings.test.tsx`, `firmware.test.tsx`, `roles.test.tsx`, `addPond.test.tsx`, `shell.test.tsx`:
1. `technician` sees lock indicators on `ช่างในร้าน` & `ข้อมูลร้าน`; pressing them shows Toast `"เฉพาะเจ้าของร้าน"` and does not navigate; `owner` opens both freely.
2. `FirmwareScreen`: `"เลือกทุกบ่อที่ยังเก่า"`, offline boards disabled, `SaveBar` -> confirm `Dialog` -> `5s` progress polling -> `"ยกเลิก"` keeps already-updating boards noted cleanly.
3. `ShopInfoEditPanel`: saves `name`, `phone`, `server`, `hours`, `afterHours` and propagates via `copyToCustomers` (`writeCustomerShop`).
4. `RolesScreen`: renders `ROLE_ROWS` table + live account counts.
5. `AddPondScreen`: 4-step `Progress`, inline new-customer sheet, masked provisioning secrets with reveal/copy, live wait polling, skip-range warning, `useUnsavedGuard` exit prompt.
6. `arch.test.ts`: passes with `^screens\/(pond|settings|start|shop)\/`.

- [ ] **Step 2: Run tests to verify failure**

Run (`BypassSandbox: true`): `npx --prefix frontend-app vitest run src/screens/shop/shopSettings.test.tsx src/screens/shop/firmware.test.tsx src/screens/shop/addPond.test.tsx src/screens/shop/shell.test.tsx src/arch.test.ts`
Expected: FAIL.

- [ ] **Step 3: Migrate Shop Settings, Firmware, Techs, AddPond, and create `ShopInfoEditPanel` + `RolesScreen` + update `arch.test.ts`**

- Cleanly remove unused legacy helpers in `src/screens/shop/parts.tsx` (or delete if superseded cleanly without breaking other imports; keep `ShopShell.tsx` / `useAddCustomer.ts` / `useDraft.ts` clean or folded into F utilities so zero dead legacy imports trigger `arch.test.ts`).
- Ensure desktop `SettingsPane` wraps `ShopSettingsScreen` sub-views cleanly just like Phase 4 customer settings.

- [ ] **Step 4: Run all unit + arch tests**

Run (`BypassSandbox: true`):
`npx --prefix frontend-app vitest run src/screens/shop/ src/arch.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 7**

```bash
git add frontend-app/src/screens/shop/ frontend-app/src/arch.test.ts
git commit -m "feat(shop): migrate shop settings, firmware updater, techs, roles, shop_info, and add-pond wizard to F"
```

---

### Task 8: Playwright E2E, Canvas Look Check (`F-ShopPhone` & `F-ShopDesk`), Backlog & Final Verification

**Files:**
- Modify: `frontend-app/e2e/shop.spec.ts`
- Modify: `docs/backlog/after-frontend.md`
- Artifact check: compare live screenshots (`390x844` & `1440x900`, light & dark) against `design/canvas/project/F-ShopPhone.dc.html` & `F-ShopDesk.dc.html` via `design/canvas/shoot.mjs`

- [ ] **Step 1: Update & expand Playwright E2E specs in `frontend-app/e2e/shop.spec.ts`**

Cover:
1. `O1`: Pond list on `1440x900` (`DataTable`), search customer/pond, `390x844` phone `ListRow`, `768x1024` narrow layout.
2. `O2`/`O2b`/`O2c`: Shop Pond guard (`Drawer` on desk, page on phone), live water measure, timeout unknown-result message via `useShopSave`.
3. `O3`: Cooling curve chart & point edit via `useShopSave`.
4. `O4`: Shop alerts `details.shop_ack` (verifying customer alarm stays unacknowledged) + Bell popover count.
5. `O5`: Shop rules (`1000+`) create & delete via `useShopSave`, verifying `"ร้านตั้งไว้"` visibility on customer side.
6. `O6`: Customer detail + `"เชิญคนในบ้าน"` (`family`) + LAN copy link + verify family user login bypasses `/start` and cannot edit customer rules.
7. `O7`: `"ดูแบบที่ลูกค้าเห็น"` (`/pond/:id?preview=1`) banner + disabled controls + return to `/shop/pond/:id`.
8. `O8`: Multi-board `/shop/settings/firmware`, owner-only lock/toast for technician, `shop_info` + `tech` write visible in customer `/settings/:id/shop`, and 4-step `/shop/add`.

- [ ] **Step 2: Run E2E suites**

Run (`BypassSandbox: true`):
`npx --prefix frontend-app playwright test e2e/shop.spec.ts e2e/pond.spec.ts e2e/alerts.spec.ts e2e/settings.spec.ts e2e/layout.spec.ts e2e/login.spec.ts`
Expected: PASS (0 uncaught page errors).

- [ ] **Step 3: Perform Mandatory Canvas Look Check (`AGENTS.md`)**

1. Run `design/canvas/shoot.mjs` to capture reference shots of `F-ShopPhone.dc.html` (`390x844`) and `F-ShopDesk.dc.html` (`1440x900`) in light & dark themes (ponds list, shop pond detail, guard/cooling drawer, customers, shop alerts, shop settings, firmware, roles, add pond).
2. Capture matching live Playwright screenshots of `<ShopF>` (`390x844` & `1440x900`, light & dark) against `dev:mock` / `mock-tb`.
3. Inspect rendered screenshots side-by-side (`read_file`), fix any genuine visual, layout, contrast, overflow, or Thai copy mismatches cleanly, and re-shoot affected views.

- [ ] **Step 4: Update `docs/backlog/after-frontend.md` with Phase 5 `192.168.1.51` items**

Append `### งาน Phase 5 — แอปร้าน (<ShopF>) (192.168.1.51 + ThingsBoard CE 4.3.1)` checklist:
- Confirm `POST /api/alarm` (`details.shop_ack`) works on CE 4.3.1 for `TENANT_ADMIN` without altering customer `acknowledged` or board state.
- Confirm Rule Chain allows shop `alarms.rules.set` / `alarms.rules.delete` (`1000–64999`) exclusively through `apply_request` (`fishpump_shop` asset).
- Confirm Device `SERVER_SCOPE` `tech` writes & `shop_info` batch propagation (`copyToCustomers` across real customers) and single-source-of-truth decision (`fp-notify` or tenant profile vs per-customer attributes).
- Confirm `inviteUser` with `additionalInfo.fishpump_role = 'family'` + activation links on LAN HTTP.

- [ ] **Step 5: Run full verification suite after final edit and commit**

Run (`BypassSandbox: true`):
- `npm --prefix frontend-app run typecheck`
- `npm --prefix frontend-app run lint`
- `npm --prefix frontend-app run build`
- `npm --prefix frontend-app test`
- `npx --prefix frontend-app playwright test` (full functional E2E suite across `shop`, `pond`, `graph`, `alerts`, `settings`, `start`, `layout`, `login`, `pump`, `stepper`)
Verify all pass cleanly, inspect working tree, commit Task 8 changes on `feature/frontend-app-3a`, and present Thai completion summary.
