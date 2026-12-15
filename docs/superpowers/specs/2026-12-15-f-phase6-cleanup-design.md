# Phase 6 Design Spec — Legacy Cleanup, Bundle Budget & Production Readiness

**Date:** 2026-12-15  
**Status:** Draft for user review  
**References:**
- [`2026-12-10-f-screens.md`](2026-12-10-f-screens.md) (§5 Login, §9 Migration inventory)
- [`2026-12-10-f-frontend-architecture.md`](2026-12-10-f-frontend-architecture.md) (§8 `/notify`, §9 live WebSocket, §10 styles, §14 Step 6 & `250 KB` gzip budget)
- [`docs/backlog/after-frontend.md`](../../backlog/after-frontend.md)
- [`AGENTS.md`](../../../AGENTS.md) — Mandatory Canvas Look Check (`390x844` phone & `1440x900` desk, light & dark)

---

## 1. Goal & Scope

Complete **Step 6** of the F Design System migration: remove all obsolete legacy screens/components/styles, isolate the preserved Login screen from legacy modules, bring the customer initial JS bundle well under the `250 KB` gzip budget (`npm run size`), fix the remaining unit/E2E/look-check defects, add background WebSocket battery protection (`tb/live`), and prepare production nginx + PWA routing for `/notify/`.

**Out of scope / Deferred by user decision:**
- Deploying to `192.168.1.51`, pushing/merging `feature/frontend-app-3a` to `main`, or building the external `fp-notify` service (tracked in `docs/backlog/after-frontend.md`).

---

## 2. Login Screen Preservation & Legacy Decoupling

Per `2026-12-10-f-screens.md` §5 and explicit user confirmation, the Koi background + `#c9a45c` gold CTA + glass sheet visual design on `/login` and `/activate` stays intact, while removing its coupling to `ui/legacy` and `styles/legacy`:

1. **Extract standalone `src/styles/login.css`:**
   - Move only the `.lg`-scoped rules, Login sheet/form/brand/welcome classes (`.glass`, `.handle`, `.shh`, `.rnd`, `.lf`, `.lc`, `.lerr`, `.reveal`, `.glink`, `.lbanner`, `.mist`, `.mailc`, `.bloom`, `.ck`, `.circ.c72`, `.pw`, `.sr-only`), reduced-motion rules for `.lg`, and `@keyframes rise` / `bloom` / `spin` used by `/login` & `/activate` into `src/styles/login.css`.
   - Scope selectors under `.lg` cleanly so zero rules leak outside `<div className="lg">` (in particular, `.f` in `FRoot` never inherits `.lg` rules).
   - Import `./styles/login.css` in `src/index.css` before `./styles/f/tokens.css`.
2. **Replace `@/ui/legacy/Icon` in `src/screens/login/`:**
   - Replace `Icon` imports in `LoginScreen.tsx`, `SetPasswordScreen.tsx`, and `fields.tsx` (`calert`, `x`, `eye`, `chevl`, `mail`, `loader`) with a dedicated lightweight inline-SVG helper `src/screens/login/LoginIcon.tsx` (matching exact sizes/colors inside `.lg`), leaving zero imports from `@/ui/legacy/*`.
3. **Render `/login` & `/activate` directly without `<OldLook>`:**
   - `LoginRoute` and `ActivateRoute` render their screens outside `<OldLook>`; `ThemeProvider` is not needed there because `.lg` already uses a fixed dark-emerald/gold theme.

---

## 3. Legacy Code & Theme Wrapper Removal

1. **Delete legacy UI & screen directories:**
   - Remove `frontend-app/src/screens/legacy/` (0 callers remain).
   - Remove `frontend-app/src/ui/legacy/` (no callers remain once `login/` and `theme.tsx` are updated).
   - Remove `frontend-app/src/styles/legacy/` (`app.css`, `fp.css`, `shop.css`, `tokens.css`, `tokens.ts`, `fence.test.ts`), and drop the 4 `./styles/legacy/*` `@import` lines from `src/index.css`.
