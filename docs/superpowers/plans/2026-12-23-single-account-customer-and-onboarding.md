# Single-Account Customer Model & Simplified Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Archive multi-user "pond people" UI behind `pondPeople: true` for a clean 1-customer = 1-account model, remove water safe-range setup from `/start` onboarding (2 steps + Ready), and align `mock-tb` seed data.

**Architecture:** Frontend-only change staying on `feature/frontend-app-3a` with zero modifications to `notify/`, `thingsboard/`, or `firmware/`. Adds a dedicated archive flag `pondPeople: true` in `frontend-app/src/app/features.ts` (independent from `familyRole`), reuses a shared `primaryUserOf` helper across shop customer screens, keeps `/settings/:deviceId/safe` and `/shop/add/safe/:deviceId` intact, and separates seeded mock accounts in `e2e/mock-tb/server.mjs` so each customer row in `/shop/customers` has exactly one account.

**Tech Stack:** React 19, TypeScript, React Router, TanStack Query, Vitest + Testing Library + `vitest-axe`, `oxlint`, Playwright, Node `node:test` (`mock-tb`).

## Global Constraints

- Stay on `feature/frontend-app-3a` (no new branch, no worktree, no push/PR/merge).
- Zero changes to `notify/`, `thingsboard/`, or `firmware/`.
- Do **not** delete archived files/routes (`PeopleScreen.tsx`, `MemberInviteDrawer` multi-user branches, `GET /ponds/:deviceId/people`).
- Do **not** run `git add .`, `git add -A`, `git stash`, `git reset`, or `git checkout --`.
- Preserve existing uncommitted edits in `docs/frontend/archived-features.md`, `docs/frontend/history.md`, `docs/frontend/map.md`, and `frontend-app/src/screens/alerts/{AlertDetailScreen,AlertsFeedTab,alerts.test}.tsx`.
- Design tokens only in CSS, `<Icon />` only, zero `vitest-axe` violations, phone tap targets `>= 44 px`, text `>= 12 px`.
- Stop running `dev:mock` daemon (`task-479`) before running any Playwright E2E command.
- Spec reference: [`docs/superpowers/specs/2026-12-23-single-account-customer-and-onboarding-design.md`](../specs/2026-12-23-single-account-customer-and-onboarding-design.md) (`Q1–Q6` locked).
- Windows PowerShell 5.1: use `;` instead of `&&`/`||`, and run Vitest from inside `frontend-app/` (`Push-Location frontend-app; npx vitest run ...; Pop-Location`).

---

## File Map

