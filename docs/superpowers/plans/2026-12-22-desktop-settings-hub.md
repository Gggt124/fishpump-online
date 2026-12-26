# Desktop Settings Hub & Focused 2-Column Edit (Option B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** แทนที่ `SettingsNav` sidebar ซ้อนบนเวอร์ชั่นคอม (`narrow` และ `desk`) ทั้งฝั่งลูกค้า (`/settings`, `/settings/*`) และฝั่งร้าน (`/shop/settings`, `/shop/settings/*`) ด้วยหน้า **Hub Grid** รวมการ์ดค่าสด + **Focused 2-Column Edit (`SettingsSplit`)** ตามสเปก `docs/superpowers/specs/2026-12-22-desktop-settings-hub-design.md` (รวมผลการตัดสินใจ `/grilling` Q1–Q11)

**Architecture:** เพิ่ม pure presentation primitives (`SettingsHubSection`, `SettingsHubCard`, `SettingsBackBar`, `SettingsSplit`) ใน `src/ui/SettingsLayout.tsx` คู่กับ CSS `@container` ใน `src/styles/f/settings.css` (คง `SettingsLayout`/`SettingsNav`/`SettingsCard` เดิมไว้เพื่อ backward compatibility) จากนั้นขยาย `SettingsPane` ใน `src/app/frames.tsx` ให้รองรับ `mode: 'split' | 'full'` เพื่อแปลงทุกหน้าฟอร์ม/รายละเอียดทั้ง 17 หน้าอัตโนมัติโดยไม่ต้องแก้ฟอร์มทีละไฟล์, แยก `settingsMeta.ts` เป็นแหล่งข้อมูลเดียวสำหรับ Phone Hub + Desktop Hub + Split Meta, และปรับ `customerChrome.tsx` ให้คลิกบ่อใน `SideNav` แบบ context-aware พร้อมซ่อนปุ่ม `.st-pondpick` บน `desk`

**Tech Stack:** React 19, TypeScript, React Router 7, CSS (`@container` + Design Tokens), Vitest + Testing Library + `vitest-axe`, Playwright E2E, Vite + oxlint

## Global Constraints

- **Scope:** แก้เฉพาะไฟล์ใต้ `frontend-app/` และ `docs/` (ห้ามแตะ `firmware/`, `thingsboard/`, `notify/`, และห้ามอัปเดต `design/opendesign/f-cust-desk.html` / `f-shop-desk.html` ในรอบนี้ — Q7=A)
- **Branch discipline:** ทำงานบน branch ปัจจุบัน (`feature/frontend-app-3a`) ห้ามสร้าง branch/worktree ใหม่ ห้าม `git push`/PR/merge และห้าม stage `frontend-app/e2e/zz-shots.spec.ts`, `frontend-app/dist/`, `firmware/.vscode/settings.json`, `.claude/launch.json`, `.superpowers/`, หรือ `design/`
- **Design System First:** ใช้เฉพาะ tokens จาก `src/styles/f/tokens.css`, `<Icon />` จาก `src/ui/icons.gen.ts` (ห้าม inline UI `<svg>`), ห้าม `#hex`/`rgb()`/`rgba()`/`hsl()`/`!important` ใน `src/ui/`, `src/screens/`, หรือ `src/styles/f/*.css` (ยกเว้น `tokens.css`), และห้ามเพิ่ม width `@media` query ใน `shell.css`
- **Icon box tinting:** กล่องไอคอน `.set-hico` ใช้ `background: color-mix(in srgb, var(--tone-<name>) 12%, transparent)` ร่วมกับ `<Icon size={22} style="duo" tone={...} />` (`Icon.tsx` สลับเป็น `line` ให้อัตโนมัติสำหรับ `NEUTRAL_ICONS`: `lock`, `phone`)
- **Layer boundaries (`src/arch.test.ts`):** `src/ui/` ต้องเป็น pure presentation เท่านั้น (ห้าม import `@/tb`, `@/pond`, `@/alerts`, `@/settings`, `@/shop`, `@/notify`, `@/app`)
- **Data honesty:** ค่าที่ขาดจากบอร์ดต้องแสดง `ยังไม่ได้ค่าจากบอร์ด` ห้ามแต่งค่าเริ่มต้นเทียม
- **Phone untouched:** `layout === 'phone'` ต้องคง UX/โครงสร้างเดิมครบ 100%
- **Archive flags untouched:** คง `archived('powerCost')`, `archived('shopStaff')`, `archived('shopExtendedInfo')` และ redirect เดิมทั้งหมด (`/settings/unit-price`, `/settings/:deviceId/shop`, `/shop/settings/techs`, `/shop/settings/roles`)
- **Locked `/grilling` decisions (Q1–Q11):**
  - Q1=A: `@container` + `auto-fill / minmax` (Hub 3→2 col; `SettingsSplit` `< 860px` stacks 1-col; `SafeRangeBody` temp/pH 2-col when `>= 580px`)
  - Q2=A: `SideNav` pond click is context-aware on `/settings` and `/settings/:deviceId/*`
  - Q3=A: `SettingsBackBar` respects child `backTo` (`?from=/start`, `?from=/shop/add`) before falling back to `/settings` or `/shop/settings`
  - Q4=A: `FirmwareScreen` (`/shop/settings/firmware`) uses `mode: 'full'` (1-col `max-width: 70rem`)
  - Q5=A: `rememberPond` runs only after route commit (`useEffect` on `:deviceId`), never before `navigate()`
  - Q6=A: Keep `ออกจากระบบ` as a full card in `บัญชี` group (confirm `Dialog` unchanged)
  - Q7=A: Do not edit `f-cust-desk.html` / `f-shop-desk.html` yet
  - Q8=B: Clicking a pond in `SideNav` from non-pond global pages (`contact`, `phone`, `display`, `password`) navigates to `/pond/:newId`
  - Q9=A: Hide `.st-pondpick` on `desk` (`>= 1024px`); show only on `narrow` (`768–1023px`) when `ponds.length > 1`
  - Q10=A: Hide duplicate heading in right `SettingsCard` when `mode === 'split'`, keeping `aria-label` on section
  - Q11=A: `FirmwareScreen` renders `SettingsBackBar` + `<h1> อัปเดตบอร์ด` + short description above full-width table card

---

## File Structure

| File | Responsibility |
|---|---|
| `frontend-app/src/ui/SettingsLayout.tsx` | Keep `SettingsLayout`/`SettingsNav`/`SettingsCard`; add `SettingsHubSection`, `SettingsHubCard`, `SettingsBackBar`, `SettingsSplit` |
| `frontend-app/src/styles/f/settings.css` | Add `.set-wrap`, `.set-hub`, `.set-grid`, `.set-hcard`, `.set-hico`, `.set-backbar`, `.set-split`, `.set-meta`, `.set-live`, `.set-full`, `.st-pondpick`, `.st-safe-pair` with `@container` queries and tokens only |
| `frontend-app/src/app/frames.tsx` | Extend `SettingsPane` with `SettingsPaneConfig` (`mode: 'card' \| 'split' \| 'full'`, `backTo`, `backLabel`, `icon?`, `tone?`, `description?`, `liveValue?`, `actions?`) and wire into `FormFrame` & `DetailFrame` |
| `frontend-app/src/screens/settings/settingsMeta.ts` *(new)* | Single source of truth for customer settings metadata (`CUST_SETTINGS_META`, `NON_POND_SETTINGS`, `backLabelFor`) + `usePondSettingsSummary(deviceId)` hook |
| `frontend-app/src/screens/settings/SettingsScreen.tsx` | Phone Hub consumes `usePondSettingsSummary`; Desktop (`narrow`/`desk`) renders 3-group Hub Grid with `.st-pondpick` on `narrow` only |
| `frontend-app/src/screens/settings/SettingsShell.tsx` | Remove `SettingsLayout`/`SettingsNav`; wrap sub-routes in `SettingsPane` (`mode: 'split'`, `crumbs`, metadata, `rememberPond` effect on URL `:deviceId`) |
| `frontend-app/src/screens/settings/SafeRangeScreen.tsx` | Use `.st-safe-pair` container grid (`2-col` on desktop when `>= 580px`) and `h2` card headings on non-phone |
| `frontend-app/src/app/shells/customerChrome.tsx` | `useCurrentPondId()` matches `/settings/:deviceId/*` & Hub; context-aware `SideNav` pond click (Q2=A, Q5=A, Q8=B) |
| `frontend-app/src/screens/shop/ShopSettingsScreen.tsx` | Remove `SettingsLayout`/`SettingsNav`; render Shop Hub Grid on index (`narrow`/`desk`); wrap sub-routes in `SettingsPane` (`full` for firmware, `split` for others) |
| `frontend-app/src/ui/shell.test.tsx` | Unit + axe tests for `SettingsHubSection`, `SettingsHubCard`, `SettingsBackBar`, `SettingsSplit` |
| `frontend-app/src/app/frames.test.tsx` | Unit + axe tests for `SettingsPane` `split`/`full` modes and `backTo` override |
| `frontend-app/src/screens/settings/settingsHub.test.tsx` | Desktop Hub Grid, live values, narrow switcher, split edit, back bar, context-aware `SideNav`, archive redirect, axe |
| `frontend-app/src/screens/shop/shopSettings.test.tsx` | Shop Hub Grid, archive guards, firmware `full` mode, split edit back bar |
| `frontend-app/e2e/settings.spec.ts` | Update S10 desktop flow for Hub Grid + `SideNav` pond switch |
| `frontend-app/e2e/shop.spec.ts` | Update line ~297 from `navigation "หมวดตั้งค่า"` to Hub card click |
| `docs/frontend/history.md`, `docs/frontend/map.md` | Record ADR for Option B and register `settingsMeta.ts` |