2. **Retire `src/app/theme.tsx` & `<OldLook>`:**
   - Switch `src/app/shells/CustomerF.tsx` to import `useResolvedTheme` from `@/app/resolvedTheme`.
   - Move `Splash` and `LoadError` into a small F-native status component (e.g., `src/app/AppStatus.tsx`) wrapped in `<FRoot>` using `@/ui/Feedback` (`Spinner`, `Empty`) and `@/ui/Button` (`variant="primary"` `"ลองอีกครั้ง"`), picking theme via `useResolvedTheme(theme ?? display.theme)`.
   - Remove `src/app/theme.tsx` and `<OldLook>` from `src/app/routes.tsx`; `/` (`HomeRedirect`) and legacy `/settings/*` redirects render cleanly inside F without `<OldLook>`.
3. **Update architecture & style tests to match post-legacy codebase:**
   - `src/arch.test.ts`: strengthen the boundary check from F-only screens to the entire `src/` tree (zero imports of `@/ui/legacy`, `@/screens/legacy`, `@/styles/legacy`, `@/app/theme`).
   - `src/styles/contrast.test.ts`: remove `./legacy/tokens` dependency; validate WCAG contrast (`>= 4.5:1`) directly against F CSS custom properties defined in `src/styles/f/tokens.css` (`light` & `[data-theme="dark"]` tokens or a typed mirror exported cleanly).
   - `src/styles/textScale.test.ts`: validate active CSS (`src/styles/login.css`, `src/styles/f/*.css`, `src/index.css`) rather than deleted legacy stylesheets: no `px` font sizes, no `font-size` on `html`/`:root`, no numeric `fontSize` in `.tsx`, and non-fixed heights on login/F interactive controls.
   - `src/styles/css.test.ts`: remove stale assertions targeting deleted `legacy/fp.css`, `legacy/app.css`, `legacy/shop.css`, `ui/legacy/*`, keeping any valid `.lg` input stretch check against `src/styles/login.css` (and verify F rules already live in `styles/f/*.css` tests).
   - `src/ui/Phrases.test.tsx`: remove the single assertion reading `src/styles/legacy/fp.css`; keep all `.f .nb`, `.f .status`, and Thai phrase-wrapping assertions.

---

## 4. Bundle Budget (`< 250 KB` Gzip) & Code Splitting

1. **Add `npm run size` (`scripts/size.mjs` + `package.json`):**
   - Add `"size": "node scripts/size.mjs"` to `frontend-app/package.json`.
   - `scripts/size.mjs` inspects `dist/index.html` script entry + statically preloaded module chunks + CSS (or entry JS chunk sizes), reports both entry JS gzip bytes and total initial-load gzip bytes, and fails (`process.exit(1)`) if the entry JS bundle exceeds `250 * 1024` bytes (`250 KB` gzip), while also warning if total initial route assets exceed target thresholds.
2. **Eliminate eager `motion` library overhead from initial pond chunk:**
   - Currently `src/ui/Ticker.tsx` is the only consumer of `'motion'` (`import { animate } from 'motion'`), pulling `motion` into the initial entry chunk (`~291 KB` gzip overall).
   - Replace `animate` in `Ticker.tsx` with a tiny dependency-free `requestAnimationFrame` cubic ease-out tween (`450 ms`) matching existing `motion` toggle behavior (`motion=off` or `prefers-reduced-motion` updates immediately; `from -> value` smoothly animates otherwise), and verify `devUi.test.tsx` (`motion on` / `motion off` Ticker assertions) passes.
3. **Route-level lazy splitting in `src/app/routes.tsx`:**
   - Lazy-load non-initial routes (`LoginScreen`, `SetPasswordScreen`, `StartScreen`, `GraphScreen`, `AlertsScreen`, `RuleEditScreen`, `AlertDetailScreen`, `TelegramLinkScreen`, `SettingsShell` + all settings screens, `DevUi`, `NotFound`) alongside already lazy `GraphFullScreen` and `shopRoutes`, wrapped cleanly in `<Suspense fallback={...}>` using F `Splash`.
   - Keep `PondScreen` fast on the customer landing path and verify `npm run build && npm run size` finishes cleanly well under `250 KB` gzip.

