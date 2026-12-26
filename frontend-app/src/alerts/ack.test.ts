import { ackAlert, ackShopAlert } from './ack'
import { HttpError } from '@/tb/http'
import type { TbAlarm } from '@/tb/queries'
import { createFakeTb } from '@/test/fakeTb'

const ALARM_RULE_3: TbAlarm = {
  id: 'a3', type: 'rule_3', severity: 'MAJOR', acknowledged: false, startTs: 1, name: 'น้ำอุ่น', ruleId: 3,
  deviceId: 'd1', signal: 'pt100_temp_c', value: 29, status: 'ACTIVE', clearTs: null, shopAck: null,
}

test('ack goes to the board first, then ThingsBoard', async () => {
  const tb = createFakeTb()
  const order: string[] = []
  const rpc = tb.rpc
  tb.rpc = async (...a) => { order.push('board'); return rpc(...a) }
  const ackAlarm = tb.ackAlarm
  tb.ackAlarm = async (id) => { order.push('tb'); return ackAlarm(id) }
  expect(await ackAlert(tb, ALARM_RULE_3)).toEqual({ ok: true })
  expect(tb.rpcCalls).toEqual([{ deviceId: 'd1', method: 'alarms.ack', params: { id: 3 } }])
  expect(tb.acked).toEqual(['a3'])
  expect(order).toEqual(['board', 'tb'])
})

test('board not_found still acks on ThingsBoard', async () => {
  const tb = createFakeTb()
  tb.onRpc('alarms.ack', { ok: false, error: 'not_found', reply: { ok: false, error: 'not_found' } })
  expect(await ackAlert(tb, ALARM_RULE_3)).toEqual({ ok: true })
  expect(tb.acked).toEqual(['a3'])
})

test('a board error stops the ack and ThingsBoard is not touched', async () => {
  const tb = createFakeTb()
  tb.onRpc('alarms.ack', { ok: false, error: 'no_reply', reply: null })
  expect(await ackAlert(tb, ALARM_RULE_3)).toEqual({ ok: false, error: 'no_reply' })
  expect(tb.acked).toEqual([])
  expect(tb.rpcCalls).toHaveLength(1)
})

test('a ThingsBoard failure after the board answered is reported, not hidden', async () => {
  const tb = createFakeTb()
  tb.ackAlarm = async () => { throw new HttpError(0, null) }
  expect(await ackAlert(tb, ALARM_RULE_3)).toEqual({ ok: false, error: 'network' })
  tb.ackAlarm = async () => { throw new HttpError(500, null) }
  expect(await ackAlert(tb, ALARM_RULE_3)).toEqual({ ok: false, error: 'rpc_failed' })
})

test('an alarm with no board rule sends nothing', async () => {
  const tb = createFakeTb()
  expect((await ackAlert(tb, { ...ALARM_RULE_3, ruleId: null })).ok).toBe(false)
  expect(tb.rpcCalls).toEqual([])
  expect(tb.acked).toEqual([])
})

test('ackShopAlert records shop_ack via tb.ackShopAlarm and maps HTTP/network failures', async () => {
  const tb = createFakeTb()
  expect(await ackShopAlert(tb, ALARM_RULE_3, { id: 'u2', name: 'ช่างเอก' })).toEqual({ ok: true })
  expect(tb.shopAcked).toHaveLength(1)
  expect(tb.shopAcked[0]).toMatchObject({ alarmId: 'a3', by: { id: 'u2', name: 'ช่างเอก' } })

  tb.ackShopAlarm = async () => { throw new HttpError(0, null) }
  expect(await ackShopAlert(tb, ALARM_RULE_3, { id: 'u2', name: 'ช่างเอก' })).toEqual({ ok: false, error: 'network' })

  tb.ackShopAlarm = async () => { throw new HttpError(500, null) }
  expect(await ackShopAlert(tb, ALARM_RULE_3, { id: 'u2', name: 'ช่างเอก' })).toEqual({ ok: false, error: 'rpc_failed' })
})