| File | Action | Responsibility |
| :--- | :--- | :--- |
| `frontend-app/src/app/features.ts` | Modify | Add `pondPeople: true` to `ARCHIVED_FEATURES` |
| `frontend-app/src/app/features.test.ts` | Modify | Assert `pondPeople: true` default |
| `frontend-app/src/notify/useNotify.ts` | Modify | Add `enabled = true` param to `usePondPeople` |
| `frontend-app/src/screens/settings/settingsMeta.ts` | Modify | Skip `usePondPeople` fetch when `archived('pondPeople')` |
| `frontend-app/src/screens/settings/SettingsScreen.tsx` | Modify | Hide `คนที่ดูบ่อนี้ได้` row (phone) and card (desk) |
| `frontend-app/src/app/routes.tsx` | Modify | Add `PeopleRoute` guard redirecting to `/settings` when archived |
| `frontend-app/src/app/routes.test.tsx` | Modify | Test `/settings/d1/people` redirect when archived |
| `frontend-app/src/screens/settings/settingsHub.test.tsx` | Modify | Assert `คนที่ดูบ่อนี้ได้` hidden and `/notify/ponds/:id/people` not called |
| `frontend-app/src/screens/settings/peopleShopPhone.test.tsx` | Modify | Mock `pondPeople: false` for `PeopleScreen` unit tests |
| `frontend-app/src/screens/shop/CustomerDetailPanel.tsx` | Modify | Export `primaryUserOf`; hide `คนที่ดูบ่อได้` when archived; add zero-account `เชิญบัญชีลูกค้า` button |
| `frontend-app/src/screens/shop/CustomersScreen.tsx` | Modify | Use `primaryUserOf` when archived; show email instead of `N บัญชี`; support zero-account invite recovery |
| `frontend-app/src/screens/shop/InviteDrawer.tsx` | Modify | Accept `initialName`, `initialEmail`, and `singleAccount` props for `เชิญบัญชีลูกค้า` |
| `frontend-app/src/screens/shop/CustomerAccessOverlays.tsx` | Modify | Update `อีเมลติดต่อ` help text when `archived('pondPeople')` (`Q1 A`) |
| `frontend-app/src/screens/shop/customers.test.tsx` | Modify | Cover archived single-account list/detail, legacy `>1` users, `0`-account invite, and help copy |
| `frontend-app/src/screens/start/StartScreen.tsx` | Modify | 2 steps + Ready, remove safe-range step, Step 1 skip → Ready (`Q3 A`), updated warning (`Q4 A`) |
| `frontend-app/src/screens/start/start.test.tsx` | Modify | Test 2-step + Ready flow, skip-to-Ready, `?step=4` → Ready, updated warning |
| `frontend-app/e2e/start.spec.ts` | Modify | Update `ST1` and `ST2` to 2-step + Ready flow |
| `frontend-app/e2e/mock-tb/server.mjs` | Modify | Separate `LOCKED_CUSTOMER_ID` (excluded from `state.customers`) and `NEW_CUSTOMER_ID` (`คุณลูกค้าใหม่`, 0 ponds) (`Q6 A`) |
| `frontend-app/e2e/mock-tb/server.test.mjs` | Modify | Assert `คุณสมชาย` has 1 user, `คุณลูกค้าใหม่` has 1 user & 0 ponds, `Locked` excluded from `listCustomers` |
| `docs/frontend/archived-features.md` | Modify | Register `pondPeople` flag (do not stage pre-existing edits without asking) |
| `docs/frontend/history.md` | Modify | Prepend 2026-12-23 ADR (do not stage pre-existing edits without asking) |

---

### Task 1: Archive Flag `pondPeople` & Customer Settings Gate

**Files:**
- Modify: `frontend-app/src/app/features.ts`
- Modify: `frontend-app/src/app/features.test.ts`
- Modify: `frontend-app/src/notify/useNotify.ts:118-132`
- Modify: `frontend-app/src/screens/settings/settingsMeta.ts:1-6,126-155`
- Modify: `frontend-app/src/screens/settings/SettingsScreen.tsx:52,75`
- Modify: `frontend-app/src/app/routes.tsx:130-150,262-278`
- Test: `frontend-app/src/app/routes.test.tsx`, `frontend-app/src/screens/settings/settingsHub.test.tsx`, `frontend-app/src/screens/settings/peopleShopPhone.test.tsx`

**Interfaces:**
- Produces: `ARCHIVED_FEATURES.pondPeople: true`, `archived('pondPeople')` returning `boolean`.
- Produces: `usePondPeople(deviceId: string | undefined, enabled?: boolean)` (default `enabled = true`).
- Produces: `PeopleRoute()` component in `frontend-app/src/app/routes.tsx`.

- [ ] **Step 1: Write failing tests**

Update `frontend-app/src/app/features.test.ts`:
```ts
import { ARCHIVED_FEATURES, archived } from './features'

test('archived features are all on by default', () => {
  expect(ARCHIVED_FEATURES).toEqual({
    shopStaff: true,
    familyRole: true,
    shopExtendedInfo: true,
    shopChromeBox: true,
    powerCost: true,
    pondPeople: true,
  })
  expect(archived('shopStaff')).toBe(true)
  expect(archived('familyRole')).toBe(true)
  expect(archived('shopExtendedInfo')).toBe(true)
  expect(archived('shopChromeBox')).toBe(true)
  expect(archived('powerCost')).toBe(true)
  expect(archived('pondPeople')).toBe(true)
})
```

