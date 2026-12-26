# OpenDesign-first Verify Flow & Multi-Harness Governance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the F-series design baseline and visual verification tooling off Claude Canvas into a single Git-tracked source of truth (`design/opendesign/` + `scripts/opendesign-verify/`) wired to all AI harnesses via `living-docs-governance` and a shared `opendesign-look-check` skill.

**Architecture:** `design/opendesign/` holds only pure design artifacts (8 files, opened in-place by OpenDesign via `New Project → From existing folder`). `scripts/opendesign-verify/` holds Node.js ESM verification scripts (`serve.mjs`, `shoot.mjs`, `audit.mjs`, `shots_smoke.json`) that serve `design/opendesign/` over `127.0.0.1:0` and drive Playwright Edge (`frontend-app/package.json`) with zero dependency on Claude Canvas or an open OpenDesign app. Governance docs and a mirrored skill tell every harness to prefer OpenDesign MCP when connected and fall back seamlessly to local files + `scripts/opendesign-verify/`.

**Tech Stack:** Node.js (ESM, `node:http`, `node:test`, `node:assert/strict`), Playwright (`channel: 'msedge'` resolved from `frontend-app/package.json`), PowerShell (Windows), Git, Markdown skills (`.agents/skills/` mirrored to `.claude/skills/`).

## Global Constraints

- Spec source: [`docs/superpowers/specs/2026-12-22-opendesign-verify-flow-design.md`](../specs/2026-12-22-opendesign-verify-flow-design.md) (`Q1–Q11`).
- Never modify or delete `design/canvas/project/*` (kept as read-only archive).
- Never modify `frontend-app/src/` (including `frontend-app/src/app/devUi.sections.tsx:57`), `frontend-app/scripts/gen-icons.mjs`, `design/icons/solar*.json`, or `frontend-app/src/styles/tokens.ts`.
- Never delete the existing OpenDesign project `fishpump-canvas-f` automatically — only after the user binds `design/opendesign/` and explicitly confirms.
- Never stage `design/canvas/`, `design/look-check-*/`, `frontend-app/e2e/zz-shots.spec.ts`, `frontend-app/dist/`, `firmware/.vscode/settings.json`, `.claude/launch.json`, `.superpowers/`, or `docs/bench-test-alarms.md`.
- Do NOT overwrite or revert pre-existing uncommitted changes in `docs/frontend/history.md` (insert only the new top entry using targeted edit).
- Do NOT commit historical docs (`docs/superpowers/specs/2026-12-*.md` other than our spec, `docs/backlog/f-phase1-look-check.md`, `design/HANDOFF.md`) and do NOT modify `docs/backlog/remaining-work.md`.
- Stay on branch `feature/frontend-app-3a` (no new branch/worktree, no push/PR).
- OpenDesign product naming in user-facing text: use only `OpenDesign Cloud` and `Local Codex` when referring to OpenDesign modes; never surface internal MCP tool names or runtime IDs as product copy.

## File Structure

| Path | Action | Responsibility |
| :--- | :--- | :--- |
| `design/opendesign/*` (8 files) | Create (copy) | Pure design baseline: `index.html` (+ inline favicon), `f-cust-phone.html`, `f-cust-desk.html`, `f-shop-phone.html`, `f-shop-desk.html`, `f-system.html`, `dcrender.js`, `koi.jpg` |
| `.gitignore` | Modify | Ignore `design/opendesign/.file-versions/`, `design/opendesign/.od-manifest.json`, `design/opendesign/*.artifact.json` |
| `scripts/opendesign-verify/serve.mjs` | Create | `parseArgs`, MIME map, path traversal guard, `startStaticServer(rootDir)` |
| `scripts/opendesign-verify/serve.test.mjs` | Create | Unit tests (`node --test`) for `serve.mjs` |
| `scripts/opendesign-verify/shoot.mjs` | Create | Screenshot runner supporting `dcrender.js` and plain HTML boards |
| `scripts/opendesign-verify/audit.mjs` | Create | Layout/a11y metrics reporter (report-only layout warnings; fails on runtime/local-404/handler errors) |
| `scripts/opendesign-verify/shots_smoke.json` | Create | Single 8-entry smoke spec (`index.html` marked `"audit": false`) |
| `.agents/skills/opendesign-look-check/SKILL.md` | Create | Canonical multi-harness skill for OpenDesign MCP + local fallback + look check |
| `.claude/skills/opendesign-look-check/SKILL.md` | Create (mirror) | Byte-identical mirror for Claude Code |
| `AGENTS.md` | Modify | Constitution: replace Canvas Look Check section with OpenDesign-first signpost |
| `frontend-app/AGENTS.md` | Modify | Constitution: update §1 forbidden git paths, §2 baseline sources, §6 Deep Checks name |
| `docs/frontend/map.md` | Modify | Map: add 1 row in §4 jump table pointing to `design/opendesign/` + `scripts/opendesign-verify/` |
| `docs/frontend/history.md` | Modify | History: prepend 1 `[2026-12-22]` ADR entry without disturbing uncommitted edits |

---

### Task 1: Populate `design/opendesign/` and update `.gitignore`

**Files:**
- Create: `design/opendesign/index.html` (with inline SVG data-URI favicon)
- Create: `design/opendesign/f-cust-phone.html`
- Create: `design/opendesign/f-cust-desk.html`
- Create: `design/opendesign/f-shop-phone.html`
- Create: `design/opendesign/f-shop-desk.html`
- Create: `design/opendesign/f-system.html`
- Create: `design/opendesign/dcrender.js`
- Create: `design/opendesign/koi.jpg`
- Modify: `.gitignore`

**Interfaces:**
- Produces: Clean 8-file design folder at `design/opendesign/` consumed by OpenDesign (`From existing folder`) and by `scripts/opendesign-verify/` (`serve.mjs`, `shoot.mjs`, `audit.mjs`).

