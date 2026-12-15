import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk, qkRoot } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { useOnline } from '@/app/useOnline'
import { levelOf } from '@/domain/overview'
import { compareVersion, otaRow, type OtaRow } from '@/domain/ota'
import { useShopPonds, type ShopPond } from '@/shop/useShopPonds'
import type { DeviceFirmware } from '@/tb/client'
import { useTb } from '@/tb/context'
import { StatusChip, type BadgeLevel } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Checkbox } from '@/ui/Checkbox'
import { Empty } from '@/ui/Feedback'
import type { IconName } from '@/ui/Icon'
import { List, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { SaveBar } from '@/ui/SaveBar'
import { StatusWord } from '@/ui/StatusWord'
import { CancelDialog, SendDialog, type Target } from './FirmwareSheets'

const POLL_MS = 5_000
const LEVEL_ICON: Record<OtaRow['level'], IconName> = { ok: 'ok', warn: 'clock', bad: 'bad', off: 'cloudx' }
const CHIP_LEVEL: Record<OtaRow['level'], BadgeLevel> = { ok: 'ok', warn: 'warn', bad: 'bad', off: 'off' }

interface Item {
  pond: ShopPond
  target: string | null
  running: string | null
  row: OtaRow | 'loading' | 'unreadable'
  unfinished: boolean
  online: boolean
}

function StatusCell({ item }: { item: Item }) {
  const { row } = item
  if (row === 'loading') return <StatusWord level="off" icon="clock">กำลังอ่านสถานะ</StatusWord>
  if (row === 'unreadable') return <StatusWord level="off" icon="cloudx">อ่านสถานะอัปเดตไม่ได้</StatusWord>
  return (
    <StatusChip level={CHIP_LEVEL[row.level]} icon={LEVEL_ICON[row.level]}>
      {row.text}
    </StatusChip>
  )
}

const noteOf = (item: Item) => (typeof item.row === 'string' ? '' : item.row.note)

/** `/shop/settings/firmware` (and `/shop/firmware`): multi-board OTA updater with 5s polling. */
export function FirmwareScreen() {
  const tb = useTb()
  const qc = useQueryClient()
  const layout = useLayout()
  const phone = layout === 'phone'
  const online = useOnline()
  const { user } = useSession()
  const selectId = useId()

  const shop = useShopPonds()
  const packages = useQuery({ queryKey: qk.fwPackages(), queryFn: () => tb.firmwarePackages() })
  const devices = useQuery({ queryKey: qk.shopDevices(user?.id), queryFn: () => tb.listShopDevices(), enabled: !!user })

  const [chosen, setChosen] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [sending, setSending] = useState<Target[] | null>(null)
  const [sentAt, setSentAt] = useState<Record<string, number>>({})
  const [cancelling, setCancelling] = useState<Target | null>(null)

  const pkgs = packages.data ?? []
  const targetOf = (id: string): string | null => {
    const fid = devices.data?.find((d) => d.id === id)?.firmwareId ?? null
    return fid === null ? null : (pkgs.find((p) => p.id === fid)?.version ?? 'รุ่นที่ไม่รู้จัก')
  }
  const unfinished = (target: string | null, running: string | null) =>
    target !== null && (running === null || compareVersion(running, target) !== 0)

  const fwQueries = useQueries({
    queries: shop.ponds.map((p) => ({
      queryKey: qk.deviceFw(p.id),
      queryFn: () => tb.deviceFirmware(p.id),
      refetchInterval: (q: { state: { data: DeviceFirmware | undefined } }) =>
        unfinished(targetOf(p.id), q.state.data?.running ?? p.fw) ? POLL_MS : false,
    })),
  })

  const hasError = packages.isError || devices.isError || shop.error
  const isLoading = packages.isPending || devices.isPending || shop.loading
  const frameState: FrameState = hasError
    ? 'loadError'
    : isLoading
      ? 'loading'
      : !online
        ? 'phoneOffline'
        : 'ready'

  const retryAll = () => {
    void packages.refetch()
    void devices.refetch()
    shop.retry()
  }

  const newest = pkgs[0] ?? null
  const choice = pkgs.find((p) => p.id === chosen) ?? newest

  const items: Item[] = shop.ponds.map((pond, i) => {
    const q = fwQueries[i]
    const fw = q?.data
    const target = targetOf(pond.id)
    const running = fw?.running ?? pond.fw
    const pondOnline = levelOf(pond) !== 'off'
    const loadingPond = !pond.view && !pond.failed
    const mark = sentAt[pond.id]
    const old = fw && mark !== undefined && fw.stateTs !== null && fw.stateTs < mark
    const seen = fw && old ? { ...fw, state: null, error: null } : fw
    const row: Item['row'] =
      loadingPond || (!fw && q?.isPending !== false && !q?.isError)
        ? 'loading'
        : !seen
          ? 'unreadable'
          : otaRow(target, seen, pondOnline)
    return { pond, target, running, row, unfinished: unfinished(target, running), online: pondOnline }
  })

  const atChoice = (it: Item) => !!choice && it.running !== null && compareVersion(it.running, choice.version) === 0
  const canPick = (it: Item) => !!choice && it.online && !atChoice(it) && it.row !== 'loading'
  const eligible = items.filter(canPick)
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

  const actionButton = (
    <Button
      variant="primary"
      disabled={sel.length === 0 || !choice}
      onClick={() => setSending(sel.map(asTarget))}
    >
      {sel.length > 0 ? `อัปเดต ${sel.length} บอร์ดที่เลือก` : 'เลือกบอร์ดที่จะอัปเดต'}
    </Button>
  )

  return (
    <DetailFrame
      title="อัปเดตบอร์ด"
      subtitle="ส่งรุ่นใหม่ไปที่บอร์ดผ่านอินเทอร์เน็ต ลูกค้าไม่ต้องทำอะไร"
      backTo="/shop/settings"
      state={frameState}
      onRetry={retryAll}
    >
      <div className="shop-stack">
        {newest && (
          <div className="shop-fw-kpis">
            <div className="shop-kpi-box">
              <span className="shop-kpi-lbl">{`ใช้รุ่น ${newest.version} แล้ว`}</span>
              <span className="shop-kpi-val num">{`${latest} บ่อ`}</span>
            </div>
            <div className="shop-kpi-box">
              <span className="shop-kpi-lbl">ยังเป็นรุ่นเก่า</span>
              <span className={older > 0 ? 'shop-kpi-val warn num' : 'shop-kpi-val num'}>{`${older} บ่อ`}</span>
            </div>
          </div>
        )}

        <Note level="info">
          บอร์ดที่ไม่ตอบอัปเดตไม่ได้ · บอร์ดที่ติดตั้งอยู่จะติดตั้งต่อจนเสร็จแม้กดยกเลิก · ถ้ารุ่นใหม่ต่อเซิร์ฟเวอร์ไม่ได้ภายใน 5 นาที บอร์ดกลับไปใช้รุ่นเดิมเอง
        </Note>

        <div className="shop-fw-controls">
          {choice ? (
            <div className="fld">
              <label className="flb" htmlFor={selectId}>
                รุ่นที่จะส่ง
              </label>
              <div className="inp">
                <select
                  id={selectId}
                  className="shop-select"
                  value={choice.id}
                  onChange={(e) => {
                    setChosen(e.target.value)
                    setPicked(new Set())
                  }}
                >
                  {pkgs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.version}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <Note level="info">ยังไม่มีรุ่นให้ส่ง อัปโหลดด้วย tb_ota.py ก่อน</Note>
          )}

          <div className="shop-fw-all">
            <Checkbox
              label="เลือกทุกบ่อที่ยังเก่า"
              checked={allPicked}
              disabled={bulk.length === 0}
              onChange={toggleAll}
            />
          </div>
        </div>

        <section className="shop-stack" aria-label="บอร์ดทั้งหมด">
          <SectionHeader title={`บอร์ดทั้งหมด · ${items.length}`} />
          {items.length === 0 ? (
            <Empty icon="fw" tone="idle" title="ยังไม่มีบ่อ" detail="เพิ่มบ่อเพื่อเริ่มจัดการรุ่นบอร์ด" />
          ) : (
            <List>
              {items.map((it) => {
                const note = noteOf(it)
                const checked = picked.has(it.pond.id) && canPick(it)
                return (
                  <div key={it.pond.id} className="row shop-fw-row">
                    <div className="shop-fw-pick">
                      <Checkbox
                        label={it.pond.name}
                        checked={checked}
                        disabled={!canPick(it)}
                        onChange={() => toggle(it.pond.id)}
                      />
                    </div>
                    <div className="rtx">
                      <span className="rd">{it.pond.customerTitle ?? 'ยังไม่มีลูกค้า'}</span>
                      <span className="rd num">
                        {`รุ่นตอนนี้ ${it.running ?? '–'}${it.target ? ` · เป็นรุ่น ${it.target}` : ''}`}
                      </span>
                      {note && <span className="rd">{note}</span>}
                    </div>
                    <div className="shop-fw-right">
                      <StatusCell item={it} />
                      {it.unfinished && (
                        <Button
                          variant="secondary"
                          size="sm"
                          full={false}
                          aria-label={`ยกเลิกงานอัปเดต ${it.pond.name}`}
                          onClick={() => setCancelling(asTarget(it))}
                        >
                          ยกเลิก
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </List>
          )}
        </section>

        {phone ? (
          <SaveBar>{actionButton}</SaveBar>
        ) : (
          <div className="shop-fw-foot">{actionButton}</div>
        )}
      </div>

      {sending && choice && (
        <SendDialog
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

      {cancelling && (
        <CancelDialog board={cancelling} onChanged={refresh} onClose={() => setCancelling(null)} />
      )}
    </DetailFrame>
  )
}
