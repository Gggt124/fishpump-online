// Board ง1: the settings tab. Each row says what the board has now and opens the screen that changes it.
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { roleOf, type Role } from '@/domain/permissions'
import { durationText, signalWord } from '@/domain/settingsText'
import { coolingMode, num, str } from '@/domain/values'
import { askedPond, useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import { useSession } from '@/app/session'
import { useDisplay } from '@/settings/useDisplay'
import { useShop } from '@/settings/useShop'
import { pondName } from '@/tb/queries'
import { LoadError, Splash } from '@/app/theme'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { PondSwitch } from '@/screens/legacy/pond/PondSwitch'
import { Icon, type IconName } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { Toast } from '@/ui/legacy/Toast'
import { PasswordSheet } from './PasswordSheet'
import { UnitPriceSheet } from './UnitPriceSheet'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const THEME = { light: 'สว่าง', dark: 'มืด', system: 'ตามมือถือ' } as const
const SIZE = { normal: 'ปกติ', large: 'ใหญ่', xlarge: 'ใหญ่มาก' } as const
const ROLE: Record<Role, string> = { customer: 'เจ้าของบ่อ', family: 'คนในบ้าน', owner: 'เจ้าของร้าน', technician: 'ช่าง' }

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' ? (v as Obj) : undefined)

function Row({ icon, title, sub, to, onPress, value, lock, color, mail }: {
  icon: IconName
  title: string
  sub?: string
  to?: string
  onPress?: () => void
  value?: string
  /** the row cannot be changed by the customer: a lock instead of the arrow */
  lock?: boolean
  color?: string
  /** the title is one long word (an e-mail): it may break anywhere instead of sticking out */
  mail?: boolean
}) {
  const inner = (
    <>
      <span className="ri" style={color ? { background: 'var(--bad-bg)', color } : undefined}><Icon name={icon} size={22} /></span>
      <span className="rt">
        {mail ? <b className="mail">{title}</b> : <b><Phrases text={title} /></b>}
        {sub && <small><Phrases text={sub} sep=" · " /></small>}
      </span>
      {value && <span className="rv">{value}</span>}
      {lock ? <span className="lock"><Icon name="lock" size={18} /></span> : (to || onPress) && !value && !color ? <span style={{ color: 'var(--ink3)' }}><Icon name="chevr" /></span> : null}
    </>
  )
  const style = color ? { color } : undefined
  if (to) return <Link className="row" to={to}>{inner}</Link>
  if (onPress) return <button type="button" className="row" onClick={onPress} style={style}>{inner}</button>
  return <div className="row">{inner}</div>
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className="gl">{title}</h2>
      <div className="list">{children}</div>
    </>
  )
}

/** The rows that read the current pond's board values. Missing values say so; nothing is filled in. */
function PondRows({ deviceId }: { deviceId: string }) {
  const live = usePond(deviceId)
  const { client, telemetry: t } = live.snapshot
  const { temp, ph } = live.view

  const rangeText = `น้ำ ${temp.range[0]}–${temp.range[1]}° · pH ${ph.range[0].toFixed(1)}–${ph.range[1].toFixed(1)}`
  const range = !client.alarm_rules ? MISSING : temp.rangeSet && ph.rangeSet ? rangeText : `${rangeText} · ยังไม่ได้ตั้ง`

  const cfg = obj(client.cfg_pump?.value)
  const set = num(t.pump_active_set) ?? 1
  const on = Number(cfg?.[`water_set${set}_on`])
  const off = Number(cfg?.[`water_set${set}_off`])
  const pump = cfg && on > 0 && off > 0 ? `เปิด ${durationText(on)} · พัก ${durationText(off)}` : MISSING

  const mode = coolingMode(t.cooling_mode_name)
  const cool = mode === 'auto' ? 'อัตโนมัติ' : mode === 'force_off' ? 'ปิดไว้' : mode === 'test' ? 'ช่างกำลังทดสอบ' : MISSING

  const enabled = obj(obj(client.cfg_protection?.value)?.pump)?.enabled
  const guard = typeof enabled === 'boolean' ? (enabled ? 'เปิดอยู่ · ตั้งโดยช่าง' : 'ปิดอยู่ · ติดต่อช่าง') : MISSING

  const ssid = str({ ts: 0, value: obj(client.wifi?.value)?.ssid })
  const wifi = ssid ? `${ssid} · ${signalWord(num(t.wifi_rssi_dbm)).word}` : MISSING

  const fw = str({ ts: 0, value: obj(client.tb_link?.value)?.fw_version })

  return (
    <>
      <Group title="บ่อนี้">
        <Row icon="shield" title="ช่วงปลอดภัยและการแจ้งเตือน" sub={range} to={`/settings/${deviceId}/safe`} />
      </Group>
      <Group title="อุปกรณ์">
        <Row icon="fan" title="ตั้งเวลาปั๊มน้ำ" sub={pump} to={`/settings/${deviceId}/pump`} />
        <Row icon="snow" title="ความเย็น" sub={cool} to={`/pond/${deviceId}/cooling`} />
        <Row icon="guard" title="กันปั๊มเดินแห้ง" sub={guard} to={`/settings/${deviceId}/guard`} lock />
      </Group>
      <Group title="บอร์ดที่บ่อ">
        <Row icon="wifi" title="Wi‑Fi ของบอร์ด" sub={wifi} to={`/settings/${deviceId}/wifi`} />
        <Row icon="cpu" title="รุ่นของบอร์ด" sub={fw ? 'ช่างเป็นคนอัปเดต' : MISSING} value={fw ?? '–'} />
      </Group>
    </>
  )
}

