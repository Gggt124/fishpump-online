import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { PageFrame } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { roleOf, type Role } from '@/domain/permissions'
import { durationText, signalWord } from '@/domain/settingsText'
import { num, str } from '@/domain/values'
import { washDuration } from '@/domain/wash'
import { usePondPeople } from '@/notify/useNotify'
import { askedPond, useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import { useDisplay } from '@/settings/useDisplay'
import { useShop } from '@/settings/useShop'
import { pondName } from '@/tb/queries'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import type { Tone } from '@/ui/Icon'
import { List, ListRow, OptionRow, SectionHeader } from '@/ui/List'
import { Sheet } from '@/ui/Sheet'
import { PasswordSheet } from './PasswordPanel'
import { UnitPricePanel, UnitPriceSheet } from './UnitPricePanel'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const APP_VER = '1.0'
const THEME = { light: 'สว่าง', dark: 'มืด', system: 'ตามมือถือ' } as const
const SIZE = { normal: 'ปกติ', large: 'ใหญ่', xlarge: 'ใหญ่มาก' } as const
const ROLE: Record<Role, string> = { customer: 'เจ้าของบ่อ', family: 'คนในบ้าน', owner: 'เจ้าของร้าน', technician: 'ช่าง' }

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : undefined)

function PhonePondGroup({ deviceId }: { deviceId: string }) {
  const navigate = useNavigate()
  const live = usePond(deviceId)
  const { name: shopName, phone: shopPhone } = useShop()
  const { people, unavailable: peopleDown } = usePondPeople(deviceId)
  const { client, telemetry: t } = live.snapshot
  const { temp, ph } = live.view

  const rangeText = `${temp.range[0]}–${temp.range[1]}° · pH ${ph.range[0].toFixed(1)}–${ph.range[1].toFixed(1)}`
  const range = !client.alarm_rules ? MISSING : temp.rangeSet && ph.rangeSet ? rangeText : `${rangeText} · ยังไม่ได้ตั้ง`

  const cfg = obj(client.cfg_pump?.value)
  const set = num(t.pump_active_set) ?? 1
  const on = Number(cfg?.[`water_set${set}_on`])
  const off = Number(cfg?.[`water_set${set}_off`])
  const pump = cfg && on > 0 && off > 0 ? `เปิด ${durationText(on)} · พัก ${durationText(off)}` : MISSING

  const washOn = Number(cfg?.wash_on ?? cfg?.wash_on_sec)
  const washOff = Number(cfg?.wash_off ?? cfg?.wash_off_sec)
  const wash = cfg && washOn > 0 && washOff > 0 ? `ล้าง ${washDuration(washOn)} · เว้น ${durationText(washOff)}` : MISSING

  const enabled = obj(obj(client.cfg_protection?.value)?.pump)?.enabled
  const guard = typeof enabled === 'boolean' ? (enabled ? 'เปิดอยู่ · ช่างตั้งไว้' : 'ปิดอยู่ · ติดต่อช่าง') : MISSING

  const ssid = str({ ts: 0, value: obj(client.wifi?.value)?.ssid })
  const wifi = ssid ? `${ssid} · ${signalWord(num(t.wifi_rssi_dbm)).word}` : MISSING

  const peopleSub = peopleDown ? 'ติดต่อระบบไม่ได้ตอนนี้' : people.length > 0 ? `${people.length} คน` : 'ดูรายชื่อคนในบ่อ'
  const shopSub = shopName && shopPhone ? `${shopName} · ${shopPhone}` : shopName ?? shopPhone ?? 'ดูข้อมูลร้านและช่าง'

  return (
    <List>
      <ListRow icon="temp" tone="temp" title="ช่วงปกติของน้ำ" detail={range} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/safe`)} />
      <ListRow icon="pump" tone="pump" title="ตั้งเวลาปั๊ม" detail={pump} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/pump`)} />
      <ListRow icon="wash" tone="wash" title="ตั้งเวลาล้างกรอง" detail={wash} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/wash`)} />
      <ListRow
        icon="guard"
        tone="guard"
        title="กันปั๊มเดินแห้ง"
        detail={guard}
        trailing={<Badge level="lock" />}
        onClick={() => navigate(`/settings/${deviceId}/guard`)}
      />
      <ListRow icon="wifi" tone="blue" title="Wi‑Fi ของบอร์ด" detail={wifi} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/wifi`)} />
      <ListRow icon="users" tone="blue" title="คนที่ดูบ่อนี้ได้" detail={peopleSub} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/people`)} />
      <ListRow icon="shop" tone="power" title="ร้านที่ดูแล" detail={shopSub} trailing="chevron" onClick={() => navigate(`/settings/${deviceId}/shop`)} />
    </List>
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
  const { user, signOut } = useSession()
  const { display } = useDisplay()
  const { pond, ponds, loading, error, retry, choose } = useCurrentPond(askedPond(state))
  const [pickingPond, setPickingPond] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)
  const [priceOpen, setPriceOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  if (layout !== 'phone') {
    return (
      <section className="scard">
        <h2>ค่าไฟต่อหน่วย</h2>
        <p className="scd">ปรับราคาต่อหน่วยหรือเลือกหัวข้อการตั้งค่าจากเมนูด้านซ้าย</p>
        <div className="scb">
          <UnitPricePanel />
        </div>
      </section>
    )
  }

  const roleText = user ? ROLE[roleOf(user)] : ''
  const pondSub = `${roleText} · ${ponds.length} บ่อ`
  const frameState = error ? 'loadError' : loading ? 'loading' : 'ready'

  return (
    <PageFrame title="ตั้งค่า" subtitle={pond ? pondName(pond) : undefined} state={frameState} onRetry={retry}>
      <div className="st-stack">
        <section className="st-sec" aria-label="บัญชี">
          <SectionHeader title="บัญชี" />
          <List>
            <ListRow
              icon="user"
              tone="blue"
              title={user?.firstName || user?.email || 'บัญชีผู้ใช้'}
              detail={
                <span className="st-mail">
                  {user?.email ? `${user.email} · ${pondSub}` : pondSub}
                </span>
              }
            />
            <ListRow icon="lock" tone="blue" title="เปลี่ยนรหัสผ่าน" trailing="chevron" onClick={() => setPwOpen(true)} />
            <ListRow
              icon="phone"
              tone="blue"
              title="เบอร์โทร"
              detail={user?.phone || 'ยังไม่ได้ใส่เบอร์โทร'}
              trailing="chevron"
              onClick={() => navigate('/settings/phone')}
            />
            <ListRow icon="logout" tone="bad" title="ออกจากระบบ" onClick={() => setConfirmLogout(true)} />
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
            <ListRow icon="bell" tone="blue" title="การแจ้งเตือน" detail="Telegram, อีเมล, ช่วงเงียบ" trailing="chevron" onClick={() => navigate('/alerts/channels')} />
            <ListRow
              icon="power"
              tone="power"
              title="ค่าไฟต่อหน่วย"
              detail={`${display.unitPrice.toFixed(2)} บาท`}
              trailing="chevron"
              onClick={() => setPriceOpen(true)}
            />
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
      <UnitPriceSheet open={priceOpen} onClose={() => setPriceOpen(false)} />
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
