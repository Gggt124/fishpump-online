# Shop Invite Link Copy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace email-based invitation sending in the shop app with direct `sendActivationMail=false` user creation and one-click `คัดลอกลิงก์เชิญ` copying the raw URL only (never displayed in DOM) with real TTL from ThingsBoard `activationLinkInfo`.

**Architecture:** Frontend-only change inside `frontend-app/` + `docs/`. Keep `thingsboard/`, `notify/`, and `e2e/mock-tb/server.mjs` unchanged. Add optional `sendMail?: boolean` to `inviteUser` (default `true` for backward compatibility) and `activationLinkInfo(userId)` returning `{ url, ttlMs }`, update `useInviteRecovery` to fetch + copy in one tap with manual fallback when clipboard rejects, and update `InviteDrawer`, `useAddCustomer`, `CustomersScreen`, `CustomerDetailPanel`, `TechnicianAccounts`, and `e2e/shop.spec.ts`.

**Tech Stack:** React 19, TypeScript, TanStack Query, Vitest, Testing Library, Playwright (E2E selector updates only).

## Global Constraints
- Frontend-only edits under `frontend-app/` and `docs/`; never touch `thingsboard/` or `notify/`.
- Never display the raw activation URL or `activateToken=` anywhere in the DOM.
- Copy the raw URL only (no LINE message wrapper).
- Never hardcode `7 วัน`; format `ttlMs` from ThingsBoard `activationLinkInfo`.
- Keep `ส่งลิงก์ตั้งรหัสใหม่` (`requestReset`) for already-activated accounts unchanged.
- Stay on the current branch; never run `git push`, `git stash`, `git reset`, or `git checkout --`.

---

### Task 1: Add `sendMail` option and `activationLinkInfo` to `TbClient` / `shopAdmin` / `fakeTb`

**Files:**
- Modify: `frontend-app/src/tb/shopAdmin.ts`
- Modify: `frontend-app/src/tb/client.ts`
- Modify: `frontend-app/src/test/fakeTb.ts`
- Test: `frontend-app/src/tb/shopAdmin.test.ts`

**Interfaces:**
- Produces:
  - `export interface ActivationLinkInfo { url: string; ttlMs: number | null }`
  - `inviteUser(u: { email: string; firstName: string | null; customerId?: string; technician?: boolean; family?: boolean; sendMail?: boolean }): Promise<{ user: AppUser; mailSent: boolean }>`
  - `activationLinkInfo(userId: string): Promise<ActivationLinkInfo>`
  - `activationLink(userId: string): Promise<string>` (delegates to `activationLinkInfo(userId)`)

- [ ] **Step 1: Write failing tests in `shopAdmin.test.ts`**
  - `inviteUser({ ..., sendMail: false })` posts once to `sendActivationMail=false` and returns `mailSent: false`.
  - `activationLinkInfo` returns `{ url, ttlMs }` when present, `{ url, ttlMs: null }` when `ttlMs` missing/invalid, and throws `HttpError` when `value` is missing.
- [ ] **Step 2: Run targeted test and verify RED**
  - `npx vitest run src/tb/shopAdmin.test.ts`
- [ ] **Step 3: Implement `sendMail` and `activationLinkInfo` in `shopAdmin.ts`, `client.ts`, and `fakeTb.ts`**
- [ ] **Step 4: Re-run `npx vitest run src/tb/shopAdmin.test.ts` and verify GREEN**

---

### Task 2: Update `inviteRecovery.tsx` (one-click copy + `formatInviteTtl` + fallback)

**Files:**
- Modify: `frontend-app/src/screens/shop/inviteRecovery.tsx`
- Test: `frontend-app/src/screens/shop/customers.test.tsx` (exercised in Task 3–4)

