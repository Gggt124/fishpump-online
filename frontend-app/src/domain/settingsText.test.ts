import { durationText, signalWord } from './settingsText'

test.each([[20, '20 วินาที'], [90, '1 นาที 30 วินาที'], [1800, '30 นาที'], [5400, '1 ชม. 30 นาที'], [14400, '4 ชม.']])(
  'durationText(%i) is %s',
  (s, want) => expect(durationText(s)).toBe(want),
)

test.each([[null, 'ไม่ได้ต่อ'], [0, 'ไม่ได้ต่อ'], [-55, 'สัญญาณดี'], [-60, 'สัญญาณดี'], [-65, 'สัญญาณพอใช้'], [-70, 'สัญญาณพอใช้'], [-80, 'สัญญาณอ่อน']])(
  'signalWord(%s) is %s',
  (d, want) => expect(signalWord(d).word).toBe(want),
)

test('signalWord level: off when not connected, warn when weak, ok otherwise', () => {
  expect(signalWord(null).level).toBe('off')
  expect(signalWord(-80).level).toBe('warn')
  expect(signalWord(-65).level).toBe('ok')
})