---

### Task 1: Pure Presentation Hub & Split Primitives + `@container` CSS

**Files:**
- Modify: `frontend-app/src/ui/SettingsLayout.tsx`
- Modify: `frontend-app/src/styles/f/settings.css`
- Test: `frontend-app/src/ui/shell.test.tsx`

**Interfaces:**
- Consumes: `Icon`, `IconName`, `Tone` from `./Icon`
- Produces:
  - `SettingsHubSection({ title: string; cols?: 2 | 3; children: ReactNode })`
  - `SettingsHubCard({ icon: IconName; tone: Tone; title: string; detail: string; trailing?: ReactNode; danger?: boolean; onClick: () => void })`
  - `SettingsBackBar({ label: string; onBack: () => void; actions?: ReactNode })`
  - `SettingsSplit({ icon?: IconName; tone?: Tone; title: string; description?: string; liveValue?: string; children: ReactNode })`
  - Existing exports `SettingsLayout`, `SettingsNav`, `SettingsCard` remain unchanged except `SettingsCard` accepts optional `hideHeading?: boolean` (Q10=A) and keeps `aria-label={title}` when `hideHeading` is true.

- [ ] **Step 1: Write failing unit & axe tests in `frontend-app/src/ui/shell.test.tsx`**

Import `SettingsHubSection`, `SettingsHubCard`, `SettingsBackBar`, `SettingsSplit` from `./SettingsLayout` and add inside `describe('PageHeader and SettingsLayout', ...)`:

```tsx
  it('SettingsHubSection, SettingsHubCard, SettingsBackBar, and SettingsSplit render accessibly', async () => {
    const onClick = vi.fn()
    const onBack = vi.fn()
    const { container } = render(
      <div className="f fd">
        <div className="set-wrap">
          <SettingsHubSection title="บ่อ · บ่อหน้าบ้าน" cols={3}>
            <SettingsHubCard icon="temp" tone="temp" title="ช่วงปกติของน้ำ" detail="24–28° · pH 7.0–8.2" onClick={onClick} />
            <SettingsHubCard icon="phone" tone="blue" title="เบอร์โทร" detail="089-876-5432" onClick={onClick} />
            <SettingsHubCard icon="logout" tone="bad" title="ออกจากระบบ" detail="somchai@test" danger onClick={onClick} />
          </SettingsHubSection>
          <SettingsBackBar label="กลับไปหน้าตั้งค่า" onBack={onBack} actions={<button type="button">สลับบ่อ</button>} />
          <SettingsSplit icon="temp" tone="temp" title="ช่วงปกติของน้ำ" description="คำอธิบาย" liveValue="24–28°">
            <SettingsCard title="ช่วงปกติของน้ำ" hideHeading footer={<button type="button">บันทึก</button>}>
              <p>ฟอร์ม</p>
            </SettingsCard>
          </SettingsSplit>
        </div>
      </div>,
    )
    expect(screen.getByRole('region', { name: 'บ่อ · บ่อหน้าบ้าน' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /ช่วงปกติของน้ำ/ }))
    expect(onClick).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' }))
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { level: 1, name: 'ช่วงปกติของน้ำ' })).toBeInTheDocument()
    const card = screen.getByRole('region', { name: 'ช่วงปกติของน้ำ' })
    expect(within(card).queryByRole('heading', { name: 'ช่วงปกติของน้ำ' })).toBeNull()
    expect(screen.getByText('24–28°')).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
  })
```

*(Ensure `vi` from `vitest` and `userEvent` from `@testing-library/user-event` are imported at the top of `src/ui/shell.test.tsx` if not already imported.)*

- [ ] **Step 2: Run test to verify it fails**

Run inside `frontend-app/`: `npx vitest run src/ui/shell.test.tsx`
Expected: FAIL because `SettingsHubSection`, `SettingsHubCard`, `SettingsBackBar`, `SettingsSplit` are not exported yet.

- [ ] **Step 3: Implement primitives in `frontend-app/src/ui/SettingsLayout.tsx`**

```tsx
import { useId, type ReactNode } from 'react'
import { Icon, type IconName, type Tone } from './Icon'
import { NavItem, type NavItemProps } from './SideNav'

/** Doc 2 7.8, computer: the settings nav on the left (220, sticky) and the cards on the right (up to 680). */
export function SettingsLayout({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className="setl">
      <div className="setn">{nav}</div>
      <div className="setc">{children}</div>
    </div>
  )
}

export function SettingsNav({ sections }: { sections: Array<{ title: string; items: NavItemProps[] }> }) {
  return (
    <nav className="setnav" aria-label="หมวดตั้งค่า">
      {sections.map((s) => (
        <div key={s.title} className="nsg">
          <div className="nsec"><span>{s.title}</span></div>
          <div className="nlist">
            {s.items.map((item) => (
              <NavItem key={item.text} category {...item} />
            ))}
          </div>
        </div>
      ))}
    </nav>
  )
}

/** Doc 2 7.8: the form card. `footer` is the save button and then cancel. */
export function SettingsCard({ title, description, footer, hideHeading = false, children }: {
  title: string
  description?: string
  footer?: ReactNode
  hideHeading?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      className={hideHeading ? 'scard scard-bare' : 'scard'}
      aria-labelledby={hideHeading ? undefined : id}
      aria-label={hideHeading ? title : undefined}
    >
      {!hideHeading && <h2 id={id}>{title}</h2>}
      {!hideHeading && description && <p className="scd">{description}</p>}
      <div className="scb">{children}</div>
      {footer && <div className="scft">{footer}</div>}
    </section>
  )
}

export function SettingsHubSection({ title, cols = 3, children }: {
  title: string
  cols?: 2 | 3
  children: ReactNode
}) {
  const id = useId()
  return (
    <section className="set-hubsec" aria-labelledby={id}>
      <h2 id={id} className="set-grpt">{title}</h2>
      <div className={cols === 2 ? 'set-grid c2' : 'set-grid c3'}>{children}</div>
    </section>
  )
}

export function SettingsHubCard({ icon, tone, title, detail, trailing, danger = false, onClick }: {
  icon: IconName
  tone: Tone
  title: string
  detail: string
  trailing?: ReactNode
  danger?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={danger ? 'set-hcard danger' : 'set-hcard'}
      onClick={onClick}
    >
      <span className="set-htop">
        <span className={`set-hico h-${tone}`}>
          <Icon name={icon} size={22} style="duo" tone={tone} />
        </span>
        {trailing ? (
          <span className="set-htrail">{trailing}</span>
        ) : (
          <span className="set-hgo" aria-hidden="true">
            <Icon name="right" size={16} style="line" />
          </span>
        )}
      </span>
      <b className="set-htitle">{title}</b>
      <span className="set-hval">{detail}</span>
    </button>
  )
}

export function SettingsBackBar({ label, onBack, actions }: {
  label: string
  onBack: () => void
  actions?: ReactNode
}) {
  return (
    <div className="set-backbar">
      <button type="button" className="set-backbtn" onClick={onBack}>
        <Icon name="back" size={18} style="line" />
        <span>{label}</span>
      </button>
      {actions && <div className="set-backacts">{actions}</div>}
    </div>
  )
}

export function SettingsSplit({ icon, tone, title, description, liveValue, children }: {
  icon?: IconName
  tone?: Tone
  title: string
  description?: string
  liveValue?: string
  children: ReactNode
}) {
  return (
    <div className="set-split">
      <div className="set-meta">
        <h1>
          {icon && <Icon name={icon} size={22} style="duo" tone={tone} />}
          <span>{title}</span>
        </h1>
        {description && <p className="set-mdesc">{description}</p>}
        {liveValue && (
          <div className="set-live">
            <b>ค่าปัจจุบัน</b>
            <span>{liveValue}</span>
          </div>
        )}
      </div>
      <div className="set-body">{children}</div>
    </div>
  )
}
```

