// Doc 3 6.3: the water pump in detail. On the phone a page of its own; on narrow and desk the Drawer over the overview.
// With `job` (the route working/:job on narrow and desk) the steps of that start take the place of the buttons (6.4).
import { useNavigate } from 'react-router'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useOnline } from '@/app/useOnline'
import { clockText, countdownText, durationText } from '@/domain/format'
import type { PondView } from '@/domain/pond'
import { bool, num, phaseOf, remainingSec } from '@/domain/values'
import { jobKey, useJob, type JobKind } from '@/pond/jobs'
import { usePondReadOnly } from '@/pond/preview'
import { usePondLive } from '@/pond/usePondLive'
import { usePumpCommands } from '@/pond/usePumpCommands'
import { usePumpDay } from '@/pond/usePumpDay'
import { useShopPhone } from '@/pond/useShopPhone'
import { buzz, useDisplay } from '@/settings/useDisplay'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Icon, type IconName } from '@/ui/Icon'
import { KeyValueRow, List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { StatusWord, type StatusLevel } from '@/ui/StatusWord'
import { CallShop } from './CallShop'
import { JobSteps } from './JobSteps'
import { BOARD_OFFLINE_NOTE, heroText, lockedSince, oldLine } from './pondText'
import { StopSheet } from './StopSheet'

const RING = 320.4 // the circumference of the ring (r 51)

type Cfg = Record<string, unknown>

function setTimes(cfg: Cfg | undefined, set: number): { on: number; off: number } | null {
  if (!cfg) return null
  const on = Number(cfg[`water_set${set}_on`] ?? cfg[`timer${set}_on_sec`])
  const off = Number(cfg[`water_set${set}_off`] ?? cfg[`timer${set}_off_sec`])
  return Number.isFinite(on) && Number.isFinite(off) && on > 0 && off > 0 ? { on, off } : null
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "12:40" and its unit, the way the ring's middle reads */
function ringText(sec: number): { value: string; unit: string } {
  const s = Math.max(0, Math.floor(sec))
  return s < 3600 ? { value: `${Math.floor(s / 60)}:${pad(s % 60)}`, unit: 'นาที' } : { value: `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}`, unit: 'ชม.' }
}

const EVENT_ICON: Record<'on' | 'off' | 'trip' | 'lock', IconName> = { on: 'pump', off: 'pause', trip: 'bad', lock: 'lock' }

const WORD: Record<PondView['pump']['level'], StatusLevel> = { ok: 'ok', warn: 'warn', bad: 'bad', idle: 'off', off: 'off' }
const WORD_ICON: Partial<Record<PondView['pump']['level'], IconName>> = { idle: 'pause' }

export function PumpScreen({ job }: { job?: JobKind }) {
  const live = usePondLive()
  const { pondId, view, now, snapshot } = live
  const t = snapshot.telemetry
  const navigate = useNavigate()
  const cmds = usePumpCommands()
  const phoneOnline = useOnline()
  const phone = useShopPhone()
  const day = usePumpDay(pondId, now, { locked: view.online && view.dryRunLocked, trips: num(t.dry_run_trips) })
  const { display } = useDisplay()
  const { readOnly } = usePondReadOnly()
  const running = useJob(jobKey(pondId, job ?? 'start'))
  // a start already on its way: its button waits, wherever the page is now (a second tap sends nothing)
  const starting = useJob(jobKey(pondId, 'start'))?.phase === 'sending'

  const frame: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const tile = view.pump
  const online = view.online
  const locked = online && view.dryRunLocked
  const sendOff = !phoneOnline
  // active but not current: the state words below are the last known, never "now"
  const aged = oldLine(view, phoneOnline)

  // ---- the ring and the words beside it ----
  const phase = phaseOf(t.pump_phase)
  const cycle = num(t.pump_cycle_sec)
  const cycleLeft = remainingSec(t.pump_countdown_sec, now)
  const resumeLeft = remainingSec(t.pump_resume_sec, now)
  const timedStop = online && !locked && tile.level === 'idle' && resumeLeft !== null && resumeLeft > 0
  const inCycle = online && !locked && !timedStop && (phase === 'on' || phase === 'off') && cycleLeft !== null && cycleLeft > 0
  const left = timedStop ? resumeLeft : inCycle ? cycleLeft : null
  // a timed stop sends only the time left, never its length: its ring is full and neutral, with the time in the middle
  const frac = aged || left === null ? 0 : timedStop ? 1 : cycle ? Math.min(1, left / cycle) : 1
  // old values keep no countdown on the ring: digits projected from them would read as now
  const ring = aged || left === null ? { value: '–', unit: locked && !aged ? 'ล็อก' : '' } : ringText(left)
  const ringTone = aged ? 'off' : locked ? 'bad' : online && tile.level === 'ok' ? 'ok' : 'off'
  const ringLabel = aged ? 'ค่าเก่า ไม่มีเวลานับถอยหลัง' : locked ? 'ปั๊มล็อกอยู่ ไม่มีเวลานับถอยหลัง' : left === null ? 'ไม่มีเวลานับถอยหลัง' : `${timedStop ? 'เวลาหยุดที่เหลือ' : 'เวลาที่เหลือของรอบ'} ${countdownText(left)}`

  const since = lockedSince(live.alarms)
  const lock = heroText(view, now, { trips: num(t.dry_run_trips), since })
  const stoppedOpen = online && tile.state === 'หยุดอยู่' && tile.action === 'start'
  const word = locked ? { level: 'bad' as const, text: 'ล็อกอยู่', icon: 'lock' as IconName } : !online ? { level: 'off' as const, text: 'ไม่ทราบ', icon: undefined } : { level: WORD[tile.level], text: tile.state, icon: WORD_ICON[tile.level] }
  const headText = aged ? aged : locked
    ? 'น้ำไม่ไหลผ่านปั๊ม'
    : !online
      ? view.lastTs === null ? 'ยังไม่เคยได้รับข้อมูลจากบอร์ด' : `ค่าล่าสุด ${clockText(view.lastTs)}`
      : timedStop ? `อีก ${countdownText(resumeLeft)}` : stoppedOpen ? 'หยุดจนกว่าจะสั่งเปิด' : tile.sub
  const subText = aged ? '' : locked
    ? lock.detail
    : timedStop ? tile.sub : stoppedOpen ? 'ปลาอาจขาดออกซิเจนถ้าหยุดนาน' : inCycle && phase === 'on' && tile.action === 'stop' ? 'แล้วเปิดใหม่ตามรอบเอง' : ''

  // ---- the cycle in use ----
  const cfg = snapshot.client.cfg_pump?.value as Cfg | undefined
  const set = num(t.pump_active_set)
  const times = set === 1 || set === 2 ? setTimes(cfg, set) : null
  const float = bool(t.float_high)
  const cycleNote = online && !aged && times && float !== null
    ? `รอบตอนนี้: เปิด ${durationText(times.on)} แล้วพัก ${durationText(times.off)} วนไปเรื่อยๆ ใช้ชุดเวลา ${set} เพราะลูกลอย${float ? 'ยกขึ้น' : 'อยู่ล่าง'}`
    : null

  // a broken meter's last watts stay on ThingsBoard: the view already left them out
  const powerW = online ? view.powerW.pump : null
  const powerText = powerW !== null ? `${Math.round(powerW)} W` : '–'
  const meterBroken = powerW === null && online && view.powerFault.pump
  const unlock = () => {
    if (readOnly) return
    buzz(display)
    cmds.startJob('unlock')
  }

  const checks = ['น้ำในบ่อท่วมปากท่อดูด', 'ตะกร้ากรองหน้าปั๊มไม่ตัน', 'วาล์วท่อดูดและท่อส่งเปิดอยู่']
  const trips = num(t.dry_run_trips)

  return (
    <DetailFrame title="ปั๊มน้ำ" subtitle={live.name} state={frame} onRetry={live.reload}>
      <div className="pstack">
        <Card>
          <div className="prow2">
            <div className={`prng ${ringTone}`} role="img" aria-label={ringLabel}>
              <svg viewBox="0 0 112 112" aria-hidden="true" focusable="false">
                <circle className="rtk" cx="56" cy="56" r="51" />
                <circle className="rfl" cx="56" cy="56" r="51" style={{ strokeDashoffset: (RING * (1 - frac)).toFixed(1) }} />
              </svg>
              <div className="rvl" aria-hidden="true">
                <b className="num">{ring.value}</b>
                {ring.unit && <small>{ring.unit}</small>}
              </div>
            </div>
            <div className="ptx2">
              <StatusWord level={aged ? 'off' : word.level} icon={aged ? 'clock' : word.icon}>{aged ? 'ค่าเก่า' : word.text}</StatusWord>
              {headText && <b className="phead"><Phrases text={headText} /></b>}
              {subText && <span className="pcap"><Phrases text={subText} /></span>}
            </div>
          </div>
          {cycleNote && <Note>{cycleNote}</Note>}
          {!job && online && !locked && tile.action === 'stop' && (
            <Button variant="secondary" icon="pause" busy={cmds.busy} busyText="กำลังส่งไปที่บอร์ด…" disabled={readOnly || sendOff} onClick={() => !readOnly && cmds.openStop()}>
              หยุดปั๊มน้ำ
            </Button>
          )}
          {!job && online && !locked && tile.action === 'start' && (
            <Button variant="primary" icon="play" busy={starting} busyText="กำลังส่งไปที่บอร์ด…" disabled={readOnly || sendOff} onClick={() => !readOnly && !starting && cmds.startJob('start')}>
              เปิดปั๊มน้ำ
            </Button>
          )}
          {!job && !online && <Note>{BOARD_OFFLINE_NOTE}</Note>}
        </Card>

        {job ? (
          <JobSteps kind={job} job={running} phone={phone} />
        ) : (
          locked && (
            <Card title="ปั๊มถูกล็อก" icon="lock" tone="bad" alarm>
              {aged && <span className="pcap"><Phrases text={`ค่าเก่า · ${aged}`} /></span>}
              <p className="plock">
                <Phrases
                  text={`${trips ? `กันเดินแห้งตัดปั๊ม ${trips} ครั้งติด` : 'กันเดินแห้งตัดปั๊มหลายครั้งติด'}เพราะน้ำไม่ไหลผ่านปั๊ม บอร์ดเลยล็อกไว้ไม่ให้ปั๊มพัง ก่อนปลดล็อก ดูให้แน่ใจว่า`}
                />
              </p>
              <ul className="pchk">
                {checks.map((c) => (
                  <li key={c}>
                    <Icon name="ok" size={20} style="duo" tone="guard" />
                    <span><Phrases text={c} /></span>
                  </li>
                ))}
              </ul>
              <Button variant="primary" pulse icon="unlock" disabled={readOnly || sendOff} onClick={unlock}>
                ปลดล็อกและเปิดปั๊ม
              </Button>
              <CallShop phone={phone} />
            </Card>
          )
        )}

        <section aria-label="วันนี้">
          <SectionHeader title="วันนี้" note="ตั้งแต่เที่ยงคืน" />
          <List>
            <KeyValueRow label="เปิดรวม" value={day.onSec === null ? '–' : durationText(day.onSec)} numeric />
            <KeyValueRow label="ไฟที่ใช้" value={day.kwh === null ? '–' : `${day.kwh.toFixed(1)} kWh`} numeric />
            <KeyValueRow label={aged ? 'กำลังไฟล่าสุด' : 'กำลังไฟตอนนี้'} value={meterBroken ? <StatusWord level="off">มิเตอร์ไม่ตอบ</StatusWord> : powerText} numeric />
            <KeyValueRow label="กันเดินแห้งตัดปั๊ม" value={day.trips === null ? '–' : `${day.trips} ครั้ง`} numeric />
          </List>
        </section>

        <section aria-label="เหตุการณ์ล่าสุด">
          <SectionHeader title="เหตุการณ์ล่าสุด" note="วันนี้" />
          {day.events.length === 0 ? (
            <p className="pcap pnone"><Phrases text="วันนี้ยังไม่มีการเปิดหรือหยุด" /></p>
          ) : (
            <ul className="lst jev">
              {day.events.map((e) => (
                <li key={`${e.kind}${e.ts}`} className="row">
                  <span className={e.kind === 'off' ? 'rico idle' : 'rico'}>
                    <Icon name={EVENT_ICON[e.kind]} size={22} style={e.kind === 'off' ? 'line' : 'duo'} tone={e.kind === 'on' ? 'pump' : e.kind === 'off' ? undefined : 'bad'} />
                  </span>
                  <span className="rtx">
                    <span className="rt">{e.what}</span>
                    {e.why && <span className="rd">{e.why}</span>}
                  </span>
                  <span className="rtail num pcap">{clockText(e.ts)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <List>
          <ListRow
            icon="timer"
            tone="pump"
            title="ตั้งเวลาปั๊ม"
            detail={times ? `ชุดเวลา ${set} · เปิด ${durationText(times.on)} · พัก ${durationText(times.off)}` : 'เวลาเปิดและเวลาพัก'}
            trailing={readOnly ? undefined : 'chevron'}
            onClick={readOnly ? undefined : () => navigate(`/settings/${pondId}/pump`)}
          />
          <ListRow
            icon="guard"
            tone="guard"
            title="กันปั๊มเดินแห้ง"
            detail="ร้านตั้งไว้ · ดูอย่างเดียว"
            trailing={readOnly ? undefined : 'chevron'}
            onClick={readOnly ? undefined : () => navigate(`/settings/${pondId}/guard`)}
          />
        </List>
      </div>
      <StopSheet
        open={cmds.stopOpen}
        onClose={cmds.closeStop}
        now={now}
        timed={(num(snapshot.client.contract_version) ?? 0) >= 2}
        onChoose={(choice) => {
          cmds.closeStop()
          void cmds.stop(choice)
        }}
      />
    </DetailFrame>
  )
}