function ShopGroup() {
  const { name, phone } = useShop()
  if (!name && !phone) return null
  return (
    <Group title="ช่างประจำบ่อ">
      <div className="row">
        <span className="ri"><Icon name="user" size={22} /></span>
        <span className="rt">
          <b><Phrases text={name ?? 'ร้านที่ติดตั้ง'} /></b>
          {phone && <small>{phone}</small>}
        </span>
        {phone && (
          <a className="btn ghost sm" href={`tel:${phone.replace(/[^\d+]/g, '')}`} style={{ textDecoration: 'none' }}>
            <Icon name="phone" size={18} />โทร
          </a>
        )}
      </div>
    </Group>
  )
}

export function SettingsScreen() {
  const { state } = useLocation()
  const { pond, ponds, loading, error, retry, choose } = useCurrentPond(askedPond(state))
  const [switching, setSwitching] = useState(false)
  const { user, signOut } = useSession()
  const { display } = useDisplay()
  const [price, setPrice] = useState(false)
  const [password, setPassword] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 10_000)
    return () => clearTimeout(t)
  }, [toast])

  if (error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดรายชื่อบ่อไม่สำเร็จ" onRetry={retry} /></main>
  if (loading) return <Splash />

  const appRows = (
    <Group title="แอป">
      <Row icon="sun" title="การแสดงผล" sub={`ธีม${THEME[display.theme]} · ตัวอักษร${SIZE[display.textSize]}`} to="/settings/display" />
      <Row icon="zap" title="ค่าไฟต่อหน่วย" onPress={() => setPrice(true)} value={`${display.unitPrice.toFixed(2)} บาท`} />
    </Group>
  )

  return (
    <>
      <header className="top">
        <div className="nm">
          <b role="heading" aria-level={1}>ตั้งค่า</b>
          {pond && ponds.length > 1 ? (
            <button
              type="button"
              onClick={() => setSwitching(true)}
              aria-label={`${pondName(pond)} มี ${ponds.length} บ่อในบัญชี แตะเพื่อเลือกบ่อ`}
              style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 48, fontSize: '.9375rem', color: 'var(--ink2)', textAlign: 'left' }}
            >
              <span><Phrases text={pondName(pond)} /></span>
              <Icon name="chevd" size={22} />
            </button>
          ) : (
            pond && <small>{pondName(pond)}</small>
          )}
        </div>
      </header>
      <main className="body" style={{ gap: 20 }}>
        {pond && <PondRows key={pond.id} deviceId={pond.id} />}
        {appRows}
        <ShopGroup />
        <Group title="บัญชี">
          <Row icon="mail" mail title={user?.email ?? ''} sub={`${user ? ROLE[roleOf(user)] : ''} · ${ponds.length} บ่อ`} />
          <Row icon="lock" title="เปลี่ยนรหัสผ่าน" onPress={() => setPassword(true)} />
          <Row icon="logout" title="ออกจากระบบ" onPress={signOut} color="var(--bad)" />
        </Group>
      </main>
      {toast && <Toast>{toast}</Toast>}
      <UnitPriceSheet open={price} onClose={() => setPrice(false)} />
      <PasswordSheet open={password} onClose={() => setPassword(false)} onChanged={() => setToast('เปลี่ยนรหัสผ่านแล้ว')} />
      <BottomNav current="settings" />
      {pond && <PondSwitch open={switching} onClose={() => setSwitching(false)} ponds={ponds} current={pond.id} to={() => '/settings'} onPick={choose} />}
    </>
  )
}
