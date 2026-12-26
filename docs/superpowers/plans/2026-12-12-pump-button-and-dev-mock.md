# Pump Round Button & Single-Command Dev Mock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the pond pump card `Switch` on phone and add the board's round `.pbtn` control on both phone (`78×78`) and desktop (`64×64`), plus add a single-command `npm run dev:mock` launcher for local testing.

**Architecture:** Add light/dark `.pbtn` tokens to `src/styles/tokens.ts`, extend `useNoNestedControl.ts` and `Widget.tsx` so a `data-card-action` button sits safely above `.ocover`, implement a reusable pure-view `PumpButton` component in `src/ui/PumpButton.tsx`, wire it into `PumpCard` (phone) and `PumpWidget` (desktop via `PondScreen`), add `frontend-app/scripts/dev-mock.mjs` calling `startMock` + Vite, and sync unit tests, E2E specs, and F design docs.

**Tech Stack:** React 19, TypeScript, CSS custom properties + `@tailwindcss/vite`, Vitest + Testing Library + vitest-axe, Playwright, Node ESM.

## Global Constraints

- Design spec: `docs/superpowers/specs/2026-12-12-pump-button-and-dev-mock-design.md` (commit `85a036b`).
- Never write hex or `rgb(...)` literals inside `src/ui/`, `src/screens/`, or CSS rules outside `tokens.ts` (`arch.test.ts`). All `styles/f/*.css` selectors must start with `.f` (`fTokens.test.ts`).
- `src/ui/` components (outside `legacy/`) must never import from `@/tb`, `@/pond`, `@/alerts`, `@/settings`, `@/shop`, `@/notify`, or `@/app` (except `@/app/layout` and `@/settings/useDisplay`).
- All files exported from `src/ui/` (including `PumpButton`) must be rendered in `src/app/devUi.sections.tsx` (`src/app/devUi.test.tsx`).
- Motion durations must multiply `var(--m)` so disabling motion (`[data-motion="off"]` / `prefers-reduced-motion`) stops ripple/spinner animations cleanly.
- Branch `feature/frontend-app-3a` only: **never push, merge to `main`, or open a PR**. Never stage forbidden local files (`firmware/.vscode/settings.json`, `docs/bench-test-alarms.md`, `.claude/`, `.superpowers/`, `design/`, `frontend-app/e2e/zz-shots.spec.ts`, `docs/superpowers/handoff-2026-12-12-f-phase1.md`, `dist/`).
- Before running Playwright (`npm run e2e`), ensure no dev daemon is holding port `18080`.

---

### Task 1: Tokens, Icon Sizes, and Card/Widget Nested Action Support

**Files:**
- Modify: `frontend-app/src/styles/tokens.ts:8-140`
- Regenerate: `frontend-app/src/styles/f/tokens.css`
- Modify: `frontend-app/src/ui/Icon.tsx:15-20`
- Modify: `frontend-app/src/ui/useNoNestedControl.ts:1-25`
- Modify: `frontend-app/src/ui/Widget.tsx:20-26`
- Modify: `frontend-app/src/styles/f/list.css:58-65`
- Test: `frontend-app/src/styles/fTokens.test.ts`, `frontend-app/src/ui/useNoNestedControl.ts` via existing tests in `src/ui/lists.test.tsx`

**Interfaces:**
- Produces: Tokens `--pump-off-bg`, `--shadow-pump-off`, `--shadow-pump-on` in `tokens.css`; `Icon` size union includes `26 | 30`; `useNoNestedControl` allows `[data-card-action]`; `Widget` sets `allowAction` to `true`.

- [ ] **Step 1: Write a failing test in `src/ui/controls.test.tsx` (or check `fTokens.test.ts`) asserting the new pump button tokens and nested `data-card-action` inside `Widget`**

