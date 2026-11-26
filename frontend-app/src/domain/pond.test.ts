import { makeSnapshot } from '@/test/fakeTb'
import type { TbAlarm } from '@/tb/client'
import { derivePond, sortPonds } from './pond'

const NOW = new Date(2026, 10, 25, 15, 0, 0).getTime()

const RULES = [
  { id: 1, name: 'pH ผิดช่วง', signal: 'water_ph', condition: 'outside', lo: 7.0, hi: 8.2, enabled: true },
  { id: 2, name: 'น้ำร้อน', signal: 'pt100_temp_c', condition: 'outside', lo: 24, hi: 28, enabled: true },
]

const HEALTHY = {
  pt100_temp_c: 26.4, pt100_fault: false, water_temp_c: 25.9, water_ph: 7.6,
  relay1_on: true, pump_phase: 'on', pump_countdown_sec: 760,
  dry_run_state: 'monitoring', dry_run_trips: 0, dry_run_max_retries: 3, flow_on: true,
  cooling_mode_name: 'auto', cooling_on: true, cooling_fault_code: 'none',
  wash_running: false, wash_countdown_sec: 6300, pump_power_w: 180, chiller_power_w: 620,
}

function snap(tel: Record<string, unknown> = {}, opts: { active?: boolean; rules?: unknown; ts?: number } = {}) {
  return makeSnapshot(
    {
      telemetry: { ...HEALTHY, ...tel },
      client: { alarm_rules: opts.rules === undefined ? RULES : opts.rules },
      server: { active: opts.active ?? true },
    },
    opts.ts ?? NOW - 4000,
  )
}

const alarm = (a: Partial<TbAlarm>): TbAlarm => ({
  id: 'a', type: 'rule_9', severity: 'WARNING', acknowledged: false, startTs: NOW - 60_000, name: 'เรื่อง', ruleId: 9, ...a,
})

test('ok', () => {
  const v = derivePond(snap(), [], NOW)
  expect(v).toMatchObject({ level: 'ok', title: 'ปลาปลอดภัย', detail: 'ทุกค่าปกติ ไม่มีเรื่องต้องทำ', online: true, stale: false, noData: false })
  expect(v.lastTs).toBe(NOW - 4000)
  expect(v.temp).toMatchObject({ value: 26.4, unit: '°C', range: [24, 28], rangeSet: true, scale: [20, 32], level: 'ok' })
  expect(v.ph).toMatchObject({ value: 7.6, unit: 'pH', range: [7, 8.2], rangeSet: true, scale: [6, 9], level: 'ok' })
  expect(v.powerW).toEqual({ pump: 180, chiller: 620 })
  expect(v.pump.state).toBe('ทำงาน')
})

test('offline', () => {
  const v = derivePond(snap({}, { active: false, ts: NOW - 14 * 60_000 }), [], NOW)
  expect(v).toMatchObject({ level: 'off', title: 'ติดต่อบ่อไม่ได้', detail: 'ข้อมูลล่าสุดเมื่อ 14 นาทีที่แล้ว', online: false })
  for (const t of [v.pump, v.cool, v.wash, v.guard]) {
    expect(t.level).toBe('off')
    expect(t.state).toBe('ไม่ทราบ')
    expect(t.action).toBeNull()
  }
  expect(v.pump.sub).toBe('ล่าสุด: ทำงาน')
  expect(v.temp.stale).toBe(true)
})

test('offline wins over a locked pump', () => {
  expect(derivePond(snap({ dry_run_state: 'locked' }, { active: false }), [], NOW).level).toBe('off')
})

test('dry run locked is danger', () => {
  const v = derivePond(snap({ dry_run_state: 'locked', dry_run_trips: 3, relay1_on: false }), [], NOW)
  expect(v).toMatchObject({
    level: 'bad', title: 'ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก', dryRunLocked: true,
    detail: 'น้ำไม่ไหลผ่านปั๊ม ระบบลองเปิดเองครบ 3 ครั้งแล้วไม่สำเร็จ จึงล็อกไว้กันปั๊มไหม้',
  })
})

test('a critical alarm other than the dry-run one is danger', () => {
  const a = alarm({ severity: 'CRITICAL', name: 'ปั๊มน้ำไม่ทำงานตามคำสั่ง', type: 'rule_6', ruleId: 6 })
  const v = derivePond(snap(), [a], NOW)
  expect(v).toMatchObject({ level: 'bad', title: 'ต้องแก้ตอนนี้: ปั๊มน้ำไม่ทำงานตามคำสั่ง', dangerAlarm: a, dryRunLocked: false })
})

