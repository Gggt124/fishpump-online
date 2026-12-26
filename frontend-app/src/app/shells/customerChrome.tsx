// The customer's chrome around every F page (doc 3 3.5, 4.3): the computer menu's ponds and account,
// the narrow rail's ponds, and the bell with its box.
import { useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useMatch, useNavigate } from 'react-router'
import { useActiveAlerts } from '@/alerts/useAlerts'
import { archived } from '@/app/features'
import { useSession } from '@/app/session'
import type { AlertView } from '@/domain/alerts'
import { agoText, clockText } from '@/domain/format'
import { askedPond } from '@/pond/useCurrentPond'
import { lastPond, rememberPond, sortedPonds, usePonds, type PondItem } from '@/pond/usePonds'
import { NON_POND_SETTINGS } from '@/screens/settings/settingsMeta'
import { pondName } from '@/tb/queries'
import { Empty } from '@/ui/Feedback'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { Popover } from '@/ui/Popover'
import { SideFooter, type NavItemProps, type RailPond } from '@/ui/SideNav'
import type { SearchResult } from '@/ui/TopBar'
import type { ShellProps } from './AppShell'
import type { ShellValue } from './ShellContext'

const LOOK: Record<RailPond['level'], { icon: IconName; tone: Tone }> = {
  ok: { icon: 'ok', tone: 'guard' },
  warn: { icon: 'warn', tone: 'warn' },
  bad: { icon: 'bad', tone: 'bad' },
  off: { icon: 'off', tone: 'off' },
}

/** One line for a pond in a list (board เลือกบ่อ): its state word, then what matters most. */
function pondLine(p: PondItem): string {
  const v = p.view
  if (!v) return p.failed ? 'อ่านสถานะไม่ได้' : 'กำลังอ่านสถานะ…'
  if (v.level === 'bad') return `ต้องแก้ · ${v.title.replace(/^ต้องแก้ตอนนี้: /, '')}`
  if (v.level === 'off') return v.lastTs === null ? 'ติดต่อไม่ได้' : `ติดต่อไม่ได้ · ค่าล่าสุด ${clockText(v.lastTs)}`
  if (v.level === 'warn') return v.title === 'ต้องดู' ? `ต้องดู · ${v.detail}` : v.title
  return v.temp.value === null ? 'ปกติ' : `ปกติ · ${v.temp.value.toFixed(1)}°`
}

/** The level, icon, colour and line of a pond; a pond not read yet (or unreadable) is `off`. */
export function pondLook(p: PondItem): { level: RailPond['level']; icon: IconName; tone: Tone; line: string } {
  const level = p.view?.level ?? 'off'
  return { level, ...LOOK[level], line: pondLine(p) }
}

function settingsPondIdOf(pathname: string): string | null {
  const m = pathname.match(/^\/settings\/([^/]+)(?:\/|$)/)
  if (!m || NON_POND_SETTINGS.has(m[1])) return null
  return m[1]
}

/** The pond the customer is on: the one in the address, else the one last chosen (every tab uses the same pond). */
function useCurrentPondId(): string | null {
  const pondMatch = useMatch('/pond/:pondId/*')?.params.pondId
  const { pathname, state } = useLocation()
  return pondMatch ?? settingsPondIdOf(pathname) ?? askedPond(state) ?? lastPond()
}

/** Called once in CustomerF: the parts of the computer menu that every customer F page shares. */
const PAGES: Array<{ to: string; label: string; icon: IconName; words: string }> = [
  { to: '', label: 'ภาพรวมบ่อ', icon: 'pond', words: 'ภาพรวม บ่อ สถานะ' },
  { to: '/water/temp', label: 'อุณหภูมิน้ำ', icon: 'temp', words: 'อุณหภูมิ น้ำ ร้อน เย็น' },
  { to: '/water/ph', label: 'ค่า pH', icon: 'ph', words: 'ph กรด ด่าง' },
  { to: '/pump', label: 'ปั๊มน้ำ', icon: 'pump', words: 'ปั๊ม น้ำ หยุด เปิด ปลดล็อก กันเดินแห้ง' },
  { to: '/cooling', label: 'ชิลเลอร์', icon: 'cool', words: 'ชิลเลอร์ ความเย็น' },
  { to: '/wash', label: 'ล้างกรอง', icon: 'wash', words: 'ล้างกรอง กรอง' },
  { to: '/power', label: 'ไฟฟ้า', icon: 'power', words: archived('powerCost') ? 'ไฟ ไฟฟ้า วัตต์' : 'ไฟ ไฟฟ้า วัตต์ ค่าไฟ' },
]
const TABS: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/graph', label: 'กราฟ', icon: 'chart' },
  { to: '/alerts', label: 'แจ้งเตือน', icon: 'bell' },
  { to: '/settings', label: 'ตั้งค่า', icon: 'gear' },
]