- [ ] **Step 4: Append F-scoped CSS rules with `@container` queries to `frontend-app/src/styles/f/settings.css`**

```css
/* Desktop Settings Hub Grid + Focused 2-Column Split (Option B, Q1=A) */
.f .set-wrap {
  container-type: inline-size;
  container-name: settings-wrap;
  width: 100%;
  max-width: 70rem;
  margin: 0 auto;
  min-width: 0;
}
.f .set-hub { display: flex; flex-direction: column; gap: var(--sp-20); min-width: 0; }
.f .set-hubsec { display: flex; flex-direction: column; gap: var(--sp-10); min-width: 0; }
.f .set-grpt {
  margin: 0;
  font-size: var(--fs-small);
  font-weight: 600;
  color: var(--ink3);
}
.f .set-grid {
  display: grid;
  gap: var(--sp-14);
  min-width: 0;
}
.f .set-grid.c2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.f .set-grid.c3 { grid-template-columns: repeat(auto-fill, minmax(17.5rem, 1fr)); }

@container settings-wrap (max-width: 39.99rem) {
  .f .set-grid.c2,
  .f .set-grid.c3 { grid-template-columns: minmax(0, 1fr); }
}

.f .set-hcard {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--sp-8);
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: var(--sp-16);
  border: 0;
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow-ring-card);
  color: var(--ink);
  font: inherit;
  text-align: start;
  cursor: pointer;
  transition: box-shadow var(--t-fast), transform var(--t-fast), background var(--t-fast);
}
@media (hover: hover) {
  .f .set-hcard:hover {
    box-shadow: 0 0 0 1px var(--card-hover-ring), 0 .5rem 1.25rem -.75rem color-mix(in srgb, var(--ink) 18%, transparent);
    transform: translateY(-1px);
  }
  .f .set-hcard.danger:hover {
    box-shadow: 0 0 0 1px var(--bad), 0 .5rem 1.25rem -.75rem color-mix(in srgb, var(--bad) 22%, transparent);
  }
}
.f .set-hcard:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.f .set-htop {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-8);
  width: 100%;
}
.f .set-hico {
  width: 2.375rem;
  height: 2.375rem;
  border-radius: .6875rem;
  display: grid;
  place-items: center;
  flex: none;
  background: var(--primary-soft);
}
.f .set-hico.h-temp { background: color-mix(in srgb, var(--tone-temp) 12%, transparent); }
.f .set-hico.h-ph { background: color-mix(in srgb, var(--tone-ph) 12%, transparent); }
.f .set-hico.h-power { background: color-mix(in srgb, var(--tone-power) 12%, transparent); }
.f .set-hico.h-pump,
.f .set-hico.h-blue { background: color-mix(in srgb, var(--tone-pump) 12%, transparent); }
.f .set-hico.h-cool { background: color-mix(in srgb, var(--tone-cool) 12%, transparent); }
.f .set-hico.h-wash { background: color-mix(in srgb, var(--tone-wash) 12%, transparent); }
.f .set-hico.h-guard { background: color-mix(in srgb, var(--tone-guard) 12%, transparent); }
.f .set-hico.h-warn { background: color-mix(in srgb, var(--tone-warn) 12%, transparent); }
.f .set-hico.h-bad { background: var(--bad-bg); }
.f .set-hico.h-off,
.f .set-hico.h-idle { background: var(--hover); }
.f .set-htrail { display: inline-flex; align-items: center; gap: var(--sp-6); }
.f .set-hgo { display: inline-flex; color: var(--ink3); }
.f .set-htitle { font-size: var(--fs-body); font-weight: 600; color: var(--ink); line-height: 1.35; }
.f .set-hval { font-size: var(--fs-small); color: var(--ink2); line-height: 1.45; overflow-wrap: anywhere; }

.f .set-backbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-12);
  margin-bottom: var(--sp-16);
  flex-wrap: wrap;
}
.f .set-backbtn {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-6);
  min-height: 2.25rem;
  padding: 0 var(--sp-12) 0 var(--sp-8);
  border-radius: var(--r-md);
  color: var(--ink2);
  font-size: var(--fs-body);
  font-weight: 600;
  cursor: pointer;
}
.f .set-backbtn:hover { background: var(--hover); color: var(--ink); }
.f .set-backacts { display: flex; align-items: center; gap: var(--sp-8); }

.f .set-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--sp-16);
  align-items: start;
  min-width: 0;
}
@container settings-wrap (min-width: 53.75rem) {
  .f .set-split {
    grid-template-columns: 16.25rem minmax(0, 1fr);
    gap: var(--sp-28);
  }
  .f .set-meta { position: sticky; top: 0; }
}
.f .set-meta h1 {
  margin: 0;
  display: flex;
  align-items: center;
  gap: var(--sp-8);
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.3;
}
.f .set-mdesc {
  margin: var(--sp-6) 0 0;
  font-size: var(--fs-small);
  color: var(--ink3);
  line-height: 1.55;
}
.f .set-live {
  margin-top: var(--sp-12);
  padding: var(--sp-10) var(--sp-12);
  border-radius: var(--r-md);
  background: var(--th-bg);
  box-shadow: var(--shadow-ring-well);
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  font-size: var(--fs-small);
  color: var(--ink2);
  line-height: 1.45;
}
.f .set-live b { font-size: var(--fs-caption); font-weight: 600; color: var(--ink3); }

.f .set-body {
  container-type: inline-size;
  container-name: settings-body;
  min-width: 0;
}
.f .set-full { display: flex; flex-direction: column; gap: var(--sp-16); min-width: 0; }
.f .set-fullhd h1 {
  margin: 0;
  display: flex;
  align-items: center;
  gap: var(--sp-8);
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--ink);
}
.f .set-fullhd p { margin: var(--sp-4) 0 0; font-size: var(--fs-small); color: var(--ink3); line-height: 1.5; }
.f .scard.scard-bare .scb { max-width: none; margin-top: 0; }

.f .st-safe-pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--sp-12);
  min-width: 0;
}
@container settings-body (min-width: 36.25rem) {
  .f .st-safe-pair { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

.f .st-pondpick {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-8);
  min-height: 2.5rem;
  padding: 0 var(--sp-14);
  border-radius: var(--r-md);
  background: var(--surface);
  box-shadow: var(--shadow-ring-card);
  color: var(--ink);
  font-size: var(--fs-small);
  font-weight: 600;
  cursor: pointer;
}
.f .st-pondpick:hover { background: var(--hover); }
.f .st-pdot {
  width: .5rem;
  height: .5rem;
  border-radius: 50%;
  flex: none;
  background: var(--ok);
}
.f .st-pdot.warn { background: var(--warn); }
.f .st-pdot.bad { background: var(--bad); }
.f .st-pdot.off { background: var(--off); }
```

- [ ] **Step 5: Run tests & guard**

Run inside `frontend-app/`: `npx vitest run src/ui/shell.test.tsx src/styles/css.test.ts src/styles/fTokens.test.ts src/arch.test.ts`
Expected: PASS (0 violations, 0 literal colours).

- [ ] **Step 6: Commit**

```bash
git add frontend-app/src/ui/SettingsLayout.tsx frontend-app/src/styles/f/settings.css frontend-app/src/ui/shell.test.tsx
git commit -m "feat(ui): add desktop settings hub and split-edit primitives"
```

---

### Task 2: Extend `SettingsPane` in `src/app/frames.tsx` (`card | split | full`)

