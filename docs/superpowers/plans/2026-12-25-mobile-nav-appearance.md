# Mobile Navigation Appearance (`floating` / `top` / `drawer`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users pick their mobile navigation style (`floating` pill, `top` tab strip, or left `drawer` menu) and theme during `/start` onboarding and anytime later in `หน้าตาแอป` (`/settings/display` and `/shop/settings/display`), persisted on the user's ThingsBoard account with dynamic `theme-color` / `color-scheme` sync.

**Architecture:** Extend `Display` (`src/settings/display.ts`) with `navStyle: 'floating' | 'top' | 'drawer'` (default `'floating'`), which automatically syncs through the existing `DisplayProvider` (`PUT /api/user/settings` under `fishpump` + `fp.display` / `fp.imp.display` caches). Keep `src/ui/` pure by creating `TopTabs` and `NavStylePicker` without importing `@/settings/*`, extending `AppBar` (`left="menu"`) and `Drawer` (`side="left"`), and wiring all 3 mobile modes inside `AppShell` (`layout === 'phone'` only; `narrow`/`desk` unchanged). Reorder `/start` to 3 steps + `พร้อมแล้ว` with Appearance first (Telegram skip still jumps to Step 4 `พร้อมแล้ว`).

**Tech Stack:** React 19, TypeScript, React Router 7, Vitest + Testing Library + `vitest-axe`, Vite, F Design System tokens (`src/styles/tokens.ts` → `styles/f/tokens.css`), Solar icons (`scripts/gen-icons.mjs` → `src/ui/icons.gen.ts`).

**Spec:** [`docs/superpowers/specs/2026-12-25-mobile-nav-appearance-design.md`](../specs/2026-12-25-mobile-nav-appearance-design.md)

## Global Constraints

- Edit only files under `frontend-app/` and corresponding docs under `docs/`. Stay on the active feature branch (no new branch/worktree, no push/merge/PR).
- Exact `navStyle` values: `'floating' | 'top' | 'drawer'` (no 4th full-width legacy bar). Default: `'floating'`.
- Storage: account-scoped in ThingsBoard `/api/user/settings` under `fishpump.navStyle` (cached in `fp.display` and `fp.imp.display`). Existing accounts with `onboarded_at` are NOT sent back to `/start`.
- Desktop/narrow (`layout !== 'phone'`) keeps `SideNav` / `SideRail` unchanged; `navStyle` applies only on `layout === 'phone'`.
- In `drawer` mode, deep/detail pages with `onBack` keep `<` back arrow; only top-level pages (`!onBack`) show `☰`. When `form === true`, hide `floating` pill, `top` tabs, and `menu` drawer trigger.
- Design system invariants (`src/arch.test.ts` & `src/styles/css.test.ts`):
  - Never hardcode `#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()`, or Tailwind colour utilities in `src/ui/`, `src/screens/`, or `src/styles/f/*.css` (outside `tokens.css`). Never use `!important`.
  - Never hand-edit `src/styles/f/tokens.css` or `src/ui/icons.gen.ts`; always regenerate them.
  - `src/ui/` imports NO data layer (only `@/settings/useDisplay` and `@/app/layout` are allowlisted).
  - Zero inline UI icon `<svg>` tags in `src/ui/` or `src/screens/` (CSS wireframe preview in `NavStylePicker` uses HTML/CSS only).
  - Zero `vitest-axe` violations in light & dark themes.
  - Keep Thai copy exact; code comments/identifiers/commit messages in English.
- Verification commands run inside `frontend-app/` (Fast Gate: `typecheck`, `lint`, `guard`, targeted Vitest, `build`, `size`). Do not run Playwright E2E and `npm run dev:mock` concurrently.
- Remember: working tree already contains unrelated uncommitted files from earlier sessions — stage ONLY the specific files touched by each task when committing.

---

### Task 1: Add `navStyle` to `Display`, `menu` icon, `shadow-pill` token, and dynamic `theme-color`

**Files:**
- Modify: `frontend-app/src/settings/display.ts`
- Modify: `frontend-app/src/settings/useDisplay.test.tsx`
- Modify: `frontend-app/src/ui/Icon.tsx`
- Modify: `frontend-app/scripts/gen-icons.mjs`
- Regenerate: `frontend-app/src/ui/icons.gen.ts`
- Modify: `frontend-app/src/ui/Icon.test.tsx`
- Modify: `frontend-app/src/styles/tokens.ts`
- Regenerate: `frontend-app/src/styles/f/tokens.css`
- Modify: `frontend-app/index.html`
- Modify: `frontend-app/src/app/FRoot.tsx`

**Interfaces:**
- Produces:
  - `export type NavStyle = 'floating' | 'top' | 'drawer'` (in `src/settings/display.ts`)
  - `Display.navStyle: NavStyle` (default `'floating'`)
  - `IconName` includes `'menu'` (total `74` icons)
  - CSS token `--shadow-pill` (light + dark in `src/styles/f/tokens.css`)
  - Dynamic `<meta name="theme-color">` synced to `F_TOKENS.page[theme]` in `FRoot` + boot script in `index.html`, plus `<meta name="color-scheme" content="light dark" />`

- [ ] **Step 1: Add failing tests for `navStyle` parsing/saving and `menu` icon count**

In `frontend-app/src/settings/useDisplay.test.tsx`, append:
```tsx
test('navStyle defaults to floating, parses valid values, falls back on invalid values, and saves to account', async () => {
  const { parseDisplay } = await import('./display')
  expect(DEFAULT_DISPLAY.navStyle).toBe('floating')
  expect(parseDisplay({ navStyle: 'top' }).navStyle).toBe('top')
  expect(parseDisplay({ navStyle: 'drawer' }).navStyle).toBe('drawer')
  expect(parseDisplay({ navStyle: 'bottom' }).navStyle).toBe('floating')
  expect(parseDisplay({}).navStyle).toBe('floating')

  const tb = signedIn({ fishpump: { theme: 'dark' } })
  const { result } = renderHook(() => useDisplay(), { wrapper: wrapper(tb) })
  await waitFor(() => expect(result.current.ready).toBe(true))
  expect(result.current.display.navStyle).toBe('floating')

  let status: string | undefined
  await act(async () => {
    status = await result.current.save({ navStyle: 'top' })
  })
  expect(status).toBe('ok')
  expect(result.current.display.navStyle).toBe('top')
  expect(cached().navStyle).toBe('top')
  expect(tb.savedSettings.at(-1)?.fishpump).toMatchObject({ theme: 'dark', navStyle: 'top' })
})
```

In `frontend-app/src/ui/Icon.test.tsx`, update line 9:
```tsx
    expect(names).toHaveLength(74)
```

- [ ] **Step 2: Run tests to verify failure**

Run (in `frontend-app/`):
```powershell
npx vitest run src/settings/useDisplay.test.tsx src/ui/Icon.test.tsx
```
Expected: FAIL (`navStyle` missing on `Display`, `names` length is 73 instead of 74).

- [ ] **Step 3: Implement `navStyle` in `src/settings/display.ts`**

