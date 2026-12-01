// Board ง5: the Wi-Fi the board uses. Forget a saved network, or switch to another one and see how it went.
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router'
import { signalWord } from '@/domain/settingsText'
import { wifiFrom, wifiSwitchState, type SwitchState } from '@/domain/wifi'
import { num } from '@/domain/values'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import { PondLoading } from '@/screens/pond/PondLoading'
import { useBoardSave } from '@/settings/useBoardSave'
import { useWifiScan } from '@/settings/useWifiScan'
import { LoadError, Splash } from '@/theme'
import { BottomNav } from '@/ui/BottomNav'
import { Button } from '@/ui/Button'
import { Icon, type IconName } from '@/ui/Icon'
import { Phrases } from '@/ui/Phrases'
import { SecH } from '@/ui/SecH'
import { Sheet } from '@/ui/Sheet'
import { Toast } from '@/ui/Toast'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'

interface Attempt {
  target: string
  previous: string | null
  /** the newest ThingsBoard timestamp held when the request went: a report must be stamped later to count */
  sentAt: number
  /** this phone's clock when it sent, only to time the wait */
  phoneAt: number
}

const RESULT: Record<SwitchState['phase'], { cls: string; icon: IconName; text: (s: SwitchState) => string }> = {
  restarting: { cls: 'note warn', icon: 'info', text: (s) => `บอร์ดกำลังเปลี่ยนไปใช้ ${s.target} รอสักครู่` },
  joined: { cls: 'note ok', icon: 'ccheck', text: (s) => `ต่อ ${s.target} แล้ว` },
  rolled_back: {
    cls: 'note bad', icon: 'calert',
    text: (s) => `ต่อ ${s.target} ไม่ได้ บอร์ดกลับมาใช้ ${s.previous ?? 'Wi‑Fi เดิม'} แล้ว ตรวจชื่อและรหัส Wi‑Fi แล้วลองอีกครั้ง`,
  },
  unknown: { cls: 'note warn', icon: 'info', text: () => 'ยังไม่รู้ผล บอร์ดยังไม่กลับมา ถ้าเกิน 10 นาที ตรวจไฟและ Wi‑Fi ที่บ้าน' },
}

function SwitchResult({ state }: { state: SwitchState }) {
  const r = RESULT[state.phase]
  return (
    <div className={r.cls} role={state.phase === 'rolled_back' ? 'alert' : 'status'}>
      <Icon name={r.icon} size={22} />
      <span><Phrases text={r.text(state)} /></span>
    </div>
  )
}

function Note({ text, bad }: { text: string; bad?: boolean }) {
  return (
    <div className={bad ? 'note bad' : 'note'} role={bad ? 'alert' : undefined}>
      <Icon name={bad ? 'alert' : 'info'} size={22} />
      <span><Phrases text={text} /></span>
    </div>
  )
}

