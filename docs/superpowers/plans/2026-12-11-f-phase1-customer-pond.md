# F Phase 1: The Customer's Pond Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the customer's pond tab to the F look. That covers the pond page (phone and computer), temperature/pH, the water pump, starting the pump (steps), the chiller, the filter wash, power, and choosing a pond. It first clears the phase 0 carry list (a), so the frames and parts are safe to build on.

**Architecture:**
- The signed-in tree splits in two:
  - The old screens keep `ThemeProvider`'s `.ph` wrapper.
  - The customer's pond routes move under a new route layout, `CustomerF` = `FRoot` + `ShellProvider kind="customer"`. It sits beside the `.ph` wrapper, never inside it.
- `/pond/:pondId` becomes a parent route. Its children (`water/:kind`, `pump`, `working/:job`, `cooling`, `wash`, `power`) open:
  - as their own page on the phone;
  - in a Drawer over the overview on the computer (narrow and desk), through `DetailHost`.
- The live link (`usePond`) is opened once, by the parent, and is passed down through `PondLiveProvider`.
- Graph, alerts and settings stay in the old look until phases 2–4. Their tabs in the F menu go to the old pages.

**Tech Stack:** React 19, TypeScript, Vite, TanStack Query 5, react-router 8.5.3 (data router), vitest + Testing Library + vitest-axe, Playwright with `e2e/mock-tb`.

**Spec:**
- `docs/superpowers/specs/2026-12-10-f-screens.md` (doc 3):
  - §2 (screen sizes) and §3 (page states, commands, pond switching).
  - §4.1 (URLs).
  - §6.1–§6.7: these are the pages of this plan.
- `docs/superpowers/specs/2026-12-10-f-frontend-architecture.md` (doc 5):
  - §2 layers, §4 frames, §5 routes, §6 query keys.
  - §7 commands, §9 live values (`PondLiveProvider`).
  - §14 step 1.
- `docs/superpowers/specs/2026-12-10-f-system-design.md` (doc 4) §5: what each page reads and sends.
- `docs/superpowers/specs/2026-12-10-f-components.md` (doc 2): the props and states of every part used.
- `docs/backlog/f-phase0-carry.md` §(a): Tasks 1–2 of this plan.
- **Visual source of truth:**
  - Phone: `design/canvas/project/F-CustPhone.dc.html`.
  - Computer: `design/canvas/project/F-CustDesk.dc.html`.
  - Each detail page is a `<div class="layer …" role="region" aria-label="{page title}">` in the phone board, e.g. `aria-label="ปั๊มน้ำ"`.
  - Copy wording from the board wherever doc 3 does not give it.

## Global Constraints

