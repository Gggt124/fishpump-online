import { useState } from 'react'
import { useNavigate } from 'react-router'
import { DetailFrame } from '@/app/frames'
import { safeExternalUrl } from '@/app/safeFrom'
import { useSession } from '@/app/session'
import { useNotifyPrefs, useTelegramLinkPoll, useTelegramStatus } from '@/notify/useNotify'
import { useNotifyWrite } from '@/notify/useNotifyWrite'
import { Button } from '@/ui/Button'
import { Spinner } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { StatusHero } from '@/ui/StatusHero'

export function TelegramLinkScreen({
  backTo = '/alerts/channels',
  description = 'เรื่องอันตรายของบ่อจะเด้งถึงมือถือทันที แม้ไม่ได้เปิดแอป',
}: {
  backTo?: string
  description?: string
}) {
  const navigate = useNavigate()
  const { impersonation } = useSession()
  const tg = useTelegramStatus()
  const prefs = useNotifyPrefs()
  const notifyWrite = useNotifyWrite()
  const [waiting, setWaiting] = useState(false)
  const [linkUrl, setLinkUrl] = useState<string | null>(null)
  const poll = useTelegramLinkPoll(waiting)

  const unavailable = tg.unavailable || poll.unavailable
  const isLinked = (waiting && poll.linked) || (!waiting && tg.state === 'linked')
  const username = poll.username ?? tg.username
  const paused =
    !!prefs.data &&
    (!prefs.data.onlineEnabled || !prefs.data.channels.telegram.enabled || !prefs.data.channels.telegram.levels.critical)

  const startLink = async () => {
    const res = await notifyWrite.linkTelegram()
    if (!res) return
    const safeUrl = safeExternalUrl(res.url)
    if (!safeUrl) return
    setLinkUrl(safeUrl)
    setWaiting(true)
    window.open(safeUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <DetailFrame title="เชื่อม Telegram" backTo={backTo}>
      <div className="al-stack al-narrow">
        {impersonation && (
          <Note level="warn">
            {`กำลังจัดการบัญชีของ ${impersonation.label} — ระวังอย่าเชื่อม Telegram ส่วนตัวของคุณเข้าบัญชีลูกค้า`}
          </Note>
        )}
        {unavailable ? (
          <>
            <Note level="info">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>
            <div>
              <Button variant="secondary" onClick={() => navigate(backTo)}>
                กลับ
              </Button>
            </div>
          </>
        ) : isLinked ? (
          <>
            <StatusHero
              level="ok"
              title="เชื่อมแล้ว"
              detail={username ? `@${username} · พร้อมรับแจ้งเตือน` : 'พร้อมรับแจ้งเตือนทาง Telegram'}
            />
            {paused && (
              <Note level="warn">เชื่อมติดแล้ว แต่ตอนนี้ปิดรับแจ้งเตือนทาง Telegram อยู่</Note>
            )}
            <div className="al-acts">
              <Button variant="secondary" icon="tg" busy={notifyWrite.busy} onClick={() => void notifyWrite.testTelegram()}>
                ส่งข้อความทดสอบ
              </Button>
              <Button variant="primary" onClick={() => navigate(backTo)}>
                เสร็จ
              </Button>
            </div>
          </>
        ) : waiting && linkUrl ? (
          <>
            <div className="al-box al-stack">
              <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem' }}>
                <Spinner size={22} />
                <b><Phrases text="รอคุณกด Start ใน Telegram…" /></b>
              </div>
              <p><Phrases text="เปิดแชทบอทแจ้งเตือน แล้วกด Start จากนั้นกลับมาดูหน้านี้" /></p>
            </div>
            {poll.timedOut && <Note level="warn">หมดเวลารอ กดเปิด Telegram อีกครั้งเพื่อลองใหม่</Note>}
            <div className="al-acts">
              <a className="btn btns" href={linkUrl} target="_blank" rel="noopener noreferrer">
                เปิด Telegram อีกครั้ง
              </a>
              <Button variant="secondary" onClick={() => void poll.refetch()}>
                ตรวจตอนนี้
              </Button>
            </div>
          </>
        ) : (
          <section className="al-tg-hero">
            <div className="al-tg-top">
              <div className="al-tg-ico" aria-hidden="true">
                <Icon name="tg" size={34} style="duo" tone="blue" />
              </div>
              <h2>รับแจ้งเตือนทาง Telegram</h2>
              <p><Phrases text={description} /></p>
            </div>
            <ol className="al-ol">
              <li>
                <i>1</i>
                <span>กดปุ่มด้านล่าง แอปจะเปิด Telegram ให้</span>
              </li>
              <li>
                <i>2</i>
                <span>กด <b>Start</b> ในแชทกับบอทแจ้งเตือน</span>
              </li>
              <li>
                <i>3</i>
                <span>กลับมาที่หน้านี้จะเชื่อมให้อัตโนมัติ</span>
              </li>
            </ol>
            <Button variant="primary" icon="tg" busy={notifyWrite.busy} onClick={() => void startLink()}>
              เปิด Telegram
            </Button>
            <p className="al-tg-hint">
              <Phrases text="ยังไม่มี Telegram โหลดได้จาก App Store หรือ Play Store แล้วกลับมากดอีกครั้ง" />
            </p>
          </section>
        )}
      </div>
    </DetailFrame>
  )
}
