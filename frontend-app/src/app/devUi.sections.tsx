import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import type { GaugeView } from '@/domain/pond'
import type { EnergyBar } from '@/domain/history'
import { AlertStrip } from '@/ui/AlertStrip'
import { AppBar } from '@/ui/AppBar'
import { Avatar } from '@/ui/Avatar'
import { Badge, StatusChip, type BadgeLevel } from '@/ui/Badge'
import { BarChart } from '@/ui/BarChart'
import { BottomNav } from '@/ui/BottomNav'
import { BrandLogo } from '@/ui/BrandLogo'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Checkbox } from '@/ui/Checkbox'
import { DataTable, type DataTableColumn } from '@/ui/DataTable'
import { Dialog } from '@/ui/Dialog'
import { Drawer } from '@/ui/Drawer'
import { Empty, Progress, Skeleton, Spinner } from '@/ui/Feedback'
import { FilterChip, FilterTile } from '@/ui/FilterChip'
import { Gauge } from '@/ui/Gauge'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { IconButton } from '@/ui/IconButton'
import { ICONS } from '@/ui/icons.gen'
import { Inspector } from '@/ui/Inspector'
import { LineChart } from '@/ui/LineChart'
import { KeyValueRow, List, ListRow, OptionRow, SectionHeader } from '@/ui/List'
import { MiniChart } from '@/ui/MiniChart'
import { NavStylePicker } from '@/ui/NavStylePicker'
import { Note } from '@/ui/Note'
import { PageHeader } from '@/ui/PageHeader'
import { Phrases } from '@/ui/Phrases'
import { OverlayLayerContext } from '@/ui/overlayLayer'
import { Popover } from '@/ui/Popover'
import { PowerCard } from '@/ui/PowerCard'
import { PumpButton } from '@/ui/PumpButton'
import { SaveBar } from '@/ui/SaveBar'
import { Segmented } from '@/ui/Segmented'
import { SettingsBackBar, SettingsCard, SettingsHubCard, SettingsHubSection, SettingsLayout, SettingsNav, SettingsSplit } from '@/ui/SettingsLayout'
import { Sheet } from '@/ui/Sheet'
import { NavItem, SideFooter, SideNav, SideRail } from '@/ui/SideNav'
import { StatusHero } from '@/ui/StatusHero'
import { StatusWord } from '@/ui/StatusWord'
import { StepSlider } from '@/ui/StepSlider'
import { Stepper } from '@/ui/Stepper'
import { Switch } from '@/ui/Switch'
import { Tabs } from '@/ui/Tabs'
import { PasswordField, SearchField, TextArea, TextField } from '@/ui/TextField'
import { Ticker } from '@/ui/Ticker'
import { Toast, ToastHost, useToast } from '@/ui/Toast'
import { TopBar } from '@/ui/TopBar'
import { TopTabs } from '@/ui/TopTabs'
import { DeviceRow, Kpi, Widget } from '@/ui/Widget'
import { FormFrame, PageFrame } from './frames'
import { useLayout } from './layout'
import { AppShell } from './shells/AppShell'
import { CUSTOMER_TABS, SHOP_TABS, type NavTab } from './shells/nav'
import { ShellProvider } from './shells/ShellContext'
import { useUnsavedGuard } from './unsaved'

// The sections follow design/canvas/project/F-System.dc.html (build_f_system.py), heading by heading.
// devUi.test.tsx checks that every part exported from src/ui is rendered here.

const noop = () => {}
const cx = (...c: Array<string | false | undefined>) => c.filter(Boolean).join(' ')
/** a fixed clock, so the charts and screenshots do not move from one run to the next */
const BASE = new Date(2026, 11, 10, 8, 0).getTime()
const MIN = 60_000

// ---------------------------------------------------------------- gallery chrome

function Sec({ title, lead, one, children }: { title: string; lead?: string; one?: boolean; children: ReactNode }) {
  return (
    <section className="ui-sec">
      <h2>{title}</h2>
      {lead && <p className="ui-lead">{lead}</p>}
      <div className={one ? 'ui-blocks one' : 'ui-blocks'}>{children}</div>
    </section>
  )
}

function Blk({ title, code, note, wide, children }: { title: string; code: string; note?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'ui-blk wide' : 'ui-blk'}>
      <h3>
        {title} <code>{code}</code>
      </h3>
      {children}
      {note && <p className="ui-note">{note}</p>}
    </div>
  )
}

/** One state. `hov` and `foc` copy the :hover and :focus-visible looks (devUi.css), since a pointer can only be in one place. */
function Cell({ lab, hov, prs, foc, block, children }: { lab: string; hov?: boolean; prs?: boolean; foc?: boolean; block?: boolean; children: ReactNode }) {
  return (
    <div className="ui-cell">
      <div className={cx('ui-cin', block && 'block', hov && 'ui-hov', prs && 'ui-prs', foc && 'ui-foc')}>{children}</div>
      <span className="ui-lab">{lab}</span>
    </div>
  )
}

function Grid({ n, phone = 2, children }: { n: number; phone?: number; children: ReactNode }) {
  const cols = useLayout() === 'phone' ? Math.min(n, phone) : n
  return <div className="ui-grid" style={{ '--n': cols } as CSSProperties}>{children}</div>
}

/** A box that holds what is fixed to the screen: its transform makes it the containing block of position:fixed.
 *  It turns the overlay layer off, so a sample overlay (or a frame's toast) renders inside it, not over the gallery. */
function Frm({ h, children }: { h: number; children: ReactNode }) {
  return (
    <div className="ui-frm" style={{ height: `${h / 16}rem` }}>
      <OverlayLayerContext.Provider value={null}>{children}</OverlayLayerContext.Provider>
    </div>
  )
}

/** An overlay shown open for comparing with the board. It mounts for real once (so the markup is the part's own),
 *  then a copy of its DOM stays and the live one unmounts: no focus trap, no scroll lock, nothing to press. */
function Frozen({ h, children }: { h: number; children: ReactNode }) {
  const layout = useLayout()
  return (
    <Frm h={h}>
      <Freeze key={layout}>{children}</Freeze>
    </Frm>
  )
}

function Freeze({ children }: { children: ReactNode }) {
  const live = useRef<HTMLDivElement>(null)
  const scroll = useRef<[number, number] | null>(null)
  const [html, setHtml] = useState<string | null>(null)
  // before any effect of the overlay runs (its focus trap scrolls the page to it); once, as StrictMode runs effects twice
  useLayoutEffect(() => {
    scroll.current ??= [window.scrollX, window.scrollY]
  }, [])
  // a parent's effect runs after its children's, so the overlay is in the DOM by now
  useEffect(() => {
    setHtml(live.current?.innerHTML ?? '')
    if (scroll.current) window.scrollTo(...scroll.current)
  }, [])
  if (html === null) return <div ref={live} className="ui-fz">{children}</div>
  return <div className="ui-fz" inert dangerouslySetInnerHTML={{ __html: html }} />
}

/** Live overlays: a button opens the real thing (focus trap, Esc, scroll lock and all). */
function Opener({ label, children }: { label: string; children: (open: boolean, close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" size="sm" icon="play" onClick={() => setOpen(true)}>{label}</Button>
      {children(open, () => setOpen(false))}
    </>
  )
}

// ---------------------------------------------------------------- the board's header

function Head() {
  return (
    <header className="ui-head">
      <h1>F ระบบ · ขาวสะอาด</h1>
      <p className="ui-lead">
        ทุกชิ้นใน <code>src/ui</code> ทุกสถานะ เรียงตามบอร์ด F ระบบ · ใช้แถบด้านบนสลับสว่าง/มืด ตัวหนังสือใหญ่ ปิดภาพขยับ และมือถือ/คอม ·
        ช่อง "ชี้" และ "โฟกัส" เป็นภาพจำลอง (ของจริงลองด้วยเมาส์และแป้น Tab) · ของที่ลอยทับแสดงแบบเปิดค้าง และมีปุ่ม "เปิด" ให้ลองของจริง
      </p>
    </header>
  )
}

// ---------------------------------------------------------------- สีและค่าพื้นฐาน

const SURFACES = ['page', 'surface', 'sidebar', 'bar-bg', 'field', 'popover', 'hover', 'selected', 'th-bg', 'skeleton', 'line', 'hair', 'field-line', 'off-line', 'track']
const INKS = ['ink', 'ink2', 'ink3']
const PRIMARY = ['primary', 'primary-hover', 'accent', 'primary-ink', 'primary-soft', 'primary-line']
const STATUS = ['ok', 'ok-bg', 'warn', 'warn-bg', 'bad', 'bad-bg', 'off', 'danger', 'ok-hero']
const TONE_ICON: Record<Tone, IconName> = {
  temp: 'temp', ph: 'ph', power: 'power', pump: 'pump', blue: 'info', cool: 'cool', wash: 'wash', guard: 'guard', warn: 'warn', bad: 'bad', off: 'off', idle: 'gear',
}
const TONES = Object.keys(TONE_ICON) as Tone[]

// what each token is for, as the board F-System says (build_f_system.py SURF / INK / PRI / STAT / TONES)
const USE: Record<string, string> = {
  page: 'พื้นหน้า', surface: 'การ์ด แผง drawer', sidebar: 'เมนูข้าง แถบบน (คอม)', 'bar-bg': 'หัวจอ เมนูล่าง แถบบันทึก · ทึบ',
  field: 'ช่องกรอก ปุ่ม − +', popover: 'เมนูเด้ง กล่องกระดิ่ง', hover: 'เอาเมาส์ชี้ (คอม)', selected: 'แถว / เมนูที่เลือก',
  'th-bg': 'หัวตาราง', skeleton: 'กล่องรอโหลด', line: 'เส้นคั่นแถว', hair: 'ขอบการ์ด หัวจอ แถบ', 'field-line': 'ขอบช่องกรอก',
  'off-line': 'ขอบป้ายไม่มีสถานะ', track: 'ราง แถบเลื่อน เกจ',
  ink: 'หัวข้อ ค่าหลัก', ink2: 'ตัวหนังสือรอง ป้ายช่อง', ink3: 'คำอธิบาย เวลา หน่วย',
  primary: 'ปุ่มหลัก สวิตช์ ติ๊ก', 'primary-hover': 'ชี้ปุ่มหลัก', accent: 'แถบเลื่อน ขีดแท็บ เส้นกราฟ', 'primary-ink': 'ลิงก์ ของที่เลือก',
  'primary-soft': 'พื้นของที่เลือก', 'primary-line': 'ขอบของที่เลือก',
  ok: 'ปกติ', 'ok-bg': 'พื้นปกติ', 'ok-hero': 'แถบสรุปปกติ', warn: 'ระวัง', 'warn-bg': 'พื้นระวัง', off: 'ไม่ตอบ / ไม่ทราบ',
  bad: 'อันตราย (ตัวหนังสือ)', 'bad-bg': 'พื้นอันตราย', danger: 'พื้นแดง ปุ่มลบ ตัวเลขแจ้งเตือน',
  temp: 'อุณหภูมิ', ph: 'pH', power: 'ไฟฟ้า ร้าน', pump: 'ปั๊ม Wi‑Fi คน', blue: 'ข้อมูล (ใช้สีปั๊ม)', cool: 'ชิลเลอร์ หน้าตาแอป', wash: 'ล้างกรอง',
  guard: 'กันปั๊มเดินแห้ง', 'tone-warn': 'ไอคอนระวัง', 'tone-bad': 'ไอคอนอันตราย', 'tone-off': 'ไม่ตอบ', idle: 'เส้น ไม่ได้เลือก',
}

/** The token's real value, read from the page (so it is right in light and dark): written straight into the text, no state. */
function TokenValue({ vars }: { vars: string[] }) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const cs = getComputedStyle(el)
    el.textContent = vars.map((v) => cs.getPropertyValue(v).trim()).filter(Boolean).join(' / ')
  })
  return <small ref={ref} className="num ui-hex" />
}

function Swatches({ names }: { names: string[] }) {
  return (
    <div className="ui-sw">
      {names.map((n) => (
        <span key={n} className="ui-swi">
          <i style={{ background: `var(--${n})` }} />
          <span className="ui-swt">
            <code>--{n}</code>
            <TokenValue vars={[`--${n}`]} />
            {USE[n] && <small>{USE[n]}</small>}
          </span>
        </span>
      ))}
    </div>
  )
}

