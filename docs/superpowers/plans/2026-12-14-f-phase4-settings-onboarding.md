# Phase 4 Customer Settings & Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate all customer `/settings*` screens from `<OldLook>` to the F design system, implement the missing Phase 4 customer settings pages (`wash`, `people`, `shop`, `phone`), and build the `/start` first-time customer onboarding wizard with full `mock-tb` support and Canvas look-check parity.

**Architecture:** Move `/settings*` and add `/start` under `<CustomerF>` in `app/routes.tsx`. Desktop and narrow layouts render `/settings*` via a nested `SettingsShell` (`SettingsLayout` with 3-section `SettingsNav` on the left and `SettingsCard` / `DetailFrame` panel on the right, defaulting `/settings` to `SafeRangeScreen`), while phone renders the 3-group hub and full-page child views with `FormFrame` / `DetailFrame`. First-time onboarding state lives per account at `userSettings.fishpump.onboarded_at`, seeded for existing mock accounts (`customer@e2e.test`) and unset on a new test account (`newcustomer@e2e.test`) so existing E2E specs stay green while `/start` is end-to-end testable.

**Tech Stack:** React 19, TypeScript, Vite 8, TanStack Query 5, react-router 8, CSS tokens (`styles/f/`), Vitest + Testing Library + `vitest-axe`, Playwright + `mock-tb`.

## Global Constraints

- **F Design System & Architecture Rules (`src/arch.test.ts`):**
  - Only `tb/` and `notify/client.ts` may call `fetch` or `new WebSocket`.
  - Never name `/notify` outside `notify/client.ts`.
  - All TanStack Query keys must live in `app/queryKeys.ts` (`qk.*`).
  - `screens/` and `ui/` must contain zero hex colors (`#...`), zero Tailwind color classes (`bg-`, `text-`), and zero `duo` icons with `tone="off"`.
  - Every board write from settings must go through `useBoardSave(pondId)` (never `.rpc()` or `useShopSave`).
  - Customer screens (`screens/settings/`, `screens/start/`) must import zero legacy UI/screen modules (`@/ui/legacy/*`, `@/screens/legacy/*`, `@/app/theme`) once migrated.
- **Firmware & Protocol Contracts:**
  - `pump.config.set` payload must stay under `511` bytes and keep stored polarity + unchanged keys (`pumpForm.ts`, `wash.ts`), with `wash_on` & `wash_off` in `5..86400` seconds.
  - User phone updates use `"tel:..."` prefix via `phoneAttr.ts` (`POST /api/user`), never dropping leading zeros.
  - Do not hardcode server-only assumptions without recording verification items in `docs/backlog/after-frontend.md`.
- **Mandatory Workflow Rules (`AGENTS.md`):**
  - At the end of Phase 4, BEFORE handoff, run the **Canvas Look Check** comparing `390x844` phone and `1440x900` desk (light & dark) against `design/canvas/project/F-CustPhone.dc.html` and `F-CustDesk.dc.html`, fix genuine visual/copy mismatches cleanly, and re-run full verification (`typecheck`, `lint`, `build`, full `vitest`, Playwright E2E, look-check shots).
  - Keep all changes on the unpushed frontend branch (`feature/frontend-app-3a`); do not push, merge to `main`, or open PRs.

---

## File Structure

### Domain, Data, & Mock Support (Task 1)
- Create: `frontend-app/src/domain/onboarding.ts`, `frontend-app/src/domain/onboarding.test.ts`
- Modify: `frontend-app/src/domain/wash.ts`, `frontend-app/src/domain/wash.test.ts`
- Modify: `frontend-app/src/tb/types.ts`, `frontend-app/src/tb/auth.ts`, `frontend-app/src/tb/auth.test.ts`, `frontend-app/src/tb/client.ts`, `frontend-app/src/tb/queries.ts`, `frontend-app/src/tb/queries.test.ts`
- Modify: `frontend-app/src/app/session.tsx`, `frontend-app/src/settings/useDisplay.tsx`, `frontend-app/src/settings/useDisplay.test.tsx`, `frontend-app/src/settings/useShop.ts`
- Modify: `frontend-app/src/test/fakeTb.ts`, `frontend-app/src/test/fakeNotify.ts`, `frontend-app/e2e/mock-tb/server.mjs`, `frontend-app/src/test/devMockScript.test.ts`

### F Frames, Styles, & Settings Hub / Shell (Task 2)
- Modify: `frontend-app/src/app/frames.tsx` (`InSettingsPaneContext`)
- Create: `frontend-app/src/styles/f/settings.css`, `frontend-app/src/styles/f/start.css`
- Modify: `frontend-app/src/styles/f/index.css`
- Create: `frontend-app/src/screens/settings/PasswordPanel.tsx`, `frontend-app/src/screens/settings/UnitPricePanel.tsx`, `frontend-app/src/screens/settings/SettingsShell.tsx`
- Rewrite: `frontend-app/src/screens/settings/SettingsScreen.tsx`
- Modify: `frontend-app/src/app/routes.tsx`
- Create/Update: `frontend-app/src/screens/settings/settingsHub.test.tsx` (replacing legacy `settings.test.tsx`)

### Migrated Board Settings Screens (Task 3)
- Rewrite: `frontend-app/src/screens/settings/SafeRangeScreen.tsx`, `frontend-app/src/screens/settings/PumpTimerScreen.tsx`, `frontend-app/src/screens/settings/GuardScreen.tsx`, `frontend-app/src/screens/settings/WifiScreen.tsx`
- Remove: `frontend-app/src/screens/settings/PondSettings.tsx`, `frontend-app/src/screens/settings/PasswordSheet.tsx`, `frontend-app/src/screens/settings/UnitPriceSheet.tsx` (once unused)
- Update: `frontend-app/src/screens/settings/safeRange.test.tsx`, `frontend-app/src/screens/settings/pumpTimer.test.tsx`, `frontend-app/src/screens/settings/guardWifi.test.tsx`

### New Settings Screens & Display Screen (Task 4)
- Create: `frontend-app/src/screens/settings/WashTimerScreen.tsx`, `frontend-app/src/screens/settings/PeopleScreen.tsx`, `frontend-app/src/screens/settings/ShopInfoScreen.tsx`, `frontend-app/src/screens/settings/PhoneScreen.tsx`
- Rewrite: `frontend-app/src/screens/settings/DisplayScreen.tsx`
- Modify: `frontend-app/src/app/routes.tsx`, `frontend-app/src/arch.test.ts`
- Create: `frontend-app/src/screens/settings/washTimer.test.tsx`, `frontend-app/src/screens/settings/peopleShopPhone.test.tsx`

