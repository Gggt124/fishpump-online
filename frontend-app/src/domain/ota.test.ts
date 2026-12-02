import { compareVersion } from './ota'

test.each([
  ['0.10.0', '0.9.1', 1],
  ['v0.4.0', '0.4.0', 0],
  ['0.3.2', '0.4.0', -1],
  ['0.4', '0.4.0', 0],
])('compareVersion(%s, %s)', (a, b, want) => {
  expect(Math.sign(compareVersion(a, b))).toBe(want)
})