function Tokens() {
  return (
    <Sec title="สีและค่าพื้นฐาน" lead="ชื่อ token ตรงกับ styles/f/tokens.css · โหมดมืดมีค่าของตัวเอง ไม่ได้กลับสีอัตโนมัติ">
      <Blk title="พื้นและเส้น" code="--page … --track"><Swatches names={SURFACES} /></Blk>
      <Blk title="ตัวหนังสือ" code="--ink --ink2 --ink3">
        <Swatches names={INKS} />
        {INKS.map((n) => (
          <p key={n} style={{ color: `var(--${n})`, margin: '.25rem 0' }}>ตัวหนังสือ --{n} · น้ำเย็นเกินตอนกลางคืน</p>
        ))}
      </Blk>
      <Blk title="สีหลัก (น้ำเงิน)" code="--primary …"><Swatches names={PRIMARY} /></Blk>
      <Blk title="สถานะ" code="--ok --warn --bad --off"><Swatches names={STATUS} /></Blk>
      <Blk title="สีประจำอุปกรณ์ (tone)" code="--tone-*" note="ไอคอน duotone สองชั้น: หลัก / จาง (ความทึบ .75)">
        <div className="ui-sw ui-tones">
          {TONES.map((t) => {
            const v = t === 'blue' ? 'pump' : t
            return (
              <span key={t} className="ui-swi">
                <Icon name={TONE_ICON[t]} size={28} style={t === 'off' || t === 'idle' ? 'line' : 'duo'} tone={t} />
                <span className="ui-swt">
                  <code>{t}</code>
                  <TokenValue vars={t === 'idle' ? ['--tone-idle'] : [`--tone-${v}`, `--tone-${v}-duo`]} />
                  <small>{USE[`tone-${t}`] ?? USE[t]}</small>
                </span>
              </span>
            )
          })}
        </div>
      </Blk>
    </Sec>
  )
}

// ---------------------------------------------------------------- ตัวหนังสือ ระยะ มุม ความลอย

const TYPE = [
  ['caption', '--fs-caption', 'เมื่อวาน 21:45 · หน่วย · แกนกราฟ', '12 · 400–500'],
  ['small', '--fs-small', 'ต่ำกว่า 22.0° นาน 15 นาที', '13 · 400–600'],
  ['body', '--fs-body', 'น้ำเย็นเกินตอนกลางคืน', '15 มือถือ / 14 คอม'],
  ['title-s', '--fs-title-s', 'หัวการ์ด ชื่อแผง', '16 · 600'],
  ['title', '--fs-title', 'ตั้งเวลาปั๊ม', '17 มือถือ / 24 คอม · 600'],
] as const
const SPACE = [2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32]
const RADII = ['r-xs', 'r-sm', 'r-md', 'r-lg', 'r-xl', 'r-sheet', 'r-full']
const SHADOWS = [
  ['shadow-ring-card', 'การ์ด (ไม่มีเงา)'], ['shadow-ring-well', 'กล่องในการ์ด'], ['shadow-ring-field', 'ช่องกรอก'],
  ['shadow-pop', 'เมนูเด้ง'], ['shadow-sheet', 'แผ่นล่าง'], ['shadow-modal', 'หน้าต่างถาม'],
] as const
const Z = [
  ['0', 'เนื้อหา'], ['4', 'แถบบันทึก'], ['5', 'หัวจอ เมนูล่าง แถบบน'], ['6', 'เมนูข้าง'], ['7', 'เมนูแบบแคบ'],
  ['20', 'กล่องกระดิ่ง'], ['30', 'แผงขวา'], ['40', 'แผ่นล่าง'], ['50', 'หน้าต่างถาม'], ['60', 'แจ้งชั่วคราว'],
] as const
const MOTION = [
  ['fast', '0.18s ease-out', 'หน้าใหม่ค่อยๆ ปรากฏ กล่องที่ปรากฏ'], ['base', '0.2s', 'สวิตช์ สีพื้นที่เปลี่ยน'],
  ['move', '0.26s cubic-bezier(.3,.8,.3,1)', 'ช่องที่เลือกเลื่อนตาม'], ['panel', '0.28s cubic-bezier(.2,.8,.2,1)', 'แผงขวา แผ่นล่าง'],
] as const

function Foundations() {
  return (
    <Sec title="ตัวหนังสือ ระยะ มุม ความลอย">
      <Blk title="ตัวหนังสือ" code="--fs-*" note="IBM Plex Sans Thai 400/500/600 · ตัวเลข Prompt tabular-nums · ใหญ่ = รากตัวหนังสือ ×1.15">
        {TYPE.map(([name, v, text, spec]) => (
          <div key={name} className="ui-type">
            <span className="ui-swt"><code>{name}</code><small>{spec} · IBM Plex</small></span>
            <span style={{ fontSize: `var(${v})`, fontWeight: name.startsWith('title') ? 600 : 400 }}>{text}</span>
          </div>
        ))}
        <div className="ui-type">
          <span className="ui-swt"><code>value</code><small>24 มือถือ / 28 คอม · 500 · Prompt</small></span>
          <span className="num" style={{ fontSize: 'var(--fs-value)', fontWeight: 500 }}>26.4°</span>
        </div>
        <div className="ui-type">
          <span className="ui-swt"><code>value-l</code><small>32 มือถือ / 40 คอม · 400 · Prompt</small></span>
          <span className="num" style={{ fontSize: 'var(--fs-value-l)', fontWeight: 400 }}>182 W</span>
        </div>
      </Blk>
      <Blk title="ระยะ (ฐาน 4)" code="--sp-*">
        {SPACE.map((n) => (
          <div key={n} className="ui-space">
            <code>{n}</code>
            <i style={{ width: `var(--sp-${n})` }} />
          </div>
        ))}
      </Blk>
      <Blk title="มุมโค้ง" code="--r-*">
        <div className="ui-row">
          {RADII.map((r) => (
            <span key={r} className="ui-rad">
              <i style={{ borderRadius: `var(--${r})` }} />
              <code>{r}</code>
            </span>
          ))}
        </div>
      </Blk>
      <Blk title="ระดับความลอย (ไม่มีเงาบนการ์ด)" code="--shadow-*">
        <div className="ui-row">
          {SHADOWS.map(([s, use]) => (
            <span key={s} className="ui-rad">
              <i style={{ boxShadow: `var(--${s})`, border: 0 }} />
              <code>{s}</code>
              <small>{use}</small>
            </span>
          ))}
        </div>
      </Blk>
      <Blk title="ลำดับชั้น z-index" code="z-index" note="ค่าจริงใน styles/f · แจ้งชั่วคราวอยู่บนสุด · แถบทุกแถบอยู่ใต้กล่องกระดิ่ง">
        <div className="ui-row">
          {Z.map(([z, what]) => (
            <span key={z} className="ui-z"><b className="num">{z}</b> {what}</span>
          ))}
        </div>
      </Blk>
      <Blk title="ภาพเคลื่อนไหว (ทุกเวลา × --m)" code="--t-*" note="ปิดภาพขยับ = --m เป็น 0">
        <table className="ui-mt">
          <thead><tr><th scope="col">ชื่อ</th><th scope="col">เวลา</th><th scope="col">ใช้ที่</th></tr></thead>
          <tbody>
            {MOTION.map(([n, t, use]) => (
              <tr key={n}><td><code>{n}</code></td><td className="num">{t}</td><td>{use}</td></tr>
            ))}
          </tbody>
        </table>
      </Blk>
    </Sec>
  )
}

// ---------------------------------------------------------------- ไอคอน

function Icons() {
  const names = Object.keys(ICONS).sort() as IconName[]
  return (
    <Sec title="ไอคอน" lead="ชุด Solar · Bold Duotone = สองชั้นมีสี · Linear = เส้น · กลุ่ม NEUTRAL (กุญแจ ดินสอ เมฆขาด ถังขยะ โทรศัพท์) เป็นเส้นเสมอ" one>
      <Blk title="ทุกไอคอน (duo · เส้น)" code="Icon">
        <div className="ui-icons">
          {names.map((n) => (
            <span key={n} className="ui-ic">
              <span>
                <Icon name={n} size={24} style="duo" tone="blue" />
                <Icon name={n} size={24} />
              </span>
              <code>{n}</code>
            </span>
          ))}
        </div>
      </Blk>
      <Blk title="ขนาด" code='size="16…34"'>
        <div className="ui-row">
          {([16, 18, 20, 22, 24, 28, 34] as const).map((s) => (
            <span key={s} className="ui-tone">
              <Icon name="pump" size={s} style="duo" tone="pump" />
              <code>{s}</code>
            </span>
          ))}
        </div>
      </Blk>
    </Sec>
  )
}

// ---------------------------------------------------------------- โครงหน้าจอ

const DEMO_TABS: NavTab[] = CUSTOMER_TABS.map((t, i) => (i === 0 ? { ...t, to: '/_ui' } : t.to === '/alerts' ? { ...t, badge: 3 } : t))
const SHOP_DEMO_TABS: NavTab[] = SHOP_TABS.map((t, i) => (i === 0 ? { ...t, to: '/_ui' } : t.to === '/shop/settings' ? { ...t, ownerOnly: true } : t))
const bell = { count: 3, onClick: noop, expanded: false }
const account = { name: 'สมชาย ใจดี', onClick: noop }

function PondBody() {
  return (
    <div className="flex flex-col gap-3">
      <StatusHero level="ok" title="ปลาปลอดภัย · ทุกค่าปกติ" detail="อัปเดตเมื่อ 8 วินาทีที่แล้ว" />
      <Card title="อุณหภูมิน้ำ" icon="temp" tone="temp">
        <Kpi value="26.4" unit="°C" level="ok" status="ปกติ · ช่วง 24–30°" />
      </Card>
    </div>
  )
}

function LeavePromptDemo() {
  const [dirty, setDirty] = useState(false)
  const [fails, setFails] = useState(false)
  const navigate = useNavigate()
  const { dialog: prompt } = useUnsavedGuard(dirty, () => new Promise((ok) => setTimeout(() => ok({ ok: !fails }), 800)))
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Checkbox label="มีที่แก้ค้างอยู่ (dirty)" checked={dirty} onChange={setDirty} />
      <Checkbox label="บันทึกไม่สำเร็จ" checked={fails} onChange={setFails} />
      <Button variant="secondary" size="sm" icon="back" onClick={() => navigate('/_ui')}>ลองออกจากหน้านี้</Button>
      {prompt}
    </div>
  )
}

