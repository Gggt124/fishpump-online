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
