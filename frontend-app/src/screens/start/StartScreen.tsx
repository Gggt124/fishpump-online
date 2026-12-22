import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { safeExternalUrl } from '@/app/safeFrom'
import { useTelegramLinkPoll, useTelegramStatus } from '@/notify/useNotify'
import { useNotifyWrite } from '@/notify/useNotifyWrite'
import { usePond } from '@/pond/usePond'
import { usePonds } from '@/pond/usePonds'
import { useDisplay } from '@/settings/useDisplay'
import { pondName } from '@/tb/queries'
import { Button } from '@/ui/Button'
import { Empty, Spinner } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { KeyValueRow, List } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { StatusHero } from '@/ui/StatusHero'

type Step = 1 | 2 | 3 | 4

function parseStep(raw: string | null): Step {
  if (raw === '2') return 2
  if (raw === '3') return 3
  if (raw === '4') return 4
  return 1
}

function StepBar({ step }: { step: Step }) {
  return (
    <div className="onb-prog">
      <div className="onb-bars" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`onb-bar${step > i ? ' done' : step === i ? ' on' : ''}`} />
        ))}
      </div>
      <span className="onb-stepnum">{step <= 3 ? `ขั้นที่ ${step} จาก 3` : 'พร้อมแล้ว'}</span>
    </div>
  )
}

function RangeSummary({ pondId, label }: { pondId: string; label: string }) {
  const live = usePond(pondId)
  const { temp, ph } = live.view
  const tempRange = `${temp.range[0].toFixed(1)}–${temp.range[1].toFixed(1)}°C`
  const phRange = `${ph.range[0].toFixed(1)}–${ph.range[1].toFixed(1)}`
  const tempNow = temp.value !== null ? `${temp.value.toFixed(1)} °C` : '–'
  const phNow = ph.value !== null ? ph.value.toFixed(1) : '–'

  return (
    <List>
      <KeyValueRow label="บ่อของคุณ" value={label} />
      <KeyValueRow label="ช่วงอุณหภูมิน้ำ" value={tempRange} numeric />
      <KeyValueRow label="อุณหภูมิตอนนี้" value={tempNow} numeric />
      <KeyValueRow label="ช่วงค่า pH" value={phRange} numeric />
      <KeyValueRow label="ค่า pH ตอนนี้" value={phNow} numeric />
    </List>
  )
}

function ReadyRangeText({ pondId }: { pondId: string }) {
  const live = usePond(pondId)
  const { temp, ph } = live.view
  return <KeyValueRow label="ช่วงปกติของน้ำ" value={`${temp.range[0].toFixed(1)}–${temp.range[1].toFixed(1)}° · pH ${ph.range[0].toFixed(1)}–${ph.range[1].toFixed(1)}`} numeric />
}

