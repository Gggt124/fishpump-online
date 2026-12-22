# Single-Account Customer Model & Simplified Onboarding Design

**Date:** 2026-12-23
**Status:** Approved (after grilling Q1–Q6)
**Approach:** Option 1 — add archive flag `pondPeople: true` in `frontend-app/src/app/features.ts`, keep `notify/` and ThingsBoard data untouched.

## 1. Goal & Decisions

Simplify the customer account model and first-run onboarding to match real usage:

1. **1 customer = 1 login account** (shared login if household members need access), while **1 customer can own multiple boards/ponds**.
2. **Archive multi-user "pond people" UI** via a dedicated archive flag `pondPeople: true` in `frontend-app/src/app/features.ts` (independent from `familyRole`, reversible without deleting code or touching `notify/` or ThingsBoard data).
3. **Remove water safe-range setup from onboarding (`/start`)**: newly invited customers only link Telegram and optionally test Telegram, then go straight to `/pond`. Normal water ranges come from the board's local webdash setup and remain editable later under **ตั้งค่า → ช่วงปกติของน้ำ** (`/settings/:deviceId/safe`).
4. **Clean `mock-tb` seed data** so `dev:mock` accurately demonstrates 1 customer = 1 account without three test users stacked under `คุณสมชาย`.

- **Q1–Q6 Locked Decisions (2026-12-23):**
  - `Q1 A`: `EditCustomerOverlay` keeps `อีเมลติดต่อ` and updates help text when `pondPeople` is archived.
  - `Q2 A`: Legacy customers with `>1` users silently use `primaryUserOf(users)`.
  - `Q3 A`: Skipping Telegram in `/start` Step 1 jumps straight to Ready (`step = 3`).
  - `Q4 A`: Unlinked Telegram warning mentions other enabled channels (e.g., Email) instead of hardcoding email-only.
  - `Q5 A`: Keep `/shop/add/safe/:deviceId` untouched.
  - `Q6 A`: `mock-tb` shows 2 customers in `/shop/customers` (`คุณสมชาย` 2 ponds + `คุณลูกค้าใหม่` 0 ponds); `Locked` is excluded from `state.customers`.

### Out of Scope
- No changes to `notify/` (`GET /ponds/:deviceId/people` remains intact).
- No changes to `thingsboard/` or `firmware/`.
- No deletion or migration of existing ThingsBoard users/customers.
- No change to customer **Settings → ช่วงปกติของน้ำ** (`/settings/:deviceId/safe`).
- No change to **เพิ่มลูกค้า** one-form creation flow (`useAddCustomer.ts`) beyond existing behavior.

---

## 2. Detailed Design

### 2.1 Archive Flag (`frontend-app/src/app/features.ts`)

Add `pondPeople: true` to `ARCHIVED_FEATURES`:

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

Document the new flag in `docs/frontend/archived-features.md` following the existing registry format (do not delete any archived files/routes).

### 2.2 Shop Customers List (`frontend-app/src/screens/shop/CustomersScreen.tsx`)

Define one small shared helper (e.g., `primaryUserOf(users: AppUser[] | null): AppUser | null`, preferring the first `activated` user, else `users[0]`, else `null`) and reuse it in both `CustomersScreen` and `CustomerDetailPanel` when `archived('pondPeople')` is `true`:
- In `secondLine(r)`: show the primary account's email and phone (`[email, c.phone].filter(Boolean).join(' · ') || 'ยังไม่มีบัญชี'`) directly instead of replacing the email with `${users.length} บัญชี` when legacy data happens to have multiple users.
  - Waiting state (`!primary.activated` when `primary` exists, or `waiting(r)` when unarchived) still shows `'รอเปิดลิงก์เชิญ'`.
  - Loading state (`users === null`) still shows `'กำลังโหลดบัญชี…'`.
- Keep search, status, last seen, resend invite, and **เพิ่มลูกค้า** unchanged.
- Do not render `<MemberInviteDrawer>` from `CustomersScreen` except for the zero-account recovery action in §2.3 (titled `"เชิญบัญชีลูกค้า"` when `users.length === 0`).

### 2.3 Shop Customer Detail (`CustomerDetailPanel.tsx`, `InviteDrawer.tsx`, `CustomerAccessOverlays.tsx`)