Replace `frontend-app/src/settings/display.ts` with:
```ts
export type ThemeChoice = 'light' | 'dark' | 'system'
export type TextSize = 'normal' | 'large' | 'xlarge'
export type NavStyle = 'floating' | 'top' | 'drawer'

export interface Display {
  theme: ThemeChoice
  textSize: TextSize
  navStyle: NavStyle
  motion: boolean
  vibrate: boolean
  /** baht per kWh */
  unitPrice: number
}

export const DEFAULT_DISPLAY: Display = {
  theme: 'light',
  textSize: 'normal',
  navStyle: 'floating',
  motion: true,
  vibrate: true,
  unitPrice: 5,
}

export const TEXT_SCALE: Record<TextSize, string> = { normal: '100%', large: '115%', xlarge: '130%' }

const THEMES: ThemeChoice[] = ['light', 'dark', 'system']
const SIZES: TextSize[] = ['normal', 'large', 'xlarge']
const NAV_STYLES: NavStyle[] = ['floating', 'top', 'drawer']

/** Read the stored value field by field: anything of the wrong type or out of range falls back to its default. */
export function parseDisplay(raw: unknown): Display {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_DISPLAY
  return {
    theme: THEMES.includes(r.theme as ThemeChoice) ? (r.theme as ThemeChoice) : d.theme,
    textSize: SIZES.includes(r.textSize as TextSize) ? (r.textSize as TextSize) : d.textSize,
    navStyle: NAV_STYLES.includes(r.navStyle as NavStyle) ? (r.navStyle as NavStyle) : d.navStyle,
    motion: typeof r.motion === 'boolean' ? r.motion : d.motion,
    vibrate: typeof r.vibrate === 'boolean' ? r.vibrate : d.vibrate,
    unitPrice:
      typeof r.unitPrice === 'number' && Number.isFinite(r.unitPrice) && r.unitPrice >= 1 && r.unitPrice <= 15 ? r.unitPrice : d.unitPrice,
  }
}
```

- [ ] **Step 4: Add `menu` icon in `Icon.tsx` and `scripts/gen-icons.mjs`, then regenerate `icons.gen.ts`**

In `frontend-app/src/ui/Icon.tsx`, add `'menu' | ` right after `'mail' | `:
```ts
  | 'lock' | 'login' | 'logout' | 'mail' | 'menu' | 'moon' | 'off' | 'ok' | 'palette' | 'pause' | 'pen' | 'people' | 'ph'
```

In `frontend-app/scripts/gen-icons.mjs`:
1. Update expected count check:
```js
if (names.length !== 74) throw new Error(`expected 74 IconNames, found ${names.length}`)
```
2. Add deterministic `EXTRA_ICONS` entry for `menu` right before `const out = []`:
```js
// Icons not bundled in design/icons/solar*.json, written in Solar linear style (24x24, stroke-width 1.5).
const EXTRA_ICONS = {
  menu: {
    line: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M20 7L4 7"/><path d="M20 12L4 12"/><path d="M20 17L4 17"/></g>',
  },
}
```
3. Inside `for (const n of names.slice().sort())`, handle `EXTRA_ICONS[n]` before the `sol[n]` lookup:
```js
  if (EXTRA_ICONS[n]) {
    const line = EXTRA_ICONS[n].line
    const duo = EXTRA_ICONS[n].duo ?? line
    out.push(`  ${n}: { duo: ${JSON.stringify(duoLayer(noHex(duo)))}, line: ${JSON.stringify(noHex(line))} },`)
    continue
  }
```

Run (in `frontend-app/`):
```powershell
node scripts/gen-icons.mjs
```
Expected: `wrote 74 icons`.

- [ ] **Step 5: Add `shadow-pill` token in `src/styles/tokens.ts` and regenerate `src/styles/f/tokens.css`**

In `frontend-app/src/styles/tokens.ts`:
- Inside `SHADOW`:
```ts
  pill: '0 0 0 1px rgba(16,24,40,.07), 0 10px 26px -10px rgba(16,24,40,.28), 0 2px 6px rgba(16,24,40,.06)',
```
- Inside `F_SCALE.shadowDark`:
```ts
    pill: '0 0 0 1px rgba(255,255,255,.12), 0 14px 32px -10px rgba(0,0,0,.65)',
```

Run (in `frontend-app/`):
```powershell
$env:UPDATE_TOKENS='1'; npx vitest run src/styles/fTokens.test.ts; Remove-Item Env:UPDATE_TOKENS
```
Expected: PASS and `src/styles/f/tokens.css` updated with `--shadow-pill`.

- [ ] **Step 6: Add `color-scheme` and dynamic `theme-color` sync in `index.html` and `src/app/FRoot.tsx`**

In `frontend-app/index.html`:
- Right after `<meta name="text-scale" content="scale" />`:
```html
    <meta name="color-scheme" content="light dark" />
```
- At the end of the inline boot script (right after `document.documentElement.dataset.bootTheme = theme;`):
```js
        var tc = document.querySelector('meta[name="theme-color"]');
        if (tc) tc.setAttribute('content', theme === 'dark' ? '#0E131C' : '#FFFFFF');
```

In `frontend-app/src/app/FRoot.tsx`, import `F_TOKENS` from `@/styles/tokens` and sync `<meta name="theme-color">`:
```tsx
import { F_TOKENS } from '@/styles/tokens'
```
Inside `Inner`, add:
```tsx
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', F_TOKENS.page[theme])
  }, [theme])
```

- [ ] **Step 7: Run tests and guard checks for Task 1**

Run (in `frontend-app/`):
```powershell
npx vitest run src/settings/useDisplay.test.tsx src/ui/Icon.test.tsx src/styles/fTokens.test.ts src/arch.test.ts src/styles/css.test.ts
```
Expected: All PASS.

- [ ] **Step 8: Commit Task 1**

```bash
git add frontend-app/src/settings/display.ts frontend-app/src/settings/useDisplay.test.tsx frontend-app/src/ui/Icon.tsx frontend-app/scripts/gen-icons.mjs frontend-app/src/ui/icons.gen.ts frontend-app/src/ui/Icon.test.tsx frontend-app/src/styles/tokens.ts frontend-app/src/styles/f/tokens.css frontend-app/index.html frontend-app/src/app/FRoot.tsx
git commit -m "feat(frontend): add navStyle setting, menu icon, pill shadow token, and theme-color sync"
```

---

### Task 2: Extend `AppBar` (`left="menu"`) and `Drawer` (`side="left"`)

**Files:**
- Modify: `frontend-app/src/ui/AppBar.tsx`
- Modify: `frontend-app/src/ui/Drawer.tsx`
- Modify: `frontend-app/src/styles/f/overlay.css`
- Modify: `frontend-app/src/ui/shell.test.tsx`

**Interfaces:**
- Consumes: `IconName` `'menu'` from Task 1.
- Produces:
  - `AppBar` accepts `left?: 'back' | 'account' | 'menu' | null`, `onMenu?: () => void`, `menuOpen?: boolean`
  - `Drawer` accepts `side?: 'right' | 'left'` (default `'right'`)

- [ ] **Step 1: Add failing tests for `AppBar` `left="menu"` and `Drawer` `side="left"`**