**Interfaces:**
- Produces:
  - `export function formatInviteTtl(ttlMs: number | null): string | null`
  - `export function inviteCopiedMessage(ttlMs: number | null): string`
  - `export function useInviteRecovery(onCopied: (message: string) => void, onAlreadyActive: () => void)` returning `{ state, copyInvite, retryCopy, reset }`
  - `InviteRecoveryState`: `{ id: string; busy: boolean; link: { url: string; ttlMs: number | null; copyFailed: boolean } | null; problem: string | null }`
  - `InviteRecoveryView` shows `problem` or manual fallback `Note level="warn"` + `กดคัดลอกอีกครั้ง` button when `copyFailed === true` (never shows raw URL).

---

### Task 3: Update `useAddCustomer.ts`, `InviteDrawer.tsx`, `CustomersScreen.tsx`, `CustomerDetailPanel.tsx`, and `TechnicianAccounts.tsx`

**Files:**
- Modify: `frontend-app/src/screens/shop/useAddCustomer.ts`
- Modify: `frontend-app/src/screens/shop/InviteDrawer.tsx`
- Modify: `frontend-app/src/screens/shop/CustomersScreen.tsx`
- Modify: `frontend-app/src/screens/shop/CustomerDetailPanel.tsx`
- Modify: `frontend-app/src/screens/shop/TechnicianAccounts.tsx`
- Test: `frontend-app/src/screens/shop/customers.test.tsx`

**Key UI Copy:**
- `SEND = 'สร้างบัญชีและรับลิงก์'`
- Email field help: `'ใช้เข้าสู่ระบบ ร้านคัดลอกลิงก์เปิดบัญชีส่งให้ลูกค้าเอง ร้านไม่เห็นรหัสผ่าน'`
- Post-create info note (`Note level="info"`): `'สร้างบัญชีแล้ว ส่งลิงก์นี้ให้ลูกค้าตัวจริงเท่านั้น · ใช้ได้ครั้งเดียว'` (+ `' (${ttlText})'` when `ttlText` is non-null)
- Copy button in drawers: `'คัดลอกลิงก์เชิญ'`
- Table column header: `'ลิงก์เชิญ'`
- Table/detail button for pending account: `'คัดลอกลิงก์เชิญ'`, icon `'link'` in `CustomerDetailPanel`
- `busyText`: `'กำลังดึงลิงก์…'`
- Already-active message: `'บัญชีนี้เปิดใช้แล้ว ไม่ต้องส่งลิงก์อีก'`
- Clipboard fallback note: `'เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ กดปุ่มด้านล่างเพื่อคัดลอกอีกครั้ง'`, button `'กดคัดลอกอีกครั้ง'`

- [ ] **Step 1: Update/add failing tests in `customers.test.tsx`**
- [ ] **Step 2: Run targeted test and verify RED**
- [ ] **Step 3: Implement `inviteRecovery.tsx` and update the 5 shop screen/hook files**
- [ ] **Step 4: Run `npx vitest run src/screens/shop/customers.test.tsx` and verify GREEN**

---

### Task 4: Update `e2e/shop.spec.ts`, `docs/frontend/history.md`, and run Fast Gate

**Files:**
- Modify: `frontend-app/e2e/shop.spec.ts`
- Modify: `docs/frontend/history.md`

- [ ] **Step 1: Update `e2e/shop.spec.ts` selectors and assertions for `SEND = 'สร้างบัญชีและรับลิงก์'` and `คัดลอกลิงก์เชิญ`**
- [ ] **Step 2: Append ADR entry to `docs/frontend/history.md`**
- [ ] **Step 3: Run Fast Gate inside `frontend-app/`:**
  - `npm run typecheck`
  - `npm run lint`
  - `npm run guard`
  - `npx vitest run src/tb/shopAdmin.test.ts src/screens/shop/customers.test.tsx`
  - `npm run build`
  - `npm run size`
- [ ] **Step 4: Report exact command outputs and offer slow checks (targeted Playwright E2E `e2e/shop.spec.ts` / full Vitest / OpenDesign look check) + `dev:mock` preview.**