### Onboarding Wizard (`/start`) (Task 5)
- Create: `frontend-app/src/screens/start/StartScreen.tsx`, `frontend-app/src/screens/start/start.test.tsx`
- Modify: `frontend-app/src/app/routes.tsx` (`CustomerOnboardGate`, `LoginRoute` / `ActivateRoute` / `HomeRedirect`), `frontend-app/src/arch.test.ts`

### E2E, Backlog, & Mandatory Canvas Look Check (Task 6)
- Modify: `frontend-app/e2e/settings.spec.ts`, `frontend-app/e2e/helpers.ts`
- Create: `frontend-app/e2e/start.spec.ts`
- Modify: `docs/backlog/after-frontend.md`

---

### Task 1: Domain, `tb/`, `settings/`, `test/`, and `mock-tb` Foundation

**Files:**
- Create: `frontend-app/src/domain/onboarding.ts`
- Test: `frontend-app/src/domain/onboarding.test.ts`
- Modify: `frontend-app/src/domain/wash.ts`, `frontend-app/src/domain/wash.test.ts`
- Modify: `frontend-app/src/tb/types.ts`, `frontend-app/src/tb/auth.ts`, `frontend-app/src/tb/auth.test.ts`, `frontend-app/src/tb/client.ts`, `frontend-app/src/tb/queries.ts`, `frontend-app/src/tb/queries.test.ts`
- Modify: `frontend-app/src/app/session.tsx`, `frontend-app/src/settings/useDisplay.tsx`, `frontend-app/src/settings/useDisplay.test.tsx`, `frontend-app/src/settings/useShop.ts`
- Modify: `frontend-app/src/test/fakeTb.ts`, `frontend-app/src/test/fakeNotify.ts`, `frontend-app/e2e/mock-tb/server.mjs`, `frontend-app/src/test/devMockScript.test.ts`

**Interfaces:**
- Consumes: `phoneToAttr` / `phoneFromAttr` from `@/tb/phoneAttr`, `DURATION_LADDER` / `StartPhase` from `@/domain/pumpForm`, `NotifyClient` from `@/notify/client`.
- Produces:
  - `onboardedAtFrom(settings)` & `needsOnboarding(role, settings)` in `@/domain/onboarding`
  - `WashForm`, `washFormFrom(cfg)`, `washCfgOutOfRange(cfg)`, `sameWashForm(a, b)`, `washConfigRequest(cfg, form)` in `@/domain/wash`
  - `TbUser.phone: string | null`, `tb.savePhone(phone: string | null): Promise<TbUser>`
  - `ShopContact`: `{ name: string | null; phone: string | null; since?: string | null; hours?: string | null; afterHours?: string | null }`
  - `pondTech(snapshot)` in `@/tb/queries` returning `{ name: string | null; phone: string | null }`
  - `useDisplay()`: `{ display, ready, onboardedAt, save, markOnboarded }`
  - `useSession()`: `{ ..., updateUser(u: TbUser): void }`
  - `useShop()`: returns `ShopContact` (backwards-compatible `{ name, phone, since, hours, afterHours }`)

- [ ] **Step 1: Write failing unit tests for `domain/onboarding.ts` and `domain/wash.ts` form helpers**

Create `frontend-app/src/domain/onboarding.test.ts`:
```ts
import { describe, expect, test } from 'vitest'
import { onboardedAtFrom, needsOnboarding } from './onboarding'

describe('onboarding', () => {
  test('onboardedAtFrom extracts finite positive fishpump.onboarded_at timestamp', () => {
    expect(onboardedAtFrom(undefined)).toBeNull()
    expect(onboardedAtFrom({})).toBeNull()
    expect(onboardedAtFrom({ fishpump: { onboarded_at: 0 } })).toBeNull()
    expect(onboardedAtFrom({ fishpump: { onboarded_at: 'bad' } })).toBeNull()
    expect(onboardedAtFrom({ fishpump: { onboarded_at: 1_700_000_000_000 } })).toBe(1_700_000_000_000)
  })

  test('needsOnboarding is true only for customer role when user settings loaded without onboarded_at', () => {
    expect(needsOnboarding('customer', undefined)).toBe(false)
    expect(needsOnboarding('customer', {})).toBe(true)
    expect(needsOnboarding('customer', { fishpump: { onboarded_at: 1_700_000_000_000 } })).toBe(false)
    expect(needsOnboarding('family', {})).toBe(false)
    expect(needsOnboarding('owner', {})).toBe(false)
    expect(needsOnboarding('technician', {})).toBe(false)
    expect(needsOnboarding(null, {})).toBe(false)
  })
})
```

Append wash form tests to `frontend-app/src/domain/wash.test.ts`:
```ts
import { sameWashForm, washCfgOutOfRange, washConfigRequest, washFormFrom } from './wash'

describe('washForm', () => {
  const cfg = {
    water_set1_on: 1800,
    water_set1_off: 1800,
    water_set2_on: 600,
    water_set2_off: 3000,
    water_set1_start_phase: 'on',
    water_set2_start_phase: 'off',
    water_auto_start: true,
    relay1_polarity: 'active_low',
    wash_on: 180,
    wash_off: 14400,
    wash_start_phase: 'on',
    wash_auto_start: true,
    min_dwell_sec: 10,
  }

  test('reads valid cfg_pump wash fields and detects out-of-range wash durations', () => {
    expect(washFormFrom(cfg)).toEqual({ onSec: 180, offSec: 14400, startPhase: 'on', autoStart: true })
    expect(washFormFrom({ ...cfg, wash_on: undefined })).toBeNull()
    expect(washCfgOutOfRange({ ...cfg, wash_on: 2 })).toBe(true)
    expect(washCfgOutOfRange(cfg)).toBe(false)
  })

  test('washConfigRequest writes wash fields cleanly while preserving pump fields under 511 bytes', () => {
    const base = washFormFrom(cfg)!
    const next = { ...base, onSec: 300, autoStart: false, startPhase: 'off' as const }
    expect(sameWashForm(base, next)).toBe(false)
    const req = washConfigRequest(cfg, next)
    expect(req).toMatchObject({
      water_set1_on: 1800,
      relay1_polarity: 'active_low',
      wash_on: 300,
      wash_off: 14400,
      wash_start_phase: 'off',
      wash_auto_start: false,
      min_dwell_sec: 10,
    })
    expect(JSON.stringify(req).length).toBeLessThan(511)
  })
})
```