function Layouts() {
  const desk = useLayout() !== 'phone'
  return (
    <Sec title="โครงหน้าจอ" lead="จุดเปลี่ยน layout: ไม่ถึง 768px = มือถือ · 768–1023px = คอมแบบแคบ · 1024px ขึ้นไป = คอม · สลับด้วยปุ่ม มือถือ/คอม ด้านบน" one>
      <Blk title="โครงแอป" code="AppShell" note="มือถือ: หัวจอ + เนื้อหา + เมนูล่าง · คอม: เมนูข้าง 244 + แถบบน 60 · เนื้อหาเลื่อนได้ส่วนเดียว · ร้าน: ลูกค้ากดแท็บ ร้าน ไม่ได้ (กุญแจ)">
        <Grid n={desk ? 1 : 2} phone={1}>
          <Cell lab="ลูกค้า · หน้าแรกของแท็บ" block>
            <Frm h={desk ? 600 : 640}>
              <AppShell
                kind="customer"
                tabs={DEMO_TABS}
                title="บ่อหลังบ้าน"
                bell={bell}
                account={account}
                crumbs={[{ text: 'บ่อของฉัน', onClick: noop }, { text: 'บ่อหลังบ้าน' }]}
                search={{ label: 'ค้นหา', value: '', onChange: noop, onClear: noop, placeholder: 'ค้นหาบ่อ กฎ หรือแจ้งเตือน', shortcut: 'Ctrl K' }}
                navSections={[{ title: 'บ่อของฉัน', count: 2, items: [
                  { icon: 'bad', tone: 'bad', text: 'บ่อหลังบ้าน', detail: 'น้ำร้อน 31.2°', onClick: noop },
                  { icon: 'ok', tone: 'guard', text: 'บ่อหน้าบ้าน', detail: 'ทุกค่าปกติ', onClick: noop },
                ] }]}
                navFooter={<SideFooter shop={{ name: 'ร้านปลาสวย', detail: 'ร้านดูแล · 02-123-4567', onCall: noop }} account={{ name: 'สมชาย ใจดี', detail: 'ลูกค้า', onClick: noop }} />}
              >
                <PondBody />
              </AppShell>
            </Frm>
          </Cell>
          <Cell lab="ร้าน · ลูกค้า (แท็บ ร้าน ล็อก)" block>
            <Frm h={desk ? 600 : 640}>
              {/* a ToastHost of its own (the app's is in ShellProvider), so the lock toast shows inside this frame */}
              <ToastHost>
                <AppShell kind="shop" tabs={SHOP_DEMO_TABS} role="technician" title="ภาพรวม" account={{ name: 'ช่างเอก', onClick: noop }}>
                  <Note>กดแท็บ ร้าน เพื่อดูข้อความ เฉพาะเจ้าของร้าน</Note>
                </AppShell>
              </ToastHost>
            </Frm>
          </Cell>
        </Grid>
      </Blk>
      <ShellProvider kind="customer" tabs={DEMO_TABS}>
        <Blk title="สถานะของหน้า" code="PageFrame · FormFrame" note="กำลังโหลด = กล่องรอรูปเดียวกับของจริง · โหลดไม่สำเร็จ = กล่อง bad + ลองใหม่ · มือถือไม่มีเน็ต = แถบเตือน off บนสุด · ฟอร์ม: มือถือไม่มีเมนูล่าง ปุ่มบันทึกติดล่างจอ">
          <Grid n={2} phone={1}>
            <Cell lab="กำลังโหลด (loading)" block>
              <Frm h={desk ? 380 : 520}><PageFrame title="บ่อหลังบ้าน" state="loading"><PondBody /></PageFrame></Frm>
            </Cell>
            <Cell lab="โหลดไม่สำเร็จ (loadError)" block>
              <Frm h={desk ? 380 : 520}><PageFrame title="บ่อหลังบ้าน" state="loadError" onRetry={noop}><PondBody /></PageFrame></Frm>
            </Cell>
            <Cell lab="มือถือไม่มีเน็ต (phoneOffline)" block>
              <Frm h={desk ? 380 : 520}><PageFrame title="บ่อหลังบ้าน" state="phoneOffline" bell={bell}><PondBody /></PageFrame></Frm>
            </Cell>
            <Cell lab="หน้าที่เป็นฟอร์ม (FormFrame)" block>
              <Frm h={desk ? 380 : 520}>
                <FormFrame title="ตั้งเวลาปั๊ม" subtitle="บ่อหลังบ้าน" save={{ onSave: noop, busy: false, error: null }}>
                  <KeyValueRow label="เปิดปั๊ม" value="45 นาที" numeric />
                  <KeyValueRow label="พัก" value="15 นาที" numeric />
                </FormFrame>
              </Frm>
            </Cell>
          </Grid>
        </Blk>
      </ShellProvider>
      <Blk title="ถามก่อนออกจากฟอร์ม" code="useUnsavedGuard · Dialog" note="บันทึก = ส่งแล้วไปต่อ (ไม่สำเร็จ = อยู่หน้าเดิม) · ทิ้งที่แก้ = ไปต่อ · แก้ต่อ = อยู่หน้าเดิม · ลองของจริง: ติ๊ก dirty แล้วกด ลองออกจากหน้านี้">
        <Grid n={2} phone={1}>
          <Cell lab="หน้าต่างถามก่อนออก (เปิดค้าง)" block>
            <Frozen h={360}>
              <Dialog
                open
                title="บันทึกที่แก้ไหม?"
                detail="ที่แก้ไว้ยังไม่ได้ส่งไปที่บอร์ด"
                confirm={{ label: 'บันทึก', variant: 'primary', onClick: noop }}
                extra={{ label: 'ทิ้งที่แก้', onClick: noop }}
                cancel={{ label: 'แก้ต่อ', onClick: noop }}
              />
            </Frozen>
          </Cell>
          <Cell lab="ลองของจริง" block>
            <LeavePromptDemo />
          </Cell>
        </Grid>
      </Blk>
    </Sec>
  )
}

// ---------------------------------------------------------------- ชิ้นส่วนมือถือ ทุกสถานะ

function Buttons() {
  return (
    <Blk title="ปุ่ม" code="Button" note="ปุ่มหลัก 1 ปุ่มต่อหน้า สูง 52 เต็มความกว้าง · ปุ่มรองวางนอกการ์ด · พื้นที่กดทุกปุ่มอย่างน้อย 44×44">
      <Grid n={3}>
        <Cell lab="หลัก · ปกติ"><Button variant="primary" icon="ok">บันทึกลงบอร์ด</Button></Cell>
        <Cell lab="หลัก · ชี้" hov><Button variant="primary" icon="ok">บันทึกลงบอร์ด</Button></Cell>
        <Cell lab="หลัก · กดอยู่ (ย่อ .98)" prs><Button variant="primary" icon="ok">บันทึกลงบอร์ด</Button></Cell>
        <Cell lab="หลัก · โฟกัสจากแป้นพิมพ์" foc><Button variant="primary" icon="ok">บันทึกลงบอร์ด</Button></Cell>
        <Cell lab="หลัก · รอบอร์ดตอบ (busy)"><Button variant="primary" icon="ok" busy>บันทึกลงบอร์ด</Button></Cell>
        <Cell lab="หลัก · ปิดใช้ (ความทึบ .4)"><Button variant="primary" icon="ok" disabled>บันทึกลงบอร์ด</Button></Cell>
        <Cell lab="รอง · ปกติ"><Button variant="secondary" icon="phone">โทรหาร้าน</Button></Cell>
        <Cell lab="รอง · ชี้" hov><Button variant="secondary" icon="phone">โทรหาร้าน</Button></Cell>
        <Cell lab="รอง · กดอยู่" prs><Button variant="secondary" icon="phone">โทรหาร้าน</Button></Cell>
        <Cell lab="รอง · โฟกัส" foc><Button variant="secondary" icon="phone">โทรหาร้าน</Button></Cell>
        <Cell lab="รอง · ปิดใช้"><Button variant="secondary" icon="phone" disabled>โทรหาร้าน</Button></Cell>
        <Cell lab="ทำแล้ว (เขียว ไม่ใช่ปุ่มกด)"><Button variant="done" icon="ok">รับทราบแล้ว</Button></Cell>
        <Cell lab="ลบ danger · ต้องถามก่อนเสมอ"><Button variant="danger" icon="trash">ลบกฎ</Button></Cell>
        <Cell lab="ลบ · ชี้" hov><Button variant="danger" icon="trash">ลบกฎ</Button></Cell>
        <Cell lab="ลบ · โฟกัส" foc><Button variant="danger" icon="trash">ลบกฎ</Button></Cell>
        <Cell lab="ลบ · ปิดใช้"><Button variant="danger" icon="trash" disabled>ลบกฎ</Button></Cell>
        <Cell lab="แก้อันตราย · pulse (ปุ่มเดียวต่อจอ)"><Button variant="danger" icon="powerbtn" pulse>ปิดปั๊ม</Button></Cell>
        <Cell lab="ลบแบบเบา quiet (ท้ายฟอร์ม)"><Button variant="quiet" icon="trash">ลบกฎนี้</Button></Cell>
        <Cell lab='เล็ก size="sm"'><Button variant="primary" size="sm">เชื่อมใหม่</Button></Cell>
        <Cell lab='เล็ก · รอ'><Button variant="primary" size="sm" busy busyText="กำลังเชื่อม…">เชื่อมใหม่</Button></Cell>
        <Cell lab='ลิงก์ variant="link"'><Button variant="link" icon="add">เพิ่มกฎ</Button></Cell>
      </Grid>
    </Blk>
  )
}

function SwitchDemo({ on, ...rest }: { on: boolean; locked?: boolean; disabled?: boolean; busy?: boolean }) {
  const [v, setV] = useState(on)
  return <Switch label="ปั๊มน้ำ" checked={v} onChange={setV} {...rest} />
}

function CheckDemo({ on, disabled }: { on: boolean; disabled?: boolean }) {
  const [v, setV] = useState(on)
  return <Checkbox label={v ? 'ติ๊ก' : 'ไม่ติ๊ก'} checked={v} onChange={setV} disabled={disabled} />
}

function Switches() {
  return (
    <Blk title="สวิตช์ · ช่องติ๊ก" code="Switch · Checkbox" note="สวิตช์ 50×30 · พื้นที่กดขยายเป็น 44 ด้วยขอบล่องหน · ภาพเลื่อน 200 ms · สวิตช์สั่งบอร์ดไม่พลิกเอง: รอ busy">
      <Grid n={6} phone={3}>
        <Cell lab="เปิด"><SwitchDemo on /></Cell>
        <Cell lab="ปิด"><SwitchDemo on={false} /></Cell>
        <Cell lab="ล็อก (เปิดเสมอ)"><SwitchDemo on locked /></Cell>
        <Cell lab="ปิดใช้"><SwitchDemo on={false} disabled /></Cell>
        <Cell lab="โฟกัส" foc><SwitchDemo on /></Cell>
        <Cell lab="รอบอร์ด (busy)"><SwitchDemo on busy /></Cell>
      </Grid>
      <Grid n={4} phone={2}>
        <Cell lab="ติ๊ก"><CheckDemo on /></Cell>
        <Cell lab="ไม่ติ๊ก"><CheckDemo on={false} /></Cell>
        <Cell lab="โฟกัส" foc><CheckDemo on /></Cell>
        <Cell lab="ปิดใช้"><CheckDemo on disabled /></Cell>
      </Grid>
    </Blk>
  )
}

function PumpButtonDemo() {
  const [on, setOn] = useState(true)
  return (
    <PumpButton
      state={on ? 'on' : 'off'}
      label={on ? 'ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด' : 'ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด'}
      onClick={() => setOn((v) => !v)}
    />
  )
}

function PumpButtons() {
  return (
    <Blk title="ปุ่มเปิดปิดปั๊ม" code="PumpButton" note="มือถือ 78×78 · คอม 64×64 · แตะสลับเปิด/ปิด · รอบอร์ด (busy) ยังโฟกัสได้แต่ไม่ส่งซ้ำ · ล็อก (locked) แตะดูวิธีปลดล็อกได้ · ออฟไลน์ (dead) กดไม่ได้">
      <Grid n={6} phone={3}>
        <Cell lab="แตะลองสลับ"><PumpButtonDemo /></Cell>
        <Cell lab="เปิด (on)"><PumpButton state="on" label="ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด" onClick={noop} /></Cell>
        <Cell lab="ปิด (off)"><PumpButton state="off" label="ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด" onClick={noop} /></Cell>
        <Cell lab="รอบอร์ด (busy)"><PumpButton state="busy" label="กำลังส่งคำสั่งปั๊มน้ำ" onClick={noop} /></Cell>
        <Cell lab="ล็อก (locked)"><PumpButton state="locked" label="ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก" onClick={noop} /></Cell>
        <Cell lab="ออฟไลน์ (dead)"><PumpButton state="dead" label="ออฟไลน์ สั่งปั๊มไม่ได้" onClick={noop} /></Cell>
      </Grid>
    </Blk>
  )
}

function Segs() {
  const [range, setRange] = useState('24h')
  const [kind, setKind] = useState<'temp' | 'ph' | 'power'>('ph')
  const [tab, setTab] = useState('over')
  return (
    <Blk title="ตัวเลือกแบบแบ่งช่อง · แท็บ" code="Segmented · Tabs">
      <Cell lab="ตัวเลือก 3 ช่อง · ช่องที่เลือกเป็นแผ่นเลื่อนตาม (0.26 วินาที)" block>
        <Segmented label="ช่วงเวลา" value={range} onChange={setRange} options={[{ value: '24h', text: '24 ชม.' }, { value: '7d', text: '7 วัน' }, { value: '30d', text: '30 วัน' }]} />
      </Cell>
      <Cell lab="ตัวเลือกที่มีไอคอน · ไอคอนมีสีเฉพาะช่องที่เลือก" block>
        <Segmented
          label="ค่า"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'temp', text: 'อุณหภูมิ', icon: 'temp', tone: 'temp' },
            { value: 'ph', text: 'pH', icon: 'ph', tone: 'ph' },
            { value: 'power', text: 'ไฟฟ้า', icon: 'power', tone: 'power' },
          ]}
        />
      </Cell>
      <Cell lab="ปิดใช้" block>
        <Segmented label="ช่วงเวลา" value="7d" onChange={noop} disabled options={[{ value: '24h', text: '24 ชม.' }, { value: '7d', text: '7 วัน' }, { value: '30d', text: '30 วัน' }]} />
      </Cell>
      <Cell lab="แท็บแบ่งส่วนของหน้า · ขีดใต้ accent (ไม่ใช่ตัวเลือก) · มีตัวนับ" block>
        <Tabs label="ส่วนของบ่อ" value={tab} onChange={setTab} tabs={[{ value: 'over', text: 'ภาพรวม' }, { value: 'dev', text: 'อุปกรณ์' }, { value: 'hist', text: 'ประวัติ', count: 4 }]} />
      </Cell>
    </Blk>
  )
}

