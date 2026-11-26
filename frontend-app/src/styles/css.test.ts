import { readFileSync } from 'node:fs'

const css = readFileSync('src/styles/app.css', 'utf8')
/** z-index of the rule whose selector is exactly `sel` */
const z = (sel: string): number => {
  const line = css.split('\n').find((l) => l.startsWith(`${sel} {`))
  const m = line?.match(/z-index:\s*(\d+)/)
  return m ? Number(m[1]) : NaN
}

test('every sheet and its dim area stack above the toast, so a toast button can never be tapped through a sheet', () => {
  expect(z('.ph .toast')).toBeLessThan(z('.ph .scrim'))
  expect(z('.ph .toast')).toBeLessThan(z('.ph .sheet'))
})