export function useCustomerChrome(): Pick<ShellValue, 'navSections' | 'navFooter' | 'railPonds' | 'search'> {
  const [query, setQuery] = useState('')
  const { active } = useActiveAlerts()
  const { ponds } = usePonds()
  const { user } = useSession()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const current = useCurrentPondId()
  const open = (id: string) => {
    if (pathname === '/settings' || pathname === '/settings/') {
      rememberPond(id)
      navigate('/settings', { state: { pondId: id } })
      return
    }
    if (settingsPondIdOf(pathname)) {
      // Q5=A: defer rememberPond until SettingsShell sees the committed :deviceId
      navigate(pathname.replace(/^\/settings\/[^/]+/, `/settings/${id}`))
      return
    }
    rememberPond(id)
    navigate(`/pond/${id}`)
  }
  const sorted = sortedPonds(ponds)
  const items: NavItemProps[] = sorted.map((p) => {
    const look = pondLook(p)
    return { icon: look.icon, tone: look.tone, text: pondName(p), detail: look.line, current: p.id === current, onClick: () => open(p.id) }
  })
  const railPonds: RailPond[] = sorted.map((p) => ({ name: pondName(p), level: pondLook(p).level, onClick: () => open(p.id) }))
  const name = user?.firstName || user?.email || ''
  const navFooter = user ? (
    <SideFooter account={{ name, detail: `ลูกค้า · ${user.email}`, onClick: () => navigate('/settings') }} />
  ) : undefined
  // what the box finds: the ponds, the pages of the pond on screen, the tabs, and the alerts that are on now
  const q = query.trim().toLowerCase()
  const go = (to: string) => () => {
    setQuery('')
    navigate(to)
  }
  const hits = (text: string) => text.toLowerCase().includes(q)
  const results: SearchResult[] = !q
    ? []
    : [
        ...sorted.filter((p) => hits(pondName(p))).map((p) => ({ key: `p${p.id}`, icon: pondLook(p).icon, label: pondName(p), detail: pondLook(p).line, onSelect: go(`/pond/${p.id}`) })),
        ...(current ? PAGES.filter((g) => hits(`${g.label} ${g.words}`)).map((g) => ({ key: `g${g.to}`, icon: g.icon, label: g.label, detail: 'หน้าของบ่อนี้', onSelect: go(`/pond/${current}${g.to}`) })) : []),
        ...TABS.filter((t) => hits(t.label)).map((t) => ({ key: `t${t.to}`, icon: t.icon, label: t.label, onSelect: go(t.to) })),
        ...active.filter((a) => hits(`${a.title} ${a.pondName}`)).map((a) => ({ key: `a${a.id}`, icon: ITEM[a.level].icon, label: a.title, detail: `แจ้งเตือน · ${a.pondName}`, onSelect: go(`/alerts/${a.id}`) })),
      ].slice(0, 8)
  const search = { label: 'ค้นหา', value: query, onChange: setQuery, onClear: () => setQuery(''), placeholder: 'ค้นหาบ่อ เรื่องแจ้ง หรือหน้า', results }
  return {
    search,
    navSections: items.length ? [{ title: 'บ่อของฉัน', count: items.length, items }] : undefined,
    navFooter,
    railPonds,
  }
}

/** A phone number as a tel: address wants it: digits and a leading +. */
export function telOf(phone: string): string {
  return phone.replace(/[^\d+]/g, '')
}

/** CRITICAL > MAJOR > MINOR > WARNING (then newest first). */
const RANK: Record<string, number> = { CRITICAL: 0, MAJOR: 1, MINOR: 2, WARNING: 3 }

const ITEM: Record<AlertView['level'], { icon: IconName; box: string; word: string }> = {
  bad: { icon: 'bad', box: 'aico ai-bad t-bad', word: 'อันตราย' },
  warn: { icon: 'warn', box: 'aico ai-warn t-warn', word: 'เตือน' },
  info: { icon: 'info', box: 'aico ai-blue t-blue', word: 'ข้อมูล' },
}

/** The bell of a customer page (doc 2 8.3): the count of unacknowledged alerts of every pond, and its box with the
 *  three most severe and a link to all of them. The page passes `bell` to its frame and renders `popover`. */
export function useCustomerBell(shopLinks = false): { bell: ShellProps['bell']; popover: ReactNode } {
  const { active, raw, unacked } = useActiveAlerts()
  const [open, setOpen] = useState(false)
  // the times in the box are as of opening it
  const [openedAt, setOpenedAt] = useState(0)
  const anchor = useRef<HTMLButtonElement>(null)
  const close = () => setOpen(false)
  const rank = (v: AlertView) => RANK[raw[v.id]?.severity ?? ''] ?? 4
  const worst = active.filter((v) => !v.acked).sort((a, b) => rank(a) - rank(b) || b.since - a.since)
  const top = worst.slice(0, 3)
  const more = worst.length - top.length
  const alertsBase = shopLinks ? '/shop/alerts' : '/alerts'
  const popover = (
    <Popover
      open={open}
      onClose={close}
      anchor={anchor}
      title="แจ้งเตือน"
      footer={
        <Link className="popft" to={alertsBase} onClick={close}>
          {more > 0 && <span className="popmore">อีก <span className="num">{more}</span> รายการ</span>}
          <span className="popall">ดูทั้งหมด<Icon name="right" size={16} /></span>
        </Link>
      }
    >
      {top.length === 0 ? (
        <Empty icon="ok" tone="guard" title="ไม่มีแจ้งเตือนใหม่" />
      ) : (
        top.map((v) => (
          <Link key={v.id} className="aitem" to={`${alertsBase}/${v.id}`} onClick={close}>
            <span className={ITEM[v.level].box}>
              <Icon name={ITEM[v.level].icon} size={22} style="duo" />
            </span>
            <span className="rtx">
              <span className="rt">{v.title}</span>
              <span className="rd">
                <b className={`sev ${v.level}`}>{ITEM[v.level].word}</b> · {v.pondName} · {agoText(openedAt - v.since)}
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
  return { bell: { count: unacked, onClick: toggle, expanded: open, anchor }, popover }
}

/** For the pond page's strip (doc 3 3.5): the first other pond in danger, in the order of the pond list. */
export function useOtherPondDanger(currentId: string): { name: string; id: string } | null {
  const { ponds } = usePonds()
  const p = sortedPonds(ponds).find((x) => x.id !== currentId && x.view?.level === 'bad')
  return p ? { name: pondName(p), id: p.id } : null
}