const DELAYS = [
  { value: 0, text: 'ทันที' },
  { value: 10, text: '10 วิ' },
  { value: 60, text: '1 นาที' },
  { value: 300, text: '5 นาที' },
  { value: 900, text: '15 นาที' },
]

function StepperDemo({ start, ...rest }: { start: number; busy?: boolean }) {
  const [v, setV] = useState(start)
  return <Stepper label="เปิดปั๊ม" value={v} text={`${v} นาที`} min={1} max={120} onStep={(d) => setV((x) => x + d)} {...rest} />
}

function Adjust() {
  const [delay, setDelay] = useState(300)
  return (
    <Blk title="ปรับค่า" code="StepSlider · Stepper" note="รางเลื่อนแบบมีขั้น ใช้กับค่าที่เรียงจากน้อยไปมาก · กดค้างปุ่ม − + เพื่อเร่ง">
      <Cell lab="รางเลื่อนแบบมีขั้น" block>
        <StepSlider label="รอก่อนตัดปั๊ม" steps={DELAYS} value={delay} onChange={setDelay} />
      </Cell>
      <Cell lab="รางเลื่อน · ปิดใช้" block>
        <StepSlider label="รอก่อนตัดปั๊ม" steps={DELAYS} value={60} onChange={noop} disabled />
      </Cell>
      <Grid n={3} phone={2}>
        <Cell lab="ปรับทีละขั้น · ปกติ"><StepperDemo start={45} /></Cell>
        <Cell lab="ถึงค่าต่ำสุด (− ปิดใช้)"><StepperDemo start={1} /></Cell>
        <Cell lab="โฟกัส" foc><StepperDemo start={45} /></Cell>
        <Cell lab="รอบอร์ด (busy)"><StepperDemo start={45} busy /></Cell>
      </Grid>
      <Cell lab="รางเลื่อน · โฟกัส" foc block><StepSlider label="รอก่อนตัดปั๊ม" steps={DELAYS} value={300} onChange={noop} /></Cell>
    </Blk>
  )
}

function FieldDemo(props: { start: string; placeholder?: string; help?: string; error?: string; disabled?: boolean; lockedReason?: string; label?: string }) {
  const { start, label = 'ชื่อกฎ', ...rest } = props
  const [v, setV] = useState(start)
  return <TextField label={label} value={v} onChange={setV} {...rest} />
}

function Fields() {
  const [pw, setPw] = useState('koi-1234')
  const [q1, setQ1] = useState('')
  const [q2, setQ2] = useState('บางนา')
  const help = 'ชื่อนี้จะขึ้นในข้อความ Telegram'
  return (
    <Blk title="ช่องกรอก" code="TextField · PasswordField · SearchField" note="ป้ายอยู่บนช่องเสมอ (ไม่ใช้ป้ายลอยในช่อง) · ข้อความผิดอยู่ใต้ช่อง ติดไอคอน · ที่พิมพ์ไว้ไม่หายเมื่อผิด">
      <Grid n={2} phone={1}>
        <Cell lab="ว่าง" block><FieldDemo start="" placeholder="เช่น น้ำเย็นเกินตอนกลางคืน" help={help} /></Cell>
        <Cell lab="มีค่า" block><FieldDemo start="น้ำเย็นเกินตอนกลางคืน" help={help} /></Cell>
        <Cell lab="กำลังพิมพ์ (โฟกัส)" foc block><FieldDemo start="น้ำเย็นเกิน" help={help} /></Cell>
        <Cell lab="ผิด (error)" block><FieldDemo start="น้ำเย็นเกินตอนกลางคืนช่วงหน้าหนาวที่บ่อหลังบ้าน" error="ใส่ได้ไม่เกิน 40 ตัว" /></Cell>
        <Cell lab="ร้านล็อกไว้ (lockedReason)" block><FieldDemo label="ช่วงปกติ" start="24–30°" lockedReason="ร้านที่ดูแลล็อกค่านี้ไว้" /></Cell>
        <Cell lab="ปิดใช้ (disabled)" block><FieldDemo start="น้ำเย็นเกินตอนกลางคืน" disabled /></Cell>
        <Cell lab="รหัสผ่าน (ซ่อนเสมอ · ตากดดู)" block><PasswordField label="รหัสผ่าน" value={pw} onChange={setPw} autoComplete="current-password" /></Cell>
        <Cell lab="รหัสผ่าน · ผิด" block><PasswordField label="รหัสผ่าน" value={pw} onChange={setPw} autoComplete="current-password" error="รหัสผ่านไม่ถูก" /></Cell>
        <Cell lab="ค้นหา · ว่าง" block><SearchField label="ค้นหา" value={q1} onChange={setQ1} onClear={() => setQ1('')} placeholder="ค้นหาบ่อ ลูกค้า หรือบอร์ด" /></Cell>
        <Cell lab="ค้นหา · มีคำค้น" block><SearchField label="ค้นหา" value={q2} onChange={setQ2} onClear={() => setQ2('')} placeholder="ค้นหาบ่อ ลูกค้า หรือบอร์ด" /></Cell>
        <Cell lab="หลายบรรทัด (TextArea)" block><TextArea label="ข้อความถึงลูกค้า" value={help} onChange={noop} placeholder="เช่น เวลาเปิดทำการ" /></Cell>
      </Grid>
    </Blk>
  )
}

const LEVELS: Array<[BadgeLevel, string]> = [
  ['ok', 'ใช้อยู่ตอนนี้'],
  ['warn', 'เตือน'],
  ['bad', 'อันตราย'],
  ['off', 'ไม่เด้ง'],
  ['lock', 'เปิดเสมอ'],
  ['blue', 'ใหม่'],
]

function Tags() {
  const [pick, setPick] = useState<'bad' | 'warn' | 'off' | 'ok'>('bad')
  return (
    <Blk title="คำบอกสถานะ · ป้าย · ชิป" code="StatusWord · Badge · FilterChip · FilterTile" note="ป้ายสูง 22 ตัวหนังสือ 12 · ชิปที่เลือก = ขอบ primary-ink · การ์ดกรองที่เลือก = วงแหวน 2px accent · นับ 0 = จางแต่ยังกดได้">
      <div className="ui-row">
        <StatusWord level="ok">ปกติ</StatusWord>
        <StatusWord level="warn">ใกล้ขอบ</StatusWord>
        <StatusWord level="bad">สูงเกิน</StatusWord>
        <StatusWord level="off">ค่าล่าสุด</StatusWord>
      </div>
      <div className="ui-row">
        {LEVELS.map(([l, t]) => (
          <Badge key={l} level={l} icon={l === 'off' ? 'bell' : undefined}>{t}</Badge>
        ))}
      </div>
      <div className="ui-row">
        <FilterChip label="บ่อ" text="ทุกบ่อ" onClick={noop} />
        <FilterChip label="บ่อ" text="บ่อหลังบ้าน" selected onClick={noop} />
        <span className="ui-hov"><FilterChip label="บ่อ" text="ชี้" onClick={noop} /></span>
        <span className="ui-foc"><FilterChip label="บ่อ" text="โฟกัส" onClick={noop} /></span>
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        <FilterTile level="bad" count={2} text="อันตราย" unit="บ่อ" selected={pick === 'bad'} onClick={() => setPick('bad')} />
        <FilterTile level="warn" count={1} text="เตือน" unit="บ่อ" selected={pick === 'warn'} onClick={() => setPick('warn')} />
        <FilterTile level="off" count={0} text="ไม่ตอบ" unit="บ่อ" selected={pick === 'off'} onClick={() => setPick('off')} />
        <FilterTile level="ok" count={9} text="ปกติ" unit="บ่อ" selected={pick === 'ok'} onClick={() => setPick('ok')} />
      </div>
    </Blk>
  )
}

function Heroes() {
  return (
    <Blk title="แถบสถานะหน้าบ่อ" code="StatusHero" note="ปกติ = พื้น ok-hero · อันตราย = พื้น danger ทึบ ตัวหนังสือขาว มีปุ่ม ดู · ไม่ตอบ = ขาว ขอบ off-line · กำลังโหลด = กล่องรอ">
      <div className="flex flex-col gap-3">
        <StatusHero level="ok" title="ปลาปลอดภัย · ทุกค่าปกติ" detail="อัปเดตเมื่อ 8 วินาทีที่แล้ว" />
        <StatusHero level="bad" title="น้ำร้อน 31.2° · ต้องแก้ตอนนี้" detail="เกินช่วงปกติมา 10 นาที" action={{ label: 'ดู', onClick: noop }} />
        <StatusHero level="warn" title="ต้องดู · เซนเซอร์อุณหภูมิไม่ตอบ" detail="ติดต่อร้านเพื่อตรวจสายเซนเซอร์" action={{ label: 'ดู', onClick: noop }} />
        <StatusHero level="off" title="ติดต่อบอร์ดไม่ได้" detail="บอร์ดยังคุมปั๊มเองตามปกติ · ค่าล่าสุด 21:54" />
        <StatusHero level="loading" title="กำลังโหลด" detail="" />
      </div>
    </Blk>
  )
}

function Strips() {
  return (
    <Blk title="แถบเตือนบนสุด" code="AlertStrip" note="อันตราย = role alert · เตือน = role status · ไม่ตอบ = ไม่มีปุ่ม · ทั้งแถบกดได้เมื่อมีปุ่ม">
      <div className="flex flex-col gap-3">
        <AlertStrip level="bad" icon="bad" title="บ่อหลังบ้าน · น้ำร้อน 31.2°" detail="ต้องแก้ตอนนี้ แตะเพื่อสลับไปดู" action={{ label: 'ดู', onClick: noop }} />
        <AlertStrip level="warn" icon="linkx" title="แจ้งเตือนส่งเข้า Telegram ไม่ได้" detail="ระหว่างนี้ส่งทาง email ให้ทุกระดับแทน" action={{ label: 'เชื่อมใหม่', onClick: noop }} />
        <AlertStrip level="off" icon="cloudx" title="มือถือไม่มีอินเทอร์เน็ต" detail="ค่าที่เห็นเป็นค่าล่าสุด · สั่งเครื่องไม่ได้ตอนนี้" />
      </div>
    </Blk>
  )
}

function Notes() {
  return (
    <Blk title="กล่องอธิบาย" code="Note">
      <div className="flex flex-col gap-3">
        <Note>อยากเปลี่ยนค่าในกฎนี้ ให้ร้านที่ดูแลแก้ให้</Note>
        <Note level="warn">บอร์ดยังไม่ได้รับค่าใหม่ จะส่งให้เมื่อบอร์ดกลับมาออนไลน์</Note>
        <Note level="bad"><b>ส่งไปที่บอร์ดไม่สำเร็จ</b> ที่แก้ยังอยู่ในหน้านี้ ลองกดอีกครั้ง</Note>
      </div>
    </Blk>
  )
}

function Lists() {
  const [rule, setRule] = useState(true)
  const [wifi, setWifi] = useState('5g')
  return (
    <Blk title="รายการ" code="List · ListRow · KeyValueRow · OptionRow · SectionHeader" note="แถวสูงอย่างน้อย 60 · เส้นคั่นเริ่มหลังไอคอน · ใหม่ = ไอคอนสี + จุดแดง · รับทราบแล้ว = ไอคอนเส้น · แถวตัวเลือกในแผ่นล่างไม่มีลูกศร">
      <SectionHeader title="กฎแจ้งเตือน" note="ส่งเข้า Telegram" action={{ label: 'เพิ่มกฎ', icon: 'add', onClick: noop }} />
      <List>
        <ListRow icon="timer" tone="pump" title="ตั้งเวลาปั๊ม" detail="ชุดเวลา 1 เปิด 45 · พัก 15 นาที" trailing="chevron" onClick={noop} />
        <ListRow icon="bad" tone="bad" title="น้ำร้อน 31.2° เกินช่วงปกติ" detail={<><b className="ui-bad">อันตราย</b> · 10 นาทีที่แล้ว</>} unread trailing="chevron" onClick={noop} />
        <ListRow icon="info" tone="blue" unread={false} title="บอร์ดอัปเดตเป็นรุ่น 0.5.0 แล้ว" detail="ข้อมูล · รับทราบแล้ว" trailing="chevron" onClick={noop} />
        <ListRow icon="temp" tone="temp" title="น้ำเย็นเกินตอนกลางคืน" detail="ต่ำกว่า 22.0° นาน 15 นาที · เตือน" trailing={<Switch label="น้ำเย็นเกินตอนกลางคืน" checked={rule} onChange={setRule} />} />
        <ListRow icon="wash" tone="wash" lit={false} title="ล้างกรอง · ปิดอยู่ (lit=false)" detail="ทุกวัน 06:00 นาน 3 นาที" trailing="chevron" onClick={noop} />
        <KeyValueRow label="ตัดปั๊มเมื่อไม่มีน้ำนาน" value="10 วินาที" numeric />
        <KeyValueRow label="บอร์ด" value="FP-0042" />
      </List>
      <div className="ui-hov">
        <List>
          <ListRow icon="wash" tone="wash" title="ตั้งเวลาล้างกรอง · ชี้ / กดค้าง" detail="ทุกวัน 06:00 นาน 3 นาที" trailing="chevron" onClick={noop} />
        </List>
      </div>
      <div role="radiogroup" aria-label="Wi-Fi" className="lst">
        <OptionRow icon="wifi" title="บ้านสมชาย_5G" detail="สัญญาณดี · ใช้อยู่" selected={wifi === '5g'} onSelect={() => setWifi('5g')} />
        <OptionRow icon="wifi" title="บ้านสมชาย" detail="สัญญาณพอใช้" selected={wifi === '24'} onSelect={() => setWifi('24')} />
        <OptionRow icon="wifi" tone="off" title="ห้องเก็บของ" detail="สัญญาณอ่อน" selected={wifi === 'x'} onSelect={() => setWifi('x')} />
      </div>
    </Blk>
  )
}

