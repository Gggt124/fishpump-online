# Shop Unbound Pond Access & Customer Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the dead-end UX on `/shop/pond/:deviceId` when a pond is unassigned or its customer account is not yet activated by providing 3 clear client-access states (with actionable shortcuts) and allowing the shop to edit customer-level pond settings (`safe`, `pump`, `wash`, `wifi`) directly inside `/shop/pond/:deviceId?tab=tech`.

**Architecture:** Reuse existing `SafeRangeBody`, `PumpTimerBody`, `WashTimerBody`, and `WifiBody` from `src/screens/settings/` by exporting the latter three with optional `backTo` and `backState` props, mounting them through a thin wrapper (`src/screens/shop/ShopPondCustomerSettings.tsx`) under `/shop/pond/:deviceId/*` inside `ShopPondScreen`'s existing `<PondLiveProvider>` + `<DetailHost>`. Upgrade `ShopPondScreen.tsx`'s client-access controls and `TechTab` using existing `PondAccessOverlay`, `useInviteRecovery`, and `InviteRecoveryView`.

**Tech Stack:** React 19, TypeScript, React Router v7, TanStack Query v5, Vitest + Testing Library + vitest-axe, Vite, oxlint.

## Global Constraints

- Edit only files under `frontend-app/` and tracking docs under `docs/`; keep `firmware/`, `thingsboard/`, and `notify/` read-only.
- Stay on the current feature branch; never create a new branch/worktree, push, merge into `main`, `git stash`, `git reset`, or `git checkout --`.
- Never stage `frontend-app/e2e/zz-shots.spec.ts`, `frontend-app/dist/`, `firmware/.vscode/settings.json`, `.claude/launch.json`, `.superpowers/`, `design/canvas/`, or `design/look-check-*/`.
- Preserve `src/arch.test.ts` and `src/styles/css.test.ts`: zero direct `.rpc` calls from `src/screens/settings/`, zero `applyViaShop` / `useShopSave` imports outside `src/tb/` & `src/shop/useShopSave.ts`, design tokens only (zero `#hex`/`rgb`/`rgba`/`hsl` literals), `<Icon />` only for UI icons, zero `<Icon style="duo" tone="off" />`, tap targets `>= 44 px` on phone, text `>= 12 px`, zero `vitest-axe` violations, and initial bundle `< 250 KB` gzip (`npm run size`).
- Do **not** edit `กฎของลูกค้า` (`1..999`) or add ad-hoc pump/chiller/wash test RPC controls beyond the existing `dryRunLocked` unlock button.
- Do **not** change `?preview=1`, `PondRoute.tsx`, `CustomerF.tsx`, or `ImpersonationBar`.
- Preserve exact Thai copy and design decisions in [`docs/superpowers/specs/2026-12-25-shop-unbound-pond-access-design.md`](../specs/2026-12-25-shop-unbound-pond-access-design.md).
- Follow `frontend-app/AGENTS.md` §6 Fast Gate after final edits; offer slow/deep checks (Full Vitest, Playwright E2E, OpenDesign Look Check) as optional follow-ups.

---

## File Structure

| File | Responsibility |
|---|---|
| `frontend-app/src/screens/settings/SafeRangeScreen.tsx` | Add optional `backState?: unknown` prop to exported `SafeRangeBody` and pass to `DetailFrame`/`FormFrame` |
| `frontend-app/src/screens/settings/PumpTimerScreen.tsx` | Export `PumpTimerBody` and add optional `backTo?: string` (default `'/settings'`) and `backState?: unknown` props |
| `frontend-app/src/screens/settings/WashTimerScreen.tsx` | Export `WashTimerBody` and add optional `backTo?: string` (default `'/settings'`) and `backState?: unknown` props |
| `frontend-app/src/screens/settings/WifiScreen.tsx` | Export `WifiBody` and add optional `backTo?: string` (default `'/settings'`) and `backState?: unknown` props |
| `frontend-app/src/screens/shop/ShopPondCustomerSettings.tsx` | Shop route wrappers (`ShopSafeRangeRoute`, `ShopPumpTimerRoute`, `ShopWashTimerRoute`, `ShopWifiRoute`) reading `pondId`/`name` from `usePondLive()` and forwarding `backTo=/shop/pond/${pondId}?tab=tech` + `pondBackStateOf(location.state)` |
| `frontend-app/src/app/shopRoutes.tsx` | Re-export the 4 new shop route wrappers |
| `frontend-app/src/app/routes.tsx` | Register nested `safe`, `pump`, `wash`, `wifi` routes under `/shop/pond/:deviceId` |
| `frontend-app/src/screens/shop/ShopPondScreen.tsx` | Upgrade `TechTab` (`ค่าฝั่งลูกค้า` editable rows + `Wi‑Fi ของบอร์ด`) and upgrade `ShopPondBody` / `OverviewTab` client-access controls into 3 explicit states with `useInviteRecovery` + `InviteRecoveryView` |
| `frontend-app/src/screens/shop/shopPond.test.tsx` | Update 2 superseded assertions and add tests for the 4 nested routes, `TechTab`, all 3 access states (desk + phone), clipboard failure retry, `alreadyActive` invalidation, and `vitest-axe` |
| `docs/frontend/map.md` | Document `ShopPondCustomerSettings.tsx` and the 4 new shop routes |
| `docs/frontend/history.md` | Record the approved UX decision for unbound/pending shop pond access |