Add redirect test in `frontend-app/src/app/routes.test.tsx` directly after the `archived /settings/unit-price redirects to /settings` test:
```ts
test('archived /settings/:deviceId/people redirects to /settings', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const { router } = renderApp(tb, '/settings/d1/people', { layout: 'desk' })
  await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
})
```

Add test in `frontend-app/src/screens/settings/settingsHub.test.tsx` asserting `คนที่ดูบ่อนี้ได้` is absent and `notify.people` is never called on both phone and desk:
```ts
  test('archived pondPeople hides คนที่ดูบ่อนี้ได้ and skips /notify/ponds/:id/people fetch', async () => {
    const notify = createFakeNotify()
    const peopleSpy = vi.spyOn(notify, 'people')
    for (const layout of ['phone', 'desk'] as const) {
      const { unmount } = renderApp(baseTb(), '/settings', { layout, notify })
      expect(await screen.findByText('ช่วงปกติของน้ำ')).toBeInTheDocument()
      expect(screen.queryByText('คนที่ดูบ่อนี้ได้')).toBeNull()
      unmount()
    }
    expect(peopleSpy).not.toHaveBeenCalled()
  })
```

In `frontend-app/src/screens/settings/peopleShopPhone.test.tsx`, override only `pondPeople: false` via `vi.mock('@/app/features', ...)` so existing `PeopleScreen` tests still cover the archived component:
```ts
vi.mock('@/app/features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/features')>()
  return {
    ...actual,
    archived: (k: Parameters<typeof actual.archived>[0]) => (k === 'pondPeople' ? false : actual.archived(k)),
  }
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `Push-Location frontend-app; npx vitest run src/app/features.test.ts src/app/routes.test.tsx src/screens/settings/settingsHub.test.tsx src/screens/settings/peopleShopPhone.test.tsx; Pop-Location`
Expected: FAIL on `pondPeople` missing, `/settings/d1/people` not redirecting, `คนที่ดูบ่อนี้ได้` still visible, and `peopleSpy` called.

- [ ] **Step 3: Implement minimal changes**

1. `frontend-app/src/app/features.ts`:
```ts
export const ARCHIVED_FEATURES = {
  shopStaff: true,
  familyRole: true,
  shopExtendedInfo: true,
  shopChromeBox: true,
  powerCost: true,
  pondPeople: true,
} as const
```

2. `frontend-app/src/notify/useNotify.ts`:
```ts
export function usePondPeople(deviceId: string | undefined, enabled = true) {
  const notify = useNotifyClient()
  const q = useQuery({
    queryKey: qk.pondPeople(deviceId ?? ''),
    queryFn: () => notify.people(deviceId!),
    enabled: !!deviceId && enabled,
    staleTime: STALE_MS,
    retry: false,
  })
  return {
    ...q,
    people: q.data ?? [],
    unavailable: isNotifyUnavailable(q.error),
  }
}
```

3. `frontend-app/src/screens/settings/settingsMeta.ts`:
Import `archived` from `@/app/features`, pass `!archived('pondPeople')` to `usePondPeople`:
```ts
  const peopleEnabled = !archived('pondPeople')
  const { people, unavailable: peopleDown } = usePondPeople(deviceId, peopleEnabled)
```
and compute:
```ts
  const peopleSub = !peopleEnabled
    ? ''
    : peopleDown
      ? 'ติดต่อระบบไม่ได้ตอนนี้'
      : people.length > 0
        ? `${people.length} คน`
        : 'ดูรายชื่อคนในบ่อ'
