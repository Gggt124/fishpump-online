import { useQuery } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useActiveAlerts } from '@/alerts/useAlerts'
import { archived } from '@/app/features'
import { qk, STALE_TIME } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import type { AlertView } from '@/domain/alerts'
import { agoText } from '@/domain/format'
import { compareVersion } from '@/domain/ota'
import { levelOf, shopOrder } from '@/domain/overview'
import type { Level } from '@/domain/pond'
import { useShopPonds } from '@/shop/useShopPonds'
import { useShopProfile } from '@/shop/useShopProfile'
import { useTb } from '@/tb/context'
import { Empty } from '@/ui/Feedback'
import { Icon, type IconName } from '@/ui/Icon'
import { Popover } from '@/ui/Popover'
import { SideFooter, type RailPond } from '@/ui/SideNav'
import type { SearchResult } from '@/ui/TopBar'
import type { ShellProps } from './AppShell'
import type { ShellValue } from './ShellContext'

const RANK: Record<string, number> = { CRITICAL: 0, MAJOR: 1, MINOR: 2, WARNING: 3 }

const ITEM: Record<AlertView['level'], { icon: IconName; box: string; word: string }> = {
  bad: { icon: 'bad', box: 'aico ai-bad t-bad', word: 'อันตราย' },
  warn: { icon: 'warn', box: 'aico ai-warn t-warn', word: 'เตือน' },
  info: { icon: 'info', box: 'aico ai-blue t-blue', word: 'ข้อมูล' },
}

const POND_ICON: Record<Level, IconName> = {
  ok: 'ok',
  warn: 'warn',
  bad: 'bad',
  off: 'off',
}

/** Shop desktop/narrow sidebar chrome, store identity card, `งานของร้าน` section, and global `Ctrl+K` search. */
export function useShopChrome(): Pick<ShellValue, 'navHeader' | 'navSections' | 'navFooter' | 'railPonds' | 'search'> & { unackedShop: number } {
  const tb = useTb()
  const { user, role } = useSession()
  const { ponds } = useShopPonds()
  const { profile } = useShopProfile()
  const { active } = useActiveAlerts()
  const navigate = useNavigate()
  const { pathname, search: searchStr } = useLocation()
  const [query, setQuery] = useState('')
  const staff = role === 'owner' || (!archived('shopStaff') && role === 'technician')

  const customers = useQuery({
    queryKey: qk.customers(),
    queryFn: () => tb.listCustomers(),
    enabled: !!user && staff,
    staleTime: STALE_TIME.static,
  })
  const packages = useQuery({
    queryKey: qk.fwPackages(),
    queryFn: () => tb.firmwarePackages(),
    enabled: !!user && staff,
    staleTime: STALE_TIME.static,
  })

  const newestFw = packages.data?.[0]?.version ?? null
  const outdated = newestFw ? ponds.filter((p) => p.fw !== null && compareVersion(p.fw, newestFw) < 0).length : 0
  const customerCount = customers.data
    ? customers.data.length
    : new Set(ponds.map((p) => p.customerId).filter((c) => c !== null)).size
  const shopName = profile?.name || 'ร้านของฉัน'
  const unackedShop = active.filter((a) => a.shopAck === null).length

  const navHeader = archived('shopChromeBox') ? undefined : (
    <div className="shop-storebox">
      <span className="rico">
        <Icon name="shop" size={20} style="duo" tone="power" />
      </span>
      <span className="rtx">
        <b>{shopName}</b>
        <span className="num">{`${ponds.length} บ่อ · ${customerCount} ราย`}</span>
      </span>
    </div>
  )

  const tabParam = new URLSearchParams(searchStr).get('tab')
  const navSections: ShellProps['navSections'] = [
    {
      title: 'งานของร้าน',
      items: [
        {
          icon: 'dl',
          text: 'อัปเดตบอร์ด',
          count: outdated > 0 ? outdated : undefined,
          current: pathname === '/shop/firmware' || pathname === '/shop/settings/firmware',
          onClick: () => navigate('/shop/settings/firmware'),
        },
        {
          icon: 'add',
          text: 'เพิ่มบ่อ',
          current: pathname === '/shop/add',
          onClick: () => navigate('/shop/add'),
        },
        {
          icon: 'tune',
          text: 'การแจ้งเตือนของฉัน',
          current: pathname === '/shop/alerts' && tabParam === 'channels',
          onClick: () => navigate('/shop/alerts?tab=channels'),
        },
      ],
    },
  ]

  const accountName = user?.firstName || user?.email || ''
  const roleLabel = role === 'owner' ? 'เจ้าของธุรกิจ' : role === 'technician' ? 'ช่าง' : 'ลูกค้า'
  const navFooter = user ? (
    <SideFooter
      account={{
        name: accountName,
        detail: `${roleLabel} · ${shopName}`,
        onClick: () => navigate('/shop/settings'),
      }}
    />
  ) : undefined

  const ordered = shopOrder(ponds)
  const railPonds: RailPond[] = ordered.map((p) => ({
    name: p.name,
    level: levelOf(p),
    onClick: () => navigate(`/shop/pond/${p.id}`),
  }))

  const q = query.trim().toLowerCase()
  const hits = (text: string | null | undefined) => !!text && text.toLowerCase().includes(q)
  const go = (to: string) => () => {
    setQuery('')
    navigate(to)
  }
  const results: SearchResult[] = !q
    ? []
    : [
        ...ordered
          .filter((p) => hits(p.name) || hits(p.deviceName) || hits(p.customerTitle))
          .map((p) => ({
            key: `p-${p.id}`,
            icon: POND_ICON[levelOf(p)],
            label: p.name,
            detail: p.customerTitle ? `${p.customerTitle} · ${p.deviceName}` : p.deviceName,
            onSelect: go(`/shop/pond/${p.id}`),
          })),
        ...(customers.data ?? [])
          .filter((c) => hits(c.title) || hits(c.phone) || hits(c.email))
          .map((c) => ({
            key: `c-${c.id}`,
            icon: 'user' as const,
            label: c.title,
            detail: [c.phone, c.email].filter(Boolean).join(' · ') || 'ลูกค้า',
            onSelect: go(`/shop/customers/${c.id}`),
          })),
        ...active
          .filter((a) => hits(a.title) || hits(a.pondName))
          .map((a) => ({
            key: `a-${a.id}`,
            icon: ITEM[a.level].icon,
            label: a.title,
            detail: `แจ้งเตือน · ${a.pondName}`,
            onSelect: go(`/shop/alerts/${a.id}`),
          })),
      ].slice(0, 8)

  return {
    navHeader,
    navSections,
    navFooter,
    railPonds,
    search: {
      label: 'ค้นหา',
      value: query,
      onChange: setQuery,
      onClear: () => setQuery(''),
      placeholder: 'ค้นหาบ่อ ลูกค้า หรือบอร์ด',
      results,
    },
    unackedShop,
  }
}

