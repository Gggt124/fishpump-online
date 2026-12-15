# Phase 6 Implementation Plan — Legacy Cleanup, Bundle Budget & Release Readiness

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove all obsolete legacy screens/components/styles, isolate the preserved Login screen from legacy modules, bring the customer entry JS bundle under `250 KB` gzip (`npm run size`), add 60s background WebSocket auto-close, fix remaining UI/test/deploy defects, and verify with full automated tests + Canvas Look Check.

**Architecture:** Extract `.lg`-scoped login styles into `src/styles/login.css` and a local `LoginIcon.tsx` component so the Koi/Gold login screens work standalone without `.ph` or `ui/legacy`. Replace `app/theme.tsx` (`<OldLook>`) with an F-native `AppStatus` wrapper using `<FRoot>`, delete `screens/legacy/`, `ui/legacy/`, and `styles/legacy/`, replace the single `motion` import in `Ticker.tsx` with a tiny `requestAnimationFrame` tween, and lazy-split non-initial routes in `routes.tsx` so the customer initial chunk stays safely below `250 KB` gzip.

**Tech Stack:** React 19, TypeScript, Vite 7 + PWA Workbox, Vitest, Playwright, Nginx, Node ESM (`scripts/size.mjs`).

**Constraints:**
- Work strictly on local git branch `feature/frontend-app-3a`. **Do NOT push, merge to `main`, open PRs, or deploy to `192.168.1.51`.**
- Run `npm`, `npx`, `node`, `vitest`, `playwright`, and `git commit` with `BypassSandbox: true` on Windows PowerShell.

---

## File Map

| Action | File | Responsibility |
| :--- | :--- | :--- |
| Modify | `frontend-app/src/styles/f/chart.css` | Make `.f .lc .lc-more` button `>= 44px` tap target height (`ui-gallery.spec.ts:87`) |
| Modify | `frontend-app/e2e/mock-tb/server.test.mjs` | Align `userSettings` test with seeded `customer@e2e.test` `onboarded_at` vs un-onboarded `newcustomer@e2e.test` |
| Modify | `frontend-app/src/pwa.ts` | Add `/^\/notify/` to `navigateFallbackDenylist` |
| Modify | `frontend-app/deploy/nginx.conf` | Add Docker DNS resolver + `location /notify/` proxy stripping `/notify/` prefix cleanly |
| Modify | `frontend-app/src/tb/live.ts` | Close active WebSocket after 60s when document is hidden, reconnect on visible |
| Modify | `frontend-app/src/tb/live.test.ts` | Unit tests for background 60s WebSocket close & visibility reconnect |
| Create | `frontend-app/src/screens/login/LoginIcon.tsx` | Inline SVG icon set (`calert`, `x`, `eye`, `chevl`, `mail`, `loader`) for `.lg` screens |
| Create | `frontend-app/src/styles/login.css` | Standalone `.lg`-scoped stylesheet extracted from `styles/legacy/{fp,app}.css` |
| Modify | `frontend-app/src/screens/login/fields.tsx` | Switch `@/ui/legacy/Icon` -> `./LoginIcon` |
| Modify | `frontend-app/src/screens/login/LoginScreen.tsx` | Switch `@/ui/legacy/Icon` -> `./LoginIcon` |
| Modify | `frontend-app/src/screens/login/SetPasswordScreen.tsx` | Switch `@/ui/legacy/Icon` -> `./LoginIcon` |
| Create | `frontend-app/src/app/AppStatus.tsx` | F-native `Splash` & `LoadError` components rendered inside `<FRoot>` |
| Modify | `frontend-app/src/app/shells/CustomerF.tsx` | Import `useResolvedTheme` from `@/app/resolvedTheme` instead of `@/app/theme` |
| Modify | `frontend-app/src/index.css` | Remove `./styles/legacy/*` imports and import `./styles/login.css` before `./styles/f/tokens.css` |
| Delete | `frontend-app/src/screens/legacy/**` | Remove dead legacy pond screens |
| Delete | `frontend-app/src/ui/legacy/**` | Remove obsolete legacy UI components & tests |
| Delete | `frontend-app/src/styles/legacy/**` | Remove obsolete `.ph` / `.shop` legacy CSS, tokens, and fence test |
| Delete | `frontend-app/src/app/theme.tsx` | Remove legacy `.ph` `ThemeProvider`, `Splash`, `LoadError` |
| Modify | `frontend-app/src/arch.test.ts` | Enforce zero legacy imports across all of `src/` |
| Modify | `frontend-app/src/styles/contrast.test.ts` | Replace `./legacy/tokens` with contrast unit tests + active Login/F pairs |
| Modify | `frontend-app/src/styles/textScale.test.ts` | Check `src/styles/login.css`, `src/styles/f/*.css`, and `src/index.css` |
| Modify | `frontend-app/src/styles/css.test.ts` | Drop deleted legacy `.ph`/`shop.css` assertions; verify `.lg .lc input` stretch on `login.css` |
| Modify | `frontend-app/src/ui/Phrases.test.tsx` | Remove deleted `src/styles/legacy/fp.css` check; keep F phrase checks |
| Modify | `frontend-app/src/ui/Ticker.tsx` | Replace `motion` `animate` with dependency-free `requestAnimationFrame` cubic ease-out tween |
| Modify | `frontend-app/src/app/routes.tsx` | Drop `<OldLook>`, use `AppStatus`, lazy-load non-initial routes cleanly |
| Create | `frontend-app/scripts/size.mjs` | Report gzip entry JS + CSS sizes in `dist/` and fail above `250 KB` gzip |
| Modify | `frontend-app/package.json` | Add `"size": "node scripts/size.mjs"` script |