```

4. `frontend-app/src/screens/settings/SettingsScreen.tsx`:
Wrap the `ListRow` in `PhonePondGroup` and the `SettingsHubCard` in `DeskPondCards` for `คนที่ดูบ่อนี้ได้` with `{!archived('pondPeople') && (...)}`.

5. `frontend-app/src/app/routes.tsx`:
Add `PeopleRoute` next to `UnitPriceRoute`:
```tsx
function PeopleRoute() {
  if (archived('pondPeople')) return <Navigate to="/settings" replace />
  return <PeopleScreen />
}
```
and replace `<Route path=":deviceId/people" element={<PeopleScreen />} />` with `<Route path=":deviceId/people" element={<PeopleRoute />} />`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `Push-Location frontend-app; npx vitest run src/app/features.test.ts src/app/routes.test.tsx src/screens/settings/settingsHub.test.tsx src/screens/settings/peopleShopPhone.test.tsx; Pop-Location`
Expected: PASS (note: `peopleShopPhone.test.tsx` still has 1 pre-existing unrelated `ร้านปลาสวย` failure noted in prior summary — confirm the 3 `PeopleScreen` tests pass).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/app/features.ts frontend-app/src/app/features.test.ts frontend-app/src/notify/useNotify.ts frontend-app/src/screens/settings/settingsMeta.ts frontend-app/src/screens/settings/SettingsScreen.tsx frontend-app/src/app/routes.tsx frontend-app/src/app/routes.test.tsx frontend-app/src/screens/settings/settingsHub.test.tsx frontend-app/src/screens/settings/peopleShopPhone.test.tsx
git commit -m "feat(frontend): archive pondPeople feature and hide settings entry"
```

---

### Task 2: Single-Account Customer List & Detail (`/shop/customers`)

**Files:**
- Modify: `frontend-app/src/screens/shop/CustomerDetailPanel.tsx`
- Modify: `frontend-app/src/screens/shop/CustomersScreen.tsx`
- Modify: `frontend-app/src/screens/shop/InviteDrawer.tsx`
- Modify: `frontend-app/src/screens/shop/CustomerAccessOverlays.tsx:90-100`
- Test: `frontend-app/src/screens/shop/customers.test.tsx`

**Interfaces:**
- Produces: `export function primaryUserOf(users: AppUser[] | null): AppUser | null` from `CustomerDetailPanel.tsx`.
- Modifies: `MemberInviteDrawer` props to accept optional `initialName?: string`, `initialEmail?: string`, `singleAccount?: boolean`.
- Modifies: `CustomerDetailPanel` `onInviteMember` callback signature remains `(customer: Customer, hasOwner: boolean) => void` (when `archived('pondPeople')` and `users.length === 0`, clicking `เชิญบัญชีลูกค้า` calls `onInviteMember(customer, false)` and `CustomersScreen` passes `initialName={invitingMember.customer.title}`, `initialEmail={invitingMember.customer.email ?? ''}`, `singleAccount={archived('pondPeople')}`).

- [ ] **Step 1: Update `customers.test.tsx` for single-account default + edge cases**

Update existing assertions in `frontend-app/src/screens/shop/customers.test.tsx` to match the archived `pondPeople: true` behavior:
- Desk/narrow/phone tests for `คุณสมชาย` and `โรงแรมริมน้ำ`:
  - Assert `gridRowOf('คุณสมชาย')` shows primary email (`somchai@e2e.test`) and **does not** show `'2 บัญชี'`.
  - Assert `'คนที่ดูบ่อได้'` and `'เชิญคนเพิ่ม'` are **not** rendered on desk, narrow, or phone.
- Add dedicated test `'archived pondPeople hides คนที่ดูบ่อได้, uses primary account silently on >1 users, updates edit help copy, and offers เชิญบัญชีลูกค้า for 0-account customer'`:
  - Customer with 2 users (1 activated, 1 pending) shows activated user's email, no `'2 บัญชี'`, no warning banner, no `'คนที่ดูบ่อได้'`.
  - Customer with 0 users shows enabled button `'เชิญบัญชีลูกค้า'`; clicking opens dialog titled `'เชิญบัญชีลูกค้า'` with `ชื่อ` pre-filled with `customer.title` and `อีเมล` pre-filled with `customer.email`, and no role segmented control.
  - Clicking `'แก้ไข'` opens `EditCustomerOverlay` showing help text `'ใช้ติดต่อเท่านั้น หากต้องการเปลี่ยนอีเมลล็อกอินให้ติดต่อผู้ดูแลระบบ'`.
