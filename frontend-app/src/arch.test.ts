// Rules of the codebase that no single feature test would catch (spec 4, 7.1, 9).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'

const SRC = join(__dirname)

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

const rel = (p: string) => relative(SRC, p).split(sep).join('/')
const isTest = (p: string) => /\.test\.tsx?$/.test(p) || rel(p).startsWith('test/')
const app = files(SRC).filter((p) => !isTest(p))

test('only tb/ and notify/client.ts call fetch or open a WebSocket', () => {
  const offenders = app
    .filter((p) => !rel(p).startsWith('tb/') && rel(p) !== 'notify/client.ts')
    .filter((p) => /\bfetch\(|new WebSocket\(/.test(readFileSync(p, 'utf8')))
    .map(rel)
  expect(offenders).toEqual([])
})

// Doc 5 section 2. ui/ (outside legacy/) is views only: no data layer.
const uiFiles = app.filter((p) => rel(p).startsWith('ui/'))
/** Every module a file names: `from 'x'`, `import 'x'` and dynamic `import('x')`. A relative path is resolved and
 *  written as `@/…`, so `../tb/client` from ui/ is caught like `@/tb/client`. */
function importsOfText(code: string, file: string): string[] {
  return [...code.matchAll(/\b(?:from|import)\s*\(?\s*['"`]([^'"`]+)['"`]/g)].map((m) =>
    m[1].startsWith('.') ? `@/${rel(resolve(dirname(file), m[1]))}` : m[1],
  )
}
const importsOf = (p: string) => importsOfText(readFileSync(p, 'utf8'), p)
const DATA_LAYER = /^@\/(tb|pond|alerts|settings|shop|notify)(\/|$)/
// view hooks, not data: useDisplay (doc 2 section 12) and useLayout (ruling R3)
const UI_ALLOWED = new Set(['@/settings/useDisplay', '@/app/layout'])
const isDataImport = (i: string) => (DATA_LAYER.test(i) || /^@\/app(\/|$)/.test(i)) && !UI_ALLOWED.has(i)
/** The value of every className: "…", '…', or a {…} expression read to its matching brace (so a template literal with
 *  ${} before the class, or a cn(…) call, is read whole). */
function classNamesOf(code: string): string[] {
  const out: string[] = []
  for (const m of code.matchAll(/className=/g)) {
    let i = m.index + m[0].length
    const open = code[i]
    if (open === '"' || open === "'") {
      const end = code.indexOf(open, i + 1)
      out.push(code.slice(i, end + 1))
    } else if (open === '{') {
      const start = i
      let depth = 0
      for (; i < code.length; i++) {
        if (code[i] === '{') depth++
        else if (code[i] === '}' && --depth === 0) break
      }
      out.push(code.slice(start, i + 1))
    }
  }
  return out
}

test('the import scanner can fire: static, dynamic and relative imports into a data layer', () => {
  const ui = join(SRC, 'ui', 'X.tsx')
  const bad = (code: string) => importsOfText(code, ui).filter(isDataImport)
  expect(bad("import { a } from '@/tb/client'")).toEqual(['@/tb/client'])
  expect(bad("const m = await import('@/pond/live')")).toEqual(['@/pond/live'])
  expect(bad('import x from "../tb/client"')).toEqual(['@/tb/client'])
  expect(bad("export { y } from '../app/routes'")).toEqual(['@/app/routes'])
  expect(bad("import '../shop/useShopSave'")).toEqual(['@/shop/useShopSave'])
  // allowed view hooks, and plain ui neighbours, are not offenders
  expect(bad("import { useLayout } from '../app/layout'; import { Icon } from './Icon'; import { useDisplay } from '@/settings/useDisplay'")).toEqual([])
})

test('ui/ imports no data layer', () => {
  const offenders = uiFiles.flatMap((p) =>
    importsOf(p).filter(isDataImport).map((i) => `${rel(p)} -> ${i}`),
  )
  expect(offenders).toEqual([])
})

const TW_COLOUR = /\b(bg|text|border|ring|fill|stroke)-(?!\[)(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b/

test('ui/ and screens/ use no Tailwind colour classes', () => {
  expect('className="bg-red-500"').toMatch(TW_COLOUR) // the rule can fire
  expect('className="bg-[var(--x)]"').not.toMatch(TW_COLOUR)
  // the className scanner reads every form: double and single quotes, braces, template literals with ${} before the class
  const hit = (code: string) => classNamesOf(code).some((c) => TW_COLOUR.test(c))
  expect(hit('<a className="bg-red-500" />')).toBe(true)
  expect(hit("<a className='text-white' />")).toBe(true)
  expect(hit('<a className={`${a ? "x" : "y"} border-gray-200`} />')).toBe(true)
  expect(hit("<a className={cn({ on: a }, 'ring-blue')} />")).toBe(true)
  expect(hit('<a className={`${a} bg-[var(--x)]`} />')).toBe(false)
  const offenders = app
    .filter((p) => /^(ui|screens)\//.test(rel(p)) && p.endsWith('.tsx'))
    .filter((p) => classNamesOf(readFileSync(p, 'utf8')).some((c) => TW_COLOUR.test(c)))
    .map(rel)
  expect(offenders).toEqual([])
})

const NOTIFY_PATH = /['"`]\/notify\b/

test('only notify/client.ts names the /notify path', () => {
  expect("fetch('/notify/x')").toMatch(NOTIFY_PATH) // the rule can fire
  const offenders = app.filter((p) => rel(p) !== 'notify/client.ts').filter((p) => NOTIFY_PATH.test(readFileSync(p, 'utf8'))).map(rel)
  expect(offenders).toEqual([])
})

test('no duo icon with tone off', () => {
  // JSX attributes only; {...spread} and expression forms are out of scope
  const DUO_OFF = /<Icon\b[^>]*(?:style="duo"[^>]*tone="off"|tone="off"[^>]*style="duo")/
  expect('<Icon name="x" style="duo" tone="off" />').toMatch(DUO_OFF)
  expect('<Icon tone="off" name="x" style="duo" />').toMatch(DUO_OFF)
  const offenders = app
    .filter((p) => /^(ui|screens)\//.test(rel(p)) && p.endsWith('.tsx'))
    .filter((p) => DUO_OFF.test(readFileSync(p, 'utf8')))
    .map(rel)
  expect(offenders).toEqual([])
})

const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/i
const STYLE_COLOUR_LITERAL = /\b(?:color|background|backgroundColor|borderColor|fill|stroke)\s*:\s*(['"`])([^'"`]+)\1/g
const SAFE_COLOUR_KEYWORD = /^(?:var\(--|transparent$|none$|currentColor$|inherit$)/i

function hasInlineColourLiteral(code: string): boolean {
  for (const m of code.matchAll(/style=\{\{/g)) {
    let i = m.index + 'style={'.length
    let depth = 0
    const start = i
    for (; i < code.length; i++) {
      if (code[i] === '{') depth++
      else if (code[i] === '}' && --depth === 0) break
    }
    const obj = code.slice(start, i + 1)
    for (const cm of obj.matchAll(STYLE_COLOUR_LITERAL)) {
      if (!SAFE_COLOUR_KEYWORD.test(cm[2].trim())) return true
    }
  }
  return false
}

// Dynamic telemetry rings, curves, and standalone login wordmark icon are the only allowed <svg> elements in screens/.
const ALLOWED_SCREEN_SVGS = new Set([
  'screens/login/LoginIcon.tsx',
  'screens/pond/CoolingScreen.tsx',
  'screens/pond/PondScreen.parts.tsx',
  'screens/pond/PumpScreen.tsx',
  'screens/pond/WashScreen.tsx',
  'screens/shop/AddPondScreen.tsx',
  'screens/shop/CoolingCurveChart.tsx',
])

test('screens/ uses <Icon /> instead of raw inline UI <svg>', () => {
  const screenTsx = app.filter((p) => /^screens\//.test(rel(p)) && p.endsWith('.tsx'))
  const offenders = screenTsx
    .filter((p) => !ALLOWED_SCREEN_SVGS.has(rel(p)))
    .filter((p) => /<svg\b/.test(readFileSync(p, 'utf8')))
    .map(rel)
  expect(offenders).toEqual([])
})

test('no ui/ or screens/ component hardcodes colours or inline colour literals', () => {
  expect('const c = "#1570E8"').toMatch(COLOUR_LITERAL)
  expect('const c = "rgba(0,0,0,0.2)"').toMatch(COLOUR_LITERAL)
  expect(hasInlineColourLiteral('<div style={{ color: "red" }} />')).toBe(true)
  expect(hasInlineColourLiteral('<div style={{ backgroundColor: "var(--bad-bg)" }} />')).toBe(false)
  expect(hasInlineColourLiteral('<path style={{ stroke: tone }} />')).toBe(false)
  const offenders = app
    .filter((p) => /^(ui|screens)\//.test(rel(p)))
    .filter((p) => {
      const src = readFileSync(p, 'utf8')
      return COLOUR_LITERAL.test(src) || hasInlineColourLiteral(src)
    })
    .map(rel)
  expect(offenders).toEqual([])
})

test('no screen text says it updates every 2 seconds', () => {
  const offenders = app.filter((p) => /2 วินาที/.test(readFileSync(p, 'utf8'))).map(rel)
  expect(offenders).toEqual([])
})

test('the dangerous methods are never written out in app code', () => {
  // they live in thingsboard/rpc_policy.json; the app only reads that file
  const offenders = app
    .filter((p) => /['"](protection\.set|cooling\.config\.set|water\.calibrate|water\.offset|power\.reset_energy|protection\.measure\.set)['"]/.test(readFileSync(p, 'utf8')))
    .map(rel)
  expect(offenders).toEqual([])
})

// Plan 3b. `app` leaves out every *.test.ts(x) and src/test/, so these checks never match their own text.
test('every board write from a settings screen goes through useBoardSave', () => {
  // a settings screen may reach the board only through the hooks in src/settings (useBoardSave, useWifiScan)
  const offenders = app
    .filter((p) => rel(p).startsWith('screens/settings/'))
    .filter((p) => /\.rpc\(|\btb\.rpc\b/.test(readFileSync(p, 'utf8')))
    .map(rel)
  expect(offenders).toEqual([])
})

test('no screen still shows the not-yet page', () => {
  const offenders = app.filter((p) => readFileSync(p, 'utf8').includes('ส่วนนี้ยังไม่เปิดใช้ในรุ่นนี้')).map(rel)
  expect(offenders).toEqual([])
})

test('no screen text promises a phone notification', () => {
  const offenders = app.filter((p) => readFileSync(p, 'utf8').includes('แจ้งเตือนบนมือถือ')).map(rel)
  expect(offenders).toEqual([])
})

// Plan 3c.
test('dangerous methods are only sent through useShopSave', () => {
  // applyViaShop may be named only in src/tb (client + shopPath) and the one hook that calls it
  const offenders = app
    .filter((p) => !rel(p).startsWith('tb/') && rel(p) !== 'shop/useShopSave.ts')
    .filter((p) => /\bapplyViaShop\b/.test(readFileSync(p, 'utf8')))
    .map(rel)
  expect(offenders).toEqual([])
})

test('shop asset names come from rpc_policy.json', () => {
  const offenders = app
    .filter((p) => /['"`](shop-['"`]|apply_request|apply_result|fishpump_board)/.test(readFileSync(p, 'utf8')))
    .map(rel)
  expect(offenders).toEqual([])
})

test('the app never writes bench_allow_direct', () => {
  expect(app.filter((p) => readFileSync(p, 'utf8').includes('bench_allow_direct')).map(rel)).toEqual([])
  // the only write of the bench key is `false`, and only after reading that the asset has none
  const src = readFileSync(join(SRC, 'tb/shopPath.ts'), 'utf8')
  const uses = src.match(/SHOP\.bench_key/g) ?? []
  expect(uses).toHaveLength(3) // read (keys), has-check, write
  expect(src).toMatch(/\[SHOP\.bench_key\]: false\b/)
  expect(src).not.toMatch(/\[SHOP\.bench_key\]: (true|[^f\s])/)
  expect(src.indexOf('!have.some')).toBeGreaterThan(-1)
  expect(src.indexOf('!have.some')).toBeLessThan(src.indexOf('[SHOP.bench_key]: false'))
})

test('customer screens have no shop path', () => {
  const offenders = app
    .filter((p) => /^screens\/(pond|graph|alerts|settings|start)\//.test(rel(p)))
    .filter((p) => /\buseShopSave\b|\bapplyViaShop\b/.test(readFileSync(p, 'utf8')))
    .map(rel)
  expect(offenders).toEqual([])
})

test('query keys are only built in app/queryKeys.ts', () => {
  const offenders = app.filter((p) => rel(p) !== 'app/queryKeys.ts')
    .filter((p) => /queryKey:\s*\[/.test(readFileSync(p, 'utf8'))).map(rel)
  expect(offenders).toEqual([])
})

// Phase 6: the whole src tree must contain zero legacy imports.
test('no module imports removed legacy paths', () => {
  const OLD = /^@\/(ui\/legacy|screens\/legacy|styles\/legacy)(\/|$)|^@\/app\/theme$/
  const bad = (code: string, file: string) => importsOfText(code, file).filter((i) => OLD.test(i))
  const probe = join(SRC, 'screens', 'pond', 'X.tsx')
  // the scanner can fire: alias and relative paths
  expect(bad("import { Splash } from '@/app/theme'", probe)).toEqual(['@/app/theme'])
  expect(bad("import { A } from '../legacy/pond/parts'", probe)).toEqual(['@/screens/legacy/pond/parts'])
  expect(bad("import { B } from '../../ui/legacy/Icon'", probe)).toEqual(['@/ui/legacy/Icon'])
  expect(bad("import { Icon } from '@/ui/Icon'", probe)).toEqual([])
  const offenders = uiFiles.flatMap((p) => bad(readFileSync(p, 'utf8'), p).map((i) => `${rel(p)} -> ${i}`))
  expect(offenders).toEqual([])
})

test('no stand-in "moving" page is left in src', () => {
  // `app` skips tests, so this file's own text is never scanned
  expect(app.filter((p) => readFileSync(p, 'utf8').includes('กำลังย้ายหน้านี้')).map(rel)).toEqual([])
})
