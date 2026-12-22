import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useLayout } from '@/app/layout'
import type {
  NotifyMe,
  PondNotifyOverride,
  PondNotifyOverrideInput,
  RuleOwnerKey,
  SeverityKey,
} from '@/notify/client'
import { useNotifyPrefs, usePondNotifyPrefs } from '@/notify/useNotify'
import { useNotifyWrite } from '@/notify/useNotifyWrite'
import { useShopPonds } from '@/shop/useShopPonds'
import { pondName } from '@/tb/queries'
import { AlertStrip } from '@/ui/AlertStrip'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Skeleton } from '@/ui/Feedback'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Segmented } from '@/ui/Segmented'
import { Sheet } from '@/ui/Sheet'
import { Switch } from '@/ui/Switch'

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const LED_BUZZER_NOTE = 'ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง'

type ConfirmState = {
  title: string
  detail: string
  confirmLabel: string
  variant: 'danger' | 'primary'
  run: () => Promise<void>
}

function hasActiveCritical(me: NotifyMe): boolean {
  return (
    (me.channels.telegram.enabled && me.channels.telegram.levels.critical) ||
    (me.channels.email.enabled && me.channels.email.levels.critical)
  )
}

function globalSupportsLevel(me: NotifyMe, key: SeverityKey): boolean {
  if (key === 'critical') return hasActiveCritical(me)
  return me.channels.email.enabled && me.channels.email.levels[key]
}

function prefillPondDraft(me: NotifyMe): PondNotifyOverrideInput {
  return {
    enabled: me.defaultPondEnabled,
    levels: {
      critical: globalSupportsLevel(me, 'critical'),
      warning: globalSupportsLevel(me, 'warning'),
      info: globalSupportsLevel(me, 'info'),
    },
    ruleOwners: { ...me.ruleOwners },
  }
}

const OWNER_META: Array<{ key: RuleOwnerKey; title: string; detail: string; icon: IconName; tone: Tone }> = [
  { key: 'system', title: 'กฎระบบ', detail: 'เช่น ปั๊มเดินแห้งหรือบอร์ดล็อกอัตโนมัติ', icon: 'guard', tone: 'guard' },
  { key: 'shop', title: 'กฎจากร้าน', detail: 'กฎที่ทีมร้านตั้งให้บ่อนี้', icon: 'shop', tone: 'blue' },
  { key: 'range', title: 'ช่วงปลอดภัย (อุณหภูมิ / pH)', detail: 'กฎช่วงปกติที่ตั้งไว้ให้บ่อ', icon: 'tune', tone: 'temp' },
  { key: 'customer', title: 'กฎที่ลูกค้าตั้งเอง', detail: 'ปิดไว้เพื่อลดเสียงรบกวนจากกฎส่วนตัวลูกค้า', icon: 'user', tone: 'idle' },
]

const LEVEL_META: Array<{ key: SeverityKey; title: string; detail: string; icon: IconName; tone: Tone }> = [
  { key: 'critical', title: 'อันตราย', detail: 'เรื่องด่วนที่ต้องรีบตรวจ', icon: 'bad', tone: 'bad' },
  { key: 'warning', title: 'เตือน', detail: 'ค่าน้ำออกนอกช่วงหรือเครื่องผิดปกติ', icon: 'warn', tone: 'warn' },
  { key: 'info', title: 'ข้อมูล', detail: 'บันทึกทั่วไป เช่น กลับมาปกติ', icon: 'info', tone: 'blue' },
]