Add a focused test block in `frontend-app/src/ui/lists.test.tsx` (inspect the end of `lists.test.tsx` first to match style) and check `fTokens.test.ts`:
```tsx
test('Widget with onOpen allows a button marked data-card-action without dev error', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <Widget title="ปั๊มน้ำ" icon="pump" tone="pump" span={3} onOpen={() => {}}>
      <button type="button" data-card-action>
        action
      </button>
    </Widget>,
  )
  expect(err).not.toHaveBeenCalled()
  err.mockRestore()
})
```
And in `frontend-app/src/styles/fTokens.test.ts`:
```ts
test('pump button tokens exist in generated css', () => {
  const css = renderTokensCss()
  expect(css).toContain('--pump-off-bg:')
  expect(css).toContain('--shadow-pump-off:')
  expect(css).toContain('--shadow-pump-on:')
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run from `frontend-app/`:
`npm test -- src/styles/fTokens.test.ts src/ui/lists.test.tsx`
Expected: FAIL (`pump button tokens exist` fails; `Widget` console.error fires).

- [ ] **Step 3: Add `.pbtn` tokens in `src/styles/tokens.ts` and regenerate `src/styles/f/tokens.css`**

In `frontend-app/src/styles/tokens.ts`:
1. In `COLOURS` (under `// doc 2 10 component tokens`):
   ```ts
   'pump-off-bg': t('#F3F5F8', '#1C2330'),
   ```
2. In `SHADOW`:
   ```ts
   'pump-off': '0 0 0 1px #E1E5EC',
   'pump-on': '0 1px 2px rgba(16,24,40,.08), 0 8px 18px -8px rgba(26,124,245,.6)',
   ```
3. In `F_SCALE.shadowDark`:
   ```ts
   shadowDark: {
     'ring-card': '0 0 0 1px rgba(255,255,255,.07)',
     'pump-off': '0 0 0 1px rgba(255,255,255,.08)',
     'pump-on': '0 8px 18px -8px rgba(74,157,255,.55)',
   } as Record<string, string>,
   ```
Regenerate `tokens.css`:
`$env:UPDATE_TOKENS='1'; npm test -- src/styles/fTokens.test.ts` (and unset `UPDATE_TOKENS`).

- [ ] **Step 4: Update `Icon.tsx`, `useNoNestedControl.ts`, `Widget.tsx`, and `list.css`**

1. `frontend-app/src/ui/Icon.tsx`: extend `size?: 16 | 18 | 20 | 22 | 24 | 26 | 28 | 30 | 34`.
2. `frontend-app/src/ui/useNoNestedControl.ts`:
   Rename `allowSwitch` parameter to `allowCardAction = false` (keeping behavior for both `role="switch"` and `data-card-action`):
   ```ts
   const bad = Array.from(el.current?.querySelectorAll(CONTROLS) ?? []).filter(
     (c) =>
       !c.hasAttribute('data-open') &&
       !c.hasAttribute('data-link') &&
       !(allowCardAction && (c.hasAttribute('data-card-action') || c.getAttribute('role') === 'switch')),
   )
   ```
3. `frontend-app/src/ui/Widget.tsx:23`:
   `const track = useNoNestedControl('Widget with onOpen', !!onOpen, true)`
4. `frontend-app/src/styles/f/list.css:60-64`:
   ```css
   .f .card.open [role="switch"],
   .f .card.open [data-card-action],
   .f .wg.open [data-card-action] { position: relative; z-index: 1; }
   ```

- [ ] **Step 5: Run tests to verify pass**

