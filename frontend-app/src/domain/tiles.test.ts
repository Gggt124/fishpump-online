import { makeSnapshot } from '@/test/fakeTb'
import { coolTile, guardTile, pumpTile, washTile } from './tiles'

const NOW = new Date(2026, 10, 25, 15, 0, 0).getTime()
const T = (v: Record<string, unknown>, ts = NOW) => makeSnapshot({ telemetry: v }, ts).telemetry

describe('pump tile', () => {
  test('locked says what to do, not the time of the last report (the board resends the state every 30 s)', () => {
    const at = new Date(2026, 10, 25, 14, 2).getTime()
    expect(pumpTile(T({ dry_run_state: 'locked', relay1_on: false }, at), NOW)).toEqual({
      level: 'bad', state: 'ล็อกอยู่', sub: 'ต้องปลดล็อกก่อนเปิด', action: 'open',
    })
  })

  test('timed stop counts from the value time', () => {
    // 1800 s left at 14:42 -> resumes 15:12
    const at = new Date(2026, 10, 25, 14, 42).getTime()
    expect(pumpTile(T({ pump_resume_sec: 1800, relay1_on: false }, at), NOW)).toEqual({
      level: 'idle', state: 'หยุดชั่วคราว', sub: 'เปิดเองเวลา 15:12 น.', action: 'start',
    })
  })

  test('a timed stop that meets a dry-run wait never offers start', () => {
    // wait 600 s at 14:50 -> 5 min left at 14:55 -> 15:00
    const at = new Date(2026, 10, 25, 14, 50).getTime()
    const now = new Date(2026, 10, 25, 14, 55).getTime()
    expect(pumpTile(T({ pump_resume_sec: 1800, relay1_on: false, dry_run_state: 'wait', dry_run_wait_sec: 600 }, at), now)).toEqual({
      level: 'warn', state: 'หยุดชั่วคราว', sub: 'รอลองใหม่ถึง 15:00 น.', action: 'open',
    })
  })

  test('a timed stop in a dry-run wait with no wait time left still never offers start', () => {
    const t = pumpTile(T({ pump_resume_sec: 1800, relay1_on: false, dry_run_state: 'wait', dry_run_wait_sec: 0 }), NOW)
    expect(t.action).toBe('open')
    expect(t.level).toBe('warn')
  })

  test('running in the on phase counts down to the rest', () => {
    expect(pumpTile(T({ relay1_on: true, pump_phase: 'ON', pump_countdown_sec: 770 }, NOW - 10_000), NOW)).toEqual({
      level: 'ok', state: 'ทำงาน', sub: 'พักในอีก 12:40 นาที', action: 'stop',
    })
  })

  test('running with no timer phase', () => {
    expect(pumpTile(T({ relay1_on: true, pump_phase: 'IDLE' }), NOW)).toEqual({
      level: 'ok', state: 'ทำงาน', sub: 'เปิดอยู่', action: 'stop',
    })
  })

  test('resting in the off phase', () => {
    expect(pumpTile(T({ relay1_on: false, pump_phase: 'OFF', pump_countdown_sec: 6300 }), NOW)).toEqual({
      level: 'idle', state: 'พัก', sub: 'เปิดในอีก 1 ชม. 45 นาที', action: 'start',
    })
  })

  test('stopped', () => {
    expect(pumpTile(T({ relay1_on: false, pump_phase: 'IDLE' }), NOW)).toEqual({
      level: 'idle', state: 'หยุดอยู่', sub: 'แตะเพื่อเปิด', action: 'start',
    })
  })

  test('idle with a stale countdown shows no countdown', () => {
    expect(pumpTile(T({ relay1_on: false, pump_phase: 'IDLE', pump_countdown_sec: 0 }), NOW).sub).toBe('แตะเพื่อเปิด')
  })

  test('off phase with 0 seconds left shows no countdown', () => {
    expect(pumpTile(T({ relay1_on: false, pump_phase: 'OFF', pump_countdown_sec: 0 }), NOW).sub).toBe('รอรอบเปิด')
  })

  test('on phase with 0 seconds left shows no countdown', () => {
    expect(pumpTile(T({ relay1_on: true, pump_phase: 'ON', pump_countdown_sec: 0 }), NOW).sub).toBe('เปิดอยู่')
  })

  test('a lowercase phase still reads the same', () => {
    expect(pumpTile(T({ relay1_on: false, pump_phase: 'off', pump_countdown_sec: 6300 }), NOW).sub).toBe('เปิดในอีก 1 ชม. 45 นาที')
  })

  describe('while the board schedule is running', () => {
    test('a dry-run wait with a countdown can be stopped', () => {
      expect(pumpTile(T({ relay1_on: false, pump_phase: 'IDLE', pump_is_running: true, dry_run_state: 'wait', dry_run_wait_sec: 300 }, NOW - 60_000), NOW)).toEqual({
        level: 'warn', state: 'รอลองใหม่', sub: 'บอร์ดจะลองเปิดเองในอีก 4:00 นาที', action: 'stop',
      })
    })

    test('a dry-run wait the owner stopped (not running) promises no retry and offers no start', () => {
      const at = new Date(2026, 10, 25, 14, 50).getTime()
      const now = new Date(2026, 10, 25, 14, 55).getTime()
      expect(pumpTile(T({ relay1_on: false, pump_phase: 'IDLE', pump_is_running: false, pump_resume_sec: 0, dry_run_state: 'wait', dry_run_wait_sec: 600 }, at), now)).toEqual({
        level: 'warn', state: 'หยุดอยู่', sub: 'เปิดได้หลัง 15:00 น.', action: 'open',
      })
    })

    test('a stopped dry-run wait with no time left says it opens when the wait ends', () => {
      expect(pumpTile(T({ relay1_on: false, pump_is_running: false, dry_run_state: 'wait', dry_run_wait_sec: 0 }), NOW)).toEqual({
        level: 'warn', state: 'หยุดอยู่', sub: 'เปิดได้เมื่อครบเวลารอ', action: 'open',
      })
    })

    test('a dry-run wait with a countdown on a running schedule is unchanged', () => {
      expect(pumpTile(T({ relay1_on: false, pump_is_running: true, dry_run_state: 'wait', dry_run_wait_sec: 300 }), NOW)).toMatchObject({
        state: 'รอลองใหม่', action: 'stop',
      })
    })

    test('a dry-run wait with nothing left can still be stopped', () => {
      expect(pumpTile(T({ relay1_on: false, dry_run_state: 'wait', dry_run_wait_sec: 0 }), NOW)).toEqual({
        level: 'warn', state: 'รอลองใหม่', sub: 'บอร์ดจะลองเปิดเองอีกครั้ง', action: 'stop',
      })
    })

    test('a rest phase of a running schedule shows the countdown and can be stopped', () => {
      expect(pumpTile(T({ relay1_on: false, pump_phase: 'OFF', pump_is_running: true, pump_countdown_sec: 60, dry_run_state: 'monitor' }), NOW)).toEqual({
        level: 'idle', state: 'พัก', sub: 'เปิดในอีก 1:00 นาที', action: 'stop',
      })
    })

    test('a running schedule between phases (IDLE) can be stopped', () => {
      expect(pumpTile(T({ relay1_on: false, pump_phase: 'IDLE', pump_is_running: true }), NOW)).toEqual({
        level: 'idle', state: 'พัก', sub: 'รอรอบเปิด', action: 'stop',
      })
    })

    test('not running and IDLE still starts', () => {
      expect(pumpTile(T({ relay1_on: false, pump_phase: 'IDLE', pump_is_running: false }), NOW).action).toBe('start')
    })

    test('a locked pump still opens the detail page', () => {
      expect(pumpTile(T({ relay1_on: false, pump_is_running: true, dry_run_state: 'locked' }), NOW).action).toBe('open')
    })
  })

  test('a zero resume time is not a timed stop', () => {
    expect(pumpTile(T({ pump_resume_sec: 0, relay1_on: false }), NOW).state).toBe('หยุดอยู่')
  })
})