---

### Task 1: Export Settings Bodies and Wire Nested Shop Routes

**Files:**
- Modify: `frontend-app/src/screens/settings/SafeRangeScreen.tsx:100-118,255-275`
- Modify: `frontend-app/src/screens/settings/PumpTimerScreen.tsx:35-38,125-135`
- Modify: `frontend-app/src/screens/settings/WashTimerScreen.tsx:33-36,148-158`
- Modify: `frontend-app/src/screens/settings/WifiScreen.tsx:45-48,105-110`
- Create: `frontend-app/src/screens/shop/ShopPondCustomerSettings.tsx`
- Modify: `frontend-app/src/app/shopRoutes.tsx:30-48`
- Modify: `frontend-app/src/app/routes.tsx:100-108,300-310`
- Test: `frontend-app/src/screens/shop/shopPond.test.tsx`

**Interfaces:**
- Produces from `src/screens/settings/`:
  - `SafeRangeBody({ deviceId, pondTitle?, backTo?, backState?, returnTo? })`
  - `PumpTimerBody({ deviceId, pondTitle, backTo = '/settings', backState? })`
  - `WashTimerBody({ deviceId, pondTitle, backTo = '/settings', backState? })`
  - `WifiBody({ deviceId, pondTitle, backTo = '/settings', backState? })`
- Produces from `src/screens/shop/ShopPondCustomerSettings.tsx` (re-exported by `src/app/shopRoutes.tsx`):
  - `ShopSafeRangeRoute()`, `ShopPumpTimerRoute()`, `ShopWashTimerRoute()`, `ShopWifiRoute()`

- [ ] **Step 1: Write failing tests in `frontend-app/src/screens/shop/shopPond.test.tsx`**

Append to `frontend-app/src/screens/shop/shopPond.test.tsx`:
```tsx
test('shop pond customer setting routes open safe, pump, wash, and wifi as Drawer on desk and full page returning to ?tab=tech on phone', async () => {
  const user = userEvent.setup()
  const cases = [
    { sub: 'safe', title: 'ช่วงปกติของน้ำ' },
    { sub: 'pump', title: 'ตั้งเวลาปั๊ม' },
    { sub: 'wash', title: 'ตั้งเวลาล้างกรอง' },
    { sub: 'wifi', title: 'Wi‑Fi ของบอร์ด' },
  ] as const

  for (const { sub, title } of cases) {
    const desk = renderApp(setup(), `/shop/pond/d1/${sub}`, { layout: 'desk' })
    const dlg = await screen.findByRole('dialog', { name: title })
    expect(within(dlg).getByText(/บ่อหน้าบ้าน|HomeWiFi|ชุดเวลา 1|รอบล้างกรอง|อุณหภูมิน้ำ/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'บ่อหน้าบ้าน' })).toBeInTheDocument()
    desk.unmount()

    const phone = renderApp(setup(), `/shop/pond/d1/${sub}`, { layout: 'phone' })
    await screen.findByRole('heading', { level: 1, name: title })
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'กลับ' }))
    await waitFor(() =>
      expect(`${phone.router.state.location.pathname}${phone.router.state.location.search}`).toBe('/shop/pond/d1?tab=tech'),
    )
    phone.unmount()
  }
})

test('shop pond customer setting routes preserve pondBackTo state when returning to ?tab=tech', async () => {
  const user = userEvent.setup()
  const r = renderApp(setup(), '/shop/customers/c1', { layout: 'phone' })
  await user.click(await screen.findByRole('button', { name: /^บ่อหน้าบ้าน/ }))
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/pond/d1'))
  await r.router.navigate('/shop/pond/d1/pump', { state: { pondBackTo: '/shop/customers/c1' } })
  await screen.findByRole('heading', { level: 1, name: 'ตั้งเวลาปั๊ม' })
  await user.click(screen.getByRole('button', { name: 'กลับ' }))
  await waitFor(() =>
    expect(`${r.router.state.location.pathname}${r.router.state.location.search}`).toBe('/shop/pond/d1?tab=tech'),
  )
  await user.click(screen.getByRole('button', { name: 'กลับ' }))
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/customers/c1'))
})
```

- [ ] **Step 2: Run targeted Vitest to verify the new tests fail**