export function NotifyPrefsSections({
  audience,
  telegramTo,
}: {
  audience: 'customer' | 'shop'
  telegramTo: string
}) {
  const layout = useLayout()
  const navigate = useNavigate()
  const isShop = audience === 'shop'
  const prefs = useNotifyPrefs()
  const pondPrefs = usePondNotifyPrefs(isShop)
  const notifyWrite = useNotifyWrite()
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null)
  const [quietFrom, setQuietFrom] = useState('')
  const [quietTo, setQuietTo] = useState('')
  const [quietError, setQuietError] = useState<string | null>(null)
  const quietTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [editingPond, setEditingPond] = useState<{ id: string; name: string } | null>(null)

  const me = prefs.data
  useEffect(() => {
    if (!me) return
    setQuietFrom(me.quiet.from)
    setQuietTo(me.quiet.to)
    setQuietError(null)
  }, [me?.quiet.from, me?.quiet.to])

  useEffect(() => {
    return () => {
      if (quietTimerRef.current) clearTimeout(quietTimerRef.current)
    }
  }, [])

  if (prefs.unavailable) {
    return <Note level="info">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>
  }

  if (prefs.isLoading) {
    return (
      <div className="al-stack" aria-busy="true">
        <Skeleton w="100%" h={84} r={16} />
        <Skeleton w="100%" h={180} r={16} />
      </div>
    )
  }

  if (prefs.isError || !me) {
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

  const askConfirm = (next: ConfirmState) => setConfirmState(next)

  const handleMasterToggle = (next: boolean) => {
    if (!next && hasActiveCritical(me)) {
      askConfirm({
        title: 'ปิดรับแจ้งเตือนออนไลน์ทั้งหมดไหม?',
        detail: `จะหยุดส่งทุกช่องทาง รวมถึงเรื่องอันตราย (${LED_BUZZER_NOTE})`,
        confirmLabel: 'ปิดรับทั้งหมด',
        variant: 'danger',
        run: async () => {
          await notifyWrite.savePrefs({ onlineEnabled: false })
        },
      })
      return
    }
    void notifyWrite.savePrefs({ onlineEnabled: next })
  }

  const handleTelegramEnabled = (next: boolean) => {
    if (!next && me.channels.telegram.levels.critical) {
      askConfirm({
        title: 'ปิดช่องทาง Telegram ไหม?',
        detail: `จะหยุดส่งเรื่องอันตรายทาง Telegram ชั่วคราว (${LED_BUZZER_NOTE})`,
        confirmLabel: 'ปิดช่องทาง',
        variant: 'danger',
        run: async () => {
          await notifyWrite.savePrefs({ channels: { telegram: { enabled: false } } })
        },
      })
      return
    }
    void notifyWrite.savePrefs({ channels: { telegram: { enabled: next } } })
  }

  const handleTelegramCritical = (next: boolean) => {
    if (!next) {
      askConfirm({
        title: 'ปิดแจ้งเตือนอันตรายทาง Telegram ไหม?',
        detail: `จะไม่ส่งเรื่องอันตรายเข้า Telegram (${LED_BUZZER_NOTE})`,
        confirmLabel: 'ปิด',
        variant: 'danger',
        run: async () => {
          await notifyWrite.savePrefs({ channels: { telegram: { levels: { critical: false } } } })
        },
      })
      return
    }
    void notifyWrite.savePrefs({ channels: { telegram: { levels: { critical: true } } } })
  }

  const handleEmailEnabled = (next: boolean) => {
    if (!next && me.channels.email.levels.critical) {
      askConfirm({
        title: 'ปิดช่องทาง Email ไหม?',
        detail: `จะหยุดส่งเรื่องอันตรายทาง Email ชั่วคราว (${LED_BUZZER_NOTE})`,
        confirmLabel: 'ปิดช่องทาง',
        variant: 'danger',
        run: async () => {
          await notifyWrite.savePrefs({ channels: { email: { enabled: false } } })
        },
      })
      return
    }
    void notifyWrite.savePrefs({ channels: { email: { enabled: next } } })
  }

  const handleEmailLevel = (key: SeverityKey, next: boolean) => {
    if (key === 'critical' && !next) {
      askConfirm({
        title: 'ปิดแจ้งเตือนอันตรายทาง Email ไหม?',
        detail: `จะไม่ส่งเรื่องอันตรายเข้า Email (${LED_BUZZER_NOTE})`,
        confirmLabel: 'ปิด',
        variant: 'danger',
        run: async () => {
          await notifyWrite.savePrefs({ channels: { email: { levels: { critical: false } } } })
        },
      })
      return
    }
    void notifyWrite.savePrefs({ channels: { email: { levels: { [key]: next } } } })
  }

  const commitQuietTimes = (nextFrom: string, nextTo: string) => {
    if (quietTimerRef.current) {
      clearTimeout(quietTimerRef.current)
      quietTimerRef.current = null
    }
    if (!HHMM_RE.test(nextFrom) || !HHMM_RE.test(nextTo)) return
    if (nextFrom === nextTo) {
      setQuietError('เวลาเริ่มและเวลาจบต้องไม่เท่ากัน')
      return
    }
    setQuietError(null)
    if (nextFrom !== me.quiet.from || nextTo !== me.quiet.to) {
      void notifyWrite.savePrefs({ quiet: { from: nextFrom, to: nextTo } })
    }
  }

  const handleQuietTimeChange = (field: 'from' | 'to', value: string) => {
    const nextFrom = field === 'from' ? value : quietFrom
    const nextTo = field === 'to' ? value : quietTo
    if (field === 'from') setQuietFrom(value)
    else setQuietTo(value)

    if (quietTimerRef.current) {
      clearTimeout(quietTimerRef.current)
      quietTimerRef.current = null
    }
    if (!HHMM_RE.test(nextFrom) || !HHMM_RE.test(nextTo)) return
    if (nextFrom === nextTo) {
      setQuietError('เวลาเริ่มและเวลาจบต้องไม่เท่ากัน')
      return
    }
    setQuietError(null)
    quietTimerRef.current = setTimeout(() => {
      quietTimerRef.current = null
      if (nextFrom !== me.quiet.from || nextTo !== me.quiet.to) {
        void notifyWrite.savePrefs({ quiet: { from: nextFrom, to: nextTo } })
      }
    }, 350)
  }

  const handleQuietIncludeCritical = (next: boolean) => {
    if (next) {
      askConfirm({
        title: 'ให้เรื่องอันตรายเงียบในช่วงเงียบไหม?',
        detail: `Telegram จะส่งเรื่องอันตรายแบบไม่มีเสียงระหว่าง ${me.quiet.from}–${me.quiet.to} (${LED_BUZZER_NOTE})`,
        confirmLabel: 'เปิดใช้',
        variant: 'primary',
        run: async () => {
          await notifyWrite.savePrefs({ quiet: { includeCritical: true } })
        },
      })
      return
    }
    void notifyWrite.savePrefs({ quiet: { includeCritical: false } })
  }

  const handleDefaultPondEnabled = (next: boolean) => {
    if (!next) {
      askConfirm({
        title: 'ปิดรับบ่อที่ใช้ค่าเริ่มต้นทั้งหมดไหม?',
        detail: `บ่อที่ไม่ได้ตั้งค่ากำหนดเองจะไม่ส่งแจ้งเตือนออนไลน์ (${LED_BUZZER_NOTE})`,
        confirmLabel: 'ปิดรับ',
        variant: 'danger',
        run: async () => {
          await notifyWrite.savePrefs({ defaultPondEnabled: false })
        },
      })
      return
    }
    void notifyWrite.savePrefs({ defaultPondEnabled: true })
  }

  const handleRuleOwner = (key: RuleOwnerKey, next: boolean) => {
    if (key === 'system' && !next) {
      askConfirm({
        title: 'ปิดรับแจ้งเตือนกลุ่มกฎระบบไหม?',
        detail: `จะไม่ส่งแจ้งเตือนจากกฎระบบในบ่อที่ใช้ค่าเริ่มต้น (${LED_BUZZER_NOTE})`,
        confirmLabel: 'ปิดรับ',
        variant: 'danger',
        run: async () => {
          await notifyWrite.savePrefs({ ruleOwners: { system: false } })
        },
      })
      return
    }
    void notifyWrite.savePrefs({ ruleOwners: { [key]: next } })
  }

  const controls = (
    <div className="al-stack">
      <section className="al-sec" aria-label="รับแจ้งเตือนออนไลน์">
        <SectionHeader title="รับแจ้งเตือนออนไลน์" />
        <List>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rico"><Icon name="bell" size={22} style="duo" tone={me.onlineEnabled ? 'blue' : 'idle'} /></span>
              <span className="rtx">
                <span className="rt">รับแจ้งเตือนออนไลน์</span>
                <span className="rd">{`ควบคุมทุกช่องทางในบัญชีนี้ · ${LED_BUZZER_NOTE}`}</span>
              </span>
            </div>
            <Switch
              label="รับแจ้งเตือนออนไลน์"
              checked={me.onlineEnabled}
              disabled={notifyWrite.busy}
              onChange={handleMasterToggle}
            />
          </div>
        </List>
      </section>

      <section className="al-sec" aria-label="ช่องทางส่งแจ้งเตือน">
        <SectionHeader title="ช่องทางส่งแจ้งเตือน" note="เปิดปิดแยกกันได้อิสระ" />

        {/* Telegram card */}
        <List>
          {me.telegram.state === 'none' && (
            <ListRow
              icon="tg"
              tone="blue"
              title="Telegram"
              detail={
                <span className="al-rdcol">
                  <span>ยังไม่ได้เชื่อม Telegram</span>
                  <span>ส่งเฉพาะเรื่องอันตรายเพื่อไม่ให้ข้อความรก</span>
                </span>
              }
              trailing={
                <Button variant="primary" size="sm" onClick={() => navigate(telegramTo)}>
                  เชื่อม Telegram
                </Button>
              }
            />
          )}
          {me.telegram.state === 'broken' && (
            <div style={{ padding: '.625rem' }}>
              <AlertStrip
                level="warn"
                icon="tg"
                title="Telegram หลุด · ข้อความเตือนอาจส่งไม่ถึง"
                detail={me.telegram.username ? `บัญชี @${me.telegram.username} ส่งข้อความไม่ผ่าน กดเชื่อมใหม่` : 'กดเชื่อมใหม่เพื่อรับข้อความต่อ'}
                action={{ label: 'เชื่อมใหม่', onClick: () => navigate(telegramTo) }}
              />
            </div>
          )}
          {me.telegram.state === 'linked' && (
            <>
              <div className="row al-rrow">
                <div className="al-rmain" style={{ cursor: 'default' }}>
                  <span className="rico"><Icon name="tg" size={22} style="duo" tone="blue" /></span>
                  <span className="rtx">
                    <span className="rt">Telegram</span>
                    <span className="rd">{`เชื่อมแล้ว${me.telegram.username ? ` (@${me.telegram.username})` : ''}`}</span>
                  </span>
                </div>
                <div className="al-ch-head-end">
                  <Button variant="link" size="sm" busy={notifyWrite.busy} onClick={() => void notifyWrite.testTelegram()}>
                    ส่งทดสอบ
                  </Button>
                  <Switch
                    label="เปิดช่องทาง Telegram"
                    checked={me.channels.telegram.enabled}
                    disabled={notifyWrite.busy}
                    onChange={handleTelegramEnabled}
                  />
                </div>
              </div>
              <div className="al-ch-sub">
                <div className="al-rmain" style={{ cursor: 'default' }}>
                  <span className="rico"><Icon name="bad" size={20} style="duo" tone="bad" /></span>
                  <span className="rtx">
                    <span className="rt">อันตราย</span>
                    <span className="rd">แจ้งเรื่องด่วนทันที</span>
                  </span>
                </div>
                <Switch
                  label="รับเรื่องอันตรายทาง Telegram"
                  checked={me.channels.telegram.levels.critical}
                  disabled={notifyWrite.busy}
                  onChange={handleTelegramCritical}
                />
              </div>
              <div className="al-ch-sub">
                <div className="al-rmain" style={{ cursor: 'default' }}>
                  <span className="rico"><Icon name="warn" size={20} style="duo" tone="warn" /></span>
                  <span className="rtx">
                    <span className="rt">เตือน</span>
                    <span className="rd">Telegram ส่งเฉพาะเรื่องอันตราย</span>
                  </span>
                </div>
                <div className="al-ch-head-end">
                  <Badge level="off" icon="lock">ล็อกปิด</Badge>
                  <Switch label="รับเรื่องเตือนทาง Telegram" checked={false} disabled onChange={() => {}} />
                </div>
              </div>
              <div className="al-ch-sub">
                <div className="al-rmain" style={{ cursor: 'default' }}>
                  <span className="rico"><Icon name="info" size={20} style="duo" tone="blue" /></span>
                  <span className="rtx">
                    <span className="rt">ข้อมูล</span>
                    <span className="rd">Telegram ส่งเฉพาะเรื่องอันตราย</span>
                  </span>
                </div>
                <div className="al-ch-head-end">
                  <Badge level="off" icon="lock">ล็อกปิด</Badge>
                  <Switch label="รับเรื่องข้อมูลทาง Telegram" checked={false} disabled onChange={() => {}} />
                </div>
              </div>
              <button
                type="button"
                className="row act al-danger-row"
                disabled={notifyWrite.busy}
                onClick={() =>
                  askConfirm({
                    title: 'เลิกเชื่อม Telegram ไหม?',
                    detail: 'จะไม่ได้รับข้อความแจ้งเตือนทาง Telegram อีก จนกว่าจะเชื่อมใหม่',
                    confirmLabel: 'เลิกเชื่อม',
                    variant: 'danger',
                    run: async () => {
                      await notifyWrite.unlinkTelegram()
                    },
                  })
                }
              >
                <span className="rico" aria-hidden="true" />
                <span className="rtx">
                  <span className="rt">เลิกเชื่อม Telegram</span>
                </span>
              </button>
            </>
          )}
        </List>

        {/* Email card */}
        <List>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rico"><Icon name="mail" size={22} style="duo" tone="blue" /></span>
              <span className="rtx">
                <span className="rt">Email</span>
                <span className="rd">{me.email}</span>
                {me.channelStatus.email === 'dryrun' && (
                  <span className="al-ch-badges">
                    <Badge level="warn">รอตั้งค่า SMTP</Badge>
                  </span>
                )}
              </span>
            </div>
            <Switch
              label="เปิดช่องทาง Email"
              checked={me.channels.email.enabled}
              disabled={notifyWrite.busy}
              onChange={handleEmailEnabled}
            />
          </div>
          {LEVEL_META.map((lvl) => (
            <div className="al-ch-sub" key={`email-${lvl.key}`}>
              <div className="al-rmain" style={{ cursor: 'default' }}>
                <span className="rico"><Icon name={lvl.icon} size={20} style="duo" tone={lvl.tone} /></span>
                <span className="rtx">
                  <span className="rt">{lvl.title}</span>
                  <span className="rd">{lvl.detail}</span>
                </span>
              </div>
              <Switch
                label={`รับเรื่อง${lvl.title}ทาง Email`}
                checked={me.channels.email.levels[lvl.key]}
                disabled={notifyWrite.busy}
                onChange={(next) => handleEmailLevel(lvl.key, next)}
              />
            </div>
          ))}
        </List>

        {/* Web Push reserved slot */}
        <List>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rico"><Icon name="phone" size={22} style="line" tone="idle" /></span>
              <span className="rtx">
                <span className="rt">Web Push</span>
                <span className="rd">แจ้งเตือนผ่านเบราว์เซอร์ เปิดใช้ได้เมื่อระบบใช้ HTTPS</span>
              </span>
            </div>
            <div className="al-ch-head-end">
              <Badge level="off">รอ HTTPS</Badge>
              <Switch label="เปิดช่องทาง Web Push" checked={false} disabled onChange={() => {}} />
            </div>
          </div>
        </List>

        <p className="al-cap">
          <Phrases text={isShop ? 'email ใช้อันเดียวกับที่เข้าระบบ' : 'email ใช้อันเดียวกับที่เข้าระบบ ถ้าจะเปลี่ยน ติดต่อร้าน'} />
        </p>
      </section>

      <section className="al-sec" aria-label="ช่วงเงียบ">
        <SectionHeader title="ช่วงเงียบ" />
        <List>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rico"><Icon name="moon" size={22} style="duo" tone="cool" /></span>
              <span className="rtx">
                <span className="rt">{`ช่วงเงียบ ${me.quiet.from}–${me.quiet.to}`}</span>
                <span className="rd">ส่งแบบไม่มีเสียงในช่วงเวลาที่เลือก</span>
              </span>
            </div>
            <Switch
              label={`ช่วงเงียบ ${me.quiet.from}–${me.quiet.to}`}
              checked={me.quiet.on}
              disabled={notifyWrite.busy}
              onChange={(on) => void notifyWrite.savePrefs({ quiet: { on, from: me.quiet.from, to: me.quiet.to } })}
            />
          </div>
          <div className="al-time-row">
            <label className="al-time-field">
              <span>เริ่ม</span>
              <input
                type="time"
                aria-label="เวลาเริ่มช่วงเงียบ"
                value={quietFrom}
                disabled={notifyWrite.busy}
                onChange={(e) => handleQuietTimeChange('from', e.target.value)}
                onBlur={(e) => commitQuietTimes(e.currentTarget.value, quietTo)}
              />
            </label>
            <label className="al-time-field">
              <span>จบ</span>
              <input
                type="time"
                aria-label="เวลาจบช่วงเงียบ"
                value={quietTo}
                disabled={notifyWrite.busy}
                onChange={(e) => handleQuietTimeChange('to', e.target.value)}
                onBlur={(e) => commitQuietTimes(quietFrom, e.currentTarget.value)}
              />
            </label>
          </div>
          <div className="al-ch-sub">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rtx">
                <span className="rt">รวมเรื่องอันตรายด้วย</span>
                <span className="rd">ค่าเริ่มต้นจะส่งเสียงตามปกติสำหรับเรื่องอันตราย</span>
              </span>
            </div>
            <Switch
              label="รวมเรื่องอันตรายด้วย"
              checked={me.quiet.includeCritical}
              disabled={notifyWrite.busy}
              onChange={handleQuietIncludeCritical}
            />
          </div>
        </List>
        {quietError && <p className="al-err" role="alert">{quietError}</p>}
        {isShop && <p className="al-cap">แต่ละคนตั้งของตัวเอง</p>}
      </section>

      {isShop && (
        <ShopPondNotifySection
          me={me}
          overrides={pondPrefs.overrides}
          busy={notifyWrite.busy}
          onToggleDefaultPond={handleDefaultPondEnabled}
          onToggleOwner={handleRuleOwner}
          onEditPond={(pond) => setEditingPond(pond)}
        />
      )}
    </div>
  )

  const preview = (
    <aside className="al-sec" aria-label="ตัวอย่างข้อความ Telegram">
      <SectionHeader title="ตัวอย่างข้อความ Telegram" />
      <div className="al-box al-tgprev">
        <span className="al-cap" style={{ margin: 0 }}>
          {isShop ? 'Telegram จะส่งเฉพาะเรื่องอันตรายของบ่อที่เปิดรับ' : 'ข้อความแบบนี้จะเด้งเข้า Telegram เฉพาะเรื่องอันตราย'}
        </span>
        <div className="al-tgb">
          <b className="bad">{isShop ? 'อันตราย · บ่อหน้าบ้าน (คุณสมชาย)' : 'อันตราย · บ่อหน้าบ้าน'}</b>
          <br />
          <b>น้ำร้อน 31.2° เกินช่วงปกติ 24–28°</b>
          <br />
          {isShop
            ? 'แนะนำร้าน: ดูบ่อหรือโทรหาลูกค้า กดรับทราบเพื่อให้ร้านเห็น'
            : 'ควรทำ: ดูว่าชิลเลอร์มีลมเย็นออกไหม ถ้าไม่ลดใน 30 นาที โทรหาร้าน'}
        </div>
        <span className="al-tgk">{isShop ? 'เปิดดูเรื่องนี้' : 'ดูในแอป'}</span>
        <p className="al-cap">
          <Phrases
            text={
              me.telegram.state === 'linked'
                ? `ส่งเข้า @${me.telegram.username ?? 'Telegram'} · Email ตั้งแยกได้ตามช่องทางด้านซ้าย`
                : 'Email ตั้งแยกได้ตามช่องทางด้านซ้าย · ช่วงเงียบส่งแบบไม่มีเสียง'
            }
          />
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

      {isShop && editingPond && (
        <PondOverrideSheet
          pond={editingPond}
          me={me}
          existing={pondPrefs.overrideOf(editingPond.id)}
          busy={notifyWrite.busy}
          onClose={() => setEditingPond(null)}
          onAskConfirm={askConfirm}
          onSave={async (input) => {
            const saved = await notifyWrite.savePondPref(editingPond.id, input)
            if (saved) setEditingPond(null)
          }}
          onReset={async () => {
            if (await notifyWrite.resetPondPref(editingPond.id)) setEditingPond(null)
          }}
        />
      )}

      <Dialog
        open={confirmState !== null}
        title={confirmState?.title ?? ''}
        detail={confirmState?.detail}
        confirm={{
          label: confirmState?.confirmLabel ?? 'ยืนยัน',
          variant: confirmState?.variant ?? 'danger',
          busy: notifyWrite.busy,
          onClick: async () => {
            const current = confirmState
            if (!current) return
            await current.run()
            setConfirmState(null)
          },
        }}
        cancel={{ label: 'ยกเลิก', onClick: () => setConfirmState(null), disabled: notifyWrite.busy }}
      />
    </>
  )
}

