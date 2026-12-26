import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { archived } from '@/app/features'
import { DetailHost, PageFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk, qkRoot, STALE_TIME } from '@/app/queryKeys'
import { safeShopBack } from '@/app/safeFrom'
import { useSession } from '@/app/session'
import { useShopBellPopover } from '@/app/shells/shopChrome'
import { useOnline } from '@/app/useOnline'
import { explainError } from '@/domain/errors'
import { durationText } from '@/domain/format'
import { lastSeenText } from '@/domain/overview'
import { alarmLines, auditLine, historyTime, recentHistory, type HistoryLine } from '@/domain/pondHistory'
import { powerTotal } from '@/domain/power'
import { pumpFormFrom } from '@/domain/pumpForm'
import { findRangeRule, parseRuleMeta, rangeOfRule, ruleOwner, rulesFrom } from '@/domain/rules'
import { coolingFrom, protectionFrom } from '@/domain/shopForms'
import { wifiFrom } from '@/domain/wifi'
import { PondLiveProvider } from '@/pond/PondLive'
import { usePondLive } from '@/pond/usePondLive'
import { rememberPond } from '@/pond/usePonds'
import { TempChart } from '@/screens/pond/PondScreen.parts'
import { usePondTech } from '@/shop/usePondTech'
import { useShopPonds, type ShopPond } from '@/shop/useShopPonds'
import type { AppUser, Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { pondTech, type PondTech } from '@/tb/queries'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Empty, Skeleton } from '@/ui/Feedback'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { KeyValueRow, List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { StatusHero } from '@/ui/StatusHero'
import { StatusWord } from '@/ui/StatusWord'
import { Tabs } from '@/ui/Tabs'
import { TextField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { BoardPanel } from './BoardPanel'
import { primaryUserOf } from './CustomerDetailPanel'
import { impersonateErrorText } from './impersonateError'
import { InviteRecoveryView, useInviteRecovery } from './inviteRecovery'
import { PondAccessOverlay } from './PondAccessOverlay'

type PondTab = 'overview' | 'tech' | 'board' | 'history'

const POND_TABS: ReadonlySet<string> = new Set(['overview', 'tech', 'board', 'history'])

function resolvePondTab(value: string | null): PondTab {
  return value && POND_TABS.has(value) ? (value as PondTab) : 'overview'
}

const DAY_MS = 86_400_000

const HISTORY_ICON: Record<HistoryLine['result']['level'], { icon: IconName; tone: Tone }> = {
  ok: { icon: 'ok', tone: 'guard' },
  warn: { icon: 'warn', tone: 'warn' },
  bad: { icon: 'bad', tone: 'bad' },
  off: { icon: 'clock', tone: 'blue' },
}

function PondHistoryTab({ deviceId }: { deviceId: string }) {
  const tb = useTb()
  const live = usePondLive()
  const [since] = useState(() => Date.now() - 7 * DAY_MS)
  const q = useQuery({
    queryKey: qk.pondHistory(deviceId, since),
    queryFn: async () => {
      const cleared = await tb.clearedAlarms(deviceId, since)
      let audit: HistoryLine[] | null = null
      try {
        const assetId = await tb.findShopAsset(deviceId)
        const rows = [
          ...(await tb.auditLog({ type: 'DEVICE', id: deviceId }, since)),
          ...(assetId ? await tb.auditLog({ type: 'ASSET', id: assetId }, since) : []),
        ]
        audit = rows.flatMap((r) => auditLine(r, assetId ?? '') ?? [])
      } catch {
        audit = null
      }
      return { cleared, audit }
    },
    refetchInterval: 60_000,
  })

  const lines = q.data
    ? recentHistory([...alarmLines(live.alarms, q.data.cleared), ...(q.data.audit ?? [])])
    : q.isError
      ? recentHistory(alarmLines(live.alarms, []))
      : []

  return (
    <div className="shop-stack shop-tab-narrow">
      <SectionHeader title="7 วันที่ผ่านมา" note="ล่าสุดอยู่บน" />
      {q.isError && <Note level="warn">อ่านประวัติไม่ได้</Note>}
      {q.data && q.data.audit === null && <Note level="warn">อ่านบันทึกการสั่งงานไม่ได้</Note>}
      {q.isPending ? (
        <div className="shop-stack" aria-busy="true">
          <Skeleton w="100%" h={56} r={14} />
          <Skeleton w="100%" h={56} r={14} />
        </div>
      ) : lines.length === 0 ? (
        q.isError ? null : <Empty icon="clock" tone="off" title="ยังไม่มีเหตุการณ์ใน 7 วัน" />
      ) : (
        <List>
          {lines.map((l, i) => {
            const look = HISTORY_ICON[l.result.level]
            return (
              <ListRow
                key={`${l.ts}-${i}`}
                icon={look.icon}
                tone={look.tone}
                title={l.text}
                detail={`${historyTime(l.ts, live.now)} · ${l.by}`}
                trailing={<Badge level={l.result.level}>{l.result.text}</Badge>}
              />
            )
          })}
        </List>
      )}
    </div>
  )
}

function PondTechEditor({ deviceId }: { deviceId: string }) {
  const live = usePondLive()
  const toast = useToast()
  const techSave = usePondTech(deviceId)
  const snapTech = pondTech(live.snapshot)
  const techAttrTs = live.snapshot.server.tech?.ts

  const [savedOverride, setSavedOverride] = useState<{ ts: number | undefined; tech: PondTech } | null>(null)
  const baseTech = savedOverride && savedOverride.ts === techAttrTs ? savedOverride.tech : snapTech

  const [draftTech, setDraftTech] = useState<{ baseKey: string; name: string; phone: string } | null>(null)
  const baseKey = `${baseTech.name ?? ''}|${baseTech.phone ?? ''}`
  const name = draftTech && draftTech.baseKey === baseKey ? draftTech.name : (baseTech.name ?? '')
  const phone = draftTech && draftTech.baseKey === baseKey ? draftTech.phone : (baseTech.phone ?? '')
  const techDirty = name.trim() !== (baseTech.name ?? '') || phone.trim() !== (baseTech.phone ?? '')

  const saveTech = async () => {
    const next: PondTech = { name: name.trim() || null, phone: phone.trim() || null }
    const res = await techSave.save(next)
    if (res.ok) {
      setSavedOverride({ ts: techAttrTs, tech: next })
      setDraftTech(null)
      toast.show('บันทึกช่างประจำบ่อแล้ว', { level: 'done' })
    }
  }

  return (
    <section aria-label="ช่างประจำบ่อ">
      <SectionHeader title="ช่างประจำบ่อ" note="ลูกค้าเห็นในหน้า ร้านที่ดูแล" />
      <Card>
        <div className="shop-stack">
          <TextField
            label="ชื่อช่างประจำบ่อ"
            value={name}
            placeholder="เช่น ช่างเอก"
            onChange={(v) => {
              techSave.clearError()
              setDraftTech({ baseKey, name: v, phone })
            }}
          />
          <TextField
            label="เบอร์ช่างประจำบ่อ"
            value={phone}
            inputMode="tel"
            placeholder="เช่น 089-111-2222"
            onChange={(v) => {
              techSave.clearError()
              setDraftTech({ baseKey, name, phone: v })
            }}
          />
          {techSave.error && <Note level="bad">{techSave.error}</Note>}
          <div>
            <Button
              variant="primary"
              busy={techSave.busy}
              busyText="กำลังบันทึก…"
              disabled={!techDirty}
              onClick={() => void saveTech()}
            >
              บันทึกช่างประจำบ่อ
            </Button>
          </div>
        </div>
      </Card>
    </section>
  )
}

function TechTab({ deviceId, onOpen }: { deviceId: string; onOpen: (sub: string) => void }) {
  const live = usePondLive()

  const prot = protectionFrom(live.snapshot.client.cfg_protection?.value)
  const cool = coolingFrom(live.snapshot.client.cfg_cooling?.value)
  const rules = rulesFrom(live.snapshot.client.alarm_rules?.value) ?? []
  const meta = parseRuleMeta(live.snapshot.server.rule_meta?.value ?? live.snapshot.client.rule_meta?.value)
  const shopRules = rules.filter((r) => ruleOwner(r, rules, meta) === 'shop')
  const customerRules = rules.filter((r) => ruleOwner(r, rules, meta) === 'customer')

  const guardSub = !prot
    ? 'ยังไม่ได้ค่าจากบอร์ด'
    : prot.form.enabled
      ? `เปิด · ตัดเมื่อไม่มีน้ำ ${prot.form.dryTripSec} วินาที`
      : 'ปิดอยู่'
  const coolSub = !cool || cool.form.points.length === 0
    ? 'ยังไม่ได้ค่าจากบอร์ด'
    : `เริ่ม ${cool.form.points[0].tempC.toFixed(1)}° · เต็มแรง ${cool.form.points[cool.form.points.length - 1].tempC.toFixed(1)}°`
  const rulesSub = `${shopRules.filter((r) => r.enabled !== false).length} จาก ${shopRules.length} กฎเปิดอยู่`

  const tempRange = rangeOfRule(findRangeRule(rules, 'temp'))
  const phRange = rangeOfRule(findRangeRule(rules, 'ph'))
  const pumpCfg = pumpFormFrom(live.snapshot.client.cfg_pump?.value)
  const safeRangeText = tempRange || phRange
    ? [
        tempRange ? `${tempRange[0].toFixed(1)}–${tempRange[1].toFixed(1)}°` : null,
        phRange ? `pH ${phRange[0].toFixed(1)}–${phRange[1].toFixed(1)}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'ยังไม่ได้ค่าจากบอร์ด'
  const pumpText = pumpCfg
    ? `ทำงาน ${durationText(pumpCfg.set1On)} · พัก ${durationText(pumpCfg.set1Off)}`
    : 'ยังไม่ได้ค่าจากบอร์ด'
  const washText = pumpCfg?.washOn != null && pumpCfg.washOff != null
    ? `ล้าง ${durationText(pumpCfg.washOn)} · พัก ${durationText(pumpCfg.washOff)}`
    : 'ยังไม่ได้ค่าจากบอร์ด'
  const wifi = wifiFrom(live.snapshot.client.wifi?.value)
  const wifiText = !wifi ? 'ยังไม่ได้ค่าจากบอร์ด' : wifi.ssid ? `ต่ออยู่ · ${wifi.ssid}` : 'ไม่ได้ต่อ Wi‑Fi'

  return (
    <div className="shop-stack shop-tab-narrow">
      <Note level="info">ค่าส่วนนี้ลูกค้าแก้ไม่ได้ เห็นอย่างเดียว · บันทึกแล้วบอร์ดใช้ทันที</Note>

      <section aria-label="ตั้งค่าจากร้าน">
        <SectionHeader title="ตั้งค่าจากร้าน" />
        <List>
          <ListRow
            icon="guard"
            tone="guard"
            title="กันปั๊มเดินแห้ง"
            detail={guardSub}
            trailing="chevron"
            onClick={() => onOpen('guard')}
          />
          <ListRow
            icon="cool"
            tone="cool"
            title="กราฟความเย็น"
            detail={coolSub}
            trailing="chevron"
            onClick={() => onOpen('cooling')}
          />
          <ListRow
            icon="tune"
            tone="blue"
            title="กฎจากร้าน"
            detail={rulesSub}
            trailing="chevron"
            onClick={() => onOpen('rules')}
          />
        </List>
      </section>

      {!archived('shopStaff') && <PondTechEditor deviceId={deviceId} />}

      <section aria-label="ค่าฝั่งลูกค้า">
        <SectionHeader title="ค่าฝั่งลูกค้า" note="ร้านแก้ได้ · ลูกค้าแก้เองได้ด้วย" />
        <List>
          <ListRow
            icon="temp"
            tone="temp"
            title="ช่วงปกติของน้ำ"
            detail={safeRangeText}
            trailing="chevron"
            onClick={() => onOpen('safe')}
          />
          <ListRow
            icon="pump"
            tone="pump"
            title="ตั้งเวลาปั๊ม"
            detail={pumpText}
            trailing="chevron"
            onClick={() => onOpen('pump')}
          />
          <ListRow
            icon="wash"
            tone="wash"
            title="ล้างกรอง"
            detail={washText}
            trailing="chevron"
            onClick={() => onOpen('wash')}
          />
          <ListRow
            icon="wifi"
            tone={wifi?.ssid ? 'guard' : 'off'}
            lit={!!wifi?.ssid}
            title="Wi‑Fi ของบอร์ด"
            detail={wifiText}
            trailing="chevron"
            onClick={() => onOpen('wifi')}
          />
          <KeyValueRow label="กฎของลูกค้า" value={`${customerRules.length} กฎ`} numeric />
        </List>
      </section>
    </div>
  )
}

function previewDetail(customerId: string | null, waitingUser: AppUser | null): string {
  if (!customerId) return 'ยังไม่ได้มอบให้ลูกค้า — ตั้งค่าบ่อในหน้าร้านได้ หรือมอบบ่อเพื่อให้ลูกค้าเข้าใช้'
  if (waitingUser) return 'รอลูกค้าเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้'
  return 'ลูกค้ายังไม่มีบัญชีเข้าใช้งาน — เปิดหน้าลูกค้าเพื่อเชิญบัญชี'
}

function OverviewTab({
  deviceId,
  pond,
  phone,
  targetUser,
  waitingUser,
  usersLoading,
  impBusy,
  recoveryBusy,
  onImpersonate,
  onCopyInvite,
  onTab,
  onOpen,
  onManageAccess,
}: {
  deviceId: string
  pond: ShopPond
  phone: string | null
  targetUser: AppUser | null
  waitingUser: AppUser | null
  usersLoading: boolean
  impBusy: boolean
  recoveryBusy: boolean
  onImpersonate: () => void
  onCopyInvite: () => void
  onTab: (tab: PondTab) => void
  onOpen: (sub: string) => void
  onManageAccess: () => void
}) {
  const tb = useTb()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const layout = useLayout()
  const isPhone = layout === 'phone'
  const live = usePondLive()
  const phoneOnline = useOnline()

  const [unlockBusy, setUnlockBusy] = useState(false)
  const v = live.view
  const offline = !v.online
  const cmdOff = offline || !phoneOnline

  const handleUnlock = async () => {
    if (unlockBusy || cmdOff) return
    setUnlockBusy(true)
    try {
      const res = await tb.rpc(deviceId, 'pump.start', {})
      if (res.ok) {
        live.reloadAlarms()
        void qc.invalidateQueries({ queryKey: qkRoot('ponds') })
        toast.show('ปลดล็อกแล้ว ปั๊มทำงาน', { level: 'done' })
      } else {
        toast.show(explainError(res.error).text, { level: 'bad' })
      }
    } catch {
      toast.show('ติดต่อเซิร์ฟเวอร์ไม่ได้', { level: 'bad' })
    } finally {
      setUnlockBusy(false)
    }
  }

  const { totalW } = powerTotal(v.powerW.pump, v.powerW.chiller)
  const watt = (w: number | null) => (w === null ? '–' : `${Math.round(w)}`)
  const heroLevel = offline ? 'off' : v.level === 'bad' ? 'bad' : v.level === 'warn' ? 'warn' : 'ok'

  const prot = protectionFrom(live.snapshot.client.cfg_protection?.value)
  const cool = coolingFrom(live.snapshot.client.cfg_cooling?.value)
  const rules = rulesFrom(live.snapshot.client.alarm_rules?.value) ?? []
  const meta = parseRuleMeta(live.snapshot.server.rule_meta?.value ?? live.snapshot.client.rule_meta?.value)
  const shopRules = rules.filter((r) => ruleOwner(r, rules, meta) === 'shop')
  const tech = pondTech(live.snapshot)

  const tempCard = (
    <div className="shop-kpi-box">
      <span className="shop-kpi-lbl">อุณหภูมิน้ำ</span>
      <span className={`shop-kpi-val num ${v.temp.level === 'warn' && !offline ? 'warn' : ''}`}>
        {v.temp.value === null ? '–' : `${v.temp.value.toFixed(1)}°`}
      </span>
      <StatusWord level={offline || v.temp.value === null ? 'off' : v.temp.level === 'warn' ? 'warn' : 'ok'}>
        {offline ? 'ค่าล่าสุด' : v.temp.value === null ? 'ไม่มีค่า' : v.temp.level === 'warn' ? 'นอกช่วง' : 'ปกติ'}
      </StatusWord>
    </div>
  )

  const phCard = (
    <div className="shop-kpi-box">
      <span className="shop-kpi-lbl">ค่า pH</span>
      <span className={`shop-kpi-val num ${v.ph.level === 'warn' && !offline ? 'warn' : ''}`}>
        {v.ph.value === null ? '–' : v.ph.value.toFixed(1)}
      </span>
      <StatusWord level={offline || v.ph.value === null ? 'off' : v.ph.level === 'warn' ? 'warn' : 'ok'}>
        {offline ? 'ค่าล่าสุด' : v.ph.value === null ? 'ไม่มีค่า' : v.ph.level === 'warn' ? 'นอกช่วง' : 'ปกติ'}
      </StatusWord>
    </div>
  )

  const powerCard = (
    <div className="shop-kpi-box">
      <span className="shop-kpi-lbl">ไฟฟ้ารวม</span>
      <span className="shop-kpi-val num">{totalW === null ? '–' : `${Math.round(totalW)} W`}</span>
      <span className="shop-kpi-sub num">{`ปั๊ม ${watt(v.powerW.pump)} W · ชิลเลอร์ ${watt(v.powerW.chiller)} W`}</span>
    </div>
  )

  const seenCard = (
    <div className="shop-kpi-box">
      <span className="shop-kpi-lbl">ติดต่อล่าสุด</span>
      <span className="shop-kpi-val num">{offline ? 'ไม่ตอบ' : 'ออนไลน์'}</span>
      <span className="shop-kpi-sub num">{lastSeenText(v.lastTs, live.now)}</span>
    </div>
  )

  const devicesList = (
    <Card title="อุปกรณ์">
      <div className="shop-dev-list">
        <div className="dv2">
          <span className={`rico ${!offline && v.pump.level === 'ok' ? 't-pump' : 'idle'}`}>
            <Icon name="pump" size={22} style={!offline && v.pump.level === 'ok' ? 'duo' : 'line'} tone={!offline && v.pump.level === 'ok' ? 'pump' : undefined} />
          </span>
          <span className="rtx">
            <span className="rt">ปั๊มน้ำ</span>
            <span className="rd">{`${v.pump.state} · ${v.pump.sub}`}</span>
          </span>
        </div>
        <div className="dv2">
          <span className={`rico ${!offline && v.cool.level === 'ok' ? 't-cool' : 'idle'}`}>
            <Icon name="cool" size={22} style={!offline && v.cool.level === 'ok' ? 'duo' : 'line'} tone={!offline && v.cool.level === 'ok' ? 'cool' : undefined} />
          </span>
          <span className="rtx">
            <span className="rt">ชิลเลอร์</span>
            <span className="rd">{`${v.cool.state} · ${v.cool.sub}`}</span>
          </span>
        </div>
        <div className="dv2">
          <span className={`rico ${!offline && v.wash.level === 'ok' ? 't-wash' : 'idle'}`}>
            <Icon name="wash" size={22} style={!offline && v.wash.level === 'ok' ? 'duo' : 'line'} tone={!offline && v.wash.level === 'ok' ? 'wash' : undefined} />
          </span>
          <span className="rtx">
            <span className="rt">ล้างกรอง</span>
            <span className="rd">{`${v.wash.state} · ${v.wash.sub}`}</span>
          </span>
        </div>
        <button type="button" className="dv2 act" onClick={() => onOpen('guard')}>
          <span className={`rico ${!offline && v.guard.level === 'ok' ? 't-guard' : 'idle'}`}>
            <Icon name="guard" size={22} style={!offline && v.guard.level === 'ok' ? 'duo' : 'line'} tone={!offline && v.guard.level === 'ok' ? 'guard' : undefined} />
          </span>
          <span className="rtx">
            <span className="rt">กันปั๊มเดินแห้ง</span>
            <span className="rd">{`${v.guard.state} · ${v.guard.sub}`}</span>
          </span>
          <span className="rtail"><Icon name="right" size={16} /></span>
        </button>
      </div>
    </Card>
  )

  const chartCard = (
    <Card title="อุณหภูมิน้ำ 24 ชม." icon="graph" tone={offline ? 'off' : 'temp'}>
      <TempChart pondId={deviceId} view={v} now={live.now} />
    </Card>
  )

  return (
    <div className="shop-stack">
      <StatusHero
        level={heroLevel}
        title={v.title}
        detail={v.detail}
        action={
          v.dangerAlarm && !v.dryRunLocked
            ? { label: 'ดู', onClick: () => navigate(`/shop/alerts/${v.dangerAlarm!.id}`) }
            : undefined
        }
      />

      {v.dryRunLocked && (
        <div className="shop-lock-card">
          <Note level="bad">
            ปั๊มถูกล็อก · กันเดินแห้งตัดปั๊มแล้ว ตรวจท่อดูดและระดับน้ำที่บ่อก่อน แล้วค่อยปลดล็อก
          </Note>
          <Button
            variant="danger"
            icon="unlock"
            disabled={cmdOff}
            busy={unlockBusy}
            busyText="กำลังสั่งบอร์ด…"
            onClick={() => void handleUnlock()}
          >
            ปลดล็อกและเปิดปั๊ม
          </Button>
        </div>
      )}

      {isPhone ? (
        <>
          <div className="shop-kpi-grid">
            {tempCard}
            {phCard}
            <div className="shop-kpi-wide">{powerCard}</div>
          </div>
          {devicesList}
          {chartCard}
          <List>
            <ListRow
              icon="user"
              tone={pond.customerId ? 'blue' : 'off'}
              lit={!!pond.customerId}
              title="สิทธิ์เข้าถึงบ่อ"
              detail={pond.customerTitle ?? 'ยังไม่มีลูกค้า — แตะเพื่อมอบบ่อ'}
              trailing="chevron"
              onClick={onManageAccess}
            />
            {phone && (
              <a className="row act" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                <span className="rico t-blue"><Icon name="phone" size={22} /></span>
                <span className="rtx">
                  <span className="rt">โทรหาลูกค้า</span>
                  <span className="rd">{`${pond.customerTitle ?? 'ลูกค้า'} · ${phone}`}</span>
                </span>
                <span className="chev"><Icon name="right" size={16} /></span>
              </a>
            )}
            {targetUser ? (
              <button
                type="button"
                className="row act"
                disabled={impBusy}
                onClick={onImpersonate}
              >
                <span className="rico t-blue"><Icon name="user" size={22} style="duo" tone="blue" /></span>
                <span className="rtx">
                  <span className="rt">{impBusy ? 'กำลังเข้าสู่บัญชีลูกค้า…' : 'เข้าใช้งานในนามลูกค้า'}</span>
                  <span className="rd">{`${pond.customerTitle ?? targetUser.email} · ${targetUser.email}`}</span>
                </span>
                <span className="chev"><Icon name="right" size={16} /></span>
              </button>
            ) : usersLoading ? (
              <button type="button" className="row act" disabled>
                <span className="rico off"><Icon name="user" size={22} style="line" /></span>
                <span className="rtx">
                  <span className="rt">เข้าใช้งานในนามลูกค้า</span>
                  <span className="rd">กำลังตรวจสอบบัญชีลูกค้า…</span>
                </span>
              </button>
            ) : (
              <>
                {pond.customerId && waitingUser && (
                  <button
                    type="button"
                    className="row act"
                    disabled={recoveryBusy}
                    onClick={onCopyInvite}
                  >
                    <span className="rico t-warn"><Icon name="link" size={22} style="duo" tone="warn" /></span>
                    <span className="rtx">
                      <span className="rt">{recoveryBusy ? 'กำลังดึงลิงก์…' : 'คัดลอกลิงก์เชิญ'}</span>
                      <span className="rd">{waitingUser.email}</span>
                    </span>
                    <span className="chev"><Icon name="right" size={16} /></span>
                  </button>
                )}
                {pond.customerId && !waitingUser && (
                  <Link className="row act" to={`/shop/customers/${pond.customerId}`}>
                    <span className="rico t-blue"><Icon name="userplus" size={22} style="duo" tone="blue" /></span>
                    <span className="rtx">
                      <span className="rt">เปิดหน้าลูกค้า</span>
                      <span className="rd">เชิญบัญชีเข้าใช้งานให้ลูกค้า</span>
                    </span>
                    <span className="chev"><Icon name="right" size={16} /></span>
                  </Link>
                )}
                <Link className="row act" to={`/pond/${deviceId}?preview=1`}>
                  <span className="rico t-blue"><Icon name="eye" size={22} style="duo" tone="blue" /></span>
                  <span className="rtx">
                    <span className="rt">ดูแบบที่ลูกค้าเห็น</span>
                    <span className="rd">{previewDetail(pond.customerId, waitingUser)}</span>
                  </span>
                  <span className="chev"><Icon name="right" size={16} /></span>
                </Link>
              </>
            )}
          </List>
        </>
      ) : (
        <div className="shop-bento">
          <div className="shop-span-3">{tempCard}</div>
          <div className="shop-span-3">{phCard}</div>
          <div className="shop-span-3">{powerCard}</div>
          <div className="shop-span-3">{seenCard}</div>
          <div className="shop-span-8">{chartCard}</div>
          <div className="shop-span-4">{devicesList}</div>
          <div className="shop-span-6">
            <Card
              title="ตั้งค่าจากร้าน"
              icon="tune"
              tone="blue"
              aside={
                <Button variant="link" size="sm" onClick={() => onTab('tech')}>
                  เปิดตั้งค่าจากร้าน
                  <Icon name="right" size={16} />
                </Button>
              }
            >
              <List>
                <KeyValueRow label="กันปั๊มเดินแห้ง" value={prot ? (prot.form.enabled ? `เปิด · ตัด ${prot.form.dryTripSec} วิ` : 'ปิดอยู่') : '–'} />
                <KeyValueRow label="กราฟความเย็น" value={cool && cool.form.points.length ? `${cool.form.points[0].tempC.toFixed(1)}–${cool.form.points[cool.form.points.length - 1].tempC.toFixed(1)}°` : '–'} numeric />
                <KeyValueRow label="กฎจากร้าน" value={`${shopRules.length} กฎ`} numeric />
                {!archived('shopStaff') && <KeyValueRow label="ช่างประจำบ่อ" value={tech.name ?? 'ยังไม่ระบุ'} />}
              </List>
            </Card>
          </div>
          <div className="shop-span-6">
            <Card
              title="บอร์ด"
              icon="cpu"
              tone={offline ? 'off' : 'blue'}
              aside={
                <Button variant="link" size="sm" onClick={() => onTab('board')}>
                  ดูบอร์ด
                  <Icon name="right" size={16} />
                </Button>
              }
            >
              <List>
                <KeyValueRow
                  label="ลูกค้าที่เข้าถึง"
                  value={
                    <span className="shop-fw-cell">
                      <span>{pond.customerTitle ?? 'ยังไม่มีลูกค้า'}</span>
                      <Button variant="link" size="sm" onClick={onManageAccess}>
                        {pond.customerId ? 'จัดการสิทธิ์' : 'มอบบ่อ'}
                      </Button>
                    </span>
                  }
                />
                <KeyValueRow label="ชื่อบอร์ด" value={pond.deviceName} numeric />
                <KeyValueRow label="รุ่นบอร์ด" value={pond.fw ?? 'ยังไม่ได้ค่าจากบอร์ด'} numeric />
                <KeyValueRow label="ติดต่อล่าสุด" value={lastSeenText(v.lastTs, live.now)} numeric />
              </List>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}

function ShopPondBody({ pond, phone, targetUser, waitingUser, usersLoading, customers, pondCounts, backTo }: {
  pond: ShopPond
  phone: string | null
  targetUser: AppUser | null
  waitingUser: AppUser | null
  usersLoading: boolean
  customers: Customer[]
  pondCounts: Map<string, number>
  backTo: string
}) {
  const live = usePondLive()
  const layout = useLayout()
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const toast = useToast()
  const { startImpersonation } = useSession()
  const [impBusy, setImpBusy] = useState(false)
  const recovery = useInviteRecovery(
    (message) => toast.show(message, { level: 'done' }),
    () => {
      if (pond.customerId) void qc.invalidateQueries({ queryKey: qk.customerUsers(pond.customerId) })
      void qc.invalidateQueries({ queryKey: qkRoot('customer-users') })
    },
  )
  const [searchParams, setSearchParams] = useSearchParams()
  const phoneOnline = useOnline()
  const { bell, popover } = useShopBellPopover()
  const tab = resolvePondTab(searchParams.get('tab'))
  const [accessOpen, setAccessOpen] = useState(false)

  const handleImpersonate = async () => {
    if (!targetUser || !pond.customerId || impBusy) return
    setImpBusy(true)
    try {
      const res = await startImpersonation(targetUser.id, {
        customerId: pond.customerId,
        label: pond.customerTitle ?? targetUser.email,
        email: targetUser.email,
        returnTo: `/shop/pond/${pond.id}`,
      })
      if (res.ok) {
        navigate(`/pond/${pond.id}`)
      } else {
        toast.show(impersonateErrorText(res.error), { level: 'bad' })
      }
    } finally {
      setImpBusy(false)
    }
  }

  const setTab = (next: PondTab) => {
    setSearchParams(next === 'overview' ? {} : { tab: next }, { replace: true, state: location.state })
  }

  const frameState: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const sub = `${pond.customerTitle ?? 'ยังไม่มีลูกค้า'} · บอร์ด ${pond.deviceName}`

  const openChild = (subRoute: string) => {
    const search = tab === 'overview' ? '' : `?tab=${tab}`
    navigate(`/shop/pond/${pond.id}/${subRoute}${search}`, { state: { pondBackTo: backTo } })
  }

  return (
    <PageFrame
      title={pond.name}
      subtitle={sub}
      description={sub}
      bell={bell}
      onBack={layout === 'phone' ? () => navigate(backTo) : undefined}
      crumbs={[{ text: 'บ่อทั้งหมด', onClick: () => navigate('/shop') }, { text: pond.name }]}
      actions={
        layout === 'phone' ? undefined : (
          <>
            {phone && (
              <a className="btn btns btnsm" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                <Icon name="phone" size={18} />
                โทรหาลูกค้า
              </a>
            )}
            {targetUser ? (
              <Button
                variant="primary"
                size="sm"
                icon="user"
                busy={impBusy}
                busyText="กำลังเข้าสู่บัญชีลูกค้า…"
                onClick={() => void handleImpersonate()}
              >
                เข้าใช้งานในนามลูกค้า
              </Button>
            ) : usersLoading ? (
              <Button variant="secondary" size="sm" icon="user" disabled>
                เข้าใช้งานในนามลูกค้า
              </Button>
            ) : (
              <>
                {!pond.customerId ? (
                  <Button variant="primary" size="sm" icon="userplus" onClick={() => setAccessOpen(true)}>
                    มอบบ่อให้ลูกค้า
                  </Button>
                ) : waitingUser ? (
                  <Button
                    variant="primary"
                    size="sm"
                    icon="link"
                    busy={recovery.state?.id === waitingUser.id && recovery.state.busy}
                    busyText="กำลังดึงลิงก์…"
                    onClick={() => void recovery.copyInvite(waitingUser.id)}
                  >
                    คัดลอกลิงก์เชิญ
                  </Button>
                ) : (
                  <Link className="btn btnp btnsm" to={`/shop/customers/${pond.customerId}`}>
                    <Icon name="userplus" size={18} />
                    เปิดหน้าลูกค้า
                  </Link>
                )}
                <Link
                  className="btn btns btnsm"
                  to={`/pond/${pond.id}?preview=1`}
                  title={previewDetail(pond.customerId, waitingUser)}
                >
                  <Icon name="eye" size={18} style="duo" tone="blue" />
                  ดูแบบที่ลูกค้าเห็น
                </Link>
              </>
            )}
          </>
        )
      }
      state={frameState}
      onRetry={live.reload}
    >
      <div className="shop-stack">
        {waitingUser && (
          <InviteRecoveryView
            state={recovery.state}
            id={waitingUser.id}
            label={pond.customerTitle ?? waitingUser.email}
            onCopy={() => void recovery.retryCopy()}
          />
        )}
        <Tabs
          label="ส่วนของบ่อ"
          value={tab}
          onChange={(v) => setTab(v as PondTab)}
          tabs={[
            { value: 'overview', text: 'ภาพรวม' },
            { value: 'tech', text: 'ตั้งค่าจากร้าน' },
            { value: 'board', text: 'บอร์ด' },
            { value: 'history', text: 'ประวัติ' },
          ]}
        />
        {tab === 'overview' && (
          <OverviewTab
            deviceId={pond.id}
            pond={pond}
            phone={phone}
            targetUser={targetUser}
            waitingUser={waitingUser}
            usersLoading={usersLoading}
            impBusy={impBusy}
            recoveryBusy={!!waitingUser && recovery.state?.id === waitingUser.id && recovery.state.busy}
            onImpersonate={() => void handleImpersonate()}
            onCopyInvite={() => waitingUser && void recovery.copyInvite(waitingUser.id)}
            onTab={setTab}
            onOpen={openChild}
            onManageAccess={() => setAccessOpen(true)}
          />
        )}
        {tab === 'tech' && <TechTab deviceId={pond.id} onOpen={openChild} />}
        {tab === 'board' && <BoardPanel deviceId={pond.id} deviceName={pond.deviceName} live={live} />}
        {tab === 'history' && <PondHistoryTab deviceId={pond.id} />}
      </div>
      <PondAccessOverlay
        open={accessOpen}
        pond={pond}
        customers={customers}
        pondCounts={pondCounts}
        onClose={() => setAccessOpen(false)}
      />
      {popover}
    </PageFrame>
  )
}

function PondLoadedGate({ pond, phone, targetUser, waitingUser, usersLoading, customers, pondCounts, backTo }: {
  pond: ShopPond
  phone: string | null
  targetUser: AppUser | null
  waitingUser: AppUser | null
  usersLoading: boolean
  customers: Customer[]
  pondCounts: Map<string, number>
  backTo: string
}) {
  const live = usePondLive()
  const layout = useLayout()
  const navigate = useNavigate()
  const { bell, popover } = useShopBellPopover()
  const sub = `${pond.customerTitle ?? 'ยังไม่มีลูกค้า'} · บอร์ด ${pond.deviceName}`

  if (live.loadFailed || live.loading) {
    return (
      <PageFrame
        title={pond.name}
        subtitle={sub}
        description={sub}
        bell={bell}
        onBack={layout === 'phone' ? () => navigate(backTo) : undefined}
        crumbs={[{ text: 'บ่อทั้งหมด', onClick: () => navigate('/shop') }, { text: pond.name }]}
        state={live.loadFailed ? 'loadError' : 'loading'}
        onRetry={live.reload}
      >
        {popover}
      </PageFrame>
    )
  }

  return (
    <DetailHost>
      <ShopPondBody
        pond={pond}
        phone={phone}
        targetUser={targetUser}
        waitingUser={waitingUser}
        usersLoading={usersLoading}
        customers={customers}
        pondCounts={pondCounts}
        backTo={backTo}
      />
    </DetailHost>
  )
}

/** F Shop Pond Detail (`/shop/pond/:deviceId`) with 4 tabs, `tech` editor, and nested Drawer/phone routes. */
export function ShopPondScreen() {
  const { deviceId = '' } = useParams()
  const tb = useTb()
  const layout = useLayout()
  const navigate = useNavigate()
  const location = useLocation()
  const backTo = safeShopBack(location.state)
  const onBack = layout === 'phone' ? () => navigate(backTo) : undefined
  const shop = useShopPonds()
  const customers = useQuery({
    queryKey: qk.customers(),
    queryFn: () => tb.listCustomers(),
    staleTime: STALE_TIME.static,
  })
  const { bell, popover } = useShopBellPopover()

  useEffect(() => {
    if (deviceId) rememberPond(deviceId)
  }, [deviceId])

  const pond = shop.ponds.find((p) => p.id === deviceId)
  const usersQ = useQuery({
    queryKey: qk.customerUsers(pond?.customerId ?? ''),
    queryFn: () => tb.customerUsers(pond!.customerId!),
    enabled: !!pond?.customerId,
    staleTime: STALE_TIME.static,
  })
  const picked = pond?.customerId ? primaryUserOf(usersQ.data ?? null) : null
  const targetUser = picked?.activated ? picked : null
  const waitingUser = !targetUser && picked && !picked.activated ? picked : null
  const usersLoading = !!pond?.customerId && usersQ.isPending

  if (shop.error) {
    return (
      <PageFrame title="บ่อ" bell={bell} onBack={onBack} state="loadError" onRetry={shop.retry}>
        {popover}
      </PageFrame>
    )
  }
  if (shop.loading) {
    return (
      <PageFrame title="บ่อ" bell={bell} onBack={onBack} state="loading">
        {popover}
      </PageFrame>
    )
  }
  if (!pond) {
    return (
      <PageFrame title="ไม่พบบ่อ" bell={bell} onBack={onBack} crumbs={[{ text: 'บ่อทั้งหมด', onClick: () => navigate('/shop') }]}>
        <Empty
          icon="pond"
          tone="idle"
          title="ไม่พบบ่อนี้ในบัญชี"
          detail="กลับไปหน้ารวมบ่อเพื่อเลือกบ่ออื่น"
          action={{ label: 'บ่อทั้งหมด', onClick: () => navigate('/shop') }}
        />
        {popover}
      </PageFrame>
    )
  }

  const phone = customers.data?.find((c) => c.id === pond.customerId)?.phone ?? null
  const pondCounts = new Map<string, number>()
  for (const p of shop.ponds) {
    if (p.customerId) pondCounts.set(p.customerId, (pondCounts.get(p.customerId) ?? 0) + 1)
  }

  return (
    <PondLiveProvider key={pond.id} pondId={pond.id} name={pond.name}>
      <PondLoadedGate
        pond={pond}
        phone={phone}
        targetUser={targetUser}
        waitingUser={waitingUser}
        usersLoading={usersLoading}
        customers={customers.data ?? []}
        pondCounts={pondCounts}
        backTo={backTo}
      />
    </PondLiveProvider>
  )
}