When `archived('pondPeople')` is `true`:
- Hide the entire `<section aria-label="คนที่ดูบ่อได้ ...">` block (member list, `"เชิญคนเพิ่ม"` button, delete-user actions, and household copy).
- Use `primaryUserOf(users)` consistently for the profile card (`primaryEmail`, `accountStatusText`) and action buttons (`ส่งลิงก์อีกครั้ง` / `ส่งลิงก์ตั้งรหัสใหม่`). If legacy ThingsBoard data has `>1` accounts, handle it silently using that primary account (Q2 A — no extra warning banner).
- Keep the profile card at top showing:
  - Customer name (`customer.title`)
  - Contact line (`phone · primaryEmail`)
  - Account status (`เข้าแอปล่าสุด ...` / `รอเปิดลิงก์เชิญ` / `ยังไม่เคยเข้าแอป` / `ยังไม่มีบัญชี`)
- Keep action buttons: `โทร`, `ส่งลิงก์อีกครั้ง` / `ส่งลิงก์ตั้งรหัสใหม่`, `แก้ไข`, `ลบลูกค้า`.
- **`EditCustomerOverlay` (`CustomerAccessOverlays.tsx`, Q1 A):** keep the `อีเมลติดต่อ` field editable, and change its help text when `archived('pondPeople')` is `true` to `"ใช้ติดต่อเท่านั้น หากต้องการเปลี่ยนอีเมลล็อกอินให้ติดต่อผู้ดูแลระบบ"` (do not instruct the shop to invite a new account and delete the old one while those buttons are hidden).
- **Zero-account edge case** (e.g., partial failure during `useAddCustomer` left a ThingsBoard `Customer` with `users.length === 0`):
  - Replace the disabled `ส่งลิงก์อีกครั้ง` button with an enabled **`เชิญบัญชีลูกค้า`** button that opens `MemberInviteDrawer` (with overlay title `'เชิญบัญชีลูกค้า'` when `archived('pondPeople')` is `true`, and `role` forced to `'owner'`, no role segmented toggle).
  - Pass optional `initialName={customer.title}` and `initialEmail={customer.email ?? ''}` props to `MemberInviteDrawer` so fields are pre-filled and editable (allowing the shop to fix a bad or taken email directly).
- Keep `บ่อของลูกค้า` (`เพิ่มบ่อ` / `ถอด` / link to `/shop/pond/:id`) unchanged.
- When `archived('pondPeople')` is `false`, preserve existing `"คนที่ดูบ่อได้"`, `"เชิญคนเพิ่ม"`, and original `EditCustomerOverlay` help text intact.

### 2.4 Customer Settings & Route (`SettingsScreen.tsx`, `settingsMeta.ts`, `routes.tsx`)

When `archived('pondPeople')` is `true`:
- **`SettingsScreen.tsx`:** Hide the **`คนที่ดูบ่อนี้ได้`** row (`PhonePondGroup`) and card (`DeskPondCards`).
- **`settingsMeta.ts` & `useNotify.ts`:** Add optional `enabled = true` parameter to `usePondPeople(deviceId, enabled = true)` and pass `!archived('pondPeople')` from `usePondSettingsSummary` so **zero** `GET /notify/ponds/:deviceId/people` requests fire when archived. When archived, `people` summary returns `''`.
- **`routes.tsx`:** Guard `:deviceId/people` with `<PeopleRoute />` that returns `<Navigate to="/settings" replace />` when `archived('pondPeople')` is `true`, and renders `<PeopleScreen />` when `false`.

### 2.5 Simplified Onboarding (`frontend-app/src/screens/start/StartScreen.tsx`)

Always (not behind `pondPeople` flag, per user decision A):
- Remove Step 3 (`ดูช่วงปกติของน้ำ` / `RangeSummary` / `แก้ช่วง` button) and `ReadyRangeText`.
- Renumber steps to **2 steps + Ready screen**:
  - `StepBar`: 2 progress bars (`ขั้นที่ 1 จาก 2`, `ขั้นที่ 2 จาก 2`, `'พร้อมแล้ว'`).
  - **Step 1:** เชื่อม Telegram (`ต่อไป` → Step 2; **`ข้ามไปก่อน`** — both normal skip and `unavailable` fallback — jumps **straight to Step 3 `"พร้อมแล้ว"`**, Q3 A).
  - **Step 2:** ลองส่งข้อความทดสอบ (`ได้รับแล้ว` / `ข้ามไปก่อน` → Step 3 `"พร้อมแล้ว"`). If a user visits `?step=2` directly without linking Telegram, keep the `"กลับไปเชื่อม"` → Step 1 / `"ข้ามไปก่อน"` → Step 3 view with the updated warning copy below.
  - **Step 3 (`พร้อมแล้ว`):** Summary shows **แจ้งเตือน Telegram** status. If Telegram was not linked, show warning Note (Q4 A): `"ยังไม่ได้เชื่อม Telegram — เรื่องสำคัญจะส่งตามช่องทางอื่นที่เปิดไว้ (เช่น Email) เชื่อมภายหลังได้ในตั้งค่า"`. Button **`ไปหน้าบ่อ`** calls `markOnboarded()` and navigates to `/pond`.
