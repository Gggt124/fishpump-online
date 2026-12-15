import { contrast } from './contrast'

const LOGIN_TEXT_PAIRS: Array<[string, string, string, string]> = [
  ['ink on pond dark', '#f1ebdd', '#04100e', '#04100e'],
  ['mist on glass', '#b3c6c0', 'rgba(7,20,18,.72)', '#04100e'],
  ['error on glass', '#f39a8a', 'rgba(7,20,18,.72)', '#04100e'],
  ['dark text on gold CTA', '#13201d', '#c9a45c', '#04100e'],
  ['gold link on glass', '#c9a45c', 'rgba(7,20,18,.72)', '#04100e'],
]

test('contrast() follows WCAG: black on white is 21:1', () => {
  expect(contrast('#000000', '#ffffff', '#ffffff')).toBeCloseTo(21, 1)
})

test('contrast() composites a translucent background over the base', () => {
  // 50% white over black is mid grey (#808080 ≈ luminance 0.2158); white on it is about 3.98:1
  expect(contrast('#ffffff', 'rgba(255,255,255,.5)', '#000000')).toBeCloseTo(3.98, 1)
})

test.each(LOGIN_TEXT_PAIRS)('login pair "%s" is at least 4.5:1', (_name, fg, bg, base) => {
  expect(contrast(fg, bg, base)).toBeGreaterThanOrEqual(4.5)
})