Run from `frontend-app/`:
`npm test -- src/styles/fTokens.test.ts src/ui/lists.test.tsx src/ui/overlays.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```powershell
git add frontend-app/src/styles/tokens.ts frontend-app/src/styles/f/tokens.css frontend-app/src/ui/Icon.tsx frontend-app/src/ui/useNoNestedControl.ts frontend-app/src/ui/Widget.tsx frontend-app/src/styles/f/list.css frontend-app/src/styles/fTokens.test.ts frontend-app/src/ui/lists.test.tsx
git commit -m "feat(ui): add round pump button tokens and card action layering"
```

---

### Task 2: `PumpButton` Component, `.pbtn` CSS, and UI Gallery Entry

**Files:**
- Create: `frontend-app/src/ui/PumpButton.tsx`
- Create: `frontend-app/src/ui/pumpButton.test.tsx`
- Modify: `frontend-app/src/styles/f/controls.css` (append `.pbtn` section starting with `.f`)
- Modify: `frontend-app/src/app/devUi.sections.tsx` (render `PumpButton` in all 5 states so `devUi.test.tsx` passes)

**Interfaces:**
- Consumes: `Icon` (`powerbtn`, `lock`) from `./Icon`; `--pump-off-bg`, `--shadow-pump-off`, `--shadow-pump-on`, `--primary`, `--primary-hover`, `--accent`, `--bad`, `--on-primary`, `--ink3`, `--m`.
- Produces:
  ```ts
  export type PumpButtonState = 'on' | 'off' | 'busy' | 'locked' | 'dead'
  export function PumpButton({ state, label, onClick }: {
    state: PumpButtonState
    label: string
    onClick: () => void
  }): JSX.Element
  ```

- [ ] **Step 1: Write failing unit tests in `frontend-app/src/ui/pumpButton.test.tsx`**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { PumpButton } from './PumpButton'

describe('PumpButton', () => {
  test('renders on state with aria-pressed="true", ripple rings, and fires onClick', async () => {
    const onClick = vi.fn()
    const { container } = render(
      <div className="f">
        <PumpButton state="on" label="ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด" onClick={onClick} />
      </div>,
    )
    const btn = screen.getByRole('button', { name: 'ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด' })
    expect(btn).toHaveClass('pbtn', 'on')
    expect(btn).toHaveAttribute('aria-pressed', 'true')
    expect(btn).toHaveAttribute('data-card-action')
    expect(container.querySelectorAll('.rip i')).toHaveLength(3)
    await userEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  test('renders off state with aria-pressed="false" and no ripple or spinner', () => {
    const { container } = render(<PumpButton state="off" label="ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด" onClick={() => {}} />)
    const btn = screen.getByRole('button', { name: 'ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด' })
    expect(btn).toHaveClass('pbtn', 'off')
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    expect(container.querySelector('.rip')).toBeNull()
    expect(container.querySelector('.pbtn-spin')).toBeNull()
  })

  test('busy state keeps button focusable with aria-busy="true" and ignores clicks', async () => {
    const onClick = vi.fn()
    const { container } = render(<PumpButton state="busy" label="กำลังส่งคำสั่งปั๊มน้ำ" onClick={onClick} />)
    const btn = screen.getByRole('button', { name: 'กำลังส่งคำสั่งปั๊มน้ำ' })
    expect(btn).toBeEnabled()
    expect(btn).toHaveAttribute('aria-busy', 'true')
    expect(btn).toHaveAttribute('aria-disabled', 'true')
    expect(container.querySelector('.pbtn-spin')).not.toBeNull()
    await userEvent.click(btn)
    expect(onClick).not.toHaveBeenCalled()
  })

  test('locked state still allows click (opens pump details) and shows lock state', async () => {
    const onClick = vi.fn()
    render(<PumpButton state="locked" label="ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก" onClick={onClick} />)
    const btn = screen.getByRole('button', { name: 'ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก' })
    expect(btn).toHaveClass('pbtn', 'locked')
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  test('dead state disables the button and has no axe violations across all states', async () => {
    const r = render(
      <div className="f">
        <PumpButton state="on" label="เปิด" onClick={() => {}} />
        <PumpButton state="off" label="ปิด" onClick={() => {}} />
        <PumpButton state="busy" label="รอ" onClick={() => {}} />
        <PumpButton state="locked" label="ล็อก" onClick={() => {}} />
        <PumpButton state="dead" label="ออฟไลน์" onClick={() => {}} />
      </div>,
    )
    expect(screen.getByRole('button', { name: 'ออฟไลน์' })).toBeDisabled()
    expect(await axe(r.container)).toHaveNoViolations()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/ui/pumpButton.test.tsx`
Expected: FAIL (`Cannot find module './PumpButton'`)

- [ ] **Step 3: Implement `frontend-app/src/ui/PumpButton.tsx` and CSS in `frontend-app/src/styles/f/controls.css`**