Run (from `frontend-app/`):
`npx vitest run src/screens/shop/shopPond.test.tsx -t "shop pond customer setting routes"`
Expected: FAIL because `/shop/pond/d1/safe|pump|wash|wifi` are not registered and redirect to `/`.

- [ ] **Step 3: Add `backTo` / `backState` and export the 3 bodies in `src/screens/settings/`**

1. In `frontend-app/src/screens/settings/SafeRangeScreen.tsx`:
   - Add `backState?: unknown` to `SafeRangeBody` props and pass `backState={backState}` to both `<DetailFrame ...>` (line 260) and `<FormFrame ...>` (line 270).
2. In `frontend-app/src/screens/settings/PumpTimerScreen.tsx`:
   - Change `function PumpTimerBody({ deviceId, pondTitle }: { deviceId: string; pondTitle: string })` to:
     ```tsx
     export function PumpTimerBody({
       deviceId,
       pondTitle,
       backTo = '/settings',
       backState,
     }: {
       deviceId: string
       pondTitle: string
       backTo?: string
       backState?: unknown
     }) {
     ```
   - Pass `backTo={backTo}` and `backState={backState}` to `<FormFrame>` (line 130).
3. In `frontend-app/src/screens/settings/WashTimerScreen.tsx`:
   - Change `function WashTimerBody({ deviceId, pondTitle }: { deviceId: string; pondTitle: string })` to:
     ```tsx
     export function WashTimerBody({
       deviceId,
       pondTitle,
       backTo = '/settings',
       backState,
     }: {
       deviceId: string
       pondTitle: string
       backTo?: string
       backState?: unknown
     }) {
     ```
   - Pass `backTo={backTo}` and `backState={backState}` to `<FormFrame>` (line 152).
4. In `frontend-app/src/screens/settings/WifiScreen.tsx`:
   - Change `function WifiBody({ deviceId, pondTitle }: { deviceId: string; pondTitle: string })` to:
     ```tsx
     export function WifiBody({
       deviceId,
       pondTitle,
       backTo = '/settings',
       backState,
     }: {
       deviceId: string
       pondTitle: string
       backTo?: string
       backState?: unknown
     }) {
     ```
   - Pass `backTo={backTo}` and `backState={backState}` to `<DetailFrame>` (line 106).

- [ ] **Step 4: Create `frontend-app/src/screens/shop/ShopPondCustomerSettings.tsx`**

```tsx
// Shop route wrappers reusing customer settings bodies inside ShopPondScreen's PondLiveProvider + DetailHost.
import { useLocation } from 'react-router'
import { pondBackStateOf } from '@/app/safeFrom'
import { usePondLive } from '@/pond/usePondLive'
import { PumpTimerBody } from '@/screens/settings/PumpTimerScreen'
import { SafeRangeBody } from '@/screens/settings/SafeRangeScreen'
import { WashTimerBody } from '@/screens/settings/WashTimerScreen'
import { WifiBody } from '@/screens/settings/WifiScreen'

function useShopPondChildProps() {
  const { pondId, name } = usePondLive()
  const location = useLocation()
  return {
    key: pondId,
    deviceId: pondId,
    pondTitle: name,
    backTo: `/shop/pond/${pondId}?tab=tech`,
    backState: pondBackStateOf(location.state),
  }
}

export function ShopSafeRangeRoute() {
  const { key, ...props } = useShopPondChildProps()
  return <SafeRangeBody key={key} {...props} />
}

export function ShopPumpTimerRoute() {
  const { key, ...props } = useShopPondChildProps()
  return <PumpTimerBody key={key} {...props} />
}

export function ShopWashTimerRoute() {
  const { key, ...props } = useShopPondChildProps()
  return <WashTimerBody key={key} {...props} />
}

export function ShopWifiRoute() {
  const { key, ...props } = useShopPondChildProps()
  return <WifiBody key={key} {...props} />
}
```

- [ ] **Step 5: Export in `src/app/shopRoutes.tsx` and register routes in `src/app/routes.tsx`**

In `frontend-app/src/app/shopRoutes.tsx`, add:
```tsx
export {
  ShopPumpTimerRoute,
  ShopSafeRangeRoute,
  ShopWashTimerRoute,
  ShopWifiRoute,
} from '@/screens/shop/ShopPondCustomerSettings'
```

In `frontend-app/src/app/routes.tsx`:
- Add lazy loaders right after `LazyShopRuleEdit`:
  ```tsx
  const LazyShopSafeRange = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopSafeRangeRoute })))
  const LazyShopPumpTimer = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopPumpTimerRoute })))
  const LazyShopWashTimer = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopWashTimerRoute })))
  const LazyShopWifi = lazy(() => loadShopRoutes().then((m) => ({ default: m.ShopWifiRoute })))
  ```