- [ ] **Step 2: Run domain tests to verify failure**

Run: `npm --prefix frontend-app exec -- vitest run src/domain/onboarding.test.ts src/domain/wash.test.ts`
Expected: FAIL (`onboarding.ts` missing, wash form exports missing).

- [ ] **Step 3: Implement `domain/onboarding.ts` and `domain/wash.ts` helpers**

Create `frontend-app/src/domain/onboarding.ts`:
```ts
import type { Role } from './permissions'

export function onboardedAtFrom(settings: Record<string, unknown> | undefined): number | null {
  if (!settings || typeof settings !== 'object') return null
  const fp = settings.fishpump
  if (!fp || typeof fp !== 'object' || Array.isArray(fp)) return null
  const v = (fp as Record<string, unknown>).onboarded_at
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null
}

/** True only once user settings have arrived for a customer who has not yet finished /start. */
export function needsOnboarding(role: Role | null, settings: Record<string, unknown> | undefined): boolean {
  if (role !== 'customer' || settings === undefined) return false
  return onboardedAtFrom(settings) === null
}
```

Add to `frontend-app/src/domain/wash.ts` (reusing `pumpForm.ts` bounds & keys cleanly):
```ts
export interface WashForm {
  onSec: number
  offSec: number
  startPhase: 'on' | 'off'
  autoStart: boolean
}

const MIN_WASH_SEC = 5
const MAX_WASH_SEC = 86400
const validWashSec = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= MIN_WASH_SEC && v <= MAX_WASH_SEC ? v : null
const validPhase = (v: unknown): 'on' | 'off' | null => {
  const s = typeof v === 'string' ? v.toLowerCase() : ''
  return s === 'on' || s === 'off' ? s : null
}

export function washFormFrom(cfg: unknown): WashForm | null {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return null
  const c = cfg as Record<string, unknown>
  const onSec = validWashSec(c.wash_on ?? c.wash_on_sec)
  const offSec = validWashSec(c.wash_off ?? c.wash_off_sec)
  const startPhase = validPhase(c.wash_start_phase)
  if (onSec === null || offSec === null || startPhase === null || typeof c.wash_auto_start !== 'boolean') return null
  return { onSec, offSec, startPhase, autoStart: c.wash_auto_start }
}

export function washCfgOutOfRange(cfg: unknown): boolean {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return false
  const c = cfg as Record<string, unknown>
  return ['wash_on', 'wash_off'].some((k) => typeof c[k] === 'number' && Number.isFinite(c[k]) && validWashSec(c[k]) === null)
}

export function sameWashForm(a: WashForm, b: WashForm): boolean {
  return a.onSec === b.onSec && a.offSec === b.offSec && a.startPhase === b.startPhase && a.autoStart === b.autoStart
}

/** Build a full pump.config.set payload updating only wash keys while preserving stored water pump and polarity keys. */
export function washConfigRequest(cfg: Record<string, unknown>, form: WashForm): Record<string, unknown> {
  const req: Record<string, unknown> = {
    water_set1_on: cfg.water_set1_on,
    water_set1_off: cfg.water_set1_off,
    water_set2_on: cfg.water_set2_on,
    water_set2_off: cfg.water_set2_off,
    water_set1_start_phase: validPhase(cfg.water_set1_start_phase) ?? 'on',
    water_set2_start_phase: validPhase(cfg.water_set2_start_phase) ?? 'off',
    water_auto_start: Boolean(cfg.water_auto_start),
    relay1_polarity: cfg.relay1_polarity,
    wash_on: form.onSec,
    wash_off: form.offSec,
    wash_start_phase: form.startPhase,
    wash_auto_start: form.autoStart,
  }
  if (typeof cfg.min_dwell_sec === 'number') req.min_dwell_sec = cfg.min_dwell_sec
  return req
}
```

- [ ] **Step 4: Write failing tests for `tb.savePhone`, extended `shopContact`, `pondTech`, and `useDisplay().markOnboarded`**

Add tests in `frontend-app/src/tb/auth.test.ts`:
- `toUser` decodes `phone` via `phoneFromAttr` (`'tel:0812345678'` → `'0812345678'`, missing → `null`).
- `auth.savePhone('0812345678')` fetches `GET /api/auth/user`, posts full user object with `phone: 'tel:0812345678'` to `POST /api/user`, and returns updated `TbUser`.

Add tests in `frontend-app/src/tb/queries.test.ts`:
- `shopContact(cid)` parses `shop_name`, `shop_phone`, and `shop_info` JSON (`hours`, `after_hours`, `since`), returning nulls cleanly when absent.
- `snapshot(deviceId)` requests `keys: 'active,rule_meta,tech'` on `SERVER_SCOPE`, and `pondTech(snap)` returns `{ name, phone }`.

Add tests in `frontend-app/src/settings/useDisplay.test.tsx`:
- `markOnboarded()` sets `fishpump.onboarded_at` via `saveUserSettings` while preserving existing display fields (`theme`, `unitPrice`), and subsequent `display.save()` calls preserve `onboarded_at`.

- [ ] **Step 5: Implement `tb/`, `session.tsx`, `useDisplay.tsx`, `useShop.ts`, `fakeTb.ts`, `fakeNotify.ts`, and `mock-tb/server.mjs` additions**

Key implementation details:
1. `frontend-app/src/tb/types.ts`: add `phone?: string | null` on `TbUser` (defaulting to `null` in `toUser`).
2. `frontend-app/src/tb/auth.ts`: import `phoneFromAttr`, `phoneToAttr` from `./phoneAttr`; read `raw.phone?: unknown`; map `phone: phoneFromAttr(raw.phone)`; add `savePhone(phone: string | null): Promise<TbUser>` to `Auth` interface:
   ```ts
   async savePhone(phone) {
     const cur = await http.get<RawUser & Record<string, unknown>>('/api/auth/user')
     const body = { ...cur, phone: phoneToAttr(phone) }
     const res = await http.post<RawUser>('/api/user', body, { timeoutMs: 20_000 })
     if (res.status < 200 || res.status >= 300 || !res.body) throw new HttpError(res.status, res.body)
     return toUser(res.body)
   }
   ```
