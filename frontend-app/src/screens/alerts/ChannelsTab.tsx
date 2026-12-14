import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useLayout } from '@/app/layout'
import { useNotifyPrefs } from '@/notify/useNotify'
import { useNotifyWrite } from '@/notify/useNotifyWrite'
import { AlertStrip } from '@/ui/AlertStrip'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Skeleton } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { List, ListRow, SectionHeader } from '@/ui/List'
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
      <section className="al-sec" aria-label="ส่งแจ้งเตือนทางไหน">
        <SectionHeader title="ส่งแจ้งเตือนทางไหน" />
        <List>
          {me.telegram.state === 'none' && (
            <ListRow
              icon="tg"
              tone="blue"
              title="Telegram · ช่องทางหลัก"
              detail={
                <span className="al-rdcol">
                  <span>ยังไม่ได้เชื่อม Telegram</span>
                  <span>รับข้อความเตือนบนมือถือทันที</span>
                </span>
              }
              trailing={
                <Button variant="primary" size="sm" onClick={() => navigate('/alerts/telegram')}>
                  เชื่อม Telegram
                </Button>
              }
            />
          )}
          {me.telegram.state === 'linked' && (
            <>
              <ListRow
                icon="tg"
                tone="blue"
                title="Telegram · ช่องทางหลัก"
                detail={<span>{`เชื่อมแล้ว${me.telegram.username ? ` (@${me.telegram.username})` : ''}`}</span>}
                trailing={
                  <Button variant="link" size="sm" busy={notifyWrite.busy} onClick={() => void notifyWrite.testTelegram()}>
                    ส่งทดสอบ
                  </Button>
                }
              />
              <button
                type="button"
                className="row act al-danger-row"
                disabled={notifyWrite.busy}
                onClick={() => setConfirmUnlink(true)}
              >
                <span className="rico" aria-hidden="true" />
                <span className="rtx">
                  <span className="rt">เลิกเชื่อม Telegram</span>
                </span>
              </button>
            </>
          )}
          {me.telegram.state === 'broken' && (
            <div style={{ padding: '.625rem' }}>
              <AlertStrip
                level="warn"
                icon="tg"
                title="Telegram หลุด · ข้อความเตือนอาจส่งไม่ถึง"
                detail={me.telegram.username ? `บัญชี @${me.telegram.username} ส่งข้อความไม่ผ่าน กดเชื่อมใหม่` : 'กดเชื่อมใหม่เพื่อรับข้อความต่อ'}
                action={{ label: 'เชื่อมใหม่', onClick: () => navigate('/alerts/telegram') }}
              />
            </div>
          )}
          <ListRow
            icon="mail"
            tone="blue"
            title="Email · ช่องทางสำรอง"
            detail={
              <span className="al-rdcol">
                <span>{me.email}</span>
                <span>ส่งซ้ำเฉพาะเรื่องอันตราย</span>
              </span>
            }
          />
        </List>
        <p className="al-cap"><Phrases text="email ใช้อันเดียวกับที่เข้าระบบ ถ้าจะเปลี่ยน ติดต่อร้าน" /></p>
      </section>

      <section className="al-sec" aria-label="เรื่องระดับไหนบ้าง">
        <SectionHeader title="เรื่องระดับไหนบ้าง" note="ใช้กับทุกช่องทาง" />
        <List>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rico"><Icon name="bad" size={22} style="duo" tone="bad" /></span>
              <span className="rtx">
                <span className="rt">อันตราย</span>
                <span className="rd">ส่งทุกช่องทางเสมอ ปิดไม่ได้</span>
              </span>
            </div>
            <Switch label="แจ้งเตือนระดับอันตราย" checked locked onChange={() => {}} />
          </div>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rico"><Icon name="warn" size={22} style="duo" tone="warn" /></span>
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
              <span className="rico"><Icon name="info" size={22} style="duo" tone="blue" /></span>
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
              <span className="rico"><Icon name="moon" size={22} style="duo" tone="cool" /></span>
              <span className="rtx">
                <span className="rt">{`ช่วงเงียบ ${me.quiet.from}–${me.quiet.to}`}</span>
                <span className="rd">Telegram ส่งแบบไม่มีเสียงตอนกลางคืน ยกเว้นระดับอันตราย</span>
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
      <div className="al-box al-tgprev">
        <span className="al-cap" style={{ margin: 0 }}>ข้อความแบบนี้จะเด้งเข้า Telegram ทันทีที่มีเรื่อง</span>
        <div className="al-tgb">
          <b className="bad">อันตราย · บ่อหน้าบ้าน</b>
          <br />
          <b>น้ำร้อน 31.2° เกินช่วงปกติ 24–28°</b>
          <br />
          บอร์ดทำแล้ว: สั่งชิลเลอร์เต็มแรง และเปิดปั๊มค้างไว้
          <br />
          ควรทำ: ดูว่าชิลเลอร์มีลมเย็นออกไหม ถ้าไม่ลดใน 30 นาที โทรหาช่าง
        </div>
        <span className="al-tgk">ดูในแอป</span>
        <div className="al-tgb">
          <b className="warn">เตือน · บ่อหลังบ้าน</b>
          <br />
          pH 8.4 สูงกว่าช่วงปกติ 7.0–8.2 นาน 5 นาที
        </div>
        <p className="al-cap">
          <Phrases text={me.telegram.state === 'linked' ? `ส่งเข้า @${me.telegram.username ?? 'Telegram'} · เรื่องอันตรายส่ง email ซ้ำด้วยเสมอ` : 'เรื่องอันตรายส่ง email ซ้ำด้วยเสมอ · ช่วงเงียบส่งแบบไม่มีเสียง ยกเว้นอันตราย'} />
        </p>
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
