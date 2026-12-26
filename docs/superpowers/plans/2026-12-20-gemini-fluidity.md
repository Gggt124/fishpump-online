# Gemini-Style Fluidity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give `frontend-app/` calm, native-app fluidity modeled on `https://gemini.google.com/app`: a persistent `AppShell` with GPU-composited `BottomNav .pill` and per-route scroll memory, M3-style asymmetric enter/exit CSS transitions (zero new dependencies), and idle/intent TanStack Query data prefetching for customer `/alerts` and `/graph` (exact last-viewed `(kind, range)`).

**Architecture:** Extract `DelayedFallback` for cycle-free lazy route boundaries, add 4 M3 motion tokens scaled by `--m`, add a tiny pure-presentation `usePresence` hook for overlay exits (`Sheet`/`Drawer`/`Dialog`/`Popover`/`DetailHost`), hoist `AppShell` into a `PersistentShellLayout` fed by a ref-stabilized `ShellChromeContext` (with inline `<AppShell>` fallback for isolated tests), persist graph `kind` alongside `range` in `sessionStorage`, and share `useGraphData` query-option builders with a new `dataPrefetch.ts` helper triggered on idle and tab intent inside `CustomerF`.

**Tech Stack:** React 19.3, React Router 8.5, TanStack Query 5, TypeScript 7, Vite 8, Vitest 5 + Testing Library + `vitest-axe`, `oxlint`, pure token-driven CSS under `.f`.

**Spec:** [`docs/superpowers/specs/2026-12-20-gemini-fluidity-design.md`](../specs/2026-12-20-gemini-fluidity-design.md)

## Global Constraints

- Edit **only** `frontend-app/` and tracking docs under `docs/`; `firmware/`, `thingsboard/`, and `notify/` are read-only.
- Stay on branch `feature/frontend-app-3a` (no new branch/worktree, no unprompted push/merge/PR).
- **Never** stage `frontend-app/e2e/zz-shots.spec.ts`, `frontend-app/dist/`, `firmware/.vscode/settings.json`, `.claude/launch.json`, `.superpowers/`, or `design/`. Never run `git stash`, `git reset`, or `git checkout --`.
- **Zero** new npm dependencies; do **not** import the `motion` package. Keep `npm run size` initial entry JS under `250 KB` gzip (baseline: `234.25 KB`).
- **Zero** `localStorage`/`IndexedDB` persistence of sensor telemetry or `currentUser` (`sessionStorage` stores only graph UI preference strings `fp.range` and `fp.graphKind`).
- **Design tokens only:** never hardcode `#hex`/`rgb()`/`rgba()`/`hsl()`/`hsla()` or Tailwind colour utilities in `src/ui/`, `src/screens/`, or `src/styles/f/*.css` outside `tokens.css`; never hand-edit `src/styles/f/tokens.css` (regenerate via `UPDATE_TOKENS=1 npx vitest run src/styles/fTokens.test.ts`); every rule in `styles/f/*.css` starts with `.f`; zero `!important`; zero width media queries for layout; keep hover inside `@media (hover: hover)`; phone tap targets `>= 44 px`.
- **Motion safety:** every animation/transition duration multiplies `--m` so `data-motion="off"` and `prefers-reduced-motion: reduce` snap to zero motion.
- **Layer boundaries (`src/arch.test.ts`):** `src/ui/` stays pure presentation (only `@/settings/useDisplay` and `@/app/layout` allowed outside `src/ui/`); query keys built only in `src/app/queryKeys.ts`; `fetch`/`WebSocket` only in `src/tb/` and `src/notify/client.ts`.
- **Shell environment:** Windows PowerShell 5.1 (no `&&`/`||` chaining; run `npm`/`npx` inside `frontend-app/`; on Windows sandbox quirks, `git add`/`git commit` and `npm run build` may need `BypassSandbox: true`, and `vitest` may print `EPERM` noise and exit `1` even when all tests pass — inspect exact test counts).
- **Comments & commits:** English; conversations & summaries in Thai.

---

## File Structure

- **Create:**
  - `frontend-app/src/app/DelayedFallback.tsx` — shared cycle-free delayed Suspense fallback
  - `frontend-app/src/ui/usePresence.ts` — pure presentation exit-presence hook
  - `frontend-app/src/ui/usePresence.test.tsx` — unit tests for `usePresence`
  - `frontend-app/src/app/shells/ShellChromeContext.tsx` — persistent chrome registration, `PersistentShellLayout`, `RouteMotionStage`, and per-route scroll memory
  - `frontend-app/src/app/shells/ShellChromeContext.test.tsx` — persistent shell DOM identity, chrome registration, scroll memory, and standalone fallback tests
  - `frontend-app/src/app/dataPrefetch.ts` — customer idle & intent TanStack Query prefetch helpers
  - `frontend-app/src/app/dataPrefetch.test.ts` — unit tests for `dataPrefetch`
- **Modify:**
  - `frontend-app/src/styles/tokens.ts` (+ regenerate `frontend-app/src/styles/f/tokens.css`) — add `enter`, `exit`, `panel-exit`, `std` motion tokens
  - `frontend-app/src/ui/Sheet.tsx`, `Drawer.tsx`, `Dialog.tsx`, `Popover.tsx` — integrate `usePresence` + `data-closing` + immediate trap/scroll-lock release
  - `frontend-app/src/styles/f/overlay.css` — add M3 enter/exit keyframes and `[data-closing]` rules
  - `frontend-app/src/ui/Toast.tsx` — add exit phase with `data-closing` (phone `max === 1` replaces immediately)
  - `frontend-app/src/ui/Tabs.tsx` — add sliding `.tind` indicator with `data-ready` measurement and fallback
  - `frontend-app/src/styles/f/status.css` — Toast enter/exit keyframes, diagonal `-65deg` 2s shimmer
  - `frontend-app/src/styles/f/controls.css` — sliding `.tind` indicator + fallback `::before`, `.abtn` background transition
  - `frontend-app/src/styles/f/list.css` — tactile `background var(--t-fast)` transition on `.row.act`, `.opt`, `.dv2.act`, `.tr.act`
  - `frontend-app/src/styles/f/shell.css` — `scrollbar-gutter: stable` on `.shmain`, GPU `transform` `.pill` + `::before`, `.rm-fade`/`.rm-push`/`.rm-pop` keyframes, nav item background transitions
  - `frontend-app/src/app/shells/ShellContext.tsx` — add optional `onIntentData?: (path: string) => void`
  - `frontend-app/src/app/shells/AppShell.tsx` — accept optional `mainRef?: RefObject<HTMLElement | null>`, call `onIntentData` on intent
  - `frontend-app/src/app/frames.tsx` — add `ShellFrame`, register chrome in `PageFrame`/`DetailFrame`/`FormFrame`/`SettingsFrame` when inside `PersistentShellLayout`, add desktop `DetailHost` exit presence
  - `frontend-app/src/screens/settings/SettingsShell.tsx` — switch `<AppShell>` → `<ShellFrame>`, wrap desktop `<Outlet />` in `<div key={pathname} className="rm-fade">`
  - `frontend-app/src/screens/shop/AddPondScreen.tsx` — switch `<AppShell>` → `<ShellFrame>`
  - `frontend-app/src/screens/shop/ShopSettingsScreen.tsx` — switch `<AppShell>` → `<ShellFrame>`, wrap desktop `<Outlet />` in `<div key={pathname} className="rm-fade">`
  - `frontend-app/src/app/shells/ShopF.tsx` — wrap inner `<Suspense>` fallback with `<DelayedFallback delayMs={180}>`
  - `frontend-app/src/app/routes.tsx` — re-export `DelayedFallback`, wrap customer & shop routes with `<PersistentShellLayout />` (leaving `/start` and `/graph/full` outside)
  - `frontend-app/src/screens/alerts/AlertsScreen.tsx` — wrap tab body in `<div key={tab} className="rm-fade">`
  - `frontend-app/src/screens/graph/graphHelpers.ts` — add `KIND_KEY`, `parseKindOrNull`, `savedKind`, `saveKind`, `resolveKind`
  - `frontend-app/src/screens/graph/GraphScreen.tsx` — use `resolveKind`/`saveKind`, wrap metric/range body in `<div key={`${kind}:${range}`} className="rm-fade">`
  - `frontend-app/src/screens/graph/GraphFullScreen.tsx` — use `resolveKind`
  - `frontend-app/src/pond/useGraphData.ts` — export `waterGraphQueryOptions`, `powerGraphQueryOptions`, `powerLinesGraphQueryOptions`, `runs24GraphQueryOptions`, `runsDailyGraphQueryOptions`
  - `frontend-app/src/app/shells/CustomerF.tsx` — wire idle prefetch (skip `/start`, `!staff` only, `saveData` guard) + `onIntentData`
  - Tests updated: `src/ui/controls.test.tsx`, `src/ui/status.test.tsx`, `src/screens/graph/graph.test.tsx`

---

### Task 1: Motion Tokens & Shared `DelayedFallback`

**Files:**
- Modify: `frontend-app/src/styles/tokens.ts:143-150`
- Regenerate: `frontend-app/src/styles/f/tokens.css` (via `UPDATE_TOKENS=1 npx vitest run src/styles/fTokens.test.ts`)
- Create: `frontend-app/src/app/DelayedFallback.tsx`
- Modify: `frontend-app/src/app/routes.tsx:1-58`
- Test: `frontend-app/src/styles/fTokens.test.ts`, `frontend-app/src/app/routes.test.tsx`

**Interfaces:**
- Produces CSS custom properties: `--t-enter`, `--t-exit`, `--t-panel-exit`, `--t-std` (all multiplied by `--m`).
- Produces component: `export function DelayedFallback({ delayMs = 180, children }: { delayMs?: number; children: ReactNode })` from `@/app/DelayedFallback` (re-exported from `@/app/routes`).

- [ ] **Step 1: Add the failing assertion to `src/styles/fTokens.test.ts`**

Append inside `frontend-app/src/styles/fTokens.test.ts`:

```ts
test('m3 fluidity motion tokens exist and scale by --m', () => {
  const css = renderTokensCss()
  expect(css).toContain('--t-enter:calc(var(--m) * .16s) cubic-bezier(.05,.7,.1,1)')
  expect(css).toContain('--t-exit:calc(var(--m) * .11s) cubic-bezier(.3,0,.8,.15)')
  expect(css).toContain('--t-panel-exit:calc(var(--m) * .18s) cubic-bezier(.3,0,.8,.15)')
  expect(css).toContain('--t-std:calc(var(--m) * .26s) cubic-bezier(.2,0,0,1)')
})
```

- [ ] **Step 2: Run the token test to verify RED**

Run (in `frontend-app/`): `npx vitest run src/styles/fTokens.test.ts`
Expected: FAIL — `--t-enter` missing.

- [ ] **Step 3: Update `tokens.ts`, regenerate `tokens.css`, extract `DelayedFallback.tsx`, and re-export from `routes.tsx`**

Edit `frontend-app/src/styles/tokens.ts`:

```ts
  // doc 1 10: full transition strings, every duration times --m
  motion: {
    fast: 'calc(var(--m) * .18s) ease-out',
    base: 'calc(var(--m) * .2s) ease',
    move: 'calc(var(--m) * .26s) cubic-bezier(.3,.8,.3,1)',
    panel: 'calc(var(--m) * .28s) cubic-bezier(.2,.8,.2,1)',
    enter: 'calc(var(--m) * .16s) cubic-bezier(.05,.7,.1,1)',
    exit: 'calc(var(--m) * .11s) cubic-bezier(.3,0,.8,.15)',
    'panel-exit': 'calc(var(--m) * .18s) cubic-bezier(.3,0,.8,.15)',
    std: 'calc(var(--m) * .26s) cubic-bezier(.2,0,0,1)',
  } as Record<string, string>,
```