- Keep existing unarchived multi-user tests (`invites family`, `pending family member resend`) inside a `describe` block with `pondPeople: false` OR mock `archived` via `vi.mock('@/app/features', ...)` with a mutable `let pondPeopleArchived = true` reset in `afterEach(() => { pondPeopleArchived = true })` so both modes stay tested cleanly!

- [ ] **Step 2: Run targeted test to verify it fails**

Run: `Push-Location frontend-app; npx vitest run src/screens/shop/customers.test.tsx; Pop-Location`
Expected: FAIL on `'2 บัญชี'`, `'คนที่ดูบ่อได้'` still visible, missing `'เชิญบัญชีลูกค้า'`, and old edit help text.

- [ ] **Step 3: Implement minimal changes**

1. `frontend-app/src/screens/shop/CustomerDetailPanel.tsx`:
- Export `primaryUserOf`:
```ts
/** Picks the single canonical account when pondPeople is archived (Q2 A). */
export function primaryUserOf(users: AppUser[] | null): AppUser | null {
  if (!users || users.length === 0) return null
  return users.find((u) => u.activated) ?? users[0] ?? null
}
```
- Compute `const peopleArchived = archived('pondPeople')` and `const primary = primaryUserOf(users)`.
- When `peopleArchived` is `true`:
  - `primaryEmail = primary?.email ?? customer.email`
  - `status` checks `primary`: `null` (loading) → `'กำลังโหลดบัญชี…'`; `0` users → `'ยังไม่มีบัญชี'`; `!primary.activated` → `'รอเปิดลิงก์เชิญ'`; `primary.lastLoginTs === null` → `'ยังไม่เคยเข้าแอป'`; else `เข้าแอปล่าสุด ${lastSeenText(primary.lastLoginTs, now)}`.
  - `activeUser = primary?.activated ? primary : undefined`
  - `waitingOwner = primary && !primary.activated ? primary : undefined`
  - In `shop-cust-acts`, when `users !== null && users.length === 0`: render enabled `<Button variant="secondary" icon="userplus" onClick={() => onInviteMember(customer, false)}>เชิญบัญชีลูกค้า</Button>` instead of the disabled `ส่งลิงก์อีกครั้ง` button.
  - Wrap the entire `<section aria-label={\`คนที่ดูบ่อได้ ${customer.title}\`}>...</section>` with `{!peopleArchived && (...)}`.

2. `frontend-app/src/screens/shop/CustomersScreen.tsx`:
- Import `primaryUserOf` from `./CustomerDetailPanel`.
- Compute `const peopleArchived = archived('pondPeople')`.
- In `waiting(r)`: if `peopleArchived`, check `const p = primaryUserOf(r.users); return !!p && !p.activated`.
- In `pendingUser(r)`: if `peopleArchived`, return `const p = primaryUserOf(r.users); return p && !p.activated ? p : undefined`.
- In `secondLine(r)`:
```ts
function secondLine(r: CustomerRow, peopleArchived: boolean): string {
  const { customer: c, users } = r
  if (users === null) return 'กำลังโหลดบัญชี…'
  if (waiting(r, peopleArchived)) return 'รอเปิดลิงก์เชิญ'
  if (!peopleArchived && users.length > 1) return `${users.length} บัญชี`
  const primary = peopleArchived ? primaryUserOf(users) : users[0]
  const email = primary?.email ?? c.email
  return [email, c.phone].filter(Boolean).join(' · ') || 'ยังไม่มีบัญชี'
}
```
- In `lastLogin(r, peopleArchived)`: if `peopleArchived`, return `primaryUserOf(r.users)?.lastLoginTs ?? null`.
- Pass `singleAccount={peopleArchived}`, `initialName={invitingMember?.customer.title}`, `initialEmail={invitingMember?.customer.email ?? ''}` to both `<MemberInviteDrawer>` instances.