function People() {
  return (
    <Blk title="รูปคน" code="Avatar" note="ตัวแรกของชื่อ · สระหน้า (เ แ โ ใ ไ) ข้ามไปตัวถัดไป · ชื่อเขียนข้างเสมอ">
      <div className="ui-row">
        <Avatar name="สมชาย" />
        <Avatar name="ชไมพร" />
        <Avatar name="เกษม" />
        <Avatar name="รุ่ง" size={32} />
        <Avatar name="anna" size={32} />
      </div>
    </Blk>
  )
}

function ToastTry() {
  const toast = useToast()
  return (
    <div className="ui-row">
      <Button variant="secondary" size="sm" onClick={() => toast.show('บันทึกลงบอร์ดแล้ว')}>แจ้ง info</Button>
      <Button variant="secondary" size="sm" onClick={() => toast.show('ส่งข้อความทดสอบแล้ว', { level: 'done' })}>แจ้ง done</Button>
      <Button variant="secondary" size="sm" onClick={() => toast.show('บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง', { level: 'bad' })}>แจ้ง bad</Button>
      <Button variant="secondary" size="sm" onClick={() => toast.show('ลบกฎแล้ว', { action: { label: 'เลิกทำ', onPress: noop } })}>แจ้งพร้อมปุ่ม</Button>
    </div>
  )
}

function Toasts() {
  return (
    <Blk title="แจ้งชั่วคราว" code="Toast · ToastHost" note="อยู่ใต้หัวจอ 4 วินาทีแล้วหาย · เรื่องผิดพลาดค้างจนกดปิด · พื้นเข้มเหมือนกันทั้งสองโหมด · มือถือทีละอัน คอมซ้อนได้ 3">
      <div className="flex flex-col gap-3">
        <Toast>บันทึกลงบอร์ดแล้ว</Toast>
        <Toast level="done">ส่งข้อความทดสอบเข้า Telegram แล้ว</Toast>
        <Toast level="bad" onClose={noop}>บอร์ดไม่ตอบคำสั่ง ปั๊มยังทำงานอยู่ ลองอีกครั้ง</Toast>
        <Toast action={{ label: 'เลิกทำ', onPress: noop }}>ลบกฎแล้ว</Toast>
      </div>
      <ToastTry />
    </Blk>
  )
}

function Feedbacks() {
  return (
    <Blk title="ว่าง · กำลังโหลด · รอ · ขั้นตอน" code="Empty · Skeleton · Spinner · Progress" note="กล่องรอโหลดมีรูปเดียวกับของจริง · วงหมุนใช้เมื่อรอคำตอบจากบอร์ดเท่านั้น">
      <Grid n={2} phone={1}>
        <Cell lab="ว่าง" block>
          <div className="ui-box"><Empty icon="ok" tone="guard" title="ไม่มีเรื่องใหม่" detail="มีเรื่องเมื่อไรจะส่งเข้า Telegram ทันที" /></div>
        </Cell>
        <Cell lab="ว่าง · มีปุ่ม" block>
          <div className="ui-box"><Empty icon="list" tone="off" title="ยังไม่มีกฎ" action={{ label: 'เพิ่มกฎ', onClick: noop }} /></div>
        </Cell>
        <Cell lab="กำลังโหลด · รอบอร์ด" block>
          <div className="ui-box flex flex-col gap-3">
            <Skeleton w="60%" h={14} />
            <Skeleton w="100%" h={46} r={12} />
            <span className="flex items-center gap-2"><Spinner size={22} /><span className="ui-cap">รอบอร์ดยืนยัน…</span></span>
          </div>
        </Cell>
        <Cell lab="วงหมุน 18/20/22 · บนพื้นเข้ม" block>
          <div className="ui-row">
            <Spinner size={18} />
            <Spinner />
            <Spinner size={22} />
            <span className="ui-darkchip"><Spinner onDark /></span>
          </div>
        </Cell>
      </Grid>
      <Cell lab="ขั้นตอน 2 จาก 3" block><Progress steps={3} done={2} /></Cell>
    </Blk>
  )
}

const PHONE_TABS = [
  { key: 'pond', text: 'บ่อ', icon: 'pond' as const },
  { key: 'graph', text: 'กราฟ', icon: 'chart' as const },
  { key: 'alerts', text: 'แจ้งเตือน', icon: 'bell' as const, count: 3 },
  { key: 'set', text: 'ตั้งค่า', icon: 'gear' as const },
]

function Bars() {
  const [tab, setTab] = useState('alerts')
  return (
    <Blk title="หัวจอ · เมนูล่าง · แถบบันทึก" code="AppBar · BottomNav · SaveBar">
      <Cell lab="หัวจอทึบ สูง 96 (รวมแถบสถานะเครื่อง 44) · ซ้าย กลับ / ขวา กระดิ่ง · ชื่อหน้า + บรรทัดรอง" block>
        <div className="ui-box0">
          <AppBar title="ตั้งเวลาปั๊ม" subtitle="บ่อหลังบ้าน" left="back" onBack={noop} right={<IconButton icon="bell" label="แจ้งเตือน 3 เรื่องใหม่" dot onClick={noop} />} />
        </div>
      </Cell>
      <Cell lab="หัวจอหน้าแรก · ซ้าย บัญชี · ชื่อเป็นตัวสลับบ่อ" block>
        <div className="ui-box0">
          <AppBar title="บ่อหลังบ้าน" left="account" accountName="สมชาย" onAccount={noop} onTitle={noop} right={<IconButton icon="bell" label="แจ้งเตือน" onClick={noop} />} />
        </div>
      </Cell>
      <Cell lab="เมนูล่าง 4 ช่องเท่ากัน สูง 78 · ช่องที่อยู่ = ไอคอนสี + แคปซูล primary-soft" block>
        <div className="ui-box0"><BottomNav tabs={PHONE_TABS} current={tab} onChange={setTab} /></div>
      </Cell>
      <Cell lab="แท็บบน (TopTabs) · ตัวเลือกรูปแบบเมนู · โลโก้" block>
        <div className="ui-box0"><TopTabs tabs={PHONE_TABS} current={tab} onChange={setTab} /></div>
        <div style={{ marginTop: 'var(--sp-12)' }}><NavStylePicker value="bottom" onChange={noop} /></div>
        <div style={{ marginTop: 'var(--sp-12)' }}><BrandLogo /></div>
      </Cell>
      <Cell lab="เมนูล่างของร้าน · ลูกค้า: แท็บ ร้าน มีกุญแจ" block>
        <div className="ui-box0">
          <BottomNav
            tabs={[
              { key: 'pond', text: 'บ่อ', icon: 'pond' },
              { key: 'cust', text: 'ลูกค้า', icon: 'users' },
              { key: 'alerts', text: 'แจ้งเตือน', icon: 'bell' },
              { key: 'shop', text: 'ร้าน', icon: 'shop', locked: true },
            ]}
            current="pond"
            onChange={noop}
          />
        </div>
      </Cell>
      <Cell lab="หน้าที่เป็นฟอร์ม: ไม่มีเมนูล่าง ปุ่มบันทึกติดล่างจอ" block>
        <div className="ui-box0">
          <SaveBar note="ค่าใหม่จะใช้ทันทีที่บอร์ดได้รับ">
            <Button variant="primary" icon="ok">บันทึกลงบอร์ด</Button>
          </SaveBar>
        </div>
      </Cell>
    </Blk>
  )
}

function PondSheetBody() {
  return (
    <div role="radiogroup" aria-label="บ่อ">
      <OptionRow icon="bad" tone="bad" title="บ่อหลังบ้าน" detail="น้ำร้อน 31.2°" selected onSelect={noop} />
      <OptionRow icon="ok" tone="guard" title="บ่อหน้าบ้าน" detail="ทุกค่าปกติ" selected={false} onSelect={noop} />
      <OptionRow icon="off" tone="off" title="บ่อพักน้ำ" detail="ไม่ตอบ · ค่าล่าสุด 21:54" selected={false} onSelect={noop} />
    </div>
  )
}

const deleteDialog = {
  title: 'ลบกฎ "น้ำเย็นเกินตอนกลางคืน"?',
  detail: 'ลบแล้วจะไม่มีแจ้งเตือนเรื่องนี้อีก กู้คืนไม่ได้',
  confirm: { label: 'ลบกฎ', variant: 'danger' as const, icon: 'trash' as const, onClick: noop },
  cancel: { onClick: noop },
}

function Overlays() {
  return (
    <Blk title="แผ่นล่าง · หน้าต่างถาม" code="Sheet · Dialog" note="แผ่นล่าง: ปัดลงหรือแตะพื้นมืดเพื่อปิด (คอม: หน้าต่างกลางจอ 460) · หน้าต่างถาม: เรื่องที่ย้อนไม่ได้ · โฟกัสแรกอยู่ที่ ยกเลิก">
      <Grid n={1}>
        <Cell lab="แผ่นล่าง: เลือกจากรายการ" block>
          <Frozen h={360}>
            <Sheet open onClose={noop} title="เลือกบ่อ"><PondSheetBody /></Sheet>
          </Frozen>
        </Cell>
        <Cell lab="หน้าต่างถาม: ลบ (danger)" block>
          <Frozen h={360}>
            <Dialog open {...deleteDialog} />
          </Frozen>
        </Cell>
        <Cell lab="หน้าต่างถาม: ยืนยัน (primary) · รอบอร์ด (busy)" block>
          <Frozen h={360}>
            <Dialog open title="รีสตาร์ตบอร์ด?" detail="ปั๊มจะหยุดราว 30 วินาทีแล้วกลับมาทำงานเอง" confirm={{ label: 'รีสตาร์ต', variant: 'primary', onClick: noop, busy: true }} cancel={{ onClick: noop }} />
          </Frozen>
        </Cell>
        <Cell lab="ลองของจริง" block>
          <div className="ui-row">
            <Opener label="เปิดแผ่นล่าง">
              {(open, close) => (
                <Sheet open={open} onClose={close} title="เลือกบ่อ" footer={<Button variant="secondary" onClick={close}>ปิด</Button>}>
                  <PondSheetBody />
                </Sheet>
              )}
            </Opener>
            <Opener label="เปิดหน้าต่างถาม">
              {(open, close) => <Dialog open={open} {...deleteDialog} confirm={{ ...deleteDialog.confirm, onClick: close }} cancel={{ onClick: close }} />}
            </Opener>
          </div>
        </Cell>
      </Grid>
    </Blk>
  )
}

function BellItems() {
  return (
    <>
      <button type="button" className="aitem" onClick={noop}>
        <span className="aico ai-bad t-bad"><Icon name="bad" size={22} style="duo" /></span>
        <span className="rtx"><span className="rt">น้ำร้อน 31.2°</span><span className="rd">บ่อหลังบ้าน · 2 นาทีที่แล้ว</span></span>
      </button>
      <button type="button" className="aitem" onClick={noop}>
        <span className="aico ai-warn t-warn"><Icon name="warn" size={22} style="duo" /></span>
        <span className="rtx"><span className="rt">pH ใกล้ขอบล่าง 6.6</span><span className="rd">บ่อหน้าบ้าน · 1 ชั่วโมงที่แล้ว</span></span>
      </button>
    </>
  )
}

const bellFooter = (
  <button type="button" className="popft" onClick={noop}>
    ดูทั้งหมด <Icon name="right" size={16} />
  </button>
)

