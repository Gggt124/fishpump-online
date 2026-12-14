import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useLayout } from '@/app/layout'
import { useNotifyPrefs } from '@/notify/useNotify'
import { useNotifyWrite } from '@/notify/useNotifyWrite'
import { AlertStrip } from '@/ui/AlertStrip'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Skeleton } from '@/ui/Feedback'
import { KeyValueRow, List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Switch } from '@/ui/Switch'

export function ChannelsTab() {
  const layout = useLayout()
  const navigate = useNavigate()
  const prefs = useNotifyPrefs()
  const notifyWrite = useNotifyWrite()
  const [confirmUnlink, setConfirmUnlink] = useState(false)

  if (prefs.unavailable) {
    return <Note level="info">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>
  }

  if (prefs.isLoading) {
    return (
      <div className="al-stack" aria-busy="true">
        <Skeleton w="100%" h={84} r={16} />
        <Skeleton w="100%" h={140} r={16} />
      </div>
    )
  }

  if (prefs.isError || !prefs.data) {
    return (
      <div className="al-stack">
        <Note level="bad">โหลดตั้งค่าแจ้งเตือนไม่สำเร็จ</Note>
        <div>
          <Button variant="secondary" size="sm" onClick={() => void prefs.refetch()}>
            ลองอีกครั้ง
          </Button>
        </div>
      </div>
    )
  }

  const me = prefs.data

  const controls = (
    <div className="al-stack">
      <section className="al-sec" aria-label="Telegram">
        <SectionHeader title="Telegram" />
        {me.telegram.state === 'none' && (
          <List>
            <ListRow
              icon="tg"
              tone="blue"
              title="ยังไม่ได้เชื่อม Telegram"
              detail="รับข้อความเตือนบนมือถือทันที"
              trailing={
                <Button variant="primary" size="sm" onClick={() => navigate('/alerts/telegram')}>
                  เชื่อม Telegram
                </Button>
              }
            />
          </List>
        )}
        {me.telegram.state === 'linked' && (
          <div className="al-stack">
            <List>
              <ListRow
                icon="tg"
                tone="guard"
                title={`เชื่อมแล้ว${me.telegram.username ? ` (@${me.telegram.username})` : ''}`}
                detail="พร้อมส่งข้อความแจ้งเตือน"
                trailing={<Badge level="ok">เชื่อมแล้ว</Badge>}
              />
            </List>
            <div className="al-acts">
              <Button variant="secondary" size="sm" busy={notifyWrite.busy} onClick={() => void notifyWrite.testTelegram()}>
                ส่งทดสอบ
              </Button>
              <Button variant="danger" size="sm" disabled={notifyWrite.busy} onClick={() => setConfirmUnlink(true)}>
                เลิกเชื่อม Telegram
              </Button>
            </div>
          </div>
        )}
        {me.telegram.state === 'broken' && (
          <AlertStrip
            level="warn"
            icon="tg"
            title="Telegram หลุด · ข้อความเตือนอาจส่งไม่ถึง"
            detail={me.telegram.username ? `บัญชี @${me.telegram.username} ส่งข้อความไม่ผ่าน กดเชื่อมใหม่` : 'กดเชื่อมใหม่เพื่อรับข้อความต่อ'}
            action={{ label: 'เชื่อมใหม่', onClick: () => navigate('/alerts/telegram') }}
          />
        )}
      </section>

      <section className="al-sec" aria-label="อีเมล">
        <SectionHeader title="อีเมล" />
        <List>
          <KeyValueRow label="อีเมล" value={me.email} />
        </List>
        <Note level="info">บัญชีนี้อ่านอย่างเดียว อยากเปลี่ยนอีเมลให้ติดต่อร้าน</Note>
      </section>

      <section className="al-sec" aria-label="ระดับที่ส่ง">
        <SectionHeader title="ระดับที่ส่ง" />
        <List>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rtx">
                <span className="rt">อันตราย</span>
                <span className="rd">ส่งทุกช่องทางเสมอ ปิดไม่ได้</span>
              </span>
            </div>
            <Switch label="แจ้งเตือนระดับอันตราย" checked locked onChange={() => {}} />
          </div>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rtx">
                <span className="rt">เตือน</span>
                <span className="rd">ค่าน้ำออกนอกช่วงหรือเครื่องผิดปกติ</span>
              </span>
            </div>
            <Switch
              label="แจ้งเตือนระดับเตือน"
              checked={me.levels.warning}
              disabled={notifyWrite.busy}
              onChange={(warning) => void notifyWrite.savePrefs({ levels: { warning } })}
            />
          </div>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rtx">
                <span className="rt">ข้อมูล</span>
                <span className="rd">บันทึกทั่วไป เช่น กลับมาปกติ</span>
              </span>
            </div>
            <Switch
              label="แจ้งเตือนระดับข้อมูล"
              checked={me.levels.info}
              disabled={notifyWrite.busy}
              onChange={(info) => void notifyWrite.savePrefs({ levels: { info } })}
            />
          </div>
        </List>
      </section>

      <section className="al-sec" aria-label="ช่วงเงียบ">
        <SectionHeader title="ช่วงเงียบ" />
        <List>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rtx">
                <span className="rt">{`ปิดเสียง ${me.quiet.from}–${me.quiet.to}`}</span>
                <span className="rd">ส่งแบบปิดเสียงตอนกลางคืน ยกเว้นระดับอันตราย</span>
              </span>
            </div>
            <Switch
              label={`ช่วงเงียบ ${me.quiet.from}–${me.quiet.to}`}
              checked={me.quiet.on}
              disabled={notifyWrite.busy}
              onChange={(on) => void notifyWrite.savePrefs({ quiet: { on, from: me.quiet.from, to: me.quiet.to } })}
            />
          </div>
        </List>
      </section>
    </div>
  )

  const preview = (
    <aside className="al-sec" aria-label="ตัวอย่างข้อความ Telegram">
      <SectionHeader title="ตัวอย่างข้อความ Telegram" />
      <div className="al-box al-stack">
        <b>FishPump Alert</b>
        <p><Phrases text="น้ำร้อนกว่าปกติ · บ่อหน้าบ้าน · 31.2° · ตั้งแต่ 21:44 น." /></p>
        <p><Phrases text={me.telegram.state === 'linked' ? `จะส่งเข้าแชท Telegram (@${me.telegram.username ?? 'เชื่อมแล้ว'})` : 'เชื่อม Telegram เพื่อรับข้อความแบบนี้บนมือถือทันที'} /></p>
      </div>
    </aside>
  )

  return (
    <>
      {layout === 'desk' ? (
        <div className="al-split">
          {controls}
          {preview}
        </div>
      ) : (
        controls
      )}

      <Dialog
        open={confirmUnlink}
        title="เลิกเชื่อม Telegram ไหม?"
        detail="จะไม่ได้รับข้อความแจ้งเตือนทาง Telegram อีก จนกว่าจะเชื่อมใหม่"
        confirm={{
          label: 'เลิกเชื่อม',
          variant: 'danger',
          busy: notifyWrite.busy,
          onClick: async () => {
            if (await notifyWrite.unlinkTelegram()) setConfirmUnlink(false)
          },
        }}
        cancel={{ label: 'ยกเลิก', onClick: () => setConfirmUnlink(false), disabled: notifyWrite.busy }}
      />
    </>
  )
}
