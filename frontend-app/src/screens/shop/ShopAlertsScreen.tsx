import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAlerts } from '@/alerts/useAlerts'
import { PageFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { useShopBellPopover } from '@/app/shells/shopChrome'
import { useOnline } from '@/app/useOnline'
import type { AlertView } from '@/domain/alerts'
import { clockText } from '@/domain/format'
import { useTelegramLinkPoll, useTelegramStatus } from '@/notify/useNotify'
import { useNotifyPrefs } from '@/notify/useNotify'
import { useNotifyWrite } from '@/notify/useNotifyWrite'
import { useShopPonds } from '@/shop/useShopPonds'
import { useTb } from '@/tb/context'
import { pondName } from '@/tb/queries'
import { AlertStrip } from '@/ui/AlertStrip'
import { StatusChip, type BadgeLevel } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { DataTable, type DataTableColumn } from '@/ui/DataTable'
import { Dialog } from '@/ui/Dialog'
import { Drawer } from '@/ui/Drawer'
import { Empty, Skeleton, Spinner } from '@/ui/Feedback'
import { FilterChip } from '@/ui/FilterChip'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { Inspector } from '@/ui/Inspector'
import { List, ListRow, OptionRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/Sheet'
import { StatusHero } from '@/ui/StatusHero'
import { Switch } from '@/ui/Switch'
import { Tabs } from '@/ui/Tabs'
import { ShopAlertDetailPanel, type ShopDeviceCustomer } from './ShopAlertDetailPanel'

type ShopAlertsTab = 'feed' | 'channels'
type SevFilter = 'bad' | 'warn' | 'info' | null

const SEV_LABEL: Record<Exclude<SevFilter, null>, string> = {
  bad: 'อันตราย',
  warn: 'เตือน',
  info: 'ข้อมูล',
}

const LEVEL_ICON: Record<AlertView['level'], IconName> = { bad: 'bad', warn: 'warn', info: 'info' }
const LEVEL_TONE: Record<AlertView['level'], Tone> = { bad: 'bad', warn: 'warn', info: 'blue' }

type FeedRow = {
  key: string
  alarmId: string
  active: boolean
  unread: boolean
  title: string
  sub: string
  when: string
  chipLevel: BadgeLevel
  chipText: string
}

/** Shop Alerts screen (`/shop/alerts`, `/shop/alerts/:alarmId`, and `?tab=channels`). */
export function ShopAlertsScreen() {
  const layout = useLayout()
  const phone = layout === 'phone'
  const navigate = useNavigate()
  const { alarmId: paramId } = useParams()
  const [searchParams] = useSearchParams()
  const online = useOnline()
  const tb = useTb()
  const { user } = useSession()
  const { bell, popover } = useShopBellPopover()

  const a = useAlerts()
  const shop = useShopPonds()
  const customers = useQuery({
    queryKey: qk.customers(),
    queryFn: () => tb.listCustomers(),
    enabled: !!user,
  })

  const customerById = new Map((customers.data ?? []).map((c) => [c.id, c]))
  const customerByDevice: Record<string, ShopDeviceCustomer> = {}
  for (const p of shop.ponds) {
    const c = p.customerId ? customerById.get(p.customerId) : undefined
    customerByDevice[p.id] = {
      title: c?.title ?? p.customerTitle ?? null,
      phone: c?.phone ?? null,
    }
  }

  const tab: ShopAlertsTab = !paramId && searchParams.get('tab') === 'channels' ? 'channels' : 'feed'

  if (phone && paramId) {
    return <ShopAlertDetailPanel alarmId={paramId} customerByDevice={customerByDevice} />
  }

  const unackedShopCount = a.active.filter((v) => v.shopAck === null).length
  const frameState: FrameState =
    tab === 'feed'
      ? a.error
        ? 'loadError'
        : a.loading
          ? 'loading'
          : !online
            ? 'phoneOffline'
            : 'ready'
      : !online
        ? 'phoneOffline'
        : 'ready'

  return (
    <PageFrame
      title="แจ้งเตือน"
      description={phone ? undefined : 'ช่างทุกคนได้เรื่องของทุกบ่อ · ใครกดรับทราบก่อน คนอื่นเห็นว่ามีคนรับแล้ว'}
      state={frameState}
      onRetry={a.refetch}
      bell={bell}
    >
      {popover}
      <div className="al-stack">
        <Tabs
          label="หมวดแจ้งเตือน"
          value={tab}
          onChange={(next) => navigate(next === 'channels' ? '/shop/alerts?tab=channels' : '/shop/alerts')}
          tabs={[
            { value: 'feed', text: 'เรื่องแจ้ง', count: unackedShopCount > 0 ? unackedShopCount : undefined },
            { value: 'channels', text: 'ตั้งค่าแจ้งของฉัน' },
          ]}
        />
        {tab === 'feed' ? (
          <ShopAlertsFeed
            a={a}
            selectedId={paramId ?? null}
            customerByDevice={customerByDevice}
          />
        ) : (
          <ShopChannelsTab />
        )}
      </div>
    </PageFrame>
  )
}

function ShopAlertsFeed({
  a,
  selectedId,
  customerByDevice,
}: {
  a: ReturnType<typeof useAlerts>
  selectedId: string | null
  customerByDevice: Record<string, ShopDeviceCustomer>
}) {
  const layout = useLayout()
  const phone = layout === 'phone'
  const desk = layout === 'desk'
  const navigate = useNavigate()

  const [pondId, setPondId] = useState<string | null>(null)
  const [sev, setSev] = useState<SevFilter>(null)
  const [pondSheet, setPondSheet] = useState(false)
  const [sevSheet, setSevSheet] = useState(false)
  const [deskDismissed, setDeskDismissed] = useState(false)

  const filteredActive = a.active.filter((v) => (!pondId || v.deviceId === pondId) && (!sev || v.level === sev))
  const unackedShop = filteredActive.filter((v) => v.shopAck === null)
  const ackedShop = filteredActive.filter((v) => v.shopAck !== null)
  const filteredCleared = a.clearedItems.filter((c) => (!pondId || c.deviceId === pondId) && (!sev || c.level === sev))

  const clearFilters = () => {
    setPondId(null)
    setSev(null)
  }
  const isFiltered = pondId !== null || sev !== null
  const pondLabel = pondId ? pondName(a.ponds.find((p) => p.id === pondId) ?? { id: pondId, name: pondId, label: null }) : 'ทุกบ่อ'
  const sevLabel = sev ? SEV_LABEL[sev] : 'ทุกระดับ'

  const subWithCustomer = (deviceId: string, baseSub: string): string => {
    const cust = customerByDevice[deviceId]?.title
    return cust ? `${cust} · ${baseSub}` : baseSub
  }

  const filterBar = (
    <div className="chips">
      <FilterChip label="บ่อ" text={pondLabel} selected={pondId !== null} onClick={() => setPondSheet(true)} />
      <FilterChip label="ระดับ" text={sevLabel} selected={sev !== null} onClick={() => setSevSheet(true)} />
      {isFiltered && (
        <Button variant="link" size="sm" onClick={clearFilters}>
          ล้างตัวกรอง
        </Button>
      )}
    </div>
  )

  const sheets = (
    <>
      <Sheet open={pondSheet} onClose={() => setPondSheet(false)} title="ดูบ่อไหน">
        <div role="radiogroup" aria-label="ดูบ่อไหน" className="al-stack">
          <OptionRow
            icon="pond"
            tone="blue"
            title="ทุกบ่อ"
            selected={pondId === null}
            onSelect={() => {
              setPondId(null)
              setPondSheet(false)
            }}
          />
          {a.ponds.map((p) => {
            const lvl = p.view?.level ?? 'off'
            const tone: Tone = lvl === 'bad' ? 'bad' : lvl === 'warn' ? 'warn' : lvl === 'off' ? 'off' : 'guard'
            return (
              <OptionRow
                key={p.id}
                icon="pond"
                tone={tone}
                title={pondName(p)}
                detail={customerByDevice[p.id]?.title ?? undefined}
                selected={pondId === p.id}
                onSelect={() => {
                  setPondId(p.id)
                  setPondSheet(false)
                }}
              />
            )
          })}
        </div>
      </Sheet>
      <Sheet open={sevSheet} onClose={() => setSevSheet(false)} title="ดูระดับไหน">
        <div role="radiogroup" aria-label="ดูระดับไหน" className="al-stack">
          <OptionRow
            title="ทุกระดับ"
            selected={sev === null}
            onSelect={() => {
              setSev(null)
              setSevSheet(false)
            }}
          />
          <OptionRow
            icon="bad"
            tone="bad"
            title="อันตราย"
            selected={sev === 'bad'}
            onSelect={() => {
              setSev('bad')
              setSevSheet(false)
            }}
          />
          <OptionRow
            icon="warn"
            tone="warn"
            title="เตือน"
            selected={sev === 'warn'}
            onSelect={() => {
              setSev('warn')
              setSevSheet(false)
            }}
          />
          <OptionRow
            icon="info"
            tone="blue"
            title="ข้อมูล"
            selected={sev === 'info'}
            onSelect={() => {
              setSev('info')
              setSevSheet(false)
            }}
          />
        </div>
      </Sheet>
    </>
  )

  const historyErrorBlock = a.historyError && (
    <div className="al-stack">
      <Note level="bad">โหลดประวัติไม่สำเร็จ</Note>
      <div>
        <Button variant="secondary" size="sm" onClick={a.refetchHistory}>
          ลองอีกครั้ง
        </Button>
      </div>
    </div>
  )

  const footerNote = <p className="al-cap">ทุกบ่อของร้านในรายการเดียว · เก็บย้อนหลัง 90 วัน</p>

  if (phone) {
    const nothingAtAll = a.active.length === 0 && a.history.length === 0 && !a.historyError
    const filterEmpty = isFiltered && unackedShop.length === 0 && ackedShop.length === 0 && filteredCleared.length === 0

    return (
      <div className="al-stack">
        {(a.active.length > 0 || a.history.length > 0) && filterBar}
        {nothingAtAll ? (
          <Empty
            icon="ok"
            tone="guard"
            title="ไม่มีเรื่องค้าง"
            detail="ถ้ามีเรื่องใหม่ แอปจะส่งเข้า Telegram ของคุณทันที"
          />
        ) : filterEmpty ? (
          <Empty
            icon="tune"
            tone="idle"
            title="ไม่มีเรื่องตามตัวกรองนี้"
            action={{ label: 'ล้างตัวกรอง', onClick: clearFilters }}
          />
        ) : (
          <>
            {a.active.length === 0 && (
              <Empty
                icon="ok"
                tone="guard"
                title="ไม่มีเรื่องค้าง"
                detail="ถ้ามีเรื่องใหม่ แอปจะส่งเข้า Telegram ของคุณทันที"
              />
            )}
            {unackedShop.length > 0 && (
              <section className="al-sec" aria-label={`ยังไม่มีใครรับทราบ · ${unackedShop.length}`}>
                <SectionHeader title={`ยังไม่มีใครรับทราบ · ${unackedShop.length}`} />
                <List>
                  {unackedShop.map((v) => (
                    <ListRow
                      key={v.id}
                      icon={LEVEL_ICON[v.level]}
                      tone={LEVEL_TONE[v.level]}
                      unread
                      title={v.title}
                      detail={subWithCustomer(v.deviceId, v.sub)}
                      trailing="chevron"
                      onClick={() => navigate(`/shop/alerts/${v.id}`)}
                    />
                  ))}
                </List>
              </section>
            )}
            {(ackedShop.length > 0 || filteredCleared.length > 0 || a.historyError) && (
              <section className="al-sec" aria-label="รับทราบแล้ว">
                <SectionHeader title="รับทราบแล้ว" note="เก็บเรื่องย้อนหลัง 90 วัน" />
                {historyErrorBlock}
                {(ackedShop.length > 0 || filteredCleared.length > 0) && (
                  <List>
                    {ackedShop.map((v) => (
                      <ListRow
                        key={v.id}
                        icon="ok"
                        tone="guard"
                        lit={false}
                        unread={false}
                        title={v.title}
                        detail={
                          v.shopAck
                            ? `${subWithCustomer(v.deviceId, v.sub)} · รับทราบโดย ${v.shopAck.name}`
                            : subWithCustomer(v.deviceId, v.sub)
                        }
                        trailing="chevron"
                        onClick={() => navigate(`/shop/alerts/${v.id}`)}
                      />
                    ))}
                    {filteredCleared.map((c) => (
                      <ListRow
                        key={`clr:${c.id}`}
                        icon="ok"
                        tone="guard"
                        lit={false}
                        unread={false}
                        title={c.row.title}
                        detail={`${subWithCustomer(c.deviceId, c.row.sub)} · ${c.row.when}`}
                        trailing="chevron"
                        onClick={() => navigate(`/shop/alerts/${c.id}`)}
                      />
                    ))}
                  </List>
                )}
                {a.hasMore && (
                  <div className="al-foot">
                    <Button variant="secondary" size="sm" onClick={a.showMore}>
                      โหลดเพิ่ม
                    </Button>
                  </div>
                )}
              </section>
            )}
            {footerNote}
          </>
        )}
        {sheets}
      </div>
    )
  }

  // Narrow & Desktop DataTable + Inspector / Drawer layout
  const toFeedRow = (v: AlertView, kind: 'unacked' | 'ack'): FeedRow => ({
    key: v.id,
    alarmId: v.id,
    active: true,
    unread: kind === 'unacked',
    title: v.title,
    sub: kind === 'ack' && v.shopAck
      ? `${subWithCustomer(v.deviceId, v.sub)} · รับทราบโดย ${v.shopAck.name}`
      : subWithCustomer(v.deviceId, v.sub),
    when: clockText(v.since),
    chipLevel: kind === 'ack' ? 'ok' : v.level === 'bad' ? 'bad' : v.level === 'warn' ? 'warn' : 'blue',
    chipText: kind === 'ack' ? 'ร้านรับทราบแล้ว' : SEV_LABEL[v.level],
  })

  const tableRows: FeedRow[] = [
    ...unackedShop.map((v) => toFeedRow(v, 'unacked')),
    ...ackedShop.map((v) => toFeedRow(v, 'ack')),
    ...filteredCleared.map((c) => ({
      key: `clr:${c.id}`,
      alarmId: c.id,
      active: false,
      unread: false,
      title: c.row.title,
      sub: subWithCustomer(
        c.deviceId,
        c.row.pond && !c.row.sub.includes(c.row.pond) ? [c.row.pond, c.row.sub].filter(Boolean).join(' · ') : c.row.sub,
      ),
      when: c.row.when,
      chipLevel: 'ok' as const,
      chipText: 'ปกติแล้ว',
    })),
  ]

  const groups = [
    ...(unackedShop.length > 0
      ? [{ title: `ยังไม่มีใครรับทราบ · ${unackedShop.length}`, keys: unackedShop.map((v) => v.id) }]
      : []),
    ...(ackedShop.length > 0 || filteredCleared.length > 0
      ? [
          {
            title: 'รับทราบแล้ว',
            note: 'เก็บเรื่องย้อนหลัง 90 วัน',
            keys: [...ackedShop.map((v) => v.id), ...filteredCleared.map((c) => `clr:${c.id}`)],
          },
        ]
      : []),
  ]

  const columns: DataTableColumn<FeedRow>[] = [
    {
      key: 'title',
      header: 'เรื่อง · บ่อ · ตอนนี้',
      width: 'minmax(0,1fr)',
      render: (r) => (
        <span className="al-tcell">
          {r.unread && <span className="dot" aria-label="ยังไม่มีใครรับทราบ" />}
          <span className="al-tcell-txt">
            <b>{r.title}</b>
            <small>{r.sub}</small>
          </span>
        </span>
      ),
    },
    { key: 'level', header: 'ระดับ', width: '9.5rem', render: (r) => <StatusChip level={r.chipLevel}>{r.chipText}</StatusChip> },
    { key: 'when', header: 'เวลา', width: '6rem', align: 'end', render: (r) => <span className="num">{r.when}</span> },
  ]

  const effectiveId = selectedId ?? (desk && !deskDismissed ? tableRows.find((r) => r.active)?.alarmId ?? null : null)
  const selectedView = effectiveId ? a.active.find((v) => v.id === effectiveId) : undefined
  const selectedCleared = effectiveId ? a.clearedItems.find((c) => c.id === effectiveId) : undefined
  const inspTitle = selectedView?.title ?? selectedCleared?.row.title ?? 'รายละเอียด'
  const selectedRowKey = tableRows.find((r) => r.alarmId === effectiveId)?.key

  const openRow = (r: FeedRow) => {
    setDeskDismissed(false)
    navigate(`/shop/alerts/${r.alarmId}`)
  }

  const closeInspector = () => {
    if (desk) setDeskDismissed(true)
    if (selectedId) navigate('/shop/alerts')
  }

  const tableBlock = (
    <div className="al-stack">
      {(a.active.length > 0 || a.history.length > 0) && filterBar}
      <DataTable
        title="เรื่องแจ้ง"
        count={tableRows.length > 0 ? `${tableRows.length} เรื่อง` : undefined}
        columns={columns}
        rows={tableRows}
        rowKey={(r) => r.key}
        groups={groups}
        selectedKey={selectedRowKey}
        onRowClick={openRow}
        empty={
          isFiltered ? (
            <Empty icon="tune" tone="idle" title="ไม่มีเรื่องตามตัวกรองนี้" action={{ label: 'ล้างตัวกรอง', onClick: clearFilters }} />
          ) : (
            <Empty
              icon="ok"
              tone="guard"
              title="ไม่มีเรื่องค้าง"
              detail="ถ้ามีเรื่องใหม่ แอปจะส่งเข้า Telegram ของคุณทันที"
            />
          )
        }
      />
      {historyErrorBlock}
      {a.hasMore && (
        <div className="al-foot">
          <Button variant="secondary" size="sm" onClick={a.showMore}>
            โหลดเพิ่ม
          </Button>
        </div>
      )}
      {footerNote}
    </div>
  )

  return (
    <>
      {desk && effectiveId ? (
        <div className="shop-insp-split">
          {tableBlock}
          <Inspector title={inspTitle} onClose={closeInspector}>
            <ShopAlertDetailPanel key={effectiveId} alarmId={effectiveId} customerByDevice={customerByDevice} />
          </Inspector>
        </div>
      ) : (
        <>
          {tableBlock}
          {!desk && effectiveId && (
            <Inspector title={inspTitle} onClose={closeInspector}>
              <ShopAlertDetailPanel key={effectiveId} alarmId={effectiveId} customerByDevice={customerByDevice} />
            </Inspector>
          )}
        </>
      )}
      {sheets}
    </>
  )
}

function TelegramOverlay({ open, onClose, title, children }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const phone = useLayout() === 'phone'
  if (phone) {
    return (
      <Sheet open={open} onClose={onClose} title={title}>
        {children}
      </Sheet>
    )
  }
  return (
    <Drawer open={open} onClose={onClose} title={title}>
      {children}
    </Drawer>
  )
}

function TelegramLinkBody({ onDone }: { onDone: () => void }) {
  const tg = useTelegramStatus()
  const notifyWrite = useNotifyWrite()
  const [waiting, setWaiting] = useState(false)
  const [linkUrl, setLinkUrl] = useState<string | null>(null)
  const poll = useTelegramLinkPoll(waiting)

  const unavailable = tg.unavailable || poll.unavailable
  const isLinked = (waiting && poll.linked) || (!waiting && tg.state === 'linked')
  const username = poll.username ?? tg.username

  const startLink = async () => {
    const res = await notifyWrite.linkTelegram()
    if (!res) return
    setLinkUrl(res.url)
    setWaiting(true)
    window.open(res.url, '_blank', 'noopener,noreferrer')
  }

  if (unavailable) {
    return (
      <div className="al-stack">
        <Note level="info">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>
        <Button variant="secondary" onClick={onDone}>
          ปิด
        </Button>
      </div>
    )
  }

  if (isLinked) {
    return (
      <div className="al-stack">
        <StatusHero
          level="ok"
          title="เชื่อมแล้ว"
          detail={username ? `@${username} · พร้อมรับแจ้งเตือน` : 'พร้อมรับแจ้งเตือนทาง Telegram'}
        />
        <div className="al-acts">
          <Button variant="secondary" icon="tg" busy={notifyWrite.busy} onClick={() => void notifyWrite.testTelegram()}>
            ส่งข้อความทดสอบ
          </Button>
          <Button variant="primary" onClick={onDone}>
            เสร็จ
          </Button>
        </div>
      </div>
    )
  }

  if (waiting && linkUrl) {
    return (
      <div className="al-stack">
        <div className="al-box al-stack">
          <div className="shop-tg-wait">
            <Spinner size={22} />
            <b><Phrases text="รอคุณกด Start ใน Telegram…" /></b>
          </div>
          <p><Phrases text="เปิดแชทบอท FishPump แล้วกด Start จากนั้นกลับมาดูหน้านี้" /></p>
        </div>
        {poll.timedOut && <Note level="warn">หมดเวลารอ กดเปิด Telegram อีกครั้งเพื่อลองใหม่</Note>}
        <div className="al-acts">
          <a className="btn btns" href={linkUrl} target="_blank" rel="noopener noreferrer">
            เปิด Telegram อีกครั้ง
          </a>
          <Button variant="secondary" onClick={() => void poll.refetch()}>
            ตรวจตอนนี้
          </Button>
        </div>
      </div>
    )
  }

  return (
    <section className="al-tg-hero">
      <div className="al-tg-top">
        <div className="al-tg-ico" aria-hidden="true">
          <Icon name="tg" size={34} style="duo" tone="blue" />
        </div>
        <h2>รับแจ้งเตือนทาง Telegram</h2>
        <p><Phrases text="เรื่องของทุกบ่อในร้านจะส่งเข้า Telegram ของคุณทันที แม้ไม่ได้เปิดแอป" /></p>
      </div>
      <ol className="al-ol">
        <li>
          <i>1</i>
          <span>กดปุ่มด้านล่าง แอปจะเปิด Telegram ให้</span>
        </li>
        <li>
          <i>2</i>
          <span>กด <b>Start</b> ในแชทกับบอท FishPump</span>
        </li>
        <li>
          <i>3</i>
          <span>กลับมาที่หน้านี้จะเชื่อมให้อัตโนมัติ</span>
        </li>
      </ol>
      <Button variant="primary" icon="tg" busy={notifyWrite.busy} onClick={() => void startLink()}>
        เปิด Telegram
      </Button>
      <p className="al-tg-hint">
        <Phrases text="ยังไม่มี Telegram โหลดได้จาก App Store หรือ Play Store แล้วกลับมากดอีกครั้ง" />
      </p>
    </section>
  )
}

export function ShopChannelsTab() {
  const layout = useLayout()
  const prefs = useNotifyPrefs()
  const notifyWrite = useNotifyWrite()
  const [confirmUnlink, setConfirmUnlink] = useState(false)
  const [linking, setLinking] = useState(false)

  if (prefs.unavailable) {
    return <Note level="info">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>
  }

  if (prefs.isLoading) {
    return (
      <div className="al-stack" aria-busy="true">
        <Skeleton w="100%" h={84} r={16} />
        <Skeleton w="100%" h={140} r={16} />
      </div>
    )
  }

  if (prefs.isError || !prefs.data) {
    return (
      <div className="al-stack">
        <Note level="bad">โหลดตั้งค่าแจ้งเตือนไม่สำเร็จ</Note>
        <div>
          <Button variant="secondary" size="sm" onClick={() => void prefs.refetch()}>
            ลองอีกครั้ง
          </Button>
        </div>
      </div>
    )
  }

  const me = prefs.data

  const controls = (
    <div className="al-stack">
      <section className="al-sec" aria-label="ส่งแจ้งเตือนทางไหน">
        <SectionHeader title="ส่งแจ้งเตือนทางไหน" />
        <List>
          {me.telegram.state === 'none' && (
            <ListRow
              icon="tg"
              tone="blue"
              title="Telegram · ช่องทางหลัก"
              detail={
                <span className="al-rdcol">
                  <span>ยังไม่ได้เชื่อม Telegram</span>
                  <span>รับเรื่องแจ้งของทุกบ่อในร้านเข้า Telegram ทันที</span>
                </span>
              }
              trailing={
                <Button variant="primary" size="sm" onClick={() => setLinking(true)}>
                  เชื่อม Telegram
                </Button>
              }
            />
          )}
          {me.telegram.state === 'linked' && (
            <>
              <ListRow
                icon="tg"
                tone="blue"
                title="Telegram · ช่องทางหลัก"
                detail={<span>{`เชื่อมแล้ว${me.telegram.username ? ` (@${me.telegram.username})` : ''}`}</span>}
                trailing={
                  <Button variant="link" size="sm" busy={notifyWrite.busy} onClick={() => void notifyWrite.testTelegram()}>
                    ส่งทดสอบ
                  </Button>
                }
              />
              <button
                type="button"
                className="row act al-danger-row"
                disabled={notifyWrite.busy}
                onClick={() => setConfirmUnlink(true)}
              >
                <span className="rico" aria-hidden="true" />
                <span className="rtx">
                  <span className="rt">เลิกเชื่อม Telegram</span>
                </span>
              </button>
            </>
          )}
          {me.telegram.state === 'broken' && (
            <div className="shop-tg-strip">
              <AlertStrip
                level="warn"
                icon="tg"
                title="Telegram หลุด · ข้อความเตือนอาจส่งไม่ถึง"
                detail={me.telegram.username ? `บัญชี @${me.telegram.username} ส่งข้อความไม่ผ่าน กดเชื่อมใหม่` : 'กดเชื่อมใหม่เพื่อรับข้อความต่อ'}
                action={{ label: 'เชื่อมใหม่', onClick: () => setLinking(true) }}
              />
            </div>
          )}
          <ListRow
            icon="mail"
            tone="blue"
            title="Email · ช่องทางสำรอง"
            detail={
              <span className="al-rdcol">
                <span>{me.email}</span>
                <span>ส่งซ้ำเฉพาะเรื่องอันตราย</span>
              </span>
            }
          />
        </List>
        <p className="al-cap">email ใช้อันเดียวกับที่เข้าระบบ</p>
      </section>

      <section className="al-sec" aria-label="เรื่องระดับไหนบ้าง">
        <SectionHeader title="เรื่องระดับไหนบ้าง" note="ใช้กับทุกช่องทาง" />
        <List>
          <div className="row al-rrow">
            <div className="al-rmain shop-ch-static">
              <span className="rico"><Icon name="bad" size={22} style="duo" tone="bad" /></span>
              <span className="rtx">
                <span className="rt">อันตราย</span>
                <span className="rd">ส่งทุกช่องทางเสมอ ปิดไม่ได้</span>
              </span>
            </div>
            <Switch label="แจ้งเตือนระดับอันตราย" checked locked onChange={() => {}} />
          </div>
          <div className="row al-rrow">
            <div className="al-rmain shop-ch-static">
              <span className="rico"><Icon name="warn" size={22} style="duo" tone="warn" /></span>
              <span className="rtx">
                <span className="rt">เตือน</span>
                <span className="rd">pH ผิดช่วง บอร์ดไม่ตอบ</span>
              </span>
            </div>
            <Switch
              label="แจ้งเตือนระดับเตือน"
              checked={me.levels.warning}
              disabled={notifyWrite.busy}
              onChange={(warning) => void notifyWrite.savePrefs({ levels: { warning } })}
            />
          </div>
          <div className="row al-rrow">
            <div className="al-rmain shop-ch-static">
              <span className="rico"><Icon name="info" size={22} style="duo" tone="blue" /></span>
              <span className="rtx">
                <span className="rt">ข้อมูล</span>
                <span className="rd">อัปเดตบอร์ดเสร็จ ลูกค้าเปิดบัญชีแล้ว</span>
              </span>
            </div>
            <Switch
              label="แจ้งเตือนระดับข้อมูล"
              checked={me.levels.info}
              disabled={notifyWrite.busy}
              onChange={(info) => void notifyWrite.savePrefs({ levels: { info } })}
            />
          </div>
        </List>
      </section>

      <section className="al-sec" aria-label="ช่วงเงียบ">
        <SectionHeader title="ช่วงเงียบ" />
        <List>
          <div className="row al-rrow">
            <div className="al-rmain shop-ch-static">
              <span className="rico"><Icon name="moon" size={22} style="duo" tone="cool" /></span>
              <span className="rtx">
                <span className="rt">{`ช่วงเงียบ ${me.quiet.from}–${me.quiet.to}`}</span>
                <span className="rd">Telegram ส่งแบบไม่มีเสียงตอนกลางคืน ยกเว้นระดับอันตราย</span>
              </span>
            </div>
            <Switch
              label={`ช่วงเงียบ ${me.quiet.from}–${me.quiet.to}`}
              checked={me.quiet.on}
              disabled={notifyWrite.busy}
              onChange={(on) => void notifyWrite.savePrefs({ quiet: { on, from: me.quiet.from, to: me.quiet.to } })}
            />
          </div>
        </List>
        <p className="al-cap">ช่างแต่ละคนตั้งของตัวเอง</p>
      </section>
    </div>
  )

  const preview = (
    <aside className="al-sec" aria-label="ตัวอย่างข้อความ Telegram">
      <SectionHeader title="ตัวอย่างข้อความ Telegram" />
      <div className="al-box al-tgprev">
        <span className="al-cap shop-tg-note">ข้อความแบบนี้จะเข้า Telegram ของร้านทันทีที่มีเรื่อง</span>
        <div className="al-tgb">
          <b className="bad">อันตราย · บ่อหน้าบ้าน (คุณสมชาย)</b>
          <br />
          <b>น้ำร้อน 31.2° เกินช่วงปกติ 24–28°</b>
          <br />
          ระบบทำแล้ว: สั่งชิลเลอร์เต็มแรง และเปิดปั๊มค้างไว้
          <br />
          แนะนำร้าน: ดูบ่อหรือโทรหาลูกค้า กดรับทราบเพื่อให้ช่างคนอื่นเห็น
        </div>
        <span className="al-tgk">เปิดดูเรื่องนี้</span>
        <div className="al-tgb">
          <b className="warn">เตือน · บ่อหลังบ้าน (โรงแรมริมน้ำ)</b>
          <br />
          pH 8.4 สูงกว่าช่วงปกติ 7.0–8.2 · บอร์ดไม่ตอบ
        </div>
        <p className="al-cap">
          <Phrases
            text={
              me.telegram.state === 'linked'
                ? `ส่งเข้า @${me.telegram.username ?? 'Telegram'} · เรื่องอันตรายส่ง email ซ้ำด้วยเสมอ`
                : 'เรื่องอันตรายส่ง email ซ้ำด้วยเสมอ · ช่วงเงียบส่งแบบไม่มีเสียง ยกเว้นอันตราย'
            }
          />
        </p>
      </div>
    </aside>
  )

  return (
    <>
      {layout === 'desk' ? (
        <div className="al-split">
          {controls}
          {preview}
        </div>
      ) : (
        controls
      )}

      <TelegramOverlay open={linking} onClose={() => setLinking(false)} title="เชื่อม Telegram">
        <TelegramLinkBody onDone={() => setLinking(false)} />
      </TelegramOverlay>

      <Dialog
        open={confirmUnlink}
        title="เลิกเชื่อม Telegram ไหม?"
        detail="จะไม่ได้รับข้อความแจ้งเตือนทาง Telegram อีก จนกว่าจะเชื่อมใหม่"
        confirm={{
          label: 'เลิกเชื่อม',
          variant: 'danger',
          busy: notifyWrite.busy,
          onClick: async () => {
            if (await notifyWrite.unlinkTelegram()) setConfirmUnlink(false)
          },
        }}
        cancel={{ label: 'ยกเลิก', onClick: () => setConfirmUnlink(false), disabled: notifyWrite.busy }}
      />
    </>
  )
}