3. `frontend-app/src/tb/queries.ts`: extend `ShopContact` with optional `since: string | null`, `hours: string | null`, `afterHours: string | null` (keep `name`, `phone` as primary); update `snapshot` server keys to `'active,rule_meta,tech'`; add `pondTech(snap: DeviceSnapshot): { name: string | null; phone: string | null }`; update `shopContact(customerId)` to fetch `keys: 'shop_name,shop_phone,shop_info'` and parse `shop_info`.
4. `frontend-app/src/app/session.tsx`: add `updateUser(u: TbUser)` alongside `setUser(u: TbUser)` (does NOT set `fresh = true`, updates `user` state smoothly when phone changes).
5. `frontend-app/src/settings/useDisplay.tsx`: expose `ready`, `settingsData: q.data`, `onboardedAt: onboardedAtFrom(q.data)`, and `markOnboarded(): Promise<'ok' | 'local_only'>` using the same serialized `queue.current` so `fishpump.onboarded_at` merges safely with `display` settings.
6. `frontend-app/src/settings/useShop.ts`: return full `ShopContact` (`name`, `phone`, `since`, `hours`, `afterHours`).
7. `frontend-app/src/test/fakeTb.ts` & `frontend-app/src/test/fakeNotify.ts`: add `savePhone` mock + `savedPhones` recorder on `FakeTb`; ensure `fakeNotify.peopleByDevice` has sensible defaults when requested in tests.
8. `frontend-app/e2e/mock-tb/server.mjs`:
   - Seed `onboarded_at` in `customer@e2e.test` user settings; add `newcustomer@e2e.test` (`e2e-customer-pass`, customer role owning `pond-a`, `onboarded_at` initially absent).
   - Handle `POST /__mock/onboarding` (`{ email, onboardedAt }`) to reset/set `fishpump.onboarded_at` dynamically in E2E & local dev.
   - Seed customer `shop_info` (`{ since: 'ต.ค. 2568', hours: '09:00–18:00 ทุกวัน', after_hours: 'เรื่องอันตรายติดต่อได้ตลอด 24 ชม.' }`) and device `tech` (`{ name: 'ช่างเอ', phone: '0891112222' }`).
   - Support `POST /api/user` updating user `phone` (keeping `user` object updated across `GET /api/auth/user` and `/notify/ponds/:deviceId/people`).
   - Implement `GET /notify/ponds/:deviceId/people` returning customer, family, owner, technician entries with `{ id, name, role, telegram }`.

- [ ] **Step 6: Run targeted Vitest tests & verify pass**

Run: `npm --prefix frontend-app exec -- vitest run src/domain/onboarding.test.ts src/domain/wash.test.ts src/tb/auth.test.ts src/tb/queries.test.ts src/settings/useDisplay.test.tsx src/test/devMockScript.test.ts`
Expected: PASS (0 failures).

- [ ] **Step 7: Commit Task 1**

```bash
git add frontend-app/src/domain/onboarding.ts frontend-app/src/domain/onboarding.test.ts frontend-app/src/domain/wash.ts frontend-app/src/domain/wash.test.ts frontend-app/src/tb/types.ts frontend-app/src/tb/auth.ts frontend-app/src/tb/auth.test.ts frontend-app/src/tb/client.ts frontend-app/src/tb/queries.ts frontend-app/src/tb/queries.test.ts frontend-app/src/app/session.tsx frontend-app/src/settings/useDisplay.tsx frontend-app/src/settings/useDisplay.test.tsx frontend-app/src/settings/useShop.ts frontend-app/src/test/fakeTb.ts frontend-app/src/test/fakeNotify.ts frontend-app/e2e/mock-tb/server.mjs
git commit -m "feat(settings): add phase 4 onboarding domain, tb user phone, shop info, and mock-tb support"
```

---

### Task 2: F Settings Shell, Frames Support, Shared Panels (`PasswordPanel`, `UnitPricePanel`), & F Styles

**Files:**
- Modify: `frontend-app/src/app/frames.tsx` (`InSettingsPaneContext`)
- Create: `frontend-app/src/styles/f/settings.css`, `frontend-app/src/styles/f/start.css`
- Modify: `frontend-app/src/styles/f/index.css`
- Create: `frontend-app/src/screens/settings/PasswordPanel.tsx`, `frontend-app/src/screens/settings/UnitPricePanel.tsx`, `frontend-app/src/screens/settings/SettingsShell.tsx`
- Rewrite: `frontend-app/src/screens/settings/SettingsScreen.tsx`
- Modify: `frontend-app/src/app/routes.tsx`
- Test: `frontend-app/src/screens/settings/settingsHub.test.tsx`

**Interfaces:**
- Consumes: `SettingsLayout`, `SettingsNav`, `SettingsCard`, `List`, `ListRow`, `Sheet`, `Dialog`, `Button`, `Stepper`, `PasswordField`, `Note`, `Badge`, `StatusHero`, `AppShell`, `useShell`, `useLayout`, `useCurrentPond`, `usePond`, `useShop`, `useDisplay`, `useSession`, `usePondPeople`, `useToast`.
- Produces:
  - `InSettingsPaneContext` provider helper in `app/frames.tsx` so `DetailFrame` and `FormFrame` inside desktop `SettingsLayout` render as `SettingsCard` / clean detail card without duplicate `AppShell`.
  - `PasswordPanel` (`onDone?: () => void; onCancel?: () => void; embeddedCard?: boolean`) & `UnitPricePanel` (`onDone?: () => void; onCancel?: () => void; embeddedCard?: boolean`), plus route components `PasswordScreen` & `UnitPriceScreen`.
  - `SettingsShell` (desktop `SettingsLayout` + mobile `<Outlet />`) and `SettingsScreen` (`phone` hub / desktop default `SafeRangeScreen` panel).

- [ ] **Step 1: Write failing tests for F `SettingsScreen` hub, desktop `SettingsShell`, `PasswordPanel`, `UnitPricePanel`, & logout confirm dialog**

