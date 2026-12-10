import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { contrast } from './contrast'
import { F_TEXT_PAIRS, F_TOKENS } from './tokens'
import { renderTokensCss } from './tokensCss'

test('f/tokens.css is exactly what tokens.ts renders', () => {
  const file = readFileSync('src/styles/f/tokens.css', 'utf8').replace(/\r\n/g, '\n')
  if (process.env.UPDATE_TOKENS) writeFileSync('src/styles/f/tokens.css', renderTokensCss())
  else expect(file).toBe(renderTokensCss())
})

test.each(['light', 'dark'] as const)('every text pair reads at 4.5:1 or more (%s)', (mode) => {
  for (const [fg, bg] of F_TEXT_PAIRS)
    expect(
      contrast(F_TOKENS[fg][mode], F_TOKENS[bg][mode], F_TOKENS.surface[mode]),
      `${fg} on ${bg} (${mode})`,
    ).toBeGreaterThanOrEqual(4.5)
})

test('primary is the decided blue', () => {
  expect(F_TOKENS.primary.light.toUpperCase()).toBe('#1570E8')
})

test('the css has the dark, motion-off and reduced-motion blocks', () => {
  const css = renderTokensCss()
  expect(css).toContain('.f[data-theme="dark"]{')
  expect(css).toContain('.f[data-motion="off"]{--m:0}')
  expect(css).toContain('@media (prefers-reduced-motion:reduce){.f{--m:0}}')
  expect(css).toContain('--r-card-phone:')
})

/** Every selector of every rule (also inside @media and @container bodies) must start with .f */
function selectorsOf(css: string): string[] {
  const out: string[] = []
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const walk = (src: string) => {
    let i = 0
    while (i < src.length) {
      const open = src.indexOf('{', i)
      if (open < 0) break
      const head = src.slice(i, open).trim()
      let depth = 1
      let j = open + 1
      while (j < src.length && depth) {
        if (src[j] === '{') depth++
        else if (src[j] === '}') depth--
        j++
      }
      const body = src.slice(open + 1, j - 1)
      if (/^@(media|supports|container|layer)/.test(head)) walk(body)
      else if (!head.startsWith('@')) out.push(...head.split(',').map((s) => s.trim()))
      i = j
    }
  }
  walk(text)
  return out
}

test('every rule in styles/f starts with .f', () => {
  const files = readdirSync('src/styles/f').filter((f) => f.endsWith('.css') && f !== 'tokens.css')
  expect(files).toContain('base.css')
  for (const f of files) {
    const sels = selectorsOf(readFileSync(`src/styles/f/${f}`, 'utf8'))
    expect(sels.length).toBeGreaterThan(0)
    for (const s of sels) expect(s, `${f}: ${s}`).toMatch(/^\.f([\s.:[>+~]|$)/)
  }
})