---

### Task 1: Fix remaining UI, Mock-TB, PWA, and Nginx defects

**Files:**
- Modify: `frontend-app/src/styles/f/chart.css`
- Modify: `frontend-app/e2e/mock-tb/server.test.mjs`
- Modify: `frontend-app/src/pwa.ts`
- Modify: `frontend-app/deploy/nginx.conf`

- [ ] **Step 1: Increase `.f .lc .lc-more` button tap height to `>= 44px`**

In `frontend-app/src/styles/f/chart.css`, replace:
```css
.f .lc .lc-more {
  margin-top: .5rem;
  padding: .375rem .75rem;
  border: 1px solid var(--line);
  border-radius: var(--r-xs);
  background: var(--surface);
  color: var(--primary-ink);
  font: inherit;
  font-size: var(--fs-small);
  font-weight: 500;
  cursor: pointer;
}
```
with:
```css
.f .lc .lc-more {
  margin-top: .5rem;
  min-height: 2.75rem;
  padding: .5rem .875rem;
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--line);
  border-radius: var(--r-xs);
  background: var(--surface);
  color: var(--primary-ink);
  font: inherit;
  font-size: var(--fs-small);
  font-weight: 500;
  cursor: pointer;
}
```

- [ ] **Step 2: Run the failing `ui-gallery.spec.ts` check to verify the 44px fix**

Run: `Set-Location frontend-app; npx playwright test e2e/ui-gallery.spec.ts`
Expected: `ui-gallery.spec.ts` passes cleanly with zero `< 44px` interactive control errors (note `.lc-more` now >= `44px`).

- [ ] **Step 3: Fix `userSettings` isolation assertion in `frontend-app/e2e/mock-tb/server.test.mjs`**