function ShopPondNotifySection({
  me,
  overrides,
  busy,
  onToggleDefaultPond,
  onToggleOwner,
  onEditPond,
}: {
  me: NotifyMe
  overrides: PondNotifyOverride[]
  busy: boolean
  onToggleDefaultPond: (next: boolean) => void
  onToggleOwner: (key: RuleOwnerKey, next: boolean) => void
  onEditPond: (pond: { id: string; name: string }) => void
}) {
  const shop = useShopPonds()
  const overrideMap = new Map(overrides.map((o) => [o.deviceId, o]))

  return (
    <>
      <section className="al-sec" aria-label="ค่าเริ่มต้นของร้าน">
        <SectionHeader title="ค่าเริ่มต้นของร้าน" note="บ่อที่ไม่ได้ตั้งค่ากำหนดเองจะอ้างอิงค่านี้" />
        <List>
          <div className="row al-rrow">
            <div className="al-rmain" style={{ cursor: 'default' }}>
              <span className="rico"><Icon name="pond" size={22} style="duo" tone={me.defaultPondEnabled ? 'guard' : 'idle'} /></span>
              <span className="rtx">
                <span className="rt">เปิดรับบ่อที่ใช้ค่าเริ่มต้น</span>
                <span className="rd">{me.defaultPondEnabled ? 'เปิดอยู่ · บ่อใหม่จะแจ้งเตือนอัตโนมัติ' : 'ปิดอยู่ · ต้องเปิดกำหนดเองทีละบ่อ'}</span>
              </span>
            </div>
            <Switch
              label="เปิดรับบ่อที่ใช้ค่าเริ่มต้น"
              checked={me.defaultPondEnabled}
              disabled={busy}
              onChange={onToggleDefaultPond}
            />
          </div>
          {OWNER_META.map((o) => (
            <div className="al-ch-sub" key={o.key}>
              <div className="al-rmain" style={{ cursor: 'default' }}>
                <span className="rico"><Icon name={o.icon} size={20} style="duo" tone={o.tone} /></span>
                <span className="rtx">
                  <span className="rt">{o.title}</span>
                  <span className="rd">{o.detail}</span>
                </span>
              </div>
              <Switch
                label={`กลุ่ม${o.title}`}
                checked={me.ruleOwners[o.key]}
                disabled={busy}
                onChange={(next) => onToggleOwner(o.key, next)}
              />
            </div>
          ))}
        </List>
      </section>

      <section className="al-sec" aria-label="ตั้งค่าแจ้งเตือนรายบ่อ">
        <SectionHeader title="ตั้งค่าแจ้งเตือนรายบ่อ" note={`${shop.ponds.length} บ่อ`} />
        <List>
          {shop.ponds.map((p) => {
            const name = pondName(p)
            const ov = overrideMap.get(p.id)
            const badge = ov
              ? ov.enabled
                ? <Badge level="blue">กำหนดเอง</Badge>
                : <Badge level="off">ปิดรับบ่อนี้</Badge>
              : me.defaultPondEnabled
                ? <Badge level="ok">ใช้ค่าเริ่มต้น</Badge>
                : <Badge level="off">ใช้ค่าเริ่มต้น (ปิดอยู่)</Badge>
            return (
              <ListRow
                key={p.id}
                icon="pond"
                tone={ov && !ov.enabled ? 'idle' : 'blue'}
                title={name}
                detail={p.customerTitle ?? undefined}
                trailing={
                  <span className="al-pond-meta">
                    {badge}
                    <Icon name="right" size={18} style="line" />
                  </span>
                }
                onClick={() => onEditPond({ id: p.id, name })}
              />
            )
          })}
        </List>
      </section>
    </>
  )
}

