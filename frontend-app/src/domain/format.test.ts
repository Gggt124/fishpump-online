import { agoText, clockText, countdownText, durationText } from './format'

const NOW = new Date(2026, 10, 25, 15, 0, 0).getTime()

test('agoText', () => {
  expect(agoText(0)).toBe('เมื่อสักครู่')
  expect(agoText(-5000)).toBe('เมื่อสักครู่')
  expect(agoText(4_200)).toBe('4 วินาทีที่แล้ว')
  expect(agoText(59_999)).toBe('59 วินาทีที่แล้ว')
  expect(agoText(14 * 60_000 + 20_000)).toBe('14 นาทีที่แล้ว')
  expect(agoText(2 * 3_600_000 + 5)).toBe('2 ชั่วโมงที่แล้ว')
  expect(agoText(3 * 86_400_000)).toBe('3 วันที่แล้ว')
})

test('countdownText', () => {
  expect(countdownText(760)).toBe('12:40 นาที')
  expect(countdownText(5)).toBe('0:05 นาที')
  expect(countdownText(6300)).toBe('1 ชม. 45 นาที')
  expect(countdownText(7200)).toBe('2 ชม.')
  expect(countdownText(-3)).toBe('0:00 นาที')
  expect(countdownText(12.7)).toBe('0:12 นาที')
})

test('clockText is local hours and minutes', () => {
  expect(clockText(NOW)).toBe('15:00 น.')
  expect(clockText(new Date(2026, 10, 25, 9, 5).getTime())).toBe('09:05 น.')
})

test('durationText', () => {
  expect(durationText(45)).toBe('45 วินาที')
  expect(durationText(1800)).toBe('30 นาที')
  expect(durationText(90)).toBe('1 นาที 30 วินาที')
  expect(durationText(3600)).toBe('1 ชม.')
  expect(durationText(26_400)).toBe('7 ชม. 20 นาที')
})