/** Shop header bell counting active alarms where `shopAck === null` and opening `"ยังไม่มีใครรับทราบ"` popover. */
export function useShopBellPopover(): { bell: ShellProps['bell']; popover: ReactNode } {
  const { active, raw } = useActiveAlerts()
  const [open, setOpen] = useState(false)
  const [openedAt, setOpenedAt] = useState(0)
  const anchor = useRef<HTMLButtonElement>(null)
  const close = () => setOpen(false)
  const rank = (v: AlertView) => RANK[raw[v.id]?.severity ?? ''] ?? 4
  const unacked = active.filter((v) => v.shopAck === null).sort((a, b) => rank(a) - rank(b) || b.since - a.since)
  const top = unacked.slice(0, 3)
  const more = unacked.length - top.length

  const popover = (
    <Popover
      open={open}
      onClose={close}
      anchor={anchor}
      title="ยังไม่มีใครรับทราบ"
      footer={
        <Link className="popft" to="/shop/alerts" onClick={close}>
          {more > 0 && <span className="popmore">อีก <span className="num">{more}</span> รายการ</span>}
          <span className="popall">ดูทั้งหมด<Icon name="right" size={16} /></span>
        </Link>
      }
    >
      {top.length === 0 ? (
        <Empty icon="ok" tone="guard" title="ไม่มีเรื่องค้าง · ทุกบ่อเรียบร้อย" />
      ) : (
        top.map((v) => (
          <Link key={v.id} className="aitem" to={`/shop/alerts/${v.id}`} onClick={close}>
            <span className={ITEM[v.level].box}>
              <Icon name={ITEM[v.level].icon} size={22} style="duo" />
            </span>
            <span className="rtx">
              <span className="rt">{`${v.pondName} · ${v.title}`}</span>
              <span className="rd">
                <b className={`sev ${v.level}`}>{ITEM[v.level].word}</b> · {agoText(openedAt - v.since)}
              </span>
            </span>
          </Link>
        ))
      )}
    </Popover>
  )

  const toggle = () => {
    setOpenedAt(Date.now())
    setOpen((o) => !o)
  }

  return { bell: { count: unacked.length, onClick: toggle, expanded: open, anchor }, popover }
}