- Under `<Route path="/shop/pond/:deviceId" element={<LazyShopPond />}>`, add:
  ```tsx
  <Route path="safe" element={<LazyShopSafeRange />} />
  <Route path="pump" element={<LazyShopPumpTimer />} />
  <Route path="wash" element={<LazyShopWashTimer />} />
  <Route path="wifi" element={<LazyShopWifi />} />
  ```

- [ ] **Step 6: Run targeted Vitest + settings regression tests**

Run (from `frontend-app/`):
`npx vitest run src/screens/shop/shopPond.test.tsx -t "shop pond customer setting routes" src/screens/settings/safeRange.test.tsx src/screens/settings/guardWifi.test.tsx`
Expected: PASS.

- [ ] **Step 7: Commit Task 1**

```bash
git add frontend-app/src/screens/settings/SafeRangeScreen.tsx frontend-app/src/screens/settings/PumpTimerScreen.tsx frontend-app/src/screens/settings/WashTimerScreen.tsx frontend-app/src/screens/settings/WifiScreen.tsx frontend-app/src/screens/shop/ShopPondCustomerSettings.tsx frontend-app/src/app/shopRoutes.tsx frontend-app/src/app/routes.tsx frontend-app/src/screens/shop/shopPond.test.tsx
git commit -m "feat(shop): mount customer safe, pump, wash, and wifi settings under /shop/pond/:deviceId"
```

---

### Task 2: Upgrade `TechTab` in `ShopPondScreen.tsx` (`ค่าฝั่งลูกค้า`)

**Files:**
- Modify: `frontend-app/src/screens/shop/ShopPondScreen.tsx:18-22,194-279`
- Test: `frontend-app/src/screens/shop/shopPond.test.tsx`

- [ ] **Step 1: Update the `TechTab` test and add navigation + `vitest-axe` tests in `frontend-app/src/screens/shop/shopPond.test.tsx`**

Replace the test `'ตั้งค่าจากร้าน tab shows shop settings and customer settings without the archived pond technician editor'` (lines 181-199) with:
```tsx
test('ตั้งค่าจากร้าน tab shows shop settings and editable customer settings without the archived pond technician editor', async () => {
  const user = userEvent.setup()
  const tb = setup()
  renderApp(tb, '/shop/pond/d1', { layout: 'desk' })

  await user.click(await screen.findByRole('tab', { name: 'ตั้งค่าจากร้าน' }))
  expect(screen.getByText(phrase('ค่าส่วนนี้ลูกค้าแก้ไม่ได้ เห็นอย่างเดียว · บันทึกแล้วบอร์ดใช้ทันที'))).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'ตั้งค่าจากร้าน' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /กันปั๊มเดินแห้ง/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /กราฟความเย็น/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /กฎจากร้าน/ })).toBeInTheDocument()

  expect(screen.getByRole('heading', { name: 'ค่าฝั่งลูกค้า' })).toBeInTheDocument()
  expect(screen.getByText('ร้านแก้ได้ · ลูกค้าแก้เองได้ด้วย')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /ช่วงปกติของน้ำ/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /ตั้งเวลาปั๊ม/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /ล้างกรอง/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Wi‑Fi ของบอร์ด.*ต่ออยู่ · HomeWiFi/ })).toBeInTheDocument()
  expect(screen.getByText('1 กฎ')).toBeInTheDocument()

  expect(screen.queryByLabelText('ชื่อช่างประจำบ่อ')).toBeNull()
  expect(screen.queryByLabelText('เบอร์ช่างประจำบ่อ')).toBeNull()
  expect(screen.queryByRole('button', { name: 'บันทึกช่างประจำบ่อ' })).toBeNull()
  expect(tb.techWrites).toEqual([])
})

test('TechTab navigates to customer setting drawers and handles missing wifi snapshot', async () => {
  const user = userEvent.setup()
  const tb = setup({ client: { wifi: undefined } })
  const r = renderApp(tb, '/shop/pond/d1?tab=tech', { layout: 'desk' })

  expect(await screen.findByRole('button', { name: /Wi‑Fi ของบอร์ด.*ยังไม่ได้ค่าจากบอร์ด/ })).toBeInTheDocument()
  expect(await axe(r.container)).toHaveNoViolations()

  await user.click(screen.getByRole('button', { name: /ช่วงปกติของน้ำ/ }))
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/pond/d1/safe'))
  expect(await screen.findByRole('dialog', { name: 'ช่วงปกติของน้ำ' })).toBeInTheDocument()
})
```

- [ ] **Step 2: Run targeted Vitest to verify the updated/new tests fail**

Run (from `frontend-app/`):
`npx vitest run src/screens/shop/shopPond.test.tsx -t "ตั้งค่าจากร้าน tab|TechTab navigates"`
Expected: FAIL because `TechTab` still renders `ลูกค้าตั้งเอง` / `ดูอย่างเดียว` as `KeyValueRow`.

