# Drum filter Branding & Logo Replacement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace all user-facing `FishPump` / `fishpump` branding, browser `<title>`, favicons, PWA metadata, login wordmark, and Telegram/onboarding brand copy with the official **Magic drum Filter** logo and **`Drum filter`** title, supporting automatic light/dark lettering contrast.

**Architecture:** Generate light (`brand-light.png`) and dark (`brand-dark.png`) logo assets plus square white-backed favicon (`icon.svg` with inline base64 PNG) and PWA PNGs (`icon-192.png`, `icon-512.png`) from the source logo PNG. Switch sidebar light/dark logo variants purely via CSS `.f[data-theme="dark"]` in `shell.css` so `src/ui/` stays presentation-only with zero data imports or color literals (`arch.test.ts` compliant), and render the white-lettered logo on the dark Koi/Gold login screen.

**Tech Stack:** React 19, TypeScript, Vite + `vite-plugin-pwa`, Vitest, Testing Library, `vitest-axe`, CSS `.f`/`.lg`, Python Pillow (`PIL`) for deterministic PNG asset generation.

## Global Constraints

- Stay on active branch (`feature/frontend-app-3a`); never create worktrees, push, merge, or stage forbidden files (`frontend-app/e2e/zz-shots.spec.ts`, `frontend-app/dist/`, `firmware/.vscode/settings.json`, `design/`).
- Edit only under `frontend-app/` and `docs/`; never touch `firmware/`, `thingsboard/`, or `notify/`.
- Keep `src/ui/` free of data-layer imports and keep `src/ui/` + `src/screens/` free of `#hex`/`rgb()`/`rgba()`/`hsl()` literals and un-allowlisted `<svg>` elements (`src/arch.test.ts`).
- Keep internal ThingsBoard/firmware identifiers untouched (`'fishpump'` device type/profile, `fishpump_role`, `settings.fishpump`, `fishpump-*` device names).
- Static browser `<title>Drum filter</title>` across all routes; mobile `<AppBar>` (`< 768 px`) remains unchanged; tagline `'ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่'` remains unchanged.

---

### Task 1: Generate Brand & App Icon Assets (`public/icons/`)

**Files:**
- Create/Overwrite: `frontend-app/public/icons/brand-light.png`
- Create/Overwrite: `frontend-app/public/icons/brand-dark.png`
- Overwrite: `frontend-app/public/icons/icon.svg`
- Overwrite: `frontend-app/public/icons/icon-192.png`
- Overwrite: `frontend-app/public/icons/icon-512.png`

**Interfaces:**
- Produces static public URLs consumed by `index.html`, `src/pwa.ts`, `src/ui/SideNav.tsx`, and `src/screens/login/fields.tsx`:
  - `/icons/brand-light.png` (`256×198` RGBA PNG, transparent background, black text)
  - `/icons/brand-dark.png` (`256×198` RGBA PNG, transparent background, white text)
  - `/icons/icon.svg` (`256×256` SVG with white rounded square `#FFFFFF` and embedded base64 `brand-light.png`)
  - `/icons/icon-192.png` (`192×192` RGB/RGBA PNG on `#FFFFFF` with ~15% safe padding)
  - `/icons/icon-512.png` (`512×512` RGB/RGBA PNG on `#FFFFFF` with ~15% safe padding)

- [ ] **Step 1: Generate the 5 icon/logo files from the source logo PNG via Python Pillow**

Run from workspace root (`c:\Users\Copter\OneDrive\Desktop\fishpump-online`):

