import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { createFakeNotify } from '@/test/fakeNotify'
import { createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { renderApp } from '@/test/renderApp'

const CFG_PUMP = {
  water_set1_on: 1800,
  water_set1_off: 1800,
  water_set2_on: 600,
  water_set2_off: 3000,
  water_set1_start_phase: 'on',
  water_set2_start_phase: 'off',
  water_auto_start: true,
  relay1_polarity: 'active_low',
  wash_on: 180,
  wash_off: 14400,
  wash_start_phase: 'on',
  wash_auto_start: true,
}

const RULES = [
  { id: 1, name: 'น้ำร้อน', signal: 'pt100_temp_c', condition: 'outside', lo: 24, hi: 28, enabled: true, severity: 'CRITICAL', delay_sec: 300 },
  { id: 2, name: 'pH', signal: 'water_ph', condition: 'outside', lo: 7.0, hi: 8.2, enabled: true, severity: 'WARNING', delay_sec: 300 },
]

function makeTb(overrides: Parameters<typeof createFakeTb>[0] = {}) {
  const tb = createFakeTb({
    shop: { name: 'ร้านปลาคราฟ', phone: '0812345678', since: 'ต.ค. 2568', hours: '09:00–18:00', afterHours: '24 ชม.' },
    snapshots: {
      d1: makeSnapshot(
        {
          telemetry: { pump_active_set: 1, wifi_rssi_dbm: -55 },
          client: {
            alarm_rules: RULES,
            cfg_pump: CFG_PUMP,
            cfg_protection: { pump: { enabled: true } },
            wifi: { ssid: 'Home-Net' },
            tb_link: { fw_version: '0.5.0' },
          },
          server: { active: true, tech: { name: 'ช่างเอ', phone: '0891112222' } },
        },
        Date.now(),
      ),
    },
    ...overrides,
  })
  tb.settings = { fishpump: { unitPrice: 5, theme: 'light', textSize: 'normal', onboarded_at: 1_700_000_000_000 } }
  return tb
}

function makeNotify() {
  return createFakeNotify({
    peopleByDevice: {
      d1: [
        { id: 'u1', name: 'สมชาย', role: 'customer', telegram: 'linked' },
        { id: 'u2', name: 'สมศรี', role: 'family', telegram: 'none' },
      ],
    },
  })
}

describe('SettingsScreen hub and desktop SettingsShell (F)', () => {
  test('phone hub renders 3 groups with live board sublines and footer versions', async () => {
    const tb = makeTb()
    renderApp(tb, '/settings', { layout: 'phone', notify: makeNotify() })

    expect(await screen.findByRole('heading', { name: 'ตั้งค่า', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('บัญชี')).toBeInTheDocument()
    expect(await screen.findByText('บ่อ · บ่อหน้าบ้าน')).toBeInTheDocument()
    expect(screen.getByText('แอป')).toBeInTheDocument()

    expect(await screen.findByText(/24–28°.*pH 7\.0–8\.2/)).toBeInTheDocument()
    expect(screen.getByText(/เปิด 30 นาที · พัก 30 นาที/)).toBeInTheDocument()
    expect(screen.getByText(/ล้าง 3 นาที · เว้น 4 ชม\./)).toBeInTheDocument()
    expect(screen.getByText(/เปิดอยู่ · ช่างตั้งไว้/)).toBeInTheDocument()
    expect(screen.getByText(/Home-Net/)).toBeInTheDocument()
    expect(screen.getByText(/2 คน/)).toBeInTheDocument()
    expect(screen.getByText(/ร้านปลาคราฟ · 0812345678/)).toBeInTheDocument()
    expect(screen.getByText(/5\.00 บาท/)).toBeInTheDocument()
    expect(screen.getByText(/บอร์ด 0\.5\.0/)).toBeInTheDocument()
  })

  test('phone hub missing board values say ยังไม่ได้ค่าจากบอร์ด instead of inventing defaults', async () => {
    const tb = makeTb({ snapshots: { d1: makeSnapshot({ server: { active: true } }, Date.now()) } })
    renderApp(tb, '/settings', { layout: 'phone', notify: makeNotify() })
    expect(await screen.findByText('บ่อ · บ่อหน้าบ้าน')).toBeInTheDocument()
    expect((await screen.findAllByText('ยังไม่ได้ค่าจากบอร์ด')).length).toBeGreaterThanOrEqual(4)
  })

  test('multi-pond user can switch active pond from phone hub', async () => {
    const tb = makeTb({
      ponds: [
        { id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' },
        { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' },
      ],
      snapshots: {
        d1: makeSnapshot({ server: { active: true }, client: { tb_link: { fw_version: '0.5.0' } } }, Date.now()),
        d2: makeSnapshot({ server: { active: true }, client: { wifi: { ssid: 'Pond2-Net' } } }, Date.now()),
      },
    })
    const u = userEvent.setup()
    renderApp(tb, '/settings', { layout: 'phone', notify: makeNotify() })
    await screen.findByText('บ่อ · บ่อหน้าบ้าน')
    await u.click(screen.getByRole('button', { name: /สลับ/ }))
    const sheet = await screen.findByRole('dialog', { name: 'เลือกบ่อ' })
    await u.click(within(sheet).getByRole('radio', { name: /บ่อหลังบ้าน/ }))
    expect(await screen.findByText('บ่อ · บ่อหลังบ้าน')).toBeInTheDocument()
  })

  test('password sheet checks policy and match only on press, then saves and shows toast', async () => {
    const tb = makeTb()
    const u = userEvent.setup()
    renderApp(tb, '/settings', { layout: 'phone', notify: makeNotify() })

    await u.click(await screen.findByRole('button', { name: /เปลี่ยนรหัสผ่าน/ }))
    const sheet = await screen.findByRole('dialog', { name: 'เปลี่ยนรหัสผ่าน' })
    await u.type(within(sheet).getByLabelText('รหัสผ่านตอนนี้'), 'old-pw')
    await u.type(within(sheet).getByLabelText('รหัสผ่านใหม่'), '123')
    await u.type(within(sheet).getByLabelText('รหัสผ่านใหม่อีกครั้ง'), '999')
    await u.click(within(sheet).getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }))
    expect(await within(sheet).findByText(/ยาวอย่างน้อย 6 ตัว/)).toBeInTheDocument()
    expect(tb.passwordChanges).toHaveLength(0)

    await u.clear(within(sheet).getByLabelText('รหัสผ่านใหม่'))
    await u.type(within(sheet).getByLabelText('รหัสผ่านใหม่'), 'new-pass-1')
    await u.clear(within(sheet).getByLabelText('รหัสผ่านใหม่อีกครั้ง'))
    await u.type(within(sheet).getByLabelText('รหัสผ่านใหม่อีกครั้ง'), 'new-pass-2')
    await u.click(within(sheet).getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }))
    expect(await within(sheet).findByText('รหัสผ่านใหม่สองช่องไม่ตรงกัน')).toBeInTheDocument()

    await u.clear(within(sheet).getByLabelText('รหัสผ่านใหม่อีกครั้ง'))
    await u.type(within(sheet).getByLabelText('รหัสผ่านใหม่อีกครั้ง'), 'new-pass-1')
    await u.click(within(sheet).getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }))
    expect(tb.passwordChanges).toEqual([{ current: 'old-pw', next: 'new-pass-1' }])
    expect(await screen.findByText('เปลี่ยนรหัสผ่านแล้ว')).toBeInTheDocument()
  })

  test('unit price sheet steps in 0.25 increments (1..15) and warns when local_only', async () => {
    const tb = makeTb()
    const u = userEvent.setup()
    renderApp(tb, '/settings', { layout: 'phone', notify: makeNotify() })

    await u.click(await screen.findByRole('button', { name: /ค่าไฟต่อหน่วย/ }))
    const sheet = await screen.findByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })
    await u.click(within(sheet).getByRole('button', { name: 'เพิ่มราคาต่อหน่วย' }))
    expect(within(sheet).getByText('5.25 บาท')).toBeInTheDocument()

    tb.saveUserSettings = async () => {
      throw new Error('offline')
    }
    await u.click(within(sheet).getByRole('button', { name: 'บันทึก' }))
    expect(await within(sheet).findByText(/ยังบันทึกลงบัญชีไม่ได้/)).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'ค่าไฟต่อหน่วย' })).toBeInTheDocument()
  })

  test('logout button opens confirm dialog before calling logout', async () => {
    const tb = makeTb()
    let loggedOut = false
    const origLogout = tb.logout.bind(tb)
    tb.logout = () => {
      loggedOut = true
      origLogout()
    }
    const u = userEvent.setup()
    renderApp(tb, '/settings', { layout: 'phone', notify: makeNotify() })

    await u.click(await screen.findByRole('button', { name: /ออกจากระบบ/ }))
    const dlg = await screen.findByRole('dialog', { name: 'ออกจากระบบ?' })
    await u.click(within(dlg).getByRole('button', { name: 'ยกเลิก' }))
    expect(loggedOut).toBe(false)

    await u.click(screen.getByRole('button', { name: /ออกจากระบบ/ }))
    const dlg2 = await screen.findByRole('dialog', { name: 'ออกจากระบบ?' })
    await u.click(within(dlg2).getByRole('button', { name: 'ออกจากระบบ' }))
    expect(loggedOut).toBe(true)
  })

  test('desktop renders SettingsLayout with left nav and panel routes and passes axe across layouts', async () => {
    for (const [layout, route] of [
      ['phone', '/settings'],
      ['narrow', '/settings/unit-price'],
      ['desk', '/settings/password'],
    ] as const) {
      const tb = makeTb({ user: { ...OWNER, customerId: 'c1', authority: 'CUSTOMER_USER', fishpumpRole: null } })
      const { container, unmount } = renderApp(tb, route, { layout, notify: makeNotify() })
      if (layout !== 'phone') {
        expect(await screen.findByRole('navigation', { name: 'หมวดตั้งค่า' })).toBeInTheDocument()
        expect(await screen.findByRole('button', { name: 'ช่วงปกติของน้ำ' })).toBeInTheDocument()
      } else {
        expect(await screen.findByRole('heading', { name: 'ตั้งค่า', level: 1 })).toBeInTheDocument()
      }
      await waitFor(async () => {
        expect((await axe(container)).violations).toEqual([])
      })
      unmount()
    }
  })
})
