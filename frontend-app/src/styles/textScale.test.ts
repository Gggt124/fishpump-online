// Text follows the phone's font size (A9.2): sizes in rem, boxes that hold text grow, no font-size on html.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const read = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const sheets = ['src/styles/legacy/fp.css', 'src/styles/legacy/app.css', 'src/index.css'].map((p) => ({ p, css: read(p) }))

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

test('boxes that hold text have a minimum height, not a fixed one', () => {
  const css = sheets.map((s) => s.css).join('\n')
  const holders = ['.btn', '.btn.sm', '.ctl', '.seg button', '.chip2', '.sheet .chip2', '.lc', '.gbtn', '.badge', '.n', '.stepper']
  for (const sel of holders) {
    const rs = rules(css).filter((r) => r.selector.split(',').map((s) => s.trim()).includes(sel))
    expect(rs.length, sel).toBeGreaterThan(0)
    for (const r of rs) expect(decl(r.body, 'height'), `${sel} { ${r.body} }`).toEqual([])
  }
})

test('the power rows size their columns from their content, not from px', () => {
  const r = rules(sheets[0].css).find((x) => x.selector === '.prow')!
  expect(decl(r.body, 'grid-template-columns')[0]).not.toMatch(/\dpx/)
})

test('the pond grids drop to one column when the text is large (rem minimum, two columns at normal size)', () => {
  const r = rules(sheets[0].css).find((x) => x.selector === '.g2')!
  const cols = decl(r.body, 'grid-template-columns')[0]
  expect(cols).toMatch(/auto-fit/)
  expect(cols).toMatch(/\d+(\.\d+)?rem/)
})
