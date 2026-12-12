import { clockText } from '@/domain/format'
import { derivePond } from '@/domain/pond'
import { okSnapshot } from '@/test/snapshots'
import { heroText, statusLine } from './pondText'

const NOW = Date.now()

test('the hero says the phone lost its link, with the last time, not that all is well', () => {
  const view = derivePond(okSnapshot(NOW), [], NOW, { linkUp: false, linkLost: true })
  const hero = heroText(view, NOW)
  expect(hero.detail).toContain(`ข้อมูลล่าสุดเมื่อ ${clockText(NOW - 4000)}`)
  expect(`${hero.title} ${hero.detail}`).not.toMatch(/ปลาปลอดภัย|ออนไลน์/)
  expect(statusLine(view)).toBe('ต้องดู')
})

test('the hero says all is well, with how old the values are, while the link is up', () => {
  const view = derivePond(okSnapshot(NOW), [], NOW, { linkUp: true })
  expect(heroText(view, NOW)).toEqual({ title: 'ปลาปลอดภัย · ทุกค่าปกติ', detail: 'อัปเดตเมื่อ 4 วินาทีที่แล้ว' })
  expect(statusLine(view)).toBe('ปกติ')
})

test('a board that is offline keeps its offline hero even when the phone link is lost too', () => {
  const s = okSnapshot(NOW)
  s.server.active = { ts: NOW, value: false }
  const view = derivePond(s, [], NOW, { linkUp: false, linkLost: true })
  const hero = heroText(view, NOW)
  expect(hero.title).toBe('บอร์ดไม่ตอบ')
  expect(hero.detail).toContain(clockText(NOW - 4000))
  expect(statusLine(view)).toBe('ออฟไลน์')
})

test('the hero never says "เมื่อ เมื่อสักครู่" when the values are under a second old', () => {
  const s = okSnapshot(NOW)
  for (const v of Object.values(s.telemetry)) v.ts = NOW - 200
  const view = derivePond(s, [], NOW, { linkUp: true })
  expect(heroText(view, NOW).detail).toBe('อัปเดตเมื่อสักครู่')
})