Append to `AppBar` describe block in `frontend-app/src/ui/shell.test.tsx` (or before `describe('BottomNav')`):
```tsx
  it('left="menu" renders menu IconButton with aria-expanded and calls onMenu', async () => {
    const onMenu = vi.fn()
    const { container } = render(
      <div className="f">
        <AppBar title="บ่อ" left="menu" onMenu={onMenu} menuOpen={false} />
      </div>,
    )
    const btn = screen.getByRole('button', { name: 'เปิดเมนู' })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(btn)
    expect(onMenu).toHaveBeenCalledTimes(1)
    expect(await axe(container)).toHaveNoViolations()
  })
```

Also add a test in `frontend-app/src/ui/shell.test.tsx` verifying `Drawer` `side="left"` sets `data-side="left"` (wrapping with `FRoot` from `@/app/FRoot` so `OverlayLayerContext` is mounted):
```tsx
  it('Drawer side="left" anchors left with data-side attribute', () => {
    render(
      <FRoot theme="light" motion forceLayout="phone">
        <Drawer open onClose={() => {}} title="เมนู" side="left">
          <p>รายการ</p>
        </Drawer>
      </FRoot>,
    )
    expect(screen.getByRole('dialog', { name: 'เมนู' })).toHaveAttribute('data-side', 'left')
  })
```

- [ ] **Step 2: Run tests to verify failure**

Run (in `frontend-app/`):
```powershell
npx vitest run src/ui/shell.test.tsx
```
Expected: FAIL (`left="menu"` not supported / `side` prop not accepted).

- [ ] **Step 3: Update `AppBar.tsx`**

In `frontend-app/src/ui/AppBar.tsx`, extend props and render branch:
```tsx
export function AppBar({ title, subtitle, left = null, onBack, onAccount, onMenu, menuOpen, accountName, right, onTitle }: {
  title: string
  subtitle?: string
  left?: 'back' | 'account' | 'menu' | null
  onBack?: () => void
  /** the press of the `account` left button (doc 2 gives it no handler of its own) */
  onAccount?: () => void
  /** the press of the `menu` left button (drawer navigation mode) */
  onMenu?: () => void
  /** whether the navigation drawer opened by `menu` is currently open */
  menuOpen?: boolean
  /** name shown as an initial Avatar for the `account` left button */
  accountName?: string
  /** usually the bell IconButton */
  right?: ReactNode
  /** opens the pond sheet; the title then shows a down arrow */
  onTitle?: () => void
}) {
```
Inside `<div className="abl">`, add right after the `back` branch:
```tsx
        {left === 'menu' && <IconButton icon="menu" label="เปิดเมนู" expanded={menuOpen} onClick={onMenu} />}
```

- [ ] **Step 4: Update `Drawer.tsx` and `src/styles/f/overlay.css`**

In `frontend-app/src/ui/Drawer.tsx`, add `side = 'right'` to `Drawer` and `DrawerBody` props (`side?: 'right' | 'left'`), and set `data-side={side === 'left' ? 'left' : undefined}` on the `.drw` dialog element.

In `frontend-app/src/styles/f/overlay.css`, add left-side slide keyframes right after `f-drw` / `f-drw-out`:
```css
@keyframes f-drw-l { from { transform: translateX(-100%); } to { transform: none; } }
@keyframes f-drw-l-out { from { transform: none; } to { transform: translateX(-100%); } }
```
And right after `.f .drw:focus { outline: none; }`:
```css
.f .drw[data-side="left"] {
  left: 0;
  right: auto;
  width: min(17.5rem, 82vw);
  box-shadow: var(--shadow-pop);
  animation: f-drw-l var(--t-panel) both;
}
```
And right after `.f .drw[data-closing]`:
```css
.f .drw[data-side="left"][data-closing] { animation: f-drw-l-out var(--t-panel-exit) both; pointer-events: none; }
```

- [ ] **Step 5: Run tests and CSS guard**

Run (in `frontend-app/`):
```powershell
npx vitest run src/ui/shell.test.tsx src/ui/overlays.test.tsx src/styles/css.test.ts
```
Expected: All PASS.

- [ ] **Step 6: Commit Task 2**

```bash
git add frontend-app/src/ui/AppBar.tsx frontend-app/src/ui/Drawer.tsx frontend-app/src/styles/f/overlay.css frontend-app/src/ui/shell.test.tsx
git commit -m "feat(ui): support left menu button on AppBar and left-anchored Drawer"
```

---

### Task 3: Restyle `BottomNav` as Floating Pill and create `TopTabs`

**Files:**
- Create: `frontend-app/src/ui/TopTabs.tsx`
- Modify: `frontend-app/src/styles/f/shell.css`
- Modify: `frontend-app/src/ui/shell.test.tsx`

**Interfaces:**
- Consumes: `BottomTab` type from `./BottomNav`, `--shadow-pill` token from Task 1.
- Produces:
  - `export function TopTabs({ tabs, current, onChange, onIntent }: { tabs: BottomTab[]; current: string; onChange: (key: string) => void; onIntent?: (key: string) => void })`
  - Floating pill CSS on `.f .nav` + `.f .shell[data-nav="floating"] .shmain` clearance + `.f .shell[data-nav="top"] .abar` flat seam + `.f .ttabs` / `.f .ttab` + `.f .drw-nav` / `.f .drw-item` / `.f .drw-acct` styles in `shell.css`.

- [ ] **Step 1: Write failing tests for `TopTabs`**

In `frontend-app/src/ui/shell.test.tsx`, import `TopTabs` from `./TopTabs` and add:
```tsx
describe('TopTabs', () => {
  it('renders 4 horizontal tabs with aria-current, count badge, lock label, and passes axe', async () => {
    const onChange = vi.fn()
    const { container } = render(
      <div className="f">
        <TopTabs
          tabs={[
            tabs[0],
            tabs[1],
            { ...tabs[2], count: 3 },
            { ...tabs[3], locked: true },
          ]}
          current="b"
          onChange={onChange}
        />
      </div>,
    )
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getAllByRole('button')).toHaveLength(4)
    expect(within(nav).getByRole('button', { name: 'กราฟ' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('button', { name: /แจ้งเตือน.*3/ })).toBeInTheDocument()
    await userEvent.click(within(nav).getByRole('button', { name: /ตั้งค่า.*เฉพาะเจ้าของร้าน/ }))
    expect(onChange).toHaveBeenCalledWith('d')
    expect(await axe(container)).toHaveNoViolations()
  })
})
```

- [ ] **Step 2: Run test to verify failure**

Run (in `frontend-app/`):
```powershell
npx vitest run src/ui/shell.test.tsx
```
Expected: FAIL (`Cannot find module './TopTabs'`).

- [ ] **Step 3: Create `frontend-app/src/ui/TopTabs.tsx`**

```tsx
import type { CSSProperties } from 'react'
import type { BottomTab } from './BottomNav'
import { Icon } from './Icon'

/** Horizontal 4-tab strip placed directly under AppBar when mobile navStyle is 'top'. */
export function TopTabs({ tabs, current, onChange, onIntent }: {
  tabs: BottomTab[]
  current: string
  onChange: (key: string) => void
  onIntent?: (key: string) => void
}) {
  return (
    <nav className="ttabs" aria-label="เมนู" style={{ '--n': tabs.length } as CSSProperties}>
      {tabs.map((t) => {
        const on = t.key === current
        return (
          <button
            key={t.key}
            type="button"
            className="ttab"
            aria-current={on ? 'page' : undefined}
            onPointerEnter={() => onIntent?.(t.key)}
            onPointerDown={() => onIntent?.(t.key)}
            onFocus={() => onIntent?.(t.key)}
            onClick={() => onChange(t.key)}
          >
            <span className="ttw">{t.text}</span>
            {!!t.count && <span className="tcnt num" aria-hidden="true">{t.count}</span>}
            {t.locked && <span className="tlk" aria-hidden="true"><Icon name="lock" size={16} /></span>}
            {!!t.count && <span className="sr-only"> {t.count}</span>}
            {t.locked && <span className="sr-only">, เฉพาะเจ้าของร้าน</span>}
          </button>
        )
      })}
    </nav>
  )
}
```