Create `frontend-app/src/screens/settings/settingsHub.test.tsx`:
- Covers:
  1. Phone hub renders 3 groups (`บัญชี`, `บ่อ · {pondName}`, `แอป`), displays live sublines (`ช่วงปกติ`, `ตั้งเวลาปั๊ม`, `ล้างกรอง`, `กันปั๊มเดินแห้ง`, `Wi‑Fi`, `คนที่ดูบ่อนี้ได้`, `ร้านที่ดูแล`, `ค่าไฟต่อหน่วย`, `หน้าตาแอป`), and app/board version footer.
  2. Multi-pond customer sees pond switcher button (`สลับบ่อ`) and switches selected pond cleanly.
  3. Opening `เปลี่ยนรหัสผ่าน` Sheet checks `passwordPolicy()` length and match only on submit, closes & shows toast on `ok`.
  4. Opening `ค่าไฟต่อหน่วย` Sheet steps by `0.25` between `1.00` and `15.00`, warns on `local_only`, closes on `ok`.
  5. Clicking `ออกจากระบบ` opens confirm `Dialog`; confirming calls `tb.logout()`, cancelling leaves user signed in.
  6. Desktop (`1280px`) renders `SettingsLayout` with 3-section `SettingsNav` (`บ่อ · ...`, `ทั่วไป`, `บัญชี`) and renders active category panels (`/settings/password`, `/settings/unit-price`), defaulting `/settings` cleanly.
  7. Passes `axe` across `phone` (`360px`), `narrow` (`900px`), and `desk` (`1280px`).

- [ ] **Step 2: Run test to verify failure**

Run: `npm --prefix frontend-app exec -- vitest run src/screens/settings/settingsHub.test.tsx`
Expected: FAIL (legacy `SettingsScreen` renders `.ph` old look, missing `SettingsShell` & F panels).

- [ ] **Step 3: Implement `InSettingsPaneContext` in `app/frames.tsx`, F CSS (`settings.css`, `start.css`), `PasswordPanel`, `UnitPricePanel`, `SettingsShell`, and `SettingsScreen`**

Key details:
1. In `frontend-app/src/app/frames.tsx`:
   - Add `InSettingsPaneContext = createContext(false)` and `export function SettingsPane({ children }: { children: ReactNode })`.
   - In `DetailFrame`: if `inSettingsPane`, wrap `{body}` cleanly in `<SettingsPaneCard title={title}>{body}</SettingsPaneCard>` (using `.scard` styling without `AppShell`).
   - In `FormFrame`: if `inSettingsPane`, render the `SettingsCard` block (`hasForm ? <SettingsCard title={title} footer={button}>{fields}{error}</SettingsCard> : <StateBody ... />`) WITHOUT wrapping in `<AppShell>`!
2. In `frontend-app/src/styles/f/settings.css` & `start.css`:
   - Define `.st-stack`, `.st-rng` / `.st-rtrack` / `.st-rfill` (temperature & pH range bar using CSS semantic vars `--primary` / `--ok` / `--hair`), `.st-g2` (2-col stepper grid), `.st-card-badge` (active timer badge), `.st-foot-ver` (center app/fw version footer), `.st-actions` (CTA rows), and `/start` wizard styles (`.onb-wrap`, `.onb-prog`, `.onb-steps`, `.onb-step`, `.onb-hero`) using strictly semantic CSS custom properties (`var(--surface)`, `var(--hair)`, `var(--primary)`, `var(--ink)`, etc.) matching Canvas `F-CustPhone.dc.html` & `F-CustDesk.dc.html` light/dark!
   - Import `@import './settings.css';` and `@import './start.css';` in `frontend-app/src/styles/f/index.css`.
3. In `PasswordPanel.tsx` & `UnitPricePanel.tsx`:
   - Use F `PasswordField`, `Stepper`, `Button`, `Note`, `FormFrame` / `SettingsCard`. Zero legacy imports!
   - On phone (`SettingsScreen`), render inside F `<Sheet>`. On desktop (`/settings/password`, `/settings/unit-price`), render via `SettingsCard` inside `SettingsPane`.
4. In `SettingsShell.tsx` & `SettingsScreen.tsx`:
   - `SettingsShell` renders `<Outlet />` directly on `phone` (`useLayout() === 'phone'`).
   - On `narrow`/`desk`, `SettingsShell` renders `AppShell` (`settings` tab active) + `SettingsLayout` with 3-section `SettingsNav` (`บ่อ · {pondName}`, `ทั่วไป`, `บัญชี`) + `PondSwitch` Sheet when `ponds.length > 1` + logout confirm `Dialog` + `<Outlet />` inside `<SettingsPane>`.
   - `SettingsScreen` (`index` route):
     - On `phone`: renders `PageFrame` (`title="ตั้งค่า"`) with the 3-group `<List>` (`บัญชี`, `บ่อ · {pondName}`, `แอป`), live board values in sublines (using exact `"ยังไม่ได้ค่าจากบอร์ด"` fallback when absent), version footer, password & unit-price `Sheet`s, pond switcher `Sheet`, and logout confirm `Dialog`.
     - On `narrow`/`desk`: renders an F overview card / `UnitPricePanel` placeholder during Task 2 (then switches in Task 3 to `<SafeRangeBody deviceId={pond.id} />` once `SafeRangeScreen` is migrated cleanly to F with zero legacy imports!).
5. Move `/settings*` routes under `<CustomerF theme={theme} />` in `app/routes.tsx` with `<Route path="/settings" element={<SettingsShell />}>`. Keep unmigrated sub-routes temporarily mapped so builds pass while Tasks 3 & 4 migrate every screen one by one.

- [ ] **Step 4: Run tests to verify pass**

Run: `npm --prefix frontend-app exec -- vitest run src/screens/settings/settingsHub.test.tsx src/app/frames.test.tsx src/arch.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add frontend-app/src/app/frames.tsx frontend-app/src/app/routes.tsx frontend-app/src/styles/f/index.css frontend-app/src/styles/f/settings.css frontend-app/src/styles/f/start.css frontend-app/src/screens/settings/PasswordPanel.tsx frontend-app/src/screens/settings/UnitPricePanel.tsx frontend-app/src/screens/settings/SettingsShell.tsx frontend-app/src/screens/settings/SettingsScreen.tsx frontend-app/src/screens/settings/settingsHub.test.tsx
git commit -m "feat(settings): build F settings shell, hub, sheets, and shared panels"
```

---

### Task 3: Migrate Core Board Settings Screens (`SafeRangeScreen`, `PumpTimerScreen`, `GuardScreen`, `WifiScreen`) to F

