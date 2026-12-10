// Boards จ1 (computer) and จ6 (phone): every pond of the shop, the ones in trouble first.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { useAlerts } from '@/alerts/useAlerts'
import { clockText } from '@/domain/format'
import { compareVersion } from '@/domain/ota'
import { countLevels, lastSeenText, levelOf, matchSearch, shopOrder } from '@/domain/overview'
import type { Level } from '@/domain/pond'
import { useShopPonds, type ShopPond } from '@/shop/useShopPonds'
import { useSession } from '@/app/session'
import { useTb } from '@/tb/context'
import { LoadError, Splash } from '@/app/theme'
import { Icon, type IconName } from '@/ui/legacy/Icon'
import { SecH } from '@/ui/legacy/SecH'
import { useWide } from '@/ui/legacy/useWide'
import { None } from './parts'
import { ShopShell } from './ShopShell'
import { qk } from '@/app/queryKeys'

const ICON: Record<Level, IconName> = { bad: 'alert', off: 'wifioff', warn: 'temp', ok: 'check' }
const KPI_ICON: Record<Level, IconName> = { bad: 'alert', off: 'wifioff', warn: 'temp', ok: 'shield' }
const CIRC: Record<Level, string> = { bad: 'bg-bad', off: 'bg-off', warn: 'bg-warn', ok: 'bg-ok' }
const COLOR: Record<Level, string> = { bad: 'var(--bad)', off: 'var(--off)', warn: 'var(--warn)', ok: 'var(--ok)' }
const UNREADABLE = 'อ่านสถานะไม่ได้'

/** not read yet: no status and no failure either */
const isLoading = (p: ShopPond) => !p.view && !p.failed

function statusWord(p: ShopPond): string {
  if (p.failed) return UNREADABLE
  if (!p.view) return 'กำลังอ่านสถานะ'
  return p.view.title
}

/** the line under a pond name on a phone */
function statusLine(p: ShopPond, now: number): string {
  if (p.failed || !p.view) return p.failed ? UNREADABLE : 'กำลังอ่านสถานะ'
  if (p.view.level === 'off') return `ติดต่อไม่ได้ ${lastSeenText(p.lastSeen, now)}`
  if (p.view.level === 'ok') return 'ปกติ'
  return p.view.level === 'bad' ? statusWord(p) : p.view.detail
}

function valueOld(p: ShopPond): boolean {
  const v = p.view
  return !!v && (v.stale || !v.online || v.linkLost)
}

function Value({ p, kind }: { p: ShopPond; kind: 'temp' | 'ph' }) {
  const g = p.view?.[kind]
  if (!g || g.value === null) return <None />
  const text = kind === 'temp' ? `${g.value.toFixed(1)}°` : g.value.toFixed(1)
  if (valueOld(p)) return <span style={{ color: 'var(--ink3)' }}>{text} ค่าเก่า</span>
  return <span style={g.level === 'warn' ? { color: 'var(--warn)', fontWeight: 600 } : undefined}>{text}</span>
}