- [ ] **Step 1: Copy the 8 design files (excluding `index.html.artifact.json` and `.file-versions/`)**

Run (PowerShell):
```powershell
$src = "C:\Users\Copter\AppData\Roaming\Open Design\namespaces\release-stable-win\data\projects\fishpump-canvas-f"
$dst = "c:\Users\Copter\OneDrive\Desktop\fishpump-online\design\opendesign"
New-Item -ItemType Directory -Force -Path $dst | Out-Null
$files = @('index.html', 'f-cust-phone.html', 'f-cust-desk.html', 'f-shop-phone.html', 'f-shop-desk.html', 'f-system.html', 'dcrender.js', 'koi.jpg')
foreach ($f in $files) { Copy-Item -LiteralPath (Join-Path $src $f) -Destination (Join-Path $dst $f) -Force }
Get-ChildItem -Path $dst -Force | Select-Object Name, Length
```
Expected: Exactly 8 files listed; NO `.artifact.json` and NO `.file-versions`.

- [ ] **Step 2: Add inline SVG data-URI favicon to `design/opendesign/index.html`**

Insert immediately after `<title>Fishpump Canvas F · OpenDesign</title>`:
```html
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%231a7cf5'/%3E%3Cpath d='M16 7c-3 4.5-6 8.1-6 11.4a6 6 0 0 0 12 0C22 15.1 19 11.5 16 7z' fill='%23fff'/%3E%3C/svg%3E">
```

- [ ] **Step 3: Append OpenDesign metadata ignore rules to `.gitignore`**

Append at the end of `.gitignore`:
```gitignore

# OpenDesign local project metadata
design/opendesign/.file-versions/
design/opendesign/.od-manifest.json
design/opendesign/*.artifact.json
```

- [ ] **Step 4: Verify file set and ignore rules**

Run:
```powershell
git check-ignore -v design/opendesign/.file-versions/x design/opendesign/.od-manifest.json design/opendesign/index.html.artifact.json
git check-ignore design/opendesign/index.html
```
Expected: First command prints matching `.gitignore` lines for all 3 metadata paths; second command prints nothing (exit `1`, meaning `index.html` is NOT ignored).

- [ ] **Step 5: Stage and commit Task 1**

```powershell
git add .gitignore design/opendesign
git commit -m "chore(design): add single-source-of-truth design/opendesign F boards and ignore OD metadata"
```

---

### Task 2: Build `scripts/opendesign-verify/serve.mjs` with TDD

**Files:**
- Create: `scripts/opendesign-verify/serve.test.mjs`
- Create: `scripts/opendesign-verify/serve.mjs`

**Interfaces:**
- Produces:
  - `export const DEFAULT_DESIGN_DIR: string` — resolved path `<repoRoot>/design/opendesign`
  - `export const MIME_TYPES: Record<string, string>` — `.html`, `.js`, `.mjs`, `.css`, `.json`, `.jpg`, `.jpeg`, `.png`, `.svg`, `.woff2`, `.ttf`, `.ico`
  - `export function parseArgs(argv: string[]): { positional: string[]; dir: string }` — extracts positional args and optional `--dir <path>` (or `--dir=<path>`); defaults `dir` to `DEFAULT_DESIGN_DIR`; throws if `--dir` flag has no value
  - `export function resolveSafePath(rootDir: string, urlPath: string): string | null` — decodes pathname, maps `/` → `index.html`, returns resolved path inside `rootDir` or `null` on traversal / invalid encoding
  - `export async function startStaticServer(rootDir: string): Promise<{ server: http.Server; port: number; url: string; close: () => Promise<void> }>` — throws clear error if `rootDir` does not exist or is not a directory; binds `127.0.0.1:0`

- [ ] **Step 1: Write the failing test `scripts/opendesign-verify/serve.test.mjs`**

```javascript
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { DEFAULT_DESIGN_DIR, parseArgs, resolveSafePath, startStaticServer } from './serve.mjs'

test('parseArgs uses DEFAULT_DESIGN_DIR when --dir is omitted', () => {
  const parsed = parseArgs(['shots.json', 'out'])
  assert.deepEqual(parsed.positional, ['shots.json', 'out'])
  assert.equal(parsed.dir, DEFAULT_DESIGN_DIR)
})

test('parseArgs supports --dir <path> and --dir=<path>', () => {
  const a = parseArgs(['shots.json', 'out', '--dir', './custom'])
  assert.deepEqual(a.positional, ['shots.json', 'out'])
  assert.equal(a.dir, path.resolve('./custom'))

  const b = parseArgs(['--dir=./other', 'shots.json', 'out'])
  assert.deepEqual(b.positional, ['shots.json', 'out'])
  assert.equal(b.dir, path.resolve('./other'))
})

test('parseArgs throws when --dir value is missing', () => {
  assert.throws(() => parseArgs(['shots.json', 'out', '--dir']), /--dir/)
  assert.throws(() => parseArgs(['--dir=']), /--dir/)
})

test('resolveSafePath blocks traversal and invalid encoding', () => {
  const root = path.resolve('/tmp/od-root')
  assert.equal(resolveSafePath(root, '/'), path.join(root, 'index.html'))
  assert.equal(resolveSafePath(root, '/f-cust-phone.html?theme=dark'), path.join(root, 'f-cust-phone.html'))
  assert.equal(resolveSafePath(root, '/../secret.txt'), null)
  assert.equal(resolveSafePath(root, '/%2e%2e/secret.txt'), null)
  assert.equal(resolveSafePath(root, '/%E0%A4%A'), null)
})

test('startStaticServer throws clear error for missing directory', async () => {
  const missing = path.join(tmpdir(), `od-missing-${Date.now()}`)
  await assert.rejects(() => startStaticServer(missing), /not found|does not exist/i)
})

test('startStaticServer serves files with MIME types, returns 404/403, and closes cleanly', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'od-serve-'))
  try {
    writeFileSync(path.join(dir, 'index.html'), '<h1>ok</h1>', 'utf8')
    writeFileSync(path.join(dir, 'app.js'), 'console.log(1)', 'utf8')

    const srv = await startStaticServer(dir)
    try {
      assert.match(srv.url, /^http:\/\/127\.0\.0\.1:\d+$/)

      const rHtml = await fetch(`${srv.url}/`)
      assert.equal(rHtml.status, 200)
      assert.match(rHtml.headers.get('content-type') || '', /text\/html/)
      assert.equal(await rHtml.text(), '<h1>ok</h1>')

      const rJs = await fetch(`${srv.url}/app.js`)
      assert.equal(rJs.status, 200)
      assert.match(rJs.headers.get('content-type') || '', /javascript/)

      const r404 = await fetch(`${srv.url}/missing.html`)
      assert.equal(r404.status, 404)

      const rTrav = await fetch(`${srv.url}/..%2f..%2fetc%2fpasswd`)
      assert.equal(rTrav.status, 403)
    } finally {
      await srv.close()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test scripts/opendesign-verify/serve.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` (cannot find `./serve.mjs`).

