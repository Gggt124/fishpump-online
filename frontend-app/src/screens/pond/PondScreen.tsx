// The pond page on the phone (doc 3 6.1). PondRoute found the pond and holds its live link.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { PageFrame, type FrameState } from '@/app/frames'
import { useSession } from '@/app/session'
import { useCustomerBell, useOtherPondDanger } from '@/app/shells/customerChrome'
import { useOnline } from '@/app/useOnline'
import type { PondView } from '@/domain/pond'
import { num } from '@/domain/values'
import { usePondLive } from '@/pond/usePondLive'
import { usePonds } from '@/pond/usePonds'
import { usePumpCommands } from '@/pond/usePumpCommands'
import { AlertStrip } from '@/ui/AlertStrip'
import { StatusHero } from '@/ui/StatusHero'
import { CoolCard, PhCard, PowerCardPond, PumpCard, TempCard, TempChartCard, WashCard } from './PondScreen.parts'
import { PondPicker } from './PondPicker'
import { heroText, statusLine } from './pondText'
import { StopSheet } from './StopSheet'

/** Why the pump switch cannot be pressed, or null when it can. The card shows it under the switch. */
function whyOff(view: PondView, phoneOnline: boolean): string | null {
  if (!view.online) return 'บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'
  if (!phoneOnline) return 'มือถือไม่มีอินเทอร์เน็ต สั่งปั๊มไม่ได้ตอนนี้'
  if (view.dryRunLocked) return 'ปั๊มถูกล็อก แตะการ์ดเพื่อปลดล็อก'
  if (view.noData) return 'รอข้อมูลจากบอร์ด'
  if (view.pump.action === 'open') return 'ปั๊มรอลองใหม่เอง สั่งเปิดตอนนี้ไม่ได้'
  return null
}

export function PondScreen() {
  const live = usePondLive()
  const { pondId, name, view } = live
  const { ponds } = usePonds()
  const navigate = useNavigate()
  const phoneOnline = useOnline()
  const { user } = useSession()
  const { bell, popover } = useCustomerBell()
  const other = useOtherPondDanger(pondId)
  const cmds = usePumpCommands()
  const [picking, setPicking] = useState(false)

  const frame: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const open = (page: string) => navigate(`/pond/${pondId}/${page}`)
  const hero = heroText(view, live.now)
  const danger = view.level === 'bad' && view.online && view.dangerAlarm
  const why = whyOff(view, phoneOnline)

  return (
    <PageFrame
      title={name}
      subtitle={frame === 'ready' || frame === 'phoneOffline' ? statusLine(view) : undefined}
      onTitle={() => setPicking(true)}
      bell={bell}
      account={{ name: user?.firstName || user?.email || '', onClick: () => navigate('/settings') }}
      state={frame}
      onRetry={live.reload}
    >
      <div className="flex flex-col gap-3">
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
          level={!view.online ? 'off' : view.level === 'bad' ? 'bad' : view.level === 'ok' ? 'ok' : 'off'}
          title={hero.title}
          detail={hero.detail}
          action={danger ? { label: 'ดู', onClick: () => navigate(`/alerts/${danger.id}`) } : undefined}
        />
        <div className="grid grid-cols-2 gap-3">
          <div className="flex"><TempCard view={view} onOpen={open} /></div>
          <div className="flex"><PhCard view={view} onOpen={open} /></div>
          <div className="col-span-2 flex">
            <PumpCard
              view={view}
              checked={view.pump.action === 'stop'}
              busy={cmds.busy}
              off={why !== null}
              why={why}
              onSwitch={() => (view.pump.action === 'stop' ? cmds.openStop() : cmds.startJob('start'))}
              onOpen={() => open('pump')}
            />
          </div>
          <div className="flex"><CoolCard view={view} snapshot={live.snapshot} onOpen={() => open('cooling')} /></div>
          <div className="flex"><WashCard view={view} onOpen={() => open('wash')} /></div>
          <div className="col-span-2 flex"><PowerCardPond view={view} onOpen={() => open('power')} /></div>
        </div>
        <TempChartCard pondId={pondId} view={view} now={live.now} />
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
