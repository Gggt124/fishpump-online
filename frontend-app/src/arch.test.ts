// Rules of the codebase that no single feature test would catch (spec 4, 7.1, 9).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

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
const uiFiles = app.filter((p) => rel(p).startsWith('ui/') && !rel(p).startsWith('ui/legacy/'))
const importsOf = (p: string) => [...readFileSync(p, 'utf8').matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((m) => m[1])
const DATA_LAYER = /^@\/(tb|pond|alerts|settings|shop|notify)(\/|$)/
// view hooks, not data: useDisplay (doc 2 section 12) and useLayout (ruling R3)
const UI_ALLOWED = new Set(['@/settings/useDisplay', '@/app/layout'])

test('ui/ imports no data layer', () => {
  const offenders = uiFiles.flatMap((p) =>
    importsOf(p).filter((i) => (DATA_LAYER.test(i) || /^@\/app(\/|$)/.test(i)) && !UI_ALLOWED.has(i)).map((i) => `${rel(p)} -> ${i}`),
  )
  expect(offenders).toEqual([])
})

const TW_COLOUR = /\b(bg|text|border|ring|fill|stroke)-(?!\[)(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b/

test('ui/ uses no Tailwind colour classes', () => {
  expect('className="bg-red-500"').toMatch(TW_COLOUR) // the rule can fire
  expect('className="bg-[var(--x)]"').not.toMatch(TW_COLOUR)
  const offenders = uiFiles
    .filter((p) => p.endsWith('.tsx'))
    .filter((p) => (readFileSync(p, 'utf8').match(/className=(?:"[^"]*"|\{[^}]*\})/g) ?? []).some((c) => TW_COLOUR.test(c)))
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

test('no component file has a hex colour', () => {
  const offenders = app
    .filter((p) => /^(ui|screens)\//.test(rel(p)))
    .filter((p) => /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(p, 'utf8')))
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
    .filter((p) => /^screens\/(pond|graph|alerts|settings)\//.test(rel(p)))
    .filter((p) => /\buseShopSave\b|\bapplyViaShop\b/.test(readFileSync(p, 'utf8')))
    .map(rel)
  expect(offenders).toEqual([])
})

test('query keys are only built in app/queryKeys.ts', () => {
  const offenders = app.filter((p) => rel(p) !== 'app/queryKeys.ts')
    .filter((p) => /queryKey:\s*\[/.test(readFileSync(p, 'utf8'))).map(rel)
  expect(offenders).toEqual([])
})