```powershell
python -c "
import base64, io
from PIL import Image

src_path = 'C:/Users/Copter/.gemini/antigravity/brain/c87d8f38-66a5-487c-9ada-74e44b95d2a8/.user_uploaded/media_1797597049303_32f85707.png'
out_dir = 'frontend-app/public/icons'

light = Image.open(src_path).convert('RGBA')
light.save(f'{out_dir}/brand-light.png', 'PNG', optimize=True)

# Recolor only neutral dark lettering pixels to white while preserving alpha & yellow/red hues
dark = light.copy()
pixels = dark.load()
w, h = dark.size
for y in range(h):
    for x in range(w):
        r, g, b, a = pixels[x, y]
        if a > 0:
            chroma = max(r, g, b) - min(r, g, b)
            if chroma <= 45 and max(r, g, b) < 160:
                pixels[x, y] = (255, 255, 255, a)
dark.save(f'{out_dir}/brand-dark.png', 'PNG', optimize=True)

def make_square_icon(size: int, pad_ratio: float = 0.14) -> Image.Image:
    canvas = Image.new('RGBA', (size, size), (255, 255, 255, 255))
    inner = int(round(size * (1 - 2 * pad_ratio)))
    scale = min(inner / w, inner / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = light.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas.paste(resized, ((size - nw) // 2, (size - nh) // 2), resized)
    return canvas.convert('RGB')

make_square_icon(192, 0.14).save(f'{out_dir}/icon-192.png', 'PNG', optimize=True)
make_square_icon(512, 0.14).save(f'{out_dir}/icon-512.png', 'PNG', optimize=True)

buf = io.BytesIO()
light.save(buf, 'PNG', optimize=True)
b64 = base64.b64encode(buf.getvalue()).decode('ascii')
# White rounded square badge with centered 256x198 logo (y=39, width=216, height=167 -> centered padding)
svg = (
    '<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\">'
    '<rect width=\"256\" height=\"256\" rx=\"48\" fill=\"#FFFFFF\"/>'
    f'<image href=\"data:image/png;base64,{b64}\" x=\"20\" y=\"44\" width=\"216\" height=\"168\" preserveAspectRatio=\"xMidYMid meet\"/>'
    '</svg>\n'
)
with open(f'{out_dir}/icon.svg', 'w', encoding='utf-8') as f:
    f.write(svg)
print('Generated brand assets successfully')
"
```

- [ ] **Step 2: Verify generated image dimensions and inspect visuals**

Run:
```powershell
python -c "
from PIL import Image
for name in ['brand-light.png', 'brand-dark.png', 'icon-192.png', 'icon-512.png']:
    im = Image.open(f'frontend-app/public/icons/{name}')
    print(name, im.size, im.mode)
"
```
Expected:
- `brand-light.png (256, 198) RGBA`
- `brand-dark.png (256, 198) RGBA`
- `icon-192.png (192, 192) RGB`
- `icon-512.png (512, 512) RGB`

Also open `frontend-app/public/icons/brand-dark.png` and `frontend-app/public/icons/icon-192.png` with `read_file` to visually verify clean white lettering (no dark halos or recolored fish/star) and clean centered padding.

- [ ] **Step 3: Commit assets**

```powershell
git add frontend-app/public/icons/brand-light.png frontend-app/public/icons/brand-dark.png frontend-app/public/icons/icon.svg frontend-app/public/icons/icon-192.png frontend-app/public/icons/icon-512.png
git commit -m "feat(frontend): add Magic drum Filter brand and app icon assets"
```

---

### Task 2: Update Browser `<title>`, Favicon Links, and PWA Manifest

**Files:**
- Modify: `frontend-app/index.html:1-18`
- Modify: `frontend-app/src/pwa.ts:1-29`

**Interfaces:**
- Consumes `/icons/icon.svg`, `/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/brand-light.png`, `/icons/brand-dark.png` from Task 1.

- [ ] **Step 1: Update `frontend-app/index.html`**

Replace lines 5, 8, and 12 in `frontend-app/index.html`:
```html
    <link rel="icon" type="image/svg+xml" href="/icons/icon.svg" />
    <link rel="apple-touch-icon" href="/icons/icon-192.png" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="text-scale" content="scale" />
    <meta name="theme-color" content="#FFFFFF" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@400;500;600;700&family=Noto+Serif+Thai:wght@500&family=IBM+Plex+Sans+Thai:wght@400;500;600&family=Prompt:wght@300;400;500;600&display=swap" rel="stylesheet" />
    <title>Drum filter</title>
```

- [ ] **Step 2: Update `frontend-app/src/pwa.ts`**

Update `pwaOptions` in `frontend-app/src/pwa.ts`:
```ts
  includeAssets: ['koi.jpg', 'icons/icon.svg', 'icons/icon-192.png', 'icons/brand-light.png', 'icons/brand-dark.png'],
  manifest: {
    name: 'Drum filter',
    short_name: 'Drum filter',
    description: 'ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่',
    lang: 'th',
    display: 'standalone',
    start_url: '/',
    background_color: '#FFFFFF',
    theme_color: '#FFFFFF',
```

- [ ] **Step 3: Verify build & PWA manifest generation**

