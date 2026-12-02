import type { ShopPond } from '@/shop/useShopPonds'
import type { Level, PondView } from './pond'
import { countLevels, lastSeenText, matchSearch, shopOrder } from './overview'

function pond(id: string, name: string, level: Level | null, extra: Partial<ShopPond> = {}): ShopPond {
  return {
    id, name, deviceName: `fishpump-${id}`, customerId: null, customerTitle: null,
    view: level ? ({ level } as PondView) : null, failed: false, fw: null, lastSeen: null, ...extra,
  }
}

test('countLevels counts a pond that could not be read as offline', () => {
  const ponds = [
    pond('1', 'ก', 'bad'), pond('2', 'ข', 'warn'), pond('3', 'ค', 'ok'), pond('4', 'ง', 'ok'),
    pond('5', 'จ', 'off'), pond('6', 'ฉ', null, { failed: true }), pond('7', 'ช', null),
  ]
  expect(countLevels(ponds)).toEqual({ bad: 1, off: 3, warn: 1, ok: 2 })
})

test('shopOrder puts danger first, then offline, warnings and normal', () => {
  const ponds = [
    pond('1', 'ง', 'ok'), pond('2', 'ค', 'warn'), pond('3', 'ข', 'off'), pond('4', 'ก', 'bad'),
    pond('5', 'ก', null, { failed: true }), pond('6', 'ข', 'bad'),
  ]
  expect(shopOrder(ponds).map((p) => p.id)).toEqual(['4', '6', '5', '3', '2', '1'])
})

test('matchSearch finds by pond, customer or board name', () => {
  const p = pond('1', 'บ่อหน้าบ้าน', 'ok', { customerTitle: 'คุณสมชาย', deviceName: 'fishpump-1DE564' })
  expect(matchSearch(p, '')).toBe(true)
  expect(matchSearch(p, '  ')).toBe(true)
  expect(matchSearch(p, 'หน้าบ้าน')).toBe(true)
  expect(matchSearch(p, 'สมชาย')).toBe(true)
  expect(matchSearch(p, '1de564')).toBe(true)
  expect(matchSearch(p, 'ประพันธ์')).toBe(false)
})

test.each([
  [30_000, 'ตอนนี้'],
  [5 * 60_000, '5 นาทีที่แล้ว'],
  [2 * 3_600_000, '2 ชม. ที่แล้ว'],
  [3 * 86_400_000, '3 วันที่แล้ว'],
])('lastSeenText(%i) is %s', (ago, want) => {
  expect(lastSeenText(1_000_000_000 - ago, 1_000_000_000)).toBe(want)
})

test('lastSeenText says never for no time at all', () => {
  expect(lastSeenText(null, 1)).toBe('ไม่เคย')
})
