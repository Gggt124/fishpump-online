import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { archived } from '@/app/features'
import { PageFrame } from '@/app/frames'
import { useExitImpersonation } from '@/app/ImpersonationBar'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { roleOf, type Role } from '@/domain/permissions'
import { str } from '@/domain/values'
import { askedPond, useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import { useDisplay } from '@/settings/useDisplay'
import { useShop } from '@/settings/useShop'
import { pondName } from '@/tb/queries'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Empty } from '@/ui/Feedback'
import { Icon, type Tone } from '@/ui/Icon'
import { List, ListRow, OptionRow, SectionHeader } from '@/ui/List'
import { SettingsHubCard, SettingsHubSection } from '@/ui/SettingsLayout'
import { Sheet } from '@/ui/Sheet'
import { PasswordSheet } from './PasswordPanel'
import { usePondSettingsSummary } from './settingsMeta'
import { UnitPriceSheet } from './UnitPricePanel'

const APP_VER = '1.0'
const THEME = { light: 'สว่าง', dark: 'มืด', system: 'ตามมือถือ' } as const
const SIZE = { normal: 'ปกติ', large: 'ใหญ่', xlarge: 'ใหญ่มาก' } as const
const ROLE: Record<Role, string> = { customer: 'ลูกค้า', family: 'คนในบ้าน', owner: 'เจ้าของธุรกิจ', technician: 'ช่าง' }

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : undefined)