- [ ] **Step 3: Implement `scripts/opendesign-verify/serve.mjs`**

```javascript
// Shared static HTTP server and CLI arg helper for OpenDesign verification scripts.
import { existsSync, readFileSync, statSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const DEFAULT_DESIGN_DIR = path.resolve(here, '..', '..', 'design', 'opendesign')

export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
}

export function parseArgs(argv) {
  const positional = []
  let dir = DEFAULT_DESIGN_DIR
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dir') {
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) throw new Error('Missing value for --dir')
      dir = path.resolve(next)
      i++
    } else if (arg.startsWith('--dir=')) {
      const value = arg.slice('--dir='.length).trim()
      if (!value) throw new Error('Missing value for --dir')
      dir = path.resolve(value)
    } else {
      positional.push(arg)
    }
  }
  return { positional, dir }
}

export function resolveSafePath(rootDir, rawUrl) {
  let pathname
  try {
    pathname = decodeURIComponent(new URL(rawUrl, 'http://127.0.0.1').pathname)
  } catch {
    return null
  }
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
  const resolvedRoot = path.resolve(rootDir)
  const resolvedTarget = path.resolve(resolvedRoot, rel)
  const inside = resolvedTarget === resolvedRoot || resolvedTarget.startsWith(resolvedRoot + path.sep)
  return inside ? resolvedTarget : null
}

export function startStaticServer(rootDir) {
  const resolvedRoot = path.resolve(rootDir)
  if (!existsSync(resolvedRoot) || !statSync(resolvedRoot).isDirectory()) {
    return Promise.reject(new Error(`Design directory not found: ${resolvedRoot}`))
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const target = resolveSafePath(resolvedRoot, req.url || '/')
      if (!target) {
        res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('Forbidden')
        return
      }
      if (!existsSync(target) || statSync(target).isDirectory()) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('Not found')
        return
      }
      const ext = path.extname(target).toLowerCase()
      res.writeHead(200, { 'content-type': MIME_TYPES[ext] || 'application/octet-stream' })
      res.end(readFileSync(target))
    })

    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject)
      const addr = server.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      const url = `http://127.0.0.1:${port}`
      const close = () =>
        new Promise((res, rej) => {
          server.close((err) => (err ? rej(err) : res()))
        })
      resolve({ server, port, url, close })
    })
  })
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test scripts/opendesign-verify/serve.test.mjs`
Expected: PASS (`6/6` tests passing).

- [ ] **Step 5: Commit Task 2**

```powershell
git add scripts/opendesign-verify/serve.mjs scripts/opendesign-verify/serve.test.mjs
git commit -m "feat(verify): add shared static server helper and unit tests for OpenDesign boards"
```

---

### Task 3: Create `shoot.mjs`, `audit.mjs`, and `shots_smoke.json`

**Files:**
- Create: `scripts/opendesign-verify/shoot.mjs`
- Create: `scripts/opendesign-verify/audit.mjs`
- Create: `scripts/opendesign-verify/shots_smoke.json`

**Interfaces:**
- Consumes: `parseArgs`, `startStaticServer` from `./serve.mjs`; `@playwright/test` via `createRequire(new URL('../../frontend-app/package.json', import.meta.url))`
- Produces:
  - `node scripts/opendesign-verify/shoot.mjs <shots.json> <outDir> [--dir <path>]`
  - `node scripts/opendesign-verify/audit.mjs <shots.json> <outDir> [--dir <path>]`
  - `scripts/opendesign-verify/shots_smoke.json` (8 entries covering `index.html` with `"audit": false` + all 5 F boards light + `f-cust-phone`/`f-cust-desk` dark)

- [ ] **Step 1: Write `scripts/opendesign-verify/shoot.mjs`**

```javascript
// Screenshot OpenDesign HTML boards via a temporary local HTTP server (127.0.0.1:0).
// Usage: node scripts/opendesign-verify/shoot.mjs <shots.json> <outDir> [--dir <path>]
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { parseArgs, startStaticServer } from './serve.mjs'

const require = createRequire(new URL('../../frontend-app/package.json', import.meta.url))
const { chromium } = require('@playwright/test')

let parsed
try {
  parsed = parseArgs(process.argv.slice(2))
} catch (err) {
  console.error(err.message)
  process.exit(1)
}
const [specFile, outDir] = parsed.positional
if (!specFile || !outDir) {
  console.error('Usage: node scripts/opendesign-verify/shoot.mjs <shots.json> <outDir> [--dir <path>]')
  process.exit(1)
}

