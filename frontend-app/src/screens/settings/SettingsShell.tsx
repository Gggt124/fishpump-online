import { useState } from 'react'
import { Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { archived } from '@/app/features'
import { SettingsPane } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { AppShell } from '@/app/shells/AppShell'
import { useShell } from '@/app/shells/ShellContext'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { rememberPond } from '@/pond/usePonds'
import { pondName } from '@/tb/queries'
import { Dialog } from '@/ui/Dialog'
import { Empty } from '@/ui/Feedback'
import type { Tone } from '@/ui/Icon'
import { Icon } from '@/ui/Icon'
import { OptionRow } from '@/ui/List'
import { PageHeader } from '@/ui/PageHeader'
import { SettingsLayout, SettingsNav } from '@/ui/SettingsLayout'
import { Sheet } from '@/ui/Sheet'

export function SettingsShell() {
  const layout = useLayout()
  const shell = useShell()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { deviceId } = useParams()
  const { signOut } = useSession()
  const { pond, ponds, loading, error, retry, choose } = useCurrentPond(deviceId)
  const [pickingPond, setPickingPond] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  if (layout === 'phone') {
    return <Outlet />
  }

  const activePondId = deviceId ?? pond?.id ?? null
  const activePond = ponds.find((p) => p.id === activePondId) ?? pond
  const pLabel = activePond ? pondName(activePond) : 'บ่อของคุณ'

  const go = (to: string) => {
    if (activePondId) rememberPond(activePondId)
    navigate(to)
  }

  const sections = [
    ...(activePondId
      ? [
          {
            title: `บ่อ · ${pLabel}`,
            items: [
              {
                icon: 'temp' as const,
                text: 'ช่วงปกติของน้ำ',
                tone: 'temp' as const,
                current: pathname === '/settings' || pathname === `/settings/${activePondId}/safe`,
                onClick: () => go(`/settings/${activePondId}/safe`),
              },
              {
                icon: 'pump' as const,
                text: 'ตั้งเวลาปั๊ม',
                tone: 'pump' as const,
                current: pathname === `/settings/${activePondId}/pump`,
                onClick: () => go(`/settings/${activePondId}/pump`),
              },
              {
                icon: 'wash' as const,
                text: 'ตั้งเวลาล้างกรอง',
                tone: 'wash' as const,
                current: pathname === `/settings/${activePondId}/wash`,
                onClick: () => go(`/settings/${activePondId}/wash`),
              },
              {
                icon: 'guard' as const,
                text: 'กันปั๊มเดินแห้ง',
                tone: 'guard' as const,
                current: pathname === `/settings/${activePondId}/guard`,
                onClick: () => go(`/settings/${activePondId}/guard`),
              },
              {
                icon: 'wifi' as const,
                text: 'Wi‑Fi ของบอร์ด',
                tone: 'blue' as const,
                current: pathname === `/settings/${activePondId}/wifi`,
                onClick: () => go(`/settings/${activePondId}/wifi`),
              },
              {
                icon: 'users' as const,
                text: 'คนที่ดูบ่อนี้ได้',
                tone: 'blue' as const,
                current: pathname === `/settings/${activePondId}/people`,
                onClick: () => go(`/settings/${activePondId}/people`),
              },
            ],
          },
        ]
      : []),
    {
      title: 'ทั่วไป',
      items: [
        {
          icon: 'shop' as const,
          text: 'ช่องทางติดต่อ',
          tone: 'power' as const,
          current: pathname === '/settings/contact',
          onClick: () => go('/settings/contact'),
        },
        {
          icon: 'phone' as const,
          text: 'เบอร์โทร',
          tone: 'blue' as const,
          current: pathname === '/settings/phone',
          onClick: () => go('/settings/phone'),
        },
        ...(archived('powerCost')
          ? []
          : [
              {
                icon: 'power' as const,
                text: 'ค่าไฟต่อหน่วย',
                tone: 'power' as const,
                current: pathname === '/settings/unit-price',
                onClick: () => go('/settings/unit-price'),
              },
            ]),
        {
          icon: 'sun' as const,
          text: 'หน้าตาแอป',
          tone: 'cool' as const,
          current: pathname === '/settings/display',
          onClick: () => go('/settings/display'),
        },
      ],
    },
    {
      title: 'บัญชี',
      items: [
        {
          icon: 'lock' as const,
          text: 'เปลี่ยนรหัสผ่าน',
          tone: 'blue' as const,
          current: pathname === '/settings/password',
          onClick: () => go('/settings/password'),
        },
        {
          icon: 'logout' as const,
          text: 'ออกจากระบบ',
          tone: 'bad' as const,
          current: false,
          onClick: () => setConfirmLogout(true),
        },
      ],
    },
  ]

  return (
    <AppShell {...shell} title="ตั้งค่า">
      <PageHeader title="ตั้งค่า" description={activePond ? `${pLabel} · ตั้งค่าบ่อและบัญชีของคุณ` : 'ตั้งค่าบัญชีและแอป'} />
      {error ? (
        <Empty icon="cloudx" tone="bad" title="โหลดรายชื่อบ่อไม่สำเร็จ" action={{ label: 'ลองใหม่', onClick: retry }} />
      ) : (
        <SettingsLayout
          nav={
            <div>
              {ponds.length > 1 && (
                <div className="st-navpond">
                  <button type="button" className="st-navpond-btn" onClick={() => setPickingPond(true)}>
                    <span>{pLabel}</span>
                    <Icon name="down" size={16} />
                  </button>
                </div>
              )}
              <SettingsNav sections={sections} />
            </div>
          }
        >
          {!loading && ponds.length === 0 ? (
            <Empty icon="pond" tone="idle" title="ยังไม่มีบ่อในบัญชีนี้" />
          ) : (
            <SettingsPane>
              <Outlet />
            </SettingsPane>
          )}
        </SettingsLayout>
      )}
      <Sheet open={pickingPond} onClose={() => setPickingPond(false)} title="เลือกบ่อ">
        <div role="radiogroup" aria-label="เลือกบ่อ" className="st-stack">
          {ponds.map((p) => {
            const lvl = p.view?.level ?? 'off'
            const tone: Tone = lvl === 'bad' ? 'bad' : lvl === 'warn' ? 'warn' : lvl === 'off' ? 'off' : 'guard'
            return (
              <OptionRow
                key={p.id}
                icon="pond"
                tone={tone}
                title={pondName(p)}
                selected={p.id === activePondId}
                onSelect={() => {
                  choose(p.id)
                  setPickingPond(false)
                  if (deviceId) navigate(pathname.replace(`/settings/${deviceId}`, `/settings/${p.id}`))
                }}
              />
            )
          })}
        </div>
      </Sheet>
      <Dialog
        open={confirmLogout}
        title="ออกจากระบบ?"
        detail="คุณต้องเข้าสู่ระบบใหม่อีกครั้งเมื่อกลับมาใช้งาน"
        tone="bad"
        confirm={{ label: 'ออกจากระบบ', variant: 'danger', onClick: () => signOut() }}
        cancel={{ onClick: () => setConfirmLogout(false) }}
      />
    </AppShell>
  )
}