**Git**
- Work directly on `feature/frontend-app-3a` (the user's rule: all frontend work stays on this branch, and nothing goes into `main` until the whole frontend is finished). Do not open a PR or offer a merge.
- First commit: this plan.
- Never stage `firmware/.vscode/settings.json`, `docs/bench-test-alarms.md`, `.claude/`, `.superpowers/`, `design/`, `frontend-app/e2e/zz-shots.spec.ts` or `dist/`.
- Never use `git stash`, `git reset` or `git checkout --`. Push only when the user says to.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Scope**
- Only the customer pond routes change look. Graph, alerts, settings, login and the shop app look and behave as before.
- Old-look helpers that those screens still import move to `src/screens/legacy/pond/` (Task 3). They are not restyled.
- `firmware/` and `thingsboard/` are read-only. The real ThingsBoard is never touched; tests use `fakeTb` and `mock-tb`.
- **Not in this phase** (each goes with the phase that owns it):
  - The Telegram card and the "Telegram หลุด" strip on the pond page go in phase 3 (they need `fp-notify`).
  - On the computer overview, the graph's value/range picker and the "เครื่องทำงานช่วงนี้ · 24 ชม." widget go in phase 2.
  - On the power page, "เดือนนี้ถึงวันนี้" goes in phase 2 with `domain/energy.ts`.
  - None of these leave an empty box behind: the layout closes up around them.

**Code rules**
- Layers (doc 5 §2):
  - `screens/` never call `tb.rpc` or `fetch`; they go through hooks in `src/pond/`.
  - `ui/` never imports data.
  - Every query key comes from `qk.*` in `app/queryKeys.ts`.
- F screens (`src/screens/pond/**`) import only F parts from `src/ui/` (never `src/ui/legacy/` or `src/screens/legacy/`).
- No hex or `rgb(` in `src/ui/` or `src/screens/`. Tailwind only for layout. F CSS lives in `src/styles/f/*.css`, every selector starts with `.f`, and it never uses `!important`.
- Phrases: Thai text that can wrap goes through `<Phrases>`.
  - A CSS rule for a detail `span` must use `> span`, so it never hits the `.nb` pieces.
- Design rules (from the user):
  - Every state shows icon + word + colour.
  - No raised card inside a raised card. No grey fill behind text.
  - Tap targets ≥ 44 px on the phone. Text ≥ 12 px.
  - Bars are opaque. No nested scroll areas. Category icons are always coloured.
- Commands follow doc 3 §3.4:
  - The screen never changes state before the board confirms.
  - While waiting, the button is `busy` with "กำลังส่งไปที่บอร์ด…".
  - A timeout shows Toast `bad` "บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง".
  - One tap sends one command. Error text comes from `explainError`.

**Checks** (run in `frontend-app/`):
- Unit tests: `npx vitest run <file>`; all of them: `npm test`.
- Types: `npx tsc --noEmit -p tsconfig.app.json`.
- Lint: `npm run lint` (warnings in old screens are fine; zero errors).
- e2e: `npx playwright test <spec>`.
- Every task ends with `npm test`, tsc and lint all passing.

## Review Focus

1. **The board drops offline while a command is out** (pump start, wash stop, chiller mode). The button settles, nothing claims the command worked, and the offline Note replaces the button. Test in Tasks 9, 10 and 11.
2. **The window crosses 768 px while a detail is open.** The phone page turns into the Drawer over the overview, or back, without opening a second WebSocket and without losing the job in progress. Test in Task 4.
3. **A pond disappears or the URL names a pond that is not ours** (removed by the shop, typo, another account's link), including on a child route. Expected: `/pond` plus Toast "ไม่พบหน้านี้", never a blank page or a loop. Test in Task 4.
4. **Older firmware without `wash_running` / `wash_phase` / voltage keys.** The pages show "ไม่ทราบ" or "—" with StatusWord `off` and never throw. Test in Tasks 11 and 12.
5. **Double tap / tap during busy** on the pump switch, wash buttons and chiller Segmented. Exactly one RPC is sent. Test in Tasks 6, 10 and 11.

---

### Task 1: Frame and unsaved-guard fixes (carry list a1, a2, a3, a6, a7)

**Files:**
- Modify: `frontend-app/src/app/frames.tsx` (`BusyFields`)
- Modify: `frontend-app/src/app/unsaved.tsx`
- Modify: `frontend-app/src/ui/Dialog.tsx` (action buttons can be `aria-disabled`)
- Test: `frontend-app/src/app/frames.test.tsx`, `frontend-app/src/app/unsaved.test.tsx`, `frontend-app/src/ui/overlays.test.tsx`

**Interfaces:**
- Produces:
  - Dialog action objects (`confirm`, `extra`, `cancel`) take `disabled?: boolean`. When set, the button renders `aria-disabled="true"` (never the `disabled` attribute), ignores presses, and keeps focus.
  - `useUnsavedGuard` keeps its `{ dialog, leave }` shape.

- [ ] **Step 1: Write the failing tests**
  - frames.test `'busy form: typing through IME input or undo cannot change a field'`:
    - Render `FormFrame` with a controlled TextField and `save.busy = true`.
    - `fireEvent.input(input, { target: { value: 'x' } })` and `fireEvent.keyDown(input, { key: 'z', ctrlKey: true })`, then `fireEvent.keyDown(input, { key: 'Backspace', ctrlKey: true })`.
    - Assert: the field's onChange is never called and the value is unchanged.
  - frames.test `'busy form: a Dialog opened from inside the form still takes clicks'`:
    - Render a `FormFrame` (busy) whose child renders an open `Dialog` (portalled to `.flayer`).
    - Click its confirm button. Assert that its `onPress` was called once.
  - unsaved.test `'leave(-1) with no page before: the next unsaved leave still asks'`:
    - Memory router with one entry; the form is dirty.
    - Call `leave(-1)`. Then click a link to another route.
    - Assert that the "บันทึกที่แก้ไหม?" dialog shows.
  - unsaved.test `'two forms guarding at once is a dev error'`:
    - Mount two components that each call `useUnsavedGuard(true, save)` in one router.
    - Assert that `console.error` was called with a message containing `one form per router`.
  - unsaved.test `'while saving, แก้ต่อ and ทิ้งที่แก้ say they are unavailable'`:
    - Open the dialog, press บันทึก with a save that never resolves.
    - Assert that `getByRole('button', { name: 'แก้ต่อ' })` and `'ทิ้งที่แก้'` have `aria-disabled="true"`, and that pressing them keeps the dialog open.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/app/frames.test.tsx src/app/unsaved.test.tsx`
Expected: the 5 new tests FAIL.

- [ ] **Step 3: Implement**
  - `BusyFields`:
    - Also block `onBeforeInputCapture`, `onInputCapture` and `onChangeCapture` while busy (`preventDefault` + `stopPropagation`), so a controlled field snaps back.
    - Add `z`/`y` with Ctrl/Meta and Ctrl+Backspace to the swallowed keys.
    - Skip every handler when `e.target` is not inside the fieldset's own DOM node (`ref.current.contains(e.target as Node)`). A React portal bubbles synthetic events through the tree but not through the DOM.
  - `useUnsavedGuard`:
    - `leave()` sets a bypass flag. Reset it in an effect that runs when `useLocation().key` changes, and also after a 500 ms timeout (for `-1` with no history, where the location never changes).
    - Register each guard in a module-level counter. In DEV, when it goes above 1, call `console.error('useUnsavedGuard: only one form per router may guard leaving (doc 5 §7) …')`.
  - While its save is pending, the dialog passes `disabled: true` to แก้ต่อ and ทิ้งที่แก้.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npx vitest run src/app src/ui/overlays.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/app/frames.tsx frontend-app/src/app/unsaved.tsx frontend-app/src/ui/Dialog.tsx frontend-app/src/app/*.test.tsx frontend-app/src/ui/overlays.test.tsx
git commit -m "fix(ui): busy forms, leave() and the unsaved dialog (phase 0 carry a1-a3, a6, a7)"
```

---

### Task 2: Part fixes and overlay stacking (carry list a4, a8)

**Files:**
- Modify: `frontend-app/src/styles/f/overlay.css`, `frontend-app/src/ui/Gauge.tsx`, `frontend-app/src/ui/Stepper.tsx`, `frontend-app/src/ui/Icon.tsx`, `frontend-app/src/styles/f/list.css` (`.ocover`), `frontend-app/src/ui/Toast.tsx`
- Modify docs:
  - `docs/superpowers/specs/2026-12-10-f-design-system.md` §8: the z-index table.
  - `docs/superpowers/specs/2026-12-10-f-components.md` §8: one line on the stacking rule.
- Test: `frontend-app/src/ui/overlays.test.tsx`, `charts.test.tsx`, `controls.test.tsx`, `Icon.test.tsx`, `lists.test.tsx`

**Interfaces:**
- Produces: the stacking rule "overlays stack in the order they open; a Toast is always on top". Every later overlay relies on it.

- [ ] **Step 1: Write the failing tests**
  - overlays.test `'a Popover opened inside an open Drawer is above it'`:
    - Open a Drawer, then a Popover from a button inside it.
    - Assert that the popover's root comes after the drawer's root among `.flayer`'s children.
    - Read `src/styles/f/overlay.css?raw` and assert that the drawer, sheet, dialog and popover roots all use the same `z-index: var(--z-overlay)`, and that the toast uses `var(--z-toast)`.
  - charts.test `'Gauge with a zero-width scale draws no NaN'`:
    - Render `<Gauge name="pH" view={{ …, scale: [7, 7], value: 7 }} />`.
    - Assert that `container.innerHTML` does not contain `NaN`.
  - controls.test `'Stepper stops repeating at the end and ignores the right button'`:
    - Hold the + button with fake timers at `value === max`. Assert that `onStep` is not called again.
    - `fireEvent.pointerDown(btn, { button: 2 })`. Assert that `onStep` is not called.
  - Icon.test `'two duotone icons never share a mask id'`:
    - Render two duotone `<Icon>`.
    - Assert that every `mask` id in the document is unique.
  - lists.test `'a cover-link card draws its focus ring on the card's curve'`:
    - The raw `list.css` contains `border-radius: inherit` inside the `.f .ocover::after` rule.
  - overlays.test `'a toast survives the window going from computer to phone'`:
    - Show a toast with layout `desk`. Rerender with layout `phone`.
    - Assert that the toast is still in the document and visible.
  - overlays.test `'under StrictMode a toast still closes once, after its time'`:
    - `<StrictMode>` + fake timers. Show a toast, advance past its duration.
    - Assert that it is gone, and that no timer is left (`vi.getTimerCount() === 0`).

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/ui`
Expected: the 7 new tests FAIL.

- [ ] **Step 3: Implement**
  - Overlay stacking: add `--z-overlay: 30` and `--z-toast: 60` to the F tokens. Every overlay root in `.flayer` uses `--z-overlay`, so DOM order (open order) decides which is on top.
  - Write the rule into doc 2 §8, and replace the doc 1 §8 table with the two values.
  - Gauge: when `scale[1] === scale[0]`, draw the needle at the middle (`frac = 0.5`).
  - Stepper: clear the repeat timer when the next step would pass `min`/`max`. Ignore `pointerdown` with `button !== 0`.
  - Icon: mask id from `useId()`.
  - Toast:
    - Do not hide toasts based on layout.
    - Start each toast's timer in an effect keyed by the toast id, not inside the `setToasts` updater.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npx vitest run src/ui src/app`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/ui frontend-app/src/styles/f docs/superpowers/specs/2026-12-10-f-design-system.md docs/superpowers/specs/2026-12-10-f-components.md
git commit -m "fix(ui): overlay order, Gauge, Stepper, icon masks, focus ring, toasts (phase 0 carry a4, a8)"
```

---

### Task 3: Move the old pond helpers that other screens still use

**Files:**
- Create `frontend-app/src/screens/legacy/pond/` by moving these with `git mv`, unchanged except for import paths:
  - `PondSwitch.tsx`
  - `PondLoading.tsx`
  - `StopSheet.tsx`
  - `pumpActions.tsx`
  - a new `parts.tsx` that holds `CallButton` and `UnlockSteps`, cut out of `sections.tsx`
- Create: `frontend-app/src/pond/useShopPhone.ts` (moved out of `screens/pond/PondScreen.tsx`)
- Modify imports in:
  - `src/screens/alerts/AlertDetailScreen.tsx`
  - `src/screens/graph/GraphScreen.tsx`
  - `src/screens/settings/{GuardScreen,PumpTimerScreen,SafeRangeScreen,SettingsScreen,WifiScreen}.tsx`
  - `src/screens/shop/ShopPondScreen.tsx`
  - `src/screens/pond/*` (the pond screens keep working on the moved files until they are replaced)

**Interfaces:**
- Produces:
  - `useShopPhone(): string | null` from `@/pond/useShopPhone`.
  - The old screens import `PondSwitch`, `PondLoading`, `usePumpActions`, `CallButton` and `UnlockSteps` from `@/screens/legacy/pond/*`.
  - Nothing in `src/screens/legacy/` may be imported by an F screen (Task 13 adds the arch rule).

- [ ] **Step 1: Move the files and fix the imports** (no behaviour change)

- [ ] **Step 2: Run everything**

Run: `npm test` then `npx tsc --noEmit -p tsconfig.app.json`
Expected: same pass count as before the move (1481), tsc exit 0.

- [ ] **Step 3: Commit**

```bash
git add -A frontend-app/src/screens frontend-app/src/pond/useShopPhone.ts
git commit -m "refactor: park the old pond helpers other screens use in screens/legacy/pond"
```

---

### Task 4: The F customer branch, nested pond routes, one live link

**Files:**
- Modify: `frontend-app/src/app/routes.tsx`
- Modify: `frontend-app/src/app/theme.tsx` (export `useResolvedTheme`)
- Create: `frontend-app/src/app/shells/CustomerF.tsx` (the route layout)
- Create: `frontend-app/src/pond/PondLive.tsx`
- Create: `frontend-app/src/screens/pond/PondRoute.tsx`
- Modify: the old pond screens read `useParams().pondId` instead of `deviceId` (they still render, unchanged, until Tasks 6–12)
- Test: `frontend-app/src/app/routes.test.tsx`, new `frontend-app/src/screens/pond/route.test.tsx`

**Interfaces:**
- Consumes: `FRoot({ theme, motion, children })`, `ShellProvider({ kind, tabs, role, children })`, `CUSTOMER_TABS`, `usePond(id): PondLive`, `usePonds()`, `useToast()`, `DetailHost`.
- Produces:
  - `useResolvedTheme(choice: ThemeChoice): 'light' | 'dark'` in `app/theme.tsx` (the `system` → `matchMedia` logic now inside `ThemeProvider`).
  - `CustomerF()`: the route element.
    - It renders `<FRoot theme={useResolvedTheme(display.theme)} motion={display.motion}><ShellProvider kind="customer" tabs={CUSTOMER_TABS} role={role}><Outlet/></ShellProvider></FRoot>`.
    - `theme` from the test router overrides `display.theme`, as it does today.
  - `PondLiveProvider({ pondId, name, children })` and `usePondLive(): PondLive & { pondId: string; name: string }`. `usePondLive` throws outside a provider.
  - `PondRoute()`: the element of `/pond/:pondId`.
    - It finds the pond in `usePonds()`.
    - While the list loads: `PageFrame state="loading"`.
    - If the pond is not in the list once it has loaded: `<Navigate to="/pond" replace />` plus `toast.show('ไม่พบหน้านี้')` once.
    - Otherwise: `<PondLiveProvider key={pondId} …><PondScreen /></PondLiveProvider>`.
  - `rememberPond(pondId)` is called when a pond opens.

Route tree (inside `RequireSession`, which no longer wraps everything in `ThemeProvider`):

```
<Route element={<OldLook />}>            ThemeProvider + Outlet: every route not listed below
<Route element={<CustomerF />}>
  /pond                                  PondIndex
  /pond/:pondId                          PondRoute
    water/:kind                          WaterScreen    (kind not temp|ph → back to /pond/:pondId + Toast "ไม่พบหน้านี้")
    pump · working/:job · cooling · wash · power
```

`OldLook` is `SignedInShell`'s current body (the `.ph` `ThemeProvider` around `<Outlet/>`). The text-size effect stays in `SignedInShell`, above both branches. Until Tasks 8, 11 and 12 add them, `wash`, `power` and `water/:kind` render a `DetailFrame` with the page title and an Empty "กำลังย้ายหน้านี้" (Task 13 checks none is left).

- [ ] **Step 1: Write the failing tests** (`route.test.tsx`, with `renderApp` + `fakeTb`)
  - `'the pond page sits in the F root, never inside .ph'`:
    - Open `/pond/p1`.
    - Assert that `document.querySelector('.f')` exists and `.f` has no `.ph` ancestor.
  - `'graph and settings still render in the old look'`:
    - Open `/graph`. Assert that `.ph` exists and `.f` does not.
  - `'an unknown pond goes back to /pond and says ไม่พบหน้านี้'`:
    - Open `/pond/nope/pump`.
    - Assert that the location ends at `/pond/<first pond>` and that the toast text `ไม่พบหน้านี้` is shown.
  - `'water/:kind with a wrong kind goes back to the pond page'`:
    - Open `/pond/p1/water/salt`.
    - Assert that the location is `/pond/p1` and that the toast is shown.
  - `'one live link for the page and its Drawer, across a resize'`:
    - Open `/pond/p1/pump` with layout `desk`, then rerender with layout `phone`, then back.
    - Assert that `fakeTb` opened exactly 1 subscription for `p1` the whole time.
  - `'the pond chosen is remembered'`:
    - Open `/pond/p2`. Assert that `lastPond() === 'p2'`.
  - Keep `routes.test.tsx` passing: the old redirects (`/settings/pump` → `/settings`, `*` → `/`) still apply.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/screens/pond/route.test.tsx src/app/routes.test.tsx`
Expected: the new tests FAIL.

- [ ] **Step 3: Implement**
  - Build the route tree above.
  - `PondScreen` (old body for now) is the parent element. While a child route matches, `PondRoute` renders `<Outlet/>` in its place, on every layout, until Task 7 switches the computer to `DetailHost`.
  - The old pond tests in `src/screens/pond/*.test.tsx` must still pass. They query text and roles, not `.ph`. Any that query `.ph` move to `.f`.

- [ ] **Step 4: Run all tests**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/app frontend-app/src/pond/PondLive.tsx frontend-app/src/screens/pond
git commit -m "feat(app): F customer branch with nested pond routes and one live link"
```

---

### Task 5: Customer chrome: menu ponds, shop box, account, bell, choosing a pond

**Files:**
- Modify: `frontend-app/src/app/shells/ShellContext.tsx`, `frontend-app/src/app/shells/AppShell.tsx`
- Create: `frontend-app/src/app/shells/customerChrome.tsx`
- Create: `frontend-app/src/screens/pond/PondPicker.tsx` (Sheet "เลือกบ่อ")
- Rewrite: `frontend-app/src/screens/pond/PondIndex.tsx` (F: loading, error, "ยังไม่มีบ่อ")
- Test: `frontend-app/src/app/shells/AppShell.test.tsx`, new `frontend-app/src/screens/pond/chrome.test.tsx`

**Interfaces:**
- Consumes:
  - `usePonds()`, `sortPonds`, `rememberPond`.
  - `useShopPhone()` (Task 3), `useActiveAlerts()`, `useUnackedCount()` (`src/alerts/useAlerts.ts`).
  - `useSession()`.
  - `SideNav` sections, `SideFooter`, `SideRail` `ponds: RailPond[]`.
  - `Popover`, `OptionRow`, `Sheet`.
- Produces:
  - `ShellValue` gains optional `navSections`, `navFooter` and `railPonds: RailPond[]`. `AppShell` passes `railPonds` to `SideRail` (it does not today).
  - `useCustomerChrome(): Pick<ShellValue, 'navSections' | 'navFooter' | 'railPonds'>`, called once in `CustomerF`:
    - The desk menu section "บ่อของฉัน" lists every pond with its level and current marker; clicking one goes to `/pond/{id}` and remembers it.
    - The footer shows the shop box (name + "โทร" link `tel:`), and the account below it.
  - `useCustomerBell(): { bell: ShellProps['bell']; popover: ReactNode }`:
    - `bell.count = useUnackedCount()`.
    - The Popover lists the 3 most severe unacknowledged alerts across ponds (CRITICAL > MAJOR > MINOR > WARNING, then newest) and links "ดูทั้งหมด" to `/alerts`.
  - `PondPicker({ open, onClose, ponds, current })`:
    - Sheet (window on the computer) titled "เลือกบ่อ".
    - One `OptionRow` per pond, using `sortPonds` order. Each row shows the pond's name, level icon and summary.
    - Footer text: "อยากเพิ่มบ่อใหม่ ให้ร้านที่ดูแลเพิ่มให้ แล้วบ่อจะขึ้นในรายการนี้เอง".
    - Choosing a pond navigates to the same sub-page of that pond on the pond tab (`/pond/{id}` + the current child path if any) and remembers it.
  - `useOtherPondDanger(currentId): { name: string; id: string } | null`: the first other pond whose level is `bad` (used by Task 6).

- [ ] **Step 1: Write the failing tests** (`chrome.test.tsx`)
  - `'desk menu lists my ponds with their state; a click opens that pond'`:
    - Layout `desk`, two ponds, one `bad`.
    - Assert a "บ่อของฉัน" section with both names, the bad one marked bad.
    - Click → location `/pond/p2`, `lastPond() === 'p2'`.
  - `'narrow rail shows the ponds too'`: layout `narrow`. Assert that the rail has one button per pond.
  - `'phone: the title opens เลือกบ่อ, and a choice keeps the sub-page'`:
    - At `/pond/p1/pump`, open the picker from the pond page title (after Task 6; for now render `PondPicker` directly), choose p2.
    - Assert location `/pond/p2/pump`.
  - `'the bell counts unacknowledged alerts and shows the worst three'`:
    - 4 unacked alerts across 2 ponds.
    - Assert that the bell's accessible name contains `4`.
    - Open it. Assert 3 rows in severity order and a link "ดูทั้งหมด" to `/alerts`.
  - `'no pond: ยังไม่มีบ่อในบัญชีนี้ with the shop to call and a retry'`:
    - Empty pond list.
    - Assert the Empty title "ยังไม่มีบ่อในบัญชีนี้", the KeyValue rows บัญชี and ร้านที่ติดตั้ง, a "โทรหา{ร้าน}" link, and a "ดูอีกครั้ง" button that refetches. Also "ออกจากระบบ".
  - `'pond list fails: Note bad and ลองใหม่'`:
    - Assert `โหลดข้อมูลไม่สำเร็จ` and a ลองใหม่ button.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/screens/pond/chrome.test.tsx src/app/shells`
Expected: FAIL.

- [ ] **Step 3: Implement** to the interfaces above.
  - The wording and layout of the "ยังไม่มีบ่อ" page follow doc 3 §5 (row "ยังไม่มีบ่อ").
  - The picker rows follow the `F-CustPhone` sheet "เลือกบ่อ".

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/app/shells frontend-app/src/screens/pond
git commit -m "feat(pond): customer menu, shop box, bell and the pond picker in F"
```

---

### Task 6: Pond page, phone (doc 3 §6.1 phone)

**Files:**
- Rewrite: `frontend-app/src/screens/pond/PondScreen.tsx`
- Create: `frontend-app/src/screens/pond/PondScreen.parts.tsx` (the cards)
- Create: `frontend-app/src/screens/pond/StopSheet.tsx` (F: Sheet "หยุดปั๊มนานเท่าไร")
- Create: `frontend-app/src/pond/usePumpCommands.ts`
- Rewrite: `frontend-app/src/screens/pond/pond.test.tsx`, `sections.test.tsx` (the behaviour they check stays, the look assertions move to F)

**Interfaces:**
- Consumes:
  - `usePondLive()` (Task 4), `useCustomerBell()`, `useOtherPondDanger()`, `PondPicker` (Task 5).
  - `PondView` from `derivePond`.
  - `stopRequest(choice, contractVersion)`, `runJob`, `baselineOf`, `flowLimitMs` (`pond/commands.ts`, `pond/jobs.ts`).
- Produces:
  - `usePumpCommands(): { stopOpen: boolean; openStop(): void; closeStop(): void; stop(choice: StopChoice): Promise<void>; startJob(kind: JobKind): void; busy: boolean }`.
    - `startJob` does what `usePumpActions.startJob` does today (it refuses while `dry_run_state === 'wait'`) and navigates to `/pond/{id}/working/{kind}`.
    - `stop` sends `stopRequest(...)` once and shows Toast `done` "หยุดปั๊มน้ำแล้ว" (or "หยุดปั๊มน้ำแล้ว จะเปิดเองเวลา {HH:MM}") with the action "เปิดเลย" (left out while the guard waits).
    - A timeout shows Toast `bad` "บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง".
  - `StopSheet({ open, onClose, onChoose })`:
    - One OptionRow per choice in the board's list (15 / 30 / 60 minutes / until started).
    - Footer note: "ครบเวลาแล้ว ปั๊มกลับมาทำงานตามรอบเอง".

The page, top to bottom (doc 3 §6.1):
1. `PageFrame`:
   - Title = the pond name, and `onTitle` opens `PondPicker`.
   - Subtitle = the status line. `bell` from `useCustomerBell`.
   - `account` → `/settings`.
   - State: `loading` while `live.loading`; `loadError` with `onRetry={live.reload}` when `live.loadFailed`; `phoneOffline` when `navigator.onLine` is false; otherwise `ready`.
2. AlertStrip `bad` for another pond in danger: title "{ชื่อบ่อ} มีเรื่องอันตราย", action "ดู" → that pond.
3. `StatusHero` with level/title/detail from `PondView`. Danger has the action "ดู" → `/alerts/{dangerAlarm.id}`. Offline shows "บอร์ดไม่ตอบ" + last time.
4. Bento, 2 columns. Every card is `Card onOpen` to its detail page:
   - Temperature and pH: `Gauge` + StatusWord + normal range → `water/temp`, `water/ph`.
   - Pump: Switch + state + cycle → `pump`.
   - Dry-run guard → `pump`.
   - Chiller: % → `cooling`.
   - Wash: state and sub from `view.wash` → `wash` (Task 11 corrects `washTile`, so it then reads "หยุด" + "แตะเพื่อเริ่มรอบ").
   - Power: `PowerCard`, wide → `power` (Task 12 adds its `todayKwh`).
5. Card "อุณหภูมิน้ำ 24 ชม." (MiniChart from the existing `qk.history(pondId, tempKey)` query) + link "ดูกราฟ" → `/graph`.

The pump Switch:
- A press while it runs opens `StopSheet`.
- A press while it is stopped calls `startJob('start')`.
- The switch never flips before the board says so.
- It is disabled (with the reason under it) when the board is offline or the phone is offline.

- [ ] **Step 1: Rewrite the tests to F** (keep every behaviour the old tests checked; in `pond.test.tsx` + `sections.test.tsx`)
  - `'healthy: green hero ปลาปลอดภัย · ทุกค่าปกติ and อัปเดตเมื่อ'`.
  - `'danger: red hero with the alert title; ดู opens the alert; the wrong value's card is alarm'`. Assert `.card.alarm` on that card only.
  - `'offline: hero off บอร์ดไม่ตอบ, every card says its last time, the switch is disabled with its reason'`.
  - `'pump locked: the pump card says ปั๊มถูกล็อก in bad and opens the pump page'`.
  - `'sensor broken: that gauge shows — and เซนเซอร์ไม่ส่งค่า'`.
  - `'loading: skeleton, AppBar and BottomNav already there'`.
  - `'another pond in danger: strip with ดู that switches pond'`.
  - `'phone offline: strip มือถือไม่มีอินเทอร์เน็ต and every command disabled'`.
  - `'switch on a running pump opens หยุดปั๊มนานเท่าไร; 30 นาที sends exactly one pump.control with resume_after_min 30; the switch flips only after the board reports'`.
  - `'switch on a stopped pump starts the job and opens working/start'`.
  - `'double tap on the switch sends one command'`.
  - `'every card opens its page'`: temp → `/pond/p1/water/temp`, … power → `/pond/p1/power`.
  - Axe: `'pond page has no axe violations (light and dark)'`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/screens/pond/pond.test.tsx src/screens/pond/sections.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**
  - Card wording follows the `F-CustPhone` board's home tab.
  - `PondScreen.tsx` holds the layout. `PondScreen.parts.tsx` holds one small component per card. Keep each file under ~300 lines.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/screens/pond frontend-app/src/pond/usePumpCommands.ts
git commit -m "feat(pond): the pond page in F on the phone"
```

---

### Task 7: Pond page, computer (doc 3 §6.1 คอม)

**Files:**
- Modify: `frontend-app/src/screens/pond/PondScreen.tsx`, `PondScreen.parts.tsx`
- Modify: `frontend-app/src/screens/pond/PondRoute.tsx` (children go through `DetailHost` on narrow and desk)
- CSS (if a bento rule is missing): `frontend-app/src/styles/f/list.css`
- Test: new `frontend-app/src/screens/pond/pondDesk.test.tsx`

**Interfaces:**
- Consumes: `Widget`, `Kpi`, `DeviceRow`, `DataTable`, `KeyValueRow`, `DetailHost`, `useAlerts()` (rows of this pond), `rangeOfRule` / `pumpFormFrom` (for the settings in use).
- Produces: `DetailHost` wraps the overview, so every Task 8–12 page opens in the Drawer on the computer with no extra work.

The layout on desk (12 columns):

| Row | Widgets (columns) |
|---|---|
| 1 | Kpi อุณหภูมิ 3 · Kpi pH 3 · ไฟฟ้า 3 · ปั๊มน้ำ 3 (link "ตั้งเวลา" → `/settings/{id}/pump`) |
| 2 | "อุณหภูมิน้ำ 24 ชม." chart 8, with "เปิดหน้ากราฟ อ่านค่าทีละช่วง" → `/graph` · "อุปกรณ์อื่น · บอร์ดคุมเอง" 4: DeviceRow for chiller, wash and guard |
| 3 | "แจ้งเตือนล่าสุด · บ่อนี้" 8: DataTable, 5 rows + "ดูทั้งหมด" · "ค่าที่บ่อนี้ใช้อยู่" 4: KeyValue rows ช่วงอุณหภูมิ, ช่วง pH, รอบปั๊ม, ล้างกรอง, กันเดินแห้ง + link "ตั้งค่า" → `/settings` |

- Narrow (768–1023): 6 columns. Kpi two per row, the chart full width.
- Above the bento: PageHeader (name + status), the AlertStrip and the StatusHero, full width.
- Clicking a Widget opens its page in the Drawer.

- [ ] **Step 1: Write the failing tests** (`pondDesk.test.tsx`)
  - `'desk: the four Kpi widgets, the chart, other devices, recent alerts and settings in use'`: assert each widget title is present.
  - `'desk: a widget opens its page in a Drawer over the overview; closing goes back to /pond/p1'`:
    - Click the pump widget.
    - Assert a `dialog` named "ปั๊มน้ำ", the overview still in the DOM, and location `/pond/p1/pump`.
    - Press Escape. Assert location `/pond/p1`.
  - `'desk: a deep link to /pond/p1/cooling opens the overview with the Drawer open'`.
  - `'narrow: Kpi two per row'`: the bento root has `data-cols="6"` (desk: `data-cols="12"`).
  - `'desk: recent alerts shows at most 5 rows and ดูทั้งหมด goes to /alerts'`.
  - Axe on desk, light and dark.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/screens/pond/pondDesk.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** to the table above.
  - Widget content and wording follow the `F-CustDesk` board's dashboard ("ภาพรวม").
  - Row 2's chart has no value/range picker in this phase (Global Constraints).

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/screens/pond frontend-app/src/styles/f
git commit -m "feat(pond): the pond overview in F on the computer, details in a Drawer"
```

---

### Task 8: Temperature / pH page (doc 3 §6.2)

**Files:**
- Create: `frontend-app/src/screens/pond/WaterScreen.tsx`
- Create: `frontend-app/src/pond/useWaterDay.ts`
- Test: new `frontend-app/src/screens/pond/water.test.tsx`

**Interfaces:**
- Consumes: `usePondLive()`, `seriesStats` (`domain/history.ts`), `MiniChart`, `qk.history`.
- Produces: `useWaterDay(pondId: string, key: string): { points: TsValue[]; stats: SeriesStats | null; loading: boolean; error: boolean }`.
  - It covers the last 24 h at a 5-minute AVG.
  - Query: `staleTime` 60 s, `refetchInterval` 5 min (doc 5 §6.2).

The page:
- `DetailFrame`, title "อุณหภูมิน้ำ" (kind `temp`) or "ค่า pH" (kind `ph`).
- Card "ตอนนี้": the update time, the big value + unit, StatusWord + normal range, and a Note explaining it when the value is out of range.
- Card "24 ชม. ที่ผ่านมา": MiniChart, then ต่ำสุด / เฉลี่ย / สูงสุด, then the link "ดูกราฟ 7 วัน / 30 วัน" → `/graph?k={temp|ph}&r=7d`.
- ListRow "ช่วงปกติและการแจ้งเตือน" → `/settings/{id}/safe`.
- A broken sensor shows "—" + StatusWord `off` "เซนเซอร์ไม่ส่งค่า".

- [ ] **Step 1: Write the failing tests**
  - `'temp: value, range and the 24 h stats'`.
  - `'ph out of range: the Note says why'`: value 8.6 with range 7.0–8.2 → the text `ค่า pH สูงกว่าปกติ`.
  - `'broken sensor: — and เซนเซอร์ไม่ส่งค่า'`.
  - `'graph link carries k and r'`: href `/graph?k=ph&r=7d`.
  - `'history fails: the chart card says โหลดข้อมูลไม่สำเร็จ with ลองใหม่, the live card still shows'`.
  - One test per layout (phone page with back arrow, narrow and desk Drawer).

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/screens/pond/water.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**
  - Wording follows the board's water layer (`aria-label="{{wk.title}}"`).
  - Wire the route (replace Task 4's stand-in).

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/screens/pond frontend-app/src/pond/useWaterDay.ts frontend-app/src/app/routes.tsx
git commit -m "feat(pond): temperature and pH page in F"
```

---

### Task 9: Water pump page and starting the pump (doc 3 §6.3, §6.4)

**Files:**
- Rewrite: `frontend-app/src/screens/pond/PumpScreen.tsx`, `frontend-app/src/screens/pond/WorkingScreen.tsx`
- Create: `frontend-app/src/screens/pond/JobSteps.tsx` (the steps, shared by the phone page and the desk Drawer)
- Create: `frontend-app/src/pond/usePumpDay.ts`
- Rewrite: `frontend-app/src/screens/pond/commands.test.tsx`, `details.test.tsx` (the pump parts; cooling moves in Task 10)

**Interfaces:**
- Consumes: `usePondLive()`, `usePumpCommands()` (Task 6), `useJob(jobKey(id, kind))`, `unlockProgress`, `onSeconds`, `energyUsedWh`, `transitions`, `useShopPhone()`.
- Produces:
  - `usePumpDay(pondId, now)`: `{ onSec: number | null; kwh: number | null; trips: number | null; events: Array<{ ts: number; on: boolean }> }`.
    - It reuses the two `qk.today(…)` queries `PumpScreen` makes today.
    - It takes `now` as a parameter, so tests use fake timers.
  - `JobSteps({ kind, job, phone })`: the step list plus the result card, used by `WorkingScreen` and by `PumpScreen` on the computer.

The pump page:
- `DetailFrame` "ปั๊มน้ำ".
- A ring with the time left in the cycle, and the state "ทำงาน" / "พัก" / "หยุดชั่วคราว อีก … นาที".
- The main button: "หยุดปั๊มน้ำ" (opens the StopSheet) or "เปิดปั๊มน้ำ".
- **Locked:**
  - A `bad` card with the explanation and the three checks: น้ำท่วมปากท่อดูด / ตะกร้ากรองไม่ตัน / วาล์วเปิดอยู่.
  - Primary button "ปลดล็อกและเปิดปั๊ม" (`pulse`); secondary "โทรหาช่าง" (a `tel:` link).
- **Offline:** no button, and Note "บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ".
- "วันนี้ · ตั้งแต่เที่ยงคืน": KeyValue rows เปิดรวม · ไฟที่ใช้ · กำลังไฟตอนนี้ · กันเดินแห้งตัดปั๊ม (ครั้ง).
- "เหตุการณ์ล่าสุด": rows of what · why · time.
- ListRow "ตั้งเวลาปั๊ม" → `/settings/{id}/pump`, and ListRow "กันปั๊มเดินแห้ง · ช่างตั้งไว้ · ดูอย่างเดียว" → `/settings/{id}/guard`.
- The old wash card on this page is removed (the wash has its own page, Task 11).

Starting the pump (`working/:job`):
- The steps the board reports: ส่งคำสั่ง → บอร์ดรับ → เปิดปั๊ม → รอน้ำขึ้น → น้ำไหลผ่าน. Each step shows a wait, doing or done icon.
- Success: an `ok` card "ปั๊มทำงานแล้ว · น้ำไหลผ่านปั๊มปกติ กันเดินแห้งกลับมาเฝ้าแล้ว" + "กลับหน้าบ่อ".
- Failure: a `bad` card naming the step that failed + "โทรหาช่าง".
- Always at the bottom: "ออกจากหน้านี้ได้ บอร์ดทำต่อเอง ผลจะขึ้นที่หน้าบ่อและในแจ้งเตือน".
- On the computer the route renders `PumpScreen` in the Drawer, with `JobSteps` in place of its buttons (doc 3 §6.4).

- [ ] **Step 1: Rewrite the tests to F** (every e2e-level behaviour in the old `commands.test.tsx` stays)
  - `'unlock sends exactly the commands it did before and the card clears'`: same RPC sequence as the old test, asserted from `fakeTb.calls`.
  - `'unlock with a dry-run alarm acks it before the start'`.
  - `'start: relay and flow on show success; a double tap sends one start'`.
  - `'start with no reply: Toast bad บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง, nothing says it runs'`.
  - `'board goes offline while starting: the steps stop, Note offline replaces the button'` (Review Focus 1).
  - `'stop sheet: each choice sends one stop with its params; closing sends nothing'`.
  - `'today adds up from history'`, with `vi.useFakeTimers()` and `vi.setSystemTime(new Date('2026-12-11T10:00:00+07:00'))` (fixes carry c3).
  - `'locked: three checks, ปลดล็อกและเปิดปั๊ม and โทรหาช่าง'`.
  - `'desk: /pond/p1/working/start shows the pump Drawer with the steps where the buttons were'`.
  - `'a job in progress survives the window crossing 768 px'` (Review Focus 2): start at desk, resize to phone. Assert that the steps still show the same state.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/screens/pond/commands.test.tsx src/screens/pond/details.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**
  - Wording follows the board's layers `aria-label="ปั๊มน้ำ"` and `aria-label="{{wp.title}}"`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/screens/pond frontend-app/src/pond/usePumpDay.ts
git commit -m "feat(pond): water pump page and pump start steps in F"
```

---

### Task 10: Chiller page (doc 3 §6.5)

**Files:**
- Rewrite: `frontend-app/src/screens/pond/CoolingScreen.tsx`
- Create: `frontend-app/src/pond/useCoolingMode.ts`
- Test: the cooling tests move from `details.test.tsx` to a new `frontend-app/src/screens/pond/cooling.test.tsx`

**Interfaces:**
- Consumes: `usePondLive()`, `useCommand(pondId)`, `coolingMode()`, `coolingStored(cfg)` (`domain/shopForms.ts`), `Segmented`, `Dialog`.
- Produces: `useCoolingMode(pondId): { mode: 'auto' | 'force_off' | null; testing: boolean; busy: boolean; set(m: 'auto' | 'force_off'): Promise<void> }`.
  - It sends `cooling.mode.set { mode }` once.
  - The mode shown changes only when the board reports it.
  - On a timeout or error it shows a Toast `bad`.

The page:
- `DetailFrame` "ชิลเลอร์".
- A ring with the cooling % and the state.
- Segmented "อัตโนมัติ / ปิดไว้" with its explanation under it.
  - Choosing "ปิดไว้" first opens Dialog "ปิดความเย็น?" with the danger button "ปิดความเย็น".
- "เย็นแรงแค่ไหน · ช่างตั้งไว้": the start point and the full-cooling point from `coolingStored`, read only.
- "ตอนนี้": KeyValue rows เซนเซอร์ · อุณหภูมิน้ำ · ไฟที่ชิลเลอร์ใช้.
- While the technician tests (`testing`), the Segmented is disabled with the reason.
- Offline: the Segmented is disabled + the offline Note.

- [ ] **Step 1: Write the failing tests**
  - `'choosing ปิดไว้ asks first; ปิดความเย็น sends one cooling.mode.set force_off; the choice moves only after the board reports'`.
  - `'cancelling the dialog sends nothing'`.
  - `'double tap on อัตโนมัติ sends one command'` (Review Focus 5).
  - `'technician testing: Segmented disabled with ช่างกำลังทดสอบ'`.
  - `'offline: Segmented disabled and the offline Note'`.
  - `'board drops offline while the command is out: busy settles, no change claimed'` (Review Focus 1).
  - One test per layout.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/screens/pond/cooling.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**
  - Wording follows the board's layer `aria-label="ชิลเลอร์"`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/screens/pond frontend-app/src/pond/useCoolingMode.ts
git commit -m "feat(pond): chiller page in F"
```

---

### Task 11: Filter wash page (doc 3 §6.6)

**Files:**
- Create: `frontend-app/src/domain/wash.ts` (+ `wash.test.ts`)
- Modify: `frontend-app/src/domain/tiles.ts` (`washTile` uses `washView`) and its test
- Create: `frontend-app/src/pond/useWash.ts`
- Create: `frontend-app/src/screens/pond/WashScreen.tsx`
- Test: new `frontend-app/src/screens/pond/wash.test.tsx`

**Interfaces:**
- Consumes: `usePondLive()`, `useCommand(pondId)`, `durationText`, `remainingSec`, `bool`, `phaseOf`.
- Produces:
  - `type WashState = 'washing' | 'waiting' | 'stopped' | 'unknown'`.
  - `washView(t: Tel, cfg: unknown, now: number): { state: WashState; leftSec: number | null; onSec: number | null; offSec: number | null; startPhase: 'on' | 'off' | null; autoStart: boolean | null }`.
    - `wash_running === false` → `stopped`.
    - Running with `wash_phase === 'on'` → `washing`; with `'off'` → `waiting`.
    - A key that is missing → `unknown`.
    - `wash_countdown_sec` → `leftSec`.
    - `cfg_pump.wash_on_sec`, `wash_off_sec`, `wash_start_phase`, `wash_auto_start` → the rest.
    - The firmware confirms these meanings (`pump_control.c`: `running` = the cycle is on; `phase` on = washing). The old `washTile` read `wash_running` as "washing now", which is wrong; fix it here.
  - `washCycleText(onSec, offSec): string` → `"ล้างครั้งละ 3 นาที ทุก 4 ชั่วโมง"` for (180, 14400).
  - `washStartText(startPhase, onSec, offSec): string`:
    - `'on'` → `"เริ่มด้วยการล้างทันที 3 นาที แล้วเว้น 4 ชั่วโมง"`.
    - `'off'` → `"เริ่มด้วยการเว้น 4 ชั่วโมง แล้วค่อยล้าง"`.
  - `useWash(pondId): { view: ReturnType<typeof washView>; busy: boolean; start(): Promise<void>; stop(): Promise<void> }`.
    - It sends `pump.control { system: 'wash', action: 'start' | 'stop' }` once.
    - Toast `done`: "หยุดรอบล้างกรองแล้ว" / "เริ่มรอบล้างกรองแล้ว".
    - A timeout shows Toast `bad` "บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง"; any other error shows `explainError(code).text`.
  - `washTile` for the pond card:
    - `stopped` → state "หยุด", sub "แตะเพื่อเริ่มรอบ".
    - `washing` → "กำลังล้าง" + the time left.
    - `waiting` → "รอรอบถัดไป" + "รอบถัดไปในอีก …".

The page (doc 3 §6.6):
- `DetailFrame` "ล้างกรอง".
- A ring:
  - Washing: the time left, + "หยุดเองเมื่อครบ {on} แล้วเว้น {off}".
  - Waiting: the countdown, + `washCycleText`.
  - Stopped: an empty ring "–", + "ไม่ได้ล้างตามรอบตอนนี้".
- Buttons:
  - Washing or waiting: the secondary "หยุดรอบล้างกรอง".
  - Stopped:
    - The primary "เริ่มรอบล้างกรอง", with the `washStartText` line.
    - Note "ระหว่างหยุด บอร์ดไม่ล้างกรองตามรอบ จนกว่าจะกดเริ่มรอบอีกครั้ง".
    - When `autoStart`, also "ถ้าไฟดับแล้วกลับมา บอร์ดเริ่มรอบเอง".
  - Busy: "กำลังส่งไปที่บอร์ด…".
  - Offline: no buttons + Note "บอร์ดออฟไลน์ สั่งไม่ได้ตอนนี้ บอร์ดยังล้างตามรอบเอง".
- "รอบล้าง": KeyValue rows ล้างครั้งละ · เว้นระหว่างรอบ · เริ่มรอบด้วย · เริ่มรอบเองเมื่อไฟกลับมา · รอบถัดไป. Then ListRow "ตั้งเวลาล้างกรอง" → `/settings/{id}/wash` (that page arrives in phase 4; until then the row is left out).
- "วันนี้": events from the `wash_running` / `wash_phase` history since midnight.

- [ ] **Step 1: Write the failing tests**
  - wash.test (domain):
    - `'running + phase on = washing with time left'`.
    - `'running + phase off = waiting'`.
    - `'running false = stopped'`.
    - `'no wash keys = unknown'` (Review Focus 4).
    - `washCycleText(180, 14400)` and both `washStartText` cases equal the strings above.
  - tiles.test: `'washTile stopped says หยุด · แตะเพื่อเริ่มรอบ'`.
  - wash.test.tsx (screen):
    - `'waiting: หยุดรอบล้างกรอง sends one pump.control wash stop and toasts หยุดรอบล้างกรองแล้ว'`.
    - `'stopped: เริ่มรอบล้างกรอง with the start line; sends action start once'`.
    - `'double tap sends one command'` (Review Focus 5).
    - `'offline: no buttons and the offline Note'`.
    - `'board drops offline while stop is out: busy settles, no toast says it stopped'` (Review Focus 1).
    - `'unknown (old firmware): ไม่ทราบ with StatusWord off, no buttons, no crash'`.
    - `'auto start on: the power-back line shows'`.
    - One test per layout.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/domain/wash.test.ts src/domain/tiles.test.ts src/screens/pond/wash.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**
  - Wording follows doc 3 §6.6 and the board's wash layer (`F-CustPhone`, the page from `f_wash._wash_page`).
  - Wire the route.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/domain/wash.ts frontend-app/src/domain/wash.test.ts frontend-app/src/domain/tiles.ts frontend-app/src/domain/tiles.test.ts frontend-app/src/pond/useWash.ts frontend-app/src/screens/pond frontend-app/src/app/routes.tsx
git commit -m "feat(pond): filter wash page in F, wash state read as the firmware sends it"
```

---

### Task 12: Power page (doc 3 §6.7)

**Files:**
- Create: `frontend-app/src/pond/usePower.ts`
- Create: `frontend-app/src/screens/pond/PowerScreen.tsx`
- Create: `frontend-app/src/screens/pond/UnitPriceSheet.tsx` (F Sheet "ค่าไฟต่อหน่วย")
- Test: new `frontend-app/src/screens/pond/power.test.tsx`

**Interfaces:**
- Consumes: `usePondLive()`, `energyUsedWh`, `startOfToday`, `costBaht`, `useDisplay()` (`display.unitPrice`, `save({ unitPrice })`), `Stepper`, `qk.today`.
- Produces: `usePower(pondId): { totalW: number | null; pumpW: number | null; chillerW: number | null; fault: { pump: boolean; chiller: boolean }; todayKwh: number | null; todayBaht: number | null; volts: number | null; unitPrice: number }`.
  - `todayKwh` is the sum of `energyUsedWh` over `pump_energy_wh` and `chiller_energy_wh` since midnight. Query key `qk.today(pondId, 'energy', midnight)`, `refetchInterval` 60 s.
  - `volts` = `pump_voltage_v` ?? `chiller_voltage_v`.
  - This task also passes `todayKwh` from this hook to the pond page's `PowerCard` (Task 6).

The page:
- `DetailFrame` "ไฟฟ้า".
- The total W, split into water pump and chiller, + the line "มิเตอร์วัดไฟของปั๊มน้ำกับชิลเลอร์ ส่วนล้างกรองไม่มีมิเตอร์".
- "ค่าไฟโดยประมาณ · ฿ {unitPrice} ต่อหน่วย": today (฿ + kWh). The month row comes in phase 2.
- "ไฟบ้าน": แรงดันไฟ, and the warning band "ช่วงที่บอร์ดเตือน 200–245 V". Outside the band, StatusWord `warn`.
- ListRow "ดูกราฟไฟฟ้า" → `/graph?k=power`, and ListRow "ค่าไฟต่อหน่วย" → `UnitPriceSheet` (Stepper 1–15 baht, step 0.5, "บันทึก" calls `useDisplay().save`).
- A broken meter shows its number as "—" with StatusWord `off`.

- [ ] **Step 1: Write the failing tests**
  - `'total and split; today kWh and baht at the unit price'`: 182 W + 640 W → `822 W`; 6.2 kWh at 5 baht → `31`.
  - `'broken pump meter: — with StatusWord off; the total says it is partial'`.
  - `'no voltage key (old firmware): แรงดันไฟ —'` (Review Focus 4).
  - `'voltage 251 V: StatusWord warn'`.
  - `'unit price sheet: 5.5 then บันทึก saves unitPrice 5.5 and the card follows'`.
  - `'graph link is /graph?k=power'`.
  - One test per layout.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/screens/pond/power.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**
  - Wording follows the board's power layer (`e2_pages.power_page` in `F-CustPhone`).
  - Wire the route.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/pond/usePower.ts frontend-app/src/screens/pond frontend-app/src/app/routes.tsx
git commit -m "feat(pond): power page and unit price sheet in F"
```

---

### Task 13: Clean up, code rules and e2e

**Files:**
- Delete: the old pond files that nothing imports any more (`screens/pond/sections.tsx`, `PondHeader.tsx`, the old `PondLoading`/`PondSwitch` copies if Task 3 left any). Check with `grep` before deleting.
- Modify: `frontend-app/src/arch.test.ts`
- Rewrite: `frontend-app/e2e/pond.spec.ts`, `frontend-app/e2e/pump.spec.ts`. Modify the pond parts of `frontend-app/e2e/layout.spec.ts` and `e2e/helpers.ts`.
- Modify: `frontend-app/e2e/mock-tb/server.mjs` only if it lacks `wash_*` keys or the `pump.control` wash reply.

**Interfaces:**
- Consumes: everything above.
- Produces: the arch rule `'F screens import no old look'`. Files under `src/screens/pond/` must not import from `@/ui/legacy/`, `@/screens/legacy/` or `@/app/theme` (`Splash`, `LoadError`).

- [ ] **Step 1: Write the arch test and see it pass** (it fails if any pond screen still imports the old look)

Also assert that no stand-in Empty "กำลังย้ายหน้านี้" is left in `src/`.

- [ ] **Step 2: Rewrite the e2e specs to F**
  - Keep every case P1–P16 (same intent, F selectors by role and text).
  - Add, at 390 / 768 / 1440:
    - `'login → pond → start the pump → success'`.
    - `'desk: widget opens the Drawer, Back closes it'`.
    - `'wash stop then start sends the two commands'`.
  - P14 (no side scroll at 375 px) covers the new pages: water, wash, power.

- [ ] **Step 3: Run e2e**

Run: `npx playwright test e2e/pond.spec.ts e2e/pump.spec.ts e2e/layout.spec.ts`
Expected: PASS. If L11 still fails only when the whole file runs (carry c1), note it as before; it is not new.

- [ ] **Step 4: Full checks**

Run: `npm test`, `npx tsc --noEmit -p tsconfig.app.json`, `npm run lint`, `npm run build`
Expected: all exit 0.

- [ ] **Step 5: Commit**

```bash
git add -A frontend-app/src frontend-app/e2e/pond.spec.ts frontend-app/e2e/pump.spec.ts frontend-app/e2e/layout.spec.ts frontend-app/e2e/helpers.ts frontend-app/e2e/mock-tb
git commit -m "test(pond): F pond e2e at 390/768/1440, old pond files removed, arch rule"
```

(Check `git status` first: `e2e/zz-shots.spec.ts` must stay unstaged.)

---

### Task 14: Look check against the boards, and the hand-over

**Files:**
- Create: `docs/backlog/f-phase1-look-check.md` (the checklist with a status per item)
- Create: `docs/bench-test-f-phase1.md` (the user's bench checklist with the real board)
- Modify: `docs/backlog/f-phase0-carry.md` (mark (a) and c3 done)
- Comparison shots go in `design/look-check-2026-12-1x/` (never staged)

The user's rule: before handing over, compare every piece with the board yourself, keep a checklist, and run the scan script.

- [ ] **Step 1: Shoot ours and the board's**

Shoot every page × {phone 390, narrow 900, desk 1440} × {light, dark}:
- Pond healthy, danger, offline, locked and sensor broken.
- Water temp and pH.
- Pump: normal, locked, offline.
- Working: in progress, success, failure.
- Chiller.
- Wash in its 3 states.
- Power.
- Picker, the no-pond page, the bell popover, the desk Drawer.

Shoot the matching layer of `F-CustPhone` / `F-CustDesk`. Render locally with the existing scratchpad tools. Never screenshot the canvas artifact.

- [ ] **Step 2: Compare pair by pair and write each finding in the checklist**

Check spacing, type size and weight, colour, icon, wording, and order.

- [ ] **Step 3: Run the browser scan on every page and layout**

The scan must show:
- no text cut with an ellipsis;
- no `.nb` broken inside itself;
- no side scroll;
- tap targets ≥ 44 px on the phone;
- text ≥ 12 px;
- no raised card inside a raised card.

- [ ] **Step 4: Fix every mismatch, with a test for each behaviour fix, and re-shoot until the checklist is all "ตรง" or "คงไว้ (เหตุผล)"**

- [ ] **Step 5: Write the bench checklist**

For the user with the real board, on the LAN, on a real phone:
- Pump stop 15 min and resume.
- Pump start and steps.
- Unlock (only if a lock can be made safely).
- Wash stop and start.
- Chiller ปิดไว้ and back to อัตโนมัติ.
- The today kWh matches the meter.
- Pond switching.
- Phone ↔ computer.

- [ ] **Step 6: Final checks and commit**

Run: `npm test`, tsc, lint, the e2e of Task 13.
Expected: all pass.

```bash
git add docs/backlog/f-phase1-look-check.md docs/bench-test-f-phase1.md docs/backlog/f-phase0-carry.md frontend-app/src
git commit -m "docs: phase 1 look check and bench checklist; look fixes"
```

- [ ] **Step 7: Hand over** (stop here for the user)
  - Report what was done, the look-check result, what moved to phases 2/3 (Global Constraints), and that nothing is pushed.
  - Deploying to the LAN (`192.168.1.51`) happens only after the user says so.
