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

test('only src/tb calls fetch or opens a WebSocket', () => {
  const offenders = app
    .filter((p) => !rel(p).startsWith('tb/'))
    .filter((p) => /\bfetch\(|new WebSocket\(/.test(readFileSync(p, 'utf8')))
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