describe('cooling tile', () => {
  test.each([
    ['read_failed', 'เซนเซอร์อุณหภูมิเสีย'],
    ['out_of_range', 'เซนเซอร์อุณหภูมิเสีย'],
    ['config_invalid', 'ค่าตั้งความเย็นผิด ติดต่อร้าน'],
    ['something_new', 'ความเย็นมีปัญหา'],
  ])('a %s fault code warns and says what is wrong', (code, sub) => {
    expect(coolTile(T({ cooling_fault_code: code, cooling_mode_name: 'auto' }))).toEqual({
      level: 'warn', state: 'ระวัง', sub, action: 'open',
    })
  })
  test('force_off', () => {
    expect(coolTile(T({ cooling_fault_code: 'none', cooling_mode_name: 'force_off' }))).toEqual({
      level: 'idle', state: 'ปิดไว้', sub: 'ไม่ทำความเย็นจนกว่าจะเปลี่ยนกลับ', action: 'open',
    })
  })
  test('test mode', () => {
    expect(coolTile(T({ cooling_mode_name: 'test' }))).toMatchObject({ level: 'warn', state: 'ร้านกำลังทดสอบ' })
  })
  test('test_on is the log word, not an uplinked one', () => {
    expect(coolTile(T({ cooling_mode_name: 'test_on', cooling_on: false }))).toMatchObject({ state: 'พัก' })
  })
  test('auto and cooling', () => {
    expect(coolTile(T({ cooling_mode_name: 'auto', cooling_on: true }))).toEqual({
      level: 'ok', state: 'ทำงาน', sub: 'อัตโนมัติ กำลังทำความเย็น', action: 'open',
    })
  })
  test('auto and resting', () => {
    expect(coolTile(T({ cooling_mode_name: 'auto', cooling_on: false }))).toEqual({
      level: 'idle', state: 'พัก', sub: 'อัตโนมัติ น้ำเย็นพอแล้ว', action: 'open',
    })
  })
})