function PhonePondGroup({ deviceId }: { deviceId: string }) {
  const navigate = useNavigate()
  const s = usePondSettingsSummary(deviceId)

  return (
    <List>
      <ListRow icon="temp" tone="temp" title="ช่วงปกติของน้ำ" detail={s.range} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/safe`)} />
      <ListRow icon="pump" tone="pump" title="ตั้งเวลาปั๊ม" detail={s.pump} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/pump`)} />
      <ListRow icon="wash" tone="wash" title="ตั้งเวลาล้างกรอง" detail={s.wash} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/wash`)} />
      <ListRow
        icon="guard"
        tone="guard"
        title="กันปั๊มเดินแห้ง"
        detail={s.guard}
        trailing={<Badge level="lock" />}
        onClick={() => navigate(`/settings/${deviceId}/guard`)}
      />
      <ListRow icon="wifi" tone="blue" title="Wi‑Fi ของบอร์ด" detail={s.wifi} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/wifi`)} />
      {!archived('pondPeople') && (
        <ListRow icon="users" tone="blue" title="คนที่ดูบ่อนี้ได้" detail={s.people} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/people`)} />
      )}
    </List>
  )
}

function DeskPondCards({ deviceId }: { deviceId: string }) {
  const navigate = useNavigate()
  const s = usePondSettingsSummary(deviceId)

  return (
    <>
      <SettingsHubCard icon="temp" tone="temp" title="ช่วงปกติของน้ำ" detail={s.range} onClick={() => navigate(`/settings/${deviceId}/safe`)} />
      <SettingsHubCard icon="pump" tone="pump" title="ตั้งเวลาปั๊ม" detail={s.pump} onClick={() => navigate(`/settings/${deviceId}/pump`)} />
      <SettingsHubCard icon="wash" tone="wash" title="ตั้งเวลาล้างกรอง" detail={s.wash} onClick={() => navigate(`/settings/${deviceId}/wash`)} />
      <SettingsHubCard
        icon="guard"
        tone="guard"
        title="กันปั๊มเดินแห้ง"
        detail={s.guard}
        trailing={<Badge level="lock" />}
        onClick={() => navigate(`/settings/${deviceId}/guard`)}
      />
      <SettingsHubCard icon="wifi" tone="blue" title="Wi‑Fi ของบอร์ด" detail={s.wifi} onClick={() => navigate(`/settings/${deviceId}/wifi`)} />
      {!archived('pondPeople') && (
        <SettingsHubCard icon="users" tone="blue" title="คนที่ดูบ่อนี้ได้" detail={s.people} onClick={() => navigate(`/settings/${deviceId}/people`)} />
      )}
    </>
  )
}

function BoardVersionFoot({ deviceId }: { deviceId?: string }) {
  const live = usePond(deviceId ?? '')
  const cfg = live.snapshot.client.tb_link?.value
  const fw = str({ ts: 0, value: obj(cfg)?.fw_version })
  return <p className="st-ver">{`แอป ${APP_VER} · บอร์ด ${fw ?? '–'}`}</p>
}

export function SettingsScreen() {
  const layout = useLayout()
  const navigate = useNavigate()
  const { state } = useLocation()
  const { user, signOut, impersonation } = useSession()
  const exit = useExitImpersonation()
  const { display } = useDisplay()
  const shop = useShop()
  const { pond, ponds, loading, error, retry, choose } = useCurrentPond(askedPond(state))
  const [pickingPond, setPickingPond] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)
  const [priceOpen, setPriceOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  const roleText = user ? ROLE[roleOf(user)] : ''
  const pondSub = `${roleText} · ${ponds.length} บ่อ`
  const shopSub = shop.name && shop.phone ? `${shop.name} · ${shop.phone}` : shop.name ?? shop.phone ?? 'ดูข้อมูลติดต่อร้าน'
  const frameState = error ? 'loadError' : loading ? 'loading' : 'ready'

  const pondSheet = (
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
              selected={p.id === pond?.id}
              onSelect={() => {
                choose(p.id)
                setPickingPond(false)
              }}
            />
          )
        })}
      </div>
    </Sheet>
  )

  const logoutDialog = (
    <Dialog
      open={confirmLogout}
      title="ออกจากระบบ?"
      detail="คุณต้องเข้าสู่ระบบใหม่อีกครั้งเมื่อกลับมาใช้งาน"
      tone="bad"
      confirm={{ label: 'ออกจากระบบ', variant: 'danger', onClick: () => signOut() }}
      cancel={{ onClick: () => setConfirmLogout(false) }}
    />
  )

  if (layout !== 'phone') {
    const pondLvl = pond?.view?.level ?? 'off'
    const dotCls = pondLvl === 'bad' ? 'st-pdot bad' : pondLvl === 'warn' ? 'st-pdot warn' : pondLvl === 'off' ? 'st-pdot off' : 'st-pdot'
    const narrowPicker = layout === 'narrow' && pond && ponds.length > 1 ? (
      <button type="button" className="st-pondpick" onClick={() => setPickingPond(true)}>
        <span className={dotCls} aria-hidden="true" />
        <span>{pondName(pond)}</span>
        <Icon name="down" size={16} style="line" />
      </button>
    ) : undefined

    return (
      <PageFrame
        title="ตั้งค่า"
        description={pond ? `${pondName(pond)} · ตั้งค่าบ่อและบัญชีของคุณ` : 'ตั้งค่าบัญชีและแอป'}
        actions={narrowPicker}
        state={frameState}
        onRetry={retry}
      >
        <div className="set-wrap">
          <div className="set-hub">
            {pond ? (
              <SettingsHubSection title={`บ่อ · ${pondName(pond)}`} cols={3}>
                <DeskPondCards deviceId={pond.id} />
              </SettingsHubSection>
            ) : !loading && ponds.length === 0 ? (
              <Empty icon="pond" tone="idle" title="ยังไม่มีบ่อในบัญชีนี้" />
            ) : null}

            <SettingsHubSection title="ทั่วไป" cols={2}>
              <SettingsHubCard icon="bell" tone="blue" title="การแจ้งเตือน" detail="Telegram, อีเมล, ช่วงเงียบ" onClick={() => navigate('/settings/notify')} />
              <SettingsHubCard icon="shop" tone="power" title="ช่องทางติดต่อ" detail={shopSub} onClick={() => navigate('/settings/contact')} />
              <SettingsHubCard icon="phone" tone="blue" title="เบอร์โทร" detail={user?.phone || 'ยังไม่ได้ใส่เบอร์โทร'} onClick={() => navigate('/settings/phone')} />
              {!archived('powerCost') && (
                <SettingsHubCard icon="power" tone="power" title="ค่าไฟต่อหน่วย" detail={`${display.unitPrice.toFixed(2)} บาท`} onClick={() => navigate('/settings/unit-price')} />
              )}
              <SettingsHubCard
                icon="sun"
                tone="cool"
                title="หน้าตาแอป"
                detail={`ธีม${THEME[display.theme]} · ตัวอักษร${SIZE[display.textSize]}`}
                onClick={() => navigate('/settings/display')}
              />
            </SettingsHubSection>

            <SettingsHubSection title="บัญชี" cols={2}>
              {!impersonation && (
                <SettingsHubCard
                  icon="lock"
                  tone="blue"
                  title="เปลี่ยนรหัสผ่าน"
                  detail="เปลี่ยนรหัสผ่านสำหรับบัญชีนี้"
                  onClick={() => navigate('/settings/password')}
                />
              )}
              {impersonation ? (
                <SettingsHubCard
                  icon="back"
                  tone="blue"
                  title="กลับหน้าร้าน"
                  detail={impersonation.email}
                  onClick={exit.requestExit}
                />
              ) : (
                <SettingsHubCard
                  icon="logout"
                  tone="bad"
                  title="ออกจากระบบ"
                  detail={user?.email ? `${user.email} · ${roleText}` : roleText}
                  danger
                  onClick={() => setConfirmLogout(true)}
                />
              )}
            </SettingsHubSection>
          </div>
          <BoardVersionFoot deviceId={pond?.id} />
        </div>
        {pondSheet}
        {logoutDialog}
        {exit.dialog}
      </PageFrame>
    )
  }

  return (
    <PageFrame title="ตั้งค่า" subtitle={pond ? pondName(pond) : undefined} state={frameState} onRetry={retry}>
      <div className="st-stack">
        <section className="st-sec" aria-label="บัญชี">
          <SectionHeader title="บัญชี" />
          <List>
            <ListRow
              avatar={user?.firstName || user?.email || 'บัญชีผู้ใช้'}
              title={user?.firstName || user?.email || 'บัญชีผู้ใช้'}
              detail={
                <span className="st-mail">
                  {user?.email ? `${user.email} · ${pondSub}` : pondSub}
                </span>
              }
            />
            {!impersonation && (
              <ListRow icon="lock" tone="blue" title="เปลี่ยนรหัสผ่าน" trailing="chevron" onClick={() => setPwOpen(true)} />
            )}
            <ListRow
              icon="phone"
              tone="blue"
              title="เบอร์โทร"
              detail={user?.phone || 'ยังไม่ได้ใส่เบอร์โทร'}
              trailing="chevron"
              onClick={() => navigate('/settings/phone')}
            />
            {impersonation ? (
              <ListRow icon="back" tone="blue" title="กลับหน้าร้าน" detail={impersonation.email} onClick={exit.requestExit} />
            ) : (
              <ListRow icon="logout" tone="bad" title="ออกจากระบบ" onClick={() => setConfirmLogout(true)} />
            )}
          </List>
        </section>

        {pond && (
          <section className="st-sec" aria-label={`บ่อ · ${pondName(pond)}`}>
            <div className="st-pondbar">
              <SectionHeader title={`บ่อ · ${pondName(pond)}`} />
              {ponds.length > 1 && (
                <Button variant="link" size="sm" onClick={() => setPickingPond(true)}>
                  สลับ
                </Button>
              )}
            </div>
            <PhonePondGroup deviceId={pond.id} />
          </section>
        )}

        <section className="st-sec" aria-label="แอป">
          <SectionHeader title="แอป" />
          <List>
            <ListRow icon="shop" tone="power" title="ช่องทางติดต่อ" detail={shopSub} trailing="chevron" onClick={() => navigate('/settings/contact')} />
            <ListRow icon="bell" tone="blue" title="การแจ้งเตือน" detail="Telegram, อีเมล, ช่วงเงียบ" trailing="chevron" onClick={() => navigate('/settings/notify')} />
            {!archived('powerCost') && (
              <ListRow
                icon="power"
                tone="power"
                title="ค่าไฟต่อหน่วย"
                detail={`${display.unitPrice.toFixed(2)} บาท`}
                trailing="chevron"
                onClick={() => setPriceOpen(true)}
              />
            )}
            <ListRow
              icon="sun"
              tone="cool"
              title="หน้าตาแอป"
              detail={`ธีม${THEME[display.theme]} · ตัวอักษร${SIZE[display.textSize]}`}
              trailing="chevron"
              onClick={() => navigate('/settings/display')}
            />
          </List>
        </section>

        <BoardVersionFoot deviceId={pond?.id} />
      </div>

      <PasswordSheet open={pwOpen} onClose={() => setPwOpen(false)} />
      {!archived('powerCost') && <UnitPriceSheet open={priceOpen} onClose={() => setPriceOpen(false)} />}
      {pondSheet}
      {logoutDialog}
      {exit.dialog}
    </PageFrame>
  )
}
