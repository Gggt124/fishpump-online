import { readFileSync } from 'node:fs'

const css = readFileSync('src/styles/legacy/app.css', 'utf8')
/** z-index of the rule whose selector is exactly `sel` */
const z = (sel: string): number => {
  const line = css.split('\n').find((l) => l.startsWith(`${sel} {`))
  const m = line?.match(/z-index:\s*(\d+)/)
  return m ? Number(m[1]) : NaN
}

test('every sheet and its dim area stack above the toast, so a toast button can never be tapped through a sheet', () => {
  expect(z('&.ph .toast')).toBeLessThan(z('&.ph .scrim'))
  expect(z('&.ph .toast')).toBeLessThan(z('&.ph .sheet'))
})

const fp = readFileSync('src/styles/legacy/fp.css', 'utf8')

test('gauge cards in a row keep their arcs on one line: head on top, arc and range line anchored at the bottom', () => {
  expect(fp).toMatch(/\.gcard \.mtop\{[^}]*margin-bottom:auto/)
  expect(fp).toMatch(/\.gcard \.glbl\{[^}]*min-height:/)
})

test('section heads and power rows wrap instead of squeezing, and power rows collapse when the card is narrow', () => {
  expect(fp).toMatch(/\.secH\{[^}]*flex-wrap:wrap/)
  expect(fp).toMatch(/\.pwrc\{[^}]*container-type:inline-size/)
  expect(fp).toMatch(/@container[^{]*\{[^}]*\.prow/)
})

test('no new class reuses the name of the layout wrapper (.wrap is a column flexbox)', () => {
  const app = readFileSync('src/styles/legacy/app.css', 'utf8')
  expect(fp + app).not.toMatch(/[\w\]]\.wrap\b/)
  for (const f of ['src/ui/legacy/Gauge.tsx', 'src/ui/legacy/PowerCard.tsx']) expect(readFileSync(f, 'utf8')).not.toMatch(/className="[^"]*\bwrap\b/)
})

test('tab labels never wrap and stop growing past what four tabs can hold', () => {
  expect(fp).toMatch(/\.tab\{[^}]*white-space:nowrap/)
  expect(fp).toMatch(/\.tab\{[^}]*font-size:min\(\.9375rem,[\d.]+vw\)/)
})

test('the wordmark always fits the screen width', () => {
  expect(fp).toMatch(/\.mark\{[^}]*font-size:min\(3\.25rem,[\d.]+vw\)/)
  expect(fp).toMatch(/\.brand\.sm \.mark\{[^}]*font-size:min\(2\.125rem,[\d.]+vw\)/)
})

test('the gauge arc is rotated inside its svg, so the svg box stays inside the card and scales down to it', () => {
  expect(fp).toMatch(/\.rg\{[^}]*width:min\(128px,100%\)/)
  expect(fp).not.toMatch(/\.rg svg\{[^}]*rotate/)
  expect(fp).toMatch(/\.rg circle\{[^}]*transform:rotate\(135deg\)[^}]*transform-box:fill-box/)
})

test('an input fills its min-height box, so the whole box takes the tap', () => {
  const app = readFileSync('src/styles/legacy/app.css', 'utf8')
  const lc = app.match(/\.lc input \{([^}]*)\}/)![1]
  expect(lc).toMatch(/align-self:\s*stretch/)
  expect(lc).not.toMatch(/height:\s*100%/)
  expect(fp).toMatch(/\.stepper button\{[^}]*align-self:stretch/)
})

test('the meter fault word is right-aligned like the watt value, in the wide row and in the collapsed one', () => {
  expect(fp).not.toMatch(/\.prow \.pfault\{[^}]*text-align:left/)
  expect(fp).not.toMatch(/@container[^{]*\{[^@]*\.pfault\{[^}]*text-align:left/)
})

test('only the account e-mail may break anywhere; Thai phrases keep their own line breaks', () => {
  expect(fp).toMatch(/\.mail\{[^}]*overflow-wrap:anywhere/)
  expect(fp).not.toMatch(/\.nb\{[^}]*overflow-wrap/)
  expect(fp).not.toMatch(/\.nb\{[^}]*max-width/)
})

test('shop.css has no hex colours and no px font sizes', () => {
  const shop = readFileSync('src/styles/legacy/shop.css', 'utf8')
  expect(shop).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  expect(shop).not.toMatch(/font-size:\s*[\d.]+px/)
})

test('the cooling curve table is stacked at every width and is not held open by the 880 px table minimum', () => {
  const shop = readFileSync('src/styles/legacy/shop.css', 'utf8')
  // it sits in a third-width column on a computer: a table 880 px wide pushed the page sideways (e2e L8)
  expect(shop).toMatch(/\.tbl\.cpts\{[^}]*min-width:0/)
  const media = shop.indexOf('@media (max-width:640px){\n  .cpts')
  expect(media, 'the stacked rules are not inside the phone media query').toBe(-1)
  expect(shop).toMatch(/\.cpts tbody,\.cpts tr,\.cpts td\{display:block/)
})

test('the value cell of a key/value row never reuses the big-number class .val', () => {
  const shop = readFileSync('src/styles/legacy/shop.css', 'utf8')
  expect(shop).not.toMatch(/\.kv \.val\b/)
  expect(readFileSync('src/screens/shop/AddPondScreen.tsx', 'utf8')).not.toMatch(/className="val"/)
  expect(shop).toMatch(/\.kv \.kvv\{[^}]*flex-wrap:wrap/)
})
