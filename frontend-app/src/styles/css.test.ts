import { readFileSync } from 'node:fs'

const loginCss = readFileSync('src/styles/f/login.css', 'utf8')

test('the login brand logo always fits the screen width', () => {
  expect(loginCss).toMatch(/\.f \.lg-brand \.brand-img\s*\{[^}]*width:\s*min\(6\.75rem,\s*[\d.]+vw\)/)
  expect(loginCss).toMatch(/\.f \.f-splash-logo\s*\{[^}]*width:\s*min\(8rem,\s*[\d.]+vw\)/)
})

test('a login input fills its min-height box, so the whole box takes the tap', () => {
  const inp = loginCss.match(/\.f \.lg-field-wrap \.inp input\s*\{([^}]*)\}/)![1]
  expect(inp).toMatch(/align-self:\s*stretch/)
  expect(inp).not.toMatch(/height:\s*100%/)
})

test('only the account e-mail class uses anywhere wrapping', () => {
  const base = readFileSync('src/styles/f/base.css', 'utf8')
  expect(base).toMatch(/\.f \.nb\s*\{[^}]*display:\s*inline-block/)
  expect(base).not.toMatch(/\.f \.nb\s*\{[^}]*overflow-wrap/)
})