const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'))
fs.mkdirSync(outDir, { recursive: true })

const srv = await startStaticServer(parsed.dir)
const browser = await chromium.launch({ channel: 'msedge' })
let hasErrors = false

try {
  for (const s of spec) {
    const query = new URLSearchParams(s.props || {}).toString()
    const boardUrl = `${srv.url}/${s.board.replace(/^\/+/, '')}${query ? `?${query}` : ''}`
    const page = await browser.newPage({
      viewport: { width: s.w || 390, height: s.h || 844 },
      deviceScaleFactor: s.dpr || 1,
    })
    const errs = []
    const warns = []
    page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() !== 'error') return
      const locUrl = m.location()?.url || ''
      if (locUrl && !locUrl.startsWith(srv.url)) warns.push(`console(ext): ${m.text()}`)
      else errs.push(`console: ${m.text()}`)
    })
    page.on('response', (res) => {
      if (res.status() < 400) return
      const url = res.url()
      if (url.startsWith(srv.url)) errs.push(`http ${res.status()}: ${url}`)
      else warns.push(`http ${res.status()} (ext): ${url}`)
    })
    page.on('requestfailed', (req) => {
      const url = req.url()
      const msg = req.failure()?.errorText || 'failed'
      if (url.startsWith(srv.url)) errs.push(`requestfailed: ${url} (${msg})`)
      else warns.push(`requestfailed (ext): ${url} (${msg})`)
    })

    await page.goto(boardUrl, { waitUntil: 'networkidle' })
    for (const st of s.steps || []) {
      const res = await page.evaluate((p) => {
        if (!window.__c || typeof window.__c.renderVals !== 'function') {
          return { ok: false, reason: 'missing window.__c.renderVals' }
        }
        const v = window.__c.renderVals()
        const fn = p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), v)
        if (typeof fn !== 'function') return { ok: false, reason: `no handler ${p}` }
        fn()
        return { ok: true }
      }, st)
      if (!res.ok) errs.push(res.reason)
      await page.waitForTimeout(s.stepWait ?? 250)
    }
    if (s.scroll) {
      await page.evaluate((y) => {
        const all = document.querySelectorAll('.scroll')
        const el = all[all.length - 1]
        if (el) el.scrollTop = y
      }, s.scroll)
    }
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(s.wait ?? 700)

    const file = path.join(outDir, `${s.name || path.basename(s.board, '.html')}.png`)
    await page.screenshot({ path: file, fullPage: false })
    if (errs.length) {
      hasErrors = true
      console.log('ERR ', file, errs.slice(0, 5).join(' | '))
    } else {
      console.log('ok  ', file)
    }
    if (warns.length) console.log('WARN', file, warns.slice(0, 5).join(' | '))
    await page.close()
  }
} finally {
  await browser.close()
  await srv.close()
}

if (hasErrors) process.exitCode = 1
```

- [ ] **Step 2: Write `scripts/opendesign-verify/audit.mjs`**

```javascript
// Audit OpenDesign HTML boards for layout metrics (report-only for layout warnings; fails on runtime/local-404/handler errors).
// Usage: node scripts/opendesign-verify/audit.mjs <shots.json> <outDir> [--dir <path>]
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { parseArgs, startStaticServer } from './serve.mjs'

const require = createRequire(new URL('../../frontend-app/package.json', import.meta.url))
const { chromium } = require('@playwright/test')

let parsed
try {
  parsed = parseArgs(process.argv.slice(2))
} catch (err) {
  console.error(err.message)
  process.exit(1)
}
const [specFile, outDir] = parsed.positional
if (!specFile || !outDir) {
  console.error('Usage: node scripts/opendesign-verify/audit.mjs <shots.json> <outDir> [--dir <path>]')
  process.exit(1)
}

const spec = JSON.parse(fs.readFileSync(specFile, 'utf8')).filter((s) => s.audit !== false)
fs.mkdirSync(outDir, { recursive: true })

const srv = await startStaticServer(parsed.dir)
const browser = await chromium.launch({ channel: 'msedge' })
let hasErrors = false

