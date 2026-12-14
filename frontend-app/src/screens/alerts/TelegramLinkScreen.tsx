import { useState } from 'react'
import { useNavigate } from 'react-router'
import { DetailFrame } from '@/app/frames'
import { useTelegramLinkPoll, useTelegramStatus } from '@/notify/useNotify'
import { useNotifyWrite } from '@/notify/useNotifyWrite'
import { Button } from '@/ui/Button'
import { Spinner } from '@/ui/Feedback'
import { KeyValueRow, List } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { StatusHero } from '@/ui/StatusHero'

export function TelegramLinkScreen() {
  const navigate = useNavigate()
  const tg = useTelegramStatus()
  const notifyWrite = useNotifyWrite()
  const [waiting, setWaiting] = useState(false)
  const [linkUrl, setLinkUrl] = useState<string | null>(null)
  const poll = useTelegramLinkPoll(waiting)

  const unavailable = tg.unavailable || poll.unavailable
  const isLinked = (waiting && poll.linked) || (!waiting && tg.state === 'linked')
  const username = poll.username ?? tg.username

  const startLink = async () => {
    const res = await notifyWrite.linkTelegram()
    if (!res) return
    setLinkUrl(res.url)
    setWaiting(true)
    window.open(res.url, '_blank', 'noopener,noreferrer')
  }

  return (
    <DetailFrame title="เชื่อม Telegram" backTo="/alerts/channels">
      <div className="al-stack">
        {unavailable ? (
          <>
            <Note level="info">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>
            <div>
              <Button variant="secondary" onClick={() => navigate('/alerts/channels')}>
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
            <div className="al-acts">
              <Button variant="secondary" icon="tg" busy={notifyWrite.busy} onClick={() => void notifyWrite.testTelegram()}>
                ส่งข้อความทดสอบ
              </Button>
              <Button variant="primary" onClick={() => navigate('/alerts/channels')}>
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
              <p><Phrases text="เปิดแชทบอท FishPump แล้วกด Start จากนั้นกลับมาดูหน้านี้" /></p>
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
          <>
            <List>
              <KeyValueRow label="ขั้นที่ 1" value="กดปุ่ม เปิด Telegram ด้านล่าง" />
              <KeyValueRow label="ขั้นที่ 2" value="กด Start ในแชทบอท FishPump" />
              <KeyValueRow label="ขั้นที่ 3" value="กลับมาที่หน้านี้จะเชื่อมให้อัตโนมัติ" />
            </List>
            <Button variant="primary" icon="tg" busy={notifyWrite.busy} onClick={() => void startLink()}>
              เปิด Telegram
            </Button>
          </>
        )}
      </div>
    </DetailFrame>
  )
}