test('the dry-run alarm while locked is not counted twice', () => {
  const a = alarm({ severity: 'CRITICAL', name: 'ปั๊มน้ำเดินแห้ง', type: 'rule_65001', ruleId: 65001 })
  const v = derivePond(snap({ dry_run_state: 'locked' }), [a], NOW)
  expect(v.dangerAlarm).toBeNull()
  expect(v.title).toBe('ต้องแก้ตอนนี้: ปั๊มน้ำถูกล็อก')
})

test('a warning alarm is warn with its name', () => {
  const v = derivePond(snap(), [alarm({ name: 'pH ผิดช่วง' })], NOW)
  expect(v).toMatchObject({ level: 'warn', title: 'ต้องดู', detail: 'pH ผิดช่วง' })
})

test('an info alarm changes nothing', () => {
  expect(derivePond(snap(), [alarm({ severity: 'INDETERMINATE' })], NOW).level).toBe('ok')
})

test('dry run waiting is warn', () => {
  const v = derivePond(snap({ dry_run_state: 'waiting' }), [], NOW)
  expect(v).toMatchObject({ level: 'warn', detail: 'ปั๊มน้ำรอลองใหม่ หลังน้ำไม่ไหล' })
})

test('warm water is warn', () => {
  const v = derivePond(snap({ pt100_temp_c: 28.94 }), [], NOW)
  expect(v).toMatchObject({ level: 'warn', title: 'ต้องดู', detail: 'น้ำอุ่นกว่าปกติ · 28.9°' })
  expect(v.temp.level).toBe('warn')
})

test('cold water and a low pH are warn', () => {
  expect(derivePond(snap({ pt100_temp_c: 23.1 }), [], NOW).detail).toBe('น้ำเย็นกว่าปกติ · 23.1°')
  expect(derivePond(snap({ water_ph: 6.84 }), [], NOW).detail).toBe('ค่า pH ต่ำกว่าปกติ · 6.8')
  expect(derivePond(snap({ water_ph: 8.6 }), [], NOW).detail).toBe('ค่า pH สูงกว่าปกติ · 8.6')
})

test('no rule uses the default range and says it is not set', () => {
  const v = derivePond(snap({}, { rules: [] }), [], NOW)
  expect(v.temp).toMatchObject({ range: [24, 28], rangeSet: false })
  expect(v.ph).toMatchObject({ range: [7, 8.2], rangeSet: false })
})

test('a disabled or non-outside rule is not a range', () => {
  const rules = [
    { id: 1, signal: 'water_ph', condition: 'outside', lo: 6.5, hi: 8.5, enabled: false },
    { id: 2, signal: 'pt100_temp_c', condition: 'above', threshold: 32, enabled: true },
  ]
  const v = derivePond(snap({}, { rules }), [], NOW)
  expect(v.ph.rangeSet).toBe(false)
  expect(v.temp.rangeSet).toBe(false)
})

test('alarm_rules sent as an object with alarm_rules inside also works', () => {
  expect(derivePond(snap({}, { rules: { alarm_rules: RULES } }), [], NOW).ph.rangeSet).toBe(true)
})

test('no telemetry is not ok', () => {
  const v = derivePond(makeSnapshot({ server: { active: true } }, NOW), [], NOW)
  expect(v.noData).toBe(true)
  expect(v.level).not.toBe('ok')
  expect(v.title).toBe('ยังไม่มีข้อมูลจากบอร์ด')
  expect(v.temp.value).toBeNull()
  expect(v.temp.level).toBe('none')
  expect(v.powerW).toEqual({ pump: null, chiller: null })
})

test('pt100 is used for temperature unless it has a fault', () => {
  expect(derivePond(snap(), [], NOW).temp.value).toBe(26.4)
  expect(derivePond(snap({ pt100_fault: true }), [], NOW).temp.value).toBe(25.9)
  const noPt = snap()
  delete noPt.telemetry.pt100_temp_c
  expect(derivePond(noPt, [], NOW).temp.value).toBe(25.9)
})

test('values older than 90 s are stale while online', () => {
  const v = derivePond(snap({}, { ts: NOW - 120_000 }), [], NOW)
  expect(v.stale).toBe(true)
  expect(v.online).toBe(true)
  expect(v.temp.stale).toBe(true)
  expect(v.pump.action).toBe('stop')
})

test('a text value where a number belongs is no value', () => {
  expect(derivePond(snap({ water_ph: 'nan' }), [], NOW).ph.value).toBeNull()
})