try {
  for (const s of spec) {
    const query = new URLSearchParams(s.props || {}).toString()
    const boardUrl = `${srv.url}/${s.board.replace(/^\/+/, '')}${query ? `?${query}` : ''}`
    const page = await browser.newPage({
      viewport: { width: s.w || 390, height: s.h || 844 },
      deviceScaleFactor: s.dpr || 1,
    })
    const errs = []
    const warns = []
    page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() !== 'error') return
      const locUrl = m.location()?.url || ''
      if (locUrl && !locUrl.startsWith(srv.url)) warns.push(`console(ext): ${m.text()}`)
      else errs.push(`console: ${m.text()}`)
    })
    page.on('response', (res) => {
      if (res.status() < 400) return
      const url = res.url()
      if (url.startsWith(srv.url)) errs.push(`http ${res.status()}: ${url}`)
      else warns.push(`http ${res.status()} (ext): ${url}`)
    })
    page.on('requestfailed', (req) => {
      const url = req.url()
      const msg = req.failure()?.errorText || 'failed'
      if (url.startsWith(srv.url)) errs.push(`requestfailed: ${url} (${msg})`)
      else warns.push(`requestfailed (ext): ${url} (${msg})`)
    })

    await page.goto(boardUrl, { waitUntil: 'networkidle' })
    for (const st of s.steps || []) {
      const res = await page.evaluate((p) => {
        if (!window.__c || typeof window.__c.renderVals !== 'function') {
          return { ok: false, reason: 'missing window.__c.renderVals' }
        }
        const v = window.__c.renderVals()
        const fn = p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), v)
        if (typeof fn !== 'function') return { ok: false, reason: `no handler ${p}` }
        fn()
        return { ok: true }
      }, st)
      if (!res.ok) errs.push(res.reason)
      await page.waitForTimeout(s.stepWait ?? 250)
    }
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(s.wait ?? 600)

    const phone = (s.w || 390) < 600
    const name = s.name || path.basename(s.board, '.html')
    const base = path.join(outDir, name)
    const M = await page.evaluate((isPhone) => {
      const vis = (el) => {
        const r = el.getBoundingClientRect()
        if (r.width < 2 || r.height < 2) return false
        let op = 1
        for (let e = el; e; e = e.parentElement) {
          const c = getComputedStyle(e)
          if (c.visibility === 'hidden' || c.display === 'none') return false
          op *= +c.opacity
        }
        return op > 0.2
      }
      const scrollers = [...document.querySelectorAll('*')].filter((e) => {
        const c = getComputedStyle(e)
        return /(auto|scroll)/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 4 && vis(e)
      })
      const nested = scrollers
        .filter((e) => scrollers.some((p) => p !== e && p.contains(e)))
        .map((e) => `${e.className.toString().slice(0, 40)} ${Math.round(e.getBoundingClientRect().height)}px`)
      const main = [...scrollers].sort((x, y) => y.clientHeight * y.clientWidth - x.clientHeight * x.clientWidth)[0]
      const bars = [...document.querySelectorAll('*')]
        .filter((e) => {
          const c = getComputedStyle(e)
          return (
            (c.position === 'fixed' ||
              c.position === 'sticky' ||
              (c.position === 'absolute' && main && !main.contains(e) && e.getBoundingClientRect().width > innerWidth * 0.6)) &&
            vis(e) &&
            e.getBoundingClientRect().height > 24
          )
        })
        .map((e) => {
          const c = getComputedStyle(e)
          const r = e.getBoundingClientRect()
          return {
            cls: `${e.tagName}.${e.className}`.slice(0, 40),
            pos: c.position,
            top: Math.round(r.top),
            h: Math.round(r.height),
            w: Math.round(r.width),
            bg: c.backgroundColor,
            blur: c.backdropFilter,
          }
        })
      const small = []
      const clip = []
      const tiny = []
      for (const e of document.querySelectorAll('button,a,[role=button],input,[onclick]')) {
        if (!vis(e)) continue
        const r = e.getBoundingClientRect()
        if (r.bottom < 0 || r.top > innerHeight) continue
        if (isPhone && (r.width < 44 || r.height < 44) && r.width < 300) {
          small.push(`${Math.round(r.width)}x${Math.round(r.height)} ${(e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 24)}`)
        }
      }
      for (const e of document.querySelectorAll('b,span,p,div,h1,h2,h3,label,output')) {
        if (!vis(e) || e.children.length) continue
        const t = e.textContent.trim()
        if (!t) continue
        const c = getComputedStyle(e)
        const r = e.getBoundingClientRect()
        if (r.bottom < 0 || r.top > innerHeight) continue
        if (e.scrollWidth > e.clientWidth + 1 && c.textOverflow !== 'ellipsis' && c.overflow !== 'visible') {
          clip.push(t.slice(0, 30))
        }
        if (parseFloat(c.fontSize) < 12) tiny.push(`${c.fontSize} ${t.slice(0, 20)}`)
      }
      const hov = document.documentElement.scrollWidth > innerWidth + 1
      return {
        main: main ? `${main.className.toString().slice(0, 30)} ${main.scrollHeight}/${main.clientHeight}` : null,
        nested,
        bars,
        small: [...new Set(small)].slice(0, 12),
        clip: [...new Set(clip)].slice(0, 10),
        tiny: [...new Set(tiny)].slice(0, 8),
        hov,
      }
    }, phone)

    await page.screenshot({ path: `${base}-a.png` })
    const B = await page.evaluate(() => {
      const scrollers = [...document.querySelectorAll('*')].filter((e) => {
        const c = getComputedStyle(e)
        return /(auto|scroll)/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 4 && e.getBoundingClientRect().height > 100
      })
      const cpt = document.elementFromPoint(innerWidth * 0.45, innerHeight * 0.6)
      const hits = scrollers.filter((e) => e.contains(cpt))
      const main = hits.length
        ? hits[hits.length - 1]
        : [...scrollers].sort((x, y) => y.clientHeight * y.clientWidth - x.clientHeight * x.clientWidth)[0]
      if (!main) return null
      main.scrollTop = 1e6
      const mr = main.getBoundingClientRect()
      const leaves = [...main.querySelectorAll('*')].filter((e) => {
        const r = e.getBoundingClientRect()
        return r.height > 4 && r.width > 4 && getComputedStyle(e).visibility !== 'hidden' && e.textContent.trim()
      })
      if (!leaves.length) return null
      const lastBottom = Math.max(...leaves.map((e) => e.getBoundingClientRect().bottom))
      const covers = [...document.querySelectorAll('nav,.tabbar,.tb,footer,[class*=tabs]')]
        .filter((e) => !main.contains(e))
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.top > mr.top + mr.height / 2 && r.width > innerWidth * 0.6)
      const coverTop = covers.length ? Math.min(...covers.map((r) => r.top)) : mr.bottom
      return {
        scroller: `${main.className.toString().slice(0, 30)} ${main.scrollHeight}/${main.clientHeight}`,
        lastBottom: Math.round(lastBottom),
        coverTop: Math.round(coverTop),
        gap: Math.round(coverTop - lastBottom),
      }
    })
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${base}-z.png` })

    console.log(JSON.stringify({ name, ...M, bottom: B }))
    if (errs.length) {
      hasErrors = true
      console.log('ERR ', name, errs.slice(0, 5).join(' | '))
    }
    if (warns.length) console.log('WARN', name, warns.slice(0, 5).join(' | '))
    await page.close()
  }
} finally {
  await browser.close()
  await srv.close()
}

if (hasErrors) process.exitCode = 1
```

