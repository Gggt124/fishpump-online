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
      // a bodyless at-rule (@import x; @layer a, b;) ends at its ';', so the rule after it starts there
      const head = src.slice(i, open).split(';').pop()!.trim()
      let depth = 1
      let j = open + 1
      while (j < src.length && depth) {
        if (src[j] === '{') depth++
        else if (src[j] === '}') depth--
        j++
      }
      const body = src.slice(open + 1, j - 1)
      if (/^@(media|supports|container|layer)/.test(head)) walk(body)
      else if (!head.startsWith('@')) out.push(...splitList(head))
      i = j
    }
  }
  walk(text)
  return out
}

test('the selector scanner can fire: nested bodies, and the rule after a bodyless at-rule', () => {
  expect(selectorsOf('@import "x.css"; body{color:red}')).toEqual(['body'])
  expect(selectorsOf('@charset "utf-8";@layer a, b; .x, .f .y{} @media (hover:hover){p{}}')).toEqual(['.x', '.f .y', 'p'])
  // a comma inside :not(…) / :is(…) does not split the selector
  expect(selectorsOf('.f a:not(:disabled, [x]), b{}')).toEqual(['.f a:not(:disabled, [x])', 'b'])
})

/** Split a selector list at its top-level commas only. */
function splitList(head: string): string[] {
  const out: string[] = []
  let depth = 0
  let from = 0
  for (let k = 0; k < head.length; k++) {
    if (head[k] === '(') depth++
    else if (head[k] === ')') depth--
    else if (head[k] === ',' && depth === 0) {
      out.push(head.slice(from, k).trim())
      from = k + 1
    }
  }
  out.push(head.slice(from).trim())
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

test('pump button tokens exist in generated css', () => {
  const css = renderTokensCss()
  expect(css).toContain('--pump-off-bg:')
  expect(css).toContain('--shadow-pump-off:')
  expect(css).toContain('--shadow-pump-on:')
  expect(css).toContain('--shadow-knob:')
})

test('every colour in styles/f/*.css (outside tokens.css) comes from tokens', () => {
  const BAD_CSS_COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/i
  expect('color: #fff').toMatch(BAD_CSS_COLOUR)
  expect('box-shadow: 0 1px 3px rgba(16, 24, 40, .25)').toMatch(BAD_CSS_COLOUR)
  expect('color: var(--bad)').not.toMatch(BAD_CSS_COLOUR)
  const files = readdirSync('src/styles/f').filter((f) => f.endsWith('.css') && f !== 'tokens.css')
  const offenders: string[] = []
  for (const f of files) {
    const stripped = readFileSync(`src/styles/f/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    if (BAD_CSS_COLOUR.test(stripped)) offenders.push(f)
  }
  expect(offenders).toEqual([])
})

test('m3 fluidity motion tokens exist and scale by --m', () => {
  const css = renderTokensCss()
  expect(css).toContain('--t-enter:calc(var(--m) * .16s) cubic-bezier(.05,.7,.1,1)')
  expect(css).toContain('--t-exit:calc(var(--m) * .11s) cubic-bezier(.3,0,.8,.15)')
  expect(css).toContain('--t-panel-exit:calc(var(--m) * .18s) cubic-bezier(.3,0,.8,.15)')
  expect(css).toContain('--t-std:calc(var(--m) * .26s) cubic-bezier(.2,0,0,1)')
})
