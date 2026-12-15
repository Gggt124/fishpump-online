import { readFileSync } from 'node:fs'

const loginCss = readFileSync('src/styles/login.css', 'utf8')

test('the login wordmark always fits the screen width', () => {
  expect(loginCss).toMatch(/\.lg \.mark\s*\{[^}]*font-size:\s*min\(3\.25rem,\s*[\d.]+vw\)/)
  expect(loginCss).toMatch(/\.lg \.brand\.sm \.mark\s*\{[^}]*font-size:\s*min\(2\.125rem,\s*[\d.]+vw\)/)
})

test('a login input fills its min-height box, so the whole box takes the tap', () => {
  const lc = loginCss.match(/\.lg \.lc input\s*\{([^}]*)\}/)![1]
  expect(lc).toMatch(/align-self:\s*stretch/)
  expect(lc).not.toMatch(/height:\s*100%/)
})

test('only the account e-mail class uses anywhere wrapping', () => {
  const base = readFileSync('src/styles/f/base.css', 'utf8')
  expect(base).toMatch(/\.f \.nb\s*\{[^}]*display:\s*inline-block/)
  expect(base).not.toMatch(/\.f \.nb\s*\{[^}]*overflow-wrap/)
})
