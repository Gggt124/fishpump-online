// Board จ5: send an uploaded firmware package to chosen boards and follow each board's update.
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { levelOf } from '@/domain/overview'
import { compareVersion, otaRow, type OtaRow } from '@/domain/ota'
import { useShopPonds, type ShopPond } from '@/shop/useShopPonds'
import { useSession } from '@/app/session'
import type { DeviceFirmware } from '@/tb/client'
import { useTb } from '@/tb/context'
import { LoadError, Splash } from '@/app/theme'
import { Button } from '@/ui/legacy/Button'
import { Icon, type IconName } from '@/ui/legacy/Icon'
import { useWide } from '@/ui/legacy/useWide'
import { CancelSheet, SendSheet, type Target } from './FirmwareSheets'
import { None, Note } from './parts'
import { ShopShell } from './ShopShell'
import { qk, qkRoot } from '@/app/queryKeys'

const POLL_MS = 10_000
const LEVEL_ICON: Record<OtaRow['level'], IconName> = { ok: 'check', warn: 'clock', bad: 'alert', off: 'wifioff' }

interface Item {
  pond: ShopPond
  /** version the board was offered; null = no job */
  target: string | null
  /** newest reading: the board's own telemetry, else what it said when it connected */
  running: string | null
  /** null while it is not known yet */
  row: OtaRow | 'loading' | 'unreadable'
  unfinished: boolean
}

function Status({ item }: { item: Item }) {
  const { row } = item
  if (row === 'loading') return <span className="st"><Icon name="loader" size={15} />กำลังอ่านสถานะ</span>
  if (row === 'unreadable') return <span className="st off"><Icon name="wifioff" size={15} />อ่านสถานะอัปเดตไม่ได้</span>
  return <span className={`st ${row.level}`}><Icon name={LEVEL_ICON[row.level]} size={15} />{row.text}</span>
}

const noteOf = (item: Item) => (typeof item.row === 'string' ? '' : item.row.note)
const Running = ({ item }: { item: Item }) => (item.running ? <>{item.running}</> : <None />)

