# F Phase 0: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lay the base that every F screen will stand on: a data router, one query-key file, the F tokens and CSS, every F part in `src/ui/`, the shells and four frames, the unsaved-changes guard, and a dev-only `/_ui` page that matches the F-System board. All of this lands without changing a single old screen.

**Architecture:** F and the old look live side by side until phase 6.
- The old parts move to `src/ui/legacy/`, and the old CSS moves to `src/styles/legacy/`.
- The old CSS is fenced under `:where(.ph, .lg)`, the root classes of the old screens, so it can never reach an F part.
- F parts render only under an `.f` root that carries the F tokens.
- The app moves from `<BrowserRouter>` to a data router, so `useBlocker` works.
- TanStack Query keys all come from `app/queryKeys.ts`.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Tailwind 4 (layout only), TanStack Query 5, react-router 8.5.3, vitest + Testing Library + axe, and Playwright with `e2e/mock-tb`.

**Spec:** read all five docs:
- `docs/superpowers/specs/2026-12-10-f-frontend-architecture.md` (doc 5): §2–§6, §10, §14 step 0 are this plan
- `docs/superpowers/specs/2026-12-10-f-components.md` (doc 2): every part's props, sizes, states and a11y
- `docs/superpowers/specs/2026-12-10-f-design-system.md` (doc 1): token values, type scale, radius, shadow, motion and breakpoints
- `docs/superpowers/specs/2026-12-10-f-screens.md` (doc 3): §2 (screen sizes) and §3 (page states, save, unsaved dialog)
- The visual source of truth is `design/canvas/project/F-System.dc.html`, the F-System board. Copy its CSS rules (inside its `<style>`) for each class that doc 2 names. The phone and desktop F boards (`F-CustPhone`, `F-CustDesk`, `F-ShopPhone`, `F-ShopDesk`) show the parts in use.

## Global Constraints

**Git**
- Work on the branch `feature/f-phase0`, cut from `feature/frontend-app-3a` HEAD.
- First commit: the 5 spec docs and this plan.
- Never stage `firmware/.vscode/settings.json`, `docs/bench-test-alarms.md`, `.claude/`, `.superpowers/` or `frontend-app/e2e/zz-shots.spec.ts`.
- Never use `git stash`, `git reset` or `git checkout --`.
- Push only when the user says to.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Scope**
- No old screen changes how it looks or behaves. Every existing vitest and Playwright test passes at the end of every task, with test edits limited to import paths and the router helper.
- `firmware/` and `thingsboard/` are read-only. The real ThingsBoard is never touched; tests use the fakes and `mock-tb`.

**Code rules**
- No hex or `rgb(` colour in `src/ui/` or `src/screens/` (the existing `arch.test.ts` rule). Colours come from tokens only.
- Tailwind is for layout only (`grid`, `flex`, `gap-*`, `p-*`, `w-*`). No Tailwind colour or size classes on F parts.
- F CSS lives in `src/styles/f/*.css`, and every rule there starts with `.f`. Class names follow the canvas (doc 2 §2.2).
- F sizes are in `rem` (16px = 1rem), so the existing text-size setting (`TEXT_SCALE` on the root font-size) scales them.

**Look and a11y rules**
- Text is never smaller than 12px (0.75rem).
- Tap areas are at least 44×44 on the phone and 24×24 on the desktop (doc 2 §2.5).
- Status always uses icon, word and colour together. No grey fill behind text. No raised card inside a raised card. Bars are opaque. There is one scroll area, never nested scroll.
- The login screens (`/login*`) keep the old skin (doc 3 §9) and stay fenced under `.lg`. Phase 0 only checks they still work.
- Every duration is multiplied by `--m`, which is 0 under `[data-motion="off"]` and under `prefers-reduced-motion`.
- Fonts: IBM Plex Sans Thai 400/500/600 for text, and Prompt 300/400/500/600 with `tabular-nums` for numbers. Load them through the same Google Fonts `<link>` as today, with `display=swap`. Anuphan stays loaded for the old screens until phase 6.

**Commands** (run from `frontend-app/`)
- `npm test` (vitest run)
- `npm run typecheck`
- `npm run lint`
- `npm run e2e` (Playwright, which starts `mock-tb` and Vite itself)

## Review Focus

These are the five failure modes most likely to bite, and the task that pins each one:

1. **Old CSS leaks onto an F part.** An old global rule (`.note{}`, `.seg{}`, `.card{}` …) restyles an F part with the same class. The F part must look like the board. Pinned by Task 3 (fence test) and Task 15 (browser check of computed style).
2. **Data-router migration breaks an old flow.** Login redirect, `/` → home by role, the old `/settings/pump` redirects and the session splash must all work as before. Pinned by Task 1, where the existing `app.test.tsx` and `login.test.tsx` run unchanged against the new router.
3. **Unsaved-changes guard misfires.** Leaving a dirty form by link, Back or tab close asks first. Saving, or leaving a clean form, never asks. A save that fails keeps the draft. Pinned by Task 13.
4. **Layout flips at the breakpoints.** At exactly 767/768 and 1023/1024 px the shell switches phone → narrow → desk, and `.fd` is on exactly when narrow or desk. Pinned by Task 4 and Task 11.
5. **Overlay focus.** Opening a Sheet, Dialog, Drawer or Popover moves focus inside. Tab stays inside, Esc closes, and focus returns to the opener. Pinned by Task 10.