Create `frontend-app/src/app/DelayedFallback.tsx`:

```tsx
import { useEffect, useState, type ReactNode } from 'react'

/** Delays rendering a Suspense fallback so fast lazy chunk loads never flash loading text. */
export function DelayedFallback({ delayMs = 180, children }: { delayMs?: number; children: ReactNode }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setShow(true), delayMs)
    return () => window.clearTimeout(id)
  }, [delayMs])
  return show ? <>{children}</> : null
}
```

In `frontend-app/src/app/routes.tsx`:
- Remove `useState` from line 1 import (no longer needed in `routes.tsx`).
- Import `{ DelayedFallback } from './DelayedFallback'` and add `export { DelayedFallback }` beside `export { preloadMainRoutes, preloadRouteForPath, shouldPreloadRoutes }`.
- Delete the local `DelayedFallback` function definition.

Regenerate `tokens.css` (PowerShell):
Run (in `frontend-app/`): `$env:UPDATE_TOKENS='1'; npx vitest run src/styles/fTokens.test.ts`
Expected: PASS (regenerates `src/styles/f/tokens.css`).

- [ ] **Step 4: Re-run token + routes tests cleanly**

Run (in `frontend-app/`): `Remove-Item Env:UPDATE_TOKENS -ErrorAction SilentlyContinue; npx vitest run src/styles/fTokens.test.ts src/app/routes.test.tsx`
Expected: PASS (all tests in both files pass).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/styles/tokens.ts frontend-app/src/styles/f/tokens.css frontend-app/src/styles/fTokens.test.ts frontend-app/src/app/DelayedFallback.tsx frontend-app/src/app/routes.tsx
git commit -m "feat(frontend): add M3 motion tokens and extract DelayedFallback"
```

---

### Task 2: `usePresence` Hook & Overlay Exit Animations (`Sheet`, `Drawer`, `Dialog`, `Popover`)

**Files:**
- Create: `frontend-app/src/ui/usePresence.ts`
- Create: `frontend-app/src/ui/usePresence.test.tsx`
- Modify: `frontend-app/src/ui/Sheet.tsx`
- Modify: `frontend-app/src/ui/Drawer.tsx`
- Modify: `frontend-app/src/ui/Dialog.tsx`
- Modify: `frontend-app/src/ui/Popover.tsx`
- Modify: `frontend-app/src/styles/f/overlay.css`

**Interfaces:**
- Produces:
  - `export function canAnimateMotion(): boolean` (checks `typeof Element !== 'undefined' && typeof Element.prototype.getAnimations === 'function'` and `!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches`)
  - `export function usePresence(open: boolean, exitMs: number): { mounted: boolean; closing: boolean }`
- Used by Task 3 (`Toast.tsx`) and Task 5 (`DetailHost` in `frames.tsx`).
- Every `animation:` declaration in `overlay.css` MUST include `--m` or `--t-` (asserted by `overlays.test.tsx`).

- [ ] **Step 1: Write failing tests in `frontend-app/src/ui/usePresence.test.tsx`**

```tsx
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePresence } from './usePresence'

const origGetAnimations = Element.prototype.getAnimations

afterEach(() => {
  vi.useRealTimers()
  if (origGetAnimations) {
    Object.defineProperty(Element.prototype, 'getAnimations', { configurable: true, value: origGetAnimations })
  } else {
    Reflect.deleteProperty(Element.prototype, 'getAnimations')
  }
})

function enableAnimations() {
  Object.defineProperty(Element.prototype, 'getAnimations', { configurable: true, value: () => [] })
}

describe('usePresence', () => {
  it('unmounts immediately when Element.prototype.getAnimations is unavailable (jsdom)', () => {
    Reflect.deleteProperty(Element.prototype, 'getAnimations')
    const { result, rerender } = renderHook(({ open }) => usePresence(open, 180), { initialProps: { open: true } })
    expect(result.current).toEqual({ mounted: true, closing: false })
    rerender({ open: false })
    expect(result.current).toEqual({ mounted: false, closing: false })
  })

  it('unmounts immediately when prefers-reduced-motion is reduce', () => {
    enableAnimations()
    const orig = window.matchMedia
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({
      matches: q.includes('prefers-reduced-motion'),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
      onchange: null,
    }))
    try {
      const { result, rerender } = renderHook(({ open }) => usePresence(open, 180), { initialProps: { open: true } })
      rerender({ open: false })
      expect(result.current).toEqual({ mounted: false, closing: false })
    } finally {
      window.matchMedia = orig
    }
  })

  it('keeps mounted with closing=true during exitMs then unmounts', () => {
    vi.useFakeTimers()
    enableAnimations()
    const { result, rerender } = renderHook(({ open }) => usePresence(open, 180), { initialProps: { open: true } })
    rerender({ open: false })
    expect(result.current).toEqual({ mounted: true, closing: true })
    act(() => { vi.advanceTimersByTime(179) })
    expect(result.current).toEqual({ mounted: true, closing: true })
    act(() => { vi.advanceTimersByTime(1) })
    expect(result.current).toEqual({ mounted: false, closing: false })
  })

  it('cancels exit cleanly if reopened before exitMs finishes', () => {
    vi.useFakeTimers()
    enableAnimations()
    const { result, rerender } = renderHook(({ open }) => usePresence(open, 180), { initialProps: { open: true } })
    rerender({ open: false })
    expect(result.current).toEqual({ mounted: true, closing: true })
    act(() => { vi.advanceTimersByTime(80) })
    rerender({ open: true })
    expect(result.current).toEqual({ mounted: true, closing: false })
    act(() => { vi.advanceTimersByTime(300) })
    expect(result.current).toEqual({ mounted: true, closing: false })
  })
})
```

- [ ] **Step 2: Run `usePresence.test.tsx` to verify RED**

Run (in `frontend-app/`): `npx vitest run src/ui/usePresence.test.tsx`
Expected: FAIL — cannot resolve `./usePresence`.

- [ ] **Step 3: Implement `usePresence.ts`, update `Sheet.tsx`, `Drawer.tsx`, `Dialog.tsx`, `Popover.tsx`, and `overlay.css`**

Create `frontend-app/src/ui/usePresence.ts`:

```ts
import { useEffect, useState, type RefObject } from 'react'

/** Returns true only when the browser has Web Animations and reduced motion is not requested. */
export function canAnimateMotion(): boolean {
  if (typeof window === 'undefined' || typeof Element === 'undefined') return false
  if (typeof Element.prototype.getAnimations !== 'function') return false
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false
  }
  return true
}

