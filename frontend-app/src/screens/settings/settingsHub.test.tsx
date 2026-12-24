import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { createFakeNotify } from '@/test/fakeNotify'
import { createFakeTb, makeSnapshot, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { okSnapshot } from '@/test/snapshots'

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
    expect(screen.getByText(/เปิดอยู่ · ร้านตั้งไว้/)).toBeInTheDocument()
    expect(screen.getByText(/Home-Net/)).toBeInTheDocument()
    expect(screen.queryByText(/คนที่ดูบ่อนี้ได้/)).toBeNull()
    expect(screen.queryByText(/2 คน/)).toBeNull()
    expect(screen.getByText(/ร้านปลาคราฟ · 0812345678/)).toBeInTheDocument()
    const appSection = screen.getByRole('region', { name: 'แอป' })
    expect(within(appSection).getByRole('button', { name: /ช่องทางติดต่อ/ })).toBeInTheDocument()
    const pondSection = screen.getByRole('region', { name: /^บ่อ · / })
    expect(within(pondSection).queryByRole('button', { name: /ช่องทางติดต่อ/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /ค่าไฟต่อหน่วย/ })).toBeNull()
    expect(screen.queryByText(/5\.00 บาท/)).toBeNull()
    expect(screen.getByText(/บอร์ด 0\.5\.0/)).toBeInTheDocument()
  })

  test('archived pondPeople hides คนที่ดูบ่อนี้ได้ and skips /notify/ponds/:id/people fetch', async () => {
    const notify = makeNotify()
    const peopleSpy = vi.spyOn(notify, 'people')
    for (const layout of ['phone', 'desk'] as const) {
      const { unmount } = renderApp(makeTb(), '/settings', { layout, notify })
      expect(await screen.findByText('ช่วงปกติของน้ำ')).toBeInTheDocument()
      expect(screen.queryByText('คนที่ดูบ่อนี้ได้')).toBeNull()
      unmount()
    }
    expect(peopleSpy).not.toHaveBeenCalled()
  })

  test('phone hub opens the global contact page from the แอป section', async () => {
    const tb = makeTb()
    const { router } = renderApp(tb, '/settings', { layout: 'phone', notify: makeNotify() })
    const appSection = await screen.findByRole('region', { name: 'แอป' })
    await userEvent.click(within(appSection).getByRole('button', { name: /ช่องทางติดต่อ/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/contact'))
    expect(await screen.findByRole('heading', { name: 'ช่องทางติดต่อ', level: 1 })).toBeInTheDocument()
  })

  test('phone hub opens /settings/notify with back arrow while keeping ตั้งค่า tab active', async () => {
    const tb = makeTb()
    const { router } = renderApp(tb, '/settings', { layout: 'phone', notify: makeNotify() })
    const appSection = await screen.findByRole('region', { name: 'แอป' })
    await userEvent.click(within(appSection).getByRole('button', { name: /การแจ้งเตือน/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/notify'))
    expect(await screen.findByRole('heading', { name: 'การแจ้งเตือน', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'กลับ' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'เมนู' }).querySelector('[aria-current="page"]')).toHaveTextContent('ตั้งค่า')
    await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
  })

  test('desktop hub opens /settings/notify from ทั่วไป and returns to /settings', async () => {
    const tb = makeTb()
    const { router } = renderApp(tb, '/settings', { layout: 'desk', notify: makeNotify() })
    const gen = await screen.findByRole('region', { name: 'ทั่วไป' })
    await userEvent.click(within(gen).getByRole('button', { name: /การแจ้งเตือน/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/notify'))
    expect(await screen.findByRole('heading', { name: 'การแจ้งเตือน', level: 1 })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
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

  test('archived /settings/unit-price redirects to /settings and hides Hub card', async () => {
    const tb = makeTb()
    const { router } = renderApp(tb, '/settings/unit-price', { layout: 'desk', notify: makeNotify() })
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
    expect(await screen.findByRole('heading', { name: 'ตั้งค่า', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ค่าไฟต่อหน่วย/ })).toBeNull()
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

  test('desktop hub shows 3 card groups with live values, hides duplicate pond picker on desk, and opens split edit pages', async () => {
    const tb = makeTb({
      ponds: [
        { id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' },
        { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' },
      ],
      snapshots: {
        d1: makeSnapshot({ telemetry: { pump_active_set: 1, wifi_rssi_dbm: -55 }, client: { alarm_rules: RULES, cfg_pump: CFG_PUMP, cfg_protection: { pump: { enabled: true } }, wifi: { ssid: 'Home-Net' }, tb_link: { fw_version: '0.5.0' } }, server: { active: true } }, Date.now()),
        d2: makeSnapshot({ client: { wifi: { ssid: 'Pond2-Net' } }, server: { active: true } }, Date.now()),
      },
    })
    const u = userEvent.setup()
    const { router } = renderApp(tb, '/settings', { layout: 'desk', notify: makeNotify() })

    expect(await screen.findByRole('heading', { name: 'ตั้งค่า', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'หมวดตั้งค่า' })).toBeNull()
    expect(document.querySelector('.st-pondpick')).toBeNull()
    expect(await screen.findByRole('region', { name: 'บ่อ · บ่อหน้าบ้าน' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'ทั่วไป' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'บัญชี' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /ช่วงปกติของน้ำ/ })).toHaveTextContent(/24–28°.*pH 7\.0–8\.2/)

    await u.click(screen.getByRole('button', { name: /ตั้งเวลาล้างกรอง/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/d1/wash'))
    expect(await screen.findByRole('heading', { level: 1, name: 'ตั้งเวลาล้างกรอง' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
  })

  test('narrow layout shows pond picker button on hub and switches pond', async () => {
    const tb = makeTb({
      ponds: [
        { id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' },
        { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' },
      ],
      snapshots: {
        d1: makeSnapshot({ server: { active: true }, client: { wifi: { ssid: 'Home-Net' } } }, Date.now()),
        d2: makeSnapshot({ server: { active: true }, client: { wifi: { ssid: 'Pond2-Net' } } }, Date.now()),
      },
    })
    const u = userEvent.setup()
    renderApp(tb, '/settings', { layout: 'narrow', notify: makeNotify() })
    await screen.findByRole('region', { name: 'บ่อ · บ่อหน้าบ้าน' })
    const pickBtn = document.querySelector('.st-pondpick') as HTMLButtonElement
    expect(pickBtn).not.toBeNull()
    await u.click(pickBtn)
    const sheet = await screen.findByRole('dialog', { name: 'เลือกบ่อ' })
    await u.click(within(sheet).getByRole('radio', { name: /บ่อหลังบ้าน/ }))
    expect(await screen.findByRole('region', { name: 'บ่อ · บ่อหลังบ้าน' })).toBeInTheDocument()
  })

  test('desktop hub and split pages pass axe across phone, narrow, and desk', async () => {
    for (const [layout, route] of [
      ['phone', '/settings'],
      ['phone', '/settings/notify'],
      ['narrow', '/settings'],
      ['narrow', '/settings/display'],
      ['desk', '/settings'],
      ['desk', '/settings/notify'],
      ['desk', '/settings/d1/safe'],
      ['desk', '/settings/password'],
    ] as const) {
      const tb = makeTb({ user: { ...OWNER, customerId: 'c1', authority: 'CUSTOMER_USER', fishpumpRole: null } })
      const { container, unmount } = renderApp(tb, route, { layout, notify: makeNotify() })
      await screen.findByRole('heading', { level: 1 })
      await waitFor(async () => {
        expect((await axe(container)).violations).toEqual([])
      })
      unmount()
    }
  })

  test('desktop settings hub opens global ช่องทางติดต่อ page from ทั่วไป', async () => {
    const tb = makeTb()
    const { router } = renderApp(tb, '/settings', { layout: 'desk', notify: makeNotify() })
    const gen = await screen.findByRole('region', { name: 'ทั่วไป' })
    await userEvent.click(within(gen).getByRole('button', { name: /ช่องทางติดต่อ/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/contact'))
    expect(await screen.findByRole('heading', { level: 1, name: 'ช่องทางติดต่อ' })).toBeInTheDocument()
    expect(await screen.findByText('ร้านปลาคราฟ')).toBeInTheDocument()
  })

  test('display choices save to user settings and apply at once under F', async () => {
    const tb = makeTb()
    const u = userEvent.setup()
    renderApp(tb, '/settings', { layout: 'phone', notify: makeNotify() })
    await u.click(await screen.findByRole('button', { name: /หน้าตาแอป/ }))
    await screen.findByRole('heading', { level: 1, name: 'หน้าตาแอป' })

    await u.click(screen.getByRole('radio', { name: 'มืด' }))
    expect(document.querySelector('.f')).toHaveAttribute('data-theme', 'dark')
    await u.click(screen.getByRole('radio', { name: 'ใหญ่' }))
    expect(document.documentElement.style.fontSize).toBe('115%')
    await u.click(screen.getByRole('switch', { name: 'ให้ภาพขยับ' }))
    await u.click(screen.getByRole('switch', { name: 'สั่นเมื่อกดปุ่มสำคัญ' }))

    await waitFor(() => expect(tb.savedSettings).toHaveLength(4))
    expect(tb.savedSettings.at(-1)?.fishpump).toMatchObject({ theme: 'dark', textSize: 'large', motion: false, vibrate: false })
    expect(screen.getByRole('switch', { name: 'ให้ภาพขยับ' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText(/ปิดได้ถ้าเวียนหัว หรืออยากประหยัดแบตเตอรี่/)).toBeInTheDocument()
    expect(screen.getByText(phrase('มีผลกับแอปหลังเข้าสู่ระบบ หน้าเข้าสู่ระบบสลับธีมแยกได้'))).toBeInTheDocument()
  })

  test('display preview shows live pond status and warns when save falls back to local_only', async () => {
    const ok = okSnapshot(Date.now())
    const tb = makeTb({
      snapshots: {
        d1: {
          ...ok,
          client: { ...ok.client, cfg_pump: { ts: Date.now(), value: CFG_PUMP }, wifi: { ts: Date.now(), value: { ssid: 'Home-Net' } } },
        },
      },
    })
    tb.saveUserSettings = async () => {
      throw new Error('offline')
    }
    const u = userEvent.setup()
    renderApp(tb, '/settings/display', { layout: 'phone', notify: makeNotify() })

    expect(await screen.findByText('ตัวอย่างขนาดตัวอักษร')).toBeInTheDocument()
    expect(await screen.findByRole('status')).toHaveTextContent('ปลาปลอดภัย')

    await u.click(screen.getByRole('radio', { name: 'มืด' }))
    expect(await screen.findByText(phrase('ใช้ในเครื่องนี้แล้ว แต่ยังบันทึกลงบัญชีไม่ได้ ลองอีกครั้งภายหลัง'))).toBeInTheDocument()
    expect(document.querySelector('.f')).toHaveAttribute('data-theme', 'dark')
  })

  test('display screen has no axe violations across phone, narrow, and desk', async () => {
    for (const layout of ['phone', 'narrow', 'desk'] as const) {
      const { container, unmount } = renderApp(makeTb(), '/settings/display', { layout, notify: makeNotify() })
      await screen.findByRole('radiogroup', { name: 'ธีม' })
      expect((await axe(container)).violations).toEqual([])
      unmount()
    }
  })

  test('SideNav pond clicks are context-aware on settings hub, pond sub-pages, and global pages', async () => {
    const tb = makeTb({
      ponds: [
        { id: 'd1', name: 'fp-1', label: 'บ่อหน้าบ้าน' },
        { id: 'd2', name: 'fp-2', label: 'บ่อหลังบ้าน' },
      ],
      snapshots: {
        d1: makeSnapshot({ server: { active: true }, client: { wifi: { ssid: 'Home-Net' } } }, Date.now()),
        d2: makeSnapshot({ server: { active: true }, client: { wifi: { ssid: 'Pond2-Net' } } }, Date.now()),
      },
    })
    const u = userEvent.setup()
    const { router } = renderApp(tb, '/settings', { layout: 'desk', notify: makeNotify() })

    // On Hub: switches pond inside Hub
    await screen.findByRole('region', { name: 'บ่อ · บ่อหน้าบ้าน' })
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    await u.click(within(nav).getByRole('button', { name: /บ่อหลังบ้าน/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
    expect(await screen.findByRole('region', { name: 'บ่อ · บ่อหลังบ้าน' })).toBeInTheDocument()

    // On pond sub-page: switches :deviceId in place
    await u.click(screen.getByRole('button', { name: /ตั้งเวลาล้างกรอง/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/d2/wash'))
    await u.click(within(screen.getByRole('navigation', { name: 'เมนู' })).getByRole('button', { name: /บ่อหน้าบ้าน/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/d1/wash'))

    // On non-pond global page: navigates to /pond/:id (Q8=B)
    await u.click(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' }))
    await u.click(await screen.findByRole('button', { name: /หน้าตาแอป/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings/display'))
    await u.click(within(screen.getByRole('navigation', { name: 'เมนู' })).getByRole('button', { name: /บ่อหลังบ้าน/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/pond/d2'))
  })
})