Run from `frontend-app/`:
```powershell
npm run build
```
Expected: Build succeeds and `dist/manifest.webmanifest` contains `"name":"Drum filter"`, `"short_name":"Drum filter"`, `"theme_color":"#FFFFFF"`, `"background_color":"#FFFFFF"`. Verify with:
```powershell
Get-Content dist/manifest.webmanifest
```

- [ ] **Step 4: Commit `index.html` and `pwa.ts`**

```powershell
git add frontend-app/index.html frontend-app/src/pwa.ts
git commit -m "feat(frontend): update title, apple-touch-icon, and PWA manifest to Drum filter"
```

---

### Task 3: Sidebar & Narrow Rail Brand Logo (`SideNav`, `AppShell`, `shell.css`, `devUi`)

**Files:**
- Modify: `frontend-app/src/ui/shell.test.tsx:87-115`
- Modify: `frontend-app/src/ui/SideNav.tsx:44-51`
- Modify: `frontend-app/src/styles/f/shell.css:216-237,322`
- Modify: `frontend-app/src/app/shells/AppShell.tsx:132`
- Modify: `frontend-app/src/app/devUi.sections.tsx:1058`

**Interfaces:**
- `SideNav` continues to take `brand: string` and renders `<Brand name={brand} />`.
- `SideRail` continues to render `<Brand />` (omits `name`).
- `Brand` renders `.logo` with `img.logo-img.logo-light` (`/icons/brand-light.png`) and `img.logo-img.logo-dark` (`/icons/brand-dark.png`).

- [ ] **Step 1: Update `frontend-app/src/ui/shell.test.tsx` (failing test first)**

In `frontend-app/src/ui/shell.test.tsx`, update `SideNav` test to use `brand="Drum filter"` and assert both the `"Drum filter"` text and the two theme logo `<img>` elements exist (`alt=""` decorative, hidden from a11y tree, while `axe(container)` passes):
```tsx
        <SideNav
          brand="Drum filter"
          sections={[
            { items: [
              { icon: 'pond', text: 'ภาพรวม', current: true, onClick },
              { icon: 'bell', text: 'แจ้งเตือน', count: 3, onClick },
            ] },
            { title: 'บ่อของฉัน', count: 1, items: [{ icon: 'bad', text: 'บ่อหลังบ้าน', detail: 'น้ำร้อน 31.2°', tone: 'bad', onClick }] },
          ]}
          footer={<button>บัญชี</button>}
        />
```
And add assertions after line 105:
```tsx
    expect(screen.getByText('Drum filter')).toBeInTheDocument()
    expect(container.querySelector('.logo-img.logo-light')).toHaveAttribute('src', '/icons/brand-light.png')
    expect(container.querySelector('.logo-img.logo-dark')).toHaveAttribute('src', '/icons/brand-dark.png')
```

- [ ] **Step 2: Run test to verify it fails**

Run from `frontend-app/`:
```powershell
npx vitest run src/ui/shell.test.tsx -t "SideNav has a named navigation"
```
Expected: FAIL (`Unable to find an element with the text: Drum filter` and `.logo-img.logo-light` is null).

- [ ] **Step 3: Update `SideNav.tsx`, `shell.css`, `AppShell.tsx`, and `devUi.sections.tsx`**

In `frontend-app/src/ui/SideNav.tsx` lines 44-51:
```tsx
function Brand({ name }: { name?: string }) {
  return (
    <div className="logo">
      <img className="logo-img logo-light" src="/icons/brand-light.png" alt="" aria-hidden="true" />
      <img className="logo-img logo-dark" src="/icons/brand-dark.png" alt="" aria-hidden="true" />
      {name}
    </div>
  )
}
```

In `frontend-app/src/styles/f/shell.css` lines 216-237:
```css
.f .logo {
  display: flex;
  align-items: center;
  gap: .625rem;
  min-height: 2.5rem;
  padding: 0 .5rem;
  font-size: var(--fs-title-s);
  font-weight: 600;
  letter-spacing: -.01em;
}
.f .logo-img {
  display: block;
  flex: none;
  height: 2.375rem;
  width: auto;
  object-fit: contain;
}
.f .logo-dark { display: none; }
.f[data-theme="dark"] .logo-light { display: none; }
.f[data-theme="dark"] .logo-dark { display: block; }
```
And update line 322 in `frontend-app/src/styles/f/shell.css`:
```css
.f .rail .logo { padding: 0; margin-bottom: .625rem; justify-content: center; }
.f .rail .logo-img { height: 2.25rem; }
```