/** Keeps an overlay/toast mounted for `exitMs` while `closing` is true so CSS exit animations play cleanly. */
export function usePresence(
  open: boolean,
  exitMs: number,
  rootRef?: RefObject<HTMLElement | null>,
): { mounted: boolean; closing: boolean } {
  const [prevOpen, setPrevOpen] = useState(open)
  const [stayMounted, setStayMounted] = useState(open)

  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setStayMounted(true)
    } else if (exitMs <= 0 || !canAnimateMotion()) {
      setStayMounted(false)
    }
  }

  const closing = !open && stayMounted

  useEffect(() => {
    if (!closing) return
    const motionOff = rootRef?.current?.closest('.f[data-motion="off"]') !== null && rootRef?.current !== null && rootRef?.current !== undefined
    if (exitMs <= 0 || !canAnimateMotion() || motionOff) {
      setStayMounted(false)
      return
    }
    const id = window.setTimeout(() => setStayMounted(false), exitMs)
    return () => window.clearTimeout(id)
  }, [closing, exitMs, rootRef])

  return { mounted: open || stayMounted, closing }
}
```

Update `frontend-app/src/ui/Sheet.tsx`:
- Import `usePresence` from `./usePresence`.
- `const exitMs = phone ? 180 : 110`.
- Call `const { mounted, closing } = usePresence(open, exitMs)` in `Sheet` (or pass `closing` into `SheetBody`; wait: to check `data-motion="off"` accurately on `ref`, keep `const ref = useRef<HTMLDivElement>(null)` in `Sheet` OR pass `closing` down — even simpler: call `usePresence(open, exitMs, ref)` inside `Sheet` with `ref` attached to `.sheet` inside `SheetBody`!).
- Update `Sheet.tsx`:

```tsx
import { useId, useRef, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { useLayout } from '@/app/layout'
import { OverlayPortal } from './overlayLayer'
import { useFocusTrap, useScrollLock } from './useFocusTrap'
import { usePresence } from './usePresence'

/** Swipe down this far (px) on the handle to close. */
const SWIPE = 64

/** Doc 2 8.1. A bottom sheet on the phone; from 768 up (`!== 'phone'`) the same box is a 460 window in the middle,
 *  with no handle (doc 3 section 2). The shape comes from the root class in overlay.css; `data-form` only names it. */
export function Sheet({ open, onClose, title, children, footer }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  const phone = useLayout() === 'phone'
  const ref = useRef<HTMLDivElement>(null)
  const { mounted, closing } = usePresence(open, phone ? 180 : 110, ref)
  if (!mounted) return null
  return (
    <SheetBody panelRef={ref} closing={closing} phone={phone} onClose={onClose} title={title} footer={footer}>
      {children}
    </SheetBody>
  )
}

function SheetBody({ panelRef, closing, phone, onClose, title, children, footer }: {
  panelRef: RefObject<HTMLDivElement | null>
  closing: boolean
  phone: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  const id = useId()
  const startY = useRef<number | null>(null)
  useFocusTrap(panelRef, !closing, onClose)
  useScrollLock(!closing)

  const down = (e: PointerEvent) => {
    if (phone && !closing) startY.current = e.clientY
  }
  const up = (e: PointerEvent) => {
    const from = startY.current
    startY.current = null
    if (!closing && from !== null && e.clientY - from >= SWIPE) onClose()
  }

  return (
    <OverlayPortal>
      <div className="sheetbg" data-closing={closing ? '' : undefined} onClick={closing ? undefined : onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className="sheet"
        role="dialog"
        aria-modal={closing ? undefined : 'true'}
        aria-hidden={closing ? 'true' : undefined}
        aria-labelledby={id}
        data-form={phone ? 'sheet' : 'dialog'}
        data-closing={closing ? '' : undefined}
        tabIndex={-1}
      >
        <div className="shhd" onPointerDown={down} onPointerUp={up} onPointerCancel={() => (startY.current = null)}>
          {phone && <div className="grab" aria-hidden="true" />}
          <h2 className="shd" id={id}>{title}</h2>
        </div>
        <div className="shb">{children}</div>
        {footer && <div className="shf">{footer}</div>}
      </div>
    </OverlayPortal>
  )
}
```

Apply the exact same pattern to:
- `frontend-app/src/ui/Drawer.tsx`: `exitMs = 180`, `panelRef = useRef<HTMLDivElement>(null)`, `useFocusTrap(panelRef, !closing, requestClose)`, `useScrollLock(!closing)`, `data-closing={closing ? '' : undefined}` on `.drwbg` and `.drw`, `aria-modal={closing ? undefined : 'true'}`, `aria-hidden={closing ? 'true' : undefined}`, ignore `onClick` on `.drwbg` while `closing`.
- `frontend-app/src/ui/Dialog.tsx`: `exitMs = 110`, `panelRef = useRef<HTMLDivElement>(null)`, `useFocusTrap(panelRef, !closing, cancel.disabled ? () => {} : cancel.onClick)`, `useScrollLock(!closing)`, `data-closing={closing ? '' : undefined}` on `.modalbg` and `.modal`, `aria-modal={closing ? undefined : 'true'}`, `aria-hidden={closing ? 'true' : undefined}`.
- `frontend-app/src/ui/Popover.tsx`: `exitMs = 110`, `panelRef = useRef<HTMLDivElement>(null)`, `useFocusTrap(panelRef, !closing, onClose)`, `data-closing={closing ? '' : undefined}` on `.popbg` and `.pop`, `aria-hidden={closing ? 'true' : undefined}`, ignore `onClick` on `.popbg` while `closing`.

Update `frontend-app/src/styles/f/overlay.css`:
- Add exit keyframes right after line 11 (`@keyframes f-pop`):

```css
@keyframes f-fade-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes f-down { from { transform: none; } to { transform: translateY(100%); } }
@keyframes f-drw-out { from { transform: none; } to { transform: translateX(100%); } }
@keyframes f-dlg-out { from { opacity: 1; transform: translate(-50%, -50%); } to { opacity: 0; transform: translate(-50%, -48%) scale(.97); } }
@keyframes f-pop-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: scale(.94) translateY(-.25rem); } }
```

- Tune `.f .pop` enter animation to `animation: f-pop var(--t-enter) both;` and `.f .modal` enter animation to `animation: f-pop var(--t-enter) both;`.
- Add closing rules (all scoped with `.f`, all using `var(--t-*)`, `pointer-events: none`):

```css
.f .sheetbg[data-closing], .f .drwbg[data-closing] { animation: f-fade-out var(--t-panel-exit) both; pointer-events: none; }
.f .modalbg[data-closing], .f .popbg[data-closing] { animation: f-fade-out var(--t-exit) both; pointer-events: none; }
.f .sheet[data-closing] { animation: f-down var(--t-panel-exit) both; pointer-events: none; }
.f.fd .sheet[data-closing] { animation: f-dlg-out var(--t-exit) both; pointer-events: none; }
.f .drw[data-closing] { animation: f-drw-out var(--t-panel-exit) both; pointer-events: none; }
.f .modal[data-closing] { animation: f-pop-out var(--t-exit) both; pointer-events: none; }
.f .pop[data-closing] { animation: f-pop-out var(--t-exit) both; pointer-events: none; }
```

- [ ] **Step 4: Run `usePresence.test.tsx` and `overlays.test.tsx` to verify PASS**

Run (in `frontend-app/`): `npx vitest run src/ui/usePresence.test.tsx src/ui/overlays.test.tsx`
Expected: PASS (all new `usePresence` tests and all existing `overlays.test.tsx` tests including CSS guards).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/ui/usePresence.ts frontend-app/src/ui/usePresence.test.tsx frontend-app/src/ui/Sheet.tsx frontend-app/src/ui/Drawer.tsx frontend-app/src/ui/Dialog.tsx frontend-app/src/ui/Popover.tsx frontend-app/src/styles/f/overlay.css
git commit -m "feat(frontend): add usePresence hook and M3 exit animations for overlays"
```

---

### Task 3: `Toast` Enter/Exit, `Tabs` Sliding Indicator, Shimmer & Tactile Transitions

**Files:**
- Modify: `frontend-app/src/ui/Toast.tsx`
- Modify: `frontend-app/src/ui/Tabs.tsx`
- Modify: `frontend-app/src/styles/f/status.css`
- Modify: `frontend-app/src/styles/f/controls.css`
- Modify: `frontend-app/src/styles/f/list.css`
- Test: `frontend-app/src/ui/status.test.tsx`, `frontend-app/src/ui/controls.test.tsx`

**Interfaces:**
- Consumes: `canAnimateMotion()` from `@/ui/usePresence`.
- `Tabs` renders `<span className="tind" aria-hidden="true" />` and sets `data-ready=""` only after measuring a non-zero active tab box (`offsetWidth > 0`).
- `ToastHost` keeps a dismissed toast in DOM with `data-closing=""` for `110 ms` only when `canAnimateMotion()` is true and the toast is not being replaced on phone (`max === 1`).

- [ ] **Step 1: Add failing assertions to `src/ui/controls.test.tsx` and `src/ui/status.test.tsx`**

In `frontend-app/src/ui/controls.test.tsx` inside `describe('Tabs', ...)`:

```tsx
  it('renders a sliding indicator element with fallback rule before measurement', () => {
    const { container } = render(<TabsHarness />)
    expect(container.querySelector('.tabs .tind')).not.toBeNull()
    expect(css).toMatch(/\.f \.tabs:not\(\[data-ready\]\) button\[aria-selected="true"\]::before/)
    expect(css).toMatch(/\.f \.tabs > \.tind/)
  })
```

In `frontend-app/src/ui/status.test.tsx` inside `describe('Toast', ...)`:

```tsx
  it('status.css defines toast enter/exit animations and diagonal 2s shimmer scaled by --m', () => {
    expect(css).toMatch(/@keyframes f-toast-in/)
    expect(css).toMatch(/@keyframes f-toast-out/)
    expect(css).toMatch(/\.f \.toast\[data-closing\]/)
    expect(css).toMatch(/linear-gradient\(-65deg,/)
    expect(css).toMatch(/fshimmer calc\(var\(--m\) \* 2s\)/)
  })
```

- [ ] **Step 2: Run targeted tests to verify RED**

Run (in `frontend-app/`): `npx vitest run src/ui/controls.test.tsx src/ui/status.test.tsx -t "sliding indicator|toast enter/exit"`
Expected: FAIL — `.tind` and `f-toast-in` missing.

- [ ] **Step 3: Update `Toast.tsx`, `Tabs.tsx`, `status.css`, `controls.css`, and `list.css`**

In `frontend-app/src/ui/Toast.tsx`:
- Import `canAnimateMotion` from `./usePresence`.
- Add `const EXIT_MS = 110`.
- Add optional `closing?: boolean` prop on `Toast` and set `data-closing={closing ? '' : undefined}` on `<div className={...}>`.
- Add `closing?: boolean` to `Shown` in `ToastHost`.
- Keep an `exitTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>())`.
- Update `close(id)`:
  - Clear auto-leave timer for `id`.
  - If `!canAnimateMotion()` or host `.toasts` is inside `.f[data-motion="off"]`, remove immediately: `setToasts((l) => l.filter((x) => x.id !== id))`.
  - Else mark `closing: true` (if not already closing) and schedule `exitTimers` for `EXIT_MS` to remove `id`.
- In `show(msg, opts)`: keep existing pure updater `.slice(-maxRef.current)` so phone (`max === 1`) immediately replaces any older toast with zero overlap (and cleanup effect clears any stale leave/exit timers for removed IDs).
- Clean up `exitTimers` on unmount (and whenever a toast drops out of `toasts`).

In `frontend-app/src/ui/Tabs.tsx`:

```tsx
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useRoving } from './useRoving'

/** Doc 2 4.6. Tabs split the parts of one page (they do not pick a value). The caller renders the panel. */
export function Tabs({ label, value, tabs, onChange }: {
  label: string
  value: string
  tabs: Array<{ value: string; text: string; count?: number }>
  onChange: (v: string) => void
}) {
  const index = Math.max(0, tabs.findIndex((t) => t.value === value))
  const { onKeyDown, ref } = useRoving<HTMLButtonElement>(tabs.length, index, (i) => onChange(tabs[i].value))
  const listRef = useRef<HTMLDivElement>(null)
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [ind, setInd] = useState<{ left: number; width: number; ready: boolean }>({ left: 0, width: 0, ready: false })

  const measure = useCallback(() => {
    const btn = btnRefs.current[index]
    if (!btn || btn.offsetWidth === 0) return
    setInd((prev) => {
      if (prev.ready && prev.left === btn.offsetLeft && prev.width === btn.offsetWidth) return prev
      return { left: btn.offsetLeft, width: btn.offsetWidth, ready: true }
    })
  }, [index])

  useLayoutEffect(() => {
    measure()
  }, [measure, tabs])

  useEffect(() => {
    const el = listRef.current
    if (!el || typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure])

  const rovingRef = (i: number) => {
    const setRoving = ref(i)
    return (node: HTMLButtonElement | null) => {
      btnRefs.current[i] = node
      setRoving(node)
    }
  }

  return (
    <div
      ref={listRef}
      className="tabs"
      role="tablist"
      aria-label={label}
      data-ready={ind.ready ? '' : undefined}
      style={{ '--sn': tabs.length, '--tx': `${ind.left}px`, '--tw': `${ind.width}px` } as CSSProperties}
      onKeyDown={onKeyDown}
    >
      <span className="tind" aria-hidden="true" />
      {tabs.map((t, i) => {
        const on = i === index
        return (
          <button
            key={t.value}
            ref={rovingRef(i)}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => !on && onChange(t.value)}
          >
            {t.text}
            {t.count !== undefined && <span className="tcnt num">{t.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
```

Note: check `useRoving` return shape — in `Tabs.tsx` line 12 it is `ref(i)` returning a callback ref. Make sure `setRoving` handles being called with `node`.

In `frontend-app/src/styles/f/status.css`:
- Add Toast keyframes & animations around `.f .toast`:

```css
@keyframes f-toast-in { from { opacity: 0; transform: translateY(-.625rem) scale(.97); } to { opacity: 1; transform: none; } }
@keyframes f-toast-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-.5rem) scale(.98); } }
```

- On `.f .toast`, add `animation: f-toast-in var(--t-enter) both;`.
- Add `.f .toast[data-closing] { animation: f-toast-out var(--t-exit) both; pointer-events: none; }`.
- Update `.skel` shimmer:

```css
@keyframes fshimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
.f .skel {
  display: inline-block;
  border-radius: var(--r-md);
  background: linear-gradient(-65deg, var(--track) 25%, var(--skeleton) 50%, var(--track) 75%) 0 0 / 250% 100%;
  animation: fshimmer calc(var(--m) * 2s) linear infinite;
}
```

In `frontend-app/src/styles/f/controls.css`:
- Add `transition: background var(--t-fast);` to `.f .abtn`.
- Update `.f .tabs` block:

```css
.f .tabs {
  position: relative;
  display: flex;
  box-shadow: inset 0 -1px 0 var(--hair);
}
.f .tabs button {
  position: relative;
  z-index: 1;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 2.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .25rem;
  padding: 0 .375rem;
  font-size: .875rem;
  font-weight: 500;
  color: var(--ink3);
  white-space: nowrap;
  transition: color var(--t-base);
}
.f .tabs button[aria-selected="true"] { color: var(--ink); font-weight: 600; }
.f .tabs:not([data-ready]) button[aria-selected="true"]::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  border-radius: 2px;
  background: var(--accent);
}
.f .tabs > .tind {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 2px;
  width: var(--tw, 0px);
  border-radius: 2px;
  background: var(--accent);
  transform: translateX(var(--tx, 0px));
  transition: transform var(--t-std), width var(--t-std);
  pointer-events: none;
  opacity: 0;
}
.f .tabs[data-ready] > .tind { opacity: 1; }
```

In `frontend-app/src/styles/f/list.css`:
- Add `transition: background var(--t-fast);` on `.f .row.act`, `.f .opt`, `.f .dv2.act`, and `.f .tr.act`.

- [ ] **Step 4: Run `controls.test.tsx`, `status.test.tsx`, `lists.test.tsx`, and `overlays.test.tsx`**

Run (in `frontend-app/`): `npx vitest run src/ui/controls.test.tsx src/ui/status.test.tsx src/ui/lists.test.tsx src/ui/overlays.test.tsx`
Expected: PASS (0 failures across all 4 files).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/ui/Toast.tsx frontend-app/src/ui/Tabs.tsx frontend-app/src/styles/f/status.css frontend-app/src/styles/f/controls.css frontend-app/src/styles/f/list.css frontend-app/src/ui/controls.test.tsx frontend-app/src/ui/status.test.tsx
git commit -m "feat(frontend): animate toast exit, sliding tabs indicator, shimmer, and row hover"
```

---

### Task 4: `ShellChromeContext`, `RouteMotionStage`, Scroll Memory & GPU `BottomNav .pill`

**Files:**
- Create: `frontend-app/src/app/shells/ShellChromeContext.tsx`
- Create: `frontend-app/src/app/shells/ShellChromeContext.test.tsx`
- Modify: `frontend-app/src/app/shells/ShellContext.tsx`
- Modify: `frontend-app/src/app/shells/AppShell.tsx`
- Modify: `frontend-app/src/styles/f/shell.css`

**Interfaces:**
- Consumes: `DelayedFallback` from `@/app/DelayedFallback`, `AppShell` / `ShellProps` from `./AppShell`, `useShell` from `./ShellContext`, `useLayout` from `@/app/layout`.
- Produces from `@/app/shells/ShellChromeContext`:
  - `export type ShellChrome = Pick<ShellProps, 'form' | 'title' | 'subtitle' | 'onBack' | 'onTitle' | 'bell' | 'account' | 'crumbs'>`
  - `export function useHasPersistentShell(): boolean`
  - `export function useRegisterShellChrome(chrome: ShellChrome, enabled?: boolean): void`
  - `export function PersistentShellLayout(): JSX.Element`
- Updates `ShellValue` in `ShellContext.tsx` with optional `onIntentData?: (path: string) => void`.
- Updates `AppShell` props with optional `mainRef?: RefObject<HTMLElement | null>` and `onIntentData?: (path: string) => void`.

- [ ] **Step 1: Write failing tests in `frontend-app/src/app/shells/ShellChromeContext.test.tsx`**

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FRoot } from '@/app/FRoot'
import { PageFrame } from '@/app/frames'
import { setViewportWidth } from '@/test/setup'
import { CUSTOMER_TABS } from './nav'
import { PersistentShellLayout, useRegisterShellChrome } from './ShellChromeContext'
import { ShellProvider } from './ShellContext'

afterEach(() => setViewportWidth(0))

function DemoPage({ title, subtitle, form, to, label }: { title: string; subtitle?: string; form?: boolean; to?: string; label?: string }) {
  const navigate = useNavigate()
  useRegisterShellChrome({ title, subtitle, form, onBack: form ? () => navigate(-1) : undefined })
  return (
    <div>
      <p>{`page:${title}`}</p>
      {to && <button type="button" onClick={() => navigate(to)}>{label ?? 'go'}</button>}
    </div>
  )
}

function mountShell(initialEntries: string[], width = 390) {
  setViewportWidth(width)
  const router = createMemoryRouter(
    [
      {
        element: (
          <FRoot theme="light" motion>
            <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
              <PersistentShellLayout />
            </ShellProvider>
          </FRoot>
        ),
        children: [
          { path: '/pond', element: <DemoPage title="บ่อ 1" to="/graph" label="ไปกราฟ" /> },
          { path: '/pond/:id', element: <DemoPage title="บ่อ" to="/pond/p1/pump" label="ไปปั๊ม" /> },
          { path: '/pond/:id/pump', element: <DemoPage title="ปั๊มน้ำ" to="/pond/p1" label="กลับบ่อ" /> },
          { path: '/graph', element: <DemoPage title="กราฟ" to="/alerts" label="ไปแจ้งเตือน" /> },
          { path: '/alerts', element: <DemoPage title="แจ้งเตือน" to="/settings/d1/safe" label="ไปฟอร์ม" /> },
          { path: '/settings/:id/safe', element: <DemoPage title="ช่วงปกติของน้ำ" form /> },
        ],
      },
    ],
    { initialEntries },
  )
  return { router, ...render(<RouterProvider router={router} />) }
}

describe('PersistentShellLayout', () => {
  it('keeps the exact same BottomNav DOM element across tab switches and updates title', async () => {
    const user = userEvent.setup()
    mountShell(['/pond'])
    const navBefore = screen.getByRole('navigation', { name: 'เมนู' })
    expect(screen.getByRole('heading', { level: 1, name: 'บ่อ 1' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'ไปกราฟ' }))
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBe(navBefore)
    expect(screen.getByRole('heading', { level: 1, name: 'กราฟ' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'ไปแจ้งเตือน' }))
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBe(navBefore)
    expect(screen.getByRole('heading', { level: 1, name: 'แจ้งเตือน' })).toBeInTheDocument()
  })

  it('hides BottomNav immediately on form pages and restores it on back', async () => {
    const user = userEvent.setup()
    mountShell(['/alerts'])
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'ไปฟอร์ม' }))
    expect(screen.queryByRole('navigation', { name: 'เมนู' })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'ช่วงปกติของน้ำ' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'กลับ' }))
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()
  })

  it('restores scrollTop on tab switch, resets to 0 on phone drill-in PUSH, and restores on POP', async () => {
    const user = userEvent.setup()
    const { router } = mountShell(['/pond/p1'])
    const main = document.getElementById('main-content')!
    main.scrollTop = 240
    fireEvent.scroll(main)

    // Switch tab to /graph -> restores /graph saved scroll (0)
    await user.click(screen.getByRole('button', { name: 'กราฟ' }))
    expect(main.scrollTop).toBe(0)
    main.scrollTop = 180
    fireEvent.scroll(main)

    // Switch back to /pond/p1 -> restores 240
    await user.click(screen.getByRole('button', { name: 'บ่อ' }))
    expect(main.scrollTop).toBe(240)

    // Drill into /pond/p1/pump (PUSH, deeper same section) -> resets to 0
    await user.click(screen.getByRole('button', { name: 'ไปปั๊ม' }))
    expect(main.scrollTop).toBe(0)

    // Back (POP) -> restores 240
    await router.navigate(-1)
    expect(main.scrollTop).toBe(240)
  })

  it('preserves scrollTop and does not re-animate stage on desktop DetailHost child route', async () => {
    const { router } = mountShell(['/pond/p1'], 1280)
    const main = document.getElementById('main-content')!
    const stageBefore = main.firstElementChild
    main.scrollTop = 320
    fireEvent.scroll(main)

    await router.navigate('/pond/p1/pump')
    expect(main.scrollTop).toBe(320)
    expect(main.firstElementChild).toBe(stageBefore)
  })

  it('standalone PageFrame outside PersistentShellLayout still renders AppShell inline', () => {
    setViewportWidth(390)
    const router = createMemoryRouter([
      {
        element: (
          <FRoot theme="light" motion={false}>
            <ShellProvider kind="customer" tabs={CUSTOMER_TABS}>
              <PageFrame title="เดี่ยว"><p>solo</p></PageFrame>
            </ShellProvider>
          </FRoot>
        ),
        path: '/',
      },
    ])
    render(<RouterProvider router={router} />)
    expect(screen.getByRole('heading', { level: 1, name: 'เดี่ยว' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'เมนู' })).toBeInTheDocument()
  })

  it('shell.css uses transform on BottomNav .pill, scrollbar-gutter: stable, and .rm-* keyframes', () => {
    const css = readFileSync('src/styles/f/shell.css', 'utf8')
    expect(css).toMatch(/\.f \.shmain\s*\{[^}]*scrollbar-gutter:\s*stable/)
    expect(css).toMatch(/\.f \.pill\s*\{[^}]*transform:\s*translateX\(calc\(var\(--i, 0\) \* 100%\)\)/)
    expect(css).toMatch(/\.f \.pill::before/)
    expect(css).toMatch(/\.f \.rm-fade/)
    expect(css).toMatch(/\.f \.rm-push/)
    expect(css).toMatch(/\.f \.rm-pop/)
    expect(vi.isMockFunction).toBeDefined()
  })
})
```

*(Remove the stray `expect(vi.isMockFunction).toBeDefined()` and unused `vi` import from the test when writing it.)*

- [ ] **Step 2: Run `ShellChromeContext.test.tsx` to verify RED**

Run (in `frontend-app/`): `npx vitest run src/app/shells/ShellChromeContext.test.tsx`
Expected: FAIL — cannot resolve `./ShellChromeContext`.

- [ ] **Step 3: Implement `ShellChromeContext.tsx`, update `ShellContext.tsx`, `AppShell.tsx`, and `shell.css`**

Update `frontend-app/src/app/shells/ShellContext.tsx`:
- Add `onIntentData?: (path: string) => void` to `ShellValue`.

Update `frontend-app/src/app/shells/AppShell.tsx`:
- Add `mainRef?: RefObject<HTMLElement | null>` and `onIntentData?: (path: string) => void` to `ShellProps`.
- Destructure `mainRef` and `onIntentData` in `AppShell`.
- In `intent(t)`:
  ```ts
  const intent = (t: NavTab) => {
    if (locked(t)) return
    preloadRouteForPath(t.to)
    onIntentData?.(t.to)
  }
  ```
- Attach `ref={mainRef}` on `<main id={MAIN_ID} ref={mainRef} className="shmain" tabIndex={-1}>`.

Create `frontend-app/src/app/shells/ShellChromeContext.tsx`:

```tsx
import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router'
import { DelayedFallback } from '@/app/DelayedFallback'
import { useLayout, type Layout } from '@/app/layout'
import { AppShell, type ShellProps } from './AppShell'
import { useShell } from './ShellContext'

export type ShellChrome = Pick<
  ShellProps,
  'form' | 'title' | 'subtitle' | 'onBack' | 'onTitle' | 'bell' | 'account' | 'crumbs'
>

interface ChromeHandlers {
  onBack?: () => void
  onTitle?: () => void
  bellClick?: () => void
  accountClick?: () => void
  crumbClicks: Array<(() => void) | undefined>
}

interface ChromeMeta {
  form: boolean
  title: string
  subtitle?: string
  hasBack: boolean
  hasTitle: boolean
  bellCount?: number
  bellExpanded?: boolean
  bellAnchor?: NonNullable<ShellProps['bell']>['anchor']
  accountName?: string
  crumbs?: Array<{ text: string; clickable: boolean }>
}

interface HostApi {
  register: (owner: symbol, meta: ChromeMeta, handlers: ChromeHandlers) => void
  unregister: (owner: symbol) => void
}

const ShellChromeHostContext = createContext<HostApi | null>(null)

const paneLoading = <div className="empty" role="status" aria-busy="true"><p>กำลังโหลด…</p></div>
const delayedPaneLoading = <DelayedFallback delayMs={180}>{paneLoading}</DelayedFallback>

function metaOf(chrome: ShellChrome): ChromeMeta {
  return {
    form: !!chrome.form,
    title: chrome.title,
    subtitle: chrome.subtitle,
    hasBack: !!chrome.onBack,
    hasTitle: !!chrome.onTitle,
    bellCount: chrome.bell?.count,
    bellExpanded: chrome.bell?.expanded,
    bellAnchor: chrome.bell?.anchor,
    accountName: chrome.account?.name,
    crumbs: chrome.crumbs?.map((c) => ({ text: c.text, clickable: !!c.onClick })),
  }
}

function handlersOf(chrome: ShellChrome): ChromeHandlers {
  return {
    onBack: chrome.onBack,
    onTitle: chrome.onTitle,
    bellClick: chrome.bell?.onClick,
    accountClick: chrome.account?.onClick,
    crumbClicks: chrome.crumbs?.map((c) => c.onClick) ?? [],
  }
}

function sameMeta(a: ChromeMeta | null, b: ChromeMeta): boolean {
  if (!a) return false
  if (
    a.form !== b.form ||
    a.title !== b.title ||
    a.subtitle !== b.subtitle ||
    a.hasBack !== b.hasBack ||
    a.hasTitle !== b.hasTitle ||
    a.bellCount !== b.bellCount ||
    a.bellExpanded !== b.bellExpanded ||
    a.bellAnchor !== b.bellAnchor ||
    a.accountName !== b.accountName
  ) {
    return false
  }
  if ((a.crumbs?.length ?? 0) !== (b.crumbs?.length ?? 0)) return false
  if (a.crumbs && b.crumbs) {
    for (let i = 0; i < a.crumbs.length; i += 1) {
      if (a.crumbs[i].text !== b.crumbs[i].text || a.crumbs[i].clickable !== b.crumbs[i].clickable) return false
    }
  }
  return true
}

function sectionOf(pathname: string): string {
  if (/^\/shop\/customers(\/|$)/.test(pathname)) return 'shop-customers'
  if (/^\/shop\/alerts(\/|$)/.test(pathname)) return 'shop-alerts'
  if (/^\/shop\/settings(\/|$)/.test(pathname)) return 'shop-settings'
  if (/^\/shop\/add(\/|$)/.test(pathname)) return 'shop-add'
  if (/^\/shop\/pond(\/|$)/.test(pathname)) return 'shop-pond'
  if (/^\/shop(\/|$)/.test(pathname)) return 'shop-home'
  if (/^\/pond(\/|$)/.test(pathname)) return 'pond'
  if (/^\/graph(\/|$)/.test(pathname)) return 'graph'
  if (/^\/alerts(\/|$)/.test(pathname)) return 'alerts'
  if (/^\/settings(\/|$)/.test(pathname)) return 'settings'
  return pathname
}

function stageKeyOf(pathname: string, layout: Layout): string {
  if (layout === 'phone') return pathname
  const pond = pathname.match(/^(\/pond\/[^/]+)/)
  if (pond) return pond[1]
  if (/^\/alerts\/rules(\/|$)/.test(pathname)) return '/alerts/rules'
  if (/^\/alerts(\/|$)/.test(pathname)) return '/alerts'
  if (/^\/settings(\/|$)/.test(pathname)) return '/settings'
  const shopPond = pathname.match(/^(\/shop\/pond\/[^/]+)/)
  if (shopPond) return shopPond[1]
  if (/^\/shop\/customers(\/|$)/.test(pathname)) return '/shop/customers'
  if (/^\/shop\/alerts(\/|$)/.test(pathname)) return '/shop/alerts'
  if (/^\/shop\/settings(\/|$)/.test(pathname)) return '/shop/settings'
  return pathname
}

function depthOf(pathname: string): number {
  return pathname.split('/').filter(Boolean).length
}

function transitionClass(
  prevPath: string,
  nextPath: string,
  layout: Layout,
  navType: 'POP' | 'PUSH' | 'REPLACE',
): 'rm-fade' | 'rm-push' | 'rm-pop' {
  const prevSec = sectionOf(prevPath)
  const nextSec = sectionOf(nextPath)
  if (prevSec !== nextSec) return 'rm-fade'
  const prevPond = prevPath.match(/^\/(?:shop\/)?pond\/([^/]+)/)?.[1]
  const nextPond = nextPath.match(/^\/(?:shop\/)?pond\/([^/]+)/)?.[1]
  if (prevPond && nextPond && prevPond !== nextPond) return 'rm-fade'
  if (layout !== 'phone') return 'rm-fade'
  const prevDepth = depthOf(prevPath)
  const nextDepth = depthOf(nextPath)
  if (navType === 'POP' || nextDepth < prevDepth) return 'rm-pop'
  if (nextDepth > prevDepth) return 'rm-push'
  return 'rm-fade'
}

export function useHasPersistentShell(): boolean {
  return useContext(ShellChromeHostContext) !== null
}

/** Registers frame header/bar metadata with PersistentShellLayout when mounted under it. */
export function useRegisterShellChrome(chrome: ShellChrome, enabled = true): void {
  const host = useContext(ShellChromeHostContext)
  const ownerRef = useRef<symbol | null>(null)
  if (!ownerRef.current) ownerRef.current = Symbol('shell-chrome')
  const meta = metaOf(chrome)
  const handlers = handlersOf(chrome)

  useLayoutEffect(() => {
    if (!host || !enabled) return
    host.register(ownerRef.current!, meta, handlers)
  })

  useLayoutEffect(() => {
    if (!host || !enabled) return
    const owner = ownerRef.current!
    return () => host.unregister(owner)
  }, [host, enabled])
}

/** Keeps AppShell mounted across route changes, restores per-route scroll, and animates inner content. */
export function PersistentShellLayout({ children }: { children?: ReactNode }) {
  const shell = useShell()
  const layout = useLayout()
  const { pathname } = useLocation()
  const navType = useNavigationType()
  const mainRef = useRef<HTMLElement>(null)
  const scrollMapRef = useRef<Map<string, number>>(new Map())
  const activePathRef = useRef(pathname)
  const ownerRef = useRef<symbol | null>(null)
  const handlersRef = useRef<ChromeHandlers>({ crumbClicks: [] })
  const [meta, setMeta] = useState<ChromeMeta>({ form: false, title: '', hasBack: false, hasTitle: false })

  const stageKey = stageKeyOf(pathname, layout)
  const prevRef = useRef({ pathname, stageKey, anim: '' })
  if (prevRef.current.stageKey !== stageKey) {
    const anim = transitionClass(prevRef.current.pathname, pathname, layout, navType)
    prevRef.current = { pathname, stageKey, anim }
  } else {
    prevRef.current.pathname = pathname
  }

  useEffect(() => {
    const el = mainRef.current
    if (!el) return
    const onScroll = () => {
      scrollMapRef.current.set(activePathRef.current, el.scrollTop)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])

  const prevStageRef = useRef(stageKey)
  useLayoutEffect(() => {
    const el = mainRef.current
    const prevStage = prevStageRef.current
    const prevPath = activePathRef.current
    prevStageRef.current = stageKey
    activePathRef.current = pathname
    if (!el || prevStage === stageKey) return

    const prevSec = sectionOf(prevPath)
    const nextSec = sectionOf(pathname)
    const prevPond = prevPath.match(/^\/(?:shop\/)?pond\/([^/]+)/)?.[1]
    const nextPond = pathname.match(/^\/(?:shop\/)?pond\/([^/]+)/)?.[1]
    const isDrillPush =
      layout === 'phone' &&
      prevSec === nextSec &&
      !(prevPond && nextPond && prevPond !== nextPond) &&
      navType === 'PUSH' &&
      depthOf(pathname) > depthOf(prevPath)

    el.scrollTop = isDrillPush ? 0 : (scrollMapRef.current.get(pathname) ?? 0)
  }, [pathname, stageKey, layout, navType])

  const host = useMemo<HostApi>(
    () => ({
      register(owner, nextMeta, nextHandlers) {
        ownerRef.current = owner
        handlersRef.current = nextHandlers
        setMeta((prev) => (sameMeta(prev, nextMeta) ? prev : nextMeta))
      },
      unregister(owner) {
        if (ownerRef.current !== owner) return
        ownerRef.current = null
      },
    }),
    [],
  )

  const onBack = useCallback(() => handlersRef.current.onBack?.(), [])
  const onTitle = useCallback(() => handlersRef.current.onTitle?.(), [])
  const onBellClick = useCallback(() => handlersRef.current.bellClick?.(), [])
  const onAccountClick = useCallback(() => handlersRef.current.accountClick?.(), [])

  const bell = meta.bellCount !== undefined && meta.bellExpanded !== undefined
    ? { count: meta.bellCount, expanded: meta.bellExpanded, anchor: meta.bellAnchor, onClick: onBellClick }
    : undefined
  const account = meta.accountName !== undefined
    ? { name: meta.accountName, onClick: onAccountClick }
    : undefined
  const crumbs = meta.crumbs?.map((c, i) => ({
    text: c.text,
    onClick: c.clickable ? () => handlersRef.current.crumbClicks[i]?.() : undefined,
  }))

  const stageAnim = prevRef.current.anim

  return (
    <ShellChromeHostContext.Provider value={host}>
      <AppShell
        kind={shell.kind}
        tabs={shell.tabs}
        role={shell.role}
        navHeader={shell.navHeader}
        navSections={shell.navSections}
        navFooter={shell.navFooter}
        railPonds={shell.railPonds}
        search={shell.search}
        onIntentData={shell.onIntentData}
        mainRef={mainRef}
        form={meta.form}
        title={meta.title}
        subtitle={meta.subtitle}
        onBack={meta.hasBack ? onBack : undefined}
        onTitle={meta.hasTitle ? onTitle : undefined}
        bell={bell}
        account={account}
        crumbs={crumbs}
      >
        <div key={stageKey} className={stageAnim || undefined}>
          <Suspense fallback={delayedPaneLoading}>
            {children ?? <Outlet />}
          </Suspense>
        </div>
      </AppShell>
    </ShellChromeHostContext.Provider>
  )
}
```

Update `frontend-app/src/styles/f/shell.css`:
- In `.f .shmain`, add `scrollbar-gutter: stable;`.
- Add route & sub-tab motion keyframes right under `.f .shmain:focus`:

```css
/* route & sub-tab compositor transitions (all scaled by --m) */
@keyframes f-rm-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes f-rm-push { from { opacity: 0; transform: translateX(1rem); } to { opacity: 1; transform: none; } }
@keyframes f-rm-pop { from { opacity: 0; transform: translateX(-.75rem); } to { opacity: 1; transform: none; } }
.f .rm-fade { animation: f-rm-fade var(--t-enter) both; }
.f .rm-push { animation: f-rm-push calc(var(--m) * .22s) cubic-bezier(.05, .7, .1, 1) both; }
.f .rm-pop { animation: f-rm-pop calc(var(--m) * .18s) cubic-bezier(.05, .7, .1, 1) both; }
```

- Replace `.f .pill` rule with GPU `transform` + `::before`:

```css
.f .pill {
  position: absolute;
  top: .5rem;
  left: .375rem;
  width: calc((100% - .75rem) / var(--n, 4));
  height: 2rem;
  transform: translateX(calc(var(--i, 0) * 100%));
  transition: transform calc(var(--m) * .32s) cubic-bezier(.2, 0, 0, 1);
  pointer-events: none;
}
.f .pill::before {
  content: "";
  display: block;
  width: min(3.625rem, 100%);
  height: 100%;
  margin: 0 auto;
  border-radius: 1rem;
  background: var(--primary-soft);
}
```

- Add `transition: background var(--t-fast);` to `.f .tab`, `.f .ni`, and `.f .ri`.

- [ ] **Step 4: Run `ShellChromeContext.test.tsx`, `AppShell.test.tsx`, and `shell.test.tsx`**

Run (in `frontend-app/`): `npx vitest run src/app/shells/ShellChromeContext.test.tsx src/app/shells/AppShell.test.tsx src/ui/shell.test.tsx`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/app/shells/ShellChromeContext.tsx frontend-app/src/app/shells/ShellChromeContext.test.tsx frontend-app/src/app/shells/ShellContext.tsx frontend-app/src/app/shells/AppShell.tsx frontend-app/src/styles/f/shell.css
git commit -m "feat(frontend): add PersistentShellLayout with scroll memory, motion stage, and GPU nav pill"
```

---

### Task 5: Wire `<ShellFrame>`, Persistent Route Groups, `ShopF` Delayed Fallback & Desktop `DetailHost` Exit

**Files:**
- Modify: `frontend-app/src/app/frames.tsx`
- Modify: `frontend-app/src/app/shells/ShopF.tsx`
- Modify: `frontend-app/src/app/routes.tsx`
- Modify: `frontend-app/src/screens/settings/SettingsShell.tsx`
- Modify: `frontend-app/src/screens/shop/AddPondScreen.tsx`
- Modify: `frontend-app/src/screens/shop/ShopSettingsScreen.tsx`
- Test: `frontend-app/src/app/frames.test.tsx`, `frontend-app/src/app/routes.test.tsx`

**Interfaces:**
- Consumes: `useHasPersistentShell`, `useRegisterShellChrome`, `PersistentShellLayout`, `ShellChrome` from `@/app/shells/ShellChromeContext`; `DelayedFallback` from `@/app/DelayedFallback`; `usePresence` from `@/ui/usePresence`.
- Produces: `export function ShellFrame({ children, ...chrome }: ShellChrome & { children: ReactNode })` from `@/app/frames`.

- [ ] **Step 1: Add a failing test verifying `renderApp` keeps one persistent `BottomNav` across customer tab navigation and zero double `.shell` on `/settings` & `/shop`**

Append to `frontend-app/src/app/routes.test.tsx`:

```tsx
test('customer tabs reuse one persistent BottomNav DOM node and keep /start outside shell', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const { router } = renderApp(tb, '/pond/d1', { layout: 'phone' })
  const nav = await screen.findByRole('navigation', { name: 'เมนู' })
  expect(document.querySelectorAll('.shell')).toHaveLength(1)

  await userEvent.click(screen.getByRole('button', { name: 'กราฟ' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/graph'))
  expect(screen.getByRole('navigation', { name: 'เมนู' })).toBe(nav)
  expect(document.querySelectorAll('.shell')).toHaveLength(1)

  await userEvent.click(screen.getByRole('button', { name: 'ตั้งค่า' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
  expect(screen.getByRole('navigation', { name: 'เมนู' })).toBe(nav)
  expect(document.querySelectorAll('.shell')).toHaveLength(1)
})

test('desktop /settings and /shop/settings render exactly one .shell', async () => {
  const tbCust = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const first = renderApp(tbCust, '/settings', { layout: 'desk' })
  await waitFor(() => expect(document.querySelectorAll('.shell')).toHaveLength(1))
  expect(document.querySelectorAll('.sb')).toHaveLength(1)
  first.unmount()

  const tbOwner = createFakeTb({
    user: OWNER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { relay1_on: true }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  renderApp(tbOwner, '/shop/settings', { layout: 'desk' })
  await waitFor(() => expect(document.querySelectorAll('.shell')).toHaveLength(1))
  expect(document.querySelectorAll('.sb')).toHaveLength(1)
})
```

- [ ] **Step 2: Run the new tests to verify RED**

Run (in `frontend-app/`): `npx vitest run src/app/routes.test.tsx -t "persistent BottomNav|exactly one \.shell"`
Expected: FAIL — `BottomNav` node changes across tabs (remounted on each navigation).

- [ ] **Step 3: Update `frames.tsx`, `SettingsShell.tsx`, `AddPondScreen.tsx`, `ShopSettingsScreen.tsx`, `ShopF.tsx`, and `routes.tsx`**

In `frontend-app/src/app/frames.tsx`:
- Import `usePresence` from `@/ui/usePresence` and `useHasPersistentShell`, `useRegisterShellChrome`, `type ShellChrome` from `./shells/ShellChromeContext`.
- Export `ShellFrame`:

```tsx
/** Renders children inside the enclosing PersistentShellLayout when present, or mounts AppShell inline in standalone tests. */
export function ShellFrame({ children, ...chrome }: ShellChrome & { children: ReactNode }) {
  const shell = useShell()
  const persistent = useHasPersistentShell()
  useRegisterShellChrome(chrome, persistent)
  if (persistent) return <>{children}</>
  return <AppShell {...shell} {...chrome}>{children}</AppShell>
}
```

- In `PageFrame`, `DetailFrame`, `FormFrame`, and `SettingsFrame`:
  - Replace inline `<AppShell {...shell} ...>...</AppShell>` with `<ShellFrame ...>...</ShellFrame>` (keep every prop identical: `title`, `subtitle`, `form`, `onBack`, `onTitle`, `bell`, `account`, `crumbs`).
- In `DetailHost`:

```tsx
export function DetailHost({ children }: { children: ReactNode }) {
  const layout = useLayout()
  const outlet = useOutlet()
  const navigate = useNavigate()
  const here = useResolvedPath('.').pathname
  const inspectorOpen = useInspectorDrawerOpen()
  const [title, setTitle] = useState('')
  const desktopDrawer = layout !== 'phone' && !inspectorOpen
  const presence = usePresence(desktopDrawer && Boolean(outlet), 180)
  const lastOutletRef = useRef<ReactNode>(null)
  if (outlet) lastOutletRef.current = outlet
  useEffect(() => {
    if (!presence.mounted && !outlet) lastOutletRef.current = null
  }, [presence.mounted, outlet])

  if (layout === 'phone') return outlet ? <Outlet /> : <>{children}</>
  if (inspectorOpen) return <>{children}</>
  const shown = outlet ?? (presence.mounted ? lastOutletRef.current : null)
  if (!presence.mounted && !outlet) return <>{children}</>
  return (
    <>
      {children}
      <Drawer open={Boolean(outlet)} onClose={() => navigate(here)} title={title}>
        <InDrawerContext.Provider value={{ setTitle }}>{shown}</InDrawerContext.Provider>
      </Drawer>
    </>
  )
}
```

- Note: check `frames.test.tsx` line 113 (`renders no second Drawer while an Inspector is a Drawer`) and `overlays.test.tsx` — on `jsdom`, `presence.mounted` flips to `false` synchronously when `outlet` becomes `null`, so closing the Drawer still unmounts synchronously!

In `frontend-app/src/screens/settings/SettingsShell.tsx`:
- Remove `AppShell` and `useShell` imports; import `ShellFrame` from `@/app/frames`.
- Replace `<AppShell {...shell} title="ตั้งค่า">` / `</AppShell>` with `<ShellFrame title="ตั้งค่า">` / `</ShellFrame>`.

In `frontend-app/src/screens/shop/AddPondScreen.tsx`:
- Remove `AppShell` and `useShell` imports; import `ShellFrame` from `@/app/frames`.
- Replace `<AppShell {...shell} form title={title} bell={bell} onBack={...}>` / `</AppShell>` with `<ShellFrame form title={title} bell={bell} onBack={...}>` / `</ShellFrame>`.

In `frontend-app/src/screens/shop/ShopSettingsScreen.tsx`:
- Remove `AppShell` and `useShell` imports; import `ShellFrame` from `@/app/frames`.
- Replace `<AppShell {...shell} title="ร้าน" bell={bell}>` / `</AppShell>` with `<ShellFrame title="ร้าน" bell={bell}>` / `</ShellFrame>`.

In `frontend-app/src/app/shells/ShopF.tsx`:
- Import `DelayedFallback` from `@/app/DelayedFallback`.
- Wrap the `<Suspense>` fallback inside `ShopFReady` with `<DelayedFallback delayMs={180}>...</DelayedFallback>`.

In `frontend-app/src/app/routes.tsx`:
- Import `PersistentShellLayout` from `@/app/shells/ShellChromeContext`.
- Under `<Route element={<CustomerF theme={theme} />}>`:
  - Keep `<Route path="/graph/full" ... />`, `<Route path="/graph/power" ... />`, and `<Route path="/start" element={<StartScreen />} />` directly under `<CustomerF />` (**outside** `PersistentShellLayout`).
  - Wrap `/pond`, `/pond/:pondId/*`, `/graph`, `/alerts*`, and `/settings*` inside `<Route element={<PersistentShellLayout />}>`.
- Under `<LazyRequireShop />`:
  - Wrap all `/shop*` routes inside `<Route element={<PersistentShellLayout />}>`.

- [ ] **Step 4: Run `routes.test.tsx`, `frames.test.tsx`, and `ShellChromeContext.test.tsx`**

Run (in `frontend-app/`): `npx vitest run src/app/routes.test.tsx src/app/frames.test.tsx src/app/shells/ShellChromeContext.test.tsx`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/app/frames.tsx frontend-app/src/app/shells/ShopF.tsx frontend-app/src/app/routes.tsx frontend-app/src/screens/settings/SettingsShell.tsx frontend-app/src/screens/shop/AddPondScreen.tsx frontend-app/src/screens/shop/ShopSettingsScreen.tsx frontend-app/src/app/routes.test.tsx
git commit -m "feat(frontend): hoist persistent AppShell across customer and shop routes"
```

---

### Task 6: Sub-Tab Pure Fade-In (`/alerts`, `/graph`, Desktop Settings Panes)

**Files:**
- Modify: `frontend-app/src/screens/alerts/AlertsScreen.tsx:37-56`
- Modify: `frontend-app/src/screens/graph/GraphScreen.tsx:149-344`
- Modify: `frontend-app/src/screens/settings/SettingsShell.tsx:175-184`
- Modify: `frontend-app/src/screens/shop/ShopSettingsScreen.tsx:174-179`

**Interfaces:**
- Consumes CSS utility `.f .rm-fade` defined in `src/styles/f/shell.css` (Task 4).

- [ ] **Step 1: Add failing assertions check (lightweight DOM check)**

In `frontend-app/src/app/routes.test.tsx` (or check directly in `AlertsScreen`/`GraphScreen` — let's add a focused test in `frontend-app/src/app/shells/ShellChromeContext.test.tsx`? Better: verify rendered `.rm-fade` wrapper class in `AlertsScreen`, `GraphScreen`, and desktop `SettingsShell` with a minimal test appended to `frontend-app/src/app/routes.test.tsx`):

```tsx
test('sub-tab content uses .rm-fade wrapper on /alerts and desktop /settings', async () => {
  const tb = createFakeTb({
    user: CUSTOMER,
    snapshots: {
      d1: makeSnapshot(
        { telemetry: { pt100_temp_c: 26, water_ph: 7 }, client: { alarm_rules: [] }, server: { active: true } },
        Date.now(),
      ),
    },
  })
  const alerts = renderApp(tb, '/alerts', { layout: 'phone' })
  await screen.findByRole('tablist', { name: 'หมวดแจ้งเตือน' })
  expect(document.querySelector('.al-stack .rm-fade')).not.toBeNull()
  alerts.unmount()

  renderApp(tb, '/settings', { layout: 'desk' })
  await waitFor(() => expect(document.querySelector('.setc .rm-fade')).not.toBeNull())
})
```

- [ ] **Step 2: Run the test to verify RED**

Run (in `frontend-app/`): `npx vitest run src/app/routes.test.tsx -t "sub-tab content uses .rm-fade"`
Expected: FAIL — `.al-stack .rm-fade` is `null`.

- [ ] **Step 3: Add `.rm-fade` wrappers in `AlertsScreen.tsx`, `GraphScreen.tsx`, `SettingsShell.tsx`, and `ShopSettingsScreen.tsx`**

In `frontend-app/src/screens/alerts/AlertsScreen.tsx`:

```tsx
        <div key={tab} className="rm-fade">
          {tab === 'feed' && <AlertsFeedTab a={a} selectedId={params.alarmId ?? null} />}
          {tab === 'rules' && (
            <DetailHost>
              <RulesTab />
            </DetailHost>
          )}
          {tab === 'channels' && <ChannelsTab />}
        </div>
```

In `frontend-app/src/screens/graph/GraphScreen.tsx`:
- On phone (`<div className="gr-stack">`): keep `{metricPicker}` and `{rangePicker}` outside the keyed wrapper; wrap everything below them (the power tiles, chart `<Card>`, out-of-range `<Card>`, and runs `<Card>`) inside `<div key={`${kind}:${range}`} className="rm-fade gr-stack">`.
- On desktop (`<div className="gr-desk">`): wrap its contents inside `<div key={`${kind}:${range}`} className="rm-fade gr-desk">`.

In `frontend-app/src/screens/settings/SettingsShell.tsx`:

```tsx
            <SettingsPane>
              <div key={pathname} className="rm-fade">
                <Outlet />
              </div>
            </SettingsPane>
```

In `frontend-app/src/screens/shop/ShopSettingsScreen.tsx`:

```tsx
        <SettingsPane>
          <div key={pathname} className="rm-fade">
            <Outlet />
          </div>
        </SettingsPane>
```

- [ ] **Step 4: Run `routes.test.tsx`, `alerts.test.tsx`, and `graph.test.tsx` (subset)**

Run (in `frontend-app/`): `npx vitest run src/app/routes.test.tsx -t "sub-tab content uses .rm-fade"`
Run (in `frontend-app/`): `npx vitest run src/screens/alerts/alerts.test.tsx`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/screens/alerts/AlertsScreen.tsx frontend-app/src/screens/graph/GraphScreen.tsx frontend-app/src/screens/settings/SettingsShell.tsx frontend-app/src/screens/shop/ShopSettingsScreen.tsx frontend-app/src/app/routes.test.tsx
git commit -m "feat(frontend): add subtle fade-in transitions on alerts, graph, and settings sub-tabs"
```

---

### Task 7: Persist Graph `kind` Preference (`fp.graphKind`) Alongside `range`

**Files:**
- Modify: `frontend-app/src/screens/graph/graphHelpers.ts:9-56`
- Modify: `frontend-app/src/screens/graph/GraphScreen.tsx:23-66`
- Modify: `frontend-app/src/screens/graph/GraphFullScreen.tsx:13-28`
- Test: `frontend-app/src/screens/graph/graph.test.tsx`

**Interfaces:**
- Produces from `@/screens/graph/graphHelpers`:
  - `export const KIND_KEY = 'fp.graphKind'`
  - `export function parseKindOrNull(raw: string | null): GraphKind | null`
  - `export function savedKind(): GraphKind`
  - `export function saveKind(kind: GraphKind): void`
  - `export function resolveKind(param: string | null): GraphKind`
- Consumed by Task 8 (`src/app/dataPrefetch.ts`).

- [ ] **Step 1: Add failing tests to `frontend-app/src/screens/graph/graph.test.tsx`**

Import `resolveKind`, `saveKind`, `savedKind` from `./graphHelpers` and add:

```tsx
describe('graph kind preference memory', () => {
  test('defaults to temp, persists chosen kind in sessionStorage, and lets explicit ?k win', () => {
    expect(savedKind()).toBe('temp')
    expect(resolveKind(null)).toBe('temp')
    saveKind('ph')
    expect(savedKind()).toBe('ph')
    expect(resolveKind(null)).toBe('ph')
    expect(resolveKind('power')).toBe('power')
    expect(resolveKind('invalid')).toBe('ph')
  })

  test('returning to /graph restores last picked metric', async () => {
    const tb = pondTb(
      { ...steady('pt100_temp_c', 26), ...steady('water_ph', 7.4) },
      runs24History(),
    )
    const first = renderApp(tb, '/graph', { layout: 'phone' })
    await screen.findByRole('radio', { name: 'pH' })
    await userEvent.click(screen.getByRole('radio', { name: 'pH' }))
    expect(savedKind()).toBe('ph')
    first.unmount()

    renderApp(tb, '/graph', { layout: 'phone' })
    await waitFor(() => expect(screen.getByRole('radio', { name: 'pH' })).toHaveAttribute('aria-checked', 'true'))
  })
})
```

- [ ] **Step 2: Run the new tests to verify RED**

Run (in `frontend-app/`): `npx vitest run src/screens/graph/graph.test.tsx -t "graph kind preference memory"`
Expected: FAIL — `savedKind` / `saveKind` / `resolveKind` not exported.

- [ ] **Step 3: Implement `kind` persistence in `graphHelpers.ts`, `GraphScreen.tsx`, and `GraphFullScreen.tsx`**

In `frontend-app/src/screens/graph/graphHelpers.ts`:

```ts
export const KIND_KEY = 'fp.graphKind'
export const RANGE_KEY = 'fp.range'
```

Add next to `parseKind`:

```ts
export function parseKindOrNull(raw: string | null): GraphKind | null {
  if (raw === 'ph' || raw === 'power' || raw === 'temp') return raw
  return null
}

export function parseKind(raw: string | null): GraphKind {
  return parseKindOrNull(raw) ?? 'temp'
}

export function savedKind(): GraphKind {
  try {
    return parseKindOrNull(sessionStorage.getItem(KIND_KEY)) ?? 'temp'
  } catch {
    return 'temp'
  }
}

export function saveKind(kind: GraphKind): void {
  try {
    sessionStorage.setItem(KIND_KEY, kind)
  } catch {
    // private mode or blocked storage: kind still updates in URL
  }
}

export function resolveKind(param: string | null): GraphKind {
  return parseKindOrNull(param) ?? savedKind()
}
```

In `frontend-app/src/screens/graph/GraphScreen.tsx`:
- Import `resolveKind`, `saveKind` (replace `parseKind`).
- Line 47: `const kind = resolveKind(searchParams.get('k'))`.
- Inside `pickKind`: call `saveKind(next)` before `setSearchParams({ k: next, r: range })`.

In `frontend-app/src/screens/graph/GraphFullScreen.tsx`:
- Import `resolveKind` (replace `parseKind`).
- Line 26: `const kind = resolveKind(searchParams.get('k'))`.
- Update line 105 `kind: ReturnType<typeof resolveKind>`.

- [ ] **Step 4: Run `graph.test.tsx` (full file)**

Run (in `frontend-app/`): `npx vitest run src/screens/graph/graph.test.tsx`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/screens/graph/graphHelpers.ts frontend-app/src/screens/graph/GraphScreen.tsx frontend-app/src/screens/graph/GraphFullScreen.tsx frontend-app/src/screens/graph/graph.test.tsx
git commit -m "feat(frontend): remember last viewed graph metric in sessionStorage"
```

---

### Task 8: Shared Graph Query-Option Builders, `dataPrefetch.ts`, Idle/Intent Trigger & Final Verification

**Files:**
- Modify: `frontend-app/src/pond/useGraphData.ts`
- Create: `frontend-app/src/app/dataPrefetch.ts`
- Create: `frontend-app/src/app/dataPrefetch.test.ts`
- Modify: `frontend-app/src/app/shells/CustomerF.tsx`

**Interfaces:**
- Produces from `@/pond/useGraphData`:
  - `export function waterGraphQueryOptions(tb: TbClient, pondId: string, range: RangeId, kind: 'temp' | 'ph', seriesKey: string, now?: number)`
  - `export function powerGraphQueryOptions(tb: TbClient, pondId: string, range: RangeId, now?: number)`
  - `export function powerLinesGraphQueryOptions(tb: TbClient, pondId: string, range: RangeId, now?: number)`
  - `export function runs24GraphQueryOptions(tb: TbClient, pondId: string, now?: number)`
  - `export function runsDailyGraphQueryOptions(tb: TbClient, pondId: string, range: RangeId, now?: number)`
- Produces from `@/app/dataPrefetch`:
  - `export const PREFETCH_CLEARED_MAX_PONDS = 3`
  - `export function prefetchAlertsData(qc: QueryClient, tb: TbClient, pondIds: string[]): void`
  - `export function prefetchGraphData(qc: QueryClient, tb: TbClient, pondId: string, opts?: { kind?: GraphKind; range?: RangeId; tempKey?: string }): void`
  - `export function prefetchDataForPath(pathname: string, ctx: { qc: QueryClient; tb: TbClient; pondIds: string[]; activePondId?: string; tempKey?: string }): void`

- [ ] **Step 1: Write failing tests in `frontend-app/src/app/dataPrefetch.test.ts`**

```ts
import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { qk } from '@/app/queryKeys'
import { saveKind, saveRange } from '@/screens/graph/graphHelpers'
import { createFakeTb } from '@/test/fakeTb'
import { PREFETCH_CLEARED_MAX_PONDS, prefetchAlertsData, prefetchDataForPath, prefetchGraphData } from './dataPrefetch'

afterEach(() => {
  sessionStorage.clear()
})

function withSaveData(value: boolean, fn: () => void) {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  const prev = nav.connection
  Object.defineProperty(nav, 'connection', { configurable: true, value: { saveData: value } })
  try {
    fn()
  } finally {
    Object.defineProperty(nav, 'connection', { configurable: true, value: prev })
  }
}

describe('dataPrefetch', () => {
  it('skips all prefetch calls when saveData is true', () => {
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'prefetchQuery')
    const tb = createFakeTb()
    withSaveData(true, () => {
      prefetchAlertsData(qc, tb, ['p1', 'p2'])
      prefetchGraphData(qc, tb, 'p1')
      prefetchDataForPath('/alerts', { qc, tb, pondIds: ['p1'], activePondId: 'p1' })
      prefetchDataForPath('/graph', { qc, tb, pondIds: ['p1'], activePondId: 'p1' })
    })
    expect(spy).not.toHaveBeenCalled()
  })

  it('caps alarmsCleared prefetch at PREFETCH_CLEARED_MAX_PONDS (3)', () => {
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'prefetchQuery').mockResolvedValue(undefined)
    const tb = createFakeTb()
    prefetchAlertsData(qc, tb, ['p1', 'p2', 'p3', 'p4', 'p5'])
    expect(spy).toHaveBeenCalledTimes(PREFETCH_CLEARED_MAX_PONDS)
    expect(spy.mock.calls.map((c) => c[0].queryKey)).toEqual([
      qk.alarmsCleared('p1'),
      qk.alarmsCleared('p2'),
      qk.alarmsCleared('p3'),
    ])
  })

  it('prefetches exact saved (kind, range) pair and matching runs query', () => {
    saveKind('ph')
    saveRange('7d')
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'prefetchQuery').mockResolvedValue(undefined)
    const tb = createFakeTb()
    prefetchGraphData(qc, tb, 'p1')
    expect(spy.mock.calls.map((c) => c[0].queryKey)).toEqual([
      qk.graphSeries('p1', '7d', 'ph', 'water_ph'),
      qk.graphRuns('p1', '7d'),
    ])
  })

  it('prefetches power energy + power lines + runs24 when savedKind is power and range is 24h', () => {
    saveKind('power')
    saveRange('24h')
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'prefetchQuery').mockResolvedValue(undefined)
    const tb = createFakeTb()
    prefetchGraphData(qc, tb, 'p1')
    expect(spy.mock.calls.map((c) => c[0].queryKey)).toEqual([
      qk.graph('p1', '24h', 'power'),
      qk.graphSeries('p1', '24h', 'power', 'power_w'),
      qk.graphRuns('p1', '24h'),
    ])
  })

  it('silently swallows rejected prefetch queries', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const tb = createFakeTb()
    tb.clearedAlarms = async () => { throw new Error('boom') }
    expect(() => prefetchAlertsData(qc, tb, ['p1'])).not.toThrow()
    await Promise.resolve()
  })
})
```

- [ ] **Step 2: Run `dataPrefetch.test.ts` to verify RED**

Run (in `frontend-app/`): `npx vitest run src/app/dataPrefetch.test.ts`
Expected: FAIL — cannot resolve `./dataPrefetch`.

- [ ] **Step 3: Export query-option builders from `useGraphData.ts`, create `dataPrefetch.ts`, and wire `CustomerF.tsx`**

In `frontend-app/src/pond/useGraphData.ts`:
- Import `queryOptions` from `@tanstack/react-query` and `type TbClient` from `@/tb/client`.
- Export the 5 pure option builders (exact same `queryKey`, `queryFn`, `staleTime: STALE_TIME.history`, `refetchInterval: 5 * 60_000` as existing hooks):
  - `waterGraphQueryOptions(tb, pondId, range, kind, seriesKey, now)`
  - `powerGraphQueryOptions(tb, pondId, range, now)`
  - `powerLinesGraphQueryOptions(tb, pondId, range, now)`
  - `runs24GraphQueryOptions(tb, pondId, now)`
  - `runsDailyGraphQueryOptions(tb, pondId, range, now)`
- Update `useGraphData` to spread those builders into its `useQuery({ ...builder(...), enabled: ... })` calls so query keys and functions live in one place.

Create `frontend-app/src/app/dataPrefetch.ts`:

```ts
import type { QueryClient } from '@tanstack/react-query'
import { qk, STALE_TIME } from '@/app/queryKeys'
import { shouldPreloadRoutes } from '@/app/routePreload'
import { HISTORY_DAYS } from '@/domain/alerts'
import type { RangeId } from '@/domain/history'
import {
  powerGraphQueryOptions,
  powerLinesGraphQueryOptions,
  runs24GraphQueryOptions,
  runsDailyGraphQueryOptions,
  waterGraphQueryOptions,
  type GraphKind,
} from '@/pond/useGraphData'
import { savedKind, savedRange } from '@/screens/graph/graphHelpers'
import type { TbClient } from '@/tb/client'

export const PREFETCH_CLEARED_MAX_PONDS = 3

export function prefetchAlertsData(qc: QueryClient, tb: TbClient, pondIds: string[]): void {
  if (!shouldPreloadRoutes()) return
  for (const id of pondIds.slice(0, PREFETCH_CLEARED_MAX_PONDS)) {
    void qc
      .prefetchQuery({
        queryKey: qk.alarmsCleared(id),
        queryFn: () => tb.clearedAlarms(id, Date.now() - HISTORY_DAYS * 86_400_000),
        staleTime: STALE_TIME.summary,
      })
      .catch(() => {})
  }
}

export function prefetchGraphData(
  qc: QueryClient,
  tb: TbClient,
  pondId: string,
  opts: { kind?: GraphKind; range?: RangeId; tempKey?: string } = {},
): void {
  if (!shouldPreloadRoutes() || !pondId) return
  const kind = opts.kind ?? savedKind()
  const range = opts.range ?? savedRange()
  if (kind === 'power') {
    void qc.prefetchQuery(powerGraphQueryOptions(tb, pondId, range)).catch(() => {})
    void qc.prefetchQuery(powerLinesGraphQueryOptions(tb, pondId, range)).catch(() => {})
  } else {
    const seriesKey = kind === 'temp' ? (opts.tempKey || 'pt100_temp_c') : 'water_ph'
    void qc.prefetchQuery(waterGraphQueryOptions(tb, pondId, range, kind, seriesKey)).catch(() => {})
  }
  const runsOpt = range === '24h' ? runs24GraphQueryOptions(tb, pondId) : runsDailyGraphQueryOptions(tb, pondId, range)
  void qc.prefetchQuery(runsOpt).catch(() => {})
}

export function prefetchDataForPath(
  pathname: string,
  ctx: { qc: QueryClient; tb: TbClient; pondIds: string[]; activePondId?: string; tempKey?: string },
): void {
  if (!shouldPreloadRoutes()) return
  const clean = pathname.split('?')[0].split('#')[0]
  if (/^\/alerts(\/|$)/.test(clean)) {
    prefetchAlertsData(ctx.qc, ctx.tb, ctx.pondIds)
  } else if (/^\/graph(\/|$)/.test(clean) && ctx.activePondId) {
    prefetchGraphData(ctx.qc, ctx.tb, ctx.activePondId, { tempKey: ctx.tempKey })
  }
}
```

Update `frontend-app/src/app/shells/CustomerF.tsx`:
- Import `useCallback`, `useEffect` from `'react'`, `useLocation` from `'react-router'`, `useQueryClient` from `'@tanstack/react-query'`, `useTb` from `'@/tb/context'`, `shouldPreloadRoutes` from `'@/app/routePreload'`, and `prefetchAlertsData`, `prefetchDataForPath`, `prefetchGraphData` from `'@/app/dataPrefetch'`.
- Read `const { pathname } = useLocation()`, `const qc = useQueryClient()`, `const tb = useTb()`.
- Destructure `loading: pondsLoading` from `usePonds()`.
- Compute `const activePondId = directPondId ?? ponds[0]?.id ?? ''` and `const activeTempKey = ponds.find((p) => p.id === activePondId)?.view?.tempKey`.
- Keep `const pondIdsKey = ponds.map((p) => p.id).join(',')` so the idle `useEffect` only re-runs when the set of ponds, `activePondId`, or `activeTempKey` actually changes.
- Idle prefetch `useEffect` (skip on `/start`, `!staff` only, respects `saveData`):

```tsx
  useEffect(() => {
    if (staff || pondsLoading || !pondIdsKey || pathname.startsWith('/start') || !shouldPreloadRoutes()) return
    const ids = pondIdsKey.split(',')
    const run = () => {
      prefetchAlertsData(qc, tb, ids)
      if (activePondId) prefetchGraphData(qc, tb, activePondId, { tempKey: activeTempKey })
    }
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, { timeout: 1500 })
      return () => w.cancelIdleCallback?.(id)
    }
    const id = window.setTimeout(run, 800)
    return () => window.clearTimeout(id)
  }, [staff, pondsLoading, pondIdsKey, pathname, activePondId, activeTempKey, qc, tb])

  const onIntentData = useCallback(
    (path: string) => {
      if (staff || !pondIdsKey) return
      prefetchDataForPath(path, {
        qc,
        tb,
        pondIds: pondIdsKey.split(','),
        activePondId: activePondId || undefined,
        tempKey: activeTempKey,
      })
    },
    [staff, pondIdsKey, activePondId, activeTempKey, qc, tb],
  )
```

- Pass `onIntentData={staff ? undefined : onIntentData}` to `<ShellProvider ...>`.

- [ ] **Step 4: Run `dataPrefetch.test.ts` + `useGraphData.test.ts`**

Run (in `frontend-app/`): `npx vitest run src/app/dataPrefetch.test.ts src/pond/useGraphData.test.ts`
Expected: PASS (0 failures).

- [ ] **Step 5: Run Full Fast Gate (typecheck, lint, guard, targeted Vitest, build, size)**

Run (in `frontend-app/`):
1. `npm run typecheck` — Expected: exit 0
2. `npm run lint` — Expected: exit 0 (0 errors)
3. `npm run guard` — Expected: `arch.test.ts`, `fTokens.test.ts`, `css.test.ts` all pass
4. `npx vitest run src/styles/fTokens.test.ts src/ui/usePresence.test.tsx src/ui/overlays.test.tsx src/ui/controls.test.tsx src/ui/status.test.tsx src/ui/lists.test.tsx src/ui/shell.test.tsx src/app/shells/ShellChromeContext.test.tsx src/app/shells/AppShell.test.tsx src/app/frames.test.tsx src/app/routes.test.tsx src/app/dataPrefetch.test.ts src/pond/useGraphData.test.ts src/screens/graph/graph.test.tsx src/screens/alerts/alerts.test.tsx` — Expected: all pass
5. `npm run build` (`BypassSandbox: true` if sandbox blocks `vite-plugin-pwa`) — Expected: exit 0
6. `npm run size` — Expected: exit 0, initial JS `< 250 KB` gzip

- [ ] **Step 6: Commit**

```powershell
git add frontend-app/src/pond/useGraphData.ts frontend-app/src/app/dataPrefetch.ts frontend-app/src/app/dataPrefetch.test.ts frontend-app/src/app/shells/CustomerF.tsx
git commit -m "feat(frontend): add idle and intent data prefetch for alerts and saved graph preference"
```

---

## Self-Review Check

- **Spec coverage:**
  - Persistent `AppShell` + `/start` & `/graph/full` excluded + `/shop` under `LazyRequireShop`: Tasks 1, 4, 5.
  - Direct `<AppShell>` callers (`SettingsShell`, `AddPondScreen`, `ShopSettingsScreen`) converted to `<ShellFrame>`: Task 5.
  - `ShopFReady` `<Suspense>` wrapped with `DelayedFallback`: Tasks 1, 5.
  - Per-route in-memory scroll memory (restore on tab/POP, reset on drill-in PUSH, preserve on desktop Drawer): Task 4.
  - `BottomNav` instant show/hide on `form` pages: Task 4 (verified in Task 4 test).
  - GPU `transform` `BottomNav .pill` + `::before` + `scrollbar-gutter: stable`: Task 4.
  - 4 M3 motion tokens (`enter`, `exit`, `panel-exit`, `std`) scaled by `--m`: Task 1.
  - Route transitions (`rm-fade` pure fade-in for tabs, `rm-push`/`rm-pop` for phone sub-pages): Task 4.
  - Sub-tab pure fade-in (`/alerts`, `/graph`, desktop `<SettingsPane>`): Task 6.
  - `usePresence` + `Sheet`/`Drawer`/`Dialog`/`Popover` exit animations + immediate trap/scroll-lock release + desktop `DetailHost` exit: Tasks 2, 5.
  - `Toast` enter/exit, `Tabs` sliding `.tind` + fallback `::before`, diagonal `-65deg` 2s shimmer, hover/active `background` transitions: Tasks 3, 4.
  - Persist graph `kind` (`fp.graphKind`) alongside `range` (`fp.range`): Task 7.
  - Shared `useGraphData` query-option builders + `dataPrefetch.ts` (`PREFETCH_CLEARED_MAX_PONDS = 3`, `saveData` guard, exact `(savedKind, savedRange)`, idle trigger in `CustomerF` skipping `/start`, `onIntentData`): Task 8.
- **No placeholders / no TBD:** every step contains exact file paths, signatures, code blocks, commands, and expected results.
- **Type & name consistency:** `DelayedFallback`, `canAnimateMotion`, `usePresence`, `ShellChrome`, `useHasPersistentShell`, `useRegisterShellChrome`, `PersistentShellLayout`, `ShellFrame`, `parseKindOrNull`, `savedKind`, `saveKind`, `resolveKind`, `waterGraphQueryOptions`, `powerGraphQueryOptions`, `powerLinesGraphQueryOptions`, `runs24GraphQueryOptions`, `runsDailyGraphQueryOptions`, `PREFETCH_CLEARED_MAX_PONDS`, `prefetchAlertsData`, `prefetchGraphData`, `prefetchDataForPath` match identically across every task.
- **Quick note before executing Task 8:** inspect `src/pond/useGraphData.ts` lines 109–196 when refactoring into `queryOptions(...)` to preserve exact existing `refetchInterval`, `staleTime`, and key shapes; inspect `npm run size` output carefully (if `graphHelpers.ts` adds noticeable bytes, confirm headroom remains healthy under `250 KB`).