- `parseStep`: maps `'2'` → `2`, `'3'` → `3` (Ready); any legacy `?step=4` maps cleanly to `3` (Ready) so bookmarked URLs never break.
- Remove unused `usePond`, `usePonds`, `pondName`, `RangeSummary`, `ReadyRangeText` imports from `StartScreen.tsx`.
- Keep `/settings/:deviceId/safe` route and menu item **completely untouched**.
- Keep `/shop/add/safe/:deviceId` shop add-pond flow **completely untouched** (Q5 A).

### 2.6 Mock Server Seed Data (`frontend-app/e2e/mock-tb/server.mjs`)

Clean seed mapping so `คุณสมชาย` has exactly **1 login account** (`customer@e2e.test`):
- Keep `CUSTOMER_ID` (`e2e00000-0000-4000-8000-000000000002`, `'คุณสมชาย'`) with **1 user**: `สมชาย` (`accounts.customer.email`) and ponds `pond-a`, `pond-b`.
- Move `accounts.locked.email` (`Locked`) to `LOCKED_CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000003'` (not registered in `state.customers`, so it does not clutter `/shop/customers` while `e2e/login.spec.ts` `L4` continues to authenticate/reject it identically).
- Move `newcustomer@e2e.test` (`ลูกค้าใหม่`) to `NEW_CUSTOMER_ID = 'e2e00000-0000-4000-8000-000000000004'`, registered in `state.customers` as `'คุณลูกค้าใหม่'` with 0 ponds (so `/shop/customers` shows at most 1 account per customer row, each with its email visible).
- In `e2e/start.spec.ts`: keep `ST1` and `ST2` verifying the 2-step + Ready flow and landing on `/pond` after onboarding (and assign a pond to `newcustomer`'s customer via mock helper in `beforeEach` if testing `/pond/pond-` redirect).

---

## 3. Error Handling & Edge Cases

- **Legacy ThingsBoard customer with >1 users:** `CustomersScreen` displays primary email (`users[0]?.email ?? customer.email`) + phone, no `"N บัญชี"` label; `CustomerDetailPanel` hides the multi-user list. Existing extra ThingsBoard users are untouched and still able to log in until the shop manages them manually or re-enables `pondPeople: false`.
- **Orphan ThingsBoard customer with 0 users:** Shows `'ยังไม่มีบัญชี'` and enables **`เชิญบัญชีลูกค้า`** button (opens `MemberInviteDrawer` with `initialName={customer.title}`, `initialEmail={customer.email ?? ''}`, title `'เชิญบัญชีลูกค้า'`).
- **Direct URL `/settings/:deviceId/people` while archived:** Redirects cleanly to `/settings` (no broken page or 404).
- **Direct URL `/start?step=4`:** Treated as Ready screen (`step = 3`).
- **Customer without any ponds completing `/start`:** Works normally — Step 1 → Step 2 → Ready → `markOnboarded()` → `/pond`.

---

## 4. Verification Plan

- **Unit/Component Tests (Vitest):**
  - `src/app/features.test.ts` (update expected archived flags count/keys if asserted).
  - `src/screens/shop/customers.test.tsx` (archived `pondPeople`: shows primary email even with >1 users, hides `"คนที่ดูบ่อได้"` & `"เชิญคนเพิ่ม"`, zero-account customer shows enabled `"เชิญบัญชีลูกค้า"` opening invite overlay; also verify unarchived behavior when flag overridden to `false` if test helpers support it).
  - `src/screens/settings/settingsHub.test.tsx` & `src/app/routes.test.tsx` (hides `"คนที่ดูบ่อนี้ได้"`, does not request `/notify/ponds/:id/people`, redirects `/settings/:id/people` to `/settings`).
  - `src/screens/start/start.test.tsx` (2-step + Ready flow, no `"ช่วงปกติของน้ำ"` / `"แก้ช่วง"`, `?step=4` maps to Ready, saves `onboarded_at`).
  - `e2e/mock-tb/server.test.mjs` (`คุณสมชาย` has 1 user; `locked` and `newcustomer` still authenticate/behave properly).
- **E2E Test updates:**
  - `e2e/start.spec.ts` updated to 2-step + Ready flow (no range edit redirect).
- **Fast Gate:** `npm run typecheck`, `npm run lint`, `npm run guard`, targeted Vitest, `node --test e2e/mock-tb/server.test.mjs`, `npm run build`, `npm run size`.
- **Docs:** Update `docs/frontend/archived-features.md` (add `pondPeople` row) and `docs/frontend/history.md` (record 2026-12-23 ADR).
