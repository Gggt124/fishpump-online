// The pond page on the phone (doc 3 6.1). PondRoute found the pond and holds its live link.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { PageFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { useCustomerBell, useOtherPondDanger } from '@/app/shells/customerChrome'
import { useTelegramStatus } from '@/notify/useNotify'
import { useShopContact } from '@/pond/useShopPhone'
import { Button } from '@/ui/Button'
import { List, ListRow } from '@/ui/List'
import { CallShop } from './CallShop'
import { useOnline } from '@/app/useOnline'
import type { PondView } from '@/domain/pond'
import { num } from '@/domain/values'
import { usePondLive } from '@/pond/usePondLive'
import { PondPreviewBanner, usePondReadOnly } from '@/pond/preview'
import { usePonds } from '@/pond/usePonds'
import { usePumpCommands } from '@/pond/usePumpCommands'
import { AlertStrip } from '@/ui/AlertStrip'
import type { PumpButtonState } from '@/ui/PumpButton'
import { StatusHero } from '@/ui/StatusHero'
import { CoolCard, PhCard, PowerCardPond, PumpCard, TempCard, TempChartCard, WashCard } from './PondScreen.parts'
import { PondDesk } from './PondDesk'
import { PondPicker } from './PondPicker'
import { heroText, lockedSince, statusLine } from './pondText'
import { StopSheet } from './StopSheet'

export interface PumpControlView {
  state: PumpButtonState
  label: string
  why: string | null
  disabled?: boolean
  onTap: () => void
}

const PUMP_LABEL: Record<PumpButtonState, string> = {
  busy: 'กำลังส่งคำสั่งปั๊มน้ำ',
  dead: 'ปั๊มน้ำ สั่งไม่ได้ตอนนี้',
  locked: 'ปั๊มถูกล็อก แตะเพื่อดูวิธีปลดล็อก',
  on: 'ปั๊มน้ำ ทำงานอยู่ แตะเพื่อหยุด',
  off: 'ปั๊มน้ำ หยุดอยู่ แตะเพื่อเปิด',
}

/** Why the pump button cannot be pressed, or null when it can. The card shows it under the button. */
function whyOff(view: PondView, phoneOnline: boolean): string | null {
  if (!view.online) return 'บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'
  if (!phoneOnline) return 'มือถือไม่มีอินเทอร์เน็ต สั่งปั๊มไม่ได้ตอนนี้'
  if (view.dryRunLocked) return 'ปั๊มถูกล็อก แตะการ์ดเพื่อปลดล็อก'
  if (view.noData) return 'รอข้อมูลจากบอร์ด'
  if (view.pump.action === 'open') return 'ปั๊มรอลองใหม่เอง สั่งเปิดตอนนี้ไม่ได้'
  return null
}

function pumpControlFor(
  view: PondView,
  phoneOnline: boolean,
  cmds: ReturnType<typeof usePumpCommands>,
  openPump: () => void,
  readOnly: boolean,
): PumpControlView {
  const hereOff = whyOff(view, phoneOnline)
  const state: PumpButtonState = cmds.busy
    ? 'busy'
    : !view.online || !phoneOnline || view.noData
      ? 'dead'
      : view.dryRunLocked
        ? 'locked'
        : view.pump.action === 'open'
          ? 'dead'
          : view.pump.action === 'stop'
            ? 'on'
            : 'off'
  const onTap = readOnly
    ? () => {}
    : state === 'locked'
      ? openPump
      : view.pump.action === 'stop'
        ? cmds.openStop
        : () => cmds.startJob('start')
  return {
    state,
    label: PUMP_LABEL[state],
    why: readOnly ? (hereOff ?? 'ดูอย่างเดียว') : cmds.busy ? 'กำลังส่งไปที่บอร์ด…' : hereOff,
    disabled: readOnly,
    onTap,
  }
}