export function StartScreen() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const step = parseStep(params.get('step'))
  const { markOnboarded } = useDisplay()
  const { ponds } = usePonds()
  const pond = ponds[0] ?? null

  const tg = useTelegramStatus()
  const notifyWrite = useNotifyWrite()
  const [waiting, setWaiting] = useState(false)
  const [linkUrl, setLinkUrl] = useState<string | null>(null)
  const poll = useTelegramLinkPoll(waiting)

  const [skippedTg, setSkippedTg] = useState(false)
  const [testSent, setTestSent] = useState(false)
  const [testError, setTestError] = useState<string | null>(null)
  const [troubleshoot, setTroubleshoot] = useState(false)
  const [finishing, setFinishing] = useState(false)

  const unavailable = tg.unavailable || poll.unavailable
  const linked = (waiting && poll.linked) || (!waiting && tg.state === 'linked')
  const username = poll.username ?? tg.username

  const goStep = (s: Step) => {
    setParams(s === 1 ? {} : { step: String(s) }, { replace: true })
  }

  const startLink = async () => {
    const res = await notifyWrite.linkTelegram()
    if (!res) return
    const safeUrl = safeExternalUrl(res.url)
    if (!safeUrl) return
    setLinkUrl(safeUrl)
    setWaiting(true)
    window.open(safeUrl, '_blank', 'noopener,noreferrer')
  }

  const sendTest = async () => {
    setTestError(null)
    setTroubleshoot(false)
    const r = await notifyWrite.testTelegram()
    if (!r) return
    if (r.ok) {
      setTestSent(true)
    } else {
      setTestError('ส่งข้อความทดสอบไม่สำเร็จ ลองกดอีกครั้งหรือเช็กการเชื่อม Telegram')
    }
  }

  const finish = async () => {
    if (finishing) return
    setFinishing(true)
    try {
      await markOnboarded()
      navigate('/pond', { replace: true })
    } finally {
      setFinishing(false)
    }
  }

  return (
    <div className="onb-shell">
      <a className="skip" href="#main-content">
        ข้ามไปเนื้อหา
      </a>
      <header className="abar">
        <div className="abl" />
        <h1 className="atitle">เริ่มใช้งาน</h1>
        <div className="abr" />
      </header>
      <main id="main-content" className="shmain onb-main" tabIndex={-1}>
        <div className="onb-wrap">
          <StepBar step={step} />

          {step === 1 && (
            <section className="onb-card" aria-labelledby="onb-step-title">
              <div className="onb-hero">
                {!linked && (
                  <div className="onb-ico" aria-hidden="true">
                    <Icon name="tg" size={34} style="duo" tone="blue" />
                  </div>
                )}
                <h2 id="onb-step-title">รับแจ้งเตือนทาง Telegram</h2>
                <p>เรื่องอันตรายของบ่อจะเด้งถึงมือถือทันที แม้ไม่ได้เปิดแอป</p>
              </div>

              {unavailable ? (
                <>
                  <Note level="warn">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>
                  <div className="onb-acts">
                    <Button variant="primary" onClick={() => { setSkippedTg(true); goStep(2) }}>
                      ข้ามไปก่อน
                    </Button>
                  </div>
                </>
              ) : linked ? (
                <>
                  <StatusHero
                    level="ok"
                    title="เชื่อม Telegram แล้ว"
                    detail={username ? `เชื่อมแล้ว · ส่งเข้า @${username}` : 'เชื่อมแล้ว'}
                  />
                  <div className="onb-acts">
                    <Button variant="primary" onClick={() => goStep(2)}>
                      ต่อไป
                    </Button>
                  </div>
                </>
              ) : waiting && linkUrl ? (
                <>
                  <div className="onb-wait">
                    <Spinner size={22} />
                    <span>
                      <Phrases text="รอคุณกด Start ใน Telegram…" />
                    </span>
                  </div>
                  {poll.timedOut && <Note level="warn">หมดเวลารอ กดเปิด Telegram อีกครั้งเพื่อลองใหม่</Note>}
                  <div className="onb-acts">
                    <a className="btn btnp" href={linkUrl} target="_blank" rel="noopener noreferrer">
                      เปิด Telegram อีกครั้ง
                    </a>
                    <Button variant="secondary" onClick={() => void poll.refetch()}>
                      ตรวจตอนนี้
                    </Button>
                    <Button variant="link" onClick={() => { setSkippedTg(true); goStep(2) }}>
                      ข้ามไปก่อน
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <ol className="onb-ol">
                    <li>
                      <i>1</i>
                      <span>กด "เชื่อม Telegram" ด้านล่างเพื่อเปิดแชทบอท</span>
                    </li>
                    <li>
                      <i>2</i>
                      <span>
                        กด <b>Start</b> ในแชทกับบอทแจ้งเตือน
                      </span>
                    </li>
                    <li>
                      <i>3</i>
                      <span>กลับมาหน้านี้ ระบบจะเชื่อมให้อัตโนมัติ</span>
                    </li>
                  </ol>
                  <div className="onb-acts">
                    <Button variant="primary" icon="tg" busy={notifyWrite.busy} onClick={() => void startLink()}>
                      เชื่อม Telegram
                    </Button>
                    <Button variant="link" onClick={() => { setSkippedTg(true); goStep(2) }}>
                      ข้ามไปก่อน
                    </Button>
                  </div>
                </>
              )}
            </section>
          )}

          {step === 2 && (
            <section className="onb-card" aria-labelledby="onb-step-title">
              <div className="onb-hero">
                {linked && (
                  <div className="onb-ico" aria-hidden="true">
                    <Icon name="tg" size={34} style="duo" tone="blue" />
                  </div>
                )}
                <h2 id="onb-step-title">ลองส่งข้อความทดสอบ</h2>
                <p>ตรวจดูให้แน่ใจว่า Telegram ส่งเข้ามือถือคุณได้จริง</p>
              </div>

              {!linked ? (
                <>
                  {skippedTg && <Note level="warn">ถ้ายังไม่เชื่อม เรื่องอันตรายจะส่งทาง email อย่างเดียว</Note>}
                  <Empty
                    icon="tg"
                    tone="idle"
                    title="ยังไม่ได้เชื่อม Telegram"
                    detail="คุณสามารถกลับไปเชื่อมตอนนี้ หรือเชื่อมภายหลังที่ตั้งค่าแจ้งเตือน"
                  />
                  <div className="onb-acts">
                    <Button variant="primary" onClick={() => goStep(1)}>
                      กลับไปเชื่อม
                    </Button>
                    <Button variant="link" onClick={() => goStep(3)}>
                      ข้ามไปก่อน
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="onb-bubble">
                    <strong>Drum filter · ข้อความทดสอบ</strong>
                    <span>{username ? `ส่งถึง @${username} พร้อมรับแจ้งเตือนจากบ่อแล้ว` : 'พร้อมรับแจ้งเตือนจากบ่อแล้ว'}</span>
                  </div>
                  {testError && <Note level="bad">{testError}</Note>}
                  {troubleshoot && (
                    <Note level="info">เปิดแชตกับบอทแจ้งเตือน แล้วกด Start อีกรอบ หรือเช็กว่าไม่ได้ปิดเสียงแชต</Note>
                  )}
                  {testSent ? (
                    <>
                      <p className="onb-ask">ได้รับข้อความแล้วไหม?</p>
                      <div className="onb-acts">
                        <Button variant="primary" onClick={() => goStep(3)}>
                          ได้รับแล้ว
                        </Button>
                        <Button variant="secondary" onClick={() => setTroubleshoot(true)}>
                          ยังไม่ได้รับ
                        </Button>
                        <Button variant="link" busy={notifyWrite.busy} onClick={() => void sendTest()}>
                          ส่งทดสอบอีกครั้ง
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="onb-acts">
                      <Button variant="primary" icon="tg" busy={notifyWrite.busy} onClick={() => void sendTest()}>
                        ส่งข้อความทดสอบ
                      </Button>
                      <Button variant="link" onClick={() => goStep(3)}>
                        ข้ามไปก่อน
                      </Button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {step === 3 && (
            <section className="onb-card" aria-labelledby="onb-step-title">
              <div className="onb-hero">
                <div className="onb-ico" aria-hidden="true">
                  <Icon name="temp" size={34} style="duo" tone="temp" />
                </div>
                <h2 id="onb-step-title">ดูช่วงปกติของน้ำ</h2>
                <p>แอปจะเตือนเมื่ออุณหภูมิหรือค่า pH ออกนอกช่วงนี้นานเกิน 5 นาที</p>
              </div>

              {pond ? (
                <RangeSummary pondId={pond.id} label={pondName(pond)} />
              ) : (
                <Note level="info">ยังไม่พบบ่อในบัญชี สามารถตั้งช่วงปกติได้ที่หน้าตั้งค่าภายหลัง</Note>
              )}

              <div className="onb-acts">
                <Button variant="primary" onClick={() => goStep(4)}>
                  ใช้ช่วงนี้
                </Button>
                {pond && (
                  <Button variant="secondary" onClick={() => navigate(`/settings/${pond.id}/safe?from=/start`)}>
                    แก้ช่วง
                  </Button>
                )}
              </div>
            </section>
          )}

          {step === 4 && (
            <section className="onb-card" aria-labelledby="onb-step-title">
              <div className="onb-hero">
                <div className="onb-ico ok" aria-hidden="true">
                  <Icon name="ok" size={34} style="duo" tone="guard" />
                </div>
                <h2 id="onb-step-title">พร้อมแล้ว</h2>
                <p>เริ่มติดตามสถานะบ่อและควบคุมอุปกรณ์ได้ทันที</p>
              </div>

              <List>
                <KeyValueRow
                  label="แจ้งเตือน Telegram"
                  value={linked ? (username ? `เชื่อมแล้ว · @${username}` : 'เชื่อมแล้ว') : 'ยังไม่เชื่อม'}
                />
                {pond && <ReadyRangeText pondId={pond.id} />}
              </List>

              <div className="onb-acts">
                <Button variant="primary" busy={finishing} onClick={() => void finish()}>
                  ไปหน้าบ่อ
                </Button>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