1. `frontend-app/src/ui/PumpButton.tsx`:
```tsx
import { Icon } from './Icon'

export type PumpButtonState = 'on' | 'off' | 'busy' | 'locked' | 'dead'

/** Round pump power control matching the F board `.pbtn` (78px phone, 64px computer).
 *  Busy keeps focus with aria-busy / aria-disabled; dead disables input when offline or waiting. */
export function PumpButton({ state, label, onClick }: {
  state: PumpButtonState
  label: string
  onClick: () => void
}) {
  const busy = state === 'busy'
  const dead = state === 'dead'
  const locked = state === 'locked'
  return (
    <button
      type="button"
      data-card-action
      className={`pbtn ${state}`}
      aria-label={label}
      aria-pressed={state === 'on'}
      aria-busy={busy ? 'true' : undefined}
      aria-disabled={busy ? 'true' : undefined}
      disabled={dead}
      onClick={() => {
        if (busy || dead) return
        onClick()
      }}
    >
      {state === 'on' && (
        <span className="rip" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
      {busy && <span className="pbtn-spin" aria-hidden="true" />}
      <Icon name={locked ? 'lock' : 'powerbtn'} size={30} />
    </button>
  )
}
```
2. Add CSS rules at the end of `frontend-app/src/styles/f/controls.css` (every selector starts with `.f`; keyframes names match prefix convention):
```css
/* ---------- PumpButton (round power button from F board .pbtn) ---------- */
@keyframes fpbtnrip {
  0% { transform: scale(1); opacity: .75; }
  100% { transform: scale(1.42); opacity: 0; }
}
.f .pbtn {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 4.875rem;
  height: 4.875rem;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  font: inherit;
  cursor: pointer;
  transition: background var(--t-move), box-shadow var(--t-move), color var(--t-move), transform calc(var(--m) * .12s);
}
.f .pbtn svg { width: 1.875rem; height: 1.875rem; }
.f.fd .pbtn { width: 4rem; height: 4rem; }
.f.fd .pbtn svg { width: 1.625rem; height: 1.625rem; }
.f .pbtn:active:not(:disabled, [aria-busy="true"]) { transform: scale(.95); }
.f .pbtn.off { background: var(--pump-off-bg); box-shadow: var(--shadow-pump-off); color: var(--ink3); }
.f .pbtn.on { background: var(--primary); box-shadow: var(--shadow-pump-on); color: var(--on-primary); }
.f .pbtn.busy { background: var(--pump-off-bg); box-shadow: var(--shadow-pump-off); color: var(--primary); cursor: default; }
.f .pbtn.locked { background: var(--pump-off-bg); box-shadow: var(--shadow-pump-off), 0 0 0 2px var(--bad); color: var(--bad); }
.f .pbtn.dead { background: var(--pump-off-bg); box-shadow: var(--shadow-pump-off); color: var(--ink3); opacity: .55; cursor: not-allowed; }
.f .pbtn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (hover: hover) {
  .f .pbtn.on:hover:not(:disabled, [aria-busy="true"]) { background: var(--primary-hover); }
  .f .pbtn:is(.off, .locked):hover:not(:disabled, [aria-busy="true"]) { background: var(--hover); }
}
.f .pbtn-spin {
  position: absolute;
  inset: -5px;
  border-radius: 50%;
  border: 3px solid var(--primary);
  border-right-color: transparent;
  border-bottom-color: transparent;
  pointer-events: none;
  animation: fspin calc(var(--m) * .9s) linear infinite;
}
.f .pbtn .rip { position: absolute; inset: 0; pointer-events: none; }
.f .pbtn .rip i {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 1.5px solid color-mix(in srgb, var(--accent) 50%, transparent);
  opacity: 0;
  will-change: transform, opacity;
  animation: fpbtnrip calc(var(--m) * 2.7s) cubic-bezier(.25, .6, .35, 1) infinite;
}
.f .pbtn .rip i:nth-child(2) { animation-delay: calc(var(--m) * .9s); }
.f .pbtn .rip i:nth-child(3) { animation-delay: calc(var(--m) * 1.8s); }
```
3. Render `PumpButton` in `frontend-app/src/app/devUi.sections.tsx` inside the Switch/controls section (all 5 states: `on`, `off`, `busy`, `locked`, `dead`).

