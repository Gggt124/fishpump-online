# Shop Customer & Pond Access Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable shop admins (`TENANT_ADMIN`) to edit/delete customers, add/move/unassign ponds for existing customers, invite/remove both owner and family accounts, and manage pond access directly from both `/shop/customers` and `/shop/pond/:id`.

**Architecture:** Extend `createShopAdmin` (`src/tb/shopAdmin.ts`), `TbClient` (`src/tb/client.ts`), `fakeTb.ts`, and `e2e/mock-tb/server.mjs` with `unassignDevice`, `updateCustomer`, and `deleteCustomer` using ThingsBoard CE REST endpoints. Extract focused overlay components (`src/screens/shop/CustomerAccessOverlays.tsx` and `src/screens/shop/PondAccessOverlay.tsx`) built with existing F `Sheet`/`Drawer`, `Dialog`, `Checkbox`, `OptionRow`, and `Segmented` primitives so `CustomerDetailPanel.tsx` and `ShopPondScreen.tsx` stay modular and maintainable.

**Tech Stack:** React 19, TypeScript, TanStack Query v5, React Router v7, Vitest + Testing Library + vitest-axe, Playwright, Vite, oxlint.

## Global Constraints

- Edit only files under `frontend-app/` and tracking docs under `docs/`; keep `firmware/`, `thingsboard/`, and `notify/` read-only.
- Stay on the current feature branch; never run `git push`, merge into `main`, `git stash`, `git reset`, or `git checkout --`.
- Never stage `frontend-app/e2e/zz-shots.spec.ts`, `frontend-app/dist/`, `firmware/.vscode/settings.json`, `.claude/launch.json`, `.superpowers/`, or `design/`.
- Preserve `src/arch.test.ts` and `src/styles/css.test.ts`: zero data-layer imports in `src/ui/`, all CSS scoped under `.f` using `tokens.css` variables only (zero hex colours, zero `!important`), tap targets `>= 44 px` on phone, text `>= 12 px`, zero nested interactive controls (`useNoNestedControl`), zero `vitest-axe` violations, and initial bundle `< 250 KB` gzip (`npm run size`).
- Keep `npm run dev:mock` (`e2e/mock-tb/server.mjs`) fully interactive for every new write action.
- Preserve existing Thai domain copy and rules in `docs/superpowers/specs/2026-12-17-shop-customer-pond-access-design.md`.

---

## File Structure