3. `frontend-app/src/screens/shop/InviteDrawer.tsx`:
- Update `MemberInviteDrawer` and `MemberInviteForm` to accept optional `initialName?: string`, `initialEmail?: string`, `singleAccount?: boolean`.
- Initialize `const [name, setName] = useState(initialName ?? '')` and `const [email, setEmail] = useState(initialEmail ?? '')`.
- Force `role = 'owner'` and hide role segmented toggle when `archived('familyRole') || singleAccount`.
- Overlay title: `singleAccount ? 'เชิญบัญชีลูกค้า' : 'เชิญคนเพิ่ม'`.

4. `frontend-app/src/screens/shop/CustomerAccessOverlays.tsx`:
- Import `archived` from `@/app/features`.
- Line 95 `help`:
```ts
help={
  archived('pondPeople')
    ? 'ใช้ติดต่อเท่านั้น หากต้องการเปลี่ยนอีเมลล็อกอินให้ติดต่อผู้ดูแลระบบ'
    : 'ใช้ติดต่อเท่านั้น — หากเปลี่ยนอีเมลล็อกอิน ให้เชิญบัญชีใหม่แล้วลบบัญชีเดิม'
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `Push-Location frontend-app; npx vitest run src/screens/shop/customers.test.tsx; Pop-Location`
Expected: PASS (all cases in `customers.test.tsx`).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/screens/shop/CustomerDetailPanel.tsx frontend-app/src/screens/shop/CustomersScreen.tsx frontend-app/src/screens/shop/InviteDrawer.tsx frontend-app/src/screens/shop/CustomerAccessOverlays.tsx frontend-app/src/screens/shop/customers.test.tsx
git commit -m "feat(frontend): show single customer account and archive pond people section"
```

---

### Task 3: Simplified Onboarding (`/start`: 2 Steps + Ready)

**Files:**
- Modify: `frontend-app/src/screens/start/StartScreen.tsx`
- Modify: `frontend-app/src/screens/start/start.test.tsx`
- Modify: `frontend-app/e2e/start.spec.ts`

**Interfaces:**
- Removes `RangeSummary`, `ReadyRangeText`, and `usePond`/`usePonds`/`pondName` imports from `StartScreen.tsx`.
- `type Step = 1 | 2 | 3` where `3` is `'พร้อมแล้ว'`. `parseStep('4')` returns `3`.

- [ ] **Step 1: Update `start.test.tsx` for 2-step + Ready flow**

Update `frontend-app/src/screens/start/start.test.tsx`:
- Step 1 links Telegram → `ต่อไป` → Step 2 tests message & troubleshooting hint → `ได้รับแล้ว` → Step 3 (`พร้อมแล้ว`, no `ดูช่วงปกติของน้ำ`, no `แก้ช่วง`, no `ช่วงปกติของน้ำ` text) → `ไปหน้าบ่อ` saves `onboarded_at` and navigates to `/pond/d1`.
- Skipping Telegram in Step 1 (`ข้ามไปก่อน`) jumps **straight to Ready (`พร้อมแล้ว`)** (`Q3 A`) showing warning `phrase('ยังไม่ได้เชื่อม Telegram — เรื่องสำคัญจะส่งตามช่องทางอื่นที่เปิดไว้ (เช่น Email) เชื่อมภายหลังได้ในตั้งค่า')` (`Q4 A`).
- Visiting `/start?step=4` renders Ready (`พร้อมแล้ว`).
- Keep `unavailable` skip jumping straight to Ready (`พร้อมแล้ว`).
- Keep direct `/start?step=2` unlinked showing `'กลับไปเชื่อม'` → Step 1 and `'ข้ามไปก่อน'` → Ready with the updated warning copy.
- Keep `axe` checks on phone and desk.

- [ ] **Step 2: Run test to verify it fails**

Run: `Push-Location frontend-app; npx vitest run src/screens/start/start.test.tsx; Pop-Location`
Expected: FAIL on Step 3 showing `'ดูช่วงปกติของน้ำ'` instead of `'พร้อมแล้ว'`, skip going to Step 2, and old email-only warning copy.