- [ ] **Step 4: Update `frontend-app/src/styles/f/shell.css` for Floating Pill `BottomNav`, `TopTabs`, and left-drawer nav list**

1. Replace the `.f .nav` block (lines 163-241) so `.f .nav` renders as the floating rounded capsule (`border-radius: var(--r-full)`, `height: 3.875rem`, `position: absolute; left: 1rem; right: 1rem; bottom: calc(.75rem + env(safe-area-inset-bottom, 0px))`, `background: color-mix(in srgb, var(--bar-bg) 94%, transparent)`, `backdrop-filter: blur(14px)`, `box-shadow: var(--shadow-pill)`), keeping `.pill`, `.tab`, `.bti`, `.btw`, `.bcnt`, `.blk`, `.rlk` vertically centered with zero label clipping:
```css
/* ---------- BottomNav (floating pill on phone) ---------- */
.f .shell[data-nav="floating"] .shmain {
  padding-bottom: calc(5.75rem + env(safe-area-inset-bottom, 0px));
}
.f .nav {
  position: absolute;
  left: 1rem;
  right: 1rem;
  bottom: calc(.75rem + env(safe-area-inset-bottom, 0px));
  z-index: 5;
  box-sizing: border-box;
  height: 3.875rem;
  padding: .25rem .5rem;
  border-radius: var(--r-full);
  display: grid;
  grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr));
  background: color-mix(in srgb, var(--bar-bg) 94%, transparent);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow: var(--shadow-pill);
  overflow-x: clip;
}
.f .pill {
  position: absolute;
  top: .375rem;
  left: .5rem;
  width: calc((100% - 1rem) / var(--n, 4));
  height: 1.75rem;
  transform: translateX(calc(var(--i, 0) * 100%));
  transition: transform calc(var(--m) * .32s) cubic-bezier(.2, 0, 0, 1);
  pointer-events: none;
}
.f .pill::before {
  content: "";
  display: block;
  width: min(3.25rem, 100%);
  height: 100%;
  margin: 0 auto;
  border-radius: 1rem;
  background: var(--primary-soft);
}
.f .pill[hidden] { display: none; }
.f .tab {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: .125rem;
  min-width: 0;
  min-height: 2.75rem;
  padding: 0;
  border-radius: var(--r-full);
  color: var(--ink2);
  font-size: var(--fs-caption);
  font-weight: 500;
  line-height: 1.15;
  transition: background var(--t-fast);
}
.f .tab[aria-current="page"] { color: var(--primary-ink); font-weight: 600; }
.f .bti { position: relative; display: grid; place-items: center; height: 1.75rem; }
.f .bti svg { position: relative; }
.f .btw { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.f .bcnt {
  position: absolute;
  top: -.125rem;
  right: -.6875rem;
  min-width: 1.0625rem;
  height: 1.0625rem;
  padding: 0 .25rem;
  box-sizing: border-box;
  border-radius: var(--r-full);
  background: var(--danger);
  color: var(--on-primary);
  font-size: var(--fs-caption);
  font-weight: 600;
  line-height: 1.0625rem;
  text-align: center;
  box-shadow: 0 0 0 2px var(--bar-bg);
}
.f .blk, .f .rlk {
  position: absolute;
  right: -.625rem;
  bottom: -.125rem;
  display: grid;
  color: var(--ink3);
  background: var(--bar-bg);
  border-radius: 50%;
}
.f .tab:active { background: var(--hover); }

/* ---------- TopTabs (mobile navStyle='top') ---------- */
.f .shell[data-nav="top"] .abar { box-shadow: none; }
.f .ttabs {
  position: relative;
  z-index: 4;
  flex: none;
  display: grid;
  grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr));
  padding: 0 .5rem;
  background: var(--bar-bg);
  box-shadow: 0 1px 0 var(--hair);
}
.f .ttab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .25rem;
  min-width: 0;
  min-height: 2.75rem;
  padding: 0 .25rem;
  color: var(--ink2);
  font-size: var(--fs-small);
  font-weight: 500;
  white-space: nowrap;
}
.f .ttab[aria-current="page"] { color: var(--primary-ink); font-weight: 600; }
.f .ttab[aria-current="page"]::after {
  content: "";
  position: absolute;
  left: .625rem;
  right: .625rem;
  bottom: 0;
  height: 2.5px;
  border-radius: var(--r-full) var(--r-full) 0 0;
  background: var(--primary);
}
.f .ttw { overflow: hidden; text-overflow: ellipsis; }
.f .tcnt {
  flex: none;
  min-width: 1.0625rem;
  height: 1.0625rem;
  padding: 0 .25rem;
  border-radius: var(--r-full);
  background: var(--danger);
  color: var(--on-primary);
  font-size: var(--fs-caption);
  font-weight: 600;
  line-height: 1.0625rem;
  text-align: center;
}
.f .tlk { display: grid; color: var(--ink3); flex: none; }

/* ---------- Drawer navigation list (mobile navStyle='drawer') ---------- */
.f .dnav { display: flex; flex-direction: column; gap: .25rem; }
.f .dnav-foot { margin-top: 1rem; padding-top: .75rem; border-top: 1px solid var(--hair); }
```
(Check `f .nav` uses zero hardcoded colors — only `var(--...)` and `color-mix`!)

- [ ] **Step 5: Run tests and CSS guard**

Run (in `frontend-app/`):
```powershell
npx vitest run src/ui/shell.test.tsx src/styles/css.test.ts
```
Expected: All PASS.

- [ ] **Step 6: Commit Task 3**

```bash
git add frontend-app/src/ui/TopTabs.tsx frontend-app/src/styles/f/shell.css frontend-app/src/ui/shell.test.tsx
git commit -m "feat(ui): style BottomNav as floating pill and add TopTabs component"
```

---

### Task 4: Wire `floating` / `top` / `drawer` modes into `AppShell`

**Files:**
- Modify: `frontend-app/src/app/shells/AppShell.tsx`
- Modify: `frontend-app/src/app/shells/AppShell.test.tsx`

**Interfaces:**
- Consumes: `useDisplay` (`display.navStyle`), `AppBar` (`left="menu"`, `onMenu`, `menuOpen`), `Drawer` (`side="left"`), `TopTabs`, `BottomNav`, `Avatar`.
- Produces: `AppShell` automatically renders the user's chosen `navStyle` on `layout === 'phone'`, sets `data-nav={display.navStyle}` on `.shell`, closes left drawer on tab click / Escape / route change / layout change.

- [ ] **Step 1: Add failing tests in `frontend-app/src/app/shells/AppShell.test.tsx`**

