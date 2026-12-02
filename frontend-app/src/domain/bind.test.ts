import type { ShopDevice } from '@/tb/client'
import { makeSnapshot } from '@/test/fakeTb'
import { bindProgress, freeBoards } from './bind'

const dev = (id: string, createdTime: number, customerId: string | null = null): ShopDevice => ({
  id, name: `fishpump-${id}`, label: null, customerId, customerTitle: customerId ? 'ลูกค้า' : null, firmwareId: null, createdTime,
})

test('bindProgress follows registered, online and first value', () => {
  expect(bindProgress(null, null)).toEqual({ registered: false, online: false, first_value: false })
  expect(bindProgress(dev('a', 1), null)).toEqual({ registered: true, online: false, first_value: false })
  const offline = makeSnapshot({ server: { active: false } }, 1)
  expect(bindProgress(dev('a', 1), offline)).toEqual({ registered: true, online: false, first_value: false })
  const online = makeSnapshot({ server: { active: true } }, 1)
  expect(bindProgress(dev('a', 1), online)).toEqual({ registered: true, online: true, first_value: false })
  const valued = makeSnapshot({ server: { active: true }, telemetry: { water_ph: 7.2 } }, 1)
  expect(bindProgress(dev('a', 1), valued)).toEqual({ registered: true, online: true, first_value: true })
})

test('freeBoards hides boards that already have a customer and puts new ones first', () => {
  const list = [dev('old1', 10), dev('given', 50, 'c1'), dev('new1', 200), dev('old2', 30), dev('new2', 300)]
  expect(freeBoards(list, 100).map((d) => d.id)).toEqual(['new2', 'new1', 'old2', 'old1'])
})