**Files:**
- Rewrite: `frontend-app/src/screens/settings/SafeRangeScreen.tsx`
- Rewrite: `frontend-app/src/screens/settings/PumpTimerScreen.tsx`
- Rewrite: `frontend-app/src/screens/settings/GuardScreen.tsx`
- Rewrite: `frontend-app/src/screens/settings/WifiScreen.tsx`
- Delete (if unreferenced): `frontend-app/src/screens/settings/PondSettings.tsx`, `frontend-app/src/screens/settings/PasswordSheet.tsx`, `frontend-app/src/screens/settings/UnitPriceSheet.tsx`
- Update tests: `frontend-app/src/screens/settings/safeRange.test.tsx`, `pumpTimer.test.tsx`, `guardWifi.test.tsx`

**Interfaces:**
- Consumes: `FormFrame`, `DetailFrame` (`SettingsPane` aware), `useUnsavedGuard`, `usePond`, `usePonds`, `useBoardSave`, `useShop`, `useWifiScan`, `useToast`, `useSession`, `can(role, 'rules.editRange')`, F UI components (`Stepper`, `Segmented`, `Switch`, `List`, `ListRow`, `KeyValueRow`, `OptionRow`, `PasswordField`, `Note`, `AlertStrip`, `Badge`, `Card`, `Dialog`, `Sheet`, `Button`).
- Produces: F implementations of `SafeRangeScreen` (supports `?from=/start` return target & `family` read-only mode), `PumpTimerScreen`, `GuardScreen`, `WifiScreen`.

- [ ] **Step 1: Update `safeRange.test.tsx`, `pumpTimer.test.tsx`, and `guardWifi.test.tsx` to assert F UI + `useUnsavedGuard` + `family` gating + `phone`/`narrow`/`desk` & `axe`**

Preserve every existing behavioral test (step bounds, sequential 2-rule save & partial failure recovery, active timer set preservation, 511-byte limit, guard clamp/defaults warning, Wi-Fi scan/delete/connect/rollback & offline blocking), and add:
- Dirty leave triggers `useUnsavedGuard` dialog on back navigation.
- `family` role on `SafeRangeScreen` sees read-only note and cannot save.
- `?from=/start` navigates back to `/start?step=3` on save/back.
- Each screen passes `axe` at `phone` (`360px`), `narrow` (`900px`), and `desk` (`1280px`).

- [ ] **Step 2: Run targeted tests to verify failures against old implementations**

Run: `npm --prefix frontend-app exec -- vitest run src/screens/settings/safeRange.test.tsx src/screens/settings/pumpTimer.test.tsx src/screens/settings/guardWifi.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Rewrite `SafeRangeScreen.tsx`, `PumpTimerScreen.tsx`, `GuardScreen.tsx`, and `WifiScreen.tsx` using F components**

Key details:
1. Validate pond ownership via `usePonds()` (`ponds.find((p) => p.id === deviceId)`): unknown pond shows `Empty` `"ไม่พบบ่อนี้ในบัญชี"` with button `"กลับไปตั้งค่า"`.
2. **`SafeRangeScreen.tsx`:**
   - Uses `FormFrame` + `useUnsavedGuard(dirty, saveFn)` + `Note` for `alarm_rules` missing/offline.
   - Exports `SafeRangeBody` so `SettingsScreen` renders it as the desktop `index` default panel (`SettingsPane` wrapping `SafeRangeBody`) matching Canvas `F-CustDesk.dc.html`.
   - Renders Canvas visual range bars (`20°–34°` temp, `6–9` pH) + `Stepper` pairs (`ต่ำสุด`/`สูงสุด`) + default reset action + `Switch` alert toggle.
   - Checks `can(role, 'rules.editRange')`: when false (`family`), renders read-only `Note` and hides/disables save.
   - On save success: `toast.show('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว', { level: 'done' })` and navigates back via `leave(from === '/start' ? '/start?step=3' : '..')` when triggered from onboarding.
3. **`PumpTimerScreen.tsx`:**
   - Uses `FormFrame` + `useUnsavedGuard(dirty, saveFn)`.
   - Reads `pump_active_set` from live telemetry and highlights the active card with `<Badge level="ok">ใช้อยู่ตอนนี้</Badge>`.
   - Keeps `pumpFormFrom`, `pumpCfgOutOfRange`, `pumpConfigRequest` (`pump.config.set`) verbatim so wash keys & polarity pass through safely under 511 bytes.
4. **`GuardScreen.tsx`:**
   - Uses `DetailFrame` (`backTo="/settings"`), renders `Card` with current guard status & explanation, read-only `KeyValueRow` rows (`ตัดปั๊มเมื่อไม่มีน้ำนาน`, `รอน้ำขึ้น`, `รอแล้วลองใหม่`, `เว้นนานขึ้น`, `ลองใหม่สูงสุด`, `ล็อกปั๊มใน 30 วัน`), factory/clamped warning `Note`s, and `"โทรหา{ร้าน}"` `<a className="btn ...">` link when shop phone exists.
5. **`WifiScreen.tsx`:**
   - Uses `DetailFrame` (`backTo="/settings"`), shows active network + RSSI badge, saved networks list with delete confirm `Dialog` (`wifi.forget`), scan button (`wifi.scan`) + sorted results as `OptionRow` list + `PasswordField` + `"ลองต่อ Wi‑Fi นี้"` / `"ต่อ Wi‑Fi นี้"` button (`wifi.connect`) + live `AlertStrip` showing connection transition (`1–3 นาที`), polling/watching reconnect & rollback cleanly.
6. Remove `PondSettings.tsx`, `PasswordSheet.tsx`, `UnitPriceSheet.tsx` if zero remaining imports.

- [ ] **Step 4: Run targeted tests and verify pass**

Run: `npm --prefix frontend-app exec -- vitest run src/screens/settings/safeRange.test.tsx src/screens/settings/pumpTimer.test.tsx src/screens/settings/guardWifi.test.tsx src/arch.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add -A frontend-app/src/screens/settings
git commit -m "feat(settings): migrate safe range, pump timer, guard, and wifi screens to F"
```

---

### Task 4: New Customer Settings Screens (`WashTimer`, `People`, `ShopInfo`, `Phone`) & F `DisplayScreen`

**Files:**
- Create: `frontend-app/src/screens/settings/WashTimerScreen.tsx`
- Create: `frontend-app/src/screens/settings/PeopleScreen.tsx`
- Create: `frontend-app/src/screens/settings/ShopInfoScreen.tsx`
- Create: `frontend-app/src/screens/settings/PhoneScreen.tsx`
- Rewrite: `frontend-app/src/screens/settings/DisplayScreen.tsx`
- Modify: `frontend-app/src/app/routes.tsx`, `frontend-app/src/arch.test.ts`
- Test: `frontend-app/src/screens/settings/washTimer.test.tsx`, `frontend-app/src/screens/settings/peopleShopPhone.test.tsx`, `frontend-app/src/screens/settings/settingsHub.test.tsx`

**Interfaces:**
- Consumes: `washFormFrom`, `washConfigRequest`, `washCfgOutOfRange`, `washCycleText`, `washStartText` (`@/domain/wash`), `stepDuration` (`@/domain/pumpForm`), `usePondPeople` (`@/notify/useNotify`), `useShop` (`@/settings/useShop`), `pondTech` (`@/tb/queries`), `tb.savePhone`, `useSession().updateUser`, `useDisplay`.
- Produces: Complete `/settings/:deviceId/wash`, `/settings/:deviceId/people`, `/settings/:deviceId/shop`, `/settings/phone`, `/settings/display` under F design system; `arch.test.ts` updated to enforce `F screens import no old look` on `screens/settings/`.

- [ ] **Step 1: Write failing tests (`washTimer.test.tsx`, `peopleShopPhone.test.tsx`, and Display cases in `settingsHub.test.tsx`)**

Cover:
1. `WashTimerScreen`: renders duration steppers (`ล้างนาน`, `เว้นระหว่างรอบ`), `Segmented` (`ล้างก่อน` / `เว้นก่อน`), live summary sentence, `Switch` (`เริ่มรอบเองเมื่อไฟกลับมา`), sends `pump.config.set` via `useBoardSave`, blocks save when `cfg_pump` missing or offline, asks `useUnsavedGuard` when dirty, handles external board change note.
2. `PeopleScreen`: renders `usePondPeople(pondId)` list with Thai role labels (`เจ้าของบ่อ`, `คนในบ้าน`, `เจ้าของร้าน`, `ช่าง`) and Telegram linked status; shows non-blocking fallback `Note` `"ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง"` when `fp-notify` is unavailable; renders `"โทรหา{ร้าน}"` link.
3. `ShopInfoScreen`: displays shop name, caring since (`shop.since`), assigned tech (`pondTech(snapshot)`), shop phone, hours (`shop.hours`), after-hours note (`shop.afterHours`), and `"โทรหาร้าน"` link; degrades cleanly if `shop_info`/`tech` absent.
4. `PhoneScreen`: validates Thai phone format (`0xxxxxxxxx`), saves via `tb.savePhone()`, updates `useSession().user`, does NOT send any board RPC, supports `useUnsavedGuard`.
5. `DisplayScreen`: switches theme/textSize/motion/vibrate with instant `useDisplay().save()`, displays live `StatusHero` pond preview, shows local-only warning when account settings unreachable.
6. All screens tested at `phone`, `narrow`, `desk` layouts with `axe` zero violations.

- [ ] **Step 2: Run targeted tests to verify failures**

Run: `npm --prefix frontend-app exec -- vitest run src/screens/settings/washTimer.test.tsx src/screens/settings/peopleShopPhone.test.tsx src/screens/settings/settingsHub.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `WashTimerScreen`, `PeopleScreen`, `ShopInfoScreen`, `PhoneScreen`, rewrite `DisplayScreen`, wire routes, and update `arch.test.ts`**