- [ ] **Step 4: Run tests to verify pass**

Run: `npm test -- src/ui/pumpButton.test.tsx src/styles/fTokens.test.ts src/app/devUi.test.tsx src/arch.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/ui/PumpButton.tsx frontend-app/src/ui/pumpButton.test.tsx frontend-app/src/styles/f/controls.css frontend-app/src/app/devUi.sections.tsx
git commit -m "feat(ui): add round PumpButton component matching F board"
```

---

### Task 3: Integrate `PumpButton` into Phone `PumpCard` and Desktop `PumpWidget`

**Files:**
- Modify: `frontend-app/src/screens/pond/PondScreen.tsx:25-130`
- Modify: `frontend-app/src/screens/pond/PondScreen.parts.tsx:73-108`
- Modify: `frontend-app/src/screens/pond/PondDesk.tsx:60-72,263-291`
- Modify: `frontend-app/src/styles/f/pond.css:3-18` (and `.fd .pguard` / desktop guard row styles if needed)
- Modify tests: `frontend-app/src/screens/pond/pond.test.tsx`, `frontend-app/src/screens/pond/commands.test.tsx`, `frontend-app/src/screens/pond/pondDesk.test.tsx`, `frontend-app/src/screens/shop/shell.test.tsx`

**Interfaces:**
- Consumes: `PumpButton`, `PumpButtonState` from `@/ui/PumpButton`
- Produces:
  ```ts
  // Shared pump button view-model helper in PondScreen.tsx (passed to PumpCard and PondDesk -> PumpWidget)
  export interface PumpControlView {
    state: PumpButtonState
    label: string
    why: string | null
    onTap: () => void
  }
  ```

- [ ] **Step 1: Write/update failing tests first (TDD)**

1. Check `pond.test.tsx`, `commands.test.tsx`, `shell.test.tsx`: replace `getByRole('switch', { name: 'ปั๊มน้ำ' })` / `findByRole('switch', { name: 'ปั๊มน้ำ' })` queries on the pond pump card with a shared helper querying the round pump button (`getByRole('button', { name: /^ปั๊ม/ })` / `findByRole('button', { name: /^ปั๊ม/ })` — verify exact `aria-label` excludes `'ปั๊มน้ำ'` exact open button! Wait: make `PumpButton`'s `aria-label` unambiguous and distinct from `'ปั๊มน้ำ'`, e.g.:
   - `on`: `"ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด"`
   - `off`: `"ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด"`
   - `busy`: `"กำลังส่งคำสั่งปั๊มน้ำ"`
   - `locked`: `"ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก"`
   - `dead`: `"ปั๊มน้ำ สั่งไม่ได้ตอนนี้"`
   Notice NONE of those equal `'ปั๊มน้ำ'`, so `getByRole('button', { name: 'ปั๊มน้ำ' })` STILL uniquely matches the open-card header button while `/^ปั๊ม.*แตะ|กำลังส่งคำสั่งปั๊มน้ำ|ปั๊มน้ำ สั่งไม่ได้ตอนนี้/` or `data-card-action` / role name matches `PumpButton` cleanly! Even cleaner: `[name=/ปั๊ม(น้ำ (ทำงานอยู่|หยุดอยู่|สั่งไม่ได้)|ถูกล็อก)|กำลังส่งคำสั่งปั๊มน้ำ/]` or matching exact label per state in helper `pumpControl()`!).
2. Add desktop `PumpWidget` tests in `pondDesk.test.tsx`:
   - `desk: clicking the round pump button when running opens StopSheet dialog and sends stop RPC`
   - `desk: clicking the round pump button when stopped starts pump job and opens Pump Drawer on working step`
   - `desk: clicking the round pump button when locked opens the Pump Drawer`
   - `desk: offline board disables the round pump button on desktop and shows why`

- [ ] **Step 2: Run pond tests to verify they fail**