In `frontend-app/src/app/shells/AppShell.tsx` line 132:
```tsx
          {layout === 'desk' ? (
            <SideNav brand="Drum filter" header={navHeader} sections={[{ title: 'เมนู', items }, ...(navSections ?? [])]} footer={navFooter} />
          ) : (
```

In `frontend-app/src/app/devUi.sections.tsx` line 1058:
```tsx
          <SideNav
            brand="Drum filter"
```

- [ ] **Step 4: Run `shell.test.tsx` and `arch.test.ts` to verify pass**

Run from `frontend-app/`:
```powershell
npx vitest run src/ui/shell.test.tsx src/arch.test.ts
```
Expected: PASS (all tests in `shell.test.tsx` and `arch.test.ts`).

- [ ] **Step 5: Commit Task 3**

```powershell
git add frontend-app/src/ui/SideNav.tsx frontend-app/src/styles/f/shell.css frontend-app/src/app/shells/AppShell.tsx frontend-app/src/app/devUi.sections.tsx frontend-app/src/ui/shell.test.tsx
git commit -m "feat(frontend): show Magic drum Filter logo and Drum filter brand in SideNav"
```

---

### Task 4: Login & Set Password Brand Logo (`fields.tsx`, `login.css`, and tests)

**Files:**
- Modify: `frontend-app/src/screens/login/fields.test.tsx:1-26`
- Modify: `frontend-app/src/screens/login/login.test.tsx:37-42`
- Modify: `frontend-app/src/settings/useDisplay.test.tsx:169-175`
- Modify: `frontend-app/src/styles/css.test.ts:5-8`
- Modify: `frontend-app/src/screens/login/fields.tsx:38-59`
- Modify: `frontend-app/src/styles/login.css:126-142`

**Interfaces:**
- `Brand({ small, animate }: { small: boolean; animate: boolean })` in `src/screens/login/fields.tsx` (consumed by `LoginScreen.tsx` and `SetPasswordScreen.tsx`).
- Renders `<h1 className={rise ? 'mark rise' : 'mark'}><img className="mark-img" src="/icons/brand-dark.png" alt="Magic drum Filter" /></h1>`.

- [ ] **Step 1: Update tests to define the new Login brand contract (failing tests first)**

In `frontend-app/src/screens/login/fields.test.tsx`:
```tsx
import { StrictMode } from 'react'
import { render, screen } from '@testing-library/react'

// the "first open only" flag lives in the module, so each test gets a fresh copy of it
async function freshBrand() {
  vi.resetModules()
  return (await import('./fields')).Brand
}

describe('Brand wordmark', () => {
  it('the logo rises on the first open, also under StrictMode', async () => {
    const Brand = await freshBrand()
    const { container } = render(<StrictMode><Brand small={false} animate /></StrictMode>)
    expect(screen.getByRole('heading', { level: 1, name: 'Magic drum Filter' })).toBeInTheDocument()
    expect(container.querySelector('.mark-img')).toHaveAttribute('src', '/icons/brand-dark.png')
    expect(container.querySelector('.mark')).toHaveClass('rise')
  })

  it('a later mount does not rise again', async () => {
    const Brand = await freshBrand()
    render(<StrictMode><Brand small={false} animate /></StrictMode>).unmount()
    const { container } = render(<StrictMode><Brand small={false} animate /></StrictMode>)
    expect(container.querySelector('.mark')).not.toHaveClass('rise')
  })
})
```

In `frontend-app/src/screens/login/login.test.tsx` line 39:
```tsx
  expect(screen.getByRole('heading', { name: 'Magic drum Filter' })).toBeInTheDocument()
```

In `frontend-app/src/settings/useDisplay.test.tsx` line 172:
```tsx
  await screen.findByRole('heading', { name: 'Magic drum Filter' })
```

In `frontend-app/src/styles/css.test.ts` lines 5-8:
```ts
test('the login logo always fits the screen width', () => {
  expect(loginCss).toMatch(/\.lg \.mark-img\s*\{[^}]*width:\s*min\(14rem,\s*[\d.]+vw\)/)
  expect(loginCss).toMatch(/\.lg \.brand\.sm \.mark-img\s*\{[^}]*width:\s*min\(10\.5rem,\s*[\d.]+vw\)/)
})
```

- [ ] **Step 2: Run affected tests to verify they fail**