Update `setup()` helper in `AppShell.test.tsx` to accept optional `navStyle?: 'floating' | 'top' | 'drawer'` (seeding `localStorage.setItem('fp.display', ...)` before rendering inside `DisplayProvider` or wrapping with a fake `TbProvider` — check `AppShell.test.tsx`: currently it does NOT wrap `DisplayProvider`, so `useDisplay()` returns `OUTSIDE` whose `display.navStyle` is `'floating'`!). Add a helper `setupWithNavStyle(navStyle, opts)` that wraps with `QueryClientProvider` + `TbProvider` + `DisplayProvider` using `createFakeTb({ user: CUSTOMER })` with `tb.settings = { fishpump: { navStyle } }`.

Add these tests:
```tsx
describe('AppShell mobile navStyle modes', () => {
  it('floating mode sets data-nav="floating" and renders floating BottomNav', async () => {
    const { container } = await setupWithNavStyle('floating', { layout: 'phone' })
    expect(container.querySelector('.shell')).toHaveAttribute('data-nav', 'floating')
    expect(container.querySelector('.nav')).not.toBeNull()
    expect(container.querySelector('.ttabs')).toBeNull()
    expect(screen.queryByRole('button', { name: 'เปิดเมนู' })).toBeNull()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('top mode sets data-nav="top", renders TopTabs, and hides BottomNav', async () => {
    const { container } = await setupWithNavStyle('top', { layout: 'phone' })
    expect(container.querySelector('.shell')).toHaveAttribute('data-nav', 'top')
    expect(container.querySelector('.ttabs')).not.toBeNull()
    expect(container.querySelector('.nav')).toBeNull()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('drawer mode shows ☰ on top-level page, opens left Drawer, navigates and closes on select, and passes axe', async () => {
    const { container } = await setupWithNavStyle('drawer', {
      layout: 'phone',
      account: { name: 'สมชาย', onClick: () => {} },
    })
    expect(container.querySelector('.shell')).toHaveAttribute('data-nav', 'drawer')
    expect(container.querySelector('.nav, .ttabs')).toBeNull()
    const menuBtn = screen.getByRole('button', { name: 'เปิดเมนู' })
    await userEvent.click(menuBtn)
    const dlg = await screen.findByRole('dialog', { name: 'Drum filter' })
    expect(dlg).toHaveAttribute('data-side', 'left')
    expect(within(dlg).getByRole('button', { name: /สมชาย/ })).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
    await userEvent.click(within(dlg).getByRole('button', { name: 'กราฟ' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/graph')
    expect(screen.queryByRole('dialog', { name: 'Drum filter' })).toBeNull()
  })

  it('drawer mode keeps < back button on deep pages with onBack', async () => {
    await setupWithNavStyle('drawer', { layout: 'phone', onBack: () => {} })
    expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'เปิดเมนู' })).toBeNull()
  })

  it('form hides floating pill, top tabs, and menu button on phone', async () => {
    for (const style of ['floating', 'top', 'drawer'] as const) {
      const { container, unmount } = await setupWithNavStyle(style, { layout: 'phone', form: true })
      expect(container.querySelector('.nav, .ttabs')).toBeNull()
      expect(screen.queryByRole('button', { name: 'เปิดเมนู' })).toBeNull()
      unmount()
    }
  })

  it('desk and narrow ignore navStyle and keep SideNav / SideRail', async () => {
    const desk = await setupWithNavStyle('top', { layout: 'desk' })
    expect(desk.container.querySelector('.sb')).not.toBeNull()
    expect(desk.container.querySelector('.ttabs')).toBeNull()
    desk.unmount()

    const narrow = await setupWithNavStyle('drawer', { layout: 'narrow' })
    expect(narrow.container.querySelector('.rail')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'เปิดเมนู' })).toBeNull()
  })
})
```

- [ ] **Step 2: Run test to verify failure**

Run (in `frontend-app/`):
```powershell
npx vitest run src/app/shells/AppShell.test.tsx
```
Expected: FAIL (`data-nav` missing, `.ttabs` missing, `เปิดเมนู` missing).

- [ ] **Step 3: Update `frontend-app/src/app/shells/AppShell.tsx`**

Import `useDisplay`, `Drawer`, `NavItem`, `SideFooter`, `TopTabs`:
```tsx
import { useDisplay } from '@/settings/useDisplay'
import { Avatar } from '@/ui/Avatar'
import { Drawer } from '@/ui/Drawer'
import { NavItem } from '@/ui/SideNav'
import { TopTabs } from '@/ui/TopTabs'
```
Inside `AppShell`:
```tsx
  const { display } = useDisplay()
  const navStyle = display.navStyle
  const [drawerOpen, setDrawerOpen] = useState(false)
  useEffect(() => {
    setDrawerOpen(false)
  }, [pathname, layout, navStyle, form])
```
Set `data-nav={layout === 'phone' ? navStyle : undefined}` on `<div className="shell" ...>`.

Build shared `mobileTabs` and `onTabIntent` / `onTabChange`:
```tsx
  const mobileTabs = tabs.map((t) => ({ key: t.to, text: t.label, icon: t.icon, count: t.badge, locked: locked(t) }))
  const onTabIntent = (key: string) => {
    const t = tabs.find((x) => x.to === key)
    if (t) intent(t)
  }
  const onTabChange = (key: string) => {
    const t = tabs.find((x) => x.to === key)
    if (t) {
      setDrawerOpen(false)
      go(t)
    }
  }
  const useMenuBtn = !form && navStyle === 'drawer' && !onBack
  const appBarLeft = onBack ? 'back' : useMenuBtn ? 'menu' : account ? 'account' : null
```
In the `layout === 'phone'` branch:
```tsx
        <>
          <AppBar
            title={title}
            subtitle={subtitle}
            left={appBarLeft}
            onBack={onBack}
            onMenu={() => setDrawerOpen(true)}
            menuOpen={drawerOpen}
            onAccount={account?.onClick}
            accountName={account?.name}
            onTitle={onTitle}
            right={
              bell && (
                <IconButton
                  icon="bell"
                  label={bell.count > 0 ? `แจ้งเตือน ${bell.count} เรื่องใหม่` : 'แจ้งเตือน'}
                  dot={bell.count > 0}
                  expanded={bell.expanded}
                  onClick={bell.onClick}
                  ref={bell.anchor}
                />
              )
            }
          />
          {!form && navStyle === 'top' && (
            <TopTabs tabs={mobileTabs} current={current?.to ?? ''} onIntent={onTabIntent} onChange={onTabChange} />
          )}
          {main}
          {!form && navStyle === 'floating' && (
            <BottomNav tabs={mobileTabs} current={current?.to ?? ''} onIntent={onTabIntent} onChange={onTabChange} />
          )}
          {useMenuBtn && (
            <Drawer side="left" open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Drum filter">
              <nav className="dnav" aria-label="เมนู">
                {tabs.map((t) => (
                  <NavItem
                    key={t.to}
                    icon={t.icon}
                    text={t.label}
                    current={t === current}
                    count={t.badge}
                    locked={locked(t)}
                    onIntent={() => intent(t)}
                    onClick={() => {
                      setDrawerOpen(false)
                      go(t)
                    }}
                  />
                ))}
              </nav>
              {account && (
                <div className="dnav-foot">
                  <button
                    type="button"
                    className="ub"
                    onClick={() => {
                      setDrawerOpen(false)
                      account.onClick()
                    }}
                  >
                    <Avatar name={account.name} size={32} />
                    <span className="rtx">
                      <b>{account.name}</b>
                      <span>บัญชีและการตั้งค่า</span>
                    </span>
                  </button>
                </div>
              )}
            </Drawer>
          )}
        </>
```
(Check `AppShell.tsx` `account` button uses `className="ub"` which is already styled in `shell.css`, and `NavItem` is already exported by `src/ui/SideNav.tsx`!)