- [ ] **Step 3: Implement minimal changes**

1. `frontend-app/src/screens/start/StartScreen.tsx`:
- Change `type Step = 1 | 2 | 3` and `parseStep`:
```ts
function parseStep(raw: string | null): Step {
  if (raw === '2') return 2
  if (raw === '3' || raw === '4') return 3
  return 1
}
```
- Update `StepBar`:
```tsx
function StepBar({ step }: { step: Step }) {
  return (
    <div className="onb-prog">
      <div className="onb-bars" aria-hidden="true">
        {[1, 2].map((i) => (
          <span key={i} className={`onb-bar${step > i ? ' done' : step === i ? ' on' : ''}`} />
        ))}
      </div>
      <span className="onb-stepnum">{step <= 2 ? `ขั้นที่ ${step} จาก 2` : 'พร้อมแล้ว'}</span>
    </div>
  )
}
```
- Remove `RangeSummary`, `ReadyRangeText`, `usePond`, `usePonds`, `pondName`, and `skippedTg` unused branch (actually `skippedTg` can be removed too since `!linked` drives the warning Note directly).
- Define shared constant:
```ts
const UNLINKED_WARN = 'ยังไม่ได้เชื่อม Telegram — เรื่องสำคัญจะส่งตามช่องทางอื่นที่เปิดไว้ (เช่น Email) เชื่อมภายหลังได้ในตั้งค่า'
```
- Step 1 skip buttons (all three: `unavailable`, waiting, default): call `goStep(3)`.
- Step 2 unlinked view: show `<Note level="warn">{UNLINKED_WARN}</Note>`; `ข้ามไปก่อน` → `goStep(3)`.
- Step 3 (`พร้อมแล้ว`): show Telegram status `KeyValueRow`, and when `!linked`, show `<Note level="warn">{UNLINKED_WARN}</Note>`; button `ไปหน้าบ่อ` calls `finish()`.

2. `frontend-app/e2e/start.spec.ts`:
- `ST1`: link Telegram → `ต่อไป` → send test → `ได้รับแล้ว` → assert `'พร้อมแล้ว'` (and no `'ดูช่วงปกติของน้ำ'`) → `ไปหน้าบ่อ` → expect URL `/\/pond/` → `page.goto('/')` → expect URL `/\/pond/`.
- `ST2`: click `'ข้ามไปก่อน'` on Step 1 → assert `'พร้อมแล้ว'` + updated warning copy → `'ไปหน้าบ่อ'` → expect URL `/\/pond/`.

- [ ] **Step 4: Run test to verify it passes**

Run: `Push-Location frontend-app; npx vitest run src/screens/start/start.test.tsx; Pop-Location`
Expected: PASS (all tests in `start.test.tsx`).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/screens/start/StartScreen.tsx frontend-app/src/screens/start/start.test.tsx frontend-app/e2e/start.spec.ts
git commit -m "feat(frontend): simplify /start onboarding to 2 steps without safe range"
```

---

### Task 4: Clean `mock-tb` Seed Data, Living Docs & Full Fast Gate

**Files:**
- Modify: `frontend-app/e2e/mock-tb/server.mjs:16-47,305-310`
- Modify: `frontend-app/e2e/mock-tb/server.test.mjs`
- Modify: `docs/frontend/archived-features.md`
- Modify: `docs/frontend/history.md`

**Interfaces:**
- `LOCKED_CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000003'` (not in `state.customers`).
- `NEW_CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000004'` (in `state.customers` as `'คุณลูกค้าใหม่'`, email `'newcustomer@e2e.test'`, phone `null`, 0 ponds).

- [ ] **Step 1: Add failing test in `e2e/mock-tb/server.test.mjs`**