Run from `frontend-app/`:
```powershell
npx vitest run src/screens/login/fields.test.tsx src/screens/login/login.test.tsx src/styles/css.test.ts src/settings/useDisplay.test.tsx -t "Brand wordmark|ก1 shows|the login|login page keeps"
```
Expected: FAIL against current `'fishpump'` markup and `.lg .mark` font-size rules.

- [ ] **Step 3: Implement `fields.tsx` and `login.css`**

In `frontend-app/src/screens/login/fields.tsx` lines 38-59:
```tsx
/** The brand block; the logo rises only the first time the app opens. */
let brandShown = false
export function Brand({ small, animate }: { small: boolean; animate: boolean }) {
  // decided once per mount; the flag is set in an effect, because StrictMode renders twice
  const [rise] = useState(() => animate && !brandShown)
  useEffect(() => {
    if (rise) brandShown = true
  }, [rise])
  return (
    <div className={small ? 'brand sm' : 'brand'}>
      <h1 className={rise ? 'mark rise' : 'mark'}>
        <img className="mark-img" src="/icons/brand-dark.png" alt="Magic drum Filter" />
      </h1>
      <p>ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่</p>
      <span className="rule" />
    </div>
  )
}
```

In `frontend-app/src/styles/login.css` lines 126-142:
```css
.lg .mark {
  margin: 0;
  line-height: 1;
}

.lg .mark-img {
  display: block;
  width: min(14rem, 56vw);
  height: auto;
  filter: drop-shadow(0 2px 10px rgba(4,16,14,.85));
}

.lg .brand.sm .mark-img {
  width: min(10.5rem, 42vw);
}

.lg .mark.rise {
  animation: rise 1s cubic-bezier(.2, .8, .2, 1) both;
}
```

- [ ] **Step 4: Run tests to verify pass**

Run from `frontend-app/`:
```powershell
npx vitest run src/screens/login/fields.test.tsx src/screens/login/login.test.tsx src/styles/css.test.ts src/settings/useDisplay.test.tsx src/arch.test.ts
```
Expected: PASS (all assertions including `vitest-axe` on login screen).

- [ ] **Step 5: Commit Task 4**

```powershell
git add frontend-app/src/screens/login/fields.tsx frontend-app/src/styles/login.css frontend-app/src/screens/login/fields.test.tsx frontend-app/src/screens/login/login.test.tsx frontend-app/src/styles/css.test.ts frontend-app/src/settings/useDisplay.test.tsx
git commit -m "feat(frontend): display white Magic drum Filter logo on login and password screens"
```

---

### Task 5: Telegram/Onboarding Copy, Living Docs, and Full Fast Gate

**Files:**
- Modify: `frontend-app/src/screens/start/start.test.tsx:81`
- Modify: `frontend-app/src/screens/alerts/TelegramLinkScreen.tsx:68,96`
- Modify: `frontend-app/src/screens/shop/ShopAlertsScreen.tsx:616,647`
- Modify: `frontend-app/src/screens/start/StartScreen.tsx:200,252,257`
- Modify: `docs/frontend/history.md:10-15`

- [ ] **Step 1: Update `start.test.tsx` (failing test first)**

In `frontend-app/src/screens/start/start.test.tsx` line 81:
```tsx
      expect(await screen.findByText(phrase('เปิดแชตกับบอทแจ้งเตือน แล้วกด Start อีกรอบ หรือเช็กว่าไม่ได้ปิดเสียงแชต'))).toBeInTheDocument()
```

- [ ] **Step 2: Run `start.test.tsx` to verify failure**

Run from `frontend-app/`:
```powershell
npx vitest run src/screens/start/start.test.tsx
```
Expected: FAIL (`เปิดแชตกับบอทแจ้งเตือน...` not found while old `FishPump` text is still present).

- [ ] **Step 3: Update Telegram and Onboarding brand copy**

In `frontend-app/src/screens/alerts/TelegramLinkScreen.tsx`:
- Line 68: `<p><Phrases text="เปิดแชทบอทแจ้งเตือน แล้วกด Start จากนั้นกลับมาดูหน้านี้" /></p>`
- Line 96: `<span>กด <b>Start</b> ในแชทกับบอทแจ้งเตือน</span>`

In `frontend-app/src/screens/shop/ShopAlertsScreen.tsx`:
- Line 616: `<p><Phrases text="เปิดแชทบอทแจ้งเตือน แล้วกด Start จากนั้นกลับมาดูหน้านี้" /></p>`
- Line 647: `<span>กด <b>Start</b> ในแชทกับบอทแจ้งเตือน</span>`

