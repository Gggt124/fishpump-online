import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useOnline } from '@/app/useOnline'
import { signalWord } from '@/domain/settingsText'
import { num } from '@/domain/values'
import { wifiFrom, wifiSwitchState, type SwitchState } from '@/domain/wifi'
import { usePond } from '@/pond/usePond'
import { usePonds } from '@/pond/usePonds'
import { useBoardSave } from '@/settings/useBoardSave'
import { useWifiScan } from '@/settings/useWifiScan'
import { pondName } from '@/tb/queries'
import { AlertStrip } from '@/ui/AlertStrip'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Dialog } from '@/ui/Dialog'
import { Empty } from '@/ui/Feedback'
import { Icon, type IconName } from '@/ui/Icon'
import { KeyValueRow, List, ListRow, OptionRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { PasswordField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'

interface Attempt {
  target: string
  previous: string | null
  sentAt: number
  phoneAt: number
}

const RESULT: Record<SwitchState['phase'], { level: 'warn' | 'bad' | 'info'; icon: IconName; title: (s: SwitchState) => string; detail: string }> = {
  restarting: { level: 'warn', icon: 'info', title: (s) => `บอร์ดกำลังเปลี่ยนไปใช้ ${s.target}`, detail: 'แอปติดต่อบ่อไม่ได้ราว 1–3 นาที' },
  joined: { level: 'info', icon: 'ok', title: (s) => `ต่อ ${s.target} แล้ว`, detail: 'บอร์ดกลับมาออนไลน์เรียบร้อย' },
  rolled_back: {
    level: 'bad',
    icon: 'bad',
    title: (s) => `ต่อ ${s.target} ไม่ได้`,
    detail: 'บอร์ดกลับมาใช้ Wi‑Fi เดิมแล้ว ตรวจชื่อและรหัส Wi‑Fi แล้วลองอีกครั้ง',
  },
  unknown: { level: 'warn', icon: 'warn', title: () => 'ยังไม่รู้ผล บอร์ดยังไม่กลับมา', detail: 'ถ้าเกิน 10 นาที ตรวจไฟและ Wi‑Fi ที่บ้าน' },
}

function WifiBody({ deviceId, pondTitle }: { deviceId: string; pondTitle: string }) {
  const live = usePond(deviceId)
  const phoneOnline = useOnline()
  const toast = useToast()
  const { save, busy, error } = useBoardSave(deviceId)
  const scan = useWifiScan(deviceId)
  const [choice, setChoice] = useState('')
  const [password, setPassword] = useState('')
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  const [lastSent, setLastSent] = useState<'connect' | 'forget'>('connect')
  const [gone, setGone] = useState<{ ts: number | undefined; ssids: string[] }>({ ts: undefined, ssids: [] })

  const attr = live.snapshot.client.wifi
  const wifi = wifiFrom(attr?.value)
  const online = phoneOnline && live.view.online
  const state = attempt
    ? wifiSwitchState(
        attempt.target,
        attempt.previous,
        attempt.sentAt,
        live.now - attempt.phoneAt,
        live.snapshot.server.active?.value === true,
        live.snapshot.server.active?.ts ?? 0,
        wifi?.ssid ?? null,
        attr?.ts ?? 0,
      )
    : null
  const restarting = state?.phase === 'restarting'
  const networks = scan.networks?.filter((n) => n.ssid !== wifi?.ssid) ?? null
  const chosen = networks?.some((n) => n.ssid === choice) ? choice : ''
  const locked = busy || scan.busy || restarting || !online
  const profiles = (wifi?.profiles ?? []).filter((p) => gone.ts !== attr?.ts || !gone.ssids.includes(p.ssid))
  const signal = signalWord(num(live.snapshot.telemetry.wifi_rssi_dbm))
  const frameState: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'

  const connect = async () => {
    if (!wifi || !chosen) return
    const target = chosen
    const sentAt = Math.max(attr?.ts ?? 0, live.snapshot.server.active?.ts ?? 0)
    const phoneAt = Date.now()
    const sent = password
    setPassword('')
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
    toast.show(`ลบ ${ssid} ออกจากบอร์ดแล้ว`, { level: 'done' })
  }

  return (
    <DetailFrame title="Wi‑Fi ของบอร์ด" subtitle={pondTitle} backTo="/settings" state={frameState} onRetry={live.reload}>
      <div className="st-stack">
        {!wifi ? (
          <Note level="warn">{MISSING}</Note>
        ) : (
          <>
            <Card>
              <div className="st-acts">
                <span className="rico">
                  <Icon name={wifi.ssid ? 'wifi' : 'cloudx'} size={26} style={wifi.ssid ? 'duo' : 'line'} tone={wifi.ssid ? 'guard' : undefined} />
                </span>
                <div>
                  <h2 style={{ margin: 0, fontSize: 'var(--fs-title-s)' }}>{wifi.ssid ?? 'ไม่ได้ต่อ Wi‑Fi'}</h2>
                  {wifi.ssid && <p className="st-hint">{`ต่ออยู่ · ${signal.word}`}</p>}
                </div>
              </div>
              <div style={{ marginTop: 'var(--sp-12)' }}>
                <List>
                  <KeyValueRow label="ต่ออัตโนมัติเมื่อเปิดบอร์ด" value={wifi.auto ? 'ใช่' : 'ไม่'} />
                  <KeyValueRow label="ที่อยู่ในบ้าน (IP)" value={wifi.ip ?? '–'} />
                </List>
              </div>
            </Card>

            <section className="st-sec" aria-label="Wi‑Fi ที่บันทึกไว้">
              <SectionHeader title="Wi‑Fi ที่บันทึกไว้" />
              <List>
                {profiles.map((p) => (
                  <ListRow
                    key={p.ssid}
                    icon="wifi"
                    tone={p.connected ? 'guard' : 'blue'}
                    lit={p.connected}
                    title={p.ssid}
                    detail={p.connected ? 'ใช้อยู่ · ลบไม่ได้ระหว่างใช้' : 'บันทึกไว้'}
                    trailing={
                      p.connected ? (
                        <Badge level="ok">ใช้อยู่</Badge>
                      ) : (
                        <Button variant="link" size="sm" disabled={locked} onClick={() => { setLastSent('forget'); setAsking(p.ssid) }}>
                          ลบ
                        </Button>
                      )
                    }
                  />
                ))}
              </List>
            </section>
          </>
        )}

        <section className="st-sec" aria-label="เปลี่ยนไปใช้ Wi‑Fi อื่น">
          <SectionHeader title="เปลี่ยนไปใช้ Wi‑Fi อื่น" />
          <div className="st-box st-stack">
            <Button variant="secondary" icon="wifi" busy={scan.busy} busyText="กำลังค้นหา…" disabled={locked} onClick={scan.scan}>
              ค้นหา Wi‑Fi
            </Button>
            {scan.error && <Note level="bad">{scan.error}</Note>}
            {networks && networks.length === 0 && <Note level="info">บอร์ดยังไม่เห็น Wi‑Fi ใดเลย กดค้นหาอีกครั้ง</Note>}
            {networks && networks.length > 0 && (
              <div role="radiogroup" aria-label="รายชื่อ Wi‑Fi" className="st-stack">
                <List>
                  {networks.map((n) => (
                    <OptionRow
                      key={n.ssid}
                      icon="wifi"
                      tone="blue"
                      title={n.ssid}
                      detail={signalWord(n.rssi).word}
                      selected={chosen === n.ssid}
                      onSelect={() => !locked && setChoice(n.ssid)}
                    />
                  ))}
                </List>
              </div>
            )}

            <PasswordField
              label={chosen ? `รหัส Wi‑Fi ของ ${chosen}` : 'รหัส Wi‑Fi'}
              value={password}
              onChange={(v) => !locked && setPassword(v)}
              autoComplete="current-password"
            />
            <p className="st-hint">เว้นว่างได้ ถ้าบันทึกรหัสไว้แล้ว</p>

            <Note level="warn">
              <Phrases text="บอร์ดจะรีสตาร์ตไปลอง Wi‑Fi ใหม่ ถ้าต่อไม่ได้ บอร์ดกลับมาใช้ Wi‑Fi เดิมเอง ปั๊มและความเย็นยังทำงานตามปกติ" />
            </Note>

            {error && asking === null && lastSent === 'connect' && <Note level="bad">{error}</Note>}
            {state && (state.phase === 'joined' ? (
              <Note level="info">{RESULT.joined.title(state)}</Note>
            ) : (
              <AlertStrip
                level={RESULT[state.phase].level === 'bad' ? 'bad' : 'warn'}
                icon={RESULT[state.phase].icon}
                title={RESULT[state.phase].title(state)}
                detail={state.phase === 'rolled_back' ? `บอร์ดกลับมาใช้ ${state.previous ?? 'Wi‑Fi เดิม'} แล้ว ตรวจชื่อและรหัส Wi‑Fi แล้วลองอีกครั้ง` : RESULT[state.phase].detail}
              />
            ))}
            {!online && !restarting && phoneOnline && <Note level="warn">ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้</Note>}

            <Button
              variant="primary"
              busy={busy && lastSent === 'connect'}
              busyText="กำลังส่ง…"
              disabled={locked || !wifi || !chosen}
              onClick={() => void connect()}
            >
              ต่อ Wi‑Fi นี้
            </Button>
          </div>
        </section>

        <p className="st-hint">
          <Phrases text="ตั้ง IP เอง หรือปิด Wi‑Fi ของบอร์ด ต้องทำที่บ้าน ผ่านหน้าเว็บของบอร์ด" />
        </p>

        <Dialog
          open={asking !== null}
          title={`ลบ ${asking ?? ''} ออกจากบอร์ดไหม?`}
          detail={error && lastSent === 'forget' ? error : !online ? 'ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้' : undefined}
          tone="bad"
          confirm={{ label: 'ลบ', variant: 'danger', busy, disabled: !online, onClick: () => void forget() }}
          cancel={{ disabled: busy, onClick: () => setAsking(null) }}
        />
      </div>
    </DetailFrame>
  )
}

export function WifiScreen() {
  const { deviceId = '' } = useParams()
  const navigate = useNavigate()
  const { ponds, loading, error, retry } = usePonds()

  if (loading || error) {
    return (
      <DetailFrame title="Wi‑Fi ของบอร์ด" backTo="/settings" state={error ? 'loadError' : 'loading'} onRetry={retry}>
        <div />
      </DetailFrame>
    )
  }

  const pond = ponds.find((p) => p.id === deviceId)
  if (!pond) {
    return (
      <DetailFrame title="Wi‑Fi ของบอร์ด" backTo="/settings">
        <Empty
          icon="pond"
          tone="idle"
          title="ไม่พบบ่อนี้ในบัญชี"
          detail="เปิดตั้งค่าจากหน้าตั้งค่า แล้วเลือกบ่อที่ต้องการ"
          action={{ label: 'กลับไปตั้งค่า', onClick: () => navigate('/settings') }}
        />
      </DetailFrame>
    )
  }

  return <WifiBody key={pond.id} deviceId={pond.id} pondTitle={pondName(pond)} />
}