Run: `npm test -- src/screens/pond/pondDesk.test.tsx src/screens/pond/pond.test.tsx`
Expected: FAIL on the new assertions.

- [ ] **Step 3: Implement `PumpCard`, `PumpWidget`, and `PondScreen` wiring**

1. In `PondScreen.tsx`, derive `pumpControl` uniformly for both layouts:
   - Determine `state: PumpButtonState`:
     - If `cmds.busy` -> `'busy'`
     - Else if `!view.online || !phoneOnline || view.noData || view.pump.action === 'open'` -> `'dead'`
     - Else if `view.dryRunLocked` -> `'locked'`
     - Else if `view.pump.action === 'stop'` -> `'on'`
     - Else -> `'off'`
   - Determine `label`:
     - `'busy'` -> `'กำลังส่งคำสั่งปั๊มน้ำ'`
     - `'dead'` -> `'ปั๊มน้ำ สั่งไม่ได้ตอนนี้'`
     - `'locked'` -> `'ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก'`
     - `'on'` -> `'ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด'`
     - `'off'` -> `'ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด'`
   - Determine `onTap`:
     - If `view.dryRunLocked && state === 'locked'` -> `() => open('pump')`
     - Else if `view.pump.action === 'stop'` -> `cmds.openStop`
     - Else -> `() => cmds.startJob('start')`
   - `why`: `cmds.busy ? 'กำลังส่งไปที่บอร์ด…' : hereOff` (note on locked card: keep `'ปั๊มถูกล็อก แตะเพื่อปลดล็อก'` when `hereOff` says locked, or let headline `'ล็อกอยู่'` + subtitle explain!).
2. In `PondScreen.parts.tsx` (`PumpCard`):
   - Replace `Switch` import with `PumpButton` (`@/ui/PumpButton`).
   - Props: `{ view, pump, onOpen }: { view: PondView; pump: PumpControlView; onOpen: () => void }` (clean, no boolean explosion!).
   - Inside `.prun`: headline `.pword` (`font-size: 1.5rem` = `24px`, matching board `24px`!), subtitle `.pcap`, and `<PumpButton state={pump.state} label={pump.label} onClick={pump.onTap} />`.
   - Below `.prun`: `{pump.why && <p className="pwhy"><Phrases text={pump.why} /></p>}` and `<div className="pguard">...</div>`.
3. In `PondDesk.tsx` (`PumpWidget` & `PondDesk` props):
   - Accept `pump: PumpControlView` in `PondDesk` and pass it to `PumpWidget`.
   - In `PumpWidget` (matching `build_f_cdesk.py:201-212`):
     - Header: `<Widget title="ปั๊มน้ำ" icon="pump" tone={lit ? 'pump' : 'off'} span={3} alarm={view.dryRunLocked} note={lastSeen(view)} link={{ label: 'ตั้งเวลา', onClick: onSchedule }} onOpen={onOpen}>`
     - Body row `.prun`: status headline (`.pword`, `24px` `600`, text `view.dryRunLocked ? 'ล็อกอยู่' : t.state`) + cycle caption `.pcap` (`t.sub`), and right side `<PumpButton state={pump.state} label={pump.label} onClick={pump.onTap} />`.
     - If `pump.why && !view.dryRunLocked`: quiet caption `.pwhy` under the row (on locked pump, status/subtitle + locked button are clear and compact in `c3`).
     - Footer guard line `.pguard-dk`: `<Icon name={g.level === 'bad' ? 'bad' : 'guard'} size={16} style={...} />` + `'กันเดินแห้ง'` + `<b>{g.state}</b>`.
4. In `frontend-app/src/styles/f/pond.css`:
   - Adjust `.f .pword` size to `1.5rem` (`24px`, board parity), align `.f .prun` nicely, style `.f .pguard-dk` cleanly with design tokens (single line with subtle gap under the button row on desktop).

- [ ] **Step 4: Run all Vitest tests + static checks**