- [ ] **Step 4: Run tests**

Run (in `frontend-app/`):
```powershell
npx vitest run src/app/shells/AppShell.test.tsx src/arch.test.ts src/styles/css.test.ts
```
Expected: All PASS.

- [ ] **Step 5: Commit Task 4**

```bash
git add frontend-app/src/app/shells/AppShell.tsx frontend-app/src/app/shells/AppShell.test.tsx
git commit -m "feat(app): wire floating, top, and drawer mobile navigation modes in AppShell"
```

---

### Task 5: Create shared `NavStylePicker` and update `DisplayScreen`

**Files:**
- Create: `frontend-app/src/ui/NavStylePicker.tsx`
- Modify: `frontend-app/src/styles/f/controls.css`
- Modify: `frontend-app/src/screens/settings/DisplayScreen.tsx`
- Modify: `frontend-app/src/screens/settings/settingsHub.test.tsx`
- Create: `frontend-app/src/screens/settings/displayScreen.test.tsx`

**Interfaces:**
- Consumes: `Display.navStyle` (`'floating' | 'top' | 'drawer'`), `useDisplay`.
- Produces:
  - `export type NavStyleChoice = 'floating' | 'top' | 'drawer'`
  - `export const NAV_STYLE_LABELS: Record<NavStyleChoice, string>` (`แคปซูลลอย` / `แท็บด้านบน` / `ปุ่มเมนู ☰`)
  - `export function NavStylePicker({ value, onChange, label }: { value: NavStyleChoice; onChange: (v: NavStyleChoice) => void; label?: string })`

- [ ] **Step 1: Write failing tests for `DisplayScreen` and `settingsHub.test.tsx`**

Create `frontend-app/src/screens/settings/displayScreen.test.tsx`:
```tsx
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { createFakeNotify } from '@/test/fakeNotify'
import { createFakeTb, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { okSnapshot } from '@/test/snapshots'

describe('DisplayScreen mobile navStyle picker', () => {
  test('selecting navStyle saves to ThingsBoard and applies to .shell on phone (customer)', async () => {
    const tb = createFakeTb({ snapshots: { d1: okSnapshot(Date.now()) } })
    const u = userEvent.setup()
    const { container } = renderApp(tb, '/settings/display', { layout: 'phone', notify: createFakeNotify() })

    await screen.findByRole('heading', { level: 1, name: 'หน้าตาแอป' })
    expect(screen.getByRole('radio', { name: /แคปซูลลอย/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText(phrase('มีผลกับแอปหลังเข้าสู่ระบบ หน้าเข้าสู่ระบบสลับธีมแยกได้'))).toBeInTheDocument()
    expect(screen.getByText(phrase('มีผลเมื่อเปิดบนมือถือเท่านั้น · เปลี่ยนแล้วเห็นผลทันที'))).toBeInTheDocument()

    await u.click(screen.getByRole('radio', { name: /แท็บด้านบน/ }))
    await waitFor(() => expect(tb.savedSettings.at(-1)?.fishpump).toMatchObject({ navStyle: 'top' }))
    expect(container.querySelector('.shell')).toHaveAttribute('data-nav', 'top')
    expect((await axe(container)).violations).toEqual([])
  })

  test('owner can change navStyle from /shop/settings/display', async () => {
    const tb = createFakeTb({ user: OWNER, snapshots: { d1: okSnapshot(Date.now()) } })
    const u = userEvent.setup()
    renderApp(tb, '/shop/settings/display', { layout: 'phone', notify: createFakeNotify() })

    await screen.findByRole('heading', { level: 1, name: 'หน้าตาแอป' })
    await u.click(screen.getByRole('radio', { name: /ปุ่มเมนู/ }))
    await waitFor(() => expect(tb.savedSettings.at(-1)?.fishpump).toMatchObject({ navStyle: 'drawer' }))
  })
})
```

In `frontend-app/src/screens/settings/settingsHub.test.tsx`, update line 323 to expect the updated theme hint copy:
```tsx
    expect(screen.getByText(phrase('มีผลกับแอปหลังเข้าสู่ระบบ หน้าเข้าสู่ระบบสลับธีมแยกได้'))).toBeInTheDocument()
```

- [ ] **Step 2: Run test to verify failure**

Run (in `frontend-app/`):
```powershell
npx vitest run src/screens/settings/displayScreen.test.tsx src/screens/settings/settingsHub.test.tsx
```
Expected: FAIL (`แคปซูลลอย` radio not found, updated theme hint text not found).

- [ ] **Step 3: Create `frontend-app/src/ui/NavStylePicker.tsx` and add CSS to `src/styles/f/controls.css`**

Create `frontend-app/src/ui/NavStylePicker.tsx`:
```tsx
import { useRoving } from './useRoving'

export type NavStyleChoice = 'floating' | 'top' | 'drawer'

export const NAV_STYLE_LABELS: Record<NavStyleChoice, string> = {
  floating: 'แคปซูลลอย',
  top: 'แท็บด้านบน',
  drawer: 'ปุ่มเมนู ☰',
}

const ITEMS: Array<{ value: NavStyleChoice; title: string; detail: string }> = [
  { value: 'floating', title: 'แคปซูลลอย', detail: 'กดมือเดียวง่าย · แยกชั้นจากแถบเบราว์เซอร์' },
  { value: 'top', title: 'แท็บด้านบน', detail: 'ไม่มีแถบล่างซ้อน · เห็นครบ 4 แท็บ' },
  { value: 'drawer', title: 'ปุ่มเมนู ☰', detail: 'พื้นที่จอสูงสุด · กด ☰ เพื่อเปิดเมนู' },
]

function Preview({ kind }: { kind: NavStyleChoice }) {
  return (
    <span className={`nsp-prev nsp-${kind}`} aria-hidden="true">
      <span className="nsp-top">
        {kind === 'drawer' && <span className="nsp-ham"><i /><i /><i /></span>}
        <span className="nsp-title" />
      </span>
      {kind === 'top' && (
        <span className="nsp-tabs">
          <i className="on" /><i /><i /><i />
        </span>
      )}
      <span className="nsp-body">
        <span className="nsp-card" />
        <span className="nsp-card sm" />
      </span>
      {kind === 'floating' && (
        <span className="nsp-pill">
          <i className="on" /><i /><i /><i />
        </span>
      )}
    </span>
  )
}

/** Pure presentation picker for mobile navigation style: 3 cards with CSS wireframe previews (no inline SVG). */
export function NavStylePicker({
  value,
  onChange,
  label = 'รูปแบบเมนูมือถือ',
}: {
  value: NavStyleChoice
  onChange: (next: NavStyleChoice) => void
  label?: string
}) {
  const idx = Math.max(ITEMS.findIndex((i) => i.value === value), 0)
  const { ref, onKeyDown } = useRoving<HTMLButtonElement>(ITEMS.length, idx, (i) => onChange(ITEMS[i].value))
  return (
    <div className="nsp-grid" role="radiogroup" aria-label={label}>
      {ITEMS.map((item, i) => {
        const checked = item.value === value
        return (
          <button
            key={item.value}
            ref={ref(i)}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={i === idx ? 0 : -1}
            className="nsp-opt"
            onClick={() => onChange(item.value)}
            onKeyDown={onKeyDown}
          >
            <Preview kind={item.value} />
            <span className="nsp-tx">
              <b>{item.title}</b>
              <span>{item.detail}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
```
(Wait: inspect `src/ui/useRoving.ts` signature before implementing so `setRef`/`onKeyDown` match the exact existing hook API!)

