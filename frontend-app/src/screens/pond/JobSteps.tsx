// Doc 3 6.4: the steps of a start or an unlock, as the board answers them, and what they ended in.
// The phone page (WorkingScreen) and the computer's pump Drawer (PumpScreen) both show it.
import { useEffect } from 'react'
import { Link } from 'react-router'
import { useLayout } from '@/app/layout'
import { flowLimitSec, sawPumpOn } from '@/pond/commands'
import { REQUEST_BROKE, type Job, type JobKind, type StepState } from '@/pond/jobs'
import { usePondLive } from '@/pond/usePondLive'
import { Card } from '@/ui/Card'
import { Icon } from '@/ui/Icon'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Spinner } from '@/ui/Feedback'
import { useToast } from '@/ui/Toast'
import { CallShop } from './CallShop'
import { BOARD_OFFLINE_NOTE } from './pondText'

type StepKey = 'ack' | 'send' | 'accept' | 'open' | 'rise' | 'flow'
const NAME: Record<StepKey, string> = { ack: 'ปลดล็อก', send: 'ส่งคำสั่ง', accept: 'บอร์ดรับ', open: 'เปิดปั๊ม', rise: 'รอน้ำขึ้น', flow: 'น้ำไหลผ่าน' }

const STATE_WORD = { todo: 'รอ', now: 'กำลังทำ', done: 'เสร็จแล้ว', failed: 'ไม่สำเร็จ', paused: 'หยุดรอ' } as const
type Shown = keyof typeof STATE_WORD

// a job's "no reply" Toast shows once, even when the page around it is mounted again (a window crossing 768 px)
const toldJobs = new Set<number>()

/** The five steps of doc 3 6.4 (and ปลดล็อก in front of an unlock), told from what the job and the board have shown:
 *  the reply of the command, the pump seen on after it, and the flow check's end. */
function stepsOf(kind: JobKind, job: Job, sawOn: boolean): Array<{ key: StepKey; state: StepState }> {
  const st = (id: Job['steps'][number]['id']): StepState => job.steps.find((x) => x.id === id)?.state ?? 'todo'
  const start = st('start')
  const flow = st('flow')
  const waiting = job.phase === 'waiting_flow'
  const settled = job.phase === 'done'
  // an unknown end proves only the steps before it: เปิดปั๊ม only if the pump was seen on
  const unknown = job.phase === 'unknown'
  const flowFailed = flow === 'failed'
  // a failed command that never reached the board (no network, the request broke) fails ส่งคำสั่ง; one the board answered with an error fails บอร์ดรับ
  const lost = start === 'failed' && (job.errorCode === REQUEST_BROKE || job.errorCode === 'network')
  // a guard trip always means the pump ran; a timeout names a step only when the wait was watched whole: เปิดปั๊ม if the pump was never seen on, รอน้ำขึ้น if it was
  const riseFailed = flowFailed && (job.errorCode === 'stopped_again' || (sawOn && !job.gap))
  const openFailed = flowFailed && !riseFailed && !job.gap
  const out: Array<{ key: StepKey; state: StepState }> = []
  if (kind === 'unlock') out.push({ key: 'ack', state: st('ack') })
  out.push({ key: 'send', state: lost ? 'failed' : start !== 'todo' ? 'done' : 'todo' })
  out.push({ key: 'accept', state: lost ? 'todo' : start })
  const ran = start === 'done'
  out.push({ key: 'open', state: !ran ? 'todo' : openFailed ? 'failed' : (flowFailed && !riseFailed) || (unknown && !sawOn) ? 'todo' : waiting && !sawOn ? 'now' : 'done' })
  out.push({ key: 'rise', state: !ran ? 'todo' : riseFailed ? 'failed' : waiting && sawOn ? 'now' : settled && job.note !== 'rested_no_flow' ? 'done' : 'todo' })
  out.push({ key: 'flow', state: settled && job.note !== 'rested_no_flow' ? 'done' : 'todo' })
  return out
}

function Mark({ state }: { state: Shown }) {
  if (state === 'done') return <Icon name="ok" size={22} style="duo" tone="guard" />
  if (state === 'failed') return <Icon name="bad" size={22} style="duo" tone="bad" />
  if (state === 'now') return <Spinner size={20} />
  if (state === 'paused') return <Icon name="pause" size={22} />
  return <span className="jwait" />
}