Run from `frontend-app/`:
`npm test`
`npm run typecheck`
`npm run lint`
`npm run build`
Expected: ALL unit tests, typecheck, lint (0 errors), and build PASS.

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/src/screens/pond/PondScreen.tsx frontend-app/src/screens/pond/PondScreen.parts.tsx frontend-app/src/screens/pond/PondDesk.tsx frontend-app/src/styles/f/pond.css frontend-app/src/screens/pond/pond.test.tsx frontend-app/src/screens/pond/commands.test.tsx frontend-app/src/screens/pond/pondDesk.test.tsx frontend-app/src/screens/shop/shell.test.tsx
git commit -m "feat(pond): use round PumpButton on phone PumpCard and desk PumpWidget"
```

---

### Task 4: Single-Command Local Test Runner (`npm run dev:mock`)

**Files:**
- Create: `frontend-app/scripts/dev-mock.mjs`
- Create: `frontend-app/scripts/dev-mock.test.ts` (or `src/test/devMockScript.test.ts`)
- Modify: `frontend-app/package.json:6-15`

**Interfaces:**
- Consumes: `startMock` exported from `../e2e/mock-tb/server.mjs`; `e2e/mock-tb/accounts.json`; `./node_modules/vite/bin/vite.js`.
- Produces: `npm run dev:mock` starts `mock-tb` on `MOCK_TB_PORT` (default `18080`) + Vite on port `5173` (overridable with `-- --port <N>`) with `FP_TB_URL=http://127.0.0.1:<port>`, prints clickable URL & test emails/passwords from `accounts.json`, and cleanly shuts down both on `SIGINT`/`SIGTERM`/exit.

- [ ] **Step 1: Write unit test for `dev-mock.mjs` helper (`buildViteArgs` / `formatBanner`)**

In `frontend-app/src/test/devMockScript.test.ts`:
```ts
import { buildViteArgs, formatBanner } from '../../scripts/dev-mock.mjs'

describe('dev-mock helpers', () => {
  test('defaults Vite to port 5173 unless caller passes --port', () => {
    expect(buildViteArgs([])).toContain('--port')
    expect(buildViteArgs([])).toContain('5173')
    expect(buildViteArgs(['--port', '5179'])).toEqual(['./node_modules/vite/bin/vite.js', '--port', '5179'])
    expect(buildViteArgs(['--port=5180'])).toEqual(['./node_modules/vite/bin/vite.js', '--port=5180'])
  })

  test('formatBanner displays local URL and accounts from accounts.json', () => {
    const text = formatBanner({
      viteUrl: 'http://localhost:5173',
      mockPort: 18080,
      accounts: { owner: { email: 'o@test', password: 'p1' }, customer: { email: 'c@test', password: 'p2' } },
    })
    expect(text).toContain('http://localhost:5173')
    expect(text).toContain('18080')
    expect(text).toContain('o@test')
    expect(text).toContain('c@test')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/test/devMockScript.test.ts`
Expected: FAIL (`Cannot find module '../../scripts/dev-mock.mjs'`)

- [ ] **Step 3: Implement `frontend-app/scripts/dev-mock.mjs` and add `"dev:mock"` script to `frontend-app/package.json`**

1. Create `frontend-app/scripts/dev-mock.mjs`:
   - Export pure helpers `buildViteArgs(extraArgs)` and `formatBanner(...)`.
   - Guard main execution with `import.meta.url === pathToFileURL(process.argv[1]).href`:
     - Load `../e2e/mock-tb/accounts.json` via `readFileSync(new URL('../e2e/mock-tb/accounts.json', import.meta.url), 'utf8')`.
     - Call `await startMock({ port: mockPort })` (catching `EADDRINUSE` and printing a clear message before `process.exit(1)`).
     - Spawn `process.execPath` (`node`) with `buildViteArgs(process.argv.slice(2))`, `cwd` = `frontend-app`, `env: { ...process.env, FP_TB_URL: \`http://127.0.0.1:${mock.port}\` }`, `stdio: 'inherit'`.
     - Print `formatBanner(...)` right when started.
     - Wire `SIGINT`, `SIGTERM`, and `viteChild.on('exit', ...)` so both Vite and `mock.close()` terminate cleanly with zero orphan processes.
2. Add `"dev:mock": "node scripts/dev-mock.mjs"` to `frontend-app/package.json` `scripts`.

