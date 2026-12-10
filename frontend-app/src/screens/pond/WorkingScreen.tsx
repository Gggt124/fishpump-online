// Board ข10: waiting for the board to start the pump, step by step, with the
// border beam while it runs. Shows only what the board answered.
import { useEffect } from 'react'
import { Link, useParams } from 'react-router'
import { flowLimitSec, sawPumpOn, unlockProgress } from '@/pond/commands'
import { jobKey, markSawOn, settleFlow, useJob, type JobKind, type StepId } from '@/pond/jobs'
import { usePond } from '@/pond/usePond'
import { usePonds } from '@/pond/usePonds'
import { pondName } from '@/tb/queries'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { Icon } from '@/ui/legacy/Icon'
import { useMotionAllowed } from '@/settings/useDisplay'

const STEP_TEXT: Record<JobKind, Partial<Record<StepId, string>>> = {
  start: { start: 'ส่งคำสั่งเปิดปั๊มถึงบอร์ดแล้ว', flow: 'เช็กว่าน้ำไหลผ่านปั๊ม' },
  unlock: { ack: 'ส่งคำสั่งปลดล็อกถึงบอร์ดแล้ว', start: 'บอร์ดเปิดปั๊ม รอน้ำไหลเต็มท่อ', flow: 'เช็กว่าน้ำไหลผ่านปั๊ม' },
}

export function WorkingScreen() {
  const { deviceId = '', job = '' } = useParams()
  const kind: JobKind = job === 'unlock' ? 'unlock' : 'start'
  const key = jobKey(deviceId, kind)
  const j = useJob(key)
  const live = usePond(deviceId)
  const { ponds } = usePonds()
  const reduced = !useMotionAllowed()
  const pond = ponds.find((p) => p.id === deviceId)

  const limit = flowLimitSec(live.snapshot)

  useEffect(() => {
    if (!j || j.phase !== 'waiting_flow') return
    // a rest only counts once the pump was seen on after the command (the ack alone can flip locked to monitor)
    const sawOn = j.sawOn === true || sawPumpOn(live.snapshot, j.baseline)
    if (sawOn && !j.sawOn) markSawOn(key, j.id)
    const p = unlockProgress(live.snapshot, j.baseline, sawOn)
    if (p !== 'waiting') settleFlow(key, p)
  }, [j, live.snapshot, key])

  const title = kind === 'unlock' ? 'ปลดล็อกปั๊มน้ำ' : 'เปิดปั๊มน้ำ'
  const back = `/pond/${deviceId}`
  const running = j && (j.phase === 'sending' || j.phase === 'waiting_flow')
  const rested = j?.phase === 'done' && j.note === 'rested_no_flow'
  const headline = !j
    ? ''
    : rested
      ? 'ปั๊มเปิดแล้ว แต่ยังไม่เห็นน้ำไหล'
      : j.phase === 'done'
        ? 'ปั๊มน้ำทำงานแล้ว น้ำไหลปกติ'
        : j.phase === 'failed'
          ? 'ยังเปิดปั๊มไม่ได้'
          : kind === 'unlock'
            ? 'กำลังปลดล็อกปั๊มน้ำ'
            : 'กำลังเปิดปั๊มน้ำ'
  const sub = [pond ? pondName(pond) : null, running && limit !== null ? `ใช้เวลาไม่เกิน ${limit} วินาที` : null].filter(Boolean).join(' · ')

  return (
    <>
      <header className="appbar">
        <Link className="back" to={back} aria-label="กลับ" style={{ color: 'inherit' }}><Icon name="chevl" /></Link>
        <h1>{title}</h1>
      </header>
      <main className="body">
        {!j ? (
          <div className="empty">
            <h2>ไม่มีคำสั่งที่กำลังรอ</h2>
            <p>ดูสถานะปั๊มน้ำได้ที่หน้าบ่อ</p>
            <Link className="btn pri" to={back} style={{ textDecoration: 'none' }}>กลับไปหน้าบ่อ</Link>
          </div>
        ) : (
          <>
            <section className={running && !reduced ? 'card beam' : 'card'} aria-live="polite" style={{ gap: 18, padding: 24 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <span className={running && !reduced ? 'circ c56 pad pump rp' : 'circ c56 pad pump'}><Icon name="fan" size={30} /></span>
                <div>
                  <h2 style={{ fontSize: '1.3125rem', lineHeight: 1.3 }}>{headline}</h2>
                  {sub && <p style={{ color: 'var(--ink2)', fontSize: '1rem' }}>{sub}</p>}
                </div>
              </div>
              <ol className="ck">
                {j.steps.map((s) => (
                  <li key={s.id} className={s.state === 'failed' ? 'todo failed' : s.state}>
                    <span className="m">
                      {s.state === 'done' && <Icon name="check" size={18} />}
                      {s.state === 'now' && <Icon name="loader" size={20} />}
                      {s.state === 'failed' && <Icon name="x" size={18} />}
                    </span>
                    {s.state === 'now' ? <b style={{ fontWeight: 600 }}>{STEP_TEXT[kind][s.id]}</b> : STEP_TEXT[kind][s.id]}
                  </li>
                ))}
              </ol>
              {rested ? (
                <div className="note warn" role="status">
                  <Icon name="alert" size={22} />
                  <span>ปั๊มพักตามรอบก่อนเห็นน้ำไหล ถ้ารอบหน้าน้ำยังไม่ไหล บอร์ดจะหยุดปั๊มเอง ตรวจท่อและกรองไว้ก่อน</span>
                </div>
              ) : j.error ? (
                <div className="note bad" role="alert"><Icon name="alert" size={22} /><span>{j.error}</span></div>
              ) : (
                <div className="note">
                  <span style={{ color: 'var(--brand)' }}><Icon name="info" size={22} /></span>
                  <span>ถ้าน้ำยังไม่ไหล บอร์ดจะหยุดปั๊มเองแล้วบอกในหน้านี้ ปั๊มไม่เดินแห้งนานแน่นอน</span>
                </div>
              )}
              {!running && (
                <Link className={j.phase === 'done' && !rested ? 'btn pri' : 'btn sec'} to={back} style={{ textDecoration: 'none' }}>กลับไปหน้าบ่อ</Link>
              )}
            </section>
            {running && <p className="when" style={{ textAlign: 'center' }}>ปิดหน้านี้ได้ ผลจะขึ้นที่หน้าบ่อ</p>}
          </>
        )}
      </main>
      <BottomNav current="pond" />
    </>
  )
}