- [ ] **Step 3: Implement `ค่าฝั่งลูกค้า` section in `TechTab` (`ShopPondScreen.tsx`)**

In `frontend-app/src/screens/shop/ShopPondScreen.tsx`:
- Add import `import { wifiFrom } from '@/domain/wifi'` near line 19.
- In `TechTab`, compute `wifiText`:
  ```tsx
  const wifi = wifiFrom(live.snapshot.client.wifi?.value)
  const wifiText = !wifi ? 'ยังไม่ได้ค่าจากบอร์ด' : wifi.ssid ? `ต่ออยู่ · ${wifi.ssid}` : 'ไม่ได้ต่อ Wi‑Fi'
  ```
- Replace the second `<section aria-label="ลูกค้าตั้งเอง">` (lines 268-276) with:
  ```tsx
      <section aria-label="ค่าฝั่งลูกค้า">
        <SectionHeader title="ค่าฝั่งลูกค้า" note="ร้านแก้ได้ · ลูกค้าแก้เองได้ด้วย" />
        <List>
          <ListRow
            icon="temp"
            tone="temp"
            title="ช่วงปกติของน้ำ"
            detail={safeRangeText}
            trailing="chevron"
            onClick={() => onOpen('safe')}
          />
          <ListRow
            icon="pump"
            tone="pump"
            title="ตั้งเวลาปั๊ม"
            detail={pumpText}
            trailing="chevron"
            onClick={() => onOpen('pump')}
          />
          <ListRow
            icon="wash"
            tone="wash"
            title="ล้างกรอง"
            detail={washText}
            trailing="chevron"
            onClick={() => onOpen('wash')}
          />
          <ListRow
            icon="wifi"
            tone={wifi?.ssid ? 'guard' : 'off'}
            lit={!!wifi?.ssid}
            title="Wi‑Fi ของบอร์ด"
            detail={wifiText}
            trailing="chevron"
            onClick={() => onOpen('wifi')}
          />
          <KeyValueRow label="กฎของลูกค้า" value={`${customerRules.length} กฎ`} numeric />
        </List>
      </section>
  ```

- [ ] **Step 4: Run targeted Vitest + `arch.test.ts`**

Run (from `frontend-app/`):
`npx vitest run src/screens/shop/shopPond.test.tsx src/arch.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add frontend-app/src/screens/shop/ShopPondScreen.tsx frontend-app/src/screens/shop/shopPond.test.tsx
git commit -m "feat(shop): make customer pond settings editable from TechTab"
```

---

### Task 3: Upgrade Client-Access Actions on `ShopPondScreen.tsx` (3 Explicit States)

**Files:**
- Modify: `frontend-app/src/screens/shop/ShopPondScreen.tsx:41-46,281-315,478-531,596-737,807-866`
- Test: `frontend-app/src/screens/shop/shopPond.test.tsx`

- [ ] **Step 1: Update superseded fallback test and add tests for all 3 access states + invite recovery**