function BellTry() {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLSpanElement>(null)
  return (
    <span ref={anchor} className="ui-anchor">
      <IconButton icon="bell" label="แจ้งเตือน 2 เรื่องใหม่" tone="blue" lit dot expanded={open} onClick={() => setOpen(true)} />
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} title="แจ้งเตือน" footer={bellFooter}>
        <BellItems />
      </Popover>
    </span>
  )
}

function BellBox() {
  const anchor = useRef<HTMLElement>(null)
  return (
    <Blk title="กล่องกระดิ่ง" code="Popover" note="กดกระดิ่งที่หัวจอ · แสดง 3 เรื่องล่าสุด · กดข้างนอกหรือ Esc เพื่อปิด">
      <Grid n={1}>
        <Cell lab="เปิดค้าง" block>
          <Frozen h={300}>
            <Popover open onClose={noop} anchor={anchor} title="แจ้งเตือน" footer={bellFooter}><BellItems /></Popover>
          </Frozen>
        </Cell>
        <Cell lab="ลองของจริง: กดกระดิ่ง" block><BellTry /></Cell>
      </Grid>
    </Blk>
  )
}

function PhoneParts() {
  return (
    <Sec title="ชิ้นส่วนมือถือ ทุกสถานะ" lead="ใช้บนมือถือทั้งแอปลูกค้าและแอปร้าน · ชิ้นที่ใช้ทั้งคู่ (ป้าย สวิตช์ ช่องกรอก) บนคอมใช้หน้าตาเดียวกัน">
      <Buttons />
      <Switches />
      <PumpButtons />
      <Segs />
      <Adjust />
      <Fields />
      <Tags />
      <Heroes />
      <Strips />
      <Notes />
      <Lists />
      <People />
      <Toasts />
      <Feedbacks />
      <Bars />
      <Overlays />
      <BellBox />
    </Sec>
  )
}

// ---------------------------------------------------------------- ชิ้นส่วนคอม ทุกสถานะ

const MENU = [
  { icon: 'pond' as const, text: 'ภาพรวม', current: true, onClick: noop },
  { icon: 'chart' as const, text: 'กราฟ', onClick: noop },
  { icon: 'bell' as const, text: 'แจ้งเตือน', count: 3, onClick: noop },
  { icon: 'gear' as const, text: 'ตั้งค่า', onClick: noop },
]
const PONDS = [
  { icon: 'bad' as const, tone: 'bad' as const, text: 'บ่อหลังบ้าน', detail: 'น้ำร้อน 31.2°', current: true, onClick: noop },
  { icon: 'ok' as const, tone: 'guard' as const, text: 'บ่อหน้าบ้าน', detail: 'ทุกค่าปกติ', onClick: noop },
  { icon: 'off' as const, tone: 'off' as const, text: 'บ่อพักน้ำ', detail: 'ไม่ตอบ · 21:54', onClick: noop },
]

function Navs() {
  return (
    <Blk title="เมนูข้าง · เมนูแบบแคบ" code="SideNav · NavItem · SideRail" note="เมนูข้าง 244 ใช้ที่ 1024px ขึ้นไป · ที่อยู่ = ไอคอนสี พื้น selected · ชี้ = พื้น hover · ตัวเลขแดง = เรื่องใหม่ · เมนูแบบแคบ 72 ใช้ที่ 768–1023px ชื่อขึ้นเมื่อชี้">
      <div className="ui-navs">
        <div className="ui-box0 ui-sbh">
          <SideNav
            brand="Drum filter"
            sections={[{ title: 'เมนู', items: MENU }, { title: 'บ่อของฉัน', count: 3, items: PONDS }]}
            footer={<SideFooter shop={{ name: 'ร้านปลาสวย', detail: 'ร้านดูแล · 02-123-4567', onCall: noop }} account={{ name: 'สมชาย ใจดี', detail: 'ลูกค้า', onClick: noop }} />}
          />
        </div>
        <div className="ui-box0 ui-sbh">
          <SideRail
            items={MENU}
            ponds={[
              { name: 'บ่อหลังบ้าน', level: 'bad', onClick: noop },
              { name: 'บ่อหน้าบ้าน', level: 'ok', onClick: noop },
              { name: 'บ่อพักน้ำ', level: 'off', onClick: noop },
            ]}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Cell lab="ชี้" hov><NavItem icon="chart" text="กราฟ" onClick={noop} /></Cell>
          <Cell lab="โฟกัส" foc><NavItem icon="chart" text="กราฟ" onClick={noop} /></Cell>
          <Cell lab="ล็อก (เฉพาะเจ้าของร้าน)"><NavItem icon="shop" text="ร้าน" locked onClick={noop} /></Cell>
          <Cell lab="หมวดตั้งค่า (สีเสมอ)"><NavItem icon="timer" tone="pump" text="ตั้งเวลาปั๊ม" category onClick={noop} /></Cell>
        </div>
      </div>
    </Blk>
  )
}

function Tops() {
  const [q, setQ] = useState('')
  return (
    <Blk title="แถบบน" code="TopBar" note="สูง 60 ทึบ ขอบล่าง hair · ทางเดิน (crumb) ซ้าย · ช่องค้นหา · Ctrl K เปิดช่องค้นหา">
      <div className="ui-box0">
        <TopBar
          crumbs={[{ text: 'บ่อหลังบ้าน', onClick: noop }, { text: 'ภาพรวม' }]}
          search={{ label: 'ค้นหา', value: q, onChange: setQ, onClear: () => setQ(''), placeholder: 'ค้นหาเรื่องแจ้ง กฎ…' }}
          bell={bell}
          account={account}
        />
      </div>
      <div className="ui-box0">
        <TopBar crumbs={[{ text: 'ตั้งค่า' }]} />
      </div>
    </Blk>
  )
}

function DeskButtons() {
  return (
    <Blk title="ปุ่มคอม" code='Button size="md" · IconButton' note="ปุ่มคอมสูง 36 มุม 9 · พื้นที่กดขั้นต่ำ 24×24 · ปุ่มหลัก 1 ปุ่มต่อพื้นที่ วางขวาสุดของแถว">
      <Grid n={4}>
        <Cell lab="หลัก · ปกติ"><Button variant="primary" icon="ok" full={false}>บันทึก</Button></Cell>
        <Cell lab="หลัก · ชี้" hov><Button variant="primary" icon="ok" full={false}>บันทึก</Button></Cell>
        <Cell lab="หลัก · โฟกัส" foc><Button variant="primary" icon="ok" full={false}>บันทึก</Button></Cell>
        <Cell lab="หลัก · รอ / ปิดใช้">
          <span className="flex flex-col items-start gap-2">
            <Button variant="primary" icon="ok" busy full={false}>บันทึก</Button>
            <Button variant="primary" icon="ok" disabled full={false}>บันทึก</Button>
          </span>
        </Cell>
        <Cell lab="รอง · ปกติ"><Button variant="secondary" icon="pen" full={false}>แก้</Button></Cell>
        <Cell lab="รอง · ชี้" hov><Button variant="secondary" icon="pen" full={false}>แก้</Button></Cell>
        <Cell lab="เล็กในตาราง"><Button variant="secondary" size="sm">รับทราบ</Button></Cell>
        <Cell lab="ลบ (ในฟอร์มและหน้าต่างถาม)"><Button variant="danger" icon="trash" full={false}>ลบ</Button></Cell>
        <Cell lab="ไอคอน · ปกติ"><IconButton icon="tune" label="กรอง" onClick={noop} /></Cell>
        <Cell lab="ไอคอน · ชี้" hov><IconButton icon="tune" label="กรอง" onClick={noop} /></Cell>
        <Cell lab="ไอคอน · โฟกัส" foc><IconButton icon="tune" label="กรอง" onClick={noop} /></Cell>
        <Cell lab="ปิดแผง"><IconButton icon="close" label="ปิด" onClick={noop} /></Cell>
        <Cell lab="ไอคอนสี · จุดแดง · ตัวนับ">
          <span className="flex gap-1">
            <IconButton icon="bell" label="แจ้งเตือน" tone="blue" lit dot onClick={noop} />
            <IconButton icon="bell" label="แจ้งเตือน" tone="blue" lit count={3} onClick={noop} />
          </span>
        </Cell>
        <Cell lab="ไอคอน · เปิดกล่องอยู่ · ปิดใช้ · รอ">
          <span className="flex gap-1">
            <IconButton icon="tune" label="กรอง" expanded onClick={noop} />
            <IconButton icon="tune" label="กรอง" disabled onClick={noop} />
            <IconButton icon="restart" label="รีสตาร์ต" busy onClick={noop} />
          </span>
        </Cell>
        <Cell lab="ลิงก์"><Button variant="link" icon="add">เพิ่มกฎ</Button></Cell>
      </Grid>
      <Cell lab="ลิงก์ในการ์ด (Widget link)" block>
        <Widget title="อุณหภูมิน้ำ" icon="temp" tone="temp" span={12} link={{ label: 'ดูกราฟ', onClick: noop }} />
      </Cell>
    </Blk>
  )
}

function Headers() {
  const [tab, setTab] = useState('over')
  const [range, setRange] = useState('7d')
  return (
    <Blk title="หัวหน้า · แท็บ · ตัวเลือก" code="PageHeader · Tabs · Segmented" note="ชื่อหน้า 24/600 · คำอธิบาย 14 ink3 · ปุ่มของหน้าอยู่ขวา · แท็บขีดใต้ accent 2px · ตัวเลือกคอมสูง 32">
      <PageHeader
        title="บ่อหลังบ้าน"
        description="อัปเดตเมื่อ 8 วินาทีที่แล้ว · บอร์ดรุ่น 0.5.0"
        actions={
          <>
            <Button variant="secondary" icon="phone" full={false}>โทรหาร้าน</Button>
            <Button variant="primary" icon="chart" full={false}>ดูกราฟ</Button>
          </>
        }
        tabs={{ label: 'ส่วนของบ่อ', value: tab, onChange: setTab, tabs: [{ value: 'over', text: 'ภาพรวม' }, { value: 'dev', text: 'อุปกรณ์' }, { value: 'hist', text: 'ประวัติ' }] }}
      />
      <div className="ui-segw">
        <Segmented label="ช่วงเวลา" value={range} onChange={setRange} options={[{ value: '24h', text: '24 ชม.' }, { value: '7d', text: '7 วัน' }, { value: '30d', text: '30 วัน' }]} />
      </div>
    </Blk>
  )
}

function Widgets() {
  const [pump, setPump] = useState(true)
  const [chill, setChill] = useState(false)
  return (
    <Blk title="การ์ดภาพรวม" code="Widget · Kpi · DeviceRow" note="การ์ดมุม 14 ระยะใน 16×18 · อันตราย = วงแหวน bad 1.5px · การ์ดที่กดได้ชี้แล้วขอบเข้ม · โหลด = กล่องรอโหลดรูปเดียวกับค่า">
      <div className="bento">
        <Widget title="อุณหภูมิน้ำ" icon="temp" tone="temp" span={6} link={{ label: 'ดูกราฟ', onClick: noop }}>
          <Kpi value="26.4" unit="°C" level="ok" status="ปกติ · ช่วง 24–30°" />
        </Widget>
        <Widget title="อุณหภูมิน้ำ" icon="temp" tone="temp" span={6} note="อันตราย" alarm>
          <Kpi value="31.2" unit="°C" level="bad" status="สูงเกิน 10 นาที" />
        </Widget>
        <Widget title="pH" icon="ph" tone="ph" span={6} note="ชี้ทั้งการ์ด" onOpen={noop}>
          <Kpi value="7.2" level="ok" status="ปกติ" />
        </Widget>
        <Widget title="ไฟฟ้า" icon="power" tone="power" span={6} note="กำลังโหลด" loading />
        <Widget title="อุปกรณ์" icon="pump" tone="pump" span={12}>
          <DeviceRow icon="pump" tone="pump" on={pump} title="ปั๊มน้ำ" detail="เปิดอยู่ · 182 W" control={<Switch label="ปั๊มน้ำ" checked={pump} onChange={setPump} />} />
          <DeviceRow icon="cool" tone="cool" on={chill} title="ชิลเลอร์" detail="ปิด · ตามเวลา 18:00" control={<Switch label="ชิลเลอร์" checked={chill} onChange={setChill} />} />
          <DeviceRow icon="guard" tone="guard" on title="กันปั๊มเดินแห้ง" detail="คุมอยู่ · มีน้ำ" control={<Switch label="กันปั๊มเดินแห้ง" checked onChange={noop} locked />} />
        </Widget>
        <Widget title="Kpi ทุกระดับ" icon="chart2" tone="blue" span={12} rows={2}>
          <div className="flex flex-wrap gap-6">
            <Kpi value="26.4" unit="°C" level="ok" status="ปกติ" />
            <Kpi value="29.6" unit="°C" level="warn" status="ใกล้ขอบ" />
            <Kpi value="31.2" unit="°C" level="bad" status="สูงเกิน" />
            <Kpi value="–" level="off" status="ไม่ตอบ" />
          </div>
        </Widget>
      </div>
    </Blk>
  )
}

