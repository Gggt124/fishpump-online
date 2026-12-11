// Board จ2: one customer's pond as the shop sees it. The shop's settings (dry-run guard, cooling curve)
// are here, sent through the shop path; the customer's own screens stay one link away.
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { alarmLines, auditLine, historyTime, recentHistory, type HistoryLine } from '@/domain/pondHistory'
import type { GaugeView } from '@/domain/pond'
import { signalWord } from '@/domain/settingsText'
import { num } from '@/domain/values'
import { fwOf, rememberPond } from '@/pond/usePonds'
import { usePond, type PondLive } from '@/pond/usePond'
import { PondLoading } from '@/screens/legacy/pond/PondLoading'
import { useShopPonds } from '@/shop/useShopPonds'
import { useTb } from '@/tb/context'
import { LoadError, Splash } from '@/app/theme'
import { Icon } from '@/ui/legacy/Icon'
import { BoardPanel } from './BoardPanel'
import { CoolingPanel } from './CoolingPanel'
import { None, Note } from './parts'
import { ProtectionPanel } from './ProtectionPanel'
import { ShopShell } from './ShopShell'
import { qk } from '@/app/queryKeys'

const DAY_MS = 86_400_000
const RESULT_CLASS = { ok: 'st ok', warn: 'st warn', bad: 'st bad', off: 'st off' } as const

function Kpi({ icon, tone, big, sub }: { icon: 'temp' | 'drop' | 'zap' | 'wifi' | 'wifioff'; tone: string; big: React.ReactNode; sub: string }) {
  return (
    <div className="kpi">
      <span className={`circ c48 ${tone}`}><Icon name={icon} size={26} /></span>
      <div><b>{big}</b><span>{sub}</span></div>
    </div>
  )
}

function gaugeKpi(g: GaugeView, label: string, digits: number, unit: string) {
  const range = g.rangeSet ? ` · ปกติ ${g.range[0]}–${g.range[1]}${unit}` : ''
  return {
    big: g.value === null ? <None /> : `${g.value.toFixed(digits)}${unit}`,
    sub: `${label}${range}`,
  }
}