export function PondScreen() {
  const live = usePondLive()
  const { pondId, name, view } = live
  const { ponds } = usePonds()
  const navigate = useNavigate()
  const layout = useLayout()
  const phoneOnline = useOnline()
  const { user } = useSession()
  const { bell, popover } = useCustomerBell()
  const other = useOtherPondDanger(pondId)
  const cmds = usePumpCommands()
  const shop = useShopContact()
  const tg = useTelegramStatus()
  const { readOnly } = usePondReadOnly()
  const [picking, setPicking] = useState(false)

  const frame: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const open = (page: string) => navigate(readOnly ? `/pond/${pondId}/${page}?preview=1` : `/pond/${pondId}/${page}`)
  // a lock is dated by its dry-run alarm
  const since = lockedSince(live.alarms)
  const hero = heroText(view, live.now, { trips: num(live.snapshot.telemetry.dry_run_trips), since })
  // a locked pump's "ดู" goes to the pump page (where the unlock is), even when another alarm is critical too
  const seeAlarm = view.online && view.level === 'bad' && !view.dryRunLocked ? view.dangerAlarm : null
  const pumpControl = pumpControlFor(view, phoneOnline, cmds, () => open('pump'), readOnly)

  return (
    <PageFrame
      title={name}
      subtitle={frame === 'ready' || frame === 'phoneOffline' ? statusLine(view) : undefined}
      description={frame === 'ready' || frame === 'phoneOffline' ? statusLine(view) : undefined}
      onTitle={() => setPicking(true)}
      bell={bell}
      account={{ name: user?.firstName || user?.email || '', onClick: () => navigate('/settings') }}
      crumbs={[{ text: name, onClick: () => setPicking(true) }, { text: 'ภาพรวม' }]}
      actions={
        layout === 'phone' ? undefined : (
          <>
            <CallShop phone={shop.phone ?? null} label="โทรหาร้าน" />
            <Button variant="secondary" icon="tune" disabled={readOnly} onClick={() => navigate(`/settings/${pondId}/safe`)}>ช่วงปกติ</Button>
          </>
        )
      }
      state={frame}
      onRetry={live.reload}
    >
      <div className={layout === 'phone' ? 'flex flex-col gap-3' : 'flex flex-col gap-4'}>
        <PondPreviewBanner />
        {other && (
          <AlertStrip
            level="bad"
            icon="bad"
            title={`${other.name} มีเรื่องอันตราย`}
            detail="ต้องแก้ตอนนี้"
            action={{ label: 'ดู', onClick: () => navigate(`/pond/${other.id}`) }}
          />
        )}
        <StatusHero
          level={!view.online ? 'off' : view.level === 'bad' ? 'bad' : view.level === 'ok' ? 'ok' : view.level === 'warn' ? 'warn' : 'off'}
          title={hero.title}
          detail={hero.detail}
          action={
            view.online && view.dryRunLocked
              ? { label: 'ดู', onClick: () => open('pump') }
              : seeAlarm
                ? { label: 'ดู', onClick: () => navigate(`/alerts/${seeAlarm.id}`) }
                : undefined
          }
        />
        {layout === 'phone' ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex"><TempCard view={view} onOpen={open} /></div>
              <div className="flex"><PhCard view={view} onOpen={open} /></div>
              <div className="col-span-2 flex">
                <PumpCard view={view} pump={pumpControl} onOpen={() => open('pump')} />
              </div>
              <div className="flex"><CoolCard view={view} snapshot={live.snapshot} onOpen={() => open('cooling')} /></div>
              <div className="flex"><WashCard view={view} onOpen={() => open('wash')} /></div>
              <div className="col-span-2 flex"><PowerCardPond view={view} onOpen={() => open('power')} /></div>
            </div>
            <TempChartCard pondId={pondId} view={view} now={live.now} />
          </>
        ) : (
          <PondDesk pondId={pondId} name={name} view={view} snapshot={live.snapshot} now={live.now} cols={layout === 'desk' ? 12 : 6} pump={pumpControl} open={open} readOnly={readOnly} />
        )}
        {!readOnly && !tg.unavailable && tg.state === 'broken' && (
          <AlertStrip
            level="warn"
            icon="tg"
            title="Telegram หลุด · ข้อความเตือนอาจส่งไม่ถึง"
            detail="กดเชื่อมใหม่เพื่อรับข้อความเตือนทันที"
            action={{ label: 'เชื่อมใหม่', onClick: () => navigate('/alerts/telegram') }}
          />
        )}
        {!readOnly && !tg.unavailable && tg.state === 'none' && (
          <List>
            <ListRow
              icon="tg"
              tone="blue"
              title="ยังไม่ได้รับแจ้งเตือนทาง Telegram"
              detail="เชื่อมเพื่อรับข้อความเตือนเมื่อค่าน้ำผิดปกติ"
              trailing={
                <Button variant="secondary" size="sm" onClick={() => navigate('/alerts/telegram')}>
                  เชื่อม Telegram
                </Button>
              }
            />
          </List>
        )}
      </div>
      {popover}
      <PondPicker open={picking} onClose={() => setPicking(false)} ponds={ponds} current={pondId} />
      <StopSheet
        open={cmds.stopOpen}
        onClose={cmds.closeStop}
        now={live.now}
        timed={(num(live.snapshot.client.contract_version) ?? 0) >= 2}
        onChoose={(choice) => {
          cmds.closeStop()
          void cmds.stop(choice)
        }}
      />
    </PageFrame>
  )
}