function PondOverrideSheet({
  pond,
  me,
  existing,
  busy,
  onClose,
  onAskConfirm,
  onSave,
  onReset,
}: {
  pond: { id: string; name: string }
  me: NotifyMe
  existing: PondNotifyOverride | null
  busy: boolean
  onClose: () => void
  onAskConfirm: (c: ConfirmState) => void
  onSave: (input: PondNotifyOverrideInput) => Promise<void>
  onReset: () => Promise<void>
}) {
  const [mode, setMode] = useState<'default' | 'custom'>(existing ? 'custom' : 'default')
  const [draft, setDraft] = useState<PondNotifyOverrideInput>(() =>
    existing
      ? {
          enabled: existing.enabled,
          levels: { ...existing.levels },
          ruleOwners: { ...existing.ruleOwners },
        }
      : prefillPondDraft(me),
  )

  const handleModeChange = (next: 'default' | 'custom') => {
    setMode(next)
    if (next === 'custom' && !existing) {
      setDraft(prefillPondDraft(me))
    }
  }

  const missingWarningChannel = draft.levels.warning && !globalSupportsLevel(me, 'warning')
  const missingInfoChannel = draft.levels.info && !globalSupportsLevel(me, 'info')

  const handleSaveClick = () => {
    if (mode === 'default') {
      if (existing) void onReset()
      else onClose()
      return
    }
    const turnsOffCritical = !draft.enabled || !draft.levels.critical || !draft.ruleOwners.system
    if (turnsOffCritical) {
      onAskConfirm({
        title: 'บันทึกการปิดแจ้งเตือนสำคัญของบ่อนี้ไหม?',
        detail: `บ่อ ${pond.name} จะไม่ส่งแจ้งเตือนสำคัญตามค่าที่เลือก (${LED_BUZZER_NOTE})`,
        confirmLabel: 'บันทึก',
        variant: 'danger',
        run: async () => {
          await onSave(draft)
        },
      })
      return
    }
    void onSave(draft)
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={`ตั้งค่าแจ้งเตือน · ${pond.name}`}
      footer={
        <div className="al-sheet-foot">
          <Button variant="secondary" busy={busy} onClick={() => void onReset()}>
            กลับไปใช้ค่าเริ่มต้น
          </Button>
          <Button variant="primary" busy={busy} onClick={handleSaveClick}>
            บันทึก
          </Button>
        </div>
      }
    >
      <div className="al-sheet-stack">
        <Segmented
          label="โหมดการแจ้งเตือนบ่อนี้"
          value={mode}
          onChange={handleModeChange}
          options={[
            { value: 'default', text: 'ใช้ค่าเริ่มต้นของร้าน' },
            { value: 'custom', text: 'กำหนดเองเฉพาะบ่อ' },
          ]}
        />

        {mode === 'default' ? (
          <Note level="info">
            {me.defaultPondEnabled
              ? 'บ่อนี้จะใช้ค่าเริ่มต้นของร้าน (เปิดรับอยู่)'
              : 'บ่อนี้จะใช้ค่าเริ่มต้นของร้าน (ตอนนี้ปิดรับอยู่)'}
          </Note>
        ) : (
          <>
            <List>
              <div className="row al-rrow">
                <div className="al-rmain" style={{ cursor: 'default' }}>
                  <span className="rtx">
                    <span className="rt">เปิดรับแจ้งเตือนบ่อนี้</span>
                    <span className="rd">{LED_BUZZER_NOTE}</span>
                  </span>
                </div>
                <Switch
                  label="เปิดรับแจ้งเตือนบ่อนี้"
                  checked={draft.enabled}
                  disabled={busy}
                  onChange={(enabled) => setDraft((d) => ({ ...d, enabled }))}
                />
              </div>
            </List>

            <section className="al-sec" aria-label="ระดับของบ่อนี้">
              <SectionHeader title="ระดับที่รับในบ่อนี้" />
              <List>
                {LEVEL_META.map((lvl) => (
                  <div className="row al-rrow" key={`pond-lvl-${lvl.key}`}>
                    <div className="al-rmain" style={{ cursor: 'default' }}>
                      <span className="rico"><Icon name={lvl.icon} size={20} style="duo" tone={lvl.tone} /></span>
                      <span className="rtx">
                        <span className="rt">{lvl.title}</span>
                      </span>
                    </div>
                    <Switch
                      label={`ระดับ${lvl.title}ของบ่อนี้`}
                      checked={draft.levels[lvl.key]}
                      disabled={busy}
                      onChange={(val) => setDraft((d) => ({ ...d, levels: { ...d.levels, [lvl.key]: val } }))}
                    />
                  </div>
                ))}
              </List>
              {(missingWarningChannel || missingInfoChannel) && (
                <Note level="info">
                  ยังไม่มีช่องทางหลักที่เปิดระดับ{missingWarningChannel && missingInfoChannel ? 'เตือนและข้อมูล' : missingWarningChannel ? 'เตือน' : 'ข้อมูล'} (เปิดได้ในส่วน Email ด้านบน)
                </Note>
              )}
            </section>

            <section className="al-sec" aria-label="กลุ่มกฎของบ่อนี้">
              <SectionHeader title="กลุ่มกฎที่รับในบ่อนี้" />
              <List>
                {OWNER_META.map((o) => (
                  <div className="row al-rrow" key={`pond-own-${o.key}`}>
                    <div className="al-rmain" style={{ cursor: 'default' }}>
                      <span className="rico"><Icon name={o.icon} size={20} style="duo" tone={o.tone} /></span>
                      <span className="rtx">
                        <span className="rt">{o.title}</span>
                      </span>
                    </div>
                    <Switch
                      label={`${o.title}ของบ่อนี้`}
                      checked={draft.ruleOwners[o.key]}
                      disabled={busy}
                      onChange={(val) => setDraft((d) => ({ ...d, ruleOwners: { ...d.ruleOwners, [o.key]: val } }))}
                    />
                  </div>
                ))}
              </List>
            </section>
          </>
        )}
      </div>
    </Sheet>
  )
}