Replace `'shop pond falls back to read-only preview link when unassigned or customer not activated, and disables while loading users'` (lines 728-741) with:
```tsx
test('shop pond shows actionable access states for unassigned, pending invite, no-account customer, and loading users', async () => {
  const user = userEvent.setup()

  // 1. Unassigned pond on desk: primary มอบบ่อให้ลูกค้า opens PondAccessOverlay + secondary ดูแบบที่ลูกค้าเห็น
  const tbFreeDesk = setup()
  tbFreeDesk.devices = [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน', customerId: null, customerTitle: null, firmwareId: null, createdTime: 1 }]
  const rFreeDesk = renderApp(tbFreeDesk, '/shop/pond/d1', { layout: 'desk' })
  await user.click(await screen.findByRole('button', { name: 'มอบบ่อให้ลูกค้า' }))
  expect(await screen.findByRole('dialog', { name: 'สิทธิ์เข้าถึงบ่อ · บ่อหน้าบ้าน' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'ดูแบบที่ลูกค้าเห็น' })).toHaveAttribute('href', '/pond/d1?preview=1')
  expect(await axe(rFreeDesk.container)).toHaveNoViolations()
  rFreeDesk.unmount()

  // 2. Unassigned pond on phone: uses existing สิทธิ์เข้าถึงบ่อ row (no duplicate มอบบ่อให้ลูกค้า row) + preview link
  const tbFreePhone = setup()
  tbFreePhone.devices = [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน', customerId: null, customerTitle: null, firmwareId: null, createdTime: 1 }]
  const rFreePhone = renderApp(tbFreePhone, '/shop/pond/d1', { layout: 'phone' })
  expect(await screen.findByRole('button', { name: /สิทธิ์เข้าถึงบ่อ.*ยังไม่มีลูกค้า/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /มอบบ่อให้ลูกค้า/ })).toBeNull()
  expect(screen.getByRole('link', { name: /ดูแบบที่ลูกค้าเห็น/ })).toHaveAttribute('href', '/pond/d1?preview=1')
  expect(screen.getByText(phrase('ยังไม่ได้มอบให้ลูกค้า — ตั้งค่าบ่อในหน้าร้านได้ หรือมอบบ่อเพื่อให้ลูกค้าเข้าใช้'))).toBeInTheDocument()
  expect(await axe(rFreePhone.container)).toHaveNoViolations()
  rFreePhone.unmount()

  // 3. Assigned customer with pending activation: คัดลอกลิงก์เชิญ + ดูแบบที่ลูกค้าเห็น + clipboard-blocked recovery
  const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  const tbPending = setup()
  tbPending.users.c1 = [{ id: 'u1', email: 'somchai@gmail.com', firstName: 'สมชาย', authority: 'CUSTOMER_USER', role: null, lastLoginTs: null, activated: false }]
  tbPending.activationLinkInfo = async () => ({ url: 'https://tb.local/activate?t=abc', ttlMs: 86_400_000 })
  const rPending = renderApp(tbPending, '/shop/pond/d1', { layout: 'phone' })
  await user.click(await screen.findByRole('button', { name: /คัดลอกลิงก์เชิญ/ }))
  expect(await screen.findByText(phrase('เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ กดปุ่มด้านล่างเพื่อคัดลอกอีกครั้ง'))).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'กดคัดลอกอีกครั้ง คุณสมชาย' }))
  expect(await screen.findByText('คัดลอกลิงก์เชิญแล้ว · ใช้ได้ 24 ชั่วโมง')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /ดูแบบที่ลูกค้าเห็น/ })).toHaveAttribute('href', '/pond/d1?preview=1')
  expect(screen.getByText(phrase('รอลูกค้าเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้'))).toBeInTheDocument()
  rPending.unmount()

  // 4. Assigned customer with pending user that turns out already active: refetches customer users -> impersonation button appears
  const tbNowActive = setup()
  let active = false
  tbNowActive.customerUsers = async () => [
    { id: 'u1', email: 'somchai@gmail.com', firstName: 'สมชาย', authority: 'CUSTOMER_USER', role: null, lastLoginTs: active ? NOW : null, activated: active },
  ]
  tbNowActive.activationLinkInfo = async () => {
    active = true
    throw new HttpError(400, { message: 'User is already active' })
  }
  const rActive = renderApp(tbNowActive, '/shop/pond/d1', { layout: 'desk' })
  await user.click(await screen.findByRole('button', { name: 'คัดลอกลิงก์เชิญ' }))
  expect(await screen.findByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' })).toBeInTheDocument()
  rActive.unmount()

  // 5. Assigned customer with 0 accounts: เปิดหน้าลูกค้า -> /shop/customers/c1 + ดูแบบที่ลูกค้าเห็น
  const tbNoUser = setup()
  tbNoUser.users.c1 = []
  const rNoUser = renderApp(tbNoUser, '/shop/pond/d1', { layout: 'desk' })
  expect(await screen.findByRole('link', { name: 'เปิดหน้าลูกค้า' })).toHaveAttribute('href', '/shop/customers/c1')
  expect(screen.getByRole('link', { name: 'ดูแบบที่ลูกค้าเห็น' })).toHaveAttribute('href', '/pond/d1?preview=1')
  rNoUser.unmount()

  // 6. Loading users keeps disabled เข้าใช้งานในนามลูกค้า and hides preview link
  const tbLoading = setup()
  tbLoading.customerUsers = () => new Promise(() => {})
  renderApp(tbLoading, '/shop/pond/d1', { layout: 'desk' })
  const loadingBtn = await screen.findByRole('button', { name: 'เข้าใช้งานในนามลูกค้า' })
  expect(loadingBtn).toBeDisabled()
  expect(screen.queryByRole('link', { name: /ดูแบบที่ลูกค้าเห็น/ })).toBeNull()
})
```

- [ ] **Step 2: Run targeted Vitest to verify the new test fails**

Run (from `frontend-app/`):
`npx vitest run src/screens/shop/shopPond.test.tsx -t "shop pond shows actionable access states"`
Expected: FAIL because `มอบบ่อให้ลูกค้า`, `คัดลอกลิงก์เชิญ`, and `เปิดหน้าลูกค้า` do not exist yet.

- [ ] **Step 3: Implement the 3 access states + `useInviteRecovery` in `frontend-app/src/screens/shop/ShopPondScreen.tsx`**

