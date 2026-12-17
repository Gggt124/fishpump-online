import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { archived } from '@/app/features'
import { DetailFrame, PageFrame, SettingsPane } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { useOnline } from '@/app/useOnline'
import { AppShell } from '@/app/shells/AppShell'
import { useShell } from '@/app/shells/ShellContext'
import { useShopBellPopover } from '@/app/shells/shopChrome'
import { compareVersion } from '@/domain/ota'
import { can } from '@/domain/permissions'
import { useDisplay } from '@/settings/useDisplay'
import { useShopPonds } from '@/shop/useShopPonds'
import { useShopProfile } from '@/shop/useShopProfile'
import { useTb } from '@/tb/context'
import { Badge } from '@/ui/Badge'
import { Dialog } from '@/ui/Dialog'
import { Icon } from '@/ui/Icon'
import { List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { PageHeader } from '@/ui/PageHeader'
import { SettingsLayout, SettingsNav } from '@/ui/SettingsLayout'
import { useToast } from '@/ui/Toast'
import { PasswordSheet } from '@/screens/settings/PasswordPanel'
import { FirmwareScreen } from './FirmwareScreen'
import { ShopChannelsTab } from './ShopAlertsScreen'

const APP_VER = '1.0'
const THEME = { light: 'สว่าง', dark: 'มืด', system: 'ตามมือถือ' } as const
const SIZE = { normal: 'ปกติ', large: 'ใหญ่', xlarge: 'ใหญ่มาก' } as const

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

/** `/shop/settings` phone hub or desktop `SettingsLayout` shell wrapping nested `/shop/settings/*` views. */
export function ShopSettingsScreen() {
  const layout = useLayout()
  const phone = layout === 'phone'
  const shell = useShell()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const toast = useToast()
  const { user, role, signOut } = useSession()
  const { profile } = useShopProfile()
  const { outdated } = useOutdatedCount()
  const { bell, popover } = useShopBellPopover()
  const [confirmLogout, setConfirmLogout] = useState(false)

  if (phone) {
    return <Outlet />
  }

  const canTechs = role !== null && can(role, 'shop.techs')
  const canInfo = role !== null && can(role, 'shop.info')
  const ownerGate = (allowed: boolean, to: string) => {
    if (!allowed) {
      if (!archived('shopStaff')) toast.show('เฉพาะเจ้าของร้าน')
    } else navigate(to)
  }

  const workItems = [
    {
      icon: 'dl' as const,
      text: 'อัปเดตบอร์ด',
      tone: 'blue' as const,
      count: outdated > 0 ? outdated : undefined,
      current: pathname === '/shop/settings' || pathname === '/shop/settings/firmware' || pathname === '/shop/firmware',
      onClick: () => navigate('/shop/settings/firmware'),
    },
    {
      icon: 'users' as const,
      text: 'ช่างในร้าน',
      tone: 'blue' as const,
      locked: archived('shopStaff') ? false : !canTechs,
      current: pathname === '/shop/settings/techs',
      onClick: () => ownerGate(canTechs, '/shop/settings/techs'),
    },
    {
      icon: 'shop' as const,
      text: 'ข้อมูลร้าน',
      tone: 'power' as const,
      locked: archived('shopStaff') ? false : !canInfo,
      current: pathname === '/shop/settings/info',
      onClick: () => ownerGate(canInfo, '/shop/settings/info'),
    },
    {
      icon: 'shield' as const,
      text: 'ใครทำอะไรได้บ้าง',
      tone: 'guard' as const,
      current: pathname === '/shop/settings/roles',
      onClick: () => navigate('/shop/settings/roles'),
    },
  ]

  const sections = [
    {
      title: 'งานของร้าน',
      items: archived('shopStaff')
        ? workItems.filter((i) => i.text !== 'ช่างในร้าน' && i.text !== 'ใครทำอะไรได้บ้าง')
        : workItems,
    },
    {
      title: 'แอป',
      items: [
        {
          icon: 'bell' as const,
          text: 'การแจ้งเตือนของฉัน',
          tone: 'blue' as const,
          current: pathname === '/shop/settings/notify',
          onClick: () => navigate('/shop/settings/notify'),
        },
        {
          icon: 'sun' as const,
          text: 'หน้าตาแอป',
          tone: 'cool' as const,
          current: pathname === '/shop/settings/display',
          onClick: () => navigate('/shop/settings/display'),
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
          current: pathname === '/shop/settings/password',
          onClick: () => navigate('/shop/settings/password'),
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

  const shopName = profile?.name || 'ร้านของฉัน'
  const who = user?.firstName || user?.email || 'บัญชีร้าน'

  return (
    <AppShell {...shell} title="ร้าน" bell={bell}>
      {popover}
      <PageHeader
        title="ร้าน"
        description={`${who} · ${role === 'owner' ? 'เจ้าของธุรกิจ' : 'ช่าง'} · ${shopName}`}
      />
      <SettingsLayout
        nav={
          <div className="shop-stack">
            <SettingsNav sections={sections} />
            {!archived('shopStaff') && (!canTechs || !canInfo) && <Note level="info">เมนูที่มีกุญแจ เฉพาะเจ้าของร้านเปิดได้</Note>}
          </div>
        }
      >
        <SettingsPane>
          <Outlet />
        </SettingsPane>
      </SettingsLayout>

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

/** `/shop/settings` index route: Phone Hub on mobile; Firmware panel on narrow/desk. */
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

  if (layout !== 'phone') {
    return <FirmwareScreen />
  }

  const canTechs = role !== null && can(role, 'shop.techs')
  const canInfo = role !== null && can(role, 'shop.info')
  const roleLabel = role === 'owner' ? 'เจ้าของธุรกิจ' : 'ช่าง'
  const shopName = profile?.name || 'ร้านของฉัน'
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

  return (
    <PageFrame title="ร้าน" bell={bell}>
      {popover}
      <div className="st-stack">
        <section className="st-sec" aria-label="บัญชี">
          <List>
            <ListRow
              icon="user"
              tone="blue"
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
              detail={outdated > 0 ? `ยังเป็นรุ่นเก่า ${outdated} บ่อ` : newestFw ? `รุ่นล่าสุด ${newestFw}` : 'ดูสถานะอัปเดตบอร์ด'}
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
              detail={profile?.name || (archived('shopExtendedInfo') ? 'ชื่อร้าน เบอร์ติดต่อ และที่อยู่เซิร์ฟเวอร์' : 'ชื่อร้าน เบอร์ติดต่อ และเวลาทำการ')}
              trailing={archived('shopStaff') || canInfo ? 'chevron' : lockTail}
              onClick={() => ownerGate(canInfo, '/shop/settings/info')}
            />
            {!archived('shopStaff') && (
              <ListRow
                icon="shield"
                tone="guard"
                title="ใครทำอะไรได้บ้าง"
                detail="สิทธิ์ของเจ้าของร้าน ช่าง และลูกค้า"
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
      <Dialog
        open={confirmLogout}
        title="ออกจากระบบ?"
        detail="คุณต้องเข้าสู่ระบบใหม่อีกครั้งเมื่อกลับมาใช้งาน"
        tone="bad"
        confirm={{ label: 'ออกจากระบบ', variant: 'danger', onClick: () => signOut() }}
        cancel={{ onClick: () => setConfirmLogout(false) }}
      />
    </PageFrame>
  )
}

/** `/shop/settings/notify`: staff personal Telegram & alert preferences inside Shop Settings. */
export function ShopNotifySettingsScreen() {
  const online = useOnline()
  return (
    <DetailFrame
      title="การแจ้งเตือนของฉัน"
      subtitle="แต่ละคนตั้งช่องทางของตัวเอง"
      backTo="/shop/settings"
      state={online ? 'ready' : 'phoneOffline'}
    >
      <ShopChannelsTab />
    </DetailFrame>
  )
}