- [ ] **Step 4: Run test and verify live startup cleanly**

Run: `npm test -- src/test/devMockScript.test.ts`
Expected: PASS
(Also smoke-start `npm run dev:mock` briefly on an alternate `MOCK_TB_PORT=18089` and `-- --port 5179` so it doesn't touch running user preview, verify banner + listening, then stop cleanly!)

- [ ] **Step 5: Commit**

```powershell
git add frontend-app/scripts/dev-mock.mjs frontend-app/src/test/devMockScript.test.ts frontend-app/package.json
git commit -m "chore(dev): add single-command npm run dev:mock script"
```

---

### Task 5: Update E2E Tests, Sync Design Specs, Run Full Verification & Refresh Preview

**Files:**
- Modify: `frontend-app/e2e/pump.spec.ts`
- Modify: `frontend-app/e2e/bench.spec.ts`
- Modify: `docs/superpowers/specs/2026-12-10-f-components.md`
- Modify: `docs/superpowers/specs/2026-12-10-f-screens.md`
- Modify: `docs/backlog/f-phase1-look-check.md`
- (Local untracked only, do NOT git-add: `frontend-app/e2e/zz-shots.spec.ts`, `design/look-check-2026-12-12/pairs/`)

**Interfaces:**
- Consumes: `PumpButton` role/labels & `.pbtn` behavior from Tasks 1–3; `npm run dev:mock` from Task 4.

- [ ] **Step 1: Update `e2e/pump.spec.ts` & `e2e/bench.spec.ts` pump button locators**

Replace `pumpSwitch` helper (`getByRole('switch', { name: 'ปั๊มน้ำ' })`) with `pumpButton(page)` targeting the round button (`page.locator('[data-card-action]')` or role button matching `/ปั๊ม(น้ำ (ทำงานอยู่|หยุดอยู่|สั่งไม่ได้)|ถูกล็อก)|กำลังส่งคำสั่งปั๊มน้ำ/`), checking:
- `aria-pressed="true"` / `aria-pressed="false"` instead of `toBeChecked()`
- `aria-busy="true"` during command send
- Add desktop viewport check in `e2e/pump.spec.ts`: clicking the round pump button on desktop (`1440`) opens `StopSheet` Dialog when on, starts pump job when off, and opens Pump Drawer when locked.

- [ ] **Step 2: Stop conflicting port 18080 daemons (if any) and run full verification suite**

Run from `frontend-app/`:
1. `npm test` (all unit tests)
2. `npm run typecheck`
3. `npm run lint`
4. `npm run build`
5. `npx playwright test --grep-invert zz-shots` (all E2E tests pass cleanly)

- [ ] **Step 3: Sync specs and look-check docs (`2026-12-10-f-components.md`, `2026-12-10-f-screens.md`, `f-phase1-look-check.md`)**

Update:
- `2026-12-10-f-components.md`: document `PumpButton` (4.3b / 6.1 / 6.5) matching board `.pbtn`.
- `2026-12-10-f-screens.md`: §6.1 phone & desk pump card/widget sections use round `PumpButton` (`78×78` / `64×64`), locked taps open `/pond/:id/pump`, offline disables with reason.
- `f-phase1-look-check.md`: update rows 5, 6, 39 after visual comparison against rebuilt pairs (`design/look-check-2026-12-12/pairs/`, untracked).

- [ ] **Step 4: Commit E2E & spec sync (never staging forbidden files!)**

```powershell
git add frontend-app/e2e/pump.spec.ts frontend-app/e2e/bench.spec.ts docs/superpowers/specs/2026-12-10-f-components.md docs/superpowers/specs/2026-12-10-f-screens.md docs/backlog/f-phase1-look-check.md
git commit -m "test(e2e): update pump button tests and sync specs with board"
```

- [ ] **Step 5: Restart local preview using the new `npm run dev:mock` and verify in browser for the user**

Run `npm run dev:mock` as daemon and open/refresh `http://localhost:5173/pond/pond-a` in the existing browser session so the user sees the live round pump button immediately!
