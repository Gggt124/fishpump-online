// Doc 3 6.4: the steps of a start or an unlock, as the board answers them, and what they ended in.
// The phone page (WorkingScreen) and the computer's pump Drawer (PumpScreen) both show it.
import { useEffect } from 'react'
import { Link } from 'react-router'
import { useLayout } from '@/app/layout'
import { flowLimitSec, sawPumpOn, unlockProgress } from '@/pond/commands'
import { jobKey, markSawOn, settleFlow, type Job, type JobKind, type StepId } from '@/pond/jobs'
import { usePondLive } from '@/pond/usePondLive'
import { Card } from '@/ui/Card'
import { Icon } from '@/ui/Icon'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Spinner } from '@/ui/Feedback'
import { useToast } from '@/ui/Toast'
import { CallShop } from './CallShop'
import { BOARD_OFFLINE_NOTE } from './pondText'

const LABEL: Record<JobKind, Partial<Record<StepId, string>>> = {
  start: { start: 'ส่งคำสั่งเปิดปั๊มถึงบอร์ดแล้ว', flow: 'เช็กว่าน้ำไหลผ่านปั๊ม' },
  unlock: { ack: 'ส่งคำสั่งปลดล็อกถึงบอร์ดแล้ว', start: 'บอร์ดเปิดปั๊ม รอน้ำไหลเต็มท่อ', flow: 'เช็กว่าน้ำไหลผ่านปั๊ม' },
}

const STATE_WORD = { todo: 'รอ', now: 'กำลังทำ', done: 'เสร็จแล้ว', failed: 'ไม่สำเร็จ', paused: 'หยุดรอ' } as const
type Shown = keyof typeof STATE_WORD

// a job's "no reply" Toast shows once, even when the page around it is mounted again (a window crossing 768 px)
const toldJobs = new Set<number>()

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
  const key = jobKey(pondId, kind)
  const online = view.online

  // The flow check lives here, not in a page: whichever page shows the steps, the job is judged by the same code.
  useEffect(() => {
    if (!job || job.phase !== 'waiting_flow' || !online) return
    // a rest only counts once the pump was seen on after the command (the ack alone can flip locked to monitor)
    const sawOn = job.sawOn === true || sawPumpOn(live.snapshot, job.baseline)
    if (sawOn && !job.sawOn) markSawOn(key, job.id)
    const p = unlockProgress(live.snapshot, job.baseline, sawOn)
    if (p !== 'waiting') settleFlow(key, p)
  }, [job, live.snapshot, key, online])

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
  const limit = flowLimitSec(live.snapshot)
  const head = ok || rested ? 'เสร็จแล้ว' : failed ? 'ไม่สำเร็จ' : kind === 'unlock' ? 'กำลังปลดล็อกปั๊ม' : 'กำลังเปิดปั๊มน้ำ'
  const sub = [name, running && online && limit !== null ? `ใช้เวลาไม่เกิน ${limit} วินาที` : null].filter(Boolean).join(' · ')
  // the board stopped answering: the steps wait, they do not move on or claim anything
  const shown = (s: Job['steps'][number]): Shown => (s.state === 'now' && !online ? 'paused' : s.state)
  const failedLabel = LABEL[kind][job.steps.find((s) => s.state === 'failed')?.id ?? 'flow']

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
        {job.steps.map((s) => {
          const state = shown(s)
          return (
            <li key={s.id} className="row jstep" data-state={state}>
              <span className="jmark"><Mark state={state} /></span>
              <span className="rtx"><span className="rt"><Phrases text={LABEL[kind][s.id] ?? ''} /></span></span>
              <span className="sr-only">{STATE_WORD[state]}</span>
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
            {failedLabel && <p><Phrases text={`ขั้นที่พลาด · ${failedLabel}`} /></p>}
            {job.error && <p><Phrases text={job.error} /></p>}
          </div>
          <div className="jbtns">
            <CallShop phone={phone} />
            <Link className={backClass(false)} to={back}>กลับหน้าบ่อ</Link>
          </div>
        </>
      )}

      {!online && <Note>{BOARD_OFFLINE_NOTE}</Note>}
      <p className="pcap jfoot"><Phrases text="ออกจากหน้านี้ได้ บอร์ดทำต่อเอง ผลจะขึ้นที่หน้าบ่อและในแจ้งเตือน" /></p>
    </div>
  )
}