- [ ] **Step 3: Write `scripts/opendesign-verify/shots_smoke.json`**

```json
[
  { "board": "index.html", "w": 1440, "h": 900, "audit": false, "name": "hub-index" },
  { "board": "f-cust-phone.html", "props": { "theme": "สว่าง", "state": "ปกติ" }, "w": 390, "h": 844, "name": "cust-phone-light" },
  { "board": "f-cust-phone.html", "props": { "theme": "มืด", "state": "ปกติ" }, "w": 390, "h": 844, "name": "cust-phone-dark" },
  { "board": "f-cust-desk.html", "props": { "theme": "สว่าง", "state": "ปกติ" }, "w": 1440, "h": 900, "name": "cust-desk-light" },
  { "board": "f-cust-desk.html", "props": { "theme": "มืด", "state": "ปกติ" }, "w": 1440, "h": 900, "name": "cust-desk-dark" },
  { "board": "f-shop-phone.html", "props": { "theme": "สว่าง", "state": "มีเรื่อง" }, "w": 390, "h": 844, "name": "shop-phone-light" },
  { "board": "f-shop-desk.html", "props": { "theme": "สว่าง", "state": "มีเรื่อง" }, "w": 1440, "h": 900, "name": "shop-desk-light" },
  { "board": "f-system.html", "props": { "theme": "สว่าง" }, "w": 1440, "h": 900, "name": "system-light" }
]
```

- [ ] **Step 4: Syntax-check and run smoke shoot + audit + negative test**

Run (PowerShell; replace `<scratch>` with session scratch directory):
```powershell
node --check scripts/opendesign-verify/serve.mjs; if ($LASTEXITCODE -ne 0) { exit 1 }
node --check scripts/opendesign-verify/shoot.mjs; if ($LASTEXITCODE -ne 0) { exit 1 }
node --check scripts/opendesign-verify/audit.mjs; if ($LASTEXITCODE -ne 0) { exit 1 }
$out = Join-Path $env:TEMP "od-verify-smoke"
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
node scripts/opendesign-verify/shoot.mjs scripts/opendesign-verify/shots_smoke.json (Join-Path $out "shoot")
node scripts/opendesign-verify/audit.mjs scripts/opendesign-verify/shots_smoke.json (Join-Path $out "audit")
```
Expected: Both exit `0`; `shoot` outputs 8 `ok` lines with zero `ERR` (and no `/favicon.ico` 404); `audit` outputs 7 JSON lines (skips `hub-index`) and writes 14 `-a.png`/`-z.png` files.

- [ ] **Step 5: Visually inspect 4 screenshots (`cust-phone-light`, `cust-phone-dark`, `cust-desk-light`, `cust-desk-dark`)**

Open those 4 PNG files with `read_file` to verify real rendering (Thai fonts, dark/light surfaces, icons, no broken layout).

- [ ] **Step 6: Run negative tests for `steps` error handling (missing handler + plain HTML without `window.__c`)**

Run (PowerShell):
```powershell
$neg = Join-Path $env:TEMP "od-verify-neg"
if (Test-Path $neg) { Remove-Item -Recurse -Force $neg }
New-Item -ItemType Directory -Force -Path $neg | Out-Null
'[{"board":"f-cust-phone.html","w":390,"h":844,"steps":["no.such.handler"],"name":"neg-handler"}]' | Set-Content (Join-Path $neg "neg1.json") -Encoding UTF8
node scripts/opendesign-verify/shoot.mjs (Join-Path $neg "neg1.json") (Join-Path $neg "out1")
Write-Host "neg1 exit=$LASTEXITCODE"
'[{"board":"index.html","w":1440,"h":900,"steps":["pump.open"],"name":"neg-noc"}]' | Set-Content (Join-Path $neg "neg2.json") -Encoding UTF8
node scripts/opendesign-verify/shoot.mjs (Join-Path $neg "neg2.json") (Join-Path $neg "out2")
Write-Host "neg2 exit=$LASTEXITCODE"
Remove-Item -Recurse -Force $neg
Remove-Item -Recurse -Force $out
```
Expected: `neg1` prints `ERR ... no handler no.such.handler` with `neg1 exit=1`; `neg2` prints `ERR ... missing window.__c.renderVals` with `neg2 exit=1`.

- [ ] **Step 7: Commit Task 3**

```powershell
git add scripts/opendesign-verify/shoot.mjs scripts/opendesign-verify/audit.mjs scripts/opendesign-verify/shots_smoke.json
git commit -m "feat(verify): add shoot, audit, and smoke spec for OpenDesign HTML boards"
```

---

### Task 4: Create shared skill `opendesign-look-check` (`.agents/` + mirror `.claude/`)

**Files:**
- Create: `.agents/skills/opendesign-look-check/SKILL.md`
- Create: `.claude/skills/opendesign-look-check/SKILL.md`

**Interfaces:**
- Consumes: `design/opendesign/`, `scripts/opendesign-verify/{shoot,audit}.mjs`, `scripts/opendesign-verify/shots_smoke.json`, `docs/frontend/history.md`, `docs/backlog/after-frontend.md`.
- Produces: Identical skill file discoverable by all harnesses (`.agents/skills/` canonical, `.claude/skills/` mirror).

- [ ] **Step 1: Write `.agents/skills/opendesign-look-check/SKILL.md`**