Add a test asserting:
- `GET /api/customers` returns 2 customers: `คุณสมชาย` and `คุณลูกค้าใหม่` (and does **not** include `Locked`).
- `GET /api/customer/{somchai.id}/users` returns **1** user (`customer@e2e.test`).
- `GET /api/customer/{newCust.id}/users` returns **1** user (`newcustomer@e2e.test`).
- `GET /api/customer/{newCust.id}/devices` returns **0** devices.
- Login with `accounts.locked.email` still returns the locked/disabled error (preserving `L4`).

- [ ] **Step 2: Run mock-tb test to verify it fails**

Run: `node --test frontend-app/e2e/mock-tb/server.test.mjs`
Expected: FAIL (`คุณสมชาย` has 3 users and `customers` only has 1 entry).

- [ ] **Step 3: Update `e2e/mock-tb/server.mjs` and living docs**

1. `frontend-app/e2e/mock-tb/server.mjs`:
```js
const CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000002'
const LOCKED_CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000003'
const NEW_CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000004'
```
Update `USERS`:
- `accounts.locked.email` → `customerId: LOCKED_CUSTOMER_ID`
- `'newcustomer@e2e.test'` → `customerId: NEW_CUSTOMER_ID`
Update `state.customers` & `state.customerAttrs`:
```js
    customers: new Map([
      [CUSTOMER_ID, { id: CUSTOMER_ID, title: 'คุณสมชาย', phone: '0891234567', email: accounts.customer.email }],
      [NEW_CUSTOMER_ID, { id: NEW_CUSTOMER_ID, title: 'คุณลูกค้าใหม่', phone: null, email: 'newcustomer@e2e.test' }],
    ]),
    customerAttrs: new Map([
      [CUSTOMER_ID, shop],
      [NEW_CUSTOMER_ID, shop],
    ]),
```

2. `docs/frontend/archived-features.md`:
Update count `5 flag` → `6 flag` and add table row for `pondPeople` pointing to `docs/superpowers/specs/2026-12-23-single-account-customer-and-onboarding-design.md`.

3. `docs/frontend/history.md`:
Prepend `[2026-12-23] Product/UX · ระบบลูกค้า 1 บัญชี และตัดช่วงปกติของน้ำออกจาก /start` ADR summarizing `pondPeople: true` and `Q1–Q6`.

- [ ] **Step 4: Run mock-tb tests + Full Frontend Fast Gate**

Run:
1. `node --test frontend-app/e2e/mock-tb/server.test.mjs`
2. `npm --prefix frontend-app run typecheck`
3. `npm --prefix frontend-app run lint`
4. `npm --prefix frontend-app run guard`
5. `Push-Location frontend-app; npx vitest run src/app/features.test.ts src/app/routes.test.tsx src/screens/settings/settingsHub.test.tsx src/screens/settings/peopleShopPhone.test.tsx src/screens/shop/customers.test.tsx src/screens/start/start.test.tsx; Pop-Location`
6. `npm --prefix frontend-app run build` (`BypassSandbox: true` if Workbox SW write hits sandbox `EPERM`)
7. `npm --prefix frontend-app run size`

Expected: All pass with 0 errors (except the 1 documented pre-existing `ร้านปลาสวย` assertion in `peopleShopPhone.test.tsx`), Initial JS `<= 250 KB` gzip.

- [ ] **Step 5: Commit `mock-tb` changes (leave `docs/frontend/{archived-features,history}.md` unstaged if containing pre-existing edits)**

```powershell
git add frontend-app/e2e/mock-tb/server.mjs frontend-app/e2e/mock-tb/server.test.mjs
git commit -m "chore(mock-tb): separate customer seed accounts for 1-to-1 model"
```

---

## Optional Slow Checks (After Completion — Offer to User)
- Restart `dev:mock` (`task-479`) so the user can inspect the updated `คุณสมชาย` + `คุณลูกค้าใหม่` seed and simplified `/start` live.
- Targeted Playwright E2E (`e2e/start.spec.ts`, `e2e/login.spec.ts`, `e2e/layout.spec.ts`; stop `dev:mock` first).
- Full Vitest (`npm test`).
- OpenDesign Look Check (`390x844` & `1440x900`, light/dark).