type PondRow = { id: string; name: string; owner: string; temp: string; level: BadgeLevel; status: string; at: string }
const ROWS: PondRow[] = [
  { id: 'a', name: 'บ่อหลังบ้าน', owner: 'คุณสมชาย · บางนา', temp: '31.2°', level: 'bad', status: 'อันตราย', at: '2 นาที' },
  { id: 'b', name: 'บ่อหน้าบ้าน', owner: 'คุณสมชาย · บางนา', temp: '26.4°', level: 'ok', status: 'ปกติ', at: '8 วิ' },
  { id: 'c', name: 'บ่อคุณวิไล', owner: 'คุณวิไล · ลาดพร้าว', temp: '29.1°', level: 'warn', status: 'ใกล้ขอบ', at: '1 นาที' },
  { id: 'd', name: 'บ่อพักน้ำ', owner: 'ร้านปลาสวย', temp: '–', level: 'off', status: 'ไม่ตอบ', at: '21:54' },
]
const COLS: Array<DataTableColumn<PondRow>> = [
  { key: 'n', header: 'บ่อ', width: 'minmax(0,2fr)', render: (r) => <span className="rtx"><span className="rt">{r.name}</span><span className="rd">{r.owner}</span></span> },
  { key: 't', header: 'น้ำ', width: '5rem', align: 'end', render: (r) => <span className="num">{r.temp}</span> },
  { key: 's', header: 'สถานะ', width: '7.5rem', render: (r) => <StatusChip level={r.level}>{r.status}</StatusChip> },
  { key: 'u', header: 'อัปเดต', width: '5rem', hideNarrow: true, render: (r) => <span className="rd num">{r.at}</span> },
]

function Tables() {
  const [sel, setSel] = useState('c')
  return (
    <Blk title="ตาราง" code="DataTable · StatusChip" note="แถวสูง 52 หัวตาราง 38 พื้น th-bg · ชี้ = hover · เลือกอยู่ = selected + ขีดซ้าย accent 3px · ทั้งแถวกดได้ (ลูกศรขึ้นลง Enter) · ตัวเลขชิดขวาด้วย tabular-nums">
      <DataTable
        title="บ่อของลูกค้า"
        count="12 บ่อ"
        tools={<Button variant="secondary" size="sm" icon="tune">กรอง</Button>}
        columns={COLS}
        rows={ROWS}
        rowKey={(r) => r.id}
        onRowClick={(r) => setSel(r.id)}
        selectedKey={sel}
      />
      <div className="ui-row">
        <StatusChip level="ok">ปกติ</StatusChip>
        <StatusChip level="warn">ใกล้ขอบ</StatusChip>
        <StatusChip level="bad">อันตราย</StatusChip>
        <StatusChip level="off">ไม่ตอบ</StatusChip>
        <StatusChip level="blue">รุ่นใหม่ 0.5.0</StatusChip>
        <StatusChip level="lock" />
      </div>
      <Grid n={1}>
        <Cell lab="ตารางธรรมดา · แบ่งกลุ่ม" block>
          <DataTable columns={COLS} rows={ROWS} rowKey={(r) => r.id} groups={[{ title: 'ต้องดู', note: '2 บ่อ', keys: ['a', 'c'] }, { title: 'ปกติ', keys: ['b', 'd'] }]} />
        </Cell>
        <Cell lab="กำลังโหลด" block>
          <DataTable title="บ่อของลูกค้า" columns={COLS} rows={[]} rowKey={(r) => r.id} loading />
        </Cell>
        <Cell lab="ว่าง" block>
          <DataTable title="บ่อของลูกค้า" columns={COLS} rows={[]} rowKey={(r) => r.id} onRowClick={noop} />
        </Cell>
      </Grid>
    </Blk>
  )
}

function AlarmDetail() {
  return (
    <div className="flex flex-col gap-3">
      <StatusHero level="bad" title="อันตราย" detail="เริ่ม 21:44 · 10 นาที" inline />
      <List>
        <KeyValueRow label="บ่อ" value="บ่อหลังบ้าน" />
        <KeyValueRow label="ค่าตอนนี้" value="31.2°" numeric />
        <KeyValueRow label="ช่วงปกติ" value="24–30°" numeric />
      </List>
    </div>
  )
}

const alarmFooter = (
  <>
    <Button variant="primary" icon="ok" full={false}>รับทราบ</Button>
    <Button variant="secondary" icon="phone" full={false}>โทรหาร้าน</Button>
  </>
)

function InspectorTry() {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-3">
      <Button variant="secondary" size="sm" icon="play" onClick={() => setOpen((o) => !o)}>{open ? 'ปิดแผง' : 'เปิดแผง'}</Button>
      {open && (
        <Inspector title="น้ำร้อน 31.2° เกินช่วงปกติ" onClose={() => setOpen(false)} footer={alarmFooter}>
          <AlarmDetail />
        </Inspector>
      )}
    </div>
  )
}

function Inspectors() {
  return (
    <Blk title="แผงรายละเอียด" code="Inspector" note="กว้าง 440 อยู่ข้างรายการ ติดที่ตอนเลื่อน · ยาวกว่าจอให้เลื่อนไปกับหน้า ห้ามเลื่อนซ้อน · ต่ำกว่า 1024px เปิดเป็น drawer แทน">
      <Frozen h={440}>
        <Inspector title="น้ำร้อน 31.2° เกินช่วงปกติ" onClose={noop} footer={alarmFooter}>
          <AlarmDetail />
        </Inspector>
      </Frozen>
      <Cell lab="ลองของจริง" block><InspectorTry /></Cell>
    </Blk>
  )
}

function RuleForm() {
  const [name, setName] = useState('น้ำเย็นเกินตอนกลางคืน')
  const [v, setV] = useState(220)
  const [lvl, setLvl] = useState('warn')
  return (
    <div className="flex flex-col gap-4">
      <TextField label="ชื่อกฎ" value={name} onChange={setName} />
      <div>
        <span className="flb" aria-hidden="true">ค่า</span>
        <Stepper label="ค่า" value={v} text={`${(v / 10).toFixed(1)}°`} min={100} max={400} onStep={(d) => setV((x) => x + d)} />
      </div>
      <div>
        <span className="flb" aria-hidden="true">ระดับ</span>
        <Segmented label="ระดับ" value={lvl} onChange={setLvl} options={[{ value: 'info', text: 'ข้อมูล' }, { value: 'warn', text: 'เตือน' }, { value: 'bad', text: 'อันตราย' }]} />
      </div>
    </div>
  )
}

function DrawerTry() {
  const [open, setOpen] = useState(false)
  const [dirty, setDirty] = useState(true)
  return (
    <div className="flex flex-col gap-2">
      <Checkbox label="มีที่แก้ค้าง (ปิดแล้วถามก่อน)" checked={dirty} onChange={setDirty} />
      <Button variant="secondary" size="sm" icon="play" onClick={() => setOpen(true)}>เปิดแผงขวา</Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="แก้กฎ"
        dirty={dirty}
        save={() => new Promise((ok) => setTimeout(() => ok({ ok: true }), 800))}
        footer={<Button variant="primary" icon="ok" full={false} onClick={() => setOpen(false)}>บันทึกลงบอร์ด</Button>}
      >
        <RuleForm />
      </Drawer>
    </div>
  )
}

/** Doc 3 2: an overlay opened from inside a Drawer (a form's leave prompt in DetailHost, the stop-pump choice of a
 *  detail) is still a window in the middle of the screen over a full scrim, not a box inside the Drawer. */
function DrawerNestTry() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" size="sm" icon="play" onClick={() => setOpen(true)}>เปิดแผงขวาที่เปิดของซ้อน</Button>
      <Drawer open={open} onClose={() => setOpen(false)} title="ปั๊มน้ำ">
        <div className="ui-row">
          <Opener label="เปิดหน้าต่างถามจากแผงขวา">
            {(o, close) => <Dialog open={o} {...deleteDialog} confirm={{ ...deleteDialog.confirm, onClick: close }} cancel={{ onClick: close }} />}
          </Opener>
          <Opener label="เปิดแผ่นล่างจากแผงขวา">
            {(o, close) => (
              <Sheet open={o} onClose={close} title="เลือกบ่อ" footer={<Button variant="secondary" onClick={close}>ปิด</Button>}>
                <PondSheetBody />
              </Sheet>
            )}
          </Opener>
        </div>
      </Drawer>
    </>
  )
}

function Drawers() {
  return (
    <Blk title="แผงขวา" code="Drawer" note="กว้าง 480 เลื่อนเข้าจากขวา 0.28 วินาที · พื้นหลังมืด scrim · Esc หรือกดพื้นหลังเพื่อปิด (ถ้ายังไม่บันทึกต้องถามก่อน: บันทึก / ทิ้งที่แก้ / แก้ต่อ)">
      <Frozen h={440}>
        <Drawer
          open
          onClose={noop}
          title="แก้กฎ"
          footer={
            <>
              <Button variant="primary" icon="ok" full={false}>บันทึกลงบอร์ด</Button>
              <Button variant="secondary" full={false}>ยกเลิก</Button>
            </>
          }
        >
          <RuleForm />
        </Drawer>
      </Frozen>
      <Cell lab="ลองของจริง" block><DrawerTry /></Cell>
      <Cell lab="ลองของจริง: เปิดของซ้อนจากในแผงขวา" block><DrawerNestTry /></Cell>
    </Blk>
  )
}

function DeskOverlays() {
  const anchor = useRef<HTMLElement>(null)
  return (
    <Blk title="กล่องกระดิ่ง · หน้าต่างถาม" code="Popover · Dialog" note="กล่องกระดิ่งกว้าง 316 ใต้ปุ่มกระดิ่ง · หน้าต่างถามบนคอมกว้าง 420 ปุ่มเรียงขวา ยกเลิกอยู่ซ้าย">
      <Grid n={1}>
        <Cell lab="กล่องกระดิ่ง" block>
          <Frozen h={300}>
            <Popover open onClose={noop} anchor={anchor} title="แจ้งเตือน" footer={bellFooter}><BellItems /></Popover>
          </Frozen>
        </Cell>
        <Cell lab="หน้าต่างถาม" block>
          <Frozen h={300}>
            <Dialog open title="ลบกฎนี้?" detail="กู้คืนไม่ได้" confirm={{ label: 'ลบกฎ', variant: 'danger', onClick: noop }} cancel={{ onClick: noop }} />
          </Frozen>
        </Cell>
      </Grid>
    </Blk>
  )
}

function SettingsPage() {
  const [on, setOn] = useState(45)
  const [rest, setRest] = useState(15)
  return (
    <Blk wide title="หน้าตั้งค่า" code="SettingsLayout · SettingsNav · SettingsCard" note="เมนูย่อยกว้าง 220 ติดที่ · ไอคอนหมวดมีสีเสมอ · ฟอร์มกว้างประมาณ 640 ชิดซ้าย · ปุ่มบันทึกท้ายฟอร์ม">
      <SettingsLayout
        nav={
          <SettingsNav
            sections={[
              {
                title: 'บ่อหลังบ้าน',
                items: [
                  { icon: 'temp', tone: 'temp', text: 'ช่วงปกติของน้ำ', onClick: noop },
                  { icon: 'timer', tone: 'pump', text: 'ตั้งเวลาปั๊ม', current: true, onClick: noop },
                  { icon: 'wash', tone: 'wash', text: 'ล้างกรอง', onClick: noop },
                  { icon: 'guard', tone: 'guard', text: 'กันปั๊มเดินแห้ง', onClick: noop },
                ],
              },
              { title: 'บัญชี', items: [{ icon: 'palette', tone: 'cool', text: 'หน้าตาแอป', onClick: noop }] },
            ]}
          />
        }
      >
        <SettingsCard
          title="ตั้งเวลาปั๊ม"
          description="ปั๊มเปิดสลับพักตามชุดเวลา"
          footer={
            <>
              <Button variant="primary" icon="ok" full={false}>บันทึกลงบอร์ด</Button>
              <Button variant="secondary" full={false}>ยกเลิก</Button>
            </>
          }
        >
          <div className="flex items-center justify-between gap-3">
            <span>เปิดปั๊ม</span>
            <Stepper label="เปิดปั๊ม" value={on} text={`${on} นาที`} min={1} max={120} onStep={(d) => setOn((x) => x + d)} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>พัก</span>
            <Stepper label="พัก" value={rest} text={`${rest} นาที`} min={1} max={120} onStep={(d) => setRest((x) => x + d)} />
          </div>
        </SettingsCard>
      </SettingsLayout>
      <div style={{ marginTop: 'var(--sp-16)' }}>
        <SettingsHubSection title="บ่อตัวอย่าง" cols={2}>
          <SettingsHubCard icon="temp" tone="temp" title="ช่วงปกติของน้ำ" detail="24–28°" onClick={noop} />
        </SettingsHubSection>
        <SettingsBackBar label="กลับไปหน้าตั้งค่า" onBack={noop} />
        <SettingsSplit icon="timer" tone="pump" title="ตั้งเวลาปั๊ม" description="ปั๊มเปิดสลับพักตามชุดเวลา">
          <SettingsCard title="ตั้งเวลาปั๊ม" hideHeading><span>ตัวอย่าง</span></SettingsCard>
        </SettingsSplit>
      </div>
    </Blk>
  )
}