```markdown
---
name: opendesign-look-check
description: Inspect, edit, and visually verify frontend screens against the OpenDesign-first F baseline (`design/opendesign/`). Works across all harnesses with OpenDesign MCP preferred and local HTML/Playwright fallback.
---

# OpenDesign Look Check (Multi-Harness)

Use this skill whenever a task requires inspecting the F design baseline, running a Design Look Check, or updating design boards across harnesses.

## 1. Source of Truth & Archives

- **Active baseline (Single Source of Truth):** `design/opendesign/` (`index.html`, `f-cust-phone.html`, `f-cust-desk.html`, `f-shop-phone.html`, `f-shop-desk.html`, `f-system.html`, `dcrender.js`, `koi.jpg`).
- **Archive only (do not use as active baseline):** `design/canvas/project/F-*.dc.html`.
- **Verification scripts (Git-tracked):** `scripts/opendesign-verify/` (`serve.mjs`, `shoot.mjs`, `audit.mjs`, `shots_smoke.json`).

## 2. Tool Selection Order (OpenDesign-first + Local Fallback)

1. **When your harness is connected to OpenDesign MCP and the app is running:**
   - Use OpenDesign MCP to inspect, search, edit, or commission design runs against the `design/opendesign` project.
   - Issue MCP calls sequentially (one at a time) rather than large parallel bursts to avoid daemon timeouts.
   - Keep `URLSearchParams` support (`?theme=...&state=...`) intact when modifying F-series boards so `shoot.mjs` and `audit.mjs` can still switch theme/state.
   - In user-facing prose, use only `OpenDesign Cloud` or `Local Codex` as OpenDesign mode names — never expose internal tool names, runtime IDs, or endpoints as product copy.
2. **When your harness has no OpenDesign MCP or the app is closed:**
   - Read and edit files in `design/opendesign/` directly.
3. **For visual verification / layout audits (every harness):**
   - Always run `scripts/opendesign-verify/shoot.mjs` and `scripts/opendesign-verify/audit.mjs` locally (no Claude Canvas or running OpenDesign app required).

## 3. Running Design Look Check (Board vs Live App)

1. **Read Exceptions Ledger FIRST (mandatory before flagging mismatches):**
   - Read recent UI exceptions and product-scope archives in `docs/frontend/history.md` and `docs/backlog/after-frontend.md`.
   - Treat `design/opendesign/` as the baseline plus recorded exceptions (do not revert intentional overrides or archived features back to the old board).
2. **Capture baseline board shots (save outside repo, e.g. scratch/temp dir):**
   ```bash
   node scripts/opendesign-verify/shoot.mjs scripts/opendesign-verify/shots_smoke.json <outDir>/boards
   ```
   Pass `--dir <path>` only if inspecting an alternate board directory. For targeted states/handlers, pass a custom JSON array (`board`, `props`, `w`, `h`, `steps`, `scroll`, `wait`, `audit`, `name`).
3. **Optional layout audit (report-only for layout warnings):**
   ```bash
   node scripts/opendesign-verify/audit.mjs scripts/opendesign-verify/shots_smoke.json <outDir>/audit
   ```
   `index.html` is skipped automatically when `"audit": false`. Runtime errors, same-origin HTTP `>= 400`, missing `window.__c` when `steps` are provided, or missing step handlers exit `1`.
4. **Capture live app shots (stop `npm run dev:mock` first — never share ports `18080`/`5174`):**
   ```bash
   cd frontend-app
   FP_SHOTS=1 SHOTS_DIR=<outDir>/app npx playwright test zz-shots
   ```
5. **Inspect rendered screenshots directly:**
   - Open the board PNG and live app PNG side-by-side (`390x844` phone and `1440x900` desk, light & dark themes).
   - Ignore differences covered by `docs/frontend/history.md` / `docs/backlog/after-frontend.md`.
   - Fix genuine visual/layout/copy mismatches cleanly without breaking spec or test contracts, then re-run required verification after the final edit.

## 4. Safety & Git Rules

- Never leave generated PNGs inside the repo (`<outDir>` must be a scratch/temp/artifact directory).
- Never stage `design/canvas/`, `design/look-check-*/`, or `frontend-app/e2e/zz-shots.spec.ts`.
- Report exact commands run, scope, and results in Thai.
```

- [ ] **Step 2: Mirror exactly to `.claude/skills/opendesign-look-check/SKILL.md` and verify SHA-256**

Run (PowerShell):
```powershell
New-Item -ItemType Directory -Force -Path ".claude\skills\opendesign-look-check" | Out-Null
Copy-Item -LiteralPath ".agents\skills\opendesign-look-check\SKILL.md" -Destination ".claude\skills\opendesign-look-check\SKILL.md" -Force
$h1 = (Get-FileHash ".agents\skills\opendesign-look-check\SKILL.md" -Algorithm SHA256).Hash
$h2 = (Get-FileHash ".claude\skills\opendesign-look-check\SKILL.md" -Algorithm SHA256).Hash
Write-Host "agents=$h1 claude=$h2 match=$($h1 -eq $h2)"
if ($h1 -ne $h2) { exit 1 }
```
Expected: `match=True`.

- [ ] **Step 3: Commit Task 4**

```powershell
git add .agents/skills/opendesign-look-check/SKILL.md .claude/skills/opendesign-look-check/SKILL.md
git commit -m "docs(skills): add mirrored opendesign-look-check skill for multi-harness workflow"
```

---

### Task 5: Update Living Docs Governance (`AGENTS.md`, `frontend-app/AGENTS.md`, `docs/frontend/map.md`, `docs/frontend/history.md`)

**Files:**
- Modify: `AGENTS.md:54-60`
- Modify: `frontend-app/AGENTS.md:3,25,31,40,92`
- Modify: `docs/frontend/map.md:76-77`
- Modify: `docs/frontend/history.md:10-12` (prepend 1 entry only; preserve all existing uncommitted lines!)

- [ ] **Step 1: Update `AGENTS.md` (Constitution)**