**Files:**
- Modify: `frontend-app/src/app/frames.tsx`
- Test: `frontend-app/src/app/frames.test.tsx`

**Interfaces:**
- Consumes: `SettingsBackBar`, `SettingsSplit`, `SettingsCard` from `@/ui/SettingsLayout`, `IconName`, `Tone` from `@/ui/Icon`
- Produces:
  ```ts
  export type SettingsPaneConfig = {
    mode: 'card' | 'split' | 'full'
    backTo: string
    backLabel: string
    backLabels?: Record<string, string>
    icon?: IconName
    tone?: Tone
    description?: string
    liveValue?: string
    actions?: ReactNode
  }
  export function SettingsPane({ config, children }: { config?: SettingsPaneConfig; children: ReactNode })
  ```
  - When `config` is omitted or `mode === 'card'`: preserves exact previous `<SettingsCard title={title} description={subtitle}>` behavior.
  - When `mode === 'split'`: renders `<div className="set-wrap">` → `<SettingsBackBar label={resolvedLabel} onBack={() => navigate(resolvedBackTo)} actions={config.actions} />` → `<SettingsSplit icon={config.icon} tone={config.tone} title={title} description={config.description ?? subtitle} liveValue={config.liveValue}>` → `<SettingsCard title={title} hideHeading footer={button}>{fields}{error}</SettingsCard>`.
  - When `mode === 'full'`: renders `<div className="set-wrap"><div className="set-full">` → `<SettingsBackBar ... />` → `<header className="set-fullhd"><h1>{icon}{title}</h1>{desc && <p>{desc}</p>}</header>` → `<SettingsCard title={title} hideHeading footer={button}>{fields}{error}</SettingsCard>`.
  - `resolvedBackTo = backTo ?? config.backTo`; `resolvedLabel = config.backLabels?.[resolvedBackTo] ?? config.backLabel` (Q3=A!).

- [ ] **Step 1: Write failing tests in `frontend-app/src/app/frames.test.tsx`**

Add tests inside `describe('frames', ...)` (importing `SettingsPane` from `./frames`):

```tsx
  it('SettingsPane split mode renders back bar, h1 meta column, live value, and hides duplicate card heading', () => {
    solo(
      1200,
      <SettingsPane config={{ mode: 'split', backTo: '/settings', backLabel: 'กลับไปหน้าตั้งค่า', icon: 'temp', tone: 'temp', description: 'คำอธิบายหมวด', liveValue: '24–28°' }}>
        <FormFrame title="ช่วงปกติของน้ำ" save={{ onSave() {}, busy: false, error: null }}>
          <p>ฟิลด์</p>
        </FormFrame>
      </SettingsPane>,
    )
    expect(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'ช่วงปกติของน้ำ' })).toBeInTheDocument()
    expect(screen.getByText('คำอธิบายหมวด')).toBeInTheDocument()
    expect(screen.getByText('24–28°')).toBeInTheDocument()
    const card = screen.getByRole('region', { name: 'ช่วงปกติของน้ำ' })
    expect(within(card).queryByRole('heading', { name: 'ช่วงปกติของน้ำ' })).toBeNull()
  })

  it('SettingsPane respects child backTo override and backLabels for wizard flows', () => {
    solo(
      1200,
      <SettingsPane
        config={{
          mode: 'split',
          backTo: '/settings',
          backLabel: 'กลับไปหน้าตั้งค่า',
          backLabels: { '/start?step=3': 'กลับไปตั้งค่าเริ่มต้น' },
        }}
      >
        <DetailFrame title="ช่วงปกติของน้ำ" backTo="/start?step=3">
          <p>เนื้อหา</p>
        </DetailFrame>
      </SettingsPane>,
    )
    expect(screen.getByRole('button', { name: 'กลับไปตั้งค่าเริ่มต้น' })).toBeInTheDocument()
  })

  it('SettingsPane full mode renders full-width header above card body', () => {
    solo(
      1200,
      <SettingsPane config={{ mode: 'full', backTo: '/shop/settings', backLabel: 'กลับไปหน้าร้าน', icon: 'dl', tone: 'blue', description: 'อัปเดตเฟิร์มแวร์' }}>
        <DetailFrame title="อัปเดตบอร์ด">
          <p>ตาราง</p>
        </DetailFrame>
      </SettingsPane>,
    )
    expect(screen.getByRole('button', { name: 'กลับไปหน้าร้าน' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'อัปเดตบอร์ด' })).toBeInTheDocument()
    expect(screen.getByText('อัปเดตเฟิร์มแวร์')).toBeInTheDocument()
    expect(document.querySelector('.set-full')).not.toBeNull()
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run inside `frontend-app/`: `npx vitest run src/app/frames.test.tsx`
Expected: FAIL because `SettingsPane` does not accept `config`.

- [ ] **Step 3: Update `frontend-app/src/app/frames.tsx`**

Replace `InSettingsPaneContext` and `SettingsPane`, and update `DetailFrame` / `FormFrame`:

```tsx
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { SettingsBackBar, SettingsCard, SettingsLayout, SettingsNav, SettingsSplit } from '@/ui/SettingsLayout'

export type SettingsPaneConfig = {
  mode: 'card' | 'split' | 'full'
  backTo: string
  backLabel: string
  backLabels?: Record<string, string>
  icon?: IconName
  tone?: Tone
  description?: string
  liveValue?: string
  actions?: ReactNode
}

const InSettingsPaneContext = createContext<SettingsPaneConfig | null>(null)

/** Wraps desktop settings child views so FormFrame and DetailFrame render inside the settings pane instead of nested AppShells. */
export function SettingsPane({
  config = { mode: 'card', backTo: '/settings', backLabel: 'กลับไปหน้าตั้งค่า' },
  children,
}: {
  config?: SettingsPaneConfig
  children: ReactNode
}) {
  return <InSettingsPaneContext.Provider value={config}>{children}</InSettingsPaneContext.Provider>
}

function renderSettingsPaneBody({
  config,
  title,
  subtitle,
  body,
  footer,
  backTo,
  navigate,
}: {
  config: SettingsPaneConfig
  title: string
  subtitle?: string
  body: ReactNode
  footer?: ReactNode
  backTo?: string
  navigate: ReturnType<typeof useNavigate>
}) {
  if (config.mode === 'card') {
    return (
      <SettingsCard title={title} description={subtitle} footer={footer}>
        {body}
      </SettingsCard>
    )
  }
  const target = backTo ?? config.backTo
  const backLabel = config.backLabels?.[target] ?? config.backLabel
  const desc = config.description ?? subtitle
  if (config.mode === 'full') {
    return (
      <div className="set-wrap">
        <div className="set-full">
          <SettingsBackBar label={backLabel} onBack={() => navigate(target)} actions={config.actions} />
          <header className="set-fullhd">
            <h1>
              {config.icon && <Icon name={config.icon} size={22} style="duo" tone={config.tone} />}
              <span>{title}</span>
            </h1>
            {desc && <p>{desc}</p>}
          </header>
          <SettingsCard title={title} hideHeading footer={footer}>
            {body}
          </SettingsCard>
        </div>
      </div>
    )
  }
  return (
    <div className="set-wrap">
      <SettingsBackBar label={backLabel} onBack={() => navigate(target)} actions={config.actions} />
      <SettingsSplit
        icon={config.icon}
        tone={config.tone}
        title={title}
        description={desc}
        liveValue={config.liveValue}
      >
        <SettingsCard title={title} hideHeading footer={footer}>
          {body}
        </SettingsCard>
      </SettingsSplit>
    </div>
  )
}
```

In `DetailFrame`:
```tsx
  if (inSettingsPane) {
    return (
      <Area>
        {renderSettingsPaneBody({
          config: inSettingsPane,
          title,
          subtitle,
          body,
          backTo,
          navigate,
        })}
      </Area>
    )
  }
```

In `FormFrame`:
```tsx
  if (inSettingsPane) {
    const content = hasForm ? (
      <StateBody state={state} onRetry={onRetry}>
        {renderSettingsPaneBody({
          config: inSettingsPane,
          title,
          subtitle,
          body: (
            <>
              {fields}
              {error}
            </>
          ),
          footer: button,
          backTo,
          navigate,
        })}
      </StateBody>
    ) : (
      <StateBody state={state} onRetry={onRetry}>{null}</StateBody>
    )
    return <Area>{content}</Area>
  }