| File | Responsibility |
|---|---|
| `frontend-app/src/tb/shopAdmin.ts` | Add `unassignDevice`, `updateCustomer`, `deleteCustomer` REST calls |
| `frontend-app/src/tb/client.ts` | Expose `unassignDevice`, `updateCustomer`, `deleteCustomer` on `TbClient` |
| `frontend-app/src/tb/shopAdmin.test.ts` | Unit tests for the 3 new `shopAdmin` methods |
| `frontend-app/src/test/fakeTb.ts` | Add `unassignDevice`, `updateCustomer`, `deleteCustomer` + tracking fields to `FakeTb` |
| `frontend-app/e2e/mock-tb/server.mjs` | Handle `POST /api/customer` (update by `id`), `DELETE /api/customer/:id`, `DELETE /api/customer/device/:id`, and `DELETE /api/user/:id` for customer users |
| `frontend-app/e2e/mock-tb/server.test.mjs` | Verify mock server update/delete customer and unassign device routes |
| `frontend-app/src/screens/shop/ShopOverlay.tsx` | Shared responsive `Sheet` (phone) / `Drawer` (narrow/desk) wrapper reused across shop overlays |
| `frontend-app/src/screens/shop/InviteDrawer.tsx` | Reuse `ShopOverlay` and extend `FamilyInviteDrawer` → `MemberInviteDrawer` supporting role selection (`family` vs `owner`) with smart default |
| `frontend-app/src/screens/shop/CustomerAccessOverlays.tsx` | `EditCustomerOverlay` (edit title/phone/contact email) and `CustomerPondsOverlay` (search + assign free ponds or move ponds from other customers with sequential partial-retry state) |
| `frontend-app/src/screens/shop/PondAccessOverlay.tsx` | `PondAccessOverlay` (assign, move, or unassign a single pond's customer from `/shop/pond/:id`, with confirm `Dialog` when replacing/removing) |
| `frontend-app/src/screens/shop/CustomerDetailPanel.tsx` | Wire edit customer, delete customer (blocked when `ponds.length > 0`), add/unassign ponds, invite `เจ้าของบ่อ`/`คนในบ้าน`, and delete any user (with danger `Dialog` for `เจ้าของบ่อ` or last user when ponds exist) |
| `frontend-app/src/screens/shop/CustomersScreen.tsx` | Pass `allPonds` (`shop.ponds`) into `CustomerDetailPanel` and replace `FamilyInviteDrawer` with `MemberInviteDrawer` |
| `frontend-app/src/screens/shop/ShopPondScreen.tsx` | Add `สิทธิ์เข้าถึงบ่อ` trigger on phone and desktop overview tab + render `PondAccessOverlay` |
| `frontend-app/src/styles/f/shop.css` | Styles for split pond row (main click + trailing `ถอด`), user delete button row, edit/delete action buttons, and search/group spacing inside overlays |
| `frontend-app/src/screens/shop/customers.test.tsx` | Component & axe tests for all new customer/pond/user flows |
| `frontend-app/src/screens/shop/shopPond.test.tsx` | Component & axe tests for pond access management on `/shop/pond/:id` |
| `frontend-app/e2e/shop.spec.ts` | Playwright E2E test covering assigning/unassigning/moving ponds, editing/deleting customer, and member invite/remove |
| `docs/frontend/map.md` | Update module table if new shop files are added |

---

### Task 1: ThingsBoard Admin API, FakeTb, and Mock Server

**Files:**
- Modify: `frontend-app/src/tb/shopAdmin.ts:221-278`
- Modify: `frontend-app/src/tb/client.ts:32-42`
- Test: `frontend-app/src/tb/shopAdmin.test.ts`
- Modify: `frontend-app/src/test/fakeTb.ts`
- Modify: `frontend-app/e2e/mock-tb/server.mjs:1219-1295`
- Test: `frontend-app/e2e/mock-tb/server.test.mjs`

**Interfaces:**
- Produces on `TbClient` (`src/tb/client.ts`) and `createShopAdmin` (`src/tb/shopAdmin.ts`):
  - `updateCustomer(c: { id: string; title: string; phone: string | null; email: string | null }): Promise<Customer>`
  - `deleteCustomer(customerId: string): Promise<void>`
  - `unassignDevice(deviceId: string): Promise<void>`
- Produces on `FakeTb` (`src/test/fakeTb.ts`):
  - `updatedCustomers: Customer[]`, `deletedCustomers: string[]`, `unassignedDevices: string[]`

- [ ] **Step 1: Inspect `src/test/fakeTb.ts` around customer/device state and `e2e/mock-tb/server.test.mjs`**

Read `frontend-app/src/test/fakeTb.ts` lines 80-160 and 290-350, and `frontend-app/e2e/mock-tb/server.test.mjs` lines 1-120 to match exact field names and conventions before writing tests.

- [ ] **Step 2: Write failing unit tests in `src/tb/shopAdmin.test.ts`**

Add to `frontend-app/src/tb/shopAdmin.test.ts`:
```ts
test('updateCustomer, deleteCustomer, and unassignDevice call expected ThingsBoard endpoints', async () => {
  const { ff, tb } = setup({
    'POST /api/customer': { body: { id: { id: 'c1' }, title: 'คุณสมชาย (ใหม่)', phone: '089', email: 'a@b.co' } },
    'DELETE /api/customer/c2': { status: 200 },
    'DELETE /api/customer/device/d1': { status: 200 },
  })
  const updated = await tb.updateCustomer({ id: 'c1', title: 'คุณสมชาย (ใหม่)', phone: '089', email: 'a@b.co' })
  expect(updated).toEqual({ id: 'c1', title: 'คุณสมชาย (ใหม่)', phone: '089', email: 'a@b.co' })
  expect(sent(ff, 'POST', '/api/customer')[0].body).toEqual({
    id: { id: 'c1', entityType: 'CUSTOMER' },
    title: 'คุณสมชาย (ใหม่)',
    phone: '089',
    email: 'a@b.co',
  })

  await tb.deleteCustomer('c2')
  expect(ff.calls[1]).toMatchObject({ method: 'DELETE', path: '/api/customer/c2' })

  await tb.unassignDevice('d1')
  expect(ff.calls[2]).toMatchObject({ method: 'DELETE', path: '/api/customer/device/d1' })
})
```

- [ ] **Step 3: Run `src/tb/shopAdmin.test.ts` to verify it fails**

Run (from `frontend-app/`): `npx vitest run src/tb/shopAdmin.test.ts`
Expected: FAIL with `tb.updateCustomer is not a function`.

- [ ] **Step 4: Implement `updateCustomer`, `deleteCustomer`, `unassignDevice` in `src/tb/shopAdmin.ts` and `src/tb/client.ts`**

In `frontend-app/src/tb/shopAdmin.ts`:
```ts
    async updateCustomer(c: { id: string; title: string; phone: string | null; email: string | null }): Promise<Customer> {
      const body = must(await http.post<RawCustomer>('/api/customer', {
        id: { id: c.id, entityType: 'CUSTOMER' },
        title: c.title,
        phone: c.phone ?? undefined,
        email: c.email ?? undefined,
      }))
      return toCustomer(body ?? {})
    },

    async deleteCustomer(customerId: string): Promise<void> {
      must(await http.del(`/api/customer/${customerId}`))
    },
```
And right below `assignDevice`:
```ts
    async unassignDevice(deviceId: string): Promise<void> {
      must(await http.del(`/api/customer/device/${deviceId}`))
    },
```
In `frontend-app/src/tb/client.ts`, add those 3 signatures to `TbClient`.

- [ ] **Step 5: Run `src/tb/shopAdmin.test.ts` to verify it passes**

Run (from `frontend-app/`): `npx vitest run src/tb/shopAdmin.test.ts`
Expected: PASS.

- [ ] **Step 6: Update `src/test/fakeTb.ts` for the 3 methods**

In `frontend-app/src/test/fakeTb.ts`:
- Add `updatedCustomers: Customer[]`, `deletedCustomers: string[]`, `unassignedDevices: string[]` to `FakeTb` interface and initial object.
- Implement:
```ts
    async updateCustomer(c) {
      const next: Customer = { id: c.id, title: c.title, phone: c.phone, email: c.email }
      fake.updatedCustomers.push(next)
      fake.customers = fake.customers.map((x) => (x.id === c.id ? next : x))
      fake.devices = fake.devices.map((d) => (d.customerId === c.id ? { ...d, customerTitle: c.title } : d))
      return next
    },
    async deleteCustomer(customerId) {
      fake.deletedCustomers.push(customerId)
      fake.customers = fake.customers.filter((x) => x.id !== customerId)
      delete fake.users[customerId]
      fake.devices = fake.devices.map((d) => (d.customerId === customerId ? { ...d, customerId: null, customerTitle: null } : d))
    },
```
- Update `assignDevice` in `fakeTb.ts` to also update `fake.devices` (`customerId` + `customerTitle`) so query invalidation reflects new ownership in component tests:
```ts
    async assignDevice(customerId, deviceId) {
      fake.log.push(`assignDevice:${deviceId}`)
      fake.assigned[deviceId] = customerId
      const title = fake.customers.find((c) => c.id === customerId)?.title ?? null
      fake.devices = fake.devices.map((d) => (d.id === deviceId ? { ...d, customerId, customerTitle: title } : d))
    },
    async unassignDevice(deviceId) {
      fake.log.push(`unassignDevice:${deviceId}`)
      fake.unassignedDevices.push(deviceId)
      delete fake.assigned[deviceId]
      fake.devices = fake.devices.map((d) => (d.id === deviceId ? { ...d, customerId: null, customerTitle: null } : d))
    },
```

- [ ] **Step 7: Write failing mock-tb test in `e2e/mock-tb/server.test.mjs`, then implement routes in `e2e/mock-tb/server.mjs`**

In `frontend-app/e2e/mock-tb/server.mjs`:
1. Update `POST /api/customer`: if `b?.id?.id`, locate existing customer in `state.customers` (404 if missing), check title conflict excluding `existing.id`, update `{ id: existing.id, title, phone: b.phone ?? null, email: b.email ?? null }`, and return `customerJson(updated)`.
2. Add `DELETE /api/customer/:id`:
```js
      ['DELETE', /^\/api\/customer\/([^/]+)$/, ([, id]) => {
        if (!state.customers.has(id)) return tbError(res, 404, 'Customer not found', 32)
        state.customers.delete(id)
        state.customerAttrs.delete(id)
        for (const dev of state.devices.values()) {
          if (dev.customerId === id) dev.customerId = null
        }
        state.extraUsers = state.extraUsers.filter((u) => {
          if (u.customerId !== id) return true
          for (const [token, email] of state.activations) if (email === u.email) state.activations.delete(token)
          return false
        })
        return send(res, 200)
      }],
```
3. Add `DELETE /api/customer/device/:id` BEFORE `DELETE /api/customer/:id` (so `/api/customer/device/d1` matches the device route, not customer `:id`!):
```js
      ['DELETE', /^\/api\/customer\/device\/([^/]+)$/, ([, did]) => {
        const dev = state.devices.get(did)
        if (!dev) return tbError(res, 404, 'Requested resource not found!', 32)
        dev.customerId = null
        auditRow('DEVICE', dev.id, user.email, 'UNASSIGNED_FROM_CUSTOMER')
        return send(res, 200, deviceJson(dev))
      }],
```
4. Update `DELETE /api/user/:id` so `CUSTOMER_USER` accounts can also be removed cleanly in mock tests (keep `user.id` self-deletion blocked, and track deleted built-in user ids in `state.deletedUserIds` or filter `allUsers()` by `!state.deletedUserIds.has(u.id)` so even seeded mock customer users can be deleted when testing `dev:mock`).

Add test in `frontend-app/e2e/mock-tb/server.test.mjs` verifying `POST /api/customer` update, `DELETE /api/customer/device/:id`, and `DELETE /api/customer/:id`, then run:
`node --test e2e/mock-tb/server.test.mjs`
Expected: PASS.

- [ ] **Step 8: Commit Task 1**

```bash
git add frontend-app/src/tb/shopAdmin.ts frontend-app/src/tb/client.ts frontend-app/src/tb/shopAdmin.test.ts frontend-app/src/test/fakeTb.ts frontend-app/e2e/mock-tb/server.mjs frontend-app/e2e/mock-tb/server.test.mjs
git commit -m "feat(tb): add updateCustomer, deleteCustomer, and unassignDevice endpoints"
```

---

### Task 2: Shared Overlay, Role-Selectable `MemberInviteDrawer`, and `CustomerAccessOverlays`

**Files:**
- Create: `frontend-app/src/screens/shop/ShopOverlay.tsx`
- Modify: `frontend-app/src/screens/shop/InviteDrawer.tsx`
- Create: `frontend-app/src/screens/shop/CustomerAccessOverlays.tsx`
- Test: `frontend-app/src/screens/shop/customers.test.tsx` (unit/overlay tests run in Task 3 or standalone)

**Interfaces:**
- Produces (`ShopOverlay.tsx`):
  - `ShopOverlay({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode })`
- Produces (`InviteDrawer.tsx`):
  - `MemberInviteDrawer({ customer, hasOwner, onClose }: { customer: Customer | null; hasOwner: boolean; onClose: () => void })`
  - Keep `InviteDrawer` unchanged for adding a brand-new customer.
- Produces (`CustomerAccessOverlays.tsx`):
  - `EditCustomerOverlay({ customer, onClose }: { customer: Customer | null; onClose: () => void })`
  - `CustomerPondsOverlay({ customer, allPonds, onClose }: { customer: Customer | null; allPonds: ShopPond[]; onClose: () => void })`

- [ ] **Step 1: Create `src/screens/shop/ShopOverlay.tsx` and update `InviteDrawer.tsx`**

In `frontend-app/src/screens/shop/ShopOverlay.tsx`:
```tsx
import type { ReactNode } from 'react'
import { useLayout } from '@/app/layout'
import { Drawer } from '@/ui/Drawer'
import { Sheet } from '@/ui/Sheet'

/** Responsive overlay used by shop flows: bottom Sheet on phone, side Drawer on narrow/desk. */
export function ShopOverlay({ open, onClose, title, children }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const phone = useLayout() === 'phone'
  if (phone) {
    return (
      <Sheet open={open} onClose={onClose} title={title}>
        {children}
      </Sheet>
    )
  }
  return (
    <Drawer open={open} onClose={onClose} title={title}>
      {children}
    </Drawer>
  )
}
```

In `frontend-app/src/screens/shop/InviteDrawer.tsx`:
- Replace `InviteOverlay` with `ShopOverlay`.
- Rename/upgrade `FamilyInviteDrawer` → `MemberInviteDrawer` (accepting `hasOwner: boolean`):
  - Role state: `const [role, setRole] = useState<'family' | 'owner'>(() => (hasOwner ? 'family' : 'owner'))`
  - Render `<Segmented label="บทบาท" value={role} onChange={setRole} disabled={locked} options={[{ value: 'family', text: 'คนในบ้าน' }, { value: 'owner', text: 'เจ้าของบ่อ' }]} />`
  - Show contextual `<Note level="info">`:
    - When `role === 'family'`: `` `เห็นบ่อเดียวกับ ${customer.title} · สั่งปั๊มได้ ตั้งกฎและเชิญคนอื่นไม่ได้` ``
    - When `role === 'owner'`: `` `มีสิทธิ์เต็มสำหรับบ่อของ ${customer.title} · ตั้งกฎแจ้งเตือนและเชิญคนในบ้านได้` ``
  - Call `tb.inviteUser({ email: trimmedEmail, firstName: trimmedName, customerId: customer.id, family: role === 'family' })`.
  - Overlay title: `"เชิญคนเพิ่ม"`.

- [ ] **Step 2: Create `src/screens/shop/CustomerAccessOverlays.tsx`**

Implement:
1. `EditCustomerOverlay`:
   - Uses `key={customer.id}` inner form.
   - `TextField` for `ชื่อลูกค้าหรือร้าน` (`title`, required — error `'กรอกชื่อลูกค้าหรือร้าน'`), `เบอร์โทร` (`phone`), `อีเมลติดต่อ` (`email`, validated only when non-empty via `validateEmail`, with `help="ใช้ติดต่อเท่านั้น — หากเปลี่ยนอีเมลล็อกอิน ให้เชิญบัญชีใหม่แล้วลบบัญชีเดิม"`).
   - Submit calls `tb.updateCustomer({ id: customer.id, title: trimmedTitle, phone: phone.trim() || null, email: email.trim() || null })`.
   - Handles `isTaken(e)` → `'มีลูกค้าชื่อนี้อยู่แล้ว ใช้ชื่ออื่นหรือเพิ่มชื่อเล่นต่อท้าย'` and `failText(e)`.
   - On success: invalidates `qk.customers()` and `qk.shopDevices()`, shows toast `'บันทึกข้อมูลลูกค้าแล้ว'`, calls `onClose()`.
2. `CustomerPondsOverlay`:
   - Uses `key={customer.id}` inner form.
   - Computes `freePonds = allPonds.filter((p) => p.customerId === null)` and `otherPonds = allPonds.filter((p) => p.customerId !== null && p.customerId !== customer.id)`.
   - Renders `SearchField` (`ค้นหาชื่อบ่อหรือชื่อลูกค้าเดิม`).
   - Renders 2 distinct sections using `Checkbox` rows inside `.shop-inv-ponds`:
     - Group 1 (`บ่อว่าง · N`): free ponds matching query.
     - Group 2 (`ย้ายบ่อจากลูกค้ารายอื่น · M`): other customers' ponds matching query, showing `p.deviceName` + `ปัจจุบันอยู่กับ: ${p.customerTitle ?? 'ลูกค้าอื่น'}` in the label/detail.
   - If any selected pond belongs to `otherPonds`, show `<Note level="warn">บ่อที่ย้ายมาจะหายจากหน้าจอลูกค้าเดิมทันที (ชื่อบ่อและค่าตั้งเดิมในบอร์ดยังอยู่ครบ)</Note>`.
   - Submit loops sequentially over selected pond IDs, tracks `doneRef` (`Set<string>`) so retries skip already-assigned ponds without repeating calls, invalidates `qk.shopDevices()` and `qk.customers()`, shows toast (`มอบบ่อให้ลูกค้าแล้ว` or `เพิ่มบ่อแล้ว N บ่อ`), and closes (or stops with error note keeping failed selections).

- [ ] **Step 3: Run typecheck & lint on new files**

Run (from `frontend-app/`): `npm run typecheck; if ($?) { npm run lint }`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit Task 2**

```bash
git add frontend-app/src/screens/shop/ShopOverlay.tsx frontend-app/src/screens/shop/InviteDrawer.tsx frontend-app/src/screens/shop/CustomerAccessOverlays.tsx
git commit -m "feat(shop): add customer edit, pond assign/move, and role-selectable member invite overlays"
```

---

### Task 3: `CustomerDetailPanel.tsx`, `CustomersScreen.tsx`, `shop.css`, and `customers.test.tsx`

**Files:**
- Modify: `frontend-app/src/screens/shop/CustomerDetailPanel.tsx`
- Modify: `frontend-app/src/screens/shop/CustomersScreen.tsx:148-186,358-371`
- Modify: `frontend-app/src/styles/f/shop.css:525-546`
- Modify: `frontend-app/src/screens/shop/customers.test.tsx`

**Interfaces:**
- Consumes (`CustomerDetailPanel` props):
  - `allPonds: ShopPond[]`
  - `onInviteMember: (customer: Customer, hasOwner: boolean) => void`

- [ ] **Step 1: Write failing tests in `frontend-app/src/screens/shop/customers.test.tsx`**

Add tests covering every new requirement:
1. **Assign free pond + move pond from another customer to existing customer (`CustomerPondsOverlay`):**
   - Click `เพิ่มบ่อ`, verify `บ่อว่าง` and `ย้ายบ่อจากลูกค้ารายอื่น` groups appear, check `บ่อว่างหนึ่ง` (`d2`) + `บ่อโรงแรม` (`d3`), verify warning note appears, save → `tb.assigned` records `d2` and `d3`, toast shown, customer now shows 3 ponds.
2. **Unassign pond from customer (`ถอด` button + `Dialog`):**
   - Click `ถอด` on `บ่อหน้าบ้าน` (`d1`), verify `Dialog` asks confirmation (`ถอดบ่อ บ่อหน้าบ้าน ออกจาก คุณสมชาย?`), confirm → `tb.unassignedDevices` contains `d1`, pond disappears from customer's list.
3. **Edit customer (`แก้ไข` → `EditCustomerOverlay`):**
   - Click `แก้ไข`, verify note about contact-only email, update title/phone/email, save → `tb.updatedCustomers` updated, inspector shows new title.
4. **Delete customer (`ลบลูกค้า`):**
   - When customer has ponds (`คุณสมชาย`), clicking `ลบลูกค้า` opens blocking dialog explaining `ยังลบลูกค้าไม่ได้` / `ถอดหรือย้ายบ่อออกก่อน`; confirm/close does NOT call `deleteCustomer`.
   - When customer has 0 ponds (`ร้านกาแฟ`), clicking `ลบลูกค้า` opens confirmation dialog, confirming calls `tb.deleteCustomer('c4')` and navigates back to `/shop/customers`.
5. **Invite member (owner + family) & delete users (with danger warning):**
   - Clicking `เชิญคนเพิ่ม` on `ร้านกาแฟ` (0 users) defaults role to `เจ้าของบ่อ`; on `คุณสมชาย` defaults to `คนในบ้าน` and lets switching to `เจ้าของบ่อ`.
   - Clicking `ลบ` on `สมหญิง` (`family`) confirms and calls `tb.deleteUser('u1f')`.
   - Clicking `ลบ` on `สมชาย` (`owner` with ponds) opens danger dialog warning that customer won't be able to see ponds until a new account is invited; confirming calls `tb.deleteUser('u1')`.
6. **Accessibility (`vitest-axe`)** with detail panel and overlays open.

- [ ] **Step 2: Run `src/screens/shop/customers.test.tsx` to verify new tests fail**

Run (from `frontend-app/`): `npx vitest run src/screens/shop/customers.test.tsx`
Expected: FAIL because `เพิ่มบ่อ`, `แก้ไข`, `ลบลูกค้า`, `เชิญคนเพิ่ม`, `ถอด` do not exist yet.

- [ ] **Step 3: Implement updates in `CustomerDetailPanel.tsx`, `CustomersScreen.tsx`, and `shop.css`**

In `frontend-app/src/screens/shop/CustomerDetailPanel.tsx`:
- Add `allPonds: ShopPond[]` and replace `onInviteFamily` with `onInviteMember: (customer: Customer, hasOwner: boolean) => void`.
- In the customer action area (keep `.shop-cust-acts` 2-col grid so `โทร`, `ส่งลิงก์อีกครั้ง`/`ส่งลิงก์ตั้งรหัสใหม่`, `แก้ไข`, `ลบลูกค้า` align cleanly in 2 rows of 2 buttons!):
  - `แก้ไข` button opens `<EditCustomerOverlay customer={editing ? customer : null} onClose={() => setEditing(false)} />`.
  - `ลบลูกค้า` button sets `deleteOpen = true`:
    - If `ponds.length > 0`: render `<Dialog open title="ยังลบลูกค้าไม่ได้" detail={\`${customer.title} ยังมีบ่อผูกอยู่ ${ponds.length} บ่อ กรุณาถอดหรือย้ายบ่อออกให้หมดก่อนจึงจะลบลูกค้าได้\`} tone="info" confirm={{ label: 'จัดการบ่อ', variant: 'primary', onClick: () => { setDeleteOpen(false); setAddingPonds(true) } }} cancel={{ label: 'ปิด', onClick: () => setDeleteOpen(false) }} />` (note: if all ponds already belong to this customer, `จัดการบ่อ` can simply be `เข้าใจแล้ว` closing the dialog, or `ถอด` is right below — using `confirm={{ label: 'เข้าใจแล้ว', variant: 'primary', onClick: () => setDeleteOpen(false) }}` and `cancel={{ label: 'ปิด', onClick: () => setDeleteOpen(false) }}` avoids opening an empty add-ponds drawer!). Even better: check if `Dialog` can support single-action or keep `confirm` + `cancel` cleanly — let's keep `confirm={{ label: 'เข้าใจแล้ว', variant: 'primary', onClick: () => setDeleteOpen(false) }}` and `cancel={{ label: 'ปิด', onClick: () => setDeleteOpen(false) }}` (or `extra` omitted), zero changes to `Dialog.tsx`.
    - If `ponds.length === 0`: render danger `<Dialog open title={\`ลบลูกค้า ${customer.title}?\`} detail="บัญชีลูกค้าและคนในบ้านของรายนี้จะเข้าแอปไม่ได้อีก การลบนี้ย้อนกลับไม่ได้" confirm={{ label: 'ลบลูกค้า', variant: 'danger', busy: deleteBusy, onClick: () => void handleDeleteCustomer() }} cancel={{ label: 'ยกเลิก', disabled: deleteBusy, onClick: () => setDeleteOpen(false) }} />`.
- In `บ่อของลูกค้า · ${ponds.length}`:
  - `SectionHeader` has `action={{ label: 'เพิ่มบ่อ', icon: 'add', onClick: () => setAddingPonds(true) }}`.
  - Each pond row renders inside `.lst` as `<div className="row shop-row-split" key={p.id}>`:
    - Left interactive `<button type="button" className="shop-row-main" onClick={() => navigate(\`/shop/pond/${p.id}\`)}>` containing icon, `.rtx` (`p.name` + `pondStatusLine(p, now)`), and temperature value.
    - Right `<span className="rtail">` containing `<Button variant="secondary" size="sm" aria-label={\`ถอดบ่อ ${p.name}\`} onClick={() => setUnassignTarget(p)}>ถอด</Button>` (tap target `>= 44px` on phone via CSS).
  - Render `<CustomerPondsOverlay customer={addingPonds ? customer : null} allPonds={allPonds} onClose={() => setAddingPonds(false)} />`.
  - Render unassign confirmation `<Dialog open={!!unassignTarget} ...>` calling `tb.unassignDevice(unassignTarget.id)`, invalidating `qk.shopDevices()`, and showing toast `'ถอดบ่อแล้ว'`.
- In `คนที่ดูบ่อได้`:
  - `SectionHeader` action: `label: 'เชิญคนเพิ่ม'`, `onClick: () => onInviteMember(customer, hasOwner)` where `hasOwner = (users ?? []).some((u) => u.role !== 'family')`.
  - On every user row `u` in `.lst`, render in `.rtail`:
    - Existing resend button (if `!u.activated && u.id !== waitingOwner?.id`)
    - `<Button variant="secondary" size="sm" aria-label={\`ลบบัญชี ${u.firstName || u.email}\`} onClick={() => setDeleteUserTarget(u)}>ลบ</Button>`
  - When `deleteUserTarget` is set, compute `isOwnerOrLastWithPonds = (deleteUserTarget.role !== 'family' || (users?.length ?? 0) <= 1) && ponds.length > 0`.
  - Render `<Dialog>` with `variant: isOwnerOrLastWithPonds ? 'danger' : 'primary'` (or always `'danger'` for deleting an account, with extra warning detail when `isOwnerOrLastWithPonds` is true: *"บัญชีนี้เป็นเจ้าของบ่อหรือบัญชีสุดท้ายของลูกค้า หากลบแล้วลูกค้าจะเข้าแอปดูบ่อไม่ได้จนกว่าจะเชิญบัญชีใหม่"*).

In `frontend-app/src/screens/shop/CustomersScreen.tsx`:
- Replace `invitingFamily` state with `invitingMember: { customer: Customer; hasOwner: boolean } | null`.
- Pass `allPonds={shop.ponds}` and `onInviteMember={(customer, hasOwner) => setInvitingMember({ customer, hasOwner })}` to both phone and narrow/desk `<CustomerDetailPanel />`.
- Render `<MemberInviteDrawer customer={invitingMember?.customer ?? null} hasOwner={invitingMember?.hasOwner ?? true} onClose={() => setInvitingMember(null)} />`.

In `frontend-app/src/styles/f/shop.css`:
- Add `.f .shop-row-split`, `.f .shop-row-main`, `.f .shop-row-acts` (for multiple trailing buttons in user rows), `.f .shop-pond-group` (group heading inside `CustomerPondsOverlay` & `PondAccessOverlay`), and phone `min-height: 44px` on action buttons inside `.shop-row-split .rtail .btn`. All strictly using `tokens.css` variables.

- [ ] **Step 4: Run `src/screens/shop/customers.test.tsx` + `src/arch.test.ts` + `src/styles/css.test.ts`**

Run (from `frontend-app/`): `npx vitest run src/screens/shop/customers.test.tsx src/arch.test.ts src/styles/css.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add frontend-app/src/screens/shop/CustomerDetailPanel.tsx frontend-app/src/screens/shop/CustomersScreen.tsx frontend-app/src/styles/f/shop.css frontend-app/src/screens/shop/customers.test.tsx
git commit -m "feat(shop): manage customer ponds, profile edit/delete, and user accounts in CustomerDetailPanel"
```

---

### Task 4: Pond-Side Access Management (`/shop/pond/:id` & `PondAccessOverlay`)

**Files:**
- Create: `frontend-app/src/screens/shop/PondAccessOverlay.tsx`
- Modify: `frontend-app/src/screens/shop/ShopPondScreen.tsx:438-520,625-673`
- Modify: `frontend-app/src/screens/shop/shopPond.test.tsx`

**Interfaces:**
- Produces (`PondAccessOverlay.tsx`):
  - `PondAccessOverlay({ open, pond, customers, pondCounts, onClose }: { open: boolean; pond: ShopPond; customers: Customer[]; pondCounts: Map<string, number>; onClose: () => void })`

- [ ] **Step 1: Write failing tests in `frontend-app/src/screens/shop/shopPond.test.tsx`**

Add tests for `/shop/pond/d1` (and an unassigned pond `d2`) on both `phone` and `desk` layouts:
1. Shows current customer (`คุณสมชาย`) and opens `สิทธิ์เข้าถึงบ่อ` overlay on click (`จัดการสิทธิ์` on desk / `สิทธิ์เข้าถึงบ่อ` row on phone).
2. Unassigned pond (`customerId: null`) lets shop pick a customer (`คุณสมชาย`) and save immediately via `tb.assignDevice('c1', 'd2')` without extra confirm dialog.
3. Assigned pond (`d1` owned by `c1`) switching to `c2` (`โรงแรมริมน้ำ`) or `ไม่มีลูกค้า (ถอดบ่อเป็นบ่อว่าง)` opens confirm `Dialog` warning that `คุณสมชาย` will lose access, then calls `tb.assignDevice('c2', 'd1')` or `tb.unassignDevice('d1')`.
4. `vitest-axe` check passes on `ShopPondScreen` with `PondAccessOverlay` open.

- [ ] **Step 2: Run `src/screens/shop/shopPond.test.tsx` to verify new tests fail**

Run (from `frontend-app/`): `npx vitest run src/screens/shop/shopPond.test.tsx`
Expected: FAIL because `สิทธิ์เข้าถึงบ่อ` / `จัดการสิทธิ์` is not rendered yet.

- [ ] **Step 3: Create `src/screens/shop/PondAccessOverlay.tsx` and wire it into `ShopPondScreen.tsx`**

In `frontend-app/src/screens/shop/PondAccessOverlay.tsx`:
- Uses `<ShopOverlay open={open} onClose={...} title={\`สิทธิ์เข้าถึงบ่อ · ${pond.name}\`}>`.
- Shows current access `<Note level="info">` (`ลูกค้าปัจจุบัน: ...` or `ยังไม่มีลูกค้า (บ่อว่าง)`).
- `<SearchField label="ค้นหาลูกค้า" ... />`
- `<div role="radiogroup" aria-label="เลือกลูกค้าที่เข้าถึงบ่อ">` using `<OptionRow />`:
  - When `pond.customerId !== null`, first option (`value = '__none__'`): `title="ไม่มีลูกค้า (ถอดบ่อเป็นบ่อว่าง)"`, `detail="ลูกค้าปัจจุบันจะไม่เห็นบ่อนี้ในแอป"`.
  - Matching customers from `customers`: `title={c.title}`, `detail={[c.phone, \`${pondCounts.get(c.id) ?? 0} บ่อ\`].filter(Boolean).join(' · ')}`.
- Save button (`บันทึกสิทธิ์`):
  - If selected value equals current (`pond.customerId ?? '__none__'`), close directly.
  - If `pond.customerId === null` (assigning a free pond), call `tb.assignDevice(selectedId, pond.id)` immediately.
  - If `pond.customerId !== null` (moving or unassigning), open `<Dialog>` confirming impact on `pond.customerTitle ?? 'ลูกค้าเดิม'`, and on confirm call `tb.unassignDevice(pond.id)` (when `'__none__'`) or `tb.assignDevice(selectedId, pond.id)`.
  - On success: invalidate `qk.shopDevices()` and `qk.customers()`, show toast, call `onClose()`.

In `frontend-app/src/screens/shop/ShopPondScreen.tsx`:
- Pass `customers` list + `pondCounts` (derived from `shop.ponds`) + `onManageAccess={() => setAccessOpen(true)}` to `OverviewTab`.
- On **phone**: in the bottom `<List>` of `OverviewTab`, add `<ListRow icon="user" tone={pond.customerId ? 'blue' : 'off'} lit={!!pond.customerId} title="สิทธิ์เข้าถึงบ่อ" detail={pond.customerTitle ?? 'ยังไม่มีลูกค้า — แตะเพื่อมอบบ่อ'} trailing="chevron" onClick={onManageAccess} />`.
- On **desktop (`!isPhone`)**: in `OverviewTab`'s bento grid (inside the `บอร์ด` card or a compact `สิทธิ์เข้าถึงบ่อ` row inside the `ตั้งค่าช่าง`/`บอร์ด` card, or a dedicated row with `Button variant="link" size="sm"`): add `<KeyValueRow label="ลูกค้าที่เข้าถึง" value={<span className="shop-fw-cell"><span>{pond.customerTitle ?? 'ยังไม่มีลูกค้า'}</span><Button variant="link" size="sm" onClick={onManageAccess}>{pond.customerId ? 'จัดการสิทธิ์' : 'มอบบ่อ'}</Button></span>} />` right inside the `บอร์ด` card (or a dedicated card `สิทธิ์เข้าถึงบ่อ`) so it sits above the fold with zero clutter!
- Render `<PondAccessOverlay open={accessOpen} pond={pond} customers={customers.data ?? []} pondCounts={pondCounts} onClose={() => setAccessOpen(false)} />` inside `ShopPondScreen`.

- [ ] **Step 4: Run `src/screens/shop/shopPond.test.tsx` + `src/arch.test.ts`**

Run (from `frontend-app/`): `npx vitest run src/screens/shop/shopPond.test.tsx src/arch.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 4**

```bash
git add frontend-app/src/screens/shop/PondAccessOverlay.tsx frontend-app/src/screens/shop/ShopPondScreen.tsx frontend-app/src/screens/shop/shopPond.test.tsx
git commit -m "feat(shop): manage pond customer access from ShopPondScreen"
```

---

### Task 5: E2E Tests, Living Docs, Canvas Look Check, and Full Verification Gate

**Files:**
- Modify: `frontend-app/e2e/shop.spec.ts`
- Modify: `docs/frontend/map.md`

- [ ] **Step 1: Add Playwright E2E test to `frontend-app/e2e/shop.spec.ts`**

Read the customer/pond tests at the end of `frontend-app/e2e/shop.spec.ts` and add a focused E2E test covering:
- Opening `/shop/customers`, creating or selecting a customer, editing customer name/phone, adding/unassigning a pond, inviting a member, and managing access from `/shop/pond/:id`.

- [ ] **Step 2: Update `docs/frontend/map.md`**

Add `ShopOverlay.tsx`, `CustomerAccessOverlays.tsx`, and `PondAccessOverlay.tsx` to the `src/screens/shop/` entry in `docs/frontend/map.md` (keeping the table concise).

- [ ] **Step 3: Run Full Tiered Verification Gate (from `frontend-app/`)**

Run in order (never run Playwright concurrently with `dev:mock`):
1. `npm run typecheck`
2. `npm run lint`
3. `npm run build`
4. `npm run size` (verify Initial JS < 250 KB gzip)
5. `npm test` (full Vitest suite)
6. `node --test e2e/mock-tb/server.test.mjs`
7. `npx playwright test --grep-invert zz-shots`

- [ ] **Step 4: Canvas Look Check (`390x844` phone & `1440x900` desk, light & dark)**

Capture screenshots of `/shop/customers` and `/shop/pond/:id` (plus opened overlays) against the running app and compare visually against `design/canvas/project/F-ShopPhone.dc.html` and `F-ShopDesk.dc.html` using `design/canvas/shoot.mjs`. Inspect the screenshots with `read_file` to verify layout, contrast, tap targets (`>= 44 px` on phone), and Thai copy. Fix any visual regressions and re-run verification if anything changes.

- [ ] **Step 5: Commit Task 5**

```bash
git add frontend-app/e2e/shop.spec.ts docs/frontend/map.md
git commit -m "test(shop): add E2E coverage and update frontend map for customer/pond access"
```