describe('wash tile', () => {
  test('washing now: running with phase ON', () => {
    expect(washTile(T({ wash_running: true, wash_phase: 'ON', wash_countdown_sec: 120 }), NOW)).toEqual({
      level: 'ok', state: 'กำลังล้าง', sub: 'เสร็จในอีก 2:00 นาที', action: 'open',
    })
  })
  test('running with phase OFF is waiting for the next round, not washing', () => {
    expect(washTile(T({ wash_running: true, wash_phase: 'OFF', wash_countdown_sec: 6300 }), NOW)).toEqual({
      level: 'idle', state: 'รอรอบถัดไป', sub: 'รอบถัดไปในอีก 1 ชม. 45 นาที', action: 'open',
    })
  })
  test('waiting with 0 seconds left is not a countdown', () => {
    expect(washTile(T({ wash_running: true, wash_phase: 'OFF', wash_countdown_sec: 0 }), NOW).sub).toBe('ยังไม่มีเวลานับถอยหลัง')
  })
  test('washTile stopped says หยุด · แตะเพื่อเริ่มรอบ', () => {
    expect(washTile(T({ wash_running: false, wash_phase: 'IDLE', wash_countdown_sec: 0 }), NOW)).toEqual({
      level: 'idle', state: 'หยุด', sub: 'แตะเพื่อเริ่มรอบ', action: 'open',
    })
  })
  test('no wash keys: ไม่ทราบ, never a state it was not told', () => {
    expect(washTile(T({}), NOW)).toEqual({ level: 'idle', state: 'ไม่ทราบ', sub: 'ยังไม่มีข้อมูล', action: 'open' })
  })
})

describe('guard tile', () => {
  test('monitoring with flow', () => {
    expect(guardTile(T({ dry_run_state: 'monitor', flow_on: true }), NOW)).toEqual({
      level: 'ok', state: 'เฝ้าอยู่', sub: 'น้ำไหลผ่านปั๊มปกติ', action: 'open',
    })
  })
  test('monitor without flow while the pump is on', () => {
    expect(guardTile(T({ dry_run_state: 'monitor', flow_on: false, relay1_on: true }), NOW).sub).toBe('ยังไม่เห็นน้ำไหล')
  })
  test('monitor with the pump off waits for the pump', () => {
    expect(guardTile(T({ dry_run_state: 'monitor', flow_on: false, relay1_on: false }), NOW)).toEqual({
      level: 'ok', state: 'เฝ้าอยู่', sub: 'รอปั๊มเปิด', action: 'open',
    })
  })
  test('the old log words are not board words', () => {
    expect(guardTile(T({ dry_run_state: 'monitoring' }), NOW).state).toBe('ไม่ทราบ')
    expect(guardTile(T({ dry_run_state: 'waiting' }), NOW).state).toBe('ไม่ทราบ')
  })
  test('waiting', () => {
    expect(guardTile(T({ dry_run_state: 'wait', dry_run_wait_sec: 300, dry_run_trips: 1, dry_run_max_retries: 3 }), NOW)).toEqual({
      level: 'warn', state: 'รอลองใหม่', sub: 'อีก 5:00 นาที · ครั้งที่ 1 จาก 3', action: 'open',
    })
  })
  test('locked', () => {
    expect(guardTile(T({ dry_run_state: 'locked', dry_run_trips: 3, dry_run_max_retries: 3 }), NOW)).toEqual({
      level: 'bad', state: 'ตัดปั๊มแล้ว', sub: 'ครบ 3 จาก 3 ครั้ง', action: 'open',
    })
  })
  test('disabled warns', () => {
    expect(guardTile(T({ dry_run_state: 'disabled' }), NOW)).toEqual({
      level: 'warn', state: 'ปิดอยู่', sub: 'ปั๊มไม่มีตัวกันเดินแห้ง ติดต่อร้าน', action: 'open',
    })
  })
})