```

*(Note: remove the duplicate unused `const card = ...` branch only when `inSettingsPane` runs — keep `return <ShellFrame form title={title}><Area>{card}</Area></ShellFrame>` intact for non-pane forms!)*

- [ ] **Step 4: Run tests to verify pass**

Run inside `frontend-app/`: `npx vitest run src/app/frames.test.tsx src/arch.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/app/frames.tsx frontend-app/src/app/frames.test.tsx
git commit -m "feat(frames): support split and full modes in SettingsPane"
```

---

### Task 3: Create Shared `settingsMeta.ts` (`SETTINGS_META` + `usePondSettingsSummary`)

**Files:**
- Create: `frontend-app/src/screens/settings/settingsMeta.ts`

**Interfaces:**
- Consumes: `usePond` (`@/pond/usePond`), `usePondPeople` (`@/notify/useNotify`), `durationText`, `signalWord` (`@/domain/settingsText`), `num`, `str` (`@/domain/values`), `washDuration` (`@/domain/wash`), `IconName`, `Tone` (`@/ui/Icon`)
- Produces:
  - `NON_POND_SETTINGS: ReadonlySet<string>` (`new Set(['contact', 'phone', 'display', 'password', 'unit-price'])`)
  - `CUST_BACK_LABELS: Record<string, string>` (wizard labels for `/start?step=3`, `/shop/add`, `/shop/add?step=4`)
  - `SettingsCategoryMeta`: `{ key: string; icon: IconName; tone: Tone; title: string; description: string }`
  - `CUST_SETTINGS_META: Record<string, SettingsCategoryMeta>`
  - `usePondSettingsSummary(deviceId: string)`: `{ range: string; pump: string; wash: string; guard: string; wifi: string; people: string; fw: string | null }`

- [ ] **Step 1: Create `frontend-app/src/screens/settings/settingsMeta.ts`**

```ts
import { durationText, signalWord } from '@/domain/settingsText'
import { num, str } from '@/domain/values'
import { washDuration } from '@/domain/wash'
import { usePondPeople } from '@/notify/useNotify'
import { usePond } from '@/pond/usePond'
import type { IconName, Tone } from '@/ui/Icon'

export const SETTINGS_MISSING = 'ยังไม่ได้ค่าจากบอร์ด'

export const NON_POND_SETTINGS: ReadonlySet<string> = new Set([
  'contact',
  'phone',
  'display',
  'password',
  'unit-price',
])

export const CUST_BACK_LABELS: Record<string, string> = {
  '/settings': 'กลับไปหน้าตั้งค่า',
  '/start?step=3': 'กลับไปตั้งค่าเริ่มต้น',
  '/shop/add': 'กลับไปเพิ่มบ่อ',
  '/shop/add?step=4': 'กลับไปเพิ่มบ่อ',
}

export interface SettingsCategoryMeta {
  key: string
  icon: IconName
  tone: Tone
  title: string
  description: string
}

export const CUST_SETTINGS_META: Record<string, SettingsCategoryMeta> = {
  safe: {
    key: 'safe',
    icon: 'temp',
    tone: 'temp',
    title: 'ช่วงปกติของน้ำ',
    description: 'แอปจะแจ้งเตือนเมื่อน้ำออกนอกช่วงนี้นานเกิน 5 นาที และแถบเขียวในกราฟใช้ช่วงนี้',
  },
  pump: {
    key: 'pump',
    icon: 'pump',
    tone: 'pump',
    title: 'ตั้งเวลาปั๊ม',
    description: 'ตั้งรอบทำงานและพักของปั๊มน้ำทั้ง 2 ชุดเวลา พร้อมการทำงานเมื่อไฟกลับมา',
  },
  wash: {
    key: 'wash',
    icon: 'wash',
    tone: 'wash',
    title: 'ตั้งเวลาล้างกรอง',
    description: 'กำหนดระยะเวลาล้างกรองแต่ละรอบ และระยะเว้นระหว่างรอบ',
  },
  guard: {
    key: 'guard',
    icon: 'guard',
    tone: 'guard',
    title: 'กันปั๊มเดินแห้ง',
    description: 'ค่าป้องกันนี้ร้านตั้งไว้เพื่อความปลอดภัยของปั๊มและปลา หากต้องการปรับกรุณาติดต่อร้าน',
  },
  wifi: {
    key: 'wifi',
    icon: 'wifi',
    tone: 'blue',
    title: 'Wi‑Fi ของบอร์ด',
    description: 'เลือกเครือข่าย Wi‑Fi ที่บอร์ดจะใช้ส่งข้อมูลเข้าแอป',
  },
  people: {
    key: 'people',
    icon: 'users',
    tone: 'blue',
    title: 'คนที่ดูบ่อนี้ได้',
    description: 'รายชื่อคนที่มีสิทธิ์ดูสถานะและรับแจ้งเตือนของบ่อนี้',
  },
  contact: {
    key: 'contact',
    icon: 'shop',
    tone: 'power',
    title: 'ช่องทางติดต่อ',
    description: 'รวมเบอร์โทร Facebook และ Line ของร้านที่ดูแลบ่อของคุณ',
  },
  phone: {
    key: 'phone',
    icon: 'phone',
    tone: 'blue',
    title: 'เบอร์โทร',
    description: 'เบอร์มือถือของคุณสำหรับให้ร้านติดต่อกรณีฉุกเฉิน',
  },
  display: {
    key: 'display',
    icon: 'sun',
    tone: 'cool',
    title: 'หน้าตาแอป',
    description: 'เลือกธีมสี ขนาดตัวอักษร และการเคลื่อนไหวของแอปในบัญชีนี้',
  },
  password: {
    key: 'password',
    icon: 'lock',
    tone: 'blue',
    title: 'เปลี่ยนรหัสผ่าน',
    description: 'รหัสผ่านใหม่ต้องยาวอย่างน้อย 6 ตัวอักษร',
  },
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : undefined)