---

### Task 1: Data router and `app/` folder

**Files:**
- Create: `frontend-app/src/app/App.tsx`, `frontend-app/src/app/routes.tsx`, `frontend-app/src/app/routes.test.tsx`
- Move (`git mv`): `src/session.tsx` → `src/app/session.tsx`, `src/theme.tsx` → `src/app/theme.tsx`
- Delete: `frontend-app/src/App.tsx` (its contents move to `app/App.tsx` and `app/routes.tsx`)
- Modify: `frontend-app/src/main.tsx`, `frontend-app/src/test/renderApp.tsx`, `frontend-app/src/screens/login/login.test.tsx` (only if it builds its own `MemoryRouter`), every import of `@/session`, `@/theme` and `@/App`

**Interfaces:**
- Produces:
  - `createAppRouter(opts: { theme?: ThemeChoice; initialEntries?: string[] }): AppRouter` in `app/routes.tsx`
    - With `initialEntries` it uses `createMemoryRouter`; without, `createBrowserRouter`.
    - `type AppRouter = ReturnType<typeof createBrowserRouter>`
  - `App({ tb, router }: { tb: TbClient; router: AppRouter })` in `app/App.tsx`
    - Renders `QueryClientProvider` (same default options as today) → `TbProvider` → `RouterProvider`.
  - `RootLayout`: the root route element. It renders `SessionProvider` + `<Outlet/>`, so session code may use router hooks.
  - `renderApp(tb, path, opts)`: same signature as today.

- [ ] **Step 1: Write the failing tests** in `app/routes.test.tsx`

Also export `appRouteObjects(theme?: ThemeChoice): RouteObject[]` from `routes.tsx` (the tree `createAppRouter` uses).
```tsx
test('useBlocker works under the app routes', () => {
  const Probe = () => { useBlocker(false); return <p>probe ok</p> }
  const router = createMemoryRouter([{ element: <RootLayout />, children: [{ path: '/probe', element: <Probe /> }] }], { initialEntries: ['/probe'] })
  render(<App tb={fakeTb()} router={router} />)
  expect(screen.getByText('probe ok')).toBeInTheDocument()
})
test('a signed-out visit to /pond lands on the login page', async () => {
  renderApp(fakeTb({ user: null }), '/pond')
  expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
})
```
(Use the `fakeTb` factory and option names that exist in `src/test/fakeTb.ts`. The second test copies the shape of an existing signed-out test in `app.test.tsx`.)

- [ ] **Step 2: Run them to make sure the first fails**

Run: `npm test -- src/app/routes.test.tsx`
Expected: FAIL (`createAppRouter` and `RootLayout` are not defined).

- [ ] **Step 3: Implement**
- Move the route tree from `App.tsx` into `appRouteObjects()` (`createRoutesFromElements` is fine), with the same paths, guards and redirects.
- `AppRoutes` used `useSession()` to build the `/login` element and the `/` redirect. Turn those into small components (`LoginRoute`, `HomeRedirect`) that call `useSession()` themselves.
- `main.tsx`: `const router = createAppRouter({})`, then render `<App tb={tb} router={router} />` inside `StrictMode`, with no `BrowserRouter`.
- `renderApp`: build the router with `createAppRouter({ theme: opts.theme, initialEntries: [path] })`.
- Fix the imports of the moved `session.tsx` and `theme.tsx`.

- [ ] **Step 4: Run all tests**

Run: `npm test && npm run typecheck && npm run lint`
Expected: all pass, the existing `app.test.tsx` and `login.test.tsx` included.

- [ ] **Step 5: Run the browser tests**

Run: `npm run e2e`
Expected: all pass.

- [ ] **Step 6: Commit**

`git add frontend-app/src` (only the files listed above), then `git commit -m "refactor(app): data router, app/ folder"`

---

### Task 2: One query-key file

**Files:**
- Create: `frontend-app/src/app/queryKeys.ts`, `frontend-app/src/app/queryKeys.test.ts`
- Delete: `frontend-app/src/shop/queryKeys.ts` (move its test cases into `app/queryKeys.test.ts`)
- Modify: every file with `queryKey: [` or `invalidateQueries({ queryKey: [`. Today that is `alerts/useAlerts.ts`, `pond/usePond.ts`, `pond/usePonds.ts`, `shop/useShopPonds.ts`, `screens/graph/{PowerGraph,WaterGraph}.tsx`, `screens/pond/{CoolingScreen,PondScreen,PumpScreen,sections}.tsx`, `screens/settings/GuardScreen.tsx` and `screens/shop/*`. Run `grep -rn "queryKey: \[" src` to get the full list.
- Modify: `frontend-app/src/arch.test.ts`