function DeskToasts() {
  return (
    <Blk title="แจ้งชั่วคราว (คอม)" code="Toast" note="มุมขวาบนใต้แถบบน กว้าง 380 · ซ้อนได้ไม่เกิน 3">
      <div className="ui-toastw"><Toast>บันทึกลงบอร์ดแล้ว</Toast></div>
      <ToastTry />
    </Blk>
  )
}

function DeskParts() {
  const layout = useLayout()
  return (
    <Sec title="ชิ้นส่วนคอม ทุกสถานะ" lead="ใช้บนคอมทั้งแอปลูกค้าและแอปร้าน · ปุ่มคอมเตี้ยกว่า (36) มุมเล็กกว่า (9) · สลับเป็น คอม 1440 หรือ ตามจอ ด้านบนเพื่อดูขนาดคอม">
      {layout === 'phone' ? (
        <p className="ui-note">ดูในโหมดคอม</p>
      ) : (
        <>
        <Navs />
        <Tops />
        <DeskButtons />
        <Headers />
        <Widgets />
        <Tables />
        <Inspectors />
        <Drawers />
        <DeskOverlays />
        <SettingsPage />
        <DeskToasts />
        </>
      )}
    </Sec>
  )
}

// ---------------------------------------------------------------- การ์ดหน้าบ่อ (ของจริง)

const gv = (p: Partial<GaugeView>): GaugeView => ({
  value: 26.4, ts: BASE, unit: '°C', range: [24, 28], rangeSet: true, scale: [20, 34], level: 'ok', stale: false, fault: false, ...p,
})
const PH = { unit: 'pH' as const, range: [7, 8.2] as [number, number], scale: [6, 9] as [number, number] }

const temps = Array.from({ length: 25 }, (_, i) => ({ ts: BASE - (24 - i) * 30 * MIN, value: 26 + Math.sin(i / 3) * 1.4 + (i > 20 ? 1.6 : 0) }))
const withGap = temps.filter((_, i) => i < 9 || i > 13)
const bars: EnergyBar[] = Array.from({ length: 12 }, (_, i) => ({
  ts: BASE - (11 - i) * 60 * MIN,
  pumpWh: i === 4 ? null : 120 + (i % 4) * 30,
  chillerWh: i === 4 ? null : i === 8 ? null : 300 + (i % 3) * 120,
}))
const runs = [
  { label: 'ปั๊มน้ำ', icon: 'pump' as const, tone: 'pump' as const, spans: [[BASE - 11 * 60 * MIN, BASE - 9 * 60 * MIN], [BASE - 6 * 60 * MIN, BASE - 2 * 60 * MIN]] as [number, number][] },
  { label: 'ชิลเลอร์', icon: 'cool' as const, tone: 'cool' as const, spans: [[BASE - 4 * 60 * MIN, BASE - 3 * 60 * MIN]] as [number, number][] },
  { label: 'ล้างกรอง', icon: 'wash' as const, tone: 'wash' as const, ticks: true, spans: [[BASE - 10 * 60 * MIN, BASE - 10 * 60 * MIN], [BASE - 6 * 60 * MIN, BASE - 6 * 60 * MIN], [BASE - 2 * 60 * MIN, BASE - 2 * 60 * MIN]] as [number, number][] },
]

function TickerTry() {
  const [w, setW] = useState(820)
  return (
    <span className="flex items-center gap-3">
      <b className="num ui-big"><Ticker value={w} from={w === 820 ? undefined : w - 125} /></b>
      <Button variant="secondary" size="sm" onClick={() => setW((x) => x + 125)}>+125 W</Button>
    </span>
  )
}

function Live() {
  const [pump, setPump] = useState(true)
  return (
    <Sec title="การ์ดหน้าบ่อ (ของจริง)" lead="การ์ด เกจ กราฟเล็ก การ์ดไฟฟ้า และกราฟเต็ม ทุกสถานะ">
      <Blk title="การ์ด" code="Card" note="มีหัว = การ์ดบ่อ (ระยะใน 14) · ไม่มีหัว = กล่องธรรมดา (16) · กดทั้งการ์ดได้ (ยกเว้นสวิตช์ปั๊มที่แยกพื้นที่กด) · อันตราย = วงแหวน bad">
        <Grid n={2}>
          <Card title="อุณหภูมิน้ำ" icon="temp" tone="temp"><Kpi value="26.4" unit="°C" level="ok" status="ปกติ" /></Card>
          <Card title="ปั๊มน้ำ" icon="pump" tone="pump" onOpen={noop}>
            <span className="flex items-center justify-between gap-2">
              <StatusWord level="ok">ทำงาน</StatusWord>
              <Switch label="ปั๊มน้ำ" checked={pump} onChange={setPump} />
            </span>
          </Card>
          <Cell lab="กดทั้งการ์ด · ชี้" hov block>
            <Card title="ค่า pH" icon="ph" tone="ph" onOpen={noop}><Kpi value="7.2" level="ok" status="ปกติ" /></Card>
          </Cell>
          <Cell lab="กดทั้งการ์ด · โฟกัส" foc block>
            <Card title="ค่า pH" icon="ph" tone="ph" onOpen={noop}><Kpi value="7.2" level="ok" status="ปกติ" /></Card>
          </Cell>
          <Card title="อุณหภูมิน้ำ" icon="temp" tone="temp" alarm onOpen={noop}><Kpi value="31.2" unit="°C" level="bad" status="สูงเกิน" /></Card>
          <Card title="ล้างกรอง" icon="wash" tone="off"><StatusWord level="off">ไม่ตอบ</StatusWord></Card>
          <Card title="ชิลเลอร์" icon="cool" tone="cool" loading />
          <div style={{ gridColumn: '1 / -1' }}><Card><p className="m-0"><Phrases text="บอร์ดส่งค่าล่าสุดเมื่อ 15:12 น. ระบบจะลองเชื่อมต่อใหม่ทุก 30 วินาที" /></p></Card></div>
        </Grid>
      </Blk>
      <Blk title="เกจ" code="Gauge" note="อยู่ในการ์ดหน้าบ่อ (ชื่ออยู่หัวการ์ด) · ครึ่งวงแบบขีด ติดสีจากซ้ายถึงค่าในสีของค่า · นอกช่วง = ทั้งเกจ bad · ค่าเก่า = off · ไม่มีค่า = กล่องว่าง">
        <Grid n={3} phone={2}>
          <Card title="อุณหภูมิน้ำ" icon="temp" tone="temp" onOpen={noop}><Gauge name="อุณหภูมิน้ำ" view={gv({})} /></Card>
          <Card title="ค่า pH" icon="ph" tone="ph" onOpen={noop}><Gauge name="ค่า pH" view={gv({ ...PH, value: 7.6 })} /></Card>
          <Card title="อุณหภูมิน้ำ" icon="temp" tone="temp" alarm onOpen={noop}><Gauge name="อุณหภูมิน้ำ" view={gv({ value: 31.2, level: 'warn' })} /></Card>
          <Card title="อุณหภูมิน้ำ" icon="temp" tone="off" onOpen={noop}><Gauge name="อุณหภูมิน้ำ" view={gv({ value: 25.9, stale: true })} /></Card>
          <Card title="อุณหภูมิน้ำ" icon="temp" tone="off" onOpen={noop}><Gauge name="อุณหภูมิน้ำ" view={gv({ value: null, fault: true })} /></Card>
          <Card title="ค่า pH" icon="ph" tone="ph" onOpen={noop}><Gauge name="ค่า pH" view={gv({ ...PH, value: null, rangeSet: false })} /></Card>
        </Grid>
      </Blk>
      <Blk title="การ์ดไฟฟ้า" code="PowerCard · Ticker" note="รวม W ของปั๊มน้ำและชิลเลอร์ · ค่าเก่าบอกว่าค่าเมื่อไร · ตัวเลขวิ่งจากค่าเดิมไปค่าใหม่ ไม่เริ่มจาก 0">
        <Grid n={3} phone={1}>
          <PowerCard pumpW={182} chillerW={640} stale={false} todayKwh={6.2} onOpen={noop} />
          <PowerCard pumpW={182} chillerW={640} stale since="15:12 น." />
          <PowerCard pumpW={null} chillerW={640} stale={false} fault={{ pump: true, chiller: false }} />
        </Grid>
        <TickerTry />
      </Blk>
      <Blk title="กราฟเล็ก · กราฟแท่ง" code="MiniChart · BarChart" note="เส้น 2px บนพื้นจาง · ช่วงปกติเป็นแถบ · ข้อมูลขาดเป็นเส้นประ · แท่ง = ชิลเลอร์ล่าง ปั๊มบน มุมบน 4">
        <Grid n={2} phone={1}>
          <Card title="อุณหภูมิน้ำ 12 ชม." icon="temp" tone="temp">
            <MiniChart points={withGap} range={[24, 28]} gapMs={45 * MIN} start={BASE - 12 * 60 * MIN} end={BASE} label="อุณหภูมิน้ำ" unit="°C" />
          </Card>
          <Card title="ไฟฟ้า 12 ชม." icon="power" tone="power"><BarChart bars={bars} label="ไฟฟ้า" /></Card>
          <Card title="ไม่มีข้อมูล" icon="chart" tone="off">
            <MiniChart points={[]} range={[24, 28]} gapMs={45 * MIN} start={BASE - 12 * 60 * MIN} end={BASE} label="อุณหภูมิน้ำ" unit="°C" />
          </Card>
          <Card title="ไม่มีข้อมูล" icon="chart2" tone="off"><BarChart bars={[]} label="ไฟฟ้า" /></Card>
        </Grid>
      </Blk>
      <Blk title="กราฟเต็ม" code="LineChart" note="แกนค่า แกนเวลา แถบช่วงปกติ · แตะหรือชี้เพื่ออ่านค่า หรือกดลูกศร · แถบทำงานใต้กราฟ · ตารางค่าทุกจุด · ข้อมูลขาด = เส้นขาด">
        <LineChart series={withGap} band={[24, 28]} unit="°C" label="อุณหภูมิน้ำ" runs={runs} gapMs={45 * MIN} />
        <LineChart series={[]} unit="°C" label="อุณหภูมิน้ำ" />
      </Blk>
    </Sec>
  )
}

/** /_ui?page=form: a short form as a whole page (`&rows=30` makes it long). On the phone its SaveBar sits at the bottom
 *  of the screen either way (doc 2 7.3). */
export function ShortFormPage({ rows = 2 }: { rows?: number }) {
  return (
    <ShellProvider kind="customer" tabs={DEMO_TABS}>
      <FormFrame title="ช่วงปกติ" subtitle="บ่อหลังบ้าน" save={{ onSave: noop, busy: false, error: null }}>
        {Array.from({ length: rows }, (_, i) => (
          <KeyValueRow key={i} label={i % 2 ? 'สูงสุด' : 'ต่ำสุด'} value={i % 2 ? '30°' : '24°'} numeric />
        ))}
      </FormFrame>
    </ShellProvider>
  )
}

// ---------------------------------------------------------------- the page

/** The gallery's own ToastHost (ShellProvider brings one for the frame demos; the bare shop AppShell demo has its own). */
export function Sections() {
  return (
    <ToastHost>
      <div className="ui-sy">
        <Head />
        <Tokens />
        <Foundations />
        <Icons />
        <Layouts />
        <PhoneParts />
        <DeskParts />
        <Live />
      </div>
    </ToastHost>
  )
}