export function usePondSettingsSummary(deviceId: string) {
  const live = usePond(deviceId)
  const { people, unavailable: peopleDown } = usePondPeople(deviceId)
  const { client, telemetry: t } = live.snapshot
  const { temp, ph } = live.view

  const rangeText = `${temp.range[0]}–${temp.range[1]}° · pH ${ph.range[0].toFixed(1)}–${ph.range[1].toFixed(1)}`
  const range = !client.alarm_rules ? SETTINGS_MISSING : temp.rangeSet && ph.rangeSet ? rangeText : `${rangeText} · ยังไม่ได้ตั้ง`

  const cfg = obj(client.cfg_pump?.value)
  const set = num(t.pump_active_set) ?? 1
  const on = Number(cfg?.[`water_set${set}_on`])
  const off = Number(cfg?.[`water_set${set}_off`])
  const pump = cfg && on > 0 && off > 0 ? `เปิด ${durationText(on)} · พัก ${durationText(off)}` : SETTINGS_MISSING

  const washOn = Number(cfg?.wash_on ?? cfg?.wash_on_sec)
  const washOff = Number(cfg?.wash_off ?? cfg?.wash_off_sec)
  const wash = cfg && washOn > 0 && washOff > 0 ? `ล้าง ${washDuration(washOn)} · เว้น ${durationText(washOff)}` : SETTINGS_MISSING

  const enabled = obj(obj(client.cfg_protection?.value)?.pump)?.enabled
  const guard = typeof enabled === 'boolean' ? (enabled ? 'เปิดอยู่ · ร้านตั้งไว้' : 'ปิดอยู่ · ติดต่อร้าน') : SETTINGS_MISSING

  const ssid = str({ ts: 0, value: obj(client.wifi?.value)?.ssid })
  const wifi = ssid ? `${ssid} · ${signalWord(num(t.wifi_rssi_dbm)).word}` : SETTINGS_MISSING

  const peopleSub = peopleDown ? 'ติดต่อระบบไม่ได้ตอนนี้' : people.length > 0 ? `${people.length} คน` : 'ดูรายชื่อคนในบ่อ'
  const fw = str({ ts: 0, value: obj(client.tb_link?.value)?.fw_version })

  return { range, pump, wash, guard, wifi, people: peopleSub, fw }
}
```

- [ ] **Step 2: Run typecheck**

Run inside `frontend-app/`: `npm run typecheck`
Expected: PASS (0 errors).

- [ ] **Step 3: Commit**

```bash
git add frontend-app/src/screens/settings/settingsMeta.ts
git commit -m "feat(settings): extract shared settings metadata and live summary hook"
```

---

### Task 4: Refactor Customer Desktop Settings (`SettingsScreen`, `SettingsShell`, `SafeRangeScreen`)

**Files:**
- Modify: `frontend-app/src/screens/settings/SettingsScreen.tsx`
- Modify: `frontend-app/src/screens/settings/SettingsShell.tsx`
- Modify: `frontend-app/src/screens/settings/SafeRangeScreen.tsx`
- Modify: `frontend-app/src/screens/settings/settingsHub.test.tsx`

**Interfaces:**
- Consumes: `SettingsHubSection`, `SettingsHubCard` from `@/ui/SettingsLayout`, `SettingsPane` (`mode: 'split'`) from `@/app/frames`, `CUST_SETTINGS_META`, `CUST_BACK_LABELS`, `usePondSettingsSummary` from `./settingsMeta`
- Produces:
  - `/settings` on `narrow` & `desk`: 3-group Hub Grid (`บ่อ · {ชื่อบ่อ}`, `ทั่วไป`, `บัญชี`) with `.st-pondpick` visible ONLY on `narrow` when `ponds.length > 1` (Q9=A)
  - `/settings/*` sub-routes on `narrow` & `desk`: `SettingsSplit` (2-col adaptive via `@container`) + `SettingsBackBar` + `TopBar` crumbs (`ตั้งค่า / {ชื่อหน้า}`)
  - `rememberPond` updated in `useEffect` when `:deviceId` commits (Q5=A)

- [ ] **Step 1: Update failing desktop tests in `frontend-app/src/screens/settings/settingsHub.test.tsx`**

Replace the 3 desktop tests that looked for `navigation "หมวดตั้งค่า"` with tests covering Hub Grid, live values, split edit page, back button, narrow `.st-pondpick`, desk hiding `.st-pondpick`, archived `unit-price` hidden from Hub Grid, and `vitest-axe` across phone/narrow/desk (light + dark):

```tsx
  test('archived /settings/unit-price redirects to /settings and hides Hub card', async () => {
    const tb = makeTb()
    const { router } = renderApp(tb, '/settings/unit-price', { layout: 'desk', notify: makeNotify() })
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
    expect(await screen.findByRole('heading', { name: 'ตั้งค่า', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ค่าไฟต่อหน่วย/ })).toBeNull()
  })

  test('desktop hub shows 3 card groups with live values, hides duplicate pond picker on desk, and opens split edit pages', async () => {
    const tb = makeTb({
      ponds: [
        { id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' },
        { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' },
      ],
      snapshots: {
        d1: makeSnapshot({ telemetry: { pump_active_set: 1, wifi_rssi_dbm: -55 }, client: { alarm_rules: RULES, cfg_pump: CFG_PUMP, cfg_protection: { pump: { enabled: true } }, wifi: { ssid: 'Home-Net' }, tb_link: { fw_version: '0.5.0' } }, server: { active: true } }, Date.now()),
        d2: makeSnapshot({ client: { wifi: { ssid: 'Pond2-Net' } }, server: { active: true } }, Date.now()),
      },
    })
    const u = userEvent.setup()
    const { router } = renderApp(tb, '/settings', { layout: 'desk', notify: makeNotify() })

    expect(await screen.findByRole('heading', { name: 'ตั้งค่า', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'หมวดตั้งค่า' })).toBeNull()
    expect(document.querySelector('.st-pondpick')).toBeNull()
    expect(await screen.findByRole('region', { name: 'บ่อ · บ่อหน้าบ้าน' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'ทั่วไป' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'บัญชี' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /ช่วงปกติของน้ำ/ })).toHaveTextContent(/24–28°.*pH 7\.0–8\.2/)

    await u.click(screen.getByRole('button', { name: /ตั้งเวลาล้างกรอง/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/d1/wash'))
    expect(await screen.findByRole('heading', { level: 1, name: 'ตั้งเวลาล้างกรอง' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
  })

  test('narrow layout shows pond picker button on hub and switches pond', async () => {
    const tb = makeTb({
      ponds: [
        { id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' },
        { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' },
      ],
      snapshots: {
        d1: makeSnapshot({ server: { active: true }, client: { wifi: { ssid: 'Home-Net' } } }, Date.now()),
        d2: makeSnapshot({ server: { active: true }, client: { wifi: { ssid: 'Pond2-Net' } } }, Date.now()),
      },
    })
    const u = userEvent.setup()
    renderApp(tb, '/settings', { layout: 'narrow', notify: makeNotify() })
    await screen.findByRole('region', { name: 'บ่อ · บ่อหน้าบ้าน' })
    const pickBtn = document.querySelector('.st-pondpick') as HTMLButtonElement
    expect(pickBtn).not.toBeNull()
    await u.click(pickBtn)
    const sheet = await screen.findByRole('dialog', { name: 'เลือกบ่อ' })
    await u.click(within(sheet).getByRole('radio', { name: /บ่อหลังบ้าน/ }))
    expect(await screen.findByRole('region', { name: 'บ่อ · บ่อหลังบ้าน' })).toBeInTheDocument()
  })

  test('desktop hub and split pages pass axe across phone, narrow, and desk', async () => {
    for (const [layout, route] of [
      ['phone', '/settings'],
      ['narrow', '/settings'],
      ['narrow', '/settings/display'],
      ['desk', '/settings'],
      ['desk', '/settings/d1/safe'],
      ['desk', '/settings/password'],
    ] as const) {
      const tb = makeTb({ user: { ...OWNER, customerId: 'c1', authority: 'CUSTOMER_USER', fishpumpRole: null } })
      const { container, unmount } = renderApp(tb, route, { layout, notify: makeNotify() })
      await screen.findByRole('heading', { level: 1 })
      await waitFor(async () => {
        expect((await axe(container)).violations).toEqual([])
      })
      unmount()
    }
  })

  test('desktop settings hub opens global ช่องทางติดต่อ page from ทั่วไป', async () => {
    const tb = makeTb()
    const { router } = renderApp(tb, '/settings', { layout: 'desk', notify: makeNotify() })
    const gen = await screen.findByRole('region', { name: 'ทั่วไป' })
    await userEvent.click(within(gen).getByRole('button', { name: /ช่องทางติดต่อ/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/contact'))
    expect(await screen.findByRole('heading', { level: 1, name: 'ช่องทางติดต่อ' })).toBeInTheDocument()
    expect(await screen.findByText('ร้านปลาคราฟ')).toBeInTheDocument()
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run inside `frontend-app/`: `npx vitest run src/screens/settings/settingsHub.test.tsx`
Expected: FAIL (desktop still renders `navigation "หมวดตั้งค่า"` and `SafeRangeBody` on `/settings`).

- [ ] **Step 3: Refactor `SettingsScreen.tsx` (Phone Hub + Desktop Hub Grid sharing `usePondSettingsSummary`)**

Replace `PhonePondGroup` to use `usePondSettingsSummary(deviceId)`, add `DeskPondGrid({ deviceId })` using `SettingsHubCard`, and replace `if (layout !== 'phone')` with the full `PageFrame` Desktop Hub Grid (3 sections: `บ่อ · {ชื่อบ่อ}`, `ทั่วไป`, `บัญชี`, `.st-pondpick` shown only when `layout === 'narrow' && ponds.length > 1`, logout confirm `Dialog`, pond picker `Sheet`, `BoardVersionFoot`).

- [ ] **Step 4: Refactor `SettingsShell.tsx` (remove `SettingsLayout`/`SettingsNav`, wire `SettingsPane` `split` + `crumbs` + `rememberPond` effect)**

- On `layout === 'phone'`: return `<Outlet />`.
- On index (`pathname === '/settings'`): return `<Outlet />` directly (so `SettingsScreen` renders the Hub Grid `PageFrame` cleanly without double `ShellFrame`!).
- On sub-routes:
  - Derive `routeKey` from `pathname` (`safe`, `pump`, `wash`, `guard`, `wifi`, `people`, `contact`, `phone`, `display`, `password`).
  - Look up `meta = CUST_SETTINGS_META[routeKey]`.
  - Compute `liveValue` from `usePondSettingsSummary` (for pond routes) or `user?.phone` / `THEME/SIZE` (for global routes).
  - Run `useEffect(() => { if (deviceId && ponds.some((p) => p.id === deviceId)) rememberPond(deviceId) }, [deviceId, ponds])` (Q5=A!).
  - Show `.st-pondpick` in `SettingsPane` `config.actions` **only** when `layout === 'narrow' && deviceId && ponds.length > 1` (Q9=A!). On select, call `navigate(pathname.replace(\`/settings/${deviceId}\`, \`/settings/${p.id}\`))` without calling `rememberPond` early!
  - Wrap `<Outlet />` inside `<ShellFrame title={meta?.title ?? 'ตั้งค่า'} crumbs={[{ text: 'ตั้งค่า', onClick: () => navigate('/settings') }, { text: meta?.title ?? 'ตั้งค่า' }]}><SettingsPane config={...}><div key={pathname} className="rm-fade"><Outlet /></div></SettingsPane></ShellFrame>`.

- [ ] **Step 5: Update `SafeRangeScreen.tsx` (2-col `.st-safe-pair` + `h2` on non-phone)**

In `SafeRangeBody`:
- Line 116: `const Heading = 'h2'` (uses `h2` on both phone and desktop split mode — prevents skipping heading levels from `h1` → `h3`!).
- Lines 178–218: wrap the `อุณหภูมิน้ำ` and `ค่า pH` `<section className="st-box">` elements in `<div className="st-safe-pair">...</div>`.

- [ ] **Step 6: Run tests to verify pass**

Run inside `frontend-app/`: `npx vitest run src/screens/settings/settingsHub.test.tsx src/screens/settings/safeRange.test.tsx`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add frontend-app/src/screens/settings/SettingsScreen.tsx frontend-app/src/screens/settings/SettingsShell.tsx frontend-app/src/screens/settings/SafeRangeScreen.tsx frontend-app/src/screens/settings/settingsHub.test.tsx
git commit -m "feat(settings): replace desktop nested sidebar with hub grid and split-edit"
```

---

### Task 5: Context-Aware `SideNav` Pond Switching & Highlight (`customerChrome.tsx`)

**Files:**
- Modify: `frontend-app/src/app/shells/customerChrome.tsx`
- Test: `frontend-app/src/screens/settings/settingsHub.test.tsx`

**Interfaces:**
- Consumes: `NON_POND_SETTINGS` from `@/screens/settings/settingsMeta`, `askedPond` from `@/pond/useCurrentPond`, `useLocation`, `useMatch`, `useNavigate`
- Produces:
  - `useCurrentPondId()` matches `/pond/:pondId/*`, `/settings/:deviceId/*` (excluding `NON_POND_SETTINGS`), and falls back to `askedPond(location.state) ?? lastPond()`
  - `open(id)` behavior:
    - On `/settings` (Hub): `rememberPond(id)` + `navigate('/settings', { state: { pondId: id } })`
    - On `/settings/:deviceId/*` (not in `NON_POND_SETTINGS`): `navigate(pathname.replace(/^\/settings\/[^/]+/, \`/settings/${id}\`))` (NO early `rememberPond` — Q5=A!)
    - Anywhere else (including `/settings/contact`, `phone`, `display`, `password` — Q8=B): `rememberPond(id)` + `navigate(\`/pond/${id}\`)`

- [ ] **Step 1: Add failing tests in `frontend-app/src/screens/settings/settingsHub.test.tsx`**

```tsx
  test('SideNav pond clicks are context-aware on settings hub, pond sub-pages, and global pages', async () => {
    const tb = makeTb({
      ponds: [
        { id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' },
        { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' },
      ],
      snapshots: {
        d1: makeSnapshot({ server: { active: true }, client: { wifi: { ssid: 'Home-Net' } } }, Date.now()),
        d2: makeSnapshot({ server: { active: true }, client: { wifi: { ssid: 'Pond2-Net' } } }, Date.now()),
      },
    })
    const u = userEvent.setup()
    const { router } = renderApp(tb, '/settings', { layout: 'desk', notify: makeNotify() })

    // On Hub: switches pond inside Hub
    await screen.findByRole('region', { name: 'บ่อ · บ่อหน้าบ้าน' })
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    await u.click(within(nav).getByRole('button', { name: /บ่อหลังบ้าน/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
    expect(await screen.findByRole('region', { name: 'บ่อ · บ่อหลังบ้าน' })).toBeInTheDocument()

    // On pond sub-page: switches :deviceId in place
    await u.click(screen.getByRole('button', { name: /ตั้งเวลาล้างกรอง/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/d2/wash'))
    await u.click(within(screen.getByRole('navigation', { name: 'เมนู' })).getByRole('button', { name: /บ่อหน้าบ้าน/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/d1/wash'))

    // On non-pond global page: navigates to /pond/:id (Q8=B)
    await u.click(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' }))
    await u.click(await screen.findByRole('button', { name: /หน้าตาแอป/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/display'))
    await u.click(within(screen.getByRole('navigation', { name: 'เมนู' })).getByRole('button', { name: /บ่อหลังบ้าน/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d2'))
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run inside `frontend-app/`: `npx vitest run src/screens/settings/settingsHub.test.tsx -t "context-aware"`
Expected: FAIL (clicking pond on `/settings` jumps to `/pond/d2`).

- [ ] **Step 3: Implement context-aware pond switching in `frontend-app/src/app/shells/customerChrome.tsx`**

```ts
import { Link, useLocation, useMatch, useNavigate } from 'react-router'
import { askedPond } from '@/pond/useCurrentPond'
import { NON_POND_SETTINGS } from '@/screens/settings/settingsMeta'

function settingsPondIdOf(pathname: string): string | null {
  const m = pathname.match(/^\/settings\/([^/]+)(?:\/|$)/)
  if (!m || NON_POND_SETTINGS.has(m[1])) return null
  return m[1]
}

function useCurrentPondId(): string | null {
  const pondMatch = useMatch('/pond/:pondId/*')?.params.pondId
  const { pathname, state } = useLocation()
  return pondMatch ?? settingsPondIdOf(pathname) ?? askedPond(state) ?? lastPond()
}
```

Inside `useCustomerChrome()`:
```ts
  const { pathname } = useLocation()
  const open = (id: string) => {
    if (pathname === '/settings' || pathname === '/settings/') {
      rememberPond(id)
      navigate('/settings', { state: { pondId: id } })
      return
    }
    if (settingsPondIdOf(pathname)) {
      navigate(pathname.replace(/^\/settings\/[^/]+/, `/settings/${id}`))
      return
    }
    rememberPond(id)
    navigate(`/pond/${id}`)
  }
```

- [ ] **Step 4: Run tests to verify pass**

Run inside `frontend-app/`: `npx vitest run src/screens/settings/settingsHub.test.tsx src/arch.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/app/shells/customerChrome.tsx frontend-app/src/screens/settings/settingsHub.test.tsx
git commit -m "feat(nav): make SideNav pond switching context-aware in settings"
```

---

### Task 6: Refactor Shop Desktop Settings (`ShopSettingsScreen.tsx`)

**Files:**
- Modify: `frontend-app/src/screens/shop/ShopSettingsScreen.tsx`
- Modify: `frontend-app/src/screens/shop/shopSettings.test.tsx`

**Interfaces:**
- Consumes: `SettingsHubSection`, `SettingsHubCard` from `@/ui/SettingsLayout`, `SettingsPane` (`mode: 'full' | 'split'`) from `@/app/frames`, `PageFrame`, `ShellFrame`
- Produces:
  - `/shop/settings` index on `narrow`/`desk`: 3-group Shop Hub Grid (`งานของร้าน`, `แอป`, `บัญชี`) using `SettingsHubCard`, preserving `ARCHIVED_FEATURES.shopStaff`, `ownerGate`, outdated firmware `<Badge level="warn">`, and logout confirm `Dialog`
  - `/shop/settings/firmware`: `SettingsPane` `mode: 'full'` (Q4=A, Q11=A)
  - `/shop/settings/{info,notify,display,password}`: `SettingsPane` `mode: 'split'`

- [ ] **Step 1: Update failing desktop test in `frontend-app/src/screens/shop/shopSettings.test.tsx`**

Replace the test checking `navigation "หมวดตั้งค่า"` with:

```tsx
  test('owner on desktop settings hub sees 3 card groups with only the two shop work entries and no lock notes', async () => {
    const u = userEvent.setup()
    const r = renderApp(setup(), '/shop/settings', { layout: 'desk' })

    expect(await screen.findByRole('heading', { level: 1, name: 'ร้าน' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'หมวดตั้งค่า' })).toBeNull()
    const work = screen.getByRole('region', { name: 'งานของร้าน' })
    expect(within(work).getByRole('button', { name: /อัปเดตบอร์ด/ })).toBeInTheDocument()
    expect(within(work).getByRole('button', { name: /ข้อมูลร้าน/ })).toBeInTheDocument()
    expect(within(work).queryByRole('button', { name: /ช่างในร้าน/ })).toBeNull()
    expect(within(work).queryByRole('button', { name: /ใครทำอะไรได้บ้าง/ })).toBeNull()
    expect(screen.queryByText(/กุญแจ/)).toBeNull()
    expect(screen.queryByText(/เฉพาะเจ้าของร้าน/)).toBeNull()

    await u.click(within(work).getByRole('button', { name: /อัปเดตบอร์ด/ }))
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings/firmware'))
    expect(document.querySelector('.set-full')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'กลับไปหน้าร้าน' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'กลับไปหน้าร้าน' }))
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings'))

    await u.click(screen.getByRole('button', { name: /ข้อมูลร้าน/ }))
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings/info'))
    expect(document.querySelector('.set-split')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'กลับไปหน้าร้าน' })).toBeInTheDocument()
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run inside `frontend-app/`: `npx vitest run src/screens/shop/shopSettings.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Refactor `ShopSettingsScreen.tsx`**

- Remove `SettingsLayout` / `SettingsNav` usage.
- In `ShopSettingsScreen`:
  - If `phone` or `pathname === '/shop/settings'` or `pathname === '/shop/settings/'`, return `<Outlet />`.
  - Define `SHOP_META` map (`firmware`, `info`, `notify`, `display`, `password`, plus archived `techs`/`roles`) with `icon`, `tone`, `title`, `description`, and `mode: 'full'` only for `firmware`.
  - Wrap `<Outlet />` inside `<ShellFrame title={meta.title} bell={bell} crumbs={[{ text: 'ร้าน', onClick: () => navigate('/shop/settings') }, { text: meta.title }]}>{popover}<SettingsPane config={{ mode: meta.mode, backTo: '/shop/settings', backLabel: 'กลับไปหน้าร้าน', icon: meta.icon, tone: meta.tone, description: meta.description }}><div key={pathname} className="rm-fade"><Outlet /></div></SettingsPane></ShellFrame>`.
- In `ShopSettingsIndex`:
  - When `layout !== 'phone'`: render `<PageFrame title="ร้าน" description={...} bell={bell}>{popover}<div className="set-wrap"><div className="set-hub">...3 SettingsHubSection (cols={2})...</div><p className="st-ver">...</p></div><Dialog ...confirmLogout /></PageFrame>`.
  - Phone layout stays 100% unchanged.

- [ ] **Step 4: Run tests to verify pass**

Run inside `frontend-app/`: `npx vitest run src/screens/shop/shopSettings.test.tsx src/screens/shop/shell.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/src/screens/shop/ShopSettingsScreen.tsx frontend-app/src/screens/shop/shopSettings.test.tsx
git commit -m "feat(shop): replace desktop nested sidebar with hub grid and split/full edit"
```

---

### Task 7: Update E2E Specs, Living Docs, and Run Fast Gate

**Files:**
- Modify: `frontend-app/e2e/settings.spec.ts` (S10)
- Modify: `frontend-app/e2e/shop.spec.ts` (around line 297)
- Modify: `docs/frontend/history.md`
- Modify: `docs/frontend/map.md`

- [ ] **Step 1: Update `S10` in `frontend-app/e2e/settings.spec.ts`**

```ts
test('S10 desktop 1440x900 Hub Grid opens split pages and switches ponds via SideNav', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await signInAny(page, accounts.customer)
  await page.goto('/settings')
  await expect(page.getByRole('region', { name: 'บ่อ · บ่อหน้าบ้าน' })).toBeVisible()
  await expect(page.locator('.st-pondpick')).toHaveCount(0)

  await page.getByRole('button', { name: /ตั้งเวลาล้างกรอง/ }).click()
  await expect(page).toHaveURL(/\/settings\/pond-a\/wash$/)
  await expect(page.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'รอบล้างกรอง' })).toBeVisible()

  await page.getByRole('navigation', { name: 'เมนู' }).getByRole('button', { name: /บ่อหลังบ้าน/ }).click()
  await expect(page).toHaveURL(/\/settings\/pond-b\/wash$/)
})
```

- [ ] **Step 2: Update line ~297 in `frontend-app/e2e/shop.spec.ts`**

Replace:
```ts
  await page.getByRole('navigation', { name: 'หมวดตั้งค่า' }).getByRole('button', { name: /ช่องทางติดต่อ/ }).click()
```
with:
```ts
  await page.getByRole('region', { name: 'ทั่วไป' }).getByRole('button', { name: /ช่องทางติดต่อ/ }).click()
```

- [ ] **Step 3: Update Living Docs (`docs/frontend/history.md` and `docs/frontend/map.md`)**

- In `docs/frontend/history.md`, prepend `[2026-12-22] UI/Layout · เปลี่ยนหน้าตั้งค่าบนคอม (ลูกค้า & ร้าน) จาก SettingsNav ซ้อนเป็น Hub Grid + Focused 2-Column Edit (Option B)` linking to the spec and summarizing Q1–Q11.
- In `docs/frontend/map.md`, add `settingsMeta.ts` to the `src/screens/settings/` row and note the Hub Grid + `SettingsSplit` desktop structure.

- [ ] **Step 4: Run Full Fast Gate (`frontend-app/`)**

Run sequentially inside `frontend-app/`:
1. `npm run typecheck`
2. `npm run lint`
3. `npm run guard`
4. `npx vitest run src/ui/shell.test.tsx src/app/frames.test.tsx src/screens/settings/settingsHub.test.tsx src/screens/settings/safeRange.test.tsx src/screens/shop/shopSettings.test.tsx src/screens/shop/shell.test.tsx`
5. `npm run build`
6. `npm run size`

Expected: All pass with 0 errors, bundle size `< 250 KB` gzip.

- [ ] **Step 5: Commit**

```bash
git add frontend-app/e2e/settings.spec.ts frontend-app/e2e/shop.spec.ts docs/frontend/history.md docs/frontend/map.md
git commit -m "test(settings): update E2E for desktop hub grid and record ADR"
```

*(Note: After Fast Gate passes, offer slow checks cleanly to the user: targeted Playwright `npx playwright test e2e/settings.spec.ts e2e/shop.spec.ts`, Full Vitest, and OpenDesign Look Check `1440×900` / `768×1024` / `390×844` light & dark.)*

---

## Self-Review Check

- **Spec coverage:**
  - Remove nested `SettingsNav` on both `/settings` and `/shop/settings` → Tasks 4 & 6.
  - Keep `SettingsLayout`, `SettingsNav`, `SettingsCard` for `SettingsFrame` & existing tests → Task 1.
  - Shared `settingsMeta.ts` & `usePondSettingsSummary` → Task 3.
  - Q1=A (`@container` responsive thresholds) → Tasks 1 & 4.
  - Q2=A, Q5=A, Q8=B (`SideNav` context-aware switching + `rememberPond` after commit) → Tasks 4 & 5.
  - Q3=A (`backTo` override for `/start` & `/shop/add`) → Task 2.
  - Q4=A, Q11=A (`FirmwareScreen` full mode) → Tasks 2 & 6.
  - Q6=A (`ออกจากระบบ` card in `บัญชี`) → Tasks 4 & 6.
  - Q7=A (baseline HTML boards untouched) → Global Constraints.
  - Q9=A (`.st-pondpick` hidden on `desk`, shown on `narrow`) → Task 4.
  - Q10=A (`hideHeading` keeps `aria-label` in split mode) → Tasks 1 & 2.
- **Placeholder scan:** No TBD/TODO, concrete code and exact test assertions provided throughout.
- **Type consistency:** `SettingsPaneConfig`, `SettingsHubSection`, `SettingsHubCard`, `SettingsBackBar`, `SettingsSplit`, `CUST_SETTINGS_META`, `NON_POND_SETTINGS`, `CUST_BACK_LABELS`, `usePondSettingsSummary` match identically across Tasks 1–6.
