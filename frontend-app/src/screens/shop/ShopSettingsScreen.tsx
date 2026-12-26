import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { archived } from '@/app/features'
import { DetailFrame, PageFrame, SettingsPane, ShellFrame, type SettingsPaneConfig } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { useOnline } from '@/app/useOnline'
import { useShopBellPopover } from '@/app/shells/shopChrome'
import { compareVersion } from '@/domain/ota'
import { can } from '@/domain/permissions'
import { useDisplay } from '@/settings/useDisplay'
import { useShopPonds } from '@/shop/useShopPonds'
import { useShopProfile } from '@/shop/useShopProfile'
import { useTb } from '@/tb/context'
import { Badge } from '@/ui/Badge'
import { Dialog } from '@/ui/Dialog'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { SettingsHubCard, SettingsHubSection } from '@/ui/SettingsLayout'
import { useToast } from '@/ui/Toast'
import { PasswordSheet } from '@/screens/settings/PasswordPanel'
import { ShopChannelsTab } from './ShopAlertsScreen'

const APP_VER = '1.0'
const THEME = { light: 'สว่าง', dark: 'มืด', system: 'ตามมือถือ' } as const
const SIZE = { normal: 'ปกติ', large: 'ใหญ่', xlarge: 'ใหญ่มาก' } as const

interface ShopMetaEntry {
  mode: 'split' | 'full'
  icon: IconName
  tone: Tone
  title: string
  description: string
}

const SHOP_META: Record<string, ShopMetaEntry> = {
  firmware: {
    mode: 'full',
    icon: 'dl',
    tone: 'blue',
    title: 'อัปเดตบอร์ด',
    description: 'ส่งรุ่นใหม่ไปที่บอร์ดผ่านอินเทอร์เน็ต ลูกค้าไม่ต้องทำอะไร',
  },
  info: {
    mode: 'split',
    icon: 'shop',
    tone: 'power',
    title: 'ข้อมูลร้าน',
    description: 'ลูกค้าทุกรายเห็นชื่อร้าน เบอร์ และช่องทางติดต่อนี้ในแอป',
  },
  notify: {
    mode: 'split',
    icon: 'bell',
    tone: 'blue',
    title: 'การแจ้งเตือนของฉัน',
    description: 'Telegram, อีเมล, ช่วงเงียบ',
  },
  telegram: {
    mode: 'split',
    icon: 'tg',
    tone: 'blue',
    title: 'เชื่อม Telegram',
    description: 'เรื่องของทุกบ่อในร้านจะส่งเข้า Telegram ของคุณทันที แม้ไม่ได้เปิดแอป',
  },
  display: {
    mode: 'split',
    icon: 'sun',
    tone: 'cool',
    title: 'หน้าตาแอป',
    description: 'เลือกธีมสี ขนาดตัวอักษร และการเคลื่อนไหวของแอปในบัญชีนี้',
  },
  password: {
    mode: 'split',
    icon: 'lock',
    tone: 'blue',
    title: 'เปลี่ยนรหัสผ่าน',
    description: 'รหัสผ่านใหม่ต้องยาวอย่างน้อย 6 ตัวอักษร',
  },
  techs: {
    mode: 'split',
    icon: 'users',
    tone: 'blue',
    title: 'ช่างในร้าน',
    description: 'เพิ่มหรือลบบัญชีช่าง',
  },
  roles: {
    mode: 'split',
    icon: 'shield',
    tone: 'guard',
    title: 'ใครทำอะไรได้บ้าง',
    description: 'สิทธิ์ของเจ้าของธุรกิจและลูกค้า',
  },
}