Read lines 352-362 of `frontend-app/e2e/mock-tb/server.test.mjs`. Note `e2e/mock-tb/server.mjs` seeds `customer@e2e.test` with `{ fishpump: { onboarded_at: 1_760_000_000_000 } }`, while `newcustomer@e2e.test` starts empty `{}`. Update lines 353-361 to verify both isolated state and that owner updates never leak to `newcustomer@e2e.test` or alter `customer@e2e.test`'s seeded settings:
```js
  it('user settings are kept per user and a PUT merges into them', async () => {
    const owner = await ownerToken()
    const { token: cust } = await (await login('customer@e2e.test', 'e2e-customer-pass')).json()
    const { token: newCust } = await (await login('newcustomer@e2e.test', 'e2e-customer-pass')).json()
    assert.deepEqual(await (await call('/api/user/settings', { jwt: owner })).json(), {})
    assert.deepEqual(await (await call('/api/user/settings', { jwt: newCust })).json(), {})
    await call('/api/user/settings', { method: 'PUT', jwt: owner, body: { fishpump: { theme: 'dark' } } })
    await call('/api/user/settings', { method: 'PUT', jwt: owner, body: { other: 1 } })
    assert.deepEqual(await (await call('/api/user/settings', { jwt: owner })).json(), { fishpump: { theme: 'dark' }, other: 1 })
    assert.deepEqual(await (await call('/api/user/settings', { jwt: newCust })).json(), {})
    assert.deepEqual(await (await call('/api/user/settings', { jwt: cust })).json(), { fishpump: { onboarded_at: 1_760_000_000_000 } })
  })
```

- [ ] **Step 4: Run `node e2e/mock-tb/server.test.mjs` and verify it passes**

Run: `Set-Location frontend-app; node e2e/mock-tb/server.test.mjs`
Expected: All `mock-tb` tests PASS including `user settings are kept per user and a PUT merges into them`.

- [ ] **Step 5: Update `src/pwa.ts` and `deploy/nginx.conf` for `/notify/`**

In `frontend-app/src/pwa.ts`, update `navigateFallbackDenylist`:
```ts
      navigateFallbackDenylist: [/^\/api/, /^\/notify/],
```

