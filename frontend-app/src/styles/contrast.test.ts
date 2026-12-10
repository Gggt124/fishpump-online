import { contrast } from './contrast'
import { TEXT_PAIRS, TOKENS_DARK, TOKENS_LIGHT } from './legacy/tokens'

test('contrast() follows WCAG: black on white is 21:1', () => {
  expect(contrast('#000000', '#ffffff', '#ffffff')).toBeCloseTo(21, 1)
})

test('contrast() composites a translucent background over the base', () => {
  // 50% white over black is mid grey (#808080 ≈ luminance 0.2158); white on it is about 3.98:1
  expect(contrast('#ffffff', 'rgba(255,255,255,.5)', '#000000')).toBeCloseTo(3.98, 1)
})

test.each(TEXT_PAIRS)('%s on %s is at least 4.5:1 in light and dark', (fg, bg) => {
  expect(contrast(TOKENS_LIGHT[fg], TOKENS_LIGHT[bg], TOKENS_LIGHT.surface)).toBeGreaterThanOrEqual(4.5)
  expect(contrast(TOKENS_DARK[fg], TOKENS_DARK[bg], TOKENS_DARK.surface)).toBeGreaterThanOrEqual(4.5)
})