function routeKeyOf(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

function useOutdatedCount(): { outdated: number; newestFw: string | null } {
  const tb = useTb()
  const { user, role } = useSession()
  const staff = role === 'owner' || (!archived('shopStaff') && role === 'technician')
  const { ponds } = useShopPonds()
  const packages = useQuery({
    queryKey: qk.fwPackages(),
    queryFn: () => tb.firmwarePackages(),
    enabled: !!user && staff,
  })
  const newestFw = packages.data?.[0]?.version ?? null
  const outdated = newestFw ? ponds.filter((p) => p.fw !== null && compareVersion(p.fw, newestFw) < 0).length : 0
  return { outdated, newestFw }
}

/** `/shop/settings` wrapper: Phone or Index renders directly; desktop sub-routes wrap in SettingsPane (full for firmware, split for others). */
export function ShopSettingsScreen() {
  const layout = useLayout()
  const phone = layout === 'phone'
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { profile } = useShopProfile()
  const { display } = useDisplay()
  const { bell, popover } = useShopBellPopover()

  const isIndex = pathname === '/shop/settings' || pathname === '/shop/settings/'
  if (phone || isIndex) {
    return <Outlet />
  }

  const routeKey = routeKeyOf(pathname)
  const meta: ShopMetaEntry = SHOP_META[routeKey] ?? {
    mode: 'split',
    icon: 'gear',
    tone: 'blue',
    title: 'ตั้งค่า',
    description: '',
  }

  const liveValue =
    routeKey === 'info'
      ? profile?.name || undefined
      : routeKey === 'notify'
        ? 'Telegram, อีเมล, ช่วงเงียบ'
        : routeKey === 'display'
          ? `ธีม${THEME[display.theme]} · ตัวอักษร${SIZE[display.textSize]}`
          : undefined

  const isTelegram = routeKey === 'telegram'
  const config: SettingsPaneConfig = {
    mode: meta.mode,
    backTo: isTelegram ? '/shop/settings/notify' : '/shop/settings',
    backLabel: isTelegram ? 'กลับไปการแจ้งเตือน' : 'กลับไปหน้าตั้งค่า',
    icon: meta.icon,
    tone: meta.tone,
    description: meta.description,
    liveValue,
  }

  const crumbs = isTelegram
    ? [
        { text: 'ตั้งค่า', onClick: () => navigate('/shop/settings') },
        { text: 'การแจ้งเตือนของฉัน', onClick: () => navigate('/shop/settings/notify') },
        { text: meta.title },
      ]
    : [
        { text: 'ตั้งค่า', onClick: () => navigate('/shop/settings') },
        { text: meta.title },
      ]

  return (
    <ShellFrame
      title={meta.title}
      bell={bell}
      crumbs={crumbs}
    >
      {popover}
      <SettingsPane config={config}>
        <div key={pathname} className="rm-fade">
          <Outlet />
        </div>
      </SettingsPane>
    </ShellFrame>
  )
}

/** `/shop/settings` index route: Phone Hub on mobile; 3-group Shop Hub Grid on narrow/desk. */
export function ShopSettingsIndex() {
  const layout = useLayout()
  const navigate = useNavigate()
  const toast = useToast()
  const { user, role, signOut } = useSession()
  const { profile } = useShopProfile()
  const { display } = useDisplay()
  const { outdated, newestFw } = useOutdatedCount()
  const { bell, popover } = useShopBellPopover()
  const [pwOpen, setPwOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  const canTechs = role !== null && can(role, 'shop.techs')
  const canInfo = role !== null && can(role, 'shop.info')
  const roleLabel = role === 'owner' ? 'เจ้าของธุรกิจ' : 'ลูกค้า'
  const shopName = profile?.name || 'ร้านของฉัน'
  const who = user?.firstName || user?.email || 'บัญชีร้าน'
  const accountDetail = `${roleLabel} · ${shopName}`

  const ownerGate = (allowed: boolean, to: string) => {
    if (!allowed) {
      if (!archived('shopStaff')) toast.show('เฉพาะเจ้าของร้าน')
    } else navigate(to)
  }

  const lockTail = (
    <span className="shop-lock-tail">
      <Icon name="lock" size={16} />
      <span className="sr-only">เฉพาะเจ้าของร้าน</span>
    </span>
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

  const fwDetail = outdated > 0 ? `ยังเป็นรุ่นเก่า ${outdated} บ่อ` : newestFw ? `รุ่นล่าสุด ${newestFw}` : 'ดูสถานะอัปเดตบอร์ด'
  const infoDetail =
    profile?.name ||
    (archived('shopExtendedInfo') ? 'ชื่อร้าน เบอร์ติดต่อ และที่อยู่เซิร์ฟเวอร์' : 'ชื่อร้าน เบอร์ติดต่อ และเวลาทำการ')

  if (layout !== 'phone') {
    return (
      <PageFrame title="ตั้งค่า" description={`${who} · ${accountDetail}`} bell={bell}>
        {popover}
        <div className="set-wrap">
          <div className="set-hub">
            <SettingsHubSection title="งานของร้าน" cols={2}>
              <SettingsHubCard
                icon="dl"
                tone="blue"
                title="อัปเดตบอร์ด"
                detail={fwDetail}
                trailing={
                  outdated > 0 ? (
                    <>
                      <Badge level="warn">{outdated}</Badge>
                      <Icon name="right" size={16} style="line" />
                    </>
                  ) : undefined
                }
                onClick={() => navigate('/shop/settings/firmware')}
              />
              {!archived('shopStaff') && (
                <SettingsHubCard
                  icon="users"
                  tone="blue"
                  title="ช่างในร้าน"
                  detail="เพิ่มหรือลบบัญชีช่าง"
                  trailing={canTechs ? undefined : lockTail}
                  onClick={() => ownerGate(canTechs, '/shop/settings/techs')}
                />
              )}
              <SettingsHubCard
                icon="shop"
                tone="power"
                title="ข้อมูลร้าน"
                detail={infoDetail}
                trailing={archived('shopStaff') || canInfo ? undefined : lockTail}
                onClick={() => ownerGate(canInfo, '/shop/settings/info')}
              />
              {!archived('shopStaff') && (
                <SettingsHubCard
                  icon="shield"
                  tone="guard"
                  title="ใครทำอะไรได้บ้าง"
                  detail="สิทธิ์ของเจ้าของธุรกิจและลูกค้า"
                  onClick={() => navigate('/shop/settings/roles')}
                />
              )}
            </SettingsHubSection>

            {!archived('shopStaff') && (!canTechs || !canInfo) && <Note level="info">เมนูที่มีกุญแจ เฉพาะเจ้าของร้านเปิดได้</Note>}

            <SettingsHubSection title="แอป" cols={2}>
              <SettingsHubCard
                icon="bell"
                tone="blue"
                title="การแจ้งเตือนของฉัน"
                detail="Telegram, อีเมล, ช่วงเงียบ"
                onClick={() => navigate('/shop/settings/notify')}
              />
              <SettingsHubCard
                icon="sun"
                tone="cool"
                title="หน้าตาแอป"
                detail={`ธีม${THEME[display.theme]} · ตัวอักษร${SIZE[display.textSize]}`}
                onClick={() => navigate('/shop/settings/display')}
              />
            </SettingsHubSection>

            <SettingsHubSection title="บัญชี" cols={2}>
              <SettingsHubCard
                icon="lock"
                tone="blue"
                title="เปลี่ยนรหัสผ่าน"
                detail="เปลี่ยนรหัสผ่านสำหรับบัญชีนี้"
                onClick={() => navigate('/shop/settings/password')}
              />
              <SettingsHubCard
                icon="logout"
                tone="bad"
                title="ออกจากระบบ"
                detail={user?.email ? `${user.email} · ${roleLabel}` : roleLabel}
                danger
                onClick={() => setConfirmLogout(true)}
              />
            </SettingsHubSection>
          </div>
          <p className="st-ver">{`แอป ${APP_VER} · บอร์ดรุ่นล่าสุด ${newestFw ?? '–'}`}</p>
        </div>
        {logoutDialog}
      </PageFrame>
    )
  }

  return (
    <PageFrame title="ตั้งค่า" bell={bell}>
      {popover}
      <div className="st-stack">
        <section className="st-sec" aria-label="บัญชี">
          <List>
            <ListRow
              avatar={user?.firstName || user?.email || 'บัญชีผู้ใช้'}
              title={user?.firstName || user?.email || 'บัญชีผู้ใช้'}
              detail={user?.email ? `${user.email} · ${accountDetail}` : accountDetail}
            />
          </List>
        </section>

        <section className="st-sec" aria-label="งานของร้าน">
          <SectionHeader title="งานของร้าน" />
          <List>
            <ListRow
              icon="dl"
              tone="blue"
              title="อัปเดตบอร์ด"
              detail={fwDetail}
              trailing={
                outdated > 0 ? (
                  <>
                    <Badge level="blue">{outdated}</Badge>
                    <Icon name="right" size={16} />
                  </>
                ) : (
                  'chevron'
                )
              }
              onClick={() => navigate('/shop/settings/firmware')}
            />
            {!archived('shopStaff') && (
              <ListRow
                icon="users"
                tone="blue"
                lit={canTechs}
                title="ช่างในร้าน"
                detail="เพิ่มหรือลบบัญชีช่าง"
                trailing={canTechs ? 'chevron' : lockTail}
                onClick={() => ownerGate(canTechs, '/shop/settings/techs')}
              />
            )}
            <ListRow
              icon="shop"
              tone="power"
              lit={canInfo}
              title="ข้อมูลร้าน"
              detail={infoDetail}
              trailing={archived('shopStaff') || canInfo ? 'chevron' : lockTail}
              onClick={() => ownerGate(canInfo, '/shop/settings/info')}
            />
            {!archived('shopStaff') && (
              <ListRow
                icon="shield"
                tone="guard"
                title="ใครทำอะไรได้บ้าง"
                detail="สิทธิ์ของเจ้าของธุรกิจและลูกค้า"
                trailing="chevron"
                onClick={() => navigate('/shop/settings/roles')}
              />
            )}
          </List>
          {!archived('shopStaff') && (!canTechs || !canInfo) && <Note level="info">เมนูที่มีกุญแจ เฉพาะเจ้าของร้านเปิดได้</Note>}
        </section>

        <section className="st-sec" aria-label="แอป">
          <SectionHeader title="แอป" />
          <List>
            <ListRow
              icon="bell"
              tone="blue"
              title="การแจ้งเตือนของฉัน"
              detail="Telegram, อีเมล, ช่วงเงียบ"
              trailing="chevron"
              onClick={() => navigate('/shop/settings/notify')}
            />
            <ListRow
              icon="sun"
              tone="cool"
              title="หน้าตาแอป"
              detail={`ธีม${THEME[display.theme]} · ตัวอักษร${SIZE[display.textSize]}`}
              trailing="chevron"
              onClick={() => navigate('/shop/settings/display')}
            />
            <ListRow
              icon="lock"
              tone="blue"
              title="เปลี่ยนรหัสผ่าน"
              trailing="chevron"
              onClick={() => setPwOpen(true)}
            />
            <ListRow
              icon="logout"
              tone="bad"
              title="ออกจากระบบ"
              onClick={() => setConfirmLogout(true)}
            />
          </List>
        </section>

        <p className="st-ver">{`แอป ${APP_VER} · บอร์ดรุ่นล่าสุด ${newestFw ?? '–'}`}</p>
      </div>

      <PasswordSheet open={pwOpen} onClose={() => setPwOpen(false)} />
      {logoutDialog}
    </PageFrame>
  )
}

/** `/shop/settings/notify`: staff personal Telegram & alert preferences inside Shop Settings. */
export function ShopNotifySettingsScreen() {
  const online = useOnline()
  return (
    <DetailFrame
      title="การแจ้งเตือนของฉัน"
      subtitle="Telegram, อีเมล, ช่วงเงียบ"
      backTo="/shop/settings"
      state={online ? 'ready' : 'phoneOffline'}
    >
      <ShopChannelsTab telegramTo="/shop/settings/notify/telegram" />
    </DetailFrame>
  )
}