---

## 5. Remaining Fixes & Production Readiness

1. **`LineChart` `"ดูทั้งหมด"` touch target (`ui-gallery.spec.ts:87`):**
   - In `src/styles/f/chart.css`, style `.f .lc .lc-more` with `min-height: 2.75rem; padding: .5rem .875rem; display: inline-flex; align-items: center;` so the button height is `>= 44px` on both phone and desktop without altering layout hierarchy.
2. **Background WebSocket disconnect after 60s (`src/tb/live.ts`, arch doc §9):**
   - Extend `subscribeDevice` in `src/tb/live.ts` (and `LiveDeps` with optional `visibility?: { hidden: () => boolean; subscribe: (cb: () => void) => () => void }` or default `document.visibilityState` listener) so when the page stays hidden for `60_000 ms`, the active WebSocket closes (suppressing reconnect while hidden) and immediately reconnects when visibility returns.
   - Clean up both background/reconnect timers and visibility listeners on unsubscribe; cover hidden `< 60s` (stays open), hidden `>= 60s` (closes + stays closed), return to `visible` (reconnects), and cleanup in `src/tb/live.test.ts`.
3. **Mock ThingsBoard test alignment (`e2e/mock-tb/server.test.mjs`):**
   - `e2e/mock-tb/server.mjs:310` intentionally seeds `{ fishpump: { onboarded_at: 1_760_000_000_000 } }` for `customer@e2e.test` so customer E2E flows skip onboarding, while `newcustomer@e2e.test` starts un-onboarded (`{}`).
   - Update `e2e/mock-tb/server.test.mjs` (`user settings are kept per user and a PUT merges into them`) to verify `newcustomer@e2e.test` starts at `{}` (and/or `customer@e2e.test` preserves seeded `onboarded_at` across isolated owner/customer PUT merges).
4. **Production nginx `/notify/` proxy & PWA denylist (`deploy/nginx.conf`, `src/pwa.ts`):**
   - In `src/pwa.ts`, update `navigateFallbackDenylist` from `[/^\/api/]` to `[/^\/api/, /^\/notify/]`, preventing Service Worker SPA fallback from intercepting `/notify/*` requests.
   - In `frontend-app/deploy/nginx.conf`, add Docker internal DNS `resolver 127.0.0.11 valid=30s;` and a `location /notify/` block that strips the `/notify/` prefix (matching `vite.config.ts`: `rewrite ^/notify/(.*)$ /$1 break;`) and proxies dynamically (`set $notify_upstream fp-notify:8787; proxy_pass http://$notify_upstream;`) so nginx starts cleanly even when `fp-notify` is not yet deployed on `tb_network`, while returning proper HTTP proxy headers when `fp-notify` is online.

---

## 6. Verification & Mandatory Canvas Look Check

1. Automated checks (must all pass after final edits):
   - `npx tsc --noEmit`
   - `npm run lint`
   - `npm run test`
   - `npm run build && npm run size`
   - `node e2e/mock-tb/server.test.mjs`
   - `npm run e2e` (including `ui-gallery.spec.ts`)
2. Mandatory Canvas Look Check (`AGENTS.md`):
   - Capture Canvas board shots (`F-CustPhone.dc.html`, `F-CustDesk.dc.html`, `F-ShopPhone.dc.html`, `F-ShopDesk.dc.html`) and live screenshots (`390x844` phone & `1440x900` desk, light & dark) covering `/login`, `/`, `/graph`, `/alerts`, `/settings`, and `/shop` (ensuring Login matches its Koi/Gold baseline and `/graph` with the `>= 44px` `.lc-more` target stays visually crisp).
3. Record any post-frontend deployment notes in `docs/backlog/after-frontend.md` without deploying or pushing.