test('sortPonds puts bad, warn, off, ok in that order, then by name', () => {
  const p = (name: string, level: 'ok' | 'warn' | 'bad' | 'off') => ({ name, view: { level } as never })
  const out = sortPonds([p('ข', 'ok'), p('ก', 'ok'), p('ค', 'off'), p('ง', 'warn'), p('จ', 'bad')])
  expect(out.map((x) => x.name)).toEqual(['จ', 'ง', 'ค', 'ก', 'ข'])
})

test('with no telemetry the tiles say so and cannot be pressed', () => {
  const v = derivePond(makeSnapshot({ server: { active: true } }, NOW), [], NOW)
  for (const t of [v.pump, v.cool, v.wash, v.guard]) {
    expect(t).toEqual({ level: 'idle', state: 'ไม่ทราบ', sub: 'ยังไม่มีข้อมูล', action: null })
  }
})

describe('stale values while ThingsBoard still says active', () => {
  const OLD = NOW - 120_000 // 14:58 when NOW is 15:00

  test('are not called safe', () => {
    const v = derivePond(snap({}, { ts: OLD }), [], NOW)
    expect(v).toMatchObject({ level: 'warn', title: 'ค่าเก่า ยังไม่รู้สถานะตอนนี้', detail: 'ข้อมูลล่าสุดเมื่อ 14:58 น.' })
  })

  test('say when the phone itself has no link', () => {
    const v = derivePond(snap({}, { ts: OLD }), [], NOW, { linkUp: false })
    expect(v.detail).toBe('มือถือเชื่อมต่อไม่ได้ ข้อมูลล่าสุดเมื่อ 14:58 น.')
  })

  test('a locked pump is still danger', () => {
    expect(derivePond(snap({ dry_run_state: 'locked' }, { ts: OLD }), [], NOW).level).toBe('bad')
  })

  test('tiles carry the old-value time, keep their action and stop claiming a live countdown', () => {
    const v = derivePond(snap({}, { ts: OLD }), [], NOW)
    expect(v.pump).toMatchObject({ level: 'ok', state: 'ทำงาน', sub: 'ค่าเก่า · 14:58 น.', action: 'stop', stale: true })
    expect(v.cool).toMatchObject({ sub: 'ค่าเก่า · 14:58 น.', stale: true })
  })
})

test('a missing temperature next to other data is not ok', () => {
  const s = snap({ pt100_temp_c: undefined, water_temp_c: undefined })
  delete s.telemetry.pt100_temp_c
  delete s.telemetry.water_temp_c
  expect(derivePond(s, [], NOW)).toMatchObject({ level: 'warn', title: 'ต้องดู', detail: 'ยังไม่มีค่าอุณหภูมิน้ำ' })
})

test('a missing pH next to other data is not ok', () => {
  const s = snap()
  delete s.telemetry.water_ph
  expect(derivePond(s, [], NOW).detail).toBe('ยังไม่มีค่า pH')
})

describe('the phone lost its live link (fresh values, socket down)', () => {
  test('never says the fish are safe: it does not know the state now', () => {
    const v = derivePond(snap(), [], NOW, { linkUp: false, linkLost: true })
    expect(v.title).toBe('ค่าเก่า ยังไม่รู้สถานะตอนนี้')
    expect(v.level).toBe('warn')
    expect(v.detail).toContain('มือถือเชื่อมต่อไม่ได้')
  })
  test('with the link up it is still ok', () => {
    expect(derivePond(snap(), [], NOW, { linkUp: true, linkLost: false }).title).toBe('ปลาปลอดภัย')
  })
  test('a known danger is still shown as danger', () => {
    const v = derivePond(snap({ dry_run_state: 'locked' }), [], NOW, { linkUp: false, linkLost: true })
    expect(v.level).toBe('bad')
  })
})

describe('the dry-run alarm after an unlock', () => {
  const dryAlarm = { id: 'a1', type: 'rule_65001', severity: 'CRITICAL', name: 'ปั๊มเดินแห้ง', startTs: NOW - 60_000, acknowledged: false, cleared: false } as unknown as TbAlarm
  test('a board that says monitoring is not in danger even if the old alarm is still listed', () => {
    const v = derivePond(snap({ dry_run_state: 'monitoring' }), [dryAlarm], NOW)
    expect(v.level).not.toBe('bad')
    expect(v.dangerAlarm).toBeNull()
    expect(v.title).toBe('ปลาปลอดภัย')
  })
  test('an old board that sends only the alarm is still in danger', () => {
    const t = { ...HEALTHY } as Record<string, unknown>
    delete t.dry_run_state
    const v = derivePond(makeSnapshot({ telemetry: t, client: { alarm_rules: RULES }, server: { active: true } }, NOW - 4000), [dryAlarm], NOW)
    expect(v.level).toBe('bad')
  })
})