export function JobSteps({ kind, job, phone }: { kind: JobKind; job: Job | undefined; phone: string | null }) {
  const live = usePondLive()
  const toast = useToast()
  const fullWidth = useLayout() === 'phone'
  const { pondId, name, view } = live
  const online = view.online

  const jobId = job?.id
  const noReply = job?.phase === 'failed' && job.errorCode === 'no_reply'
  useEffect(() => {
    if (!noReply || jobId === undefined || toldJobs.has(jobId)) return
    toldJobs.add(jobId)
    toast.show('บอร์ดไม่ตอบคำสั่ง ลองอีกครั้ง', { level: 'bad' })
  }, [noReply, jobId, toast])

  const back = `/pond/${pondId}`
  const backClass = (primary: boolean) => `btn ${primary ? 'btnp' : 'btns'}${fullWidth ? ' full' : ''}`
  if (!job) {
    return (
      <div className="pstack">
        <Card>
          <div className="jhead">
            <Icon name="info" size={28} />
            <div>
              <h2 className="jh">ไม่มีคำสั่งที่กำลังรอ</h2>
              <span className="pcap">ดูสถานะปั๊มน้ำได้ที่หน้าบ่อ</span>
            </div>
          </div>
        </Card>
        <Link className={backClass(false)} to={back}>กลับหน้าบ่อ</Link>
      </div>
    )
  }

  const running = job.phase === 'sending' || job.phase === 'waiting_flow'
  const rested = job.phase === 'done' && job.note === 'rested_no_flow'
  const ok = job.phase === 'done' && !rested
  const failed = job.phase === 'failed'
  const unknown = job.phase === 'unknown'
  const limit = flowLimitSec(live.snapshot)
  // an unknown end names only what was asked (the result card says it is unknown)
  const head = ok || rested ? 'เสร็จแล้ว' : failed ? 'ไม่สำเร็จ' : unknown ? (kind === 'unlock' ? 'ปลดล็อกปั๊ม' : 'เปิดปั๊มน้ำ')
    : kind === 'unlock' ? 'กำลังปลดล็อกปั๊ม' : 'กำลังเปิดปั๊มน้ำ'
  const sub = ok ? 'บอร์ดยืนยันครบทุกขั้น' : running && online ? 'บอร์ดทำทีละขั้น หน้านี้แสดงเฉพาะที่บอร์ดตอบมาแล้ว' : name
  // the pump counts as seen on only from a live board: an offline board's last values prove nothing
  const sawOn = job.sawOn === true || (online && job.phase === 'waiting_flow' && sawPumpOn(live.snapshot, job.baseline))
  // the board stopped answering: the steps wait, they do not move on or claim anything
  const steps = stepsOf(kind, job, sawOn).map((s) => ({ ...s, state: (s.state === 'now' && !online ? 'paused' : s.state) as Shown }))
  const failedKey = steps.find((s) => s.state === 'failed')?.key
  const subOf = (key: StepKey, state: Shown): string | null =>
    state === 'paused' ? 'หยุดรอ · บอร์ดไม่ตอบ' : key === 'rise' && limit !== null ? `ไม่เกิน ${limit} วินาที` : key === 'flow' ? 'กันเดินแห้งเฝ้าดูอยู่' : null

  return (
    <div className="pstack" aria-live="polite">
      <Card>
        <div className="jhead">
          <Icon name="pump" size={28} style="duo" tone={online ? 'pump' : 'off'} />
          <div>
            <h2 className="jh">{head}</h2>
            {sub && <span className="pcap"><Phrases text={sub} /></span>}
          </div>
        </div>
      </Card>

      <ol className="lst jsteps" aria-label="ขั้นตอน">
        {steps.map((s) => {
          const more = subOf(s.key, s.state)
          return (
            <li key={s.key} className="row jstep" data-state={s.state}>
              <span className="jmark"><Mark state={s.state} /></span>
              <span className="rtx">
                <span className="rt"><Phrases text={NAME[s.key]} /></span>
                {more && <span className="rd"><Phrases text={more} /></span>}
              </span>
              <span className="sr-only">{STATE_WORD[s.state]}</span>
            </li>
          )
        })}
      </ol>

      {ok && (
        <>
          <div className="jres ok" role="status">
            <h3 className="jrt"><Icon name="ok" size={22} style="duo" tone="guard" />ปั๊มทำงานแล้ว</h3>
            <p><Phrases text="น้ำไหลผ่านปั๊มปกติ กันเดินแห้งกลับมาเฝ้าแล้ว" /></p>
          </div>
          <Link className={backClass(true)} to={back}>กลับหน้าบ่อ</Link>
        </>
      )}
      {rested && (
        <>
          <div className="jres warn" role="status">
            <h3 className="jrt"><Icon name="warn" size={22} style="duo" tone="warn" />ปั๊มเปิดแล้ว แต่ยังไม่เห็นน้ำไหล</h3>
            <p><Phrases text="ปั๊มพักตามรอบก่อนเห็นน้ำไหล ถ้ารอบหน้าน้ำยังไม่ไหล บอร์ดจะหยุดปั๊มเอง ตรวจท่อและกรองไว้ก่อน" /></p>
          </div>
          <Link className={backClass(false)} to={back}>กลับหน้าบ่อ</Link>
        </>
      )}
      {failed && (
        <>
          <div className="jres bad" role="alert">
            <h3 className="jrt"><Icon name="bad" size={22} style="duo" tone="bad" />ยังเปิดปั๊มไม่ได้</h3>
            {failedKey && <p><Phrases text={`ขั้นที่พลาด · ${NAME[failedKey]}`} /></p>}
            {job.error && <p><Phrases text={job.error} /></p>}
          </div>
          <div className="jbtns">
            <CallShop phone={phone} />
            <Link className={backClass(false)} to={back}>กลับหน้าบ่อ</Link>
          </div>
        </>
      )}

      {unknown && (
        <>
          <div className="jres off" role="status">
            <h3 className="jrt"><Icon name="info" size={22} tone="off" />ไม่ทราบผล</h3>
            <p><Phrases text="แอปไม่ได้เฝ้าดูตอนบอร์ดทำงาน ดูสถานะปั๊มที่หน้าบ่อ" /></p>
          </div>
          <Link className={backClass(true)} to={back}>กลับหน้าบ่อ</Link>
        </>
      )}

      {!online && <Note>{BOARD_OFFLINE_NOTE}</Note>}
      <p className="pcap jfoot"><Phrases text="ออกจากหน้านี้ได้ บอร์ดทำต่อเอง ผลจะขึ้นที่หน้าบ่อและในแจ้งเตือน" /></p>
    </div>
  )
}
