# F-Theme Minimal Login, Set Password & Branded Splash Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the standalone Koi/Gold login screen (`.lg`, `koi.jpg`, WebGL water canvas, gold buttons/bloom) and bare spinner splash with the **Concept B (Minimalist Centered Card)** login/set-password screens and a **Branded Splash** (logo + thin indeterminate blue progress bar + status text) built entirely on the **F Design System** with Light & Dark theme support.

**Architecture:** Reuse `FRoot`, `BrandLogo`, `Icon`, `Button`, `Note`, and F CSS tokens via a new `.f`-scoped stylesheet `frontend-app/src/styles/f/login.css`. Add a tiny guest theme store (`src/app/guestTheme.ts`) reading `fp.guest.theme` → `fp.display.theme` → `prefers-color-scheme` (mirrored in `index.html` boot script to avoid flashes on any route including `/login`). Keep all `src/tb/auth.ts`, `src/tb/impersonateStorage.ts`, and `src/app/session.tsx` logic unchanged.

**Tech Stack:** React 19, TypeScript, React Router, Vite, Vitest + Testing Library + `vitest-axe`, Playwright E2E, F Design System tokens (`src/styles/f/tokens.css`).

## Global Constraints

- **Frontend-only edits:** Modify only files under `frontend-app/` and `docs/`. Do not touch `firmware/`, `thingsboard/`, or `notify/`.
- **Branch discipline:** Work directly on the active branch (`feature/frontend-app-3a`). Never create a new branch/worktree, never push/merge/PR, never run `git stash`, `git reset`, or `git checkout --`, and never stage `frontend-app/e2e/zz-shots.spec.ts`, `frontend-app/dist/`, `firmware/.vscode/settings.json`, `design/canvas/`, or `design/look-check-*/`.
- **Tokens & Icons only:** Zero hardcoded `#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()`, or Tailwind colour utilities in `src/ui/`, `src/screens/`, or `src/styles/f/*.css` (except `tokens.css`). Zero raw inline UI `<svg>` in `src/screens/`. Zero `!important`.
- **Text scaling & tap targets:** Zero `font-size` in `px` in any CSS file (use `rem`). All text holders use `min-height`, never fixed `height`. Interactive tap targets `>= 44px`. Use `.nb` phrases so Thai words like `ผู้ติดตั้ง` never break mid-word.
- **No fake status pill:** Do **not** render a static green `"ระบบพร้อมใช้งาน"` pill.
- **No Welcome step:** `/login` opens directly to the email/password sign-in form.
- **Baseline reference:** `design/opendesign/login-splash-draft.html` and `docs/superpowers/specs/2026-12-24-f-login-and-splash-design.md` (`fba49c7`).
- **Verification commands run inside `frontend-app/`.** Never run Playwright E2E concurrently with `npm run dev:mock`.

## File Structure Map

| Action | Path | Responsibility |
|---|---|---|
| Create | `frontend-app/src/app/guestTheme.ts` | Guest theme preference (`fp.guest.theme` → `fp.display.theme` → `system`) + `useGuestTheme()` hook |
| Create | `frontend-app/src/app/guestTheme.test.ts` | Unit tests for guest theme read priority, persistence, and toggle |
| Create | `frontend-app/src/styles/f/login.css` | `.f`-scoped styles for Concept B centered card, masked grid backdrop, theme toggle, `.f-splash`, `.lg-entering` |
| Modify | `frontend-app/src/index.css` | Remove `@import "./styles/login.css";` and add `@import "./styles/f/login.css";` |
| Modify | `frontend-app/index.html` | Read guest theme on all routes (including `/login`) and render branded boot shell (logo + thin bar + `กำลังโหลด…`) |
| Modify | `frontend-app/src/app/AppStatus.tsx` | Upgrade `Splash` to Branded Splash (`BrandLogo` + `.f-splash-bar` + optional `label`), default `theme` via `readGuestTheme()` |
| Modify | `frontend-app/src/app/routes.tsx` | Remove hardcoded `theme="light"` from `LoginScreen`/`SetPasswordScreen` lazy fallbacks and `LoginRoute` |
| Modify | `frontend-app/src/screens/login/fields.tsx` | Replace Koi/Gold `LoginField` & `Brand` with F-themed `LoginField` (using `<Icon />`), `AuthShell` (grid + `BrandLogo` + theme toggle + footer), and `EnteringOverlay` |
| Modify | `frontend-app/src/screens/login/LoginScreen.tsx` | Direct form on `/login`, F-themed `login` / `reset` / `sent` views, `<Note level="bad">`, `<Button>`, smooth `300ms` `.lg-entering` transition (skip on reduced motion) |
| Modify | `frontend-app/src/screens/login/SetPasswordScreen.tsx` | Same `AuthShell` + `.lg-card` for `/login/createPassword` and `/login/resetPassword` |
| Delete | `frontend-app/src/styles/login.css` | Removed standalone Koi/Gold CSS |
| Delete | `frontend-app/src/screens/login/PondWater.tsx` | Removed WebGL water background component |
| Delete | `frontend-app/src/screens/login/water.ts` | Removed WebGL shader module |
| Delete | `frontend-app/src/screens/login/LoginIcon.tsx` | Removed standalone mask icon helper |
| Modify | `frontend-app/src/pwa.ts` | Remove `'koi.jpg'` from `includeAssets` (if unused elsewhere) |
| Modify | `frontend-app/src/arch.test.ts` | Remove `'screens/login/LoginIcon.tsx'` from `ALLOWED_SCREEN_SVGS` |
| Modify | `frontend-app/src/styles/css.test.ts` | Update login CSS assertions from `.lg` to `.f .lg-*` |
| Modify | `frontend-app/src/styles/textScale.test.ts` | Drop removed `src/styles/login.css`, assert `min-height` (no fixed `height`) on `.f .lg-*` holders |
| Modify | `frontend-app/src/screens/login/fields.test.tsx` | Test F-themed `AuthShell` and `LoginField` |
| Modify | `frontend-app/src/screens/login/login.test.tsx` | Test direct form, Light/Dark + toggle, entering overlay, reduced motion, reset/sent, SetPassword, axe (light & dark) |
| Modify | `frontend-app/e2e/helpers.ts` | Simplify `openLogin` (form visible immediately on `/login`) |
| Modify | `frontend-app/e2e/login.spec.ts` | Update `.lerr` → `.fmsg.err`, `main.lg` → `[data-screen="login"]`, L11 text check |
| Modify | `frontend-app/e2e/bench.spec.ts` | Update line 344 selector `main.lg *` → `[data-screen="login"] *` and remove `.mark .ch` check |
| Modify | `frontend-app/e2e/layout.spec.ts` | Update L7 (`.lc` → `.inp`, drop pre-click), L9 (`.brand`/`.welcome`/`.glass` → `.lg-brand`/`.lg-card`), and drop redundant pre-click in L8/L10/L11 |
| Modify | `docs/frontend/history.md` | Log ADR for moving from Koi/Gold login to F Concept B Minimal Card & Branded Splash |
| Modify | `docs/frontend/map.md` | Update `src/screens/login/` and `src/styles/f/login.css` entries |