1. Import `InviteRecoveryView, useInviteRecovery` from `./inviteRecovery` (near line 43).
2. In `ShopPondScreen`: compute `waitingUser` right next to `targetUser` (lines 814-816):
   ```tsx
   const picked = pond?.customerId ? primaryUserOf(usersQ.data ?? null) : null
   const targetUser = picked?.activated ? picked : null
   const waitingUser = !targetUser && picked && !picked.activated ? picked : null
   const usersLoading = !!pond?.customerId && usersQ.isPending
   ```
   Add `waitingUser: AppUser | null` to `PondLoadedGate` and `ShopPondBody` props, and add `waitingUser: AppUser | null`, `recoveryBusy: boolean`, `onCopyInvite: () => void` to `OverviewTab` props. Pass `waitingUser={waitingUser}`, `recoveryBusy={!!waitingUser && recovery.state?.id === waitingUser.id && recovery.state.busy}`, and `onCopyInvite={() => waitingUser && void recovery.copyInvite(waitingUser.id)}` from `ShopPondBody` into `OverviewTab`.
3. In `ShopPondBody`, instantiate `recovery`:
   ```tsx
   const qc = useQueryClient()
   const recovery = useInviteRecovery(
     (message) => toast.show(message, { level: 'done' }),
     () => {
       if (pond.customerId) void qc.invalidateQueries({ queryKey: qk.customerUsers(pond.customerId) })
       void qc.invalidateQueries({ queryKey: qkRoot('customer-users') })
     },
   )
   ```
4. Define preview copy helper:
   ```tsx
   function previewDetail(customerId: string | null, waitingUser: AppUser | null): string {
     if (!customerId) return 'ยังไม่ได้มอบให้ลูกค้า — ตั้งค่าบ่อในหน้าร้านได้ หรือมอบบ่อเพื่อให้ลูกค้าเข้าใช้'
     if (waitingUser) return 'รอลูกค้าเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้'
     return 'ลูกค้ายังไม่มีบัญชีเข้าใช้งาน — เปิดหน้าลูกค้าเพื่อเชิญบัญชี'
   }
   ```
5. In `OverviewTab` (phone `<List>`, lines 498-530):
   - Keep `สิทธิ์เข้าถึงบ่อ` row at the top (so `!pond.customerId` uses that single row with no duplicate!).
   - Replace the trailing `targetUser ? ... : usersLoading ? ... : ...` branch with:
     ```tsx
     {targetUser ? (
       <button
         type="button"
         className="row act"
         disabled={impBusy}
         onClick={onImpersonate}
       >
         <span className="rico t-blue"><Icon name="user" size={22} style="duo" tone="blue" /></span>
         <span className="rtx">
           <span className="rt">{impBusy ? 'กำลังเข้าสู่บัญชีลูกค้า…' : 'เข้าใช้งานในนามลูกค้า'}</span>
           <span className="rd">{`${pond.customerTitle ?? targetUser.email} · ${targetUser.email}`}</span>
         </span>
         <span className="chev"><Icon name="right" size={16} /></span>
       </button>
     ) : usersLoading ? (
       <button type="button" className="row act" disabled>
         <span className="rico off"><Icon name="user" size={22} style="line" /></span>
         <span className="rtx">
           <span className="rt">เข้าใช้งานในนามลูกค้า</span>
           <span className="rd">กำลังตรวจสอบบัญชีลูกค้า…</span>
         </span>
       </button>
     ) : (
       <>
         {pond.customerId && waitingUser && (
           <button
             type="button"
             className="row act"
             disabled={recoveryBusy}
             onClick={onCopyInvite}
           >
             <span className="rico t-warn"><Icon name="link" size={22} style="duo" tone="warn" /></span>
             <span className="rtx">
               <span className="rt">{recoveryBusy ? 'กำลังดึงลิงก์…' : 'คัดลอกลิงก์เชิญ'}</span>
               <span className="rd">{waitingUser.email}</span>
             </span>
             <span className="chev"><Icon name="right" size={16} /></span>
           </button>
         )}
         {pond.customerId && !waitingUser && (
           <Link className="row act" to={`/shop/customers/${pond.customerId}`}>
             <span className="rico t-blue"><Icon name="userplus" size={22} style="duo" tone="blue" /></span>
             <span className="rtx">
               <span className="rt">เปิดหน้าลูกค้า</span>
               <span className="rd">เชิญบัญชีเข้าใช้งานให้ลูกค้า</span>
             </span>
             <span className="chev"><Icon name="right" size={16} /></span>
           </Link>
         )}
         <Link className="row act" to={`/pond/${deviceId}?preview=1`}>
           <span className="rico t-blue"><Icon name="eye" size={22} style="duo" tone="blue" /></span>
           <span className="rtx">
             <span className="rt">ดูแบบที่ลูกค้าเห็น</span>
             <span className="rd">{previewDetail(pond.customerId, waitingUser)}</span>
           </span>
           <span className="chev"><Icon name="right" size={16} /></span>
         </Link>
       </>
     )}
     ```