function Body({ deviceId }: { deviceId: string }) {
  const live = usePond(deviceId)
  const { save, busy, error } = useBoardSave(deviceId)
  const scan = useWifiScan(deviceId)
  const ssidId = useId()
  const pwId = useId()
  const [choice, setChoice] = useState('')
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  const [lastSent, setLastSent] = useState<'connect' | 'forget'>('connect')
  // networks deleted since the wifi attribute with this ts; the board's next report replaces the list
  const [gone, setGone] = useState<{ ts: number | undefined; ssids: string[] }>({ ts: undefined, ssids: [] })
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 10_000)
    return () => clearTimeout(t)
  }, [toast])

  if (live.loading) return <PondLoading live={live} />

  const attr = live.snapshot.client.wifi
  const wifi = wifiFrom(attr?.value)
  const online = live.view.online
  const state = attempt
    ? wifiSwitchState(
        attempt.target, attempt.previous, attempt.sentAt, live.now - attempt.phoneAt,
        live.snapshot.server.active?.value === true, live.snapshot.server.active?.ts ?? 0,
        wifi?.ssid ?? null, attr?.ts ?? 0,
      )
    : null
  const restarting = state?.phase === 'restarting'
  // the network in use is not a choice, and a choice the latest scan no longer lists is no choice
  const networks = scan.networks?.filter((n) => n.ssid !== wifi?.ssid) ?? null
  const chosen = networks?.some((n) => n.ssid === choice) ? choice : ''
  const locked = busy || scan.busy || restarting || !online
  const profiles = (wifi?.profiles ?? []).filter((p) => gone.ts !== attr?.ts || !gone.ssids.includes(p.ssid))
  const signal = signalWord(num(live.snapshot.telemetry.wifi_rssi_dbm))

  const connect = async () => {
    if (!wifi || !chosen) return
    const target = chosen
    const sentAt = Math.max(attr?.ts ?? 0, live.snapshot.server.active?.ts ?? 0)
    const phoneAt = Date.now()
    const sent = password
    // the password leaves the screen as soon as it is sent
    setPassword('')
    setShown(false)
    setLastSent('connect')
    const r = await save('wifi.connect', { ssid: target, password: sent })
    if (r.ok) setAttempt({ target, previous: wifi.ssid, sentAt, phoneAt })
  }

  const forget = async () => {
    if (!asking) return
    const ssid = asking
    setLastSent('forget')
    const r = await save('wifi.profiles.forget', { ssid })
    if (!r.ok) return
    setGone((g) => ({ ts: attr?.ts, ssids: g.ts === attr?.ts ? [...g.ssids, ssid] : [ssid] }))
    setAsking(null)
    setToast(`ลบ ${ssid} ออกจากบอร์ดแล้ว`)
  }

  return (
    <>
      <main className="body" style={{ gap: 20 }}>
        {!wifi ? (
          <div className="note"><span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span><span><Phrases text={MISSING} /></span></div>
        ) : (
          <>
            <section className="card" style={{ gap: 14 }}>
              <div className="phead">
                <span className={`circ c56 ${wifi.ssid ? 'bg-ok' : 'bg-off'}`}><Icon name={wifi.ssid ? 'wifi' : 'wifioff'} size={30} /></span>
                <div style={{ flex: 1 }}>
                  <h2 style={{ fontSize: '1.375rem', overflowWrap: 'anywhere' }}>{wifi.ssid ?? 'ไม่ได้ต่อ Wi‑Fi'}</h2>
                  {wifi.ssid && <span className="when">{`ต่ออยู่ · ${signal.word}`}</span>}
                </div>
              </div>
              <div style={{ gap: 0, display: 'flex', flexDirection: 'column' }}>
                <div className="kv"><span>ต่ออัตโนมัติเมื่อเปิดบอร์ด</span><b>{wifi.auto ? 'ใช่' : 'ไม่'}</b></div>
                <div className="kv"><span>ที่อยู่ในบ้าน (IP)</span><b>{wifi.ip ?? '–'}</b></div>
              </div>
            </section>
            <section className="sec">
              <SecH title="Wi‑Fi ที่บันทึกไว้" />
              <div className="list">
                {profiles.map((p) => (
                  <div className="row" key={p.ssid}>
                    <span className="ri"><Icon name="wifi" size={22} /></span>
                    <span className="rt">
                      <b style={{ overflowWrap: 'anywhere' }}>{p.ssid}</b>
                      <small><Phrases text={p.connected ? 'ใช้อยู่ · ลบไม่ได้ระหว่างใช้' : 'บันทึกไว้'} sep=" · " /></small>
                    </span>
                    {p.connected ? (
                      <span style={{ color: 'var(--brand)' }}><Icon name="check" /></span>
                    ) : (
                      <Button variant="ghost" small disabled={locked} style={{ height: 44 }} onClick={() => { setLastSent('forget'); setAsking(p.ssid) }}>ลบ</Button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
        <section className="sec">
          <SecH title="เปลี่ยนไปใช้ Wi‑Fi อื่น" />
          <div className="card" style={{ gap: 16 }}>
            <Button variant="secondary" busy={scan.busy} busyText="กำลังค้นหา…" disabled={locked} onClick={scan.scan}>
              <Icon name="wifi" size={20} />ค้นหา Wi‑Fi
            </Button>
            {scan.error && <Note bad text={scan.error} />}
            {networks && networks.length === 0 && <Note text="บอร์ดยังไม่เห็น Wi‑Fi ใดเลย กดค้นหาอีกครั้ง" />}
            {networks && networks.length > 0 && (
              <div className="fld">
                <label htmlFor={ssidId}>ชื่อ Wi‑Fi</label>
                <select id={ssidId} className="inp" value={chosen} disabled={locked} onChange={(e) => setChoice(e.target.value)}>
                  <option value="">เลือก Wi‑Fi</option>
                  {networks.map((n) => (
                    <option key={n.ssid} value={n.ssid}>{`${n.ssid} · ${signalWord(n.rssi).word}`}</option>
                  ))}
                </select>
                <span className="hint">เลือกจากรายชื่อที่บอร์ดมองเห็น</span>
              </div>
            )}
            <div className="fld">
              <label htmlFor={pwId}>รหัส Wi‑Fi</label>
              <div className="ctl" style={{ padding: 0, overflow: 'hidden' }}>
                <input
                  id={pwId} type={shown ? 'text' : 'password'} autoComplete="off" value={password} disabled={locked}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ flex: 1, minWidth: 0, minHeight: 56, padding: '0 16px', border: 0, background: 'transparent', color: 'inherit', font: 'inherit' }}
                />
                <button type="button" className="reveal" disabled={locked} onClick={() => setShown((s) => !s)} style={{ color: 'var(--ink2)', padding: '0 14px' }}>
                  <Icon name="eye" size={20} />{shown ? 'ซ่อน' : 'แสดง'}
                </button>
              </div>
              <span className="hint">เว้นว่างได้ ถ้าบันทึกรหัสไว้แล้ว</span>
            </div>
            <div className="note warn">
              <Icon name="info" size={22} />
              <span><Phrases text="บอร์ดจะรีสตาร์ตไปลอง Wi‑Fi ใหม่ แอปติดต่อบ่อไม่ได้ราว 1–3 นาที ถ้าต่อไม่ได้ บอร์ดกลับมาใช้ Wi‑Fi เดิมเอง ปั๊มและความเย็นยังทำงานตามปกติ" /></span>
            </div>
            {error && asking === null && lastSent === 'connect' && <Note bad text={error} />}
            {state && <SwitchResult state={state} />}
            {!online && !restarting && (
              <div className="note">
                <span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span>
                <span><Phrases text="ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้" /></span>
              </div>
            )}
            <Button variant="primary" busy={busy && lastSent === 'connect'} busyText="กำลังส่ง…" disabled={locked || !wifi || !chosen} onClick={connect}>
              ลองต่อ Wi‑Fi นี้
            </Button>
          </div>
        </section>
        <p className="when"><Phrases text="ตั้ง IP เอง หรือปิด Wi‑Fi ของบอร์ด ต้องทำที่บ้าน ผ่านหน้าเว็บของบอร์ด" /></p>
      </main>
      {toast && <Toast>{toast}</Toast>}
      <Sheet open={asking !== null} onClose={() => !busy && setAsking(null)} labelledBy="forget-t">
        <div className="ahead">
          <span className="circ c48 bg-s2"><Icon name="wifi" size={26} /></span>
          <div><h3 id="forget-t">{`ลบ ${asking ?? ''} ออกจากบอร์ดไหม?`}</h3></div>
        </div>
        {error && lastSent === 'forget' && <Note bad text={error} />}
        {!online && (
          <div className="note">
            <span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span>
            <span><Phrases text="ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้" /></span>
          </div>
        )}
        <Button variant="danger" busy={busy} busyText="กำลังลบ…" disabled={!online} onClick={forget}>ลบ</Button>
        <Button variant="secondary" disabled={busy} onClick={() => setAsking(null)}>ยกเลิก</Button>
      </Sheet>
    </>
  )
}

export function WifiScreen() {
  const { pond, loading, error, retry } = useCurrentPond()
  if (error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดรายชื่อบ่อไม่สำเร็จ" onRetry={retry} /></main>
  if (loading) return <Splash />
  return (
    <>
      <header className="appbar">
        <Link className="back" to="/settings" aria-label="กลับไปตั้งค่า" style={{ color: 'inherit' }}><Icon name="chevl" size={26} /></Link>
        <h1>Wi‑Fi ของบอร์ด</h1>
      </header>
      {pond && <Body key={pond.id} deviceId={pond.id} />}
      <BottomNav current="settings" />
    </>
  )
}