---

### Task 1: Guest Theme Helper (`src/app/guestTheme.ts`)

**Files:**
- Create: `frontend-app/src/app/guestTheme.ts`
- Test: `frontend-app/src/app/guestTheme.test.ts`

**Interfaces:**
- Produces:
  - `GUEST_THEME_KEY = 'fp.guest.theme'`
  - `readGuestThemeChoice(): ThemeChoice` (`'light' | 'dark' | 'system'`)
  - `resolveGuestTheme(): 'light' | 'dark'`
  - `writeGuestTheme(theme: 'light' | 'dark'): void`
  - `useGuestTheme(): { theme: 'light' | 'dark'; toggle: () => void }`

- [ ] **Step 1: Write the failing test**

Create `frontend-app/src/app/guestTheme.test.ts`:

```ts
import { act, renderHook } from '@testing-library/react'
import { GUEST_THEME_KEY, readGuestThemeChoice, useGuestTheme, writeGuestTheme } from './guestTheme'

beforeEach(() => {
  localStorage.clear()
})

test('readGuestThemeChoice defaults to system when nothing is stored', () => {
  expect(readGuestThemeChoice()).toBe('system')
})

test('readGuestThemeChoice falls back to fp.display.theme before system', () => {
  localStorage.setItem('fp.display', JSON.stringify({ theme: 'dark' }))
  expect(readGuestThemeChoice()).toBe('dark')
})

test('fp.guest.theme overrides fp.display.theme', () => {
  localStorage.setItem('fp.display', JSON.stringify({ theme: 'dark' }))
  writeGuestTheme('light')
  expect(localStorage.getItem(GUEST_THEME_KEY)).toBe('light')
  expect(readGuestThemeChoice()).toBe('light')
})

test('useGuestTheme toggles between light and dark without overwriting fp.display', () => {
  localStorage.setItem('fp.display', JSON.stringify({ theme: 'dark', textSize: 'large' }))
  const { result } = renderHook(() => useGuestTheme())
  expect(result.current.theme).toBe('dark')
  act(() => result.current.toggle())
  expect(result.current.theme).toBe('light')
  expect(localStorage.getItem(GUEST_THEME_KEY)).toBe('light')
  expect(JSON.parse(localStorage.getItem('fp.display')!)).toEqual({ theme: 'dark', textSize: 'large' })
})

test('readGuestThemeChoice handles malformed JSON safely', () => {
  localStorage.setItem('fp.display', '{not-json')
  expect(readGuestThemeChoice()).toBe('system')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run (in `frontend-app/`): `npx vitest run src/app/guestTheme.test.ts`
Expected: FAIL — cannot resolve `./guestTheme`.

- [ ] **Step 3: Write minimal implementation**

Create `frontend-app/src/app/guestTheme.ts`:

```ts
import { useCallback, useState } from 'react'
import type { ThemeChoice } from '@/settings/display'
import { useResolvedTheme } from './resolvedTheme'

export const GUEST_THEME_KEY = 'fp.guest.theme'

function isLightOrDark(v: unknown): v is 'light' | 'dark' {
  return v === 'light' || v === 'dark'
}

/** Read the pre-login theme choice: explicit guest toggle, then last account theme on this device, else system. */
export function readGuestThemeChoice(): ThemeChoice {
  try {
    const guest = localStorage.getItem(GUEST_THEME_KEY)
    if (isLightOrDark(guest)) return guest
    const raw = localStorage.getItem('fp.display')
    if (raw) {
      const parsed = JSON.parse(raw) as { theme?: unknown } | null
      if (parsed?.theme === 'light' || parsed?.theme === 'dark' || parsed?.theme === 'system') {
        return parsed.theme
      }
    }
  } catch {
    // ignore storage / JSON errors
  }
  return 'system'
}

export function writeGuestTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(GUEST_THEME_KEY, theme)
  } catch {
    // ignore storage errors
  }
}