Read `frontend-app/deploy/nginx.conf` completely first, then add Docker DNS resolver (`resolver 127.0.0.11 valid=30s;`) and a `location /notify/` block before `location /assets/` that rewrites `^/notify/(.*)$` to `/$1` (matching Vite's `vite.config.ts`) and proxies dynamically using `set $notify_upstream fp-notify:8787; proxy_pass http://$notify_upstream;` with `Host`, `X-Real-IP`, and `X-Forwarded-For` headers so Nginx boots cleanly even when `fp-notify` is not yet on `tb_network`:
```nginx
    resolver 127.0.0.11 valid=30s;

    location /notify/ {
        set $notify_upstream fp-notify:8787;
        rewrite ^/notify/(.*)$ /$1 break;
        proxy_pass http://$notify_upstream;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
```

- [ ] **Step 6: Commit Task 1**

Run: `git add frontend-app/src/styles/f/chart.css frontend-app/e2e/mock-tb/server.test.mjs frontend-app/src/pwa.ts frontend-app/deploy/nginx.conf; git commit -m "fix: enlarge lc-more tap target, align mock-tb settings test, and wire /notify proxy"`

---

### Task 2: Background WebSocket 60s Disconnect (`tb/live.ts`)

**Files:**
- Modify: `frontend-app/src/tb/live.ts`
- Modify: `frontend-app/src/tb/live.test.ts`

- [ ] **Step 1: Write failing tests in `frontend-app/src/tb/live.test.ts`**

Read the end of `frontend-app/src/tb/live.test.ts` (lines 101-195), then add fake-timer unit tests covering:
1. Staying hidden `< 60_000 ms` and becoming visible again keeps the socket open without closing/reconnecting.
2. Staying hidden for `60_000 ms` closes the WebSocket, pauses reconnect timers while hidden, and does not emit reconnect attempts until visible.
3. Becoming visible after a background close reconnects immediately (resetting backoff) and unsubscribing removes the visibility listener and cancels background timer cleanly.

Use an optional injected `visibility` dep on `LiveDeps`:
```ts
export interface VisibilitySource {
  hidden: () => boolean
  subscribe: (onChange: () => void) => () => void
}
```
When `deps.visibility` is omitted in browser runtime, `subscribeDevice` falls back cleanly to `typeof document !== 'undefined'` (`document.visibilityState === 'hidden'` + `'visibilitychange'` event listener).

- [ ] **Step 2: Run `npx vitest run src/tb/live.test.ts` and verify new tests FAIL cleanly**

Run: `Set-Location frontend-app; npx vitest run src/tb/live.test.ts`
Expected: Existing tests pass, new background-disconnect tests fail.

- [ ] **Step 3: Implement background 60s close & visibility reconnect in `frontend-app/src/tb/live.ts`**

Update `subscribeDevice` in `frontend-app/src/tb/live.ts`:
- Add `BG_CLOSE_MS = 60_000`.
- Resolve `visibility` from `deps.visibility ?? defaultVisibility()`.
- When `hidden()` transitions to `true`: start `bgTimer = setTimeout(..., BG_CLOSE_MS)`. When `bgTimer` fires (and `!stopped && visibility.hidden()`), set `pausedInBg = true`, cancel any pending `timer` (reconnect backoff), null out `ws` cleanly and call `sock?.close()` so `onclose` updates `setLink(false)` and does NOT schedule reconnect while `pausedInBg` is true.
- Also in `scheduleReconnect`: if `pausedInBg` or `visibility?.hidden()` (once paused), skip scheduling reconnect until visible returns.
- When `hidden()` transitions to `false`: clear `bgTimer`. If `pausedInBg` is true (`ws === null`), set `pausedInBg = false`, `attempt = 0`, cancel any pending reconnect timer, and call `void connect()` immediately.
- In the returned cleanup `() => { ... }`: set `stopped = true`, clear `timer` and `bgTimer`, call `stopVis()`, and close `ws`.

- [ ] **Step 4: Run `npx vitest run src/tb/live.test.ts` and verify all tests PASS**

Run: `Set-Location frontend-app; npx vitest run src/tb/live.test.ts`
Expected: All tests in `src/tb/live.test.ts` pass.

- [ ] **Step 5: Commit Task 2**

Run: `git add frontend-app/src/tb/live.ts frontend-app/src/tb/live.test.ts; git commit -m "feat(tb): close device websocket after 60s in background and reconnect on resume"`

---

### Task 3: Isolate Preserved Login Screen from `ui/legacy` and `styles/legacy`

**Files:**
- Create: `frontend-app/src/screens/login/LoginIcon.tsx`
- Create: `frontend-app/src/styles/login.css`
- Modify: `frontend-app/src/screens/login/fields.tsx`
- Modify: `frontend-app/src/screens/login/LoginScreen.tsx`
- Modify: `frontend-app/src/screens/login/SetPasswordScreen.tsx`

- [ ] **Step 1: Create `frontend-app/src/screens/login/LoginIcon.tsx`**

Create a lightweight component preserving the exact SVG geometries used in `.lg` screens (`calert`, `x`, `eye`, `chevl`, `mail`, `loader`) matching `@/ui/legacy/Icon`'s API cleanly (sizes `18 | 20 | 22 | 24 | 26 | 30 | 32 | 40` with `aria-hidden="true"`):
```tsx
type LoginIconName = 'calert' | 'x' | 'eye' | 'chevl' | 'mail' | 'loader'

const PATHS: Record<LoginIconName, string> = {
  calert: "<circle cx='12' cy='12' r='10'/><path d='M12 8v4'/><path d='M12 16h.01'/>",
  x: "<path d='M18 6 6 18M6 6l12 12'/>",
  eye: "<path d='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z'/><circle cx='12' cy='12' r='3'/>",
  chevl: "<path d='m15 18-6-6 6-6'/>",
  mail: "<rect x='2' y='4' width='20' height='16' rx='2'/><path d='m22 7-10 6L2 7'/>",
  loader: "<path d='M21 12a9 9 0 1 1-6.22-8.56'/>",
}

const DATA_URL = (name: LoginIconName, strokeWidth: number) =>
  `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='${strokeWidth}' stroke-linecap='round' stroke-linejoin='round'>${PATHS[name]}</svg>")`

export function LoginIcon({ name, size = 24 }: { name: LoginIconName; size?: 18 | 20 | 22 | 24 | 26 | 30 | 32 | 40 }) {
  const sw = name === 'chevl' || name === 'loader' ? 2.4 : name === 'x' ? 2.2 : 2
  return (
    <span
      className={`i${size === 24 ? '' : ` s${size}`}${name === 'loader' ? ' i-loader' : ''}`}
      style={{ '--m': DATA_URL(name, sw) } as React.CSSProperties}
      aria-hidden="true"
    />
  )
}
```
(Note: keeping the exact CSS mask pattern under `.lg .i` avoids SVG inline markup bloat while guaranteeing identical pixel rendering and `currentColor` tinting inside `.lg`.)

- [ ] **Step 2: Create `frontend-app/src/styles/login.css`**

Extract **only** the rules needed by `LoginScreen`, `SetPasswordScreen`, and `fields.tsx`, nested strictly inside `.lg { ... }` plus the keyframes `@keyframes rise`, `@keyframes bloom`, and `@keyframes spin` (also verify zero bare un-scoped selectors so nothing ever leaks to `.f`):
- Reset & base inside `.lg`: `.lg *, .lg *::before, .lg *::after`? Specifically `&.lg *, &.lg { box-sizing: border-box }`, `&.lg button`, `&.lg h1, &.lg h2, &.lg p { margin: 0 }`, `&.lg :focus-visible`, `.sr-only`, `.pw`, `.pw .still, .pw canvas`
- `.i`, `.s18/.s20/.s22/.s26/.s30/.s32/.s40`, `.i-loader` (or `.lg .ck .now .m .i-loader`)
- `.shade`, `.dim`, `.brand`, `.brand.sm`, `.mark`, `.mark .ch`, `.rule`, `.gbtn`, `.gbtn.wait`, `.welcome`, `.welcome .credit`, `.glass`, `.handle`, `.shh`, `.rnd`, `.lf`, `.lf.dis`, `.lc`, `.lc .ph-t`, `.lc .v`, `.lc.err`, `.lc input`, `.lerr`, `.reveal`, `.glink`, `.glink[disabled]`, `.lbanner`, `.mist`, `.circ`, `.c72`, `.mailc`, `.bloom`, `.ck`, `@media (prefers-reduced-motion: reduce)` for `.lg`
- Note: `.bloom` currently uses `#e6c98a`, `#c9a45c`, and the background color `#edf1f0` (or `var(--lg-bloom-bg, #edf1f0)`) so it doesn't depend on legacy `@theme --color-bg` once `styles/legacy/tokens.css` is deleted! Also verify all CSS sizes in `login.css` avoid `font-size` in `px` (use `rem`) and use `min-height` on interactive controls so `textScale.test.ts` stays satisfied.

- [ ] **Step 3: Switch `fields.tsx`, `LoginScreen.tsx`, and `SetPasswordScreen.tsx` to `./LoginIcon`**

Replace `import { Icon } from '@/ui/legacy/Icon'` with `import { LoginIcon as Icon } from './LoginIcon'` in all three files under `frontend-app/src/screens/login/`.
Also check JSX of `LoginScreen.tsx` and `SetPasswordScreen.tsx` to confirm `.lg` wraps the root element of both routes (and check `.bloom` in `LoginScreen.tsx` is rendered inside `.lg`).

- [ ] **Step 4: Run vitest on login tests (`SetPasswordScreen.test.tsx`, `LoginScreen.test.tsx` if present)**

Run: `Set-Location frontend-app; npx vitest run src/screens/login`
Expected: Login screen unit tests pass cleanly.

- [ ] **Step 5: Commit Task 3**

Run: `git add frontend-app/src/screens/login frontend-app/src/styles/login.css; git commit -m "refactor(login): decouple login screens from ui/legacy and extract styles/login.css"`

---

### Task 4: Remove Legacy Directories, Retire `<OldLook>` / `app/theme.tsx`, Update Style & Architecture Tests

**Files:**
- Create: `frontend-app/src/app/AppStatus.tsx`
- Modify: `frontend-app/src/app/shells/CustomerF.tsx`
- Modify: `frontend-app/src/index.css`
- Modify: `frontend-app/src/app/routes.tsx`
- Delete: `frontend-app/src/screens/legacy/**`, `frontend-app/src/ui/legacy/**`, `frontend-app/src/styles/legacy/**`, `frontend-app/src/app/theme.tsx`
- Modify: `frontend-app/src/arch.test.ts`, `frontend-app/src/styles/contrast.test.ts`, `frontend-app/src/styles/textScale.test.ts`, `frontend-app/src/styles/css.test.ts`, `frontend-app/src/ui/Phrases.test.tsx`

- [ ] **Step 1: Create `frontend-app/src/app/AppStatus.tsx`**

Create F-native `Splash` and `LoadError` wrapped in `<FRoot>` so `RequireSession`, `LoginRoute`, `ActivateRoute`, and route `<Suspense>` fallbacks never touch legacy CSS:
```tsx
import { FRoot } from '@/app/FRoot'
import { useResolvedTheme } from '@/app/resolvedTheme'
import { useDisplay, type ThemeChoice } from '@/settings/display'
import { Empty, Spinner } from '@/ui/Feedback'

export function AppStatus({ theme, children }: { theme?: ThemeChoice; children: React.ReactNode }) {
  const { display } = useDisplay()
  const resolved = useResolvedTheme(theme ?? display.theme)
  return (
    <FRoot theme={resolved} motion={display.motion}>
      <div className="f-app-status">{children}</div>
    </FRoot>
  )
}

export function Splash({ theme }: { theme?: ThemeChoice }) {
  return (
    <AppStatus theme={theme}>
      <div className="empty" role="status">
        <Spinner size={22} />
        <b>กำลังโหลด…</b>
      </div>
    </AppStatus>
  )
}

export function LoadError({ title, onRetry, theme }: { title: string; onRetry: () => void; theme?: ThemeChoice }) {
  return (
    <AppStatus theme={theme}>
      <Empty
        icon="wifiOff"
        tone="off"
        title={title}
        detail="ตรวจอินเทอร์เน็ตของมือถือ แล้วลองอีกครั้ง ถ้ายังไม่ได้ ระบบอาจกำลังปรับปรุงอยู่"
        action={{ label: 'ลองอีกครั้ง', onClick: onRetry }}
      />
    </AppStatus>
  )
}
```
Check `IconName` in `src/ui/Icon.tsx` (`wifiOff` or `warn` — use exact union member verified in `Icon.tsx`) and ensure `src/styles/f/status.css` / `base.css` centers `.f-app-status` to fill `min-height: 100dvh; display: flex; align-items: center; justify-content: center; background: var(--page);`.

- [ ] **Step 2: Update `CustomerF.tsx`, `routes.tsx`, and `index.css`**

1. In `frontend-app/src/app/shells/CustomerF.tsx`, replace `import { useResolvedTheme } from '@/app/theme'` with `import { useResolvedTheme } from '@/app/resolvedTheme'`.
2. In `frontend-app/src/app/routes.tsx`:
   - Remove `import { LoadError, Splash, ThemeProvider } from '@/app/theme'`.
   - Import `{ LoadError, Splash } from '@/app/AppStatus'`.
   - Replace every `<ThemeProvider theme={...}><Splash /></ThemeProvider>` and `<ThemeProvider theme={...}><LoadError ... /></ThemeProvider>` with `<Splash theme={...} />` / `<LoadError theme={...} ... />`.
   - Remove `function OldLook` and unwrap `<Route path="/">` and old `/settings/*` `<Navigate>` redirects from `<OldLook>`.
   - Move `LoginRoute` and `ActivateRoute` outside `<OldLook>` (already render `.lg` directly).
3. In `frontend-app/src/index.css`, remove the 4 `@import "./styles/legacy/*.css";` lines and import `@import "./styles/login.css";` before `@import "./styles/f/tokens.css";`.

- [ ] **Step 3: Delete legacy directories & `src/app/theme.tsx`**

Delete:
- `frontend-app/src/screens/legacy/`
- `frontend-app/src/ui/legacy/`
- `frontend-app/src/styles/legacy/`
- `frontend-app/src/app/theme.tsx`

- [ ] **Step 4: Update architecture & style tests**

1. `frontend-app/src/arch.test.ts`: Update `'F screens import no old look'` so **every** file in `app` (`src/**/*.ts,tsx`) has zero imports matching `/^@\/(ui\/legacy|screens\/legacy|styles\/legacy)(\/|$)|^@\/app\/theme$/`, and verify `styles/legacy` / `ui/legacy` no longer exist.
2. `frontend-app/src/styles/contrast.test.ts`: Remove `import { ... } from './legacy/tokens'`; keep `contrast()` unit assertions and test high-contrast pairs in `login.css` (e.g., `#f1ebdd` / `#b3c6c0` / `#f39a8a` on `#04100e` & glass `#071412`, `#13201d` on `#c9a45c` CTA). (`fTokens.test.ts` already tests all `F_TOKENS` light/dark pairs.)
3. `frontend-app/src/styles/textScale.test.ts`: Replace `['src/styles/legacy/fp.css', 'src/styles/legacy/app.css', 'src/index.css']` with active stylesheets (`src/styles/login.css`, all files in `src/styles/f/`, `src/index.css`) and update holders/grid assertions to check active `.lg` and `.f` selectors rather than deleted `.fp.css` selectors.
4. `frontend-app/src/styles/css.test.ts`: Remove legacy `fp.css`/`app.css`/`shop.css`/`ui/legacy/` rules; keep `.lg` CSS safety checks (`src/styles/login.css`: `.lc input` `align-self: stretch`, `.mark` clamped font size) + verify zero un-scoped rules leak out of `login.css`.
5. `frontend-app/src/ui/Phrases.test.tsx`: Remove lines 51-55 testing deleted `src/styles/legacy/fp.css`; keep lines 57-89 verifying `styles/f/base.css` and `styles/f/status.css`.

- [ ] **Step 5: Run full Vitest suite (`npm run test`), `npm run typecheck`, `npm run lint`**

Run: `Set-Location frontend-app; npm run typecheck; npm run lint; npm run test`
Expected: Zero TypeScript errors, zero ESLint errors, 100% Vitest pass.

- [ ] **Step 6: Commit Task 4**

Run: `git add -A frontend-app/src; git commit -m "refactor: remove legacy UI, styles, theme wrapper, and migrate tests"`

---

### Task 5: Bundle Size Budget `< 250 KB` Gzip & Code Splitting

**Files:**
- Modify: `frontend-app/src/ui/Ticker.tsx`
- Modify: `frontend-app/src/app/routes.tsx`
- Create: `frontend-app/scripts/size.mjs`
- Modify: `frontend-app/package.json`

- [ ] **Step 1: Replace `motion` in `frontend-app/src/ui/Ticker.tsx` with `requestAnimationFrame` tween**

Read `frontend-app/src/ui/Ticker.tsx`, then replace `import { animate } from 'motion'` with a dependency-free `requestAnimationFrame` cubic ease-out tween (`450 ms`):
- Reads `--m` / `prefers-reduced-motion` (`getComputedStyle(el).getPropertyValue('--m').trim() === '0'` or `window.matchMedia('(prefers-reduced-motion: reduce)').matches`) so `?motion=off` (`devUi.test.tsx`) immediately sets the target value with zero animation frames!
- When `motion` is enabled and `from !== undefined && from !== value`, start at `from`, schedule `requestAnimationFrame` over `450 ms` with `1 - (1 - t) ** 3`, format `decimals`, and finish at `value`; cancel animation frame cleanly on cleanup.

Run: `Set-Location frontend-app; npx vitest run src/app/devUi.test.tsx`
Expected: `motion on` and `motion off` Ticker tests PASS.

- [ ] **Step 2: Lazy-load non-initial routes in `frontend-app/src/app/routes.tsx`**

Convert eager non-pond routes to `lazy(() => ...)` (with a clean `Suspense` fallback `<Splash />` / section fallback) while keeping `PondScreen` fast on `/` / `/pond`:
- `LoginScreen`, `SetPasswordScreen`, `StartScreen`
- `GraphScreen` (matching already lazy `GraphFullScreen`)
- `AlertsScreen`, `RuleEditScreen`, `AlertDetailScreen`, `TelegramLinkScreen`
- `SettingsShell` + all 11 settings screens (`SettingsHubScreen`, `SettingPumpScreen`, `SettingCoolScreen`, `SettingFilterScreen`, `SettingGuardScreen`, `SettingAlertsScreen`, `SettingTelegramScreen`, `SettingTariffScreen`, `SettingWifiScreen`, `SettingThemeScreen`, `SettingPasswordScreen`)
- `DevUi` (heavy component gallery + `devUi.sections.tsx`)
- `NotFound`

- [ ] **Step 3: Create `frontend-app/scripts/size.mjs` and add `"size"` script to `frontend-app/package.json`**

Create `frontend-app/scripts/size.mjs`:
- Parse `dist/index.html` for the entry `<script type="module" src="...">`, `<link rel="modulepreload" href="...">`, and `<link rel="stylesheet" href="...">` assets.
- Compute `zlib.gzipSync(buf).length` for each entry asset, print a readable breakdown table (`KB` gzip and raw `KB`), sum the **customer entry JS** (and CSS), and enforce `< 250 * 1024` bytes (`250 KB` gzip) on the entry JS bundle (exit `1` if over budget).
- Add `"size": "node scripts/size.mjs"` to `frontend-app/package.json` `"scripts"`.

- [ ] **Step 4: Build & check bundle size (`npm run build; npm run size`)**

Run: `Set-Location frontend-app; npm run build; npm run size`
Expected: `npm run size` passes with entry JS well below `250 KB` gzip (and prints clean breakdown).

- [ ] **Step 5: Commit Task 5**

Run: `git add frontend-app/src/ui/Ticker.tsx frontend-app/src/app/routes.tsx frontend-app/scripts/size.mjs frontend-app/package.json; git commit -m "perf: remove motion from Ticker, lazy-split routes, and enforce 250KB gzip budget"`

---

### Task 6: Final Verification & Mandatory Canvas Look Check

**Files:**
- Possibly tweak visual spacing/CSS if Canvas Look Check reveals any regression
- Modify (if needed): `docs/backlog/after-frontend.md`

- [ ] **Step 1: Run full automated verification suite**

Run:
1. `Set-Location frontend-app; npm run typecheck`
2. `Set-Location frontend-app; npm run lint`
3. `Set-Location frontend-app; npm run test`
4. `Set-Location frontend-app; npm run build`
5. `Set-Location frontend-app; npm run size`
6. `Set-Location frontend-app; node e2e/mock-tb/server.test.mjs`
7. `Set-Location frontend-app; npm run e2e`

Expected: Every check passes with **0 failures and 0 skipped tests**.

- [ ] **Step 2: Run Mandatory Canvas Look Check (`AGENTS.md`)**

Capture Canvas boards (`design/canvas/project/F-CustPhone.dc.html`, `F-CustDesk.dc.html`, `F-ShopPhone.dc.html`, `F-ShopDesk.dc.html` via `design/canvas/shoot.mjs`) and live app screenshots (`390x844` phone & `1440x900` desk, light & dark) covering:
- `/login` (verify preserved Koi/Gold look intact in `390x844` & `1440x900`)
- `/pond` (customer phone & desk, light & dark)
- `/graph` (including expanded `"ดูทั้งหมด"` `.lc-more` button `>= 44px` visual balance)
- `/alerts`, `/settings`, `/shop`

Read the screenshots directly using `read_file`, verify visual alignment, fix any layout/style regressions if found, and re-run full verification after any edit.

- [ ] **Step 3: Review & update `docs/backlog/after-frontend.md` if needed, verify clean working tree, and summarize in Thai**

Confirm no temporary artifacts/screenshots are left staged in repo root or `frontend-app/`, leave `feature/frontend-app-3a` clean (without pushing, merging, or deploying to `192.168.1.51`), and report exact verification results + clickable links in **ภาษาไทย**.
