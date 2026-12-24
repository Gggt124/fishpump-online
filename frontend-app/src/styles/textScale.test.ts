// Text follows the phone's font size (A9.2): sizes in rem, boxes that hold text grow, no font-size on html.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const read = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const fSheets = readdirSync('src/styles/f').filter((f) => f.endsWith('.css')).map((f) => `src/styles/f/${f}`)
const sheets = ['src/index.css', ...fSheets].map((p) => ({ p, css: read(p) }))

interface Rule { selector: string; body: string }
function rules(css: string): Rule[] {
  const out: Rule[] = []
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) out.push({ selector: m[1].trim(), body: m[2] })
  return out
}
const decl = (body: string, prop: string) => body.split(';').map((d) => d.trim()).filter((d) => d.startsWith(`${prop}:`) || d.startsWith(`${prop} :`))

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? tsxFiles(p) : p.endsWith('.tsx') ? [p] : []
  })
}

test('index.html asks Chrome to scale text with the phone setting', () => {
  expect(readFileSync('index.html', 'utf8')).toContain('<meta name="text-scale" content="scale" />')
})

test('no font-size is set in px', () => {
  for (const { p, css } of sheets) {
    const bad = css.match(/font-size\s*:\s*[\d.]+px/g)
    expect(bad, `${p} has ${bad}`).toBeNull()
  }
})

test('no font-size rule on html or :root', () => {
  for (const { p, css } of sheets) {
    for (const r of rules(css)) {
      const hit = r.selector.split(',').some((s) => ['html', ':root'].includes(s.trim()))
      expect(hit && /font-size\s*:/.test(r.body), `${p}: ${r.selector}`).toBe(false)
    }
  }
})

test('no fontSize number in a tsx file', () => {
  for (const f of tsxFiles('src').filter((f) => !f.includes('.test.'))) {
    expect(readFileSync(f, 'utf8'), f).not.toMatch(/fontSize:\s*\d/)
  }
})

test('login text holders use minimum height, not a fixed one', () => {
  const loginCss = read('src/styles/f/login.css')
  const holders = ['.f .lg-submit', '.f .lg-field-wrap .inp', '.f .lg-forgot', '.f .lg-link-center', '.f .lg-eye', '.f .lg-back', '.f .lg-theme-btn']
  for (const sel of holders) {
    const rs = rules(loginCss).filter((r) => r.selector.split(',').map((s) => s.trim()).includes(sel))
    expect(rs.length, sel).toBeGreaterThan(0)
    for (const r of rs) expect(decl(r.body, 'height'), `${sel} { ${r.body} }`).toEqual([])
  }
})
