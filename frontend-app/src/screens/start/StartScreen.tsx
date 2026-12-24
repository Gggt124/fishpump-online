import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useLayout } from '@/app/layout'
import { safeExternalUrl } from '@/app/safeFrom'
import { useTelegramLinkPoll, useTelegramStatus } from '@/notify/useNotify'
import { useNotifyWrite } from '@/notify/useNotifyWrite'
import type { ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { Button } from '@/ui/Button'
import { Empty, Spinner } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { KeyValueRow, List } from '@/ui/List'
import { NAV_STYLE_LABELS, NavStylePicker } from '@/ui/NavStylePicker'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Segmented } from '@/ui/Segmented'
import { StatusHero } from '@/ui/StatusHero'

type Step = 1 | 2 | 3 | 4

const UNLINKED_WARN = 'ยังไม่ได้เชื่อม Telegram — เรื่องสำคัญจะส่งตามช่องทางอื่นที่เปิดไว้ (เช่น Email) เชื่อมภายหลังได้ในตั้งค่า'

const THEME_OPTIONS: Array<{ value: ThemeChoice; text: string }> = [
  { value: 'light', text: 'สว่าง' },
  { value: 'dark', text: 'มืด' },
  { value: 'system', text: 'ตามมือถือ' },
]

const THEME_LABELS: Record<ThemeChoice, string> = {
  light: 'สว่าง',
  dark: 'มืด',
  system: 'ตามมือถือ',
}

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

export function StartScreen() {
  const layout = useLayout()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const step = parseStep(params.get('step'))
  const { display, save, markOnboarded } = useDisplay()

  const tg = useTelegramStatus()
  const notifyWrite = useNotifyWrite()
  const [waiting, setWaiting] = useState(false)
  const [linkUrl, setLinkUrl] = useState<string | null>(null)
  const poll = useTelegramLinkPoll(waiting)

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
                <div className="onb-ico" aria-hidden="true">
                  <Icon name="palette" size={34} style="duo" tone="blue" />
                </div>
                <h2 id="onb-step-title">เลือกหน้าตาแอป</h2>
                <p>เลือกสไตล์เมนูมือถือและธีมที่เหมาะกับเครื่องของคุณ</p>
              </div>

              <div className="st-fld">
                <span className="st-flb">รูปแบบเมนูมือถือ</span>
                <NavStylePicker value={display.navStyle} onChange={(navStyle) => void save({ navStyle })} />
              </div>

              <div className="st-fld">
                <span className="st-flb">ธีม</span>
                <Segmented label="ธีม" value={display.theme} options={THEME_OPTIONS} onChange={(theme) => void save({ theme })} />
              </div>

              {layout !== 'phone' && <Note level="info">รูปแบบเมนูมีผลเมื่อเปิดบนมือถือเท่านั้น</Note>}
              <p className="st-hint">เปลี่ยนทีหลังได้ตลอดที่ หน้าตาแอป</p>

              <div className="onb-acts">
                <Button variant="primary" onClick={() => goStep(2)}>
                  ต่อไป
                </Button>
                <Button variant="link" onClick={() => goStep(2)}>
                  ข้าม ใช้ค่าเริ่มต้น
                </Button>
              </div>
            </section>
          )}

          {step === 2 && (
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
                    <Button variant="primary" onClick={() => goStep(4)}>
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
                    <Button variant="primary" onClick={() => goStep(3)}>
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
                    <Button variant="link" onClick={() => goStep(4)}>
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
                    <Button variant="link" onClick={() => goStep(4)}>
                      ข้ามไปก่อน
                    </Button>
                  </div>
                </>
              )}
            </section>
          )}

          {step === 3 && (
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
                  <Note level="warn">{UNLINKED_WARN}</Note>
                  <Empty
                    icon="tg"
                    tone="idle"
                    title="ยังไม่ได้เชื่อม Telegram"
                    detail="คุณสามารถกลับไปเชื่อมตอนนี้ หรือเชื่อมภายหลังที่ตั้งค่าแจ้งเตือน"
                  />
                  <div className="onb-acts">
                    <Button variant="primary" onClick={() => goStep(2)}>
                      กลับไปเชื่อม
                    </Button>
                    <Button variant="link" onClick={() => goStep(4)}>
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
                        <Button variant="primary" onClick={() => goStep(4)}>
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
                      <Button variant="link" onClick={() => goStep(4)}>
                        ข้ามไปก่อน
                      </Button>
                    </div>
                  )}
                </>
              )}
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

              {!linked && <Note level="warn">{UNLINKED_WARN}</Note>}

              <List>
                <KeyValueRow label="รูปแบบเมนูมือถือ" value={NAV_STYLE_LABELS[display.navStyle]} />
                <KeyValueRow label="ธีม" value={THEME_LABELS[display.theme]} />
                <KeyValueRow
                  label="แจ้งเตือน Telegram"
                  value={linked ? (username ? `เชื่อมแล้ว · @${username}` : 'เชื่อมแล้ว') : 'ยังไม่เชื่อม'}
                />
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