export function useGuestTheme(): { theme: 'light' | 'dark'; toggle: () => void } {
  const [choice, setChoice] = useState<ThemeChoice>(() => readGuestThemeChoice())
  const theme = useResolvedTheme(choice)
  const toggle = useCallback(() => {
    const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark'
    writeGuestTheme(next)
    setChoice(next)
  }, [theme])
  return { theme, toggle }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run (in `frontend-app/`): `npx vitest run src/app/guestTheme.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/app/guestTheme.ts frontend-app/src/app/guestTheme.test.ts
git commit -m "feat(frontend): add guestTheme helper for pre-login light/dark preference"
```

---

### Task 2: F Login & Branded Splash Stylesheet (`src/styles/f/login.css`)

**Files:**
- Create: `frontend-app/src/styles/f/login.css`
- Modify: `frontend-app/src/index.css`

**Interfaces:**
- Produces CSS classes strictly scoped under `.f`:
  - `.lg-shell`, `.lg-grid`, `.lg-theme-btn`, `.lg-stack`, `.lg-brand`, `.lg-card`, `.lg-head`, `.lg-head-row`, `.lg-back`, `.lg-flb-row`, `.lg-forgot`, `.lg-link-center`, `.lg-help`, `.lg-mail-circ`, `.lg-sent-head`, `.lg-sent-text`, `.lg-countdown`, `.lg-entering`
  - `.f-splash`, `.f-splash-logo`, `.f-splash-bar`, `.f-splash-label`

- [ ] **Step 1: Create `frontend-app/src/styles/f/login.css`**

Write using F tokens only, `rem` for all `font-size`, `min-height` on all text-holding interactive controls (never fixed `height`), zero colour literals (`#hex`/`rgb()`/`rgba()`/`hsl()`), zero `!important`:

```css
/* Concept B: Minimalist Centered Card login, set-password, and branded splash (.f only). */

.f .lg-shell {
  position: relative;
  overflow-x: hidden;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: calc(1.5rem + env(safe-area-inset-top, 0px)) 1rem calc(1.5rem + env(safe-area-inset-bottom, 0px));
  background: var(--th-bg);
  color: var(--ink);
}
.f[data-theme="dark"] .lg-shell {
  background: var(--page);
}

.f .lg-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    linear-gradient(to right, var(--line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--line) 1px, transparent 1px);
  background-size: 48px 48px;
  -webkit-mask-image: radial-gradient(ellipse 68% 60% at 50% 48%, currentColor 15%, transparent 78%);
  mask-image: radial-gradient(ellipse 68% 60% at 50% 48%, currentColor 15%, transparent 78%);
}

.f .lg-theme-btn {
  position: fixed;
  top: max(1rem, env(safe-area-inset-top, 0px));
  right: max(1rem, env(safe-area-inset-right, 0px));
  z-index: 10;
  min-width: 2.75rem;
  min-height: 2.75rem;
  border-radius: var(--r-md);
  border: 1px solid var(--hair);
  background: var(--surface);
  color: var(--ink2);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background var(--t-fast), color var(--t-fast);
}
.f .lg-theme-btn:hover {
  background: var(--hover);
  color: var(--ink);
}

.f .lg-stack {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 24.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.25rem;
}

.f .lg-brand {
  display: flex;
  justify-content: center;
  margin: 0;
}
.f .lg-brand .brand-img {
  width: min(6.75rem, 36vw);
  height: auto;
}

.f .lg-card {
  width: 100%;
  box-sizing: border-box;
  background: var(--surface);
  border: 1px solid var(--hair);
  border-radius: var(--r-xl);
  padding: 1.75rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  box-shadow: var(--shadow-ring-card);
  animation: lg-rise var(--t-panel) both;
}
@keyframes lg-rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

.f .lg-head {
  display: flex;
  flex-direction: column;
  gap: .25rem;
  margin-bottom: .125rem;
}
.f .lg-head-row {
  display: flex;
  align-items: center;
  gap: .375rem;
}
.f .lg-head h1,
.f .lg-head h2 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -.015em;
  line-height: 1.3;
  color: var(--ink);
}
.f .lg-head p {
  margin: 0;
  font-size: var(--fs-body);
  color: var(--ink3);
}
.f .lg-sent-head {
  text-align: center;
}

.f .lg-back {
  min-width: 2.75rem;
  min-height: 2.75rem;
  margin-left: -.625rem;
  border: 0;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--ink2);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
}
.f .lg-back:hover {
  background: var(--hover);
  color: var(--ink);
}

.f .lg-flb-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .5rem;
  min-height: 1.5rem;
}
.f .lg-forgot {
  border: 0;
  background: transparent;
  padding: 0 .125rem;
  margin: -.625rem 0;
  min-height: 2.75rem;
  display: inline-flex;
  align-items: center;
  font: inherit;
  font-size: var(--fs-small);
  font-weight: 500;
  color: var(--primary-ink);
  cursor: pointer;
}
.f .lg-forgot:hover {
  text-decoration: underline;
}
.f .lg-forgot:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.f .lg-link-center {
  border: 0;
  background: transparent;
  min-height: 2.75rem;
  padding: 0 .5rem;
  align-self: center;
  display: inline-flex;
  align-items: center;
  font: inherit;
  font-size: var(--fs-body);
  font-weight: 600;
  color: var(--primary-ink);
  cursor: pointer;
}
.f .lg-link-center:hover {
  text-decoration: underline;
}

.f .lg-field-wrap .inp {
  min-height: 2.875rem;
  padding: 0 .125rem 0 .75rem;
}
.f .lg-field-wrap .inp input {
  align-self: stretch;
  min-width: 0;
  flex: 1;
}
.f .lg-eye {
  min-width: 2.75rem;
  min-height: 2.75rem;
  border: 0;
  border-radius: var(--r-xs);
  background: transparent;
  color: var(--ink3);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex: none;
}
.f .lg-eye:hover {
  background: var(--hover);
  color: var(--ink);
}
.f .lg-eye:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.f .lg-submit {
  width: 100%;
  min-height: 2.875rem;
  margin-top: .25rem;
  justify-content: center;
}

.f .lg-help {
  margin: 0;
  text-align: center;
  font-size: var(--fs-caption);
  color: var(--ink3);
  line-height: 1.55;
}

.f .lg-mail-circ {
  width: 3.5rem;
  height: 3.5rem;
  border-radius: var(--r-full);
  background: var(--primary-soft);
  color: var(--tone-pump);
  display: grid;
  place-items: center;
  margin: 0 auto .125rem;
}
.f .lg-sent-text {
  margin: 0;
  font-size: var(--fs-body);
  color: var(--ink2);
  text-align: center;
}
.f .lg-countdown {
  text-align: center;
  font-size: var(--fs-small);
  color: var(--ink3);
}

/* Branded Splash & post-login transition */
.f .f-splash,
.f .lg-entering {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.125rem;
  padding: 1.5rem;
  background: var(--th-bg);
  text-align: center;
}
.f[data-theme="dark"] .f-splash,
.f[data-theme="dark"] .lg-entering {
  background: var(--page);
}
.f .lg-entering {
  position: fixed;
  inset: 0;
  z-index: 40;
  animation: lg-fade var(--t-panel) both;
}
@keyframes lg-fade {
  from { opacity: 0; }
}
.f .f-splash-logo {
  width: min(8rem, 40vw);
  height: auto;
}
.f .f-splash-bar {
  width: 9.25rem;
  height: 3px;
  border-radius: var(--r-full);
  background: var(--track);
  overflow: hidden;
  position: relative;
}
.f .f-splash-bar span {
  position: absolute;
  inset: 0 auto 0 0;
  width: 42%;
  border-radius: var(--r-full);
  background: var(--primary);
  animation: lg-bar 1.15s cubic-bezier(.4, 0, .2, 1) infinite;
}
@keyframes lg-bar {
  0% { transform: translateX(-110%); }
  100% { transform: translateX(245%); }
}
.f .f-splash-label {
  font-size: var(--fs-small);
  font-weight: 500;
  color: var(--ink3);
}

.f[data-motion="off"] .lg-card,
.f[data-motion="off"] .lg-entering,
.f[data-motion="off"] .f-splash-bar span {
  animation: none;
}
.f[data-motion="off"] .f-splash-bar span {
  width: 60%;
  transform: none;
}
@media (prefers-reduced-motion: reduce) {
  .f .lg-card,
  .f .lg-entering,
  .f .f-splash-bar span {
    animation: none;
  }
  .f .f-splash-bar span {
    width: 60%;
    transform: none;
  }
}

@media (max-width: 599px) {
  .f .lg-shell {
    padding: calc(1.25rem + env(safe-area-inset-top, 0px)) 1rem calc(1.5rem + env(safe-area-inset-bottom, 0px));
  }
  .f .lg-card {
    padding: 1.5rem 1.25rem;
  }
}
```

- [ ] **Step 2: Swap stylesheet import in `frontend-app/src/index.css`**

Replace line 2 (`@import "./styles/login.css";`) with `@import "./styles/f/login.css";` (placed after `./styles/f/tokens.css` and `./styles/f/controls.css`, e.g., right after `./styles/f/shop.css`).

- [ ] **Step 3: Note on mask-image keyword**
Verify `src/arch.test.ts` doesn't flag `currentColor` or anything in `login.css` — run guard check!

Run (in `frontend-app/`): `npx vitest run src/styles/fTokens.test.ts`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend-app/src/styles/f/login.css frontend-app/src/index.css
git commit -m "feat(frontend): add F-scoped Concept B login and branded splash styles"
```

---

### Task 3: Branded Boot Shell (`index.html`), `<Splash>` (`AppStatus.tsx`), and Route Fallbacks

**Files:**
- Modify: `frontend-app/index.html`
- Modify: `frontend-app/src/app/AppStatus.tsx`
- Modify: `frontend-app/src/app/routes.tsx:64-65,182-190`

**Interfaces:**
- Consumes: `readGuestThemeChoice()` from `@/app/guestTheme`
- Produces: `Splash({ theme?, label? }: { theme?: ThemeChoice; label?: string })`

- [ ] **Step 1: Update `frontend-app/index.html`**

Update the inline boot `<script>` to check `fp.guest.theme` → `fp.display.theme` → `prefers-color-scheme` on **all routes (including `/login`)**, and replace `.boot-spin` with the matching branded logo + thin bar + `กำลังโหลด…`:

```html
    <script>
      (function () {
        var theme = 'light';
        try {
          var guest = localStorage.getItem('fp.guest.theme');
          if (guest === 'dark' || guest === 'light') {
            theme = guest;
          } else {
            var raw = localStorage.getItem('fp.display');
            var parsed = raw ? JSON.parse(raw) : null;
            var t = parsed && parsed.theme;
            if (t === 'dark') theme = 'dark';
            else if (t === 'light') theme = 'light';
            else if (window.matchMedia('(prefers-color-scheme: dark)').matches) theme = 'dark';
          }
        } catch (e) {}
        document.documentElement.dataset.bootTheme = theme;
      })();
    </script>
    <style>
      html[data-boot-theme="light"], html[data-boot-theme="light"] body { background: #FAFBFC; color: #13213D; }
      html[data-boot-theme="dark"], html[data-boot-theme="dark"] body { background: #0E131C; color: #E9EEF6; }
      .boot-shell { min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 24px; text-align: center; }
      .boot-logo { width: min(8rem, 40vw); height: auto; display: block; }
      html[data-boot-theme="light"] .boot-logo-dark { display: none; }
      html[data-boot-theme="dark"] .boot-logo-light { display: none; }
      .boot-bar { width: 148px; height: 3px; border-radius: 999px; background: #E8ECF2; overflow: hidden; position: relative; }
      html[data-boot-theme="dark"] .boot-bar { background: #283041; }
      .boot-bar span { position: absolute; inset: 0 auto 0 0; width: 42%; border-radius: 999px; background: #1570E8; animation: boot-bar 1.15s cubic-bezier(.4, 0, .2, 1) infinite; }
      .boot-label { font-size: 0.8125rem; font-weight: 500; color: #5C6982; }
      html[data-boot-theme="dark"] .boot-label { color: #8B97AB; }
      @keyframes boot-bar { 0% { transform: translateX(-110%); } 100% { transform: translateX(245%); } }
      @media (prefers-reduced-motion: reduce) { .boot-bar span { animation: none; width: 60%; } }
    </style>
```

And inside `<body>`:

```html
    <div id="root"><div class="boot-shell" aria-hidden="true"><img class="boot-logo boot-logo-light" src="/icons/brand-light.png" alt="" width="256" height="198" /><img class="boot-logo boot-logo-dark" src="/icons/brand-dark.png" alt="" width="256" height="198" /><div class="boot-bar"><span></span></div><b class="boot-label">กำลังโหลด…</b></div></div>
```

- [ ] **Step 2: Upgrade `Splash` in `frontend-app/src/app/AppStatus.tsx`**

```tsx
import type { ReactNode } from 'react'
import { FRoot } from '@/app/FRoot'
import { readGuestThemeChoice } from '@/app/guestTheme'
import { useResolvedTheme } from '@/app/resolvedTheme'
import type { ThemeChoice } from '@/settings/display'
import { BrandLogo } from '@/ui/BrandLogo'
import { Empty } from '@/ui/Feedback'

/** Full-viewport centered F status wrapper (usable before DisplayProvider is mounted). */
export function AppStatus({ theme, children }: { theme?: ThemeChoice; children: ReactNode }) {
  const resolved = useResolvedTheme(theme ?? readGuestThemeChoice())
  return (
    <FRoot theme={resolved} motion>
      <div className="f-app-status">{children}</div>
    </FRoot>
  )
}

export function Splash({ theme, label = 'กำลังโหลด…' }: { theme?: ThemeChoice; label?: string }) {
  const resolved = useResolvedTheme(theme ?? readGuestThemeChoice())
  return (
    <FRoot theme={resolved} motion>
      <div className="f-splash" role="status">
        <BrandLogo className="f-splash-logo" alt="Magic drum Filter" />
        <div className="f-splash-bar" aria-hidden="true"><span /></div>
        <b className="f-splash-label">{label}</b>
      </div>
    </FRoot>
  )
}
```

Keep `BlockedScreen` and `LoadError` unchanged below `Splash`.

- [ ] **Step 3: Remove hardcoded `theme="light"` in `frontend-app/src/app/routes.tsx`**

Change lines 64–65:
```tsx
const LoginScreen = lazyRoute(() => import('@/screens/login/LoginScreen').then((m) => m.LoginScreen), <Splash />)
const SetPasswordScreen = lazyRoute(() => import('@/screens/login/SetPasswordScreen').then((m) => m.SetPasswordScreen), <Splash />)
```

And lines 186–187 inside `LoginRoute`:
```tsx
  if (s.status === 'loading') return <Splash />
  if (s.status === 'error') return <LoadError title="ติดต่อเซิร์ฟเวอร์ไม่ได้" onRetry={s.retry} />
```

- [ ] **Step 4: Typecheck**

Run (in `frontend-app/`): `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/index.html frontend-app/src/app/AppStatus.tsx frontend-app/src/app/routes.tsx
git commit -m "feat(frontend): add branded splash and guest-theme boot shell"
```

---

### Task 4: Rewrite Login Screens (`fields.tsx`, `LoginScreen.tsx`, `SetPasswordScreen.tsx`) & Delete Old Koi/Gold Files

**Files:**
- Modify: `frontend-app/src/screens/login/fields.tsx`
- Modify: `frontend-app/src/screens/login/LoginScreen.tsx`
- Modify: `frontend-app/src/screens/login/SetPasswordScreen.tsx`
- Delete: `frontend-app/src/styles/login.css`
- Delete: `frontend-app/src/screens/login/PondWater.tsx`
- Delete: `frontend-app/src/screens/login/water.ts`
- Delete: `frontend-app/src/screens/login/LoginIcon.tsx`

**Interfaces:**
- Consumes: `FRoot`, `useGuestTheme`, `BrandLogo`, `Icon`, `Button`, `Note`, `useReducedMotion`
- Produces:
  - `LoginField({ id, label, labelAction?, error?, disabled?, trailing?, ...input })`
  - `AuthShell({ theme, onToggleTheme, motion, children })`
  - `EnteringOverlay({ label })`
  - `LoginScreen({ onSignedIn, redirectTo?, resolveRedirect?, notice? })` (unchanged props signature)
  - `SetPasswordScreen({ mode, onSignedIn })` (unchanged props signature)

- [ ] **Step 1: Replace `frontend-app/src/screens/login/fields.tsx`**

```tsx
import type { InputHTMLAttributes, ReactNode } from 'react'
import { FRoot } from '@/app/FRoot'
import { BrandLogo } from '@/ui/BrandLogo'
import { Icon } from '@/ui/Icon'

/** F-themed form field preserving exact id, focus, aria-invalid, aria-describedby, and disabled contracts. */
export function LoginField({
  id,
  label,
  labelAction,
  error,
  disabled,
  trailing,
  ...input
}: {
  id: string
  label: string
  labelAction?: ReactNode
  error?: string
  disabled?: boolean
  trailing?: ReactNode
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>) {
  return (
    <div className="fld lg-field-wrap">
      {labelAction ? (
        <div className="lg-flb-row">
          <label className="flb" htmlFor={id}>{label}</label>
          {labelAction}
        </div>
      ) : (
        <label className="flb" htmlFor={id}>{label}</label>
      )}
      <div className={['inp', error ? 'bad' : '', disabled ? 'locked' : ''].filter(Boolean).join(' ')}>
        <input
          id={id}
          disabled={disabled}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          {...input}
        />
        {trailing}
      </div>
      {error && (
        <p className="fmsg err" id={`${id}-err`}>
          <Icon name="bad" size={16} />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}

/** Concept B centered minimal shell shared by LoginScreen and SetPasswordScreen. */
export function AuthShell({
  theme,
  onToggleTheme,
  motion,
  screen,
  overlay,
  children,
}: {
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  motion: boolean
  screen: 'login' | 'set-password'
  overlay?: ReactNode
  children: ReactNode
}) {
  return (
    <FRoot theme={theme} motion={motion}>
      <button
        type="button"
        className="lg-theme-btn"
        aria-label={theme === 'dark' ? 'สลับเป็นธีมสว่าง' : 'สลับเป็นธีมมืด'}
        onClick={onToggleTheme}
      >
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} style="line" />
      </button>
      <main className="lg-shell" data-screen={screen}>
        <div className="lg-grid" aria-hidden="true" />
        <div className="lg-stack">
          <div className="lg-brand">
            <BrandLogo alt="Magic drum Filter" />
          </div>
          {children}
          <p className="lg-help">
            <span className="nb">บัญชีสร้างโดยผู้ติดตั้งบ่อของคุณ</span>
            <br />
            <span className="nb">หากยังไม่มีบัญชี กรุณาติดต่อผู้ติดตั้ง</span>
          </p>
        </div>
      </main>
      {overlay}
    </FRoot>
  )
}

export function EnteringOverlay({ label = 'กำลังเข้าสู่ระบบ…' }: { label?: string }) {
  return (
    <div className="lg-entering" role="status">
      <BrandLogo className="f-splash-logo" alt="Magic drum Filter" />
      <div className="f-splash-bar" aria-hidden="true"><span /></div>
      <b className="f-splash-label">{label}</b>
    </div>
  )
}
```

- [ ] **Step 2: Rewrite `frontend-app/src/screens/login/LoginScreen.tsx`**

Opens directly to `login` view (no Welcome step). Reuses `AuthShell`, `LoginField`, `EnteringOverlay`, `Button`, `Note`, `Icon`, `useGuestTheme`, `useReducedMotion`:

```tsx
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useGuestTheme } from '@/app/guestTheme'
import { LoginError, type LoginErrorKind } from '@/tb/auth'
import { useTb } from '@/tb/context'
import type { TbUser } from '@/tb/types'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Note } from '@/ui/Note'
import { useReducedMotion } from '@/ui/useReducedMotion'
import { AuthShell, EnteringOverlay, LoginField } from './fields'
import { validateEmail, validateLogin } from './validate'

type View = 'login' | 'reset' | 'sent'

const LOGIN_TEXT: Record<LoginErrorKind, string> = {
  bad_credentials: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง หรือกด "ลืมรหัสผ่าน?" เพื่อตั้งใหม่',
  locked: 'บัญชีถูกล็อกชั่วคราวเพราะใส่รหัสผิดหลายครั้ง รอสักครู่หรือติดต่อผู้ติดตั้ง',
  network: 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง',
  server: 'ระบบขัดข้อง เข้าสู่ระบบไม่ได้ตอนนี้ ลองอีกครั้ง',
}

const RESEND_S = 60
const ENTER_MS = 300

export function LoginScreen({
  onSignedIn,
  redirectTo = '/',
  resolveRedirect,
  notice,
}: {
  onSignedIn: (u: TbUser) => void
  redirectTo?: string
  resolveRedirect?: (u: TbUser) => string
  notice?: string | null
}) {
  const tb = useTb()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const { theme, toggle } = useGuestTheme()
  const [view, setView] = useState<View>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetError, setResetError] = useState<string | undefined>()
  const [sentTo, setSentTo] = useState('')
  const [resendAt, setResendAt] = useState(0)
  const [clock, setClock] = useState(() => Date.now())
  const [entering, setEntering] = useState(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (view !== 'sent') return
    const t = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(t)
  }, [view])

  const goToApp = (target: string) => {
    if (reduced) {
      navigate(target, { replace: true })
      return
    }
    setEntering(true)
    setTimeout(() => {
      if (mounted.current) navigate(target, { replace: true })
    }, ENTER_MS)
  }

  const onLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const errs = validateLogin(email, password)
    setErrors(errs)
    setBanner(null)
    if (errs.email || errs.password) {
      document.getElementById(errs.email ? 'fp-email' : 'fp-password')?.focus()
      return
    }
    setBusy(true)
    try {
      const user = await tb.login(email.trim(), password)
      if (!mounted.current) return
      setPassword('')
      onSignedIn(user)
      goToApp(resolveRedirect ? resolveRedirect(user) : redirectTo)
    } catch (err) {
      if (!mounted.current) return
      setBanner(LOGIN_TEXT[err instanceof LoginError ? err.kind : 'server'])
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const sendReset = async (to: string) => {
    try {
      await tb.requestReset(to)
    } catch {
      // never say whether the account exists
    }
  }

  const onReset = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const err = validateEmail(resetEmail)
    setResetError(err)
    if (err) {
      document.getElementById('fp-remail')?.focus()
      return
    }
    setBusy(true)
    await sendReset(resetEmail.trim())
    if (!mounted.current) return
    setBusy(false)
    setSentTo(resetEmail.trim())
    setResendAt(Date.now() + RESEND_S * 1000)
    setClock(Date.now())
    setView('sent')
  }

  const resend = async () => {
    setResendAt(Date.now() + RESEND_S * 1000)
    setClock(Date.now())
    await sendReset(sentTo)
  }

  const resendIn = Math.max(0, Math.ceil((resendAt - clock) / 1000))

  return (
    <AuthShell
      theme={theme}
      onToggleTheme={toggle}
      motion={!reduced}
      screen="login"
      overlay={entering ? <EnteringOverlay /> : undefined}
    >
      {view === 'login' && (
        <form className="lg-card" aria-label="เข้าสู่ระบบ" aria-busy={busy || undefined} noValidate onSubmit={onLogin}>
          <div className="lg-head">
            <h1>เข้าสู่ระบบ</h1>
            <p>กรอกอีเมลและรหัสผ่านของบัญชีบ่อปลาของคุณ</p>
          </div>
          {banner ? <Note level="bad">{banner}</Note> : notice ? <Note level="bad">{notice}</Note> : null}
          <LoginField
            id="fp-email"
            label="อีเมล"
            type="email"
            inputMode="email"
            autoComplete="username"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            disabled={busy}
          />
          <LoginField
            id="fp-password"
            label="รหัสผ่าน"
            labelAction={
              <button
                className="lg-forgot"
                type="button"
                disabled={busy}
                onClick={() => {
                  setResetEmail(email)
                  setResetError(undefined)
                  setView('reset')
                }}
              >
                ลืมรหัสผ่าน?
              </button>
            }
            type={reveal ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="รหัสผ่านของคุณ"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            disabled={busy}
            trailing={
              <button
                className="lg-eye"
                type="button"
                disabled={busy}
                aria-pressed={reveal}
                aria-label={reveal ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setReveal((r) => !r)}
              >
                <Icon name="eye" size={18} style={reveal ? 'duo' : 'line'} tone={reveal ? 'blue' : undefined} />
              </button>
            }
          />
          <Button variant="primary" type="submit" full className="lg-submit" busy={busy} busyText="กำลังเข้าสู่ระบบ…">
            เข้าสู่ระบบ
          </Button>
        </form>
      )}

      {view === 'reset' && (
        <form className="lg-card" aria-label="ตั้งรหัสผ่านใหม่" aria-busy={busy || undefined} noValidate onSubmit={onReset}>
          <div className="lg-head">
            <div className="lg-head-row">
              <button className="lg-back" type="button" aria-label="ย้อนกลับ" disabled={busy} onClick={() => setView('login')}>
                <Icon name="back" size={20} style="line" />
              </button>
              <h1>ตั้งรหัสผ่านใหม่</h1>
            </div>
            <p>กรอกอีเมลของบัญชี เราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปให้</p>
          </div>
          <LoginField
            id="fp-remail"
            label="อีเมล"
            type="email"
            inputMode="email"
            autoComplete="username"
            placeholder="name@example.com"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            error={resetError}
            disabled={busy}
          />
          <Button variant="primary" type="submit" full className="lg-submit" busy={busy} busyText="กำลังส่งลิงก์…">
            ส่งลิงก์ตั้งรหัสผ่าน
          </Button>
          <button className="lg-link-center" type="button" disabled={busy} onClick={() => setView('login')}>
            กลับไปเข้าสู่ระบบ
          </button>
        </form>
      )}

      {view === 'sent' && (
        <div className="lg-card" role="region" aria-label="ส่งลิงก์แล้ว">
          <div className="lg-mail-circ">
            <Icon name="mail" size={28} style="duo" tone="blue" />
          </div>
          <div className="lg-head lg-sent-head">
            <h1>ส่งลิงก์แล้ว</h1>
          </div>
          <p className="lg-sent-text">
            {`ถ้า ${sentTo} มีบัญชีอยู่ จะได้อีเมลภายในไม่กี่นาที ถ้าไม่เห็น ลองดูในกล่องจดหมายขยะ`}
          </p>
          <Button variant="primary" full className="lg-submit" onClick={() => setView('login')}>
            กลับไปเข้าสู่ระบบ
          </Button>
          {resendIn > 0 ? (
            <span className="lg-countdown" role="status">{`ส่งอีกครั้งได้ใน ${resendIn} วินาที`}</span>
          ) : (
            <button className="lg-link-center" type="button" onClick={resend}>
              ส่งอีกครั้ง
            </button>
          )}
        </div>
      )}
    </AuthShell>
  )
}
```

- [ ] **Step 3: Rewrite `frontend-app/src/screens/login/SetPasswordScreen.tsx`**

```tsx
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useGuestTheme } from '@/app/guestTheme'
import { LoginError } from '@/tb/auth'
import { useTb } from '@/tb/context'
import type { TbUser } from '@/tb/types'
import { Button } from '@/ui/Button'
import { Note } from '@/ui/Note'
import { useReducedMotion } from '@/ui/useReducedMotion'
import { AuthShell, LoginField } from './fields'
import { validateNewPassword } from './validate'

export function SetPasswordScreen({ mode, onSignedIn }: { mode: 'activate' | 'reset'; onSignedIn: (u: TbUser) => void }) {
  const tb = useTb()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const { theme, toggle } = useGuestTheme()
  const [params] = useSearchParams()
  const token = params.get(mode === 'activate' ? 'activateToken' : 'resetToken')
  const [minLen, setMinLen] = useState(6)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    let live = true
    void tb.passwordPolicy().then((p) => {
      if (live) setMinLen(p.minimumLength)
    })
    return () => {
      live = false
    }
  }, [tb])

  const title = mode === 'activate' ? 'ตั้งรหัสผ่านของบัญชี' : 'ตั้งรหัสผ่านใหม่'

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!token || busy) return
    const errs = validateNewPassword(password, confirm, minLen)
    setErrors(errs)
    setBanner(null)
    if (errs.password || errs.confirm) return
    setBusy(true)
    try {
      const user = mode === 'activate' ? await tb.activate(token, password) : await tb.resetPassword(token, password)
      if (!mounted.current) return
      onSignedIn(user)
      navigate('/', { replace: true })
    } catch (err) {
      if (!mounted.current) return
      const kind = err instanceof LoginError ? err.kind : 'server'
      setBanner(
        kind === 'network'
          ? 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง'
          : kind === 'server'
            ? 'ระบบขัดข้อง ตั้งรหัสผ่านไม่ได้ตอนนี้ ลองอีกครั้ง'
            : 'ลิงก์นี้หมดอายุหรือรหัสผ่านใช้ไม่ได้ ขอลิงก์ใหม่ แล้วลองอีกครั้ง',
      )
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  return (
    <AuthShell theme={theme} onToggleTheme={toggle} motion={!reduced} screen="set-password">
      {!token ? (
        <div className="lg-card" role="region" aria-label={title}>
          <div className="lg-head">
            <h1>{title}</h1>
          </div>
          <Note level="bad">
            {'ลิงก์นี้ใช้ไม่ได้ ขอลิงก์ใหม่จากผู้ติดตั้ง หรือกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ'}
          </Note>
          <Link className="btn btnp full lg-submit" to="/login" style={{ textDecoration: 'none' }}>
            ไปหน้าเข้าสู่ระบบ
          </Link>
        </div>
      ) : (
        <form className="lg-card" aria-label={title} aria-busy={busy || undefined} noValidate onSubmit={onSubmit}>
          <div className="lg-head">
            <h1>{title}</h1>
            <p>{`ตั้งรหัสผ่านอย่างน้อย ${minLen} ตัว แล้วใช้เข้าสู่ระบบครั้งต่อไป`}</p>
          </div>
          {banner && <Note level="bad">{banner}</Note>}
          <LoginField
            id="fp-new"
            label="รหัสผ่านใหม่"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            disabled={busy}
          />
          <LoginField
            id="fp-confirm"
            label="พิมพ์รหัสผ่านอีกครั้ง"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
            disabled={busy}
          />
          <Button variant="primary" type="submit" full className="lg-submit" busy={busy} busyText="กำลังตั้งรหัสผ่าน…">
            ตั้งรหัสผ่านและเข้าสู่ระบบ
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
```

- [ ] **Step 4: Delete obsolete Koi/Gold files & clean up `pwa.ts` + `arch.test.ts`**

Delete:
- `frontend-app/src/styles/login.css`
- `frontend-app/src/screens/login/PondWater.tsx`
- `frontend-app/src/screens/login/water.ts`
- `frontend-app/src/screens/login/LoginIcon.tsx`

Wait: verify `frontend-app/public/koi.jpg` is unreferenced (only referenced in `pwa.ts` and deleted files), then remove `'koi.jpg',` from `frontend-app/src/pwa.ts` line 8 (leave `frontend-app/public/koi.jpg` removal optional or remove it too if zero references exist). Leave `design/opendesign/koi.jpg` untouched.

In `frontend-app/src/arch.test.ts`, remove `'screens/login/LoginIcon.tsx',` from `ALLOWED_SCREEN_SVGS`.

- [ ] **Step 5: Check `Button` busy state compatibility**

Note: `<Button busy={busy}>` uses `aria-disabled="true"` (NOT HTML `disabled` attribute) to keep focus mid-save! Check tests (`login.test.tsx` line 91 & `e2e/helpers.ts` `expectSettled`):
- In `login.test.tsx`, `expect(btn).toHaveAttribute('aria-disabled', 'true')` (or `aria-busy="true"`).
- In `e2e/helpers.ts`, `expectSettled` checks `toBeEnabled()`, `toHaveText(name)`, `not.toHaveAttribute('aria-busy', /.+/)`, and ancestor `<form>` `not.toHaveAttribute('aria-busy', /.+/)` — all pass cleanly when `busy` clears!

- [ ] **Step 6: Run typecheck + guard (except updated CSS tests)**

Run (in `frontend-app/`): `npm run typecheck; npx vitest run src/arch.test.ts src/styles/fTokens.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add -A frontend-app/src/screens/login frontend-app/src/styles/login.css frontend-app/src/pwa.ts frontend-app/src/arch.test.ts
git commit -m "feat(frontend): implement Concept B minimal centered login and remove Koi/Gold assets"
```

---

### Task 5: Update Unit, Style, and E2E Tests

**Files:**
- Modify: `frontend-app/src/styles/css.test.ts`
- Modify: `frontend-app/src/styles/textScale.test.ts`
- Modify: `frontend-app/src/screens/login/fields.test.tsx`
- Modify: `frontend-app/src/screens/login/login.test.tsx`
- Modify: `frontend-app/e2e/helpers.ts`
- Modify: `frontend-app/e2e/login.spec.ts`
- Modify: `frontend-app/e2e/bench.spec.ts:340-348`
- Modify: `frontend-app/e2e/layout.spec.ts:194-309`

- [ ] **Step 1: Update `frontend-app/src/styles/css.test.ts`**

Replace `.lg` Koi/Gold checks with `.f` login CSS checks:

```ts
import { readFileSync } from 'node:fs'

const loginCss = readFileSync('src/styles/f/login.css', 'utf8')

test('the login brand logo always fits the screen width', () => {
  expect(loginCss).toMatch(/\.f \.lg-brand \.brand-img\s*\{[^}]*width:\s*min\(6\.75rem,\s*[\d.]+vw\)/)
  expect(loginCss).toMatch(/\.f \.f-splash-logo\s*\{[^}]*width:\s*min\(8rem,\s*[\d.]+vw\)/)
})

test('a login input fills its min-height box, so the whole box takes the tap', () => {
  const inp = loginCss.match(/\.f \.lg-field-wrap \.inp input\s*\{([^}]*)\}/)![1]
  expect(inp).toMatch(/align-self:\s*stretch/)
  expect(inp).not.toMatch(/height:\s*100%/)
})

test('only the account e-mail class uses anywhere wrapping', () => {
  const base = readFileSync('src/styles/f/base.css', 'utf8')
  expect(base).toMatch(/\.f \.nb\s*\{[^}]*display:\s*inline-block/)
  expect(base).not.toMatch(/\.f \.nb\s*\{[^}]*overflow-wrap/)
})
```

- [ ] **Step 2: Update `frontend-app/src/styles/textScale.test.ts`**

Line 7: remove `'src/styles/login.css',` (already scanned via `fSheets`).
Lines 50–58: update holders check to scan `src/styles/f/login.css` for `.f .lg-submit`, `.f .lg-field-wrap .inp`, `.f .lg-forgot`, `.f .lg-link-center`, `.f .lg-eye`, `.f .lg-back`, `.f .lg-theme-btn`:

```ts
test('login text holders use minimum height, not a fixed one', () => {
  const loginCss = read('src/styles/f/login.css')
  const holders = ['.f .lg-submit', '.f .lg-field-wrap .inp', '.f .lg-forgot', '.f .lg-link-center', '.f .lg-eye', '.f .lg-back', '.f .lg-theme-btn']
  for (const sel of holders) {
    const rs = rules(loginCss).filter((r) => r.selector.split(',').map((s) => s.trim()).includes(sel))
    expect(rs.length, sel).toBeGreaterThan(0)
    for (const r of rs) expect(decl(r.body, 'height'), `${sel} { ${r.body} }`).toEqual([])
  }
})
```

- [ ] **Step 3: Update `frontend-app/src/screens/login/fields.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthShell, LoginField } from './fields'

describe('AuthShell and LoginField', () => {
  it('renders both theme-aware brand logo variants and toggles theme', async () => {
    const onToggle = vi.fn()
    const { container } = render(
      <AuthShell theme="light" onToggleTheme={onToggle} motion screen="login">
        <p>form</p>
      </AuthShell>,
    )
    expect(container.querySelector('.f')).toHaveAttribute('data-theme', 'light')
    expect(container.querySelectorAll('.lg-brand img')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'สลับเป็นธีมมืด' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'สลับเป็นธีมมืด' }))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('links error message via aria-describedby and aria-invalid', () => {
    render(<LoginField id="fp-email" label="อีเมล" value="" onChange={() => {}} error="กรอกอีเมล" />)
    const input = screen.getByLabelText('อีเมล')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'fp-email-err')
    expect(screen.getByText('กรอกอีเมล')).toBeInTheDocument()
  })
})
```

- [ ] **Step 4: Update `frontend-app/src/screens/login/login.test.tsx`**

Key updates:
- Remove `openSheet()` — `/login` renders the form immediately on mount.
- Clear `localStorage` in `beforeEach`.
- Test brand logo, direct form, empty validation, wrong password / locked / network banners, busy disabled fields & `aria-busy` submit button, success transition `.lg-entering` overlay with motion, immediate navigation with reduced motion, password reveal/hide, reset/sent flow + 60s countdown, `SetPasswordScreen` activate/reset/policy/no-token, theme toggle light ↔ dark persisted to `fp.guest.theme`, zero `vitest-axe` violations in both Light and Dark themes!

- [ ] **Step 5: Update E2E helpers & specs**

In `frontend-app/e2e/helpers.ts`:
```ts
export async function openLogin(page: Page) {
  await page.goto('/')
  await expect(loginButton(page)).toBeVisible()
}
```
(No extra click needed because `/login` opens directly to the form.)

In `frontend-app/e2e/login.spec.ts`:
- Line 107: `page.locator('.lerr')` → `page.locator('.fmsg.err')`
- Line 134: `document.querySelector('main.lg')` → `document.querySelector('[data-screen="login"]')`
- Line 149: `await expect(page.getByText('ดูแลบ่อปลาคาร์ปของคุณ')).toBeVisible()` → `await expect(page.getByRole('heading', { name: 'เข้าสู่ระบบ' })).toBeVisible()`
- Line 96: keep checking `page.getByRole('button', { name: 'กำลังเข้าสู่ระบบ…' })` (note: update from `toBeDisabled()` to `toHaveAttribute('aria-disabled', 'true')` if `Button` uses `aria-disabled`).

In `frontend-app/e2e/bench.spec.ts` lines 344–347:
```ts
  const names = await page.locator('[data-screen="login"] *').evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName).filter((n) => n !== 'none'))
  expect(names, 'login: computed animation-name of every element').toEqual([])
  expect(await running(page), 'login: running animations').toEqual([])
```

In `frontend-app/e2e/layout.spec.ts`:
- L7 (lines 195–201): remove `await loginButton(page).click()` before reading the inputs, and change `.closest('.lc')` → `.closest('.inp')`.
- L9 (lines 213–226): remove `.welcome`/`.glass` checks and pre-click; check `.lg-brand` sits above `.lg-card` (`card.top >= brand.bottom`) and both `#fp-email` and submit button scroll into view cleanly.
- L8 (line 249), L10 (line 287), L11 (line 305): remove the redundant `await loginButton(page).click()` before filling email/password (since `/login` opens directly to the form).

- [ ] **Step 6: Run Fast Gate verification**

Run (in `frontend-app/`):
```powershell
npm run typecheck; if ($LASTEXITCODE -eq 0) { npm run lint }; if ($LASTEXITCODE -eq 0) { npm run guard }; if ($LASTEXITCODE -eq 0) { npx vitest run src/app/guestTheme.test.ts src/screens/login/ src/styles/textScale.test.ts }; if ($LASTEXITCODE -eq 0) { npm run build }; if ($LASTEXITCODE -eq 0) { npm run size }
```
Expected: All PASS, bundle stays well under `250 KB` gzip.

- [ ] **Step 7: Commit**

```bash
git add frontend-app/src/styles/css.test.ts frontend-app/src/styles/textScale.test.ts frontend-app/src/screens/login/fields.test.tsx frontend-app/src/screens/login/login.test.tsx frontend-app/e2e/helpers.ts frontend-app/e2e/login.spec.ts frontend-app/e2e/bench.spec.ts frontend-app/e2e/layout.spec.ts
git commit -m "test(frontend): update unit, style, and e2e tests for Concept B login"
```

---

### Task 6: Update Living Docs (`history.md` & `map.md`) & Final Verification Offer

**Files:**
- Modify: `docs/frontend/history.md`
- Modify: `docs/frontend/map.md`

- [ ] **Step 1: Add ADR entry to `docs/frontend/history.md`**

Add at top of `## บันทึกการตัดสินใจ (เรียงจากใหม่ไปเก่า)`:
`- **[2026-12-25] UI/UX · ย้ายหน้า Login, SetPassword และ Splash จาก Koi/Gold มาเป็น F Design System (Concept B · Minimalist Centered Card):** ถอดสไตล์แยก .lg / koi.jpg / WebGL water canvas / gold bloom ออกทั้งหมด แล้วใช้การ์ดเดียวตรงกลางบนพื้นตารางบางๆ พร้อม <BrandLogo /> เหนือการ์ด, ปุ่มสลับธีม Light/Dark มุมขวาบน (เก็บค่าเฉพาะ fp.guest.theme ไม่ชนกับบัญชี ThingsBoard), เปิดมาเจอฟอร์มเข้าสู่ระบบทันที (ตัดหน้า Welcome ชั้นแรก), และหน้าโหลด Branded Splash (โลโก้ + แถบโหลดเส้นบางสีน้ำเงิน) ทั้งใน index.html boot shell, <Splash> และ transition หลังล็อกอิน (~300ms เคารพ reduced-motion) — สเปก: 2026-12-24-f-login-and-splash-design.md`

- [ ] **Step 2: Update `docs/frontend/map.md`**

Update `src/index.css`, `src/app/` (`guestTheme.ts`), `src/screens/login/` (`LoginScreen.tsx`, `SetPasswordScreen.tsx`, `fields.tsx`, `validate.ts`), and `src/styles/f/` (add `login.css`, remove `login.css` standalone mention).

- [ ] **Step 3: Commit docs**

```bash
git add docs/frontend/history.md docs/frontend/map.md
git commit -m "docs(frontend): update map and history for F-theme Concept B login"
```
