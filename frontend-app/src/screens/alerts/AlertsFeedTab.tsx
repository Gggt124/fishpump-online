import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAckAll, useAlerts } from '@/alerts/useAlerts'
import type { AlertView } from '@/domain/alerts'
import { DRY_RUN_ALARM_TYPE } from '@/domain/pond'
import { clockText } from '@/domain/format'
import { can } from '@/domain/permissions'
import { useSession } from '@/app/session'
import type { TbAlarm } from '@/tb/client'
import { pondName } from '@/tb/queries'
import { useLayout } from '@/app/layout'
import { Button } from '@/ui/Button'
import { StatusChip, type BadgeLevel } from '@/ui/Badge'
import { DataTable, type DataTableColumn } from '@/ui/DataTable'
import { Dialog } from '@/ui/Dialog'
import { Empty } from '@/ui/Feedback'
import { FilterChip } from '@/ui/FilterChip'
import type { IconName, Tone } from '@/ui/Icon'
import { Inspector } from '@/ui/Inspector'
import { List, ListRow, OptionRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Sheet } from '@/ui/Sheet'
import { useToast } from '@/ui/Toast'
import { AlertDetailScreen } from './AlertDetailScreen'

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

export function AlertsFeedTab({ a, selectedId }: { a: ReturnType<typeof useAlerts>; selectedId: string | null }) {
  const layout = useLayout()
  const phone = layout === 'phone'
  const desk = layout === 'desk'
  const navigate = useNavigate()
  const toast = useToast()
  const { role, impersonation } = useSession()
  const canAckRole = role !== null && can(role, 'alerts.ackCustomer')
  const ackAll = useAckAll()

  const [pondId, setPondId] = useState<string | null>(null)
  const [sev, setSev] = useState<SevFilter>(null)
  const [pondSheet, setPondSheet] = useState(false)
  const [sevSheet, setSevSheet] = useState(false)
  const [deskDismissed, setDeskDismissed] = useState(false)
  const [ackErr, setAckErr] = useState<string | null>(null)
  const [confirmAckAll, setConfirmAckAll] = useState(false)

  const filteredActive = a.active.filter((v) => (!pondId || v.deviceId === pondId) && (!sev || v.level === sev))
  const newAlerts = filteredActive.filter((v) => !v.acked)
  const ackedActive = filteredActive.filter((v) => v.acked)
  const filteredCleared = a.clearedItems.filter((c) => (!pondId || c.deviceId === pondId) && (!sev || c.level === sev))

  const eligibleRaw = canAckRole
    ? newAlerts
        .map((v) => a.raw[v.id])
        .filter((r): r is TbAlarm => !!r && r.type !== DRY_RUN_ALARM_TYPE && !r.acknowledged && r.ruleId !== null)
    : []

  const handleAckAll = async () => {
    if (eligibleRaw.length === 0) return
    setConfirmAckAll(false)
    setAckErr(null)
    const res = await ackAll.ackAll(eligibleRaw)
    if (res.failed.length > 0) {
      const msg = `รับทราบไม่สำเร็จ ${res.failed.length} เรื่อง (${res.failed[0].reason})`
      setAckErr(msg)
      toast.show(msg, { level: 'bad' })
    } else if (res.acked > 0) {
      toast.show(`รับทราบแล้ว ${res.acked} เรื่อง`, { level: 'done' })
    }
  }

  const onAckAll = () => {
    if (eligibleRaw.length === 0) return
    if (impersonation) setConfirmAckAll(true)
    else void handleAckAll()
  }

  const clearFilters = () => {
    setPondId(null)
    setSev(null)
  }
  const isFiltered = pondId !== null || sev !== null
  const pondLabel = pondId ? pondName(a.ponds.find((p) => p.id === pondId) ?? { id: pondId, name: pondId, label: null }) : 'ทุกบ่อ'
  const sevLabel = sev ? SEV_LABEL[sev] : 'ทุกระดับ'

  // Check unfiltered pond readiness when there are no active alerts.
  const lost = a.ponds.filter((p) => p.view?.online === false).map(pondName)
  const unknown = a.ponds
    .filter((p) => p.view?.online !== false && (!p.view || p.view.stale || p.view.noData || p.view.linkLost))
    .map(pondName)
  const allSure = lost.length === 0 && unknown.length === 0
  const emptyTitle = allSure ? 'ไม่มีเรื่องค้าง' : 'ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ'
  const emptyDetail = allSure
    ? 'ทุกบ่อปกติดี ถ้ามีเรื่องที่ต้องดู จะขึ้นที่นี่และที่หน้าบ่อ'
    : [
        lost.length > 0 ? `ติดต่อ ${lost.join(', ')} ไม่ได้` : null,
        unknown.length > 0 ? `${unknown.join(', ')} ค่าเก่า ยังไม่รู้สถานะตอนนี้` : null,
      ]
        .filter(Boolean)
        .join(' · ')

  const filterBar = (
    <div className="chips">
      <FilterChip label="บ่อ" text={pondLabel} selected={pondId !== null} onClick={() => setPondSheet(true)} />
      <FilterChip label="ระดับ" text={sevLabel} selected={sev !== null} onClick={() => setSevSheet(true)} />
      {isFiltered && (
        <Button variant="link" size="sm" onClick={clearFilters}>
          ล้างตัวกรอง
        </Button>
      )}
      {!phone && (
        <span className="al-cap-end">เก็บเรื่องย้อนหลัง 90 วัน</span>
      )}
    </div>
  )

  const sheets = (
    <>
      <Dialog
        open={confirmAckAll}
        title="รับทราบในนามลูกค้า?"
        detail={`จะบันทึกชื่อผู้รับทราบเป็น ${impersonation?.label ?? ''}`}
        tone="info"
        confirm={{ label: 'รับทราบในนามลูกค้า', variant: 'primary', busy: ackAll.busy, onClick: () => void handleAckAll() }}
        cancel={{ label: 'ยกเลิก', onClick: () => setConfirmAckAll(false) }}
      />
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
      {!phone && (
        <span className="al-cap-end">เก็บเรื่องย้อนหลัง 90 วัน</span>
      )}
    </div>
  )

  if (phone) {
    const nothingAtAll = a.active.length === 0 && a.history.length === 0 && !a.historyError
    const filterEmpty = isFiltered && newAlerts.length === 0 && ackedActive.length === 0 && filteredCleared.length === 0
    return (
      <div className="al-stack">
        {(a.active.length > 0 || a.history.length > 0) && filterBar}
        {nothingAtAll ? (
          <Empty
            icon={allSure ? 'ok' : lost.length ? 'cloudx' : 'warn'}
            tone={allSure ? 'guard' : lost.length ? 'idle' : 'warn'}
            title={emptyTitle}
            detail={emptyDetail}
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
                icon={allSure ? 'ok' : lost.length ? 'cloudx' : 'warn'}
                tone={allSure ? 'guard' : lost.length ? 'idle' : 'warn'}
                title={emptyTitle}
                detail={emptyDetail}
              />
            )}
            {newAlerts.length > 0 && (
              <section className="al-sec" aria-label="ใหม่">
                <div className="al-sech">
                  <SectionHeader title="ใหม่" note={`${newAlerts.length} เรื่อง`} />
                  {eligibleRaw.length > 0 && (
                    <Button variant="link" size="sm" busy={ackAll.busy} onClick={onAckAll}>
                      รับทราบทั้งหมด
                    </Button>
                  )}
                </div>
                {ackErr && <Note level="bad">{ackErr}</Note>}
                <List>
                  {newAlerts.map((v) => (
                    <ListRow
                      key={v.id}
                      icon={LEVEL_ICON[v.level]}
                      tone={LEVEL_TONE[v.level]}
                      unread
                      title={v.title}
                      detail={v.sub}
                      trailing="chevron"
                      onClick={() => navigate(`/alerts/${v.id}`)}
                    />
                  ))}
                </List>
              </section>
            )}
            {(ackedActive.length > 0 || filteredCleared.length > 0 || a.historyError) && (
              <section className="al-sec" aria-label="รับทราบแล้ว">
                <SectionHeader title="รับทราบแล้ว" note="เก็บเรื่องย้อนหลัง 90 วัน" />
                {historyErrorBlock}
                {(ackedActive.length > 0 || filteredCleared.length > 0) && (
                  <List>
                    {ackedActive.map((v) => (
                      <ListRow
                        key={v.id}
                        icon="ok"
                        tone="guard"
                        lit={false}
                        unread={false}
                        title={v.title}
                        detail={v.sub}
                        trailing="chevron"
                        onClick={() => navigate(`/alerts/${v.id}`)}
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
                        detail={`${c.row.sub} · ${c.row.when}`}
                        trailing="chevron"
                        onClick={() => navigate(`/alerts/${c.id}`)}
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
          </>
        )}
        {sheets}
      </div>
    )
  }

  // Narrow & Desktop table layout
  const toFeedRow = (v: AlertView, kind: 'new' | 'ack'): FeedRow => ({
    key: v.id,
    alarmId: v.id,
    active: true,
    unread: kind === 'new',
    title: v.title,
    sub: v.sub,
    when: clockText(v.since),
    chipLevel: kind === 'ack' ? 'ok' : v.level === 'bad' ? 'bad' : v.level === 'warn' ? 'warn' : 'blue',
    chipText: kind === 'ack' ? 'รับทราบแล้ว' : SEV_LABEL[v.level],
  })

  const tableRows: FeedRow[] = [
    ...newAlerts.map((v) => toFeedRow(v, 'new')),
    ...ackedActive.map((v) => toFeedRow(v, 'ack')),
    ...filteredCleared.map((c) => ({
      key: `clr:${c.id}`,
      alarmId: c.id,
      active: false,
      unread: false,
      title: c.row.title,
      sub: c.row.pond && !c.row.sub.includes(c.row.pond) ? [c.row.pond, c.row.sub].filter(Boolean).join(' · ') : c.row.sub,
      when: c.row.when,
      chipLevel: 'ok' as const,
      chipText: 'ปกติแล้ว',
    })),
  ]

  const groups = [
    ...(newAlerts.length > 0 ? [{ title: 'ยังไม่รับทราบ', note: `${newAlerts.length} เรื่อง`, keys: newAlerts.map((v) => v.id) }] : []),
    ...(ackedActive.length > 0 || filteredCleared.length > 0
      ? [
          {
            title: 'รับทราบแล้ว',
            note: 'เก็บเรื่องย้อนหลัง 90 วัน',
            keys: [...ackedActive.map((v) => v.id), ...filteredCleared.map((c) => `clr:${c.id}`)],
          },
        ]
      : []),
  ]

  const columns: DataTableColumn<FeedRow>[] = [
    {
      key: 'title',
      header: 'เรื่อง · ตอนนี้',
      width: 'minmax(0,1fr)',
      render: (r) => (
        <span className="al-tcell">
          {r.unread && <span className="dot" aria-label="ยังไม่รับทราบ" />}
          <span className="al-tcell-txt">
            <b>{r.title}</b>
            <small>{r.sub}</small>
          </span>
        </span>
      ),
    },
    { key: 'level', header: 'ระดับ', width: '7.5rem', render: (r) => <StatusChip level={r.chipLevel}>{r.chipText}</StatusChip> },
    { key: 'when', header: 'เวลา', width: '6.5rem', align: 'end', render: (r) => <span className="num">{r.when}</span> },
  ]

  const effectiveId = selectedId ?? (desk && !deskDismissed ? tableRows.find((r) => r.active)?.alarmId ?? null : null)
  const selectedView = effectiveId ? a.active.find((v) => v.id === effectiveId) : undefined
  const selectedCleared = effectiveId ? a.clearedItems.find((c) => c.id === effectiveId) : undefined
  const inspTitle = selectedView?.title ?? selectedCleared?.row.title ?? 'รายละเอียด'
  const selectedRowKey = tableRows.find((r) => r.alarmId === effectiveId)?.key

  const openRow = (r: FeedRow) => {
    setDeskDismissed(false)
    navigate(`/alerts/${r.alarmId}`)
  }

  const closeInspector = () => {
    if (desk) setDeskDismissed(true)
    if (selectedId) navigate('/alerts')
  }

  const tableBlock = (
    <div className="al-stack">
      {(a.active.length > 0 || a.history.length > 0) && filterBar}
      {ackErr && <Note level="bad">{ackErr}</Note>}
      <DataTable
        title="เรื่องแจ้ง"
        count={tableRows.length > 0 ? `${tableRows.length} เรื่อง` : undefined}
        tools={
          eligibleRaw.length > 0 ? (
            <Button variant="link" size="sm" busy={ackAll.busy} onClick={onAckAll}>
              รับทราบทั้งหมด
            </Button>
          ) : undefined
        }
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
              icon={allSure ? 'ok' : lost.length ? 'cloudx' : 'warn'}
              tone={allSure ? 'guard' : lost.length ? 'idle' : 'warn'}
              title={emptyTitle}
              detail={emptyDetail}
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
    </div>
  )

  return (
    <>
      {desk && effectiveId ? (
        <div className="al-split">
          {tableBlock}
          <Inspector title={inspTitle} onClose={closeInspector}>
            <AlertDetailScreen alarmId={effectiveId} />
          </Inspector>
        </div>
      ) : (
        <>
          {tableBlock}
          {!desk && effectiveId && (
            <Inspector title={inspTitle} onClose={closeInspector}>
              <AlertDetailScreen alarmId={effectiveId} />
            </Inspector>
          )}
        </>
      )}
      {sheets}
    </>
  )
}
