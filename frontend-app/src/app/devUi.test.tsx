import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const UI = join(__dirname, '..', 'ui')

/** Ruling R4: the parts are the `export function [A-Z]…` in src/ui/*.tsx (not legacy/, not icons.gen.ts, not use* hooks). */
function parts(): string[] {
  return readdirSync(UI)
    .filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))
    .flatMap((f) => [...readFileSync(join(UI, f), 'utf8').matchAll(/^export function ([A-Z]\w*)/gm)].map((m) => m[1]))
}

test('every exported ui part appears on /_ui', () => {
  const gallery = readFileSync(join(__dirname, 'devUi.sections.tsx'), 'utf8')
  const names = parts()
  expect(names.length).toBeGreaterThan(50)
  // rendered as an element, not only named in a comment
  const missing = names.filter((n) => !new RegExp(`<${n}[\\s/>]`).test(gallery))
  expect(missing).toEqual([])
})