Append `.nsp-*` rules to `frontend-app/src/styles/f/controls.css` (zero hardcoded colours, tokens only!):
```css
/* ---------- NavStylePicker: 3 mobile navigation wireframe options ---------- */
.f .nsp-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: .625rem;
}
.f .nsp-opt {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: .5rem;
  min-width: 0;
  padding: .625rem;
  border-radius: var(--r-md);
  background: var(--surface);
  box-shadow: var(--shadow-ring-well);
  text-align: center;
  color: var(--ink);
  transition: background var(--t-fast), box-shadow var(--t-fast);
}
.f .nsp-opt[aria-checked="true"] {
  background: var(--tile-selected);
  box-shadow: inset 0 0 0 2px var(--primary);
}
@media (hover: hover) {
  .f .nsp-opt:hover:not([aria-checked="true"]) { background: var(--hover); }
}
.f .nsp-prev {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 5.75rem;
  border-radius: var(--r-sm);
  overflow: hidden;
  background: var(--page);
  box-shadow: inset 0 0 0 1px var(--hair);
}
.f .nsp-top {
  flex: none;
  height: 1rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: .25rem;
  padding: 0 .375rem;
  background: var(--bar-bg);
  border-bottom: 1px solid var(--hair);
}
.f .nsp-top .nsp-title { width: 1.5rem; height: .25rem; border-radius: var(--r-full); background: var(--primary); opacity: .75; }
.f .nsp-ham {
  position: absolute;
  left: .375rem;
  top: .3125rem;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.f .nsp-ham i { width: .5rem; height: 1.5px; border-radius: var(--r-full); background: var(--ink2); }
.f .nsp-tabs {
  flex: none;
  height: .75rem;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  align-items: center;
  gap: .25rem;
  padding: 0 .375rem;
  background: var(--bar-bg);
  border-bottom: 1px solid var(--hair);
}
.f .nsp-tabs i { height: .1875rem; border-radius: var(--r-full); background: var(--track); }
.f .nsp-tabs i.on { background: var(--primary); }
.f .nsp-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: .25rem;
  padding: .375rem;
}
.f .nsp-card { height: 1.5rem; border-radius: var(--r-xs); background: var(--track); }
.f .nsp-card.sm { height: .875rem; width: 72%; }
.f .nsp-pill {
  position: absolute;
  left: .375rem;
  right: .375rem;
  bottom: .3125rem;
  height: .875rem;
  padding: 0 .375rem;
  border-radius: var(--r-full);
  background: var(--surface);
  box-shadow: var(--shadow-pill);
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  align-items: center;
  gap: .25rem;
}
.f .nsp-pill i { height: .25rem; border-radius: var(--r-full); background: var(--track); }
.f .nsp-pill i.on { background: var(--primary); }
.f .nsp-tx { display: flex; flex-direction: column; gap: .125rem; }
.f .nsp-tx b { font-size: var(--fs-small); font-weight: 600; color: var(--ink); line-height: 1.25; }
.f .nsp-tx span { font-size: var(--fs-caption); color: var(--ink3); line-height: 1.3; }
.f .nsp-opt[aria-checked="true"] .nsp-tx b { color: var(--primary-ink); }
```

- [ ] **Step 4: Update `frontend-app/src/screens/settings/DisplayScreen.tsx`**

Import `NavStylePicker` from `@/ui/NavStylePicker`.
1. Update the theme hint under `Segmented` for `ธีม`:
```tsx
          <p className="st-hint">
            <Phrases text="มีผลกับแอปหลังเข้าสู่ระบบ หน้าเข้าสู่ระบบสลับธีมแยกได้" />
          </p>
```
2. Add the `รูปแบบเมนูมือถือ` section right after the `ธีม` field:
```tsx
        <div className="st-fld">
          <span className="st-flb">รูปแบบเมนูมือถือ</span>
          <NavStylePicker value={display.navStyle} onChange={(navStyle) => void change({ navStyle })} />
          <p className="st-hint">
            <Phrases text="มีผลเมื่อเปิดบนมือถือเท่านั้น · เปลี่ยนแล้วเห็นผลทันที" />
          </p>
        </div>
```

- [ ] **Step 5: Run tests and guards**

Run (in `frontend-app/`):
```powershell
npx vitest run src/screens/settings/displayScreen.test.tsx src/screens/settings/settingsHub.test.tsx src/arch.test.ts src/styles/css.test.ts
```
Expected: All PASS.

- [ ] **Step 6: Commit Task 5**

```bash
git add frontend-app/src/ui/NavStylePicker.tsx frontend-app/src/styles/f/controls.css frontend-app/src/screens/settings/DisplayScreen.tsx frontend-app/src/screens/settings/settingsHub.test.tsx frontend-app/src/screens/settings/displayScreen.test.tsx
git commit -m "feat(settings): add mobile navStyle picker to DisplayScreen"
```

---

### Task 6: Update `/start` wizard to 3 steps + `พร้อมแล้ว`, update `history.md`, run Fast Gate

**Files:**
- Modify: `frontend-app/src/screens/start/StartScreen.tsx`
- Modify: `frontend-app/src/screens/start/start.test.tsx`
- Modify: `docs/frontend/history.md`

**Interfaces:**
- Consumes: `useDisplay` (`display.navStyle`, `display.theme`, `save`, `markOnboarded`), `useLayout`, `NavStylePicker`, `NAV_STYLE_LABELS`, `Segmented`.
- Produces: `/start` with Step 1 (`เลือกหน้าตาแอป`), Step 2 (`รับแจ้งเตือนทาง Telegram`, skip → Step 4), Step 3 (`ลองส่งข้อความทดสอบ`), Step 4 (`พร้อมแล้ว` summary showing `รูปแบบเมนูมือถือ`, `ธีม`, and `แจ้งเตือน Telegram`).

- [ ] **Step 1: Update `frontend-app/src/screens/start/start.test.tsx` to cover the 3-step flow**

