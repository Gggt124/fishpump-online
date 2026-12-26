import { useEffect, useState, type ReactNode } from 'react'
import { Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { SettingsPane, ShellFrame, type SettingsPaneConfig } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { rememberPond } from '@/pond/usePonds'
import { useDisplay } from '@/settings/useDisplay'
import { useShop } from '@/settings/useShop'
import { pondName } from '@/tb/queries'
import { Empty } from '@/ui/Feedback'
import { Icon, type Tone } from '@/ui/Icon'
import { OptionRow } from '@/ui/List'
import { Sheet } from '@/ui/Sheet'
import { CUST_BACK_LABELS, CUST_SETTINGS_META, usePondSettingsSummary } from './settingsMeta'

const THEME = { light: 'สว่าง', dark: 'มืด', system: 'ตามมือถือ' } as const
const SIZE = { normal: 'ปกติ', large: 'ใหญ่', xlarge: 'ใหญ่มาก' } as const

function routeKeyOf(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

function PondSplitPane({
  deviceId,
  routeKey,
  actions,
  children,
}: {
  deviceId: string
  routeKey: string
  actions?: ReactNode
  children: ReactNode
}) {
  const s = usePondSettingsSummary(deviceId)
  const meta = CUST_SETTINGS_META[routeKey]
  const liveValue =
    routeKey === 'safe'
      ? s.range
      : routeKey === 'pump'
        ? s.pump
        : routeKey === 'wash'
          ? s.wash
          : routeKey === 'guard'
            ? s.guard
            : routeKey === 'wifi'
              ? s.wifi
              : routeKey === 'people'
                ? s.people
                : undefined

  const config: SettingsPaneConfig = {
    mode: 'split',
    backTo: '/settings',
    backLabel: 'กลับไปหน้าตั้งค่า',
    backLabels: CUST_BACK_LABELS,
    icon: meta?.icon,
    tone: meta?.tone,
    description: meta?.description,
    liveValue,
    actions,
  }
  return <SettingsPane config={config}>{children}</SettingsPane>
}

export function SettingsShell() {
  const layout = useLayout()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { deviceId } = useParams()
  const { user } = useSession()
  const { display } = useDisplay()
  const shop = useShop()
  const { pond, ponds, loading, error, retry } = useCurrentPond(deviceId)
  const [pickingPond, setPickingPond] = useState(false)

  // Q5=A: Persist chosen pond only after route commit so cancelled unsaved guards don't flip active pond.
  useEffect(() => {
    if (deviceId && ponds.some((p) => p.id === deviceId)) {
      rememberPond(deviceId)
    }
  }, [deviceId, ponds])

  const isIndex = pathname === '/settings' || pathname === '/settings/'
  if (layout === 'phone' || isIndex) {
    return <Outlet />
  }

  const routeKey = routeKeyOf(pathname)
  const meta = CUST_SETTINGS_META[routeKey]
  const activePond = deviceId ? ponds.find((p) => p.id === deviceId) ?? pond : pond
  const pLabel = activePond ? pondName(activePond) : 'บ่อของคุณ'
  const pondLvl = activePond?.view?.level ?? 'off'
  const dotCls = pondLvl === 'bad' ? 'st-pdot bad' : pondLvl === 'warn' ? 'st-pdot warn' : pondLvl === 'off' ? 'st-pdot off' : 'st-pdot'

  // Q9=A: Show inline pond switcher ONLY on narrow (SideRail hides pond names).
  const narrowPicker =
    layout === 'narrow' && deviceId && ponds.length > 1 ? (
      <button type="button" className="st-pondpick" onClick={() => setPickingPond(true)}>
        <span className={dotCls} aria-hidden="true" />
        <span>{pLabel}</span>
        <Icon name="down" size={16} style="line" />
      </button>
    ) : undefined

  const shopSub = shop.name && shop.phone ? `${shop.name} · ${shop.phone}` : shop.name ?? shop.phone ?? 'ดูข้อมูลติดต่อร้าน'
  const globalLiveValue =
    routeKey === 'notify'
      ? 'Telegram, อีเมล, ช่วงเงียบ'
      : routeKey === 'contact'
        ? shopSub
        : routeKey === 'phone'
          ? user?.phone || 'ยังไม่ได้ใส่เบอร์โทร'
          : routeKey === 'display'
            ? `ธีม${THEME[display.theme]} · ตัวอักษร${SIZE[display.textSize]}`
            : undefined

  const isTelegram = routeKey === 'telegram'
  const globalConfig: SettingsPaneConfig = {
    mode: 'split',
    backTo: isTelegram ? '/settings/notify' : '/settings',
    backLabel: isTelegram ? 'กลับไปการแจ้งเตือน' : 'กลับไปหน้าตั้งค่า',
    backLabels: CUST_BACK_LABELS,
    icon: meta?.icon,
    tone: meta?.tone,
    description: meta?.description,
    liveValue: globalLiveValue,
  }

  const title = meta?.title ?? 'ตั้งค่า'
  const crumbs = isTelegram
    ? [
        { text: 'ตั้งค่า', onClick: () => navigate('/settings') },
        { text: 'การแจ้งเตือน', onClick: () => navigate('/settings/notify') },
        { text: title },
      ]
    : [
        { text: 'ตั้งค่า', onClick: () => navigate('/settings') },
        { text: title },
      ]
  const outlet = (
    <div key={pathname} className="rm-fade">
      <Outlet />
    </div>
  )

  return (
    <ShellFrame
      title={title}
      crumbs={crumbs}
    >
      {error ? (
        <Empty icon="cloudx" tone="bad" title="โหลดรายชื่อบ่อไม่สำเร็จ" action={{ label: 'ลองใหม่', onClick: retry }} />
      ) : !loading && ponds.length === 0 && deviceId ? (
        <Empty icon="pond" tone="idle" title="ยังไม่มีบ่อในบัญชีนี้" />
      ) : deviceId ? (
        <PondSplitPane deviceId={deviceId} routeKey={routeKey} actions={narrowPicker}>
          {outlet}
        </PondSplitPane>
      ) : (
        <SettingsPane config={globalConfig}>{outlet}</SettingsPane>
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
                selected={p.id === deviceId}
                onSelect={() => {
                  setPickingPond(false)
                  if (deviceId) navigate(pathname.replace(`/settings/${deviceId}`, `/settings/${p.id}`))
                }}
              />
            )
          })}
        </div>
      </Sheet>
    </ShellFrame>
  )
}