6. In `ShopPondBody` (`PageFrame.actions`, lines 666-691):
   ```tsx
   {targetUser ? (
     <Button
       variant="primary"
       size="sm"
       icon="user"
       busy={impBusy}
       busyText="กำลังเข้าสู่บัญชีลูกค้า…"
       onClick={() => void handleImpersonate()}
     >
       เข้าใช้งานในนามลูกค้า
     </Button>
   ) : usersLoading ? (
     <Button variant="secondary" size="sm" icon="user" disabled>
       เข้าใช้งานในนามลูกค้า
     </Button>
   ) : (
     <>
       {!pond.customerId ? (
         <Button variant="primary" size="sm" icon="userplus" onClick={() => setAccessOpen(true)}>
           มอบบ่อให้ลูกค้า
         </Button>
       ) : waitingUser ? (
         <Button
           variant="primary"
           size="sm"
           icon="link"
           busy={recovery.state?.id === waitingUser.id && recovery.state.busy}
           busyText="กำลังดึงลิงก์…"
           onClick={() => void recovery.copyInvite(waitingUser.id)}
         >
           คัดลอกลิงก์เชิญ
         </Button>
       ) : (
         <Link className="btn btnp btnsm" to={`/shop/customers/${pond.customerId}`}>
           <Icon name="userplus" size={18} />
           เปิดหน้าลูกค้า
         </Link>
       )}
       <Link
         className="btn btns btnsm"
         to={`/pond/${pond.id}?preview=1`}
         title={previewDetail(pond.customerId, waitingUser)}
       >
         <Icon name="eye" size={18} style="duo" tone="blue" />
         ดูแบบที่ลูกค้าเห็น
       </Link>
     </>
   )}
   ```
7. Render `<InviteRecoveryView>` once inside `ShopPondBody`'s `.shop-stack` right above `<Tabs />` (when `waitingUser`):
   ```tsx
   {waitingUser && (
     <InviteRecoveryView
       state={recovery.state}
       id={waitingUser.id}
       label={pond.customerTitle ?? waitingUser.email}
       onCopy={() => void recovery.retryCopy()}
     />
   )}
   ```
   *(Verify `IconName` has `'userplus'` and `'link'` in `src/ui/icons.gen.ts` — both are already used in `CustomerDetailPanel.tsx`.)*

- [ ] **Step 4: Run targeted Vitest**

Run (from `frontend-app/`):
`npx vitest run src/screens/shop/shopPond.test.tsx`
Expected: PASS (all tests including `vitest-axe`).

- [ ] **Step 5: Commit Task 3**

```bash
git add frontend-app/src/screens/shop/ShopPondScreen.tsx frontend-app/src/screens/shop/shopPond.test.tsx
git commit -m "feat(shop): add actionable client access states for unbound and pending ponds"
```

---

### Task 4: Update Living Docs and Run Fast Gate Verification

**Files:**
- Modify: `docs/frontend/map.md:55,69`
- Modify: `docs/frontend/history.md`

- [ ] **Step 1: Update `docs/frontend/map.md` and `docs/frontend/history.md`**

- In `docs/frontend/map.md`, add `ShopPondCustomerSettings.tsx` to the `src/screens/shop/` row and mention the `/shop/pond/:deviceId/{safe,pump,wash,wifi}` routes in the impersonation/shop lookup row.
- In `docs/frontend/history.md`, add a dated `[2026-12-25] Product/UX` entry summarizing the 3 client-access states and direct customer setting routes under `/shop/pond/:deviceId?tab=tech`, linking [`2026-12-25-shop-unbound-pond-access-design.md`](../superpowers/specs/2026-12-25-shop-unbound-pond-access-design.md).

- [ ] **Step 2: Run the Fast Gate (from `frontend-app/`)**

Run in sequence:
1. `npm run typecheck`
2. `npm run lint`
3. `npm run guard`
4. `npx vitest run src/screens/shop/shopPond.test.tsx src/screens/settings/safeRange.test.tsx src/screens/settings/guardWifi.test.tsx`
5. `npm run build`
6. `npm run size`

Expected: All 6 exit 0, `npm run size` stays `< 250 KB` gzip.

- [ ] **Step 3: Commit Task 4**

```bash
git add docs/frontend/map.md docs/frontend/history.md
git commit -m "docs(frontend): update map and history for unbound shop pond access"
```

- [ ] **Step 4: Report results & offer slow/deep checks (do NOT auto-run)**

Report exact commands run, pass/fail/skip counts, and offer as optional follow-ups:
- Full Vitest (`npm test` — ~4–7.5 min)
- Playwright shop E2E (`npx playwright test e2e/shop.spec.ts` — ~3 min; stop `dev:mock` first)
- OpenDesign Look Check (`390x844` & `1440x900`, light & dark)
- Interactive `npm run dev:mock` preview on `http://localhost:5173`
