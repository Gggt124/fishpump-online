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
