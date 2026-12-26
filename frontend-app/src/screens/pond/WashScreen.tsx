// Doc 3 6.6: the filter wash in detail. The board loops by itself (washes `wash_on`, rests `wash_off`); this page shows
// where it is and starts or stops that loop. Everything shown is what the board reports, never what was asked.
// On the phone a page of its own; on narrow and desk the Drawer over the overview.
import { useNavigate } from 'react-router'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useOnline } from '@/app/useOnline'
import { clockText, countdownText } from '@/domain/format'
import { washClock, washCycleText, washDuration, washStartText } from '@/domain/wash'
import { num } from '@/domain/values'
import { usePondLive } from '@/pond/usePondLive'
import { usePondReadOnly } from '@/pond/preview'
import { useWash } from '@/pond/useWash'
import { useWashDay } from '@/pond/useWashDay'
import { buzz, useDisplay } from '@/settings/useDisplay'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Icon } from '@/ui/Icon'
import { KeyValueRow, List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { StatusWord, type StatusLevel } from '@/ui/StatusWord'
import { oldLine } from './pondText'

const RING = 320.4 // the circumference of the ring (r 51)

const OFFLINE_NOTE = 'บอร์ดออฟไลน์ สั่งไม่ได้ตอนนี้ บอร์ดยังล้างตามรอบเอง'

export function WashScreen() {
  const live = usePondLive()
  const { pondId, view: pond, now } = live
  const wash = useWash(pondId)
  const phoneOnline = useOnline()
  const { display } = useDisplay()
  const { readOnly } = usePondReadOnly()
  const navigate = useNavigate()

  const frame: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const online = pond.online
  const { view, busy } = wash
  const day = useWashDay(pondId, now, view.onSec)
  // offline, the last report says nothing about now
  const state = online ? view.state : 'unknown'
  const { leftSec, onSec, offSec } = view
  // a wash or rest whose countdown ran out with no new report since: the board has moved on, we do not know to what
  const ranOut = online && (state === 'washing' || state === 'waiting') && leftSec === null && num(live.snapshot.telemetry.wash_countdown_sec) !== null
  const aged = oldLine(pond, phoneOnline, ranOut)
  // old values keep no countdown: a clock projected from them would read as now
  const left = online && !aged ? leftSec : null

  let word: { level: StatusLevel; text: string; icon?: 'pause' | 'clock' }
  let head: string
  if (!online) {
    word = { level: 'off', text: 'ไม่ทราบ' }
    head = pond.lastTs === null ? 'ยังไม่เคยได้รับข้อมูลจากบอร์ด' : `ค่าล่าสุด ${clockText(pond.lastTs)}`
  } else if (aged && state !== 'unknown') {
    word = { level: 'off', text: 'ค่าเก่า', icon: 'clock' }
    head = aged
  } else if (state === 'washing') {
    word = { level: 'ok', text: 'กำลังล้าง' }
    head = onSec !== null && offSec !== null ? `หยุดเองเมื่อครบ ${washDuration(onSec)} แล้วเว้น ${washDuration(offSec)}` : 'กำลังล้างกรอง'
  } else if (state === 'waiting') {
    word = { level: 'off', text: 'รอรอบถัดไป', icon: 'pause' }
    head = onSec !== null && offSec !== null ? washCycleText(onSec, offSec) : 'บอร์ดวนรอบล้างกรองเอง'
  } else if (state === 'stopped') {
    word = { level: 'off', text: 'หยุดรอบไว้' }
    head = 'ไม่ได้ล้างตามรอบตอนนี้'
  } else {
    word = { level: 'off', text: 'ไม่ทราบ' }
    head = 'ยังไม่มีข้อมูลล้างกรองจากบอร์ด'
  }

  // the fill is against the length of the phase it counts down, and only when that length is known
  const total = state === 'washing' ? onSec : state === 'waiting' ? offSec : null
  const frac = left === null ? 0 : total !== null ? Math.min(1, left / total) : 1
  const ring = left === null ? { value: '–', unit: '' } : washClock(left)
  const ringTone = !aged && left !== null && total !== null ? 'wash' : 'off'
  const ringLabel =
    left === null
      ? aged ? 'ค่าเก่า ไม่มีเวลานับถอยหลัง' : state === 'stopped' ? 'ไม่ได้ล้างตามรอบ ไม่มีเวลานับถอยหลัง' : 'ไม่มีเวลานับถอยหลัง'
      : `${aged ? 'ค่าเก่า ' : ''}${state === 'washing' ? 'เวลาล้างที่เหลือ' : 'เวลาถึงรอบถัดไป'} ${countdownText(left)}`

  const sendOff = !phoneOnline
  const press = (go: () => Promise<void>) => () => {
    if (readOnly) return
    buzz(display)
    void go()
  }

  // ---- รอบล้าง ----
  const next =
    aged ? '–'
      : state === 'stopped' ? 'หยุดอยู่'
      : state === 'waiting' && left !== null ? `${clockText(now + left * 1000)} · อีก ${countdownText(left)}`
        : state === 'washing' && left !== null && offSec !== null ? clockText(now + (left + offSec) * 1000)
          : '–'
  const startWord = view.startPhase === 'on' ? 'ล้างก่อน' : view.startPhase === 'off' ? 'เว้นก่อน' : '–'
  const autoWord = view.autoStart === null ? '–' : view.autoStart ? 'เปิด' : 'ปิด'

  return (
    <DetailFrame title="ล้างกรอง" subtitle={live.name} state={frame} onRetry={live.reload}>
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
              <StatusWord level={word.level} icon={word.icon}>{word.text}</StatusWord>
              <b className="phead"><Phrases text={head} /></b>
            </div>
          </div>
          {online && (state === 'washing' || state === 'waiting') && (
            <Button variant="secondary" icon="pause" busy={busy} busyText="กำลังส่งไปที่บอร์ด…" disabled={readOnly || sendOff} onClick={press(wash.stop)}>
              หยุดรอบล้างกรอง
            </Button>
          )}
          {online && state === 'stopped' && (
            <>
              <Button variant="primary" icon="play" busy={busy} busyText="กำลังส่งไปที่บอร์ด…" disabled={readOnly || sendOff} onClick={press(wash.start)}>
                เริ่มรอบล้างกรอง
              </Button>
              {view.startPhase !== null && onSec !== null && offSec !== null && (
                <span className="pcap"><Phrases text={washStartText(view.startPhase, onSec, offSec)} /></span>
              )}
              {!aged && (
              <Note>
                <span className="pbr"><Phrases text="ระหว่างหยุด บอร์ดไม่ล้างกรองตามรอบ จนกว่าจะกดเริ่มรอบอีกครั้ง" /></span>
                {view.autoStart === true && <span className="pbr"><Phrases text="ถ้าไฟดับแล้วกลับมา บอร์ดเริ่มรอบเอง" /></span>}
              </Note>
              )}
            </>
          )}
          {!online && <Note>{OFFLINE_NOTE}</Note>}
        </Card>

        <section aria-label="รอบล้าง">
          <SectionHeader title="รอบล้าง" note={aged ? (pond.lastTs === null ? 'ค่าเก่า' : `ค่าเก่า · ${clockText(pond.lastTs)}`) : undefined} />
          <List>
            <KeyValueRow label="ล้างครั้งละ" value={onSec === null ? '–' : washDuration(onSec)} numeric />
            <KeyValueRow label="เว้นระหว่างรอบ" value={offSec === null ? '–' : washDuration(offSec)} numeric />
            <KeyValueRow label="เริ่มรอบด้วย" value={startWord} />
            <KeyValueRow label="เริ่มรอบเองเมื่อไฟกลับมา" value={autoWord} />
            <KeyValueRow label="รอบถัดไป" value={next} numeric />
          </List>
          <List>
            <ListRow icon="timer" tone="wash" title="ตั้งเวลาล้างกรอง" detail="ล้างครั้งละกี่นาที เว้นนานเท่าไร" trailing={readOnly ? undefined : 'chevron'} onClick={readOnly ? undefined : () => navigate(`/settings/${pondId}/pump`)} />
          </List>
        </section>

        <section aria-label="วันนี้">
          <SectionHeader title="วันนี้" note="ตั้งแต่เที่ยงคืน" />
          {day.events.length === 0 ? (
            <p className="pcap pnone"><Phrases text="วันนี้ยังไม่มีการล้างกรอง" /></p>
          ) : (
            <ul className="lst jev">
              {day.events.map((e) => (
                <li key={`${e.kind}${e.ts}`} className="row">
                  <span className={e.kind === 'stop' ? 'rico idle' : 'rico'}>
                    <Icon name={e.kind === 'stop' ? 'pause' : 'wash'} size={22} style={e.kind === 'stop' ? 'line' : 'duo'} tone={e.kind === 'stop' ? undefined : 'wash'} />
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
      </div>
    </DetailFrame>
  )
}