Replace lines 54–60 with:
```markdown
## 🎨 Design Look Check (OpenDesign-first) — Mandatory per Frontend Phase

At the end of **every F frontend phase**, BEFORE final completion/handoff:

1. **Use the OpenDesign-first baseline** (`design/opendesign/`) with `scripts/opendesign-verify/shoot.mjs` + live screenshots of the running app (`390x844` phone and `1440x900` desk, light & dark themes). Follow skill [`.agents/skills/opendesign-look-check/SKILL.md`](.agents/skills/opendesign-look-check/SKILL.md) (mirrored in `.claude/skills/opendesign-look-check/SKILL.md`) for OpenDesign MCP vs local fallback and the exceptions ledger (`docs/frontend/history.md`, `docs/backlog/after-frontend.md`).
2. **Inspect rendered screenshots directly** and fix genuine visual, layout, component, and copy mismatches cleanly without breaking spec or test contracts. (`design/canvas/project/` is archive only.)
3. **Re-run full verification** (typecheck, lint, build, Vitest, Playwright E2E, and look-check shots) after the final edit.
```

- [ ] **Step 2: Update `frontend-app/AGENTS.md` (Constitution — Frontend)**

Apply 4 targeted edits:
1. Line 3: change `**Canvas Look Check**` → `**Design Look Check (OpenDesign-first)**`.
2. Line 25: change `or `design/`.` → `design/canvas/`, or `design/look-check-*/` (only `design/opendesign/` is tracked).`
3. Line 31: change `the Canvas boards (`design/canvas/project/F-CustPhone.dc.html`, `F-CustDesk.dc.html`, `F-ShopPhone.dc.html`, `F-ShopDesk.dc.html`)` → `the OpenDesign baseline (`design/opendesign/f-cust-phone.html`, `f-cust-desk.html`, `f-shop-phone.html`, `f-shop-desk.html`, `f-system.html`; `design/canvas/project/` is archive only, while `scripts/gen-icons.mjs` still reads `design/icons/` + `design/canvas/*.py`)` and check `docs/frontend/history.md` alongside `docs/backlog/after-frontend.md`.
4. Line 40 & Line 92: update `Canvas Look Checks` / `Canvas Look Check` → `Design Look Checks (OpenDesign)` / `Design Look Check (OpenDesign)` referencing skill `opendesign-look-check`.

- [ ] **Step 3: Update `docs/frontend/map.md` (Map)**

Add 1 row at the end of §4 table (after line 77):
```markdown
| เทียบดีไซน์ / Look Check (OpenDesign-first) | `design/opendesign/` (`index.html`, `f-*.html`, `dcrender.js`, `koi.jpg`; `design/canvas/project/` เป็น archive) | `node scripts/opendesign-verify/shoot.mjs`, `audit.mjs`, skill `opendesign-look-check` |
```

- [ ] **Step 4: Prepend 1 entry to `docs/frontend/history.md` (History / ADRs)**

Insert immediately after `## บันทึกการตัดสินใจ (เรียงจากใหม่ไปเก่า)` (preserving every existing uncommitted entry underneath):
```markdown
- **[2026-12-22] Governance/Tooling · ย้ายแหล่งดีไซน์หลักและระบบ Look Check จาก Claude Canvas มาเป็น OpenDesign (`design/opendesign/`):** แยกไฟล์ดีไซน์ล้วน 8 ไฟล์ไว้ที่ `design/opendesign/` (Single Source of Truth, Track ลง Git, ignore metadata ของ OpenDesign ใน `.gitignore`) และแยกสคริปต์ verify ไปไว้ที่ `scripts/opendesign-verify/` (`serve.mjs`, `shoot.mjs`, `audit.mjs`, `shots_smoke.json`) เพื่อให้ทุก harness เปิดดู/ตรวจสอบภาพได้เองโดยไม่ผูก Claude Canvas หรือแอปที่เปิดอยู่ พร้อมสร้าง skill `opendesign-look-check` (`.agents/skills/` + mirror `.claude/skills/`) และอัปเดต `AGENTS.md`, `frontend-app/AGENTS.md`, `docs/frontend/map.md` — คง `design/canvas/project/` เป็น archive และคง `scripts/gen-icons.mjs` + `design/icons/` เดิม (สเปก: [`2026-12-22-opendesign-verify-flow-design.md`](../superpowers/specs/2026-12-22-opendesign-verify-flow-design.md))
```

- [ ] **Step 5: Verify diffs and ensure no forbidden files are staged or touched**

Run (PowerShell):
```powershell
git diff --stat AGENTS.md frontend-app/AGENTS.md docs/frontend/map.md
git status --short design/canvas/ frontend-app/src/
```
Expected: Only the intended edits in `AGENTS.md`, `frontend-app/AGENTS.md`, `docs/frontend/map.md`, `docs/frontend/history.md`; `design/canvas/project/` and `frontend-app/src/` are untouched by this task.

- [ ] **Step 6: Commit Task 5 (careful with `docs/frontend/history.md`)**

Check `git diff docs/frontend/history.md` before staging:
- If `docs/frontend/history.md` already has pre-existing uncommitted lines from earlier work, **stop and ask the user** whether to stage the whole `docs/frontend/history.md` or leave it unstaged for their batch commit (never mix unrelated changes silently!).
- Commit the other 3 clean files:
```powershell
git add AGENTS.md frontend-app/AGENTS.md docs/frontend/map.md
git commit -m "docs(governance): wire OpenDesign-first verify flow into AGENTS and frontend map"
```

- [ ] **Step 7: Hand off one-time OpenDesign folder binding instruction to the user**

Inform the user concisely in Thai:
1. Open OpenDesign → **New Project → From existing folder** → select `c:\Users\Copter\OneDrive\Desktop\fishpump-online\design\opendesign`.
2. Confirm all 5 boards open normally in OpenDesign.
3. Ask whether they now want to delete the old duplicate project `fishpump-canvas-f` inside OpenDesign (never delete without confirmation).