Add `screens/settings/` to `arch.test.ts` `F screens import no old look` filter (`/^screens\/(pond|settings)\//`), verifying zero `@/ui/legacy/*`, `@/screens/legacy/*`, or `@/app/theme` imports remain anywhere in `screens/settings/`.

- [ ] **Step 4: Run targeted tests + `arch.test.ts`**

Run: `npm --prefix frontend-app exec -- vitest run src/screens/settings/ src/arch.test.ts`
Expected: PASS (all settings screen tests + arch rules pass).

- [ ] **Step 5: Commit Task 4**

```bash
git add frontend-app/src/screens/settings frontend-app/src/app/routes.tsx frontend-app/src/arch.test.ts
git commit -m "feat(settings): add wash timer, people, shop info, phone, and F display screens"
```

---

### Task 5: Customer Onboarding Wizard (`/start`) & Post-Login Gate

**Files:**
- Create: `frontend-app/src/screens/start/StartScreen.tsx`
- Test: `frontend-app/src/screens/start/start.test.tsx`
- Modify: `frontend-app/src/app/routes.tsx`, `frontend-app/src/arch.test.ts`

**Interfaces:**
- Consumes: `needsOnboarding` (`@/domain/onboarding`), `useDisplay()` (`ready`, `onboardedAt`, `markOnboarded`), `useTelegramStatus()`, `useTelegramLinkPoll()`, `useNotifyClient()`, `usePonds()`, `usePond()`, `useToast()`.
- Produces: `/start` 4-step wizard + automatic post-login / landing redirect for un-onboarded `customer` accounts (`needsOnboarding(role, settingsData)`).

- [ ] **Step 1: Write failing tests in `frontend-app/src/screens/start/start.test.tsx`**

Cover:
1. New `customer` without `fishpump.onboarded_at` signing in / hitting `/` redirects to `/start` (while `customer` with `onboarded_at` goes straight to `/pond`, and `family` / `owner` / `technician` bypass `/start`).
2. Step 1 (เชื่อม Telegram): opens link via `notify.linkTelegram()`, polls every 3s, displays `"เชื่อมแล้ว · ส่งเข้า @{username}"` and advances to step 2; clicking `"ข้ามไปก่อน"` shows warning `"ถ้ายังไม่เชื่อม เรื่องอันตรายจะส่งทาง email อย่างเดียว"` and advances.
3. Step 2 (ส่งข้อความทดสอบ): calls `notify.testTelegram()`, handles `"ได้รับแล้ว"` → step 3 and `"ยังไม่ได้รับ"` → displays FishPump bot troubleshooting hint; if Telegram unlinked/skipped, shows `"ยังไม่ได้เชื่อม Telegram"` state and lets user skip or jump back to link.
4. Step 3 (ดูช่วงปกติของน้ำ): shows current pond temperature & pH safe ranges alongside live readings; `"ใช้ช่วงนี้"` advances to step 4; `"แก้ช่วง"` navigates to `/settings/:pondId/safe?from=/start`.
5. Step 4 (พร้อมแล้ว): clicking `"ไปหน้าบ่อ"` calls `markOnboarded()` (`saveUserSettings` with `fishpump.onboarded_at`) and navigates to `/pond`.
6. Renders cleanly without `BottomNav` at `phone` (`360px`) & `desk` (`1280px`) with zero `axe` violations.