In `frontend-app/src/screens/start/StartScreen.tsx`:
- Line 200: `กด <b>Start</b> ในแชทกับบอทแจ้งเตือน`
- Line 252: `<strong>Drum filter · ข้อความทดสอบ</strong>`
- Line 257: `<Note level="info">เปิดแชตกับบอทแจ้งเตือน แล้วกด Start อีกรอบ หรือเช็กว่าไม่ได้ปิดเสียงแชต</Note>`

- [ ] **Step 4: Update `docs/frontend/history.md` to record the approved brand override**

Add a dated entry at the top of the decision list in `docs/frontend/history.md`:
```markdown
- **[2026-12-18] Branding · เปลี่ยนโลโก้เป็น Magic drum Filter และชื่อแบรนด์เป็น `Drum filter`:** แทนที่ไอคอนหยดน้ำ/ชื่อ `FishPump` ในหน้าผู้ใช้ด้วยโลโก้ธุรกิจ `Magic drum Filter` (`public/icons/brand-light.png` ตัวอักษรดำ และ `brand-dark.png` ตัวอักษรขาวสลับอัตโนมัติตาม `.f[data-theme="dark"]`) คู่กับชื่อ `Drum filter` ใน Sidebar (`SideNav`), `<title>` แท็บเบราว์เซอร์, PWA manifest (`pwa.ts`), ไอคอนแท็บ/PWA บนพื้นขาวมุมมน (`icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon`), โลโก้สีขาวบนหน้า Login/SetPassword (`fields.tsx`), และปรับข้อความแชทบอทแจ้งเตือนใน `TelegramLinkScreen`, `ShopAlertsScreen`, `StartScreen` โดยคงคีย์/ชนิดอุปกรณ์ฝั่ง ThingsBoard (`fishpump`) ไว้ตามเดิม — สเปกที่อนุมัติ: [`2026-12-18-drum-filter-branding-design.md`](../superpowers/specs/2026-12-18-drum-filter-branding-design.md)
```

- [ ] **Step 5: Run Full Fast Gate verification (`frontend-app/`)**

Run from `frontend-app/`:
```powershell
npm run typecheck; npm run lint; npm run guard; npx vitest run src/ui/shell.test.tsx src/screens/login/fields.test.tsx src/screens/login/login.test.tsx src/settings/useDisplay.test.tsx src/screens/start/start.test.tsx src/screens/alerts/alerts.test.tsx; npm run build; npm run size
```
Expected:
- `typecheck`: 0 errors
- `lint`: 0 errors
- `guard` (`arch.test.ts` + `fTokens.test.ts` + `css.test.ts`): all pass
- Targeted Vitest files: all pass
- `build` & `size`: bundle succeeds and stays under `250 KB` gzip

- [ ] **Step 6: Commit Task 5**

```powershell
git add frontend-app/src/screens/alerts/TelegramLinkScreen.tsx frontend-app/src/screens/shop/ShopAlertsScreen.tsx frontend-app/src/screens/start/StartScreen.tsx frontend-app/src/screens/start/start.test.tsx docs/frontend/history.md
git commit -m "feat(frontend): update Telegram/onboarding brand copy and record branding ADR"
```

---

## Plan Self-Review

1. **Spec coverage:**
   - Task 1 → Spec §2 (`brand-light.png`, `brand-dark.png`, `icon.svg`, `icon-192.png`, `icon-512.png`)
   - Task 2 → Spec §3.1 (`index.html` `<title>`, `apple-touch-icon`, `theme-color`; `src/pwa.ts` `name`, `short_name`, colors, `includeAssets`)
   - Task 3 → Spec §3.2 (`SideNav.tsx`, `shell.css`, `AppShell.tsx`, `devUi.sections.tsx`)
   - Task 4 → Spec §3.3 (`fields.tsx`, `login.css`, Login & SetPassword screens)
   - Task 5 → Spec §3.4 & §4 (`TelegramLinkScreen.tsx`, `ShopAlertsScreen.tsx`, `StartScreen.tsx`, tests, Fast Gate, `history.md`)
2. **Placeholder scan:** Zero TBDs, TODOs, or missing code blocks.
3. **Type & selector consistency:** `.logo-img.logo-light`, `.logo-img.logo-dark`, `.mark-img`, `.mark.rise`, `/icons/brand-light.png`, `/icons/brand-dark.png`, `Drum filter`, and `Magic drum Filter` match across every task and test.
