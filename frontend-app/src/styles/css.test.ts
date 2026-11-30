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

const fp = readFileSync('src/styles/fp.css', 'utf8')

test('gauge cards in a row keep their arcs on one line: head on top, arc and range line anchored at the bottom', () => {
  expect(fp).toMatch(/\.gcard \.mtop\{[^}]*margin-bottom:auto/)
  expect(fp).toMatch(/\.gcard \.glbl\{[^}]*min-height:/)
})

test('section heads and power rows wrap instead of squeezing, and power rows collapse when the card is narrow', () => {
  expect(fp).toMatch(/\.secH\{[^}]*flex-wrap:wrap/)
  expect(fp).toMatch(/\.pwrc\{[^}]*container-type:inline-size/)
  expect(fp).toMatch(/@container[^{]*\{[^}]*\.prow/)
})