function PondTable({ ponds, now }: { ponds: ShopPond[]; now: number }) {
  return (
    <div className="wx">
      <table className="tbl">
        <thead>
          <tr><th>บ่อ</th><th>สถานะ</th><th>น้ำ</th><th>pH</th><th>ปั๊มน้ำ</th><th>ติดต่อล่าสุด</th><th>รุ่นบอร์ด</th><th><span className="sr-only">เปิดดู</span></th></tr>
        </thead>
        <tbody>
          {ponds.map((p) => {
            const level = levelOf(p)
            const loading = isLoading(p)
            return (
              <tr key={p.id} className={level === 'bad' ? 'hl' : undefined}>
                <td><b>{p.name}</b><small>{p.customerTitle ?? 'ยังไม่มีลูกค้า'}</small></td>
                <td><span className={loading ? 'st' : `st ${level}`}><Icon name={loading ? 'loader' : ICON[level]} size={15} />{statusWord(p)}</span></td>
                <td><Value p={p} kind="temp" /></td>
                <td><Value p={p} kind="ph" /></td>
                <td style={p.view?.level === 'off' ? { color: 'var(--ink3)' } : undefined}>{p.view ? p.view.pump.state : <None />}</td>
                <td>{lastSeenText(p.lastSeen, now)}</td>
                <td>{p.fw ?? <None />}</td>
                <td>
                  <Link to={`/shop/pond/${p.id}`} className={`btn ${level === 'bad' ? 'red' : 'sec'} sm`} style={{ textDecoration: 'none' }} aria-label={`เปิดดู ${p.name}`}>เปิดดู</Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function PondRows({ ponds, now }: { ponds: ShopPond[]; now: number }) {
  return (
    <div className="list">
      {ponds.map((p) => {
        const level = levelOf(p)
        const loading = isLoading(p)
        return (
          <Link key={p.id} to={`/shop/pond/${p.id}`} className="row" style={{ color: 'inherit', textDecoration: 'none', background: level === 'bad' ? 'var(--bad-bg)' : undefined }}>
            <span className={loading ? 'circ c48 bg-s2' : `circ c48 ${CIRC[level]}`} style={loading ? { color: 'var(--ink)' } : undefined}><Icon name={loading ? 'loader' : ICON[level]} size={26} /></span>
            <span className="rt">
              <b>{p.name}{p.customerTitle ? ` · ${p.customerTitle}` : ''}</b>
              <small style={level === 'bad' || level === 'warn' ? { color: COLOR[level], fontWeight: 600 } : undefined}>{statusLine(p, now)}</small>
            </span>
            <Icon name="chevr" />
          </Link>
        )
      })}
    </div>
  )
}

function Events() {
  const a = useAlerts()
  const rows = [
    ...[...a.active].sort((x, y) => y.since - x.since).map((v) => ({
      at: v.since, text: `${v.pondName} ${v.title}`, result: v.acked ? 'รับทราบแล้ว' : 'ยังไม่แก้', color: v.acked ? undefined : 'var(--bad)',
    })),
    ...a.history.map((h) => ({ at: h.at, text: `${h.pond} ${h.title}`, result: 'ปกติ', color: 'var(--ok)' })),
  ].slice(0, 6)
  return (
    <section className="panel" aria-label="เหตุการณ์ล่าสุด">
      <div className="ph2"><h2>เหตุการณ์ล่าสุด</h2></div>
      <div className="pbody" style={{ gap: 0 }}>
        {a.error ? (
          <p className="when" role="alert">โหลดเหตุการณ์ไม่สำเร็จ</p>
        ) : rows.length === 0 ? (
          <p className="when">{a.loading ? 'กำลังโหลด…' : 'ยังไม่มีเหตุการณ์'}</p>
        ) : (
          rows.map((r, i) => (
            <div className="kv" key={i}>
              <span><b style={r.color === 'var(--bad)' ? { color: r.color } : undefined}>{clockText(r.at)}</b> · {r.text}</span>
              <b style={r.color ? { color: r.color } : undefined}>{r.result}</b>
            </div>
          ))
        )}
      </div>
    </section>
  )
}

/** boards behind the newest package, or 0 when there is no package to compare with */
function useOldBoards(ponds: ShopPond[]): number {
  const tb = useTb()
  const packages = useQuery({ queryKey: qk.fwPackages(), queryFn: () => tb.firmwarePackages() })
  const newest = packages.data?.[0]?.version
  if (!newest) return 0
  return ponds.filter((p) => p.fw !== null && compareVersion(p.fw, newest) < 0).length
}

export function OverviewScreen({ all }: { all?: boolean }) {
  const wide = useWide()
  const { role } = useSession()
  const shop = useShopPonds()
  const [q, setQ] = useState('')
  const oldBoards = useOldBoards(shop.ponds)
  const now = Date.now()
  const title = all ? 'บ่อทั้งหมด' : 'ภาพรวมทุกบ่อ'
  const page = all ? 'ponds' : 'overview'

  if (shop.error) {
    return <ShopShell page={page} title={title}><LoadError title="โหลดรายการบ่อไม่สำเร็จ" onRetry={shop.retry} /></ShopShell>
  }
  // the shell stays mounted while loading: swapping it out re-mounts its alert count and re-reads a failed list in a loop
  if (shop.loading) return <ShopShell page={page} title={title}><Splash /></ShopShell>

  const counts = countLevels(shop.ponds)
  const customers = new Set(shop.ponds.map((p) => p.customerId).filter((c) => c !== null)).size
  const base = `${shop.ponds.length} บ่อ · ลูกค้า ${customers} ราย`
  const matched = shopOrder(shop.ponds.filter((p) => matchSearch(p, q)))
  const shown = all ? matched : matched.filter((p) => levelOf(p) !== 'ok')
  const hidden = matched.length - shown.length

  const search = (
    <label className="search">
      <span className="sr-only">ค้นหาบ่อ ลูกค้า หรือชื่อบอร์ด</span>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาบ่อ ลูกค้า หรือชื่อบอร์ด" />
    </label>
  )
  const count = (level: Level) =>
    shop.settled ? counts[level] : <><span aria-hidden="true">…</span><span className="sr-only">กำลังอ่าน</span></>
  const KPIS: Array<[Level, string]> = [['bad', 'ต้องแก้ตอนนี้'], ['off', 'ติดต่อไม่ได้'], ['warn', 'ต้องดู'], ['ok', 'ปกติ']]

  const body = shop.ponds.length === 0 ? (
    <p className="note">ยังไม่มีบ่อ กดเพิ่มบ่อเพื่อผูกบอร์ดตัวแรก</p>
  ) : matched.length === 0 ? (
    <p className="note" role="status">ไม่พบบ่อที่ค้นหา</p>
  ) : null

  if (wide) {
    return (
      <ShopShell
        page={page}
        title={title}
        sub={`${base} · อัปเดตเมื่อ ${lastSeenText(shop.updatedAt, now)}`}
        actions={
          <>
            {search}
            <Link to="/shop/add" className="btn pri sm" style={{ textDecoration: 'none' }}><Icon name="plus" size={20} />เพิ่มบ่อ</Link>
          </>
        }
      >
        <div className="kpis">
          {KPIS.map(([level, label]) => (
            <div className="kpi" key={level} style={level === 'bad' && counts.bad > 0 ? { border: '1.5px solid var(--bad)' } : undefined}>
              <span className={`circ c48 ${CIRC[level]}`}><Icon name={KPI_ICON[level]} size={26} /></span>
              <div><b>{count(level)}</b><span>{label}</span></div>
            </div>
          ))}
        </div>
        <section className="panel" aria-label="บ่อที่ต้องดูก่อน">
          <div className="ph2"><h2>{all ? 'บ่อทั้งหมด' : 'บ่อที่ต้องดูก่อน'}</h2><span className="when">เรียงจากเรื่องที่อันตรายที่สุด</span></div>
          {body ?? (shown.length > 0
            ? <PondTable ponds={shown} now={now} />
            : <p className="note" style={{ margin: 16 }}>ทุกบ่อปกติ ไม่มีบ่อที่ต้องดู</p>)}
          {!all && hidden > 0 && (
            <div className="ph2" style={{ borderTop: '1px solid var(--line)', borderBottom: 0 }}>
              <span className="when" style={{ flex: 1 }}>ซ่อนบ่อที่ปกติอีก {hidden} บ่อ</span>
              <Link to="/shop/ponds" className="btn ghost sm" style={{ textDecoration: 'none' }}>ดูทุกบ่อ</Link>
            </div>
          )}
        </section>
        <Events />
      </ShopShell>
    )
  }

  return (
    <ShopShell
      page={page}
      title={title}
      sub={base}
      actions={<Link to="/shop/add" className="ibtn" aria-label="เพิ่มบ่อ" style={{ color: 'inherit' }}><Icon name="plus" size={22} /></Link>}
    >
      {all && search}
      {!all && (
        <div className="g2">
          {KPIS.map(([level, label]) => (
            <div className="card" key={level} style={{ gap: 6, border: level === 'bad' && counts.bad > 0 ? '1.5px solid var(--bad)' : undefined }}>
              <span className={`circ c40 ${CIRC[level]}`}><Icon name={KPI_ICON[level]} size={22} /></span>
              <span className="big">{count(level)}</span>
              <span className="when" style={{ color: 'var(--ink2)' }}>{label}</span>
            </div>
          ))}
        </div>
      )}
      <section className="sec" aria-label={all ? 'บ่อทั้งหมด' : 'บ่อที่ต้องดูก่อน'}>
        <SecH title={all ? 'บ่อทั้งหมด' : 'บ่อที่ต้องดูก่อน'} note="เรียงจากอันตรายที่สุด" />
        {body ?? (shown.length > 0
          ? <PondRows ponds={shown} now={now} />
          : <p className="note">ทุกบ่อปกติ ไม่มีบ่อที่ต้องดู</p>)}
        {!all && shop.ponds.length > 0 && (
          <Link to="/shop/ponds" className="btn ghost" style={{ textDecoration: 'none' }}>ดูทุกบ่อ {shop.ponds.length} บ่อ</Link>
        )}
      </section>
      {!all && (
        <section className="sec">
          <SecH title="อัปเดตบอร์ด" />
          <Link to="/shop/firmware" className="row list" style={{ color: 'inherit', textDecoration: 'none' }}>
            <span className="ri"><Icon name="download" size={22} /></span>
            <span className="rt">
              <b>{oldBoards > 0 ? `ยังเป็นรุ่นเก่า ${oldBoards} บอร์ด` : 'อัปเดตบอร์ด'}</b>
              {oldBoards > 0 && <small>ไปหน้าอัปเดตบอร์ด</small>}
            </span>
            <Icon name="chevr" />
          </Link>
          {role === 'owner' && (
            <Link to="/shop/settings" className="row list" style={{ color: 'inherit', textDecoration: 'none' }}>
              <span className="ri"><Icon name="gear" size={22} /></span>
              <span className="rt"><b>ตั้งค่าร้าน</b></span>
              <Icon name="chevr" />
            </Link>
          )}
        </section>
      )}
    </ShopShell>
  )
}