Update tests so:
1. Step 1 renders `เลือกหน้าตาแอป`, `ขั้นที่ 1 จาก 3`, `NavStylePicker` (default `แคปซูลลอย`), `ธีม` `Segmented`, `ต่อไป`, and `ข้าม ใช้ค่าเริ่มต้น`.
2. Selecting `แท็บด้านบน` and `มืด` calls `save({ navStyle: 'top' })` and `save({ theme: 'dark' })`, updates `.f[data-theme="dark"]`, then clicking `ต่อไป` goes to Step 2 (`รับแจ้งเตือนทาง Telegram`, `ขั้นที่ 2 จาก 3`).
3. Clicking `ข้าม ใช้ค่าเริ่มต้น` on Step 1 goes to Step 2 without overwriting settings.
4. Full flow: Step 1 → Step 2 (link Telegram) → Step 3 (`ลองส่งข้อความทดสอบ`, `ขั้นที่ 3 จาก 3`) → Step 4 (`พร้อมแล้ว`), verifying summary rows show `แท็บด้านบน`, `มืด`, and `เชื่อมแล้ว · @somchai_koi`, and clicking `ไปหน้าบ่อ` saves `onboarded_at` and navigates to `/pond/d1`.
5. Skipping Telegram in Step 2 (or when notify is unavailable) jumps straight to Step 4 (`พร้อมแล้ว`) with `UNLINKED_WARN`.
6. Visiting `/start?step=4` renders `พร้อมแล้ว`; `/start?step=3` unlinked lets user go back to Step 2 (`กลับไปเชื่อม`) or skip to Step 4.
7. A11y (`vitest-axe`) passes on `phone` and `desk` for Step 1 (`เลือกหน้าตาแอป`) with no `BottomNav`.

- [ ] **Step 2: Run `start.test.tsx` to verify failure**

Run (in `frontend-app/`):
```powershell
npx vitest run src/screens/start/start.test.tsx
```
Expected: FAIL (`เลือกหน้าตาแอป` not rendered, `ขั้นที่ 1 จาก 3` missing).

- [ ] **Step 3: Update `frontend-app/src/screens/start/StartScreen.tsx`**

- Change `type Step = 1 | 2 | 3 | 4`
- Update `parseStep`:
```ts
function parseStep(raw: string | null): Step {
  if (raw === '2') return 2
  if (raw === '3') return 3
  if (raw === '4') return 4
  return 1
}
```
- Update `StepBar` to render 3 bars (`[1, 2, 3]`) and text `step <= 3 ? 'ขั้นที่ ${step} จาก 3' : 'พร้อมแล้ว'`.
- Add `THEME_OPTIONS` (`สว่าง` / `มืด` / `ตามมือถือ`) and `THEME_LABELS` map.
- Step 1 (`เลือกหน้าตาแอป`):
  - `<NavStylePicker value={display.navStyle} onChange={(navStyle) => void save({ navStyle })} />`
  - `<Segmented label="ธีม" value={display.theme} options={THEME_OPTIONS} onChange={(theme) => void save({ theme })} />`
  - When `layout !== 'phone'`, render `<Note level="info">รูปแบบเมนูมีผลเมื่อเปิดบนมือถือเท่านั้น</Note>`
  - Helper text: `เปลี่ยนทีหลังได้ตลอดที่ หน้าตาแอป`
  - Actions: Primary `ต่อไป` → `goStep(2)`; Link `ข้าม ใช้ค่าเริ่มต้น` → `goStep(2)`.
- Step 2 (`รับแจ้งเตือนทาง Telegram`): previous Step 1 content; linked `ต่อไป` → `goStep(3)`; skip `ข้ามไปก่อน` → `goStep(4)`.
- Step 3 (`ลองส่งข้อความทดสอบ`): previous Step 2 content; unlinked back → `goStep(2)`; skip / `ได้รับแล้ว` → `goStep(4)`.
- Step 4 (`พร้อมแล้ว`): summary `<List>` includes:
  - `<KeyValueRow label="รูปแบบเมนูมือถือ" value={NAV_STYLE_LABELS[display.navStyle]} />`
  - `<KeyValueRow label="ธีม" value={THEME_LABELS[display.theme]} />`
  - `<KeyValueRow label="แจ้งเตือน Telegram" value={linked ? (username ? \`เชื่อมแล้ว · @${username}\` : 'เชื่อมแล้ว') : 'ยังไม่เชื่อม'} />`

- [ ] **Step 4: Run `start.test.tsx`**

Run (in `frontend-app/`):
```powershell
npx vitest run src/screens/start/start.test.tsx
```
Expected: All PASS.

- [ ] **Step 5: Record decision in `docs/frontend/history.md`**

Add a dated entry at the top of `## บันทึกการตัดสินใจ (เรียงจากใหม่ไปเก่า)` documenting:
- Mobile navigation appearance picker (`floating` default, `top`, `drawer`) stored in ThingsBoard `userSettings.fishpump.navStyle` (plus `fp.display` / `fp.imp.display` cache), replacing the flush 78px full-width bottom bar on mobile to solve stacked browser toolbar clutter without forcing PWA install.
- `/start` expanded to 3 steps + `พร้อมแล้ว` (Step 1 Appearance, Step 2 Telegram link with skip → Step 4, Step 3 Telegram test, Step 4 Summary).
- Shared `NavStylePicker` in `DisplayScreen` (`/settings/display` & `/shop/settings/display`), dynamic `<meta name="theme-color">` + `<meta name="color-scheme">`, new `menu` icon (`gen-icons.mjs`), `shadow-pill` token.
- Deliberate deviation from OpenDesign `f-cust-phone.html` / `f-shop-phone.html` baseline; link to spec `docs/superpowers/specs/2026-12-25-mobile-nav-appearance-design.md`.

- [ ] **Step 6: Run full Fast Gate verification**

Run (in `frontend-app/`):
```powershell
npm run typecheck; npm run lint; npm run guard; npx vitest run src/settings/useDisplay.test.tsx src/ui/Icon.test.tsx src/ui/shell.test.tsx src/app/shells/AppShell.test.tsx src/screens/settings/displayScreen.test.tsx src/screens/settings/settingsHub.test.tsx src/screens/start/start.test.tsx; npm run build; npm run size
```
Expected: All exit 0; bundle gzip stays well under `< 250 KB`.

- [ ] **Step 7: Commit Task 6**

```bash
git add frontend-app/src/screens/start/StartScreen.tsx frontend-app/src/screens/start/start.test.tsx docs/frontend/history.md
git commit -m "feat(start): add mobile appearance step and document navStyle decision"
```

---

## Self-Review Check

- **Spec coverage:**
  - Data model + account storage (`display.ts`, `useDisplay.tsx`): Task 1
  - `menu` icon via `gen-icons.mjs` + `shadow-pill` token + dynamic `theme-color` / `color-scheme`: Task 1
  - `AppBar` `left="menu"` + `Drawer` `side="left"`: Task 2
  - Floating Pill `BottomNav` + `TopTabs` + left-drawer nav CSS: Task 3
  - `AppShell` wiring across 3 modes + deep-page back arrow + `form` hiding + `desk`/`narrow` untouched: Task 4
  - Shared `NavStylePicker` + `DisplayScreen` + outdated theme hint fix: Task 5
  - `/start` 3 steps + `พร้อมแล้ว` + `history.md` + Fast Gate: Task 6
- **No placeholders / no TBD / consistent names:** Verified `NavStyle`, `NavStyleChoice`, `NAV_STYLE_LABELS`, `TopTabs`, `NavStylePicker`, `menu`, `shadow-pill`, `data-nav`, `data-side="left"`.
- **Exact existing helper verified:** `useRoving<HTMLButtonElement>(count, current, pick)` returns `{ ref, onKeyDown }`, and `FRoot` provides `OverlayLayerContext` for `Drawer` tests.