- [ ] **Step 2: Run test to verify failure**

Run: `npm --prefix frontend-app exec -- vitest run src/screens/start/start.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `StartScreen.tsx`, wire `/start` & onboarding guard in `app/routes.tsx`, and add `screens/start/` to `arch.test.ts`**

Key details:
- Wait until `useDisplay().ready` is true before triggering automatic redirect to `/start` so we NEVER misroute an onboarded customer before `/api/user/settings` arrives.
- Never show `BottomNav` on `/start` (`AppShell` without nav or dedicated centered F wizard card under `FRoot` matching Canvas `F-CustPhone.dc.html` / `F-CustDesk.dc.html`).
- Keep `LoginRoute` `redirectTo` working cleanly: deep links like `/alerts/123` (E2E N8!) work naturally; when `from === '/'` or no explicit `from`, `HomeRedirect` routes un-onboarded customers to `/start`, onboarded customers to `/pond`, staff to `/shop`.

- [ ] **Step 4: Run tests to verify pass**

Run: `npm --prefix frontend-app exec -- vitest run src/screens/start/start.test.tsx src/app/routes.test.tsx src/arch.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 5**

```bash
git add frontend-app/src/screens/start frontend-app/src/app/routes.tsx frontend-app/src/arch.test.ts
git commit -m "feat(onboarding): add /start wizard and customer first-login routing"
```

---

### Task 6: Playwright E2E Coverage, Backlog Logging, & Mandatory Canvas Look Check

**Files:**
- Modify: `frontend-app/e2e/helpers.ts`, `frontend-app/e2e/settings.spec.ts`
- Create: `frontend-app/e2e/start.spec.ts`
- Modify: `docs/backlog/after-frontend.md`

- [ ] **Step 1: Update `e2e/helpers.ts`, `e2e/settings.spec.ts`, and create `e2e/start.spec.ts`**

1. Add `newcustomer: { email: 'newcustomer@e2e.test', password: '...' }` in `e2e/helpers.ts`.
2. Update `e2e/settings.spec.ts` selectors to match the F UI copy/controls (`ตั้งเวลาปั๊ม`, `ช่วงปกติของน้ำ`, `หน้าตาแอป`, `บันทึกลงบอร์ด`, `FormFrame` / `SettingsLayout`), and add E2E specs for:
   - Wash timer save (`pump.config.set` preserving water pump keys under 511 bytes)
   - People screen (`GET /notify/ponds/:deviceId/people` + 503 unavailable graceful fallback)
   - Shop info screen (`shop_info` + `tech` + phone link)
   - Phone number save (`POST /api/user` preserving `tel:` prefix + reload persistence)
   - Desktop (`1440x900`) `SettingsLayout` navigation between categories & pond switcher
3. Create `frontend-app/e2e/start.spec.ts`:
   - `newcustomer@e2e.test` signs in → auto-redirects to `/start` → walks through Telegram link + test message + range inspect (`แก้ช่วง` → save → back) → finishes `"ไปหน้าบ่อ"` → reloads and verifies direct landing on `/pond`!
   - Skipping Telegram in `/start` works cleanly and leaves reminder banner visible.

- [ ] **Step 2: Record Phase 4 real-server checklist in `docs/backlog/after-frontend.md`**

Append under `## (c) ThingsBoard และแพลตฟอร์ม`:
- Verify ThingsBoard CE 4.3.1 Customer `SERVER_SCOPE` attributes `shop_info` (`since`, `hours`, `after_hours`) + Device `SERVER_SCOPE` `tech` (`name`, `phone`) write/read path from Shop app (Phase 5) and readability by customer accounts.
- Verify `CUSTOMER_USER` permission on real ThingsBoard CE 4.3.1 to update their own `phone` via `POST /api/user` (if CE denies self-POST `/api/user`, record fallback via `/notify` or admin proxy).
- Verify `fp-notify` `GET /notify/ponds/{device}/people` returns live household + shop roles with Telegram states for `PeopleScreen`.
- Confirm `PUT /api/user/settings` preserves `fishpump.onboarded_at` across ThingsBoard versions alongside display settings.

- [ ] **Step 3: Perform Mandatory Canvas Look Check (`AGENTS.md`)**

1. Ensure ports `5173`, `18080` are free, start `npm --prefix frontend-app run dev:mock` (`BypassSandbox: true`, `IsDaemon: true`).
2. Render Canvas boards with `node design/canvas/shoot.mjs` and capture live Playwright screenshots (`390x844` phone + `1440x900` desk, light & dark themes) for:
   - `/settings` hub (phone) & `/settings` default desktop `SettingsLayout` (light & dark)
   - `/settings/pond-a/safe`, `/settings/pond-a/pump`, `/settings/pond-a/wash`, `/settings/pond-a/guard`, `/settings/pond-a/wifi`, `/settings/pond-a/people`, `/settings/pond-a/shop`, `/settings/phone`, `/settings/display`, `/settings/password`, `/settings/unit-price`
   - `/start` (steps 1–4 on phone & desktop)
3. Inspect ALL rendered screenshots side-by-side via `read_file` against Canvas `c-*` boards; fix any visual, spacing, contrast, alignment, clipping, or Thai copy mismatch cleanly and re-capture affected screens to confirm fix.
4. Stop temporary `dev:mock` so Playwright E2E ports (`18080`, `5174`) are free.

- [ ] **Step 4: Run Full Verification Suite After Final Edit**

1. `npm --prefix frontend-app run typecheck`
2. `npm --prefix frontend-app run lint`
3. `npm --prefix frontend-app run build`
4. `npm --prefix frontend-app test` (all Vitest suites, 0 failures)
5. Playwright E2E:
   - `npm --prefix frontend-app run e2e -- e2e/settings.spec.ts e2e/start.spec.ts e2e/alerts.spec.ts e2e/pond.spec.ts`
   - `npm --prefix frontend-app run e2e -- e2e/layout.spec.ts --grep "L1|L4|L5"`

- [ ] **Step 5: Commit Task 6**

```bash
git add frontend-app/e2e/helpers.ts frontend-app/e2e/settings.spec.ts frontend-app/e2e/start.spec.ts docs/backlog/after-frontend.md
git commit -m "test(phase4): add settings and onboarding E2E specs, backlog notes, and canvas look-check polish"
```
