import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

function topLevelPreludes(css: string): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < css.length; i++) {
    const c = css[i]
    if (c === '{') {
      if (depth === 0) out.push(css.slice(start, i).trim())
      depth++
    } else if (c === '}') {
      depth--
      if (depth === 0) start = i + 1
    } else if (c === ';' && depth === 0) {
      start = i + 1
    }
  }
  return out
}

test('every top-level block of the old CSS is the fence, a @keyframes or the @property', () => {
  for (const f of ['fp.css', 'shop.css', 'app.css']) {
    const css = readFileSync(`src/styles/legacy/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const bad = topLevelPreludes(css).filter((p) => p !== ':where(.ph, .lg)' && !p.startsWith('@keyframes') && !p.startsWith('@property'))
    expect(bad, f).toEqual([])
  }
})