function History({ deviceId, live }: { deviceId: string; live: PondLive }) {
  const tb = useTb()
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
  const now = Date.now()
  // a failed read still shows the alarms already open: they came from the live view, not from this query
  const lines = q.data
    ? recentHistory([...alarmLines(live.alarms, q.data.cleared), ...(q.data.audit ?? [])])
    : q.isError ? recentHistory(alarmLines(live.alarms, [])) : []
  return (
    <section className="panel" aria-label="ประวัติของบ่อนี้">
      <div className="ph2"><h2>ประวัติของบ่อนี้</h2><span className="when">7 วัน</span></div>
      {q.isError && <div className="pbody"><Note level="warn" text="อ่านประวัติไม่ได้" /></div>}
      {q.data && q.data.audit === null && <div className="pbody"><Note level="warn" text="อ่านบันทึกการสั่งงานไม่ได้" /></div>}
      {q.isPending ? (
        <p className="when pbody">กำลังโหลด…</p>
      ) : lines.length === 0 ? (
        q.isError ? null : <p className="when pbody">ยังไม่มีเหตุการณ์ใน 7 วัน</p>
      ) : (
        <div className="wx">
          <table className="tbl">
            <thead><tr><th>เวลา</th><th>เรื่อง</th><th>โดย</th><th>ผล</th></tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i}>
                  <td>{historyTime(l.ts, now)}</td>
                  <td>{l.text}</td>
                  <td>{l.by}</td>
                  <td><span className={RESULT_CLASS[l.result.level]}>{l.result.text}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function Body({ deviceId, name, deviceName, customer, phone, live }: {
  deviceId: string
  name: string
  deviceName: string
  customer: string | null
  phone: string | null
  live: PondLive
}) {
  const v = live.view
  const offline = !v.online
  const t = live.snapshot.telemetry
  const temp = gaugeKpi(v.temp, 'น้ำ', 1, '°')
  const ph = gaugeKpi(v.ph, 'pH', 1, '')
  const watts = [v.powerW.pump, v.powerW.chiller].filter((w): w is number => w !== null)
  const kw = watts.length ? `${(watts.reduce((a, b) => a + b, 0) / 1000).toFixed(2)} kW` : null
  const fw = fwOf(live.snapshot.client.tb_link?.value)
  const signal = signalWord(num(t.wifi_rssi_dbm))
  const watt = (w: number | null) => (w === null ? '–' : `${Math.round(w)}`)
  const sub = `${customer ?? 'ยังไม่มีลูกค้า'} · บอร์ด ${deviceName}`
  const call = phone && (
    <a className="btn sec sm" href={`tel:${phone.replace(/[^\d+]/g, '')}`} style={{ textDecoration: 'none' }}><Icon name="phone" size={20} />โทรหาลูกค้า</a>
  )
  return (
    <ShopShell page="ponds" title={name} sub={sub} actions={call || undefined} back={{ to: '/shop/ponds', label: 'บ่อทั้งหมด' }}>
      {v.level === 'bad' && (
        <div className="hero bad" role="alert">
          <span className="circ c56 bg-bad"><Icon name="alert" size={30} /></span>
          <div className="grow">
            <h2>{v.title}</h2>
            <p>{v.detail}</p>
            {v.dryRunLocked && <Link to={`/pond/${deviceId}/working/unlock`} className="btn red sm" style={{ textDecoration: 'none' }}>ปลดล็อกและเปิดปั๊ม</Link>}
          </div>
        </div>
      )}
      {v.level === 'off' && (
        <div className="hero off">
          <span className="circ c56 bg-off"><Icon name="wifioff" size={30} /></span>
          <div className="grow"><h2>{v.title}</h2><p>{v.detail}</p></div>
        </div>
      )}
      <div className="kpis">
        <Kpi icon="temp" tone={v.temp.level === 'warn' ? 'bg-warn' : 'bg-s2'} {...temp} />
        <Kpi icon="drop" tone={v.ph.level === 'warn' ? 'bg-warn' : 'bg-s2'} {...ph} />
        <Kpi icon="zap" tone="bg-gold" big={kw ?? <None />} sub={`ปั๊ม ${watt(v.powerW.pump)} W · Chiller ${watt(v.powerW.chiller)} W`} />
        <Kpi
          icon={offline ? 'wifioff' : 'wifi'}
          tone={offline ? 'bg-off' : 'bg-ok'}
          big={offline ? 'ติดต่อไม่ได้' : 'ออนไลน์'}
          sub={`${signal.word} · รุ่น ${fw ?? 'ยังไม่ได้ค่าจากบอร์ด'}`}
        />
      </div>
      <div className="links">
        <Link to={`/pond/${deviceId}`} className="btn ghost sm" style={{ textDecoration: 'none' }}>ดูหน้าบ่อแบบที่ลูกค้าเห็น</Link>
        <Link to="/graph" className="btn ghost sm" style={{ textDecoration: 'none' }}>กราฟ</Link>
        <Link to="/settings" className="btn ghost sm" style={{ textDecoration: 'none' }}>ตั้งค่าที่ลูกค้าแก้ได้</Link>
      </div>
      <div className="cols">
        <ProtectionPanel deviceId={deviceId} live={live} offline={offline} />
        <CoolingPanel deviceId={deviceId} live={live} offline={offline} />
        <BoardPanel deviceId={deviceId} deviceName={deviceName} live={live} />
      </div>
      <History deviceId={deviceId} live={live} />
    </ShopShell>
  )
}

function Loaded({ deviceId }: { deviceId: string }) {
  const tb = useTb()
  const shop = useShopPonds()
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const live = usePond(deviceId)
  useEffect(() => rememberPond(deviceId), [deviceId])
  const pond = shop.ponds.find((p) => p.id === deviceId)

  if (shop.error) return <ShopShell page="ponds" title="บ่อ" back={{ to: '/shop/ponds', label: 'บ่อทั้งหมด' }}><LoadError title="โหลดรายการบ่อไม่สำเร็จ" onRetry={shop.retry} /></ShopShell>
  if (shop.loading) return <ShopShell page="ponds" title="บ่อ" back={{ to: '/shop/ponds', label: 'บ่อทั้งหมด' }}><Splash /></ShopShell>
  if (!pond) {
    return (
      <ShopShell page="ponds" title="บ่อ" back={{ to: '/shop/ponds', label: 'บ่อทั้งหมด' }}>
        <p className="note" role="status">ไม่พบบ่อนี้ในบัญชี</p>
        <Link to="/shop/ponds" className="btn sec sm" style={{ textDecoration: 'none' }}>บ่อทั้งหมด</Link>
      </ShopShell>
    )
  }
  if (live.loading) {
    return <ShopShell page="ponds" title={pond.name} back={{ to: '/shop/ponds', label: 'บ่อทั้งหมด' }}><PondLoading live={live} /></ShopShell>
  }
  const phone = customers.data?.find((c) => c.id === pond.customerId)?.phone ?? null
  return <Body deviceId={deviceId} name={pond.name} deviceName={pond.deviceName} customer={pond.customerTitle} phone={phone} live={live} />
}

export function ShopPondScreen() {
  const { deviceId } = useParams()
  return deviceId ? <Loaded key={deviceId} deviceId={deviceId} /> : null
}