**Interfaces:**
- Produces: `qk` in `app/queryKeys.ts`.
  - Each factory returns **exactly the array the code builds today**, so cache sharing and old tests are unchanged.
  - Names: `ponds(userId)`, `pondSummary(pondId)`, `alarms(pondId)`, `alarmsCleared(pondId)`, `graph(pondId, range, kind)` → `['graph', pondId, range, kind]`, `today(pondId, what, midnight)`, `history(pondId, key)` → `['history', pondId, key, 'day']`, `alarmCount(pondId, type, since)`, `shopContact(customerId)` → `['shop', customerId]`, `pondHistory(pondId, since)`, `customers()` → `['shop-customers']`, `customerUsers(customerId)`, `shopDevices(userId?)`, `fwPackages()` → `['fw-packages']`, `deviceFw(pondId)` (`['device-fw', …]`), `deviceFirmware(pondId)` (`['device-firmware', …]`, the one in `BoardPanel`), `admins()` (today's `ADMINS_KEY` value), `provisionInfo(userId)`, `addDevices()`, `addSnap(deviceId)`
  - Every other array literal found by the grep gets a factory too.
  - `qkRoot(name)` returns `[name]` for invalidating a whole group. Its type is a union of the first elements above.

- [ ] **Step 1: Write the failing tests**

In `app/queryKeys.test.ts`:
```ts
test('keys are the arrays the screens used before', () => {
  expect(qk.alarms('d1')).toEqual(['alarms', 'd1'])
  expect(qk.graph('d1', '24h', 'water')).toEqual(['graph', 'd1', '24h', 'water'])
  expect(qk.customers()).toEqual(['shop-customers'])
  expect(qkRoot('alarms')).toEqual(['alarms'])
})
```

In `arch.test.ts`:
```ts
test('query keys are only built in app/queryKeys.ts', () => {
  const offenders = app.filter((p) => rel(p) !== 'app/queryKeys.ts')
    .filter((p) => /queryKey:\s*\[/.test(readFileSync(p, 'utf8'))).map(rel)
  expect(offenders).toEqual([])
})
```

- [ ] **Step 2: Run them**

Run: `npm test -- src/app/queryKeys.test.ts src/arch.test.ts`
Expected: FAIL (`qk` is not defined, and the offenders list is not empty).

- [ ] **Step 3: Implement `qk`, then replace every literal with it**

- [ ] **Step 4: Run all tests**

Run: `npm test && npm run typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

`refactor(app): query keys from one file`

---

### Task 3: Fence the old look

**Files:**
- Move (`git mv`) into `src/ui/legacy/`: `BarChart.tsx BottomNav.tsx Button.tsx Gauge.tsx Icon.tsx MiniChart.tsx PowerCard.tsx SecH.tsx Segmented.tsx Sheet.tsx StatusHero.tsx Stepper.tsx Switch.tsx Tag.tsx Tile.tsx Toast.tsx useWide.ts ui.test.tsx`
- Keep in `src/ui/`: `Phrases.tsx Phrases.test.tsx Ticker.tsx useReducedMotion.ts` (doc 2 §3.2)
- Move into `src/styles/legacy/`: `fp.css shop.css app.css tokens.css tokens.ts`
- Keep in `src/styles/`: `contrast.ts`
- Modify: every `@/ui/<moved>` import → `@/ui/legacy/<moved>`, and every `@/styles/tokens` import → `@/styles/legacy/tokens`. Use a scripted search-and-replace and check the result with `npm run typecheck`.
- Modify: `src/index.css` (import paths), `src/styles/css.test.ts`, `contrast.test.ts` and `textScale.test.ts` (file paths only)
- Create: `frontend-app/src/styles/legacy/fence.test.ts`

**Interfaces:**
- Produces:
  - Old CSS matches only inside `.ph` (signed-in old screens; `app/theme.tsx` renders `div.ph[data-theme]`) or `.lg` (login screens).
  - **Rule for every later task:** F parts never render inside `.ph` or `.lg`.

- [ ] **Step 1: Write the failing test** in `styles/legacy/fence.test.ts`

```ts
test('every top-level block of the old CSS is the fence or a @keyframes', () => {
  for (const f of ['fp.css', 'shop.css', 'app.css']) {
    const css = readFileSync(`src/styles/legacy/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(topLevelPreludes(css).every((p) => p === ':where(.ph, .lg)' || p.startsWith('@keyframes'))).toBe(true)
  }
})
```
`topLevelPreludes(css)` is a small helper in the test file. It walks braces at depth 0 and returns each block's prelude, trimmed.

- [ ] **Step 2: Do the moves and the import rewrite. Run the test**

Run: `npm test -- src/styles/legacy/fence.test.ts`
Expected: FAIL (the old files are not wrapped yet).

- [ ] **Step 3: Wrap each old CSS file's body in `:where(.ph, .lg) { … }`** (native CSS nesting; Lightning CSS in the Tailwind plugin lowers it)
- Leave every `@keyframes` outside the block.
- A selector that names the root element itself is rewritten with `&`:
  - `:root,[data-theme]{…}` → `&{…}`
  - `[data-theme="dark"] .x` → `&[data-theme="dark"] .x`
- `body` and global rules in `index.css` stay global and unchanged.

- [ ] **Step 4: Run all tests and the browser tests**

Run: `npm test && npm run typecheck && npm run e2e`
Expected: PASS. The old screens look the same (e2e `layout.spec.ts` covers the layout checks).

- [ ] **Step 5: Commit**

`refactor(app): move the old look to legacy and fence its CSS`

---

### Task 4: F tokens, the `.f` root, and `useLayout`

**Files:**
- Create:
  - `frontend-app/src/styles/tokens.ts`: F tokens
  - `frontend-app/src/styles/tokensCss.ts`: renders the CSS
  - `frontend-app/src/styles/f/tokens.css`: generated
  - `frontend-app/src/styles/f/base.css`
  - `frontend-app/src/styles/fTokens.test.ts`
  - `frontend-app/src/app/layout.ts`, `frontend-app/src/app/layout.test.tsx`
  - `frontend-app/src/app/FRoot.tsx`
- Modify:
  - `frontend-app/src/index.css`: import `styles/f/tokens.css` and `styles/f/base.css`
  - `frontend-app/index.html`: add IBM Plex Sans Thai 400;500;600 and Prompt 300;400;500;600 to the existing Google Fonts link
  - `frontend-app/src/test/setup.ts`: a `matchMedia` stub that tests can drive

**Interfaces:**
- Produces:
  - `F_TOKENS: Record<FToken, { light: string; dark: string }>`
    - Names and values come from doc 1 §4.1–§4.5 (colour) and doc 2 §10 (`switch-off`, `tile-selected`, `card-hover-ring`, `toast-bg`, `toast-bad-bg`, `tooltip-bg`, `appbar-title`, `ok-hero`, `chart-band`, `ai-bad`, `ai-warn`, `ai-blue`, `ai-off`).
  - `F_SCALE`: `{ space, radius, shadow, motion, text }` from doc 1 §5–§8 and §10.
    - Motion values are full transition strings, e.g. `move: 'calc(var(--m) * .26s) cubic-bezier(.3,.8,.3,1)'`.
  - `F_TEXT_PAIRS: Array<[fg: FToken, bg: FToken]>` from doc 1 §4.6.
  - `renderTokensCss(): string`
    - Emits `.f{--<name>:<light>;…;--m:1}`, `.f[data-theme="dark"]{--<name>:<dark>;…}`, `.f[data-motion="off"]{--m:0}` and `@media (prefers-reduced-motion:reduce){.f{--m:0}}`.
    - Also emits scale tokens as `--r-card-phone`, `--shadow-1` and so on.
  - `type Layout = 'phone' | 'narrow' | 'desk'`
  - `useLayout(): Layout`: phone below 768, narrow at 768–1023, desk at 1024 and up. Uses `matchMedia` with `useSyncExternalStore`.
  - `FRoot({ theme, motion, forceLayout, children }: { theme: 'light' | 'dark'; motion: boolean; forceLayout?: Layout; children: ReactNode })`
    - Renders `<div class="f [fd]" data-theme data-motion>`.
    - `fd` is present when the layout is `narrow` or `desk`.
    - `forceLayout` (used by `/_ui`) is provided through `LayoutContext`, and `useLayout()` returns the context value first and the viewport value otherwise.
    - Theme and motion are resolved by the caller (the same resolving `app/theme.tsx` does today).

- [ ] **Step 1: Write the failing tests**

In `styles/fTokens.test.ts`:
```ts
test('f/tokens.css is exactly what tokens.ts renders', () => {
  const file = readFileSync('src/styles/f/tokens.css', 'utf8')
  if (process.env.UPDATE_TOKENS) writeFileSync('src/styles/f/tokens.css', renderTokensCss())
  else expect(file).toBe(renderTokensCss())
})
test.each(['light', 'dark'] as const)('every text pair reads at 4.5:1 or more (%s)', (mode) => {
  for (const [fg, bg] of F_TEXT_PAIRS)
    expect(contrast(F_TOKENS[fg][mode], F_TOKENS[bg][mode], F_TOKENS.surface[mode])).toBeGreaterThanOrEqual(4.5)
})
test('primary is the decided blue', () => { expect(F_TOKENS.primary.light.toUpperCase()).toBe('#1570E8') })
test('every rule in styles/f starts with .f', () => { /* read all styles/f/*.css except tokens.css, check each selector of each rule; @media/@keyframes bodies checked inside */ })
```

In `app/layout.test.tsx`:
```ts
test.each([[767, 'phone'], [768, 'narrow'], [1023, 'narrow'], [1024, 'desk']])('width %i is %s', (w, want) => {
  setViewportWidth(w)
  expect(renderHook(() => useLayout()).result.current).toBe(want)
})
test('FRoot has fd on narrow and desk only', () => { /* render at 767 → no fd; at 768 → fd */ })
```
(`setViewportWidth` is the helper the new `setup.ts` stub exports.)

- [ ] **Step 2: Run them**

Run: `npm test -- src/styles/fTokens.test.ts src/app/layout.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement**
- Write `tokens.ts` and `tokensCss.ts`, then generate the CSS with `UPDATE_TOKENS=1 npm test -- src/styles/fTokens.test.ts`.
- `base.css` holds the F root rules:
  - Font stacks: `'IBM Plex Sans Thai'` for text; `.f .num` uses `'Prompt'` with `tabular-nums`.
  - `.f{background:var(--page);color:var(--ink)}`
  - `.f :focus-visible{outline:2px solid var(--primary);outline-offset:2px}`
  - A `.sr-only` utility under `.f`.

- [ ] **Step 4: Run all tests**

Run: `npm test && npm run typecheck`
Expected: PASS

- [ ] **Step 5: Commit**

`feat(ui): F tokens, .f root and useLayout`

---

### Task 5: Icon

**Files:**
- Create:
  - `frontend-app/scripts/gen-icons.mjs`
  - `frontend-app/src/ui/icons.gen.ts`: generated and committed
  - `frontend-app/src/ui/Icon.tsx`
  - `frontend-app/src/ui/Icon.test.tsx`

**Interfaces:**
- Produces:
  - `IconName`, the exact union in doc 2 §3.1 (72 names)
  - `Tone`, the exact union in doc 2 §3.1
  - `Icon({ name, size = 22, style = 'line', tone }: { name: IconName; size?: 16|18|20|22|24|28|34; style?: 'duo'|'line'; tone?: Tone })`
    - Renders an inline `<svg aria-hidden="true">`.
    - `tone` sets class `t-<tone>` (colour from token `tone-<tone>`).
  - `NEUTRAL_ICONS: ReadonlySet<IconName>` = lock, pen, cloudx, trash, phone. These draw `line` even when given `duo`.
- How icons are generated:
  - `gen-icons.mjs` reads the short-name → Solar-name map `SOL` from `design/canvas/build_e_home.py` (parse the dict literal with a regex) plus the SVG bodies in `design/icons/solar3.json` (read with a UTF-8-BOM-tolerant parse).
  - It writes the `duo` (`*-bold-duotone`) and `line` (`*-linear`) body for every name in `IconName`.
  - The script fails if a name has no body. `list` has no linear form (doc 2 §3.1): reuse its duo body for `line` and note it in a comment.

- [ ] **Step 1: Write the failing tests** in `Icon.test.tsx`
- `'every IconName has a duo and a line body'`
- `'icons are hidden from screen readers'` (`aria-hidden="true"`)
- `'neutral icons ignore duo'`: `lock` with `style="duo"` renders the line body
- `'tone sets the t- class'`

- [ ] **Step 2: Run, expect FAIL.** Then run `node scripts/gen-icons.mjs` and implement `Icon.tsx`.

- [ ] **Step 3: Run all tests**

Run: `npm test -- src/ui/Icon.test.tsx && npm run typecheck`
Expected: PASS

- [ ] **Step 4: Commit**

`feat(ui): Solar icon set`

---

### Tasks 6–10: The parts

Each part's props, sizes, tokens, states and a11y are in doc 2 at the section named. Its CSS is copied from the F-System board class named there, rewritten to F tokens and `rem`, and put under `.f` in the CSS file named.

**Each task follows the same steps:**
1. Write the tests below in `src/ui/<group>.test.tsx`.
2. Run them and see them fail.
3. Implement the parts and the CSS.
4. Run `npm test && npm run typecheck && npm run lint`.
5. Commit `feat(ui): <group>`.

**Tests every part with an interactive role gets** (the doc 2 §2.4 standard-state table and §12):
- It has the role and accessible name given in doc 2.
- `disabled` sets the `disabled` attribute (or `aria-disabled` on non-buttons).
- `busy` sets `aria-busy="true"`, ignores a second press, and shows `busyText` when given.
- It passes `axe` (`expect(await axe(container)).toHaveNoViolations()`, as `src/test/setup.ts` already wires).

#### Task 6: Buttons and controls

**Files:** `src/ui/{Button,IconButton,Switch,Checkbox,Segmented,Tabs,StepSlider,Stepper,TextField}.tsx` (`TextField.tsx` also exports `PasswordField` and `SearchField`) · `src/styles/f/controls.css` · `src/ui/controls.test.tsx`

**Produces:** the props in doc 2 §4.1–§4.9, exactly as named there.

**Extra tests:**
- `'IconButton without label is a type error'`: a `// @ts-expect-error` line in the test file.
- `'Segmented and Tabs move with arrow keys and wrap'`: press `ArrowRight` on the last option and the first one is selected.
- `'Stepper repeats while held and stops at max'`: fake timers.
- `'Switch locked does not toggle and says why'`
- `'TextField error sets aria-invalid and links the message with aria-describedby'`
- `'PasswordField eye button toggles type and keeps focus'`
- `'.fd makes the primary button 36px tall, phone 52px'`: assert the CSS text in `controls.css`, because jsdom does no layout.

#### Task 7: Status

**Files:** `src/ui/{StatusWord,Badge,FilterChip,StatusHero,AlertStrip,Note,Toast,Feedback}.tsx`
- `Badge.tsx` exports `Badge` and `StatusChip`.
- `FilterChip.tsx` exports `FilterChip` and `FilterTile`.
- `Feedback.tsx` exports `Empty`, `Skeleton`, `Spinner` and `Progress`.

Also `src/styles/f/status.css` · `src/ui/status.test.tsx`.

**Produces:** doc 2 §5.1–§5.6, §5.8 and §5.9. `Toast` comes with `useToast(): { show(msg: string, opts?: { level?: 'info' | 'done' | 'bad'; action?: { label: string; onPress(): void } }): void }` and a `ToastHost` that the shells render once.

**Extra tests:**
- `'StatusWord always renders icon + word'`: each level has both an svg and text.
- `'StatusHero bad uses the danger background class'`
- `'AlertStrip has role=alert only for bad'`
- `'Toast replaces the previous one and leaves after its time'`: the time in doc 2 §5.8 (the canvas uses 2.4 s); fake timers.
- `'Skeleton is aria-hidden and Empty has role=status'`

#### Task 8: Charts

**Files:** `src/ui/{Gauge,MiniChart,BarChart,LineChart}.tsx` · `src/styles/f/chart.css` · `src/ui/charts.test.tsx`

**Produces:** doc 2 §5.7. Data inputs are the same types the legacy charts take (`GaugeView` from `domain/pond`, and the series types the legacy `MiniChart`/`BarChart` take). `LineChart` takes `{ series: { ts: number; value: number }[]; band?: [number, number]; unit: string; label: string }`.

**Extra tests:**
- `'LineChart draws the normal band from chart-band'`
- `'every chart has an accessible summary (role=img + aria-label with latest value and unit)'`
- `'charts render an empty state, not a flat line, for no data'`

#### Task 9: Lists and cards

**Files:** `src/ui/{Card,PowerCard,List,Avatar,Widget,DataTable}.tsx`
- `List.tsx` exports `List`, `ListRow`, `KeyValueRow`, `OptionRow` and `SectionHeader`.
- `Widget.tsx` exports `Widget`, `Kpi` and `DeviceRow`.

Also `src/styles/f/list.css` · `src/ui/lists.test.tsx`.

**Produces:** doc 2 §6.1–§6.6.

**Extra tests:**
- `'Card with onOpen is one button and holds no other button'`: a dev-mode `console.error` fires when it holds one.
- `'ListRow with onClick is a button; without, a plain row'`
- `'DataTable rows move with ArrowUp/ArrowDown and open with Enter'`
- `'DataTable group headers are not focusable rows'`

#### Task 10: Overlays

**Files:** `src/ui/{Sheet,Dialog,Popover,Drawer,Inspector}.tsx` · `src/ui/useFocusTrap.ts` · `src/styles/f/overlay.css` · `src/ui/overlays.test.tsx`

**Produces:**
- doc 2 §8.1–§8.4.
- `useFocusTrap(ref: RefObject<HTMLElement>, active: boolean, onEscape: () => void): void`. It moves focus to the first focusable element on open, keeps Tab inside, and returns focus to the element that had it before.
- `Sheet` renders as a `Dialog` when `useLayout() !== 'phone'` (doc 3 §2).

**Extra tests**, run for each of Sheet, Dialog, Drawer and Popover:
- `'focus moves inside on open'`
- `'Tab from the last control goes to the first'`
- `'Esc closes'`
- `'focus returns to the opener'`
- `'role=dialog with a name'`
- `'the page behind cannot scroll while a Sheet or Dialog is open'`: `body` has `overflow:hidden`.

---

### Task 11: Shell parts and `AppShell`

**Files:**
- `src/ui/{AppBar,BottomNav,SaveBar,SideNav,TopBar,PageHeader,SettingsLayout}.tsx`
  - `SideNav.tsx` exports `SideNav`, `NavItem` and `SideRail`.
  - `SettingsLayout.tsx` exports `SettingsLayout`, `SettingsNav` and `SettingsCard`.
- `src/app/shells/AppShell.tsx`
- `src/app/shells/nav.ts`
- `src/styles/f/shell.css`
- `src/ui/shell.test.tsx`, `src/app/shells/AppShell.test.tsx`

**Interfaces:**
- Consumes: `useLayout`, `FRoot` (Task 4), `ToastHost` (Task 7), `Drawer` (Task 10).
- Produces:
  - doc 2 §7.1–§7.8 props.
  - `type NavTab = { to: string; label: string; icon: IconName; badge?: number; ownerOnly?: boolean }`
  - `CUSTOMER_TABS: NavTab[]` = บ่อ `/pond`, กราฟ `/graph`, แจ้งเตือน `/alerts`, ตั้งค่า `/settings`
  - `SHOP_TABS: NavTab[]` = บ่อ `/shop`, ลูกค้า `/shop/customers`, แจ้งเตือน `/shop/alerts`, ร้าน `/shop/settings` (doc 3 §4.3)
  - `AppShell({ kind, tabs, form = false, title, children }: { kind: 'customer' | 'shop'; tabs: NavTab[]; form?: boolean; title: string; children: ReactNode })`
    - phone: `AppBar` + content + (`form` ? nothing : `BottomNav`)
    - narrow: `SideRail` (72) + `TopBar`
    - desk: `SideNav` (244) + `TopBar` (60)
    - It is the one scroll area, and has a "ข้ามไปเนื้อหา" skip link as its first focusable element.

**Tests:**
- `'phone shows BottomNav with 4 tabs, desk shows SideNav, narrow shows SideRail'`
- `'form hides BottomNav on phone'`
- `'the active tab has aria-current=page'`
- `'skip link is the first Tab stop and moves focus to main'`
- `'SideRail items show their name on hover/focus (tooltip-bg)'`
- `'ownerOnly tab shows a lock for a technician and a toast on press, never navigates'`: doc 3 §3.1, toast "เฉพาะเจ้าของร้าน"

**Steps:** test → fail → implement → `npm test && npm run typecheck && npm run lint` → commit `feat(ui): shell parts and AppShell`.

---

### Task 12: Frames and the detail host

**Files:** `src/app/frames.tsx` · `src/app/frames.test.tsx`

**Interfaces:**
- Consumes: `AppShell`, `Drawer`, `Skeleton`, `Note`, `AlertStrip`, `SaveBar`, `SettingsLayout`, `useLayout`.
- Produces:
  - `type FrameState = 'loading' | 'loadError' | 'phoneOffline' | 'boardOffline' | 'ready'`
  - `PageFrame({ title, actions?, state = 'ready', onRetry?, children })`
  - `DetailFrame({ title, state = 'ready', onRetry?, children })`
  - `FormFrame({ title, state = 'ready', onRetry?, save: { onSave(): void; busy: boolean; error: string | null; label?: string }, children })`
  - `SettingsFrame({ title, nav: { to: string; label: string; icon: IconName }[], children })`
  - `DetailHost({ children })`, used by a parent screen whose child routes are details:
    - No child route matched: renders `children`.
    - Phone: renders only `<Outlet/>`.
    - Narrow and desk: renders `children` plus `<Drawer open onClose={() => navigate('..')}><Outlet/></Drawer>`.
    - It provides `InDrawerContext`, so a `DetailFrame` or `FormFrame` inside it drops the AppBar and BottomNav and puts its title in the Drawer header.
- How each `FrameState` shows (copy from doc 3 §3.1, verbatim):
  - `loading`: `Skeleton`
  - `loadError`: `Note level="bad"` "โหลดข้อมูลไม่สำเร็จ" + button "ลองใหม่" calling `onRetry`
  - `phoneOffline`: `AlertStrip off` "มือถือไม่มีอินเทอร์เน็ต · ค่าที่เห็นเป็นค่าล่าสุด · สั่งเครื่องไม่ได้ตอนนี้", or "เครื่องนี้ไม่มีอินเทอร์เน็ต" when not on the phone layout
  - `boardOffline`: content stays; the frame adds nothing (pages show their own reason under each button)

**Tests:**
- `'DetailHost on phone shows only the child'`
- `'DetailHost on desk shows parent and child in a Drawer; closing goes to the parent URL'`: memory router at `/p/1/child` → after close, location is `/p/1`.
- `'opening the child URL directly on desk shows the parent behind it'`: a deep link works.
- `'FormFrame on phone has a pinned SaveBar and no BottomNav'`
- `'FormFrame save.busy shows กำลังส่งไปที่บอร์ด… and blocks a second press'`
- `'loadError shows the retry button and calls onRetry'`
- `'phoneOffline wording differs on phone and desk'`

**Steps:** test → fail → implement → `npm test && npm run typecheck` → commit `feat(app): page frames and detail host`.

---

### Task 13: Form draft and the unsaved-changes guard

**Files:** `src/app/unsaved.tsx` · `src/app/unsaved.test.tsx`

**Interfaces:**
- Consumes: `Dialog` (Task 10). Router `useBlocker` (Task 1).
- Produces:
  - `useFormDraft<T>(saved: T | null, same?: (a: T, b: T) => boolean): { draft: T | null; set(patch: Partial<T>): void; dirty: boolean; reset(): void; savedChanged: boolean }`
    - While `dirty`, a new `saved` does not replace the draft; it sets `savedChanged` so the page can show "ค่าบนบอร์ดเพิ่งเปลี่ยน".
    - While not `dirty`, `draft` follows `saved`.
  - `useUnsavedGuard(dirty: boolean, save: () => Promise<{ ok: boolean }>): ReactNode`
    - Returns the Dialog element for the page to render.
    - Blocks in-app navigation with `useBlocker(dirty)`.
    - Adds a `beforeunload` handler while dirty.
    - Dialog copy (doc 3 §3.3): buttons "บันทึก" / "ทิ้งที่แก้" / "แก้ต่อ".
    - บันทึก runs `save()`: on `ok` it proceeds with the blocked navigation; on failure it stays, and the error shows in the SaveBar.

**Tests:**
- `'clean form leaves without asking'`
- `'dirty form asks on link click'`
- `'แก้ต่อ stays and keeps the draft'`
- `'ทิ้งที่แก้ leaves'`
- `'บันทึก saves then leaves; a failed save stays with the draft'`
- `'Back (navigate(-1)) is blocked the same way'`
- `'beforeunload is set only while dirty'`
- `'a board value that changes during editing keeps the draft and sets savedChanged'`

**Steps:** test → fail → implement → `npm test` → commit `feat(app): form draft and unsaved-changes guard`.

---

### Task 14: The `/_ui` page

**Files:**
- `src/app/devUi.tsx`
- `src/app/devUi.sections.tsx`
- Modify `src/app/routes.tsx`: add `/_ui` as a `lazy` route, outside `RequireSession`, only when `import.meta.env.DEV`
- Modify `src/pwa.test.ts`

**Interfaces:**
- Consumes: every part from Tasks 5–13.
- Produces: `/_ui`.
  - It is wrapped in its own `FRoot`, not in `.ph`.
  - Its sections follow the F-System board's order and headings.
  - Every part appears in every state in doc 2 §2.4 that applies to it.
  - The toolbar has สว่าง/มืด, ตัวหนังสือใหญ่ (sets the same root font-size as `TEXT_SCALE.large`), ปิดภาพขยับ, and a phone/desk toggle. The toggle wraps the gallery in a 390px- or 1440px-wide frame with `.fd` set by the toggle instead of by the viewport. That means `FRoot` takes an optional `forceLayout?: Layout` prop, which also feeds a `LayoutContext` that `useLayout()` reads first.

**Tests:**
- `devUi.test.tsx`, `'every exported ui part appears on /_ui'`: list the `export function` names under `src/ui/` (excluding `legacy/` and hooks) and assert each name appears in `devUi.sections.tsx`.
- `pwa.test.ts`, `'/_ui is not in a production build'`: assert `routes.tsx` adds `/_ui` only behind `import.meta.env.DEV`. A text check of the source is enough.

**Steps:** test → fail → implement → `npm test && npm run typecheck`. Then open `npm run dev`, visit `/_ui`, and compare it against `design/canvas/project/F-System.dc.html` box by box in light and dark. Fix any mismatch in the part or its CSS. Commit `feat(app): /_ui part gallery`.

---

### Task 15: Browser checks for `/_ui` and the fence

**Files:**
- `frontend-app/e2e/ui-gallery.spec.ts`
- `frontend-app/e2e/__screenshots__/` (written only after the user approves the look)

**Tests:**
- `'F parts are not touched by the old CSS'`:
  - Open `/_ui`, take an F `Note` and an F `Segmented`.
  - Assert their `getComputedStyle` background, border, padding and font-family match what the F CSS sets. Token values are read from `getComputedStyle(fRoot).getPropertyValue('--…')`.
  - Font-family must be IBM Plex Sans Thai, not Anuphan.
- `'no text on /_ui is smaller than 12px'`: walk text nodes, read the computed `font-size`, and check it is ≥ 12, at both 390 and 1440 widths.
- `'every button and link on /_ui at 390 is at least 44x44'` (skip elements inside `.fd`)
- `'no horizontal scroll at 390, 768, 1024, 1440'`
- `'screenshots'`: `toHaveScreenshot` of `/_ui` at 390 and 1440, light and dark.
  - The first run writes candidates with `--update-snapshots`.
  - **Hand the four images to the user and wait for their OK before committing them.**

**Steps:**
1. Write the spec, then run `npm run e2e -- ui-gallery.spec.ts`. Expected: everything passes except screenshots, which have no baseline.
2. Run `npx playwright test ui-gallery.spec.ts --update-snapshots`, then show the images to the user.
3. After the user approves, commit `test(e2e): /_ui gallery checks and approved screenshots`.

---

### Task 16: Architecture rules and phase wrap-up

**Files:** `frontend-app/src/arch.test.ts` · `docs/superpowers/specs/2026-12-10-f-design-system.md` (one-line fix)

**New tests** (doc 5 §2):
- `'only tb/ and notify/client.ts call fetch or open a WebSocket'`: replaces the old test, adding `notify/client.ts` to the allow list.
- `'ui/ imports no data layer'`: no file under `src/ui/` (outside `legacy/`) imports from `@/tb`, `@/pond`, `@/alerts`, `@/settings`, `@/shop` or `@/notify`. `@/settings/useDisplay` is allowed (doc 2 §12).
- `'ui/ uses no Tailwind colour classes'`: no `className` in `src/ui/*.tsx` (outside `legacy/`) matches `/\b(bg|text|border|ring|fill|stroke)-(?!\[)(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b/`.
- `'only notify/client.ts names the /notify path'`
- `'no duo icon with tone off'`: no `style="duo"` together with `tone="off"` in `src/ui` or `src/screens`.

**Spec fix:** doc 1 §13 "ที่เก็บ" still says display settings are kept on the device. Change it to: "บันทึกในบัญชี (ThingsBoard user settings) พร้อมสำเนาในเครื่อง ตามที่ `useDisplay` ทำอยู่".

**Steps:**
1. Add the tests and run `npm test -- src/arch.test.ts`. Expected: PASS, since earlier tasks kept to the rules. Fix any offender in the offending file.
2. Run the whole suite: `npm test && npm run typecheck && npm run lint && npm run build && npm run e2e`. Expected: all pass, and the build output has no `_ui` chunk (`grep -r "devUi" dist/assets` finds nothing).
3. Commit `test(app): F architecture rules; docs: display storage line`.
4. Report to the user:
   - the `/_ui` comparison result
   - what is ready for phase 1
   - anything that differs from the docs

---

## Done when

- `/_ui` matches the F-System board box by box, in light and dark, phone and desk. **The user checks this.**
- Every old screen, test and e2e spec works as before.
- All checks in Tasks 15–16 pass.