export function FirmwareScreen() {
  const tb = useTb()
  const wide = useWide()
  const qc = useQueryClient()
  const { user } = useSession()
  const shop = useShopPonds()
  const packages = useQuery({ queryKey: qk.fwPackages(), queryFn: () => tb.firmwarePackages() })
  const devices = useQuery({ queryKey: qk.shopDevices(user?.id), queryFn: () => tb.listShopDevices(), enabled: !!user })
  const [chosen, setChosen] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  /** the boards the open send sheet is about: fixed when it opens */
  const [sending, setSending] = useState<Target[] | null>(null)
  /** when this browser last sent each board; a report older than that belongs to an earlier job */
  const [sentAt, setSentAt] = useState<Record<string, number>>({})
  const [cancelling, setCancelling] = useState<Target | null>(null)

  const pkgs = packages.data ?? []
  const targetOf = (id: string): string | null => {
    const fid = devices.data?.find((d) => d.id === id)?.firmwareId ?? null
    return fid === null ? null : (pkgs.find((p) => p.id === fid)?.version ?? 'รุ่นที่ไม่รู้จัก')
  }
  const unfinished = (target: string | null, running: string | null) => target !== null && (running === null || compareVersion(running, target) !== 0)

  const fwQueries = useQueries({
    queries: shop.ponds.map((p) => ({
      queryKey: qk.deviceFw(p.id),
      queryFn: () => tb.deviceFirmware(p.id),
      // only boards that are working on an update, or were offered one they do not run yet
      refetchInterval: (q: { state: { data: DeviceFirmware | undefined } }) =>
        unfinished(targetOf(p.id), q.state.data?.running ?? p.fw) ? POLL_MS : false,
    })),
  })

  if (packages.isError || devices.isError || shop.error) {
    return (
      <ShopShell page="firmware" title="อัปเดตบอร์ด">
        <LoadError title="โหลดข้อมูลอัปเดตบอร์ดไม่สำเร็จ" onRetry={() => { void packages.refetch(); void devices.refetch(); shop.retry() }} />
      </ShopShell>
    )
  }
  if (packages.isPending || devices.isPending || shop.loading) return <ShopShell page="firmware" title="อัปเดตบอร์ด"><Splash /></ShopShell>

  const newest = pkgs[0] ?? null
  const choice = pkgs.find((p) => p.id === chosen) ?? newest

  const items: Item[] = shop.ponds.map((pond, i) => {
    const q = fwQueries[i]
    const fw = q?.data
    const target = targetOf(pond.id)
    const running = fw?.running ?? pond.fw
    const loadingPond = !pond.view && !pond.failed
    const mark = sentAt[pond.id]
    const old = fw && mark !== undefined && fw.stateTs !== null && fw.stateTs < mark
    const seen = fw && old ? { ...fw, state: null, error: null } : fw
    const row: Item['row'] = loadingPond || (!fw && q?.isPending !== false && !q?.isError)
      ? 'loading'
      : !seen ? 'unreadable' : otaRow(target, seen, levelOf(pond) !== 'off')
    return { pond, target, running, row, unfinished: unfinished(target, running) }
  })

  const atChoice = (it: Item) => !!choice && it.running !== null && compareVersion(it.running, choice.version) === 0
  const canPick = (it: Item) => !!choice && !atChoice(it) && it.row !== 'loading'
  const eligible = items.filter(canPick)
  // the firmware takes an older image too: a board already newer is picked only by hand, never by select all
  const newer = (it: Item) => !!choice && it.running !== null && compareVersion(it.running, choice.version) > 0
  const bulk = eligible.filter((it) => !newer(it))
  const sel = items.filter((it) => picked.has(it.pond.id) && canPick(it))
  const latest = newest ? items.filter((it) => it.running !== null && compareVersion(it.running, newest.version) === 0).length : 0
  const older = newest ? items.filter((it) => it.running !== null && compareVersion(it.running, newest.version) < 0).length : 0

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s)
      if (!n.delete(id)) n.add(id)
      return n
    })
  const allPicked = bulk.length > 0 && bulk.every((it) => picked.has(it.pond.id))
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(bulk.map((it) => it.pond.id)))
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: qkRoot('shop-devices') })
    void qc.invalidateQueries({ queryKey: qkRoot('device-fw') })
  }
  const asTarget = (it: Item): Target => ({ id: it.pond.id, name: it.pond.name, running: it.running })

  const check = (it: Item) => (
    <label className="chk sq">
      <input type="checkbox" checked={picked.has(it.pond.id) && canPick(it)} disabled={!canPick(it)} onChange={() => toggle(it.pond.id)} aria-label={`เลือก ${it.pond.name}`} />
    </label>
  )
  const cancel = (it: Item) =>
    it.unfinished && (
      <Button variant="secondary" small onClick={() => setCancelling(asTarget(it))} aria-label={`ยกเลิกงานอัปเดต ${it.pond.name}`}>ยกเลิก</Button>
    )

  const bar = (
    <div className="fwbar">
      {choice ? (
        <label className="fld">
          <span className="lb">รุ่นที่จะส่ง</span>
          <select value={choice.id} onChange={(e) => setChosen(e.target.value)}>
            {pkgs.map((p) => <option key={p.id} value={p.id}>{p.version}</option>)}
          </select>
        </label>
      ) : (
        <Note text="ยังไม่มีรุ่นให้ส่ง อัปโหลดด้วย tb_ota.py ก่อน" />
      )}
      <label className="chk">
        <input type="checkbox" checked={allPicked} disabled={bulk.length === 0} onChange={toggleAll} />
        <span>เลือกทุกบอร์ดที่ยังไม่ใช่รุ่นนี้</span>
      </label>
      <Button variant="primary" small disabled={sel.length === 0} onClick={() => setSending(sel.map(asTarget))}>อัปเดตบอร์ดที่เลือก</Button>
    </div>
  )

  const table = wide ? (
    <div className="wx">
      <table className="tbl fw">
        <thead>
          <tr><th><span className="sr-only">เลือก</span></th><th>บ่อ</th><th>รุ่นตอนนี้</th><th>เป็นรุ่น</th><th>สถานะ</th><th>หมายเหตุ</th><th><span className="sr-only">ยกเลิก</span></th></tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.pond.id}>
              <td>{check(it)}</td>
              <td><b>{it.pond.name}</b><small>{it.pond.customerTitle ?? 'ยังไม่มีลูกค้า'}</small></td>
              <td><Running item={it} /></td>
              <td>{it.target ?? '-'}</td>
              <td><Status item={it} /></td>
              <td className="when">{noteOf(it)}</td>
              <td>{cancel(it)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="list">
      {items.map((it) => (
        <div className="row fw" key={it.pond.id}>
          {check(it)}
          <span className="rt">
            <b>{it.pond.name}</b>
            <small>{it.pond.customerTitle ?? 'ยังไม่มีลูกค้า'}</small>
            <span className="meta"><Status item={it} /></span>
            <span className="when">รุ่นตอนนี้ <Running item={it} />{it.target ? ` · เป็นรุ่น ${it.target}` : ''}</span>
            {noteOf(it) && <span className="when">{noteOf(it)}</span>}
            {cancel(it)}
          </span>
        </div>
      ))}
    </div>
  )

  return (
    <ShopShell page="firmware" title="อัปเดตบอร์ด" sub="ส่งรุ่นใหม่ไปที่บอร์ดผ่านอินเทอร์เน็ต ลูกค้าไม่ต้องทำอะไร">
      {newest && (
        <div className="kpis">
          <div className="kpi"><span className="circ c48 bg-ok"><Icon name="ccheck" size={26} /></span><div><b>{latest}</b><span>ใช้รุ่น {newest.version} แล้ว</span></div></div>
          <div className="kpi"><span className="circ c48 bg-warn"><Icon name="download" size={26} /></span><div><b>{older}</b><span>ยังเป็นรุ่นเก่า</span></div></div>
        </div>
      )}
      <Note icon="shield" text="บอร์ดเช็กไฟล์ก่อนติดตั้งทุกครั้ง ถ้ารุ่นใหม่ต่อเซิร์ฟเวอร์ไม่ได้ภายใน 5 นาที บอร์ดกลับไปใช้รุ่นเดิมเอง แนะนำลองกับบ่อของร้านเองก่อน แล้วค่อยอัปเดตบ่อลูกค้า" />
      <section className="panel" aria-label="บอร์ดทั้งหมด">
        <div className="ph2"><h2>บอร์ดทั้งหมด</h2></div>
        {bar}
        {items.length === 0 ? <p className="note" role="status">ยังไม่มีบ่อ</p> : table}
      </section>
      {sending && choice && (
        <SendSheet
          version={choice.version}
          packageId={choice.id}
          boards={sending}
          onSent={(id, at) => setSentAt((m) => ({ ...m, [id]: at }))}
          onChanged={refresh}
          onClose={(sent) => {
            setSending(null)
            setPicked((s) => new Set([...s].filter((id) => !sent.includes(id))))
          }}
        />
      )}
      {cancelling && <CancelSheet board={cancelling} onChanged={refresh} onClose={() => setCancelling(null)} />}
    </ShopShell>
  )
}
