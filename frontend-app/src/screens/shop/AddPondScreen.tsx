// Boards จ4 (computer) and จ7 (phone): name a pond, bind the board that registers itself, set the safe range, check.
// The wizard keeps its place in sessionStorage (fp.add) so a trip to the customers or safe range screens comes back to the same step.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { bindProgress, freeBoards, type BindStep } from '@/domain/bind'
import { explainError } from '@/domain/errors'
import { lastSeenText } from '@/domain/overview'
import { derivePond } from '@/domain/pond'
import { failText } from '@/shop/failText'
import { useShopProfile } from '@/shop/useShopProfile'
import { useSession } from '@/app/session'
import type { ShopDevice } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/legacy/Button'
import { Icon, type IconName } from '@/ui/legacy/Icon'
import { useWide } from '@/ui/legacy/useWide'
import { Note } from './parts'
import { ShopShell } from './ShopShell'
import { copyText } from '@/lib/copyText'
import { qk, qkRoot } from '@/app/queryKeys'

const KEY = 'fp.add'
const POLL_MS = 5000
const SLOW_MS = 120_000
const STEPS = ['ตั้งชื่อบ่อและลูกค้า', 'ผูกบอร์ด', 'ช่วงปลอดภัย', 'ตรวจและเปิดใช้']

type Part = 'asset' | 'label' | 'assign'

interface Wiz {
  step: 1 | 2 | 3 | 4
  pond: string
  customerId: string | null
  deviceId: string | null
  /** when the wizard began: boards registered after this come first in the list */
  since: number
  /** when the board was picked, for the "over two minutes" warning */
  pickedAt: number | null
  /** the parts of binding that already succeeded for `deviceId` */
  done: Part[]
}

const fresh = (): Wiz => ({ step: 1, pond: '', customerId: null, deviceId: null, since: Date.now(), pickedAt: null, done: [] })

function load(): Wiz {
  try {
    const w = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Wiz> | null
    if (!w || ![1, 2, 3, 4].includes(w.step as number) || typeof w.pond !== 'string') return fresh()
    const deviceId = typeof w.deviceId === 'string' ? w.deviceId : null
    return {
      step: deviceId === null && (w.step as number) > 2 ? 2 : (w.step as Wiz['step']),
      pond: w.pond,
      customerId: typeof w.customerId === 'string' ? w.customerId : null,
      deviceId,
      since: typeof w.since === 'number' ? w.since : Date.now(),
      pickedAt: typeof w.pickedAt === 'number' ? w.pickedAt : null,
      done: Array.isArray(w.done) ? w.done.filter((p): p is Part => p === 'asset' || p === 'label' || p === 'assign') : [],
    }
  } catch {
    return fresh()
  }
}

function useWiz(): [Wiz, (patch: Partial<Wiz>) => void, () => void] {
  const [w, setW] = useState(load)
  const ref = useRef(w)
  const set = (patch: Partial<Wiz>) => {
    ref.current = { ...ref.current, ...patch }
    try { sessionStorage.setItem(KEY, JSON.stringify(ref.current)) } catch { /* private mode: the wizard still works until the page closes */ }
    setW(ref.current)
  }
  const clear = () => {
    try { sessionStorage.removeItem(KEY) } catch { /* nothing kept */ }
  }
  return [w, set, () => { clear(); ref.current = fresh(); setW(ref.current) }]
}

const why = (e: unknown): string => (e instanceof Error && e.message === 'rpc_failed' ? explainError('rpc_failed').text : failText(e))

/** The text of the part that failed, and what the retry does. */
function failureText(part: Part, e: unknown): string {
  if (part === 'asset' && e instanceof Error && e.message === 'no_asset_profile') {
    return 'ThingsBoard ยังไม่มี asset profile ของร้าน ให้ผู้พัฒนารัน tb_setup.py แล้วกด ลองอีกครั้ง'
  }
  const what = { asset: 'สร้างทางสั่งงานของร้านไม่สำเร็จ', label: 'ตั้งชื่อบ่อไม่สำเร็จ', assign: 'มอบบ่อให้ลูกค้าไม่สำเร็จ' }[part]
  return `${what} ${why(e)} กด ลองอีกครั้ง จะทำต่อจากขั้นนี้ ขั้นที่ทำแล้วไม่ทำซ้ำ`
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return useWide() ? (
    <section className="panel" aria-label={title}>
      <div className="ph2"><h2>{title}</h2></div>
      <div className="pbody">{children}</div>
    </section>
  ) : (
    <section className="card" aria-label={title}>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

function Steps({ step }: { step: number }) {
  return (
    <ol className="stepsH" aria-label="ขั้นตอน">
      {STEPS.map((t, i) => {
        const n = i + 1
        return (
          <li key={t} className={n < step ? 'stp done' : n === step ? 'stp on' : 'stp'} aria-current={n === step ? 'step' : undefined}>
            <span className="n">{n < step ? <Icon name="check" size={15} /> : n}</span>
            {t}
          </li>
        )
      })}
    </ol>
  )
}

function NameStep({ w, set }: { w: Wiz; set: (p: Partial<Wiz>) => void }) {
  const tb = useTb()
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const blocked = customers.isPending || customers.isError
  return (
    <Box title="ตั้งชื่อบ่อและลูกค้า">
      <div className="fld">
        <label htmlFor="add-pond">ชื่อบ่อ</label>
        <input id="add-pond" className="inp" value={w.pond} onChange={(e) => set({ pond: e.target.value })} autoComplete="off" />
        <span className="hint">ชื่อที่ลูกค้าเรียก เช่น บ่อหน้าบ้าน</span>
      </div>
      <div className="fld">
        <label htmlFor="add-customer">ลูกค้า</label>
        <select id="add-customer" className="inp" value={w.customerId ?? ''} disabled={blocked} onChange={(e) => set({ customerId: e.target.value || null })}>
          <option value="">{customers.isPending ? 'กำลังโหลด…' : 'ยังไม่มอบให้ใคร'}</option>
          {(customers.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <Link to="/shop/customers" className="btn ghost sm">เพิ่มลูกค้าใหม่</Link>
      </div>
      {customers.isError && (
        <div className="note bad" role="alert">
          <Icon name="alert" size={22} /><span>โหลดรายชื่อลูกค้าไม่สำเร็จ</span>
          <Button variant="secondary" small onClick={() => void customers.refetch()}>ลองอีกครั้ง</Button>
        </div>
      )}
      <Button variant="primary" disabled={!w.pond.trim() || blocked} onClick={() => set({ step: 2, pond: w.pond.trim() })}>ถัดไป: ผูกบอร์ด</Button>
    </Box>
  )
}

function Copyable({ label, value, hide }: { label: string; value: string; hide?: boolean }) {
  const [shown, setShown] = useState(!hide)
  const [state, setState] = useState<'copied' | 'failed' | null>(null)
  const copy = async () => {
    try {
      await copyText(value)
      setState('copied')
    } catch {
      setState('failed')
    }
  }
  return (
    <>
      <div className="kv">
        <span>{label}</span>
        <span className="kvv">
          <b>{shown ? value : '••••••••'}</b>
          {hide && <Button variant="ghost" small aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'ซ่อน' : 'แสดง'}</Button>}
          <Button variant="ghost" small aria-label={`คัดลอก ${label}`} onClick={() => void copy()}>คัดลอก</Button>
        </span>
      </div>
      {state === 'copied' && <p className="note ok" role="status"><Icon name="check" size={22} /><span>คัดลอก {label} แล้ว</span></p>}
      {state === 'failed' && <Note level="warn" alert text={`คัดลอกไม่ได้ ${hide ? 'กด แสดง แล้วพิมพ์เอง' : 'พิมพ์เอง'}`} />}
    </>
  )
}

function Instructions() {
  const tb = useTb()
  const { user } = useSession()
  const profile = useShopProfile()
  const prov = useQuery({ queryKey: qk.provisionInfo(user?.id), queryFn: () => tb.provisionInfo(), enabled: !!user })
  return (
    <Box title="ใส่ข้อมูลนี้ในหน้าเว็บของบอร์ด">
      <ol className="steps off">
        {['ต่อมือถือกับ Wi‑Fi ของบอร์ด รหัสอยู่ในชุดติดตั้ง', 'ตั้ง Wi‑Fi บ้านลูกค้า แล้วเปิดเมนู ThingsBoard', 'ใส่ค่าด้านล่าง แล้วกดบันทึกในหน้าเว็บของบอร์ด'].map((t, i) => (
          <li key={t}><span className="n">{i + 1}</span><span>{t}</span></li>
        ))}
      </ol>
      <div>
        <div className="kv">
          <span>เซิร์ฟเวอร์</span>
          <b>{profile.loading ? 'กำลังโหลด…' : profile.error ? 'อ่านไม่ได้' : (profile.profile?.server ?? 'ยังไม่ได้ตั้ง ตั้งได้ที่ ตั้งค่าร้าน')}</b>
        </div>
        <div className="kv"><span>พอร์ต</span><b>1883</b></div>
        {prov.data && (
          <>
            <Copyable label="Provision key" value={prov.data.key} />
            <Copyable label="Provision secret" value={prov.data.secret} hide />
          </>
        )}
        {prov.isPending && <div className="kv"><span>Provision key</span><b>กำลังโหลด…</b></div>}
      </div>
      {profile.error && (
        <div className="note bad" role="alert">
          <Icon name="alert" size={22} /><span>โหลดข้อมูลร้านไม่สำเร็จ</span>
          <Button variant="secondary" small aria-label="ลองอ่านข้อมูลร้านอีกครั้ง" onClick={profile.retry}>ลองอีกครั้ง</Button>
        </div>
      )}
      {prov.isError && (
        <div className="note bad" role="alert">
          <Icon name="alert" size={22} /><span>อ่านค่าลงทะเบียนบอร์ดจาก ThingsBoard ไม่สำเร็จ</span>
          <Button variant="secondary" small aria-label="ลองอ่านค่าลงทะเบียนอีกครั้ง" onClick={() => void prov.refetch()}>ลองอีกครั้ง</Button>
        </div>
      )}
      {prov.data === null && <Note level="warn" alert text="ThingsBoard ยังไม่ได้ตั้งการลงทะเบียนบอร์ด ให้ผู้พัฒนารัน tb_setup.py" />}
      <Note level="warn" text="ต่อไม่ติด ให้เช็กพอร์ตก่อน ต้องเป็น 1883" />
    </Box>
  )
}

const LABELS: Record<BindStep, string> = {
  registered: 'บอร์ดต่อ Wi‑Fi บ้านลูกค้าแล้ว',
  online: 'บอร์ดต่อเซิร์ฟเวอร์ของร้าน',
  first_value: 'ได้ค่าแรกจากเซ็นเซอร์',
}
const ORDER: BindStep[] = ['registered', 'online', 'first_value']

function Checklist({ progress }: { progress: Record<BindStep, boolean> }) {
  const now = ORDER.find((s) => !progress[s])
  return (
    <ol className="ck" aria-live="polite" aria-label="ความคืบหน้าของบอร์ด">
      {ORDER.map((s) => {
        const cls = progress[s] ? 'done' : s === now ? 'now' : 'todo'
        return (
          <li key={s} className={cls}>
            <span className="m">{cls === 'done' ? <Icon name="check" size={18} /> : cls === 'now' ? <Icon name="loader" size={20} /> : null}</span>
            {s === now ? <b>{LABELS[s]}</b> : LABELS[s]}
            {cls === 'done' && <span className="sr-only">เสร็จแล้ว</span>}
          </li>
        )
      })}
    </ol>
  )
}

/** The board, the shop server and the phone of จ7; a line turns solid when that hop works. */
function BoardMap({ progress, picked }: { progress: Record<BindStep, boolean>; picked: boolean }) {
  const nodes: Array<[IconName, string]> = [['cpu', 'บอร์ด'], ['wifi', 'เซิร์ฟเวอร์ร้าน'], ['phone', 'มือถือช่าง']]
  const hop = (done: boolean, going: boolean) => (done ? 'done' : going ? 'flow' : null)
  const a = hop(progress.online, picked)
  const b = hop(progress.first_value, progress.online)
  return (
    <div className="bmn bm" aria-hidden="true">
      <svg viewBox="0 0 318 64" preserveAspectRatio="none">
        <line className="base" x1="64" y1="32" x2="127" y2="32" />
        <line className="base" x1="191" y1="32" x2="254" y2="32" />
        {a && <line className={a} x1="64" y1="32" x2="127" y2="32" />}
        {b && <line className={b} x1="191" y1="32" x2="254" y2="32" />}
      </svg>
      {nodes.map(([icon, text]) => (
        <div className="nd" key={text}><span className="circ"><Icon name={icon} size={30} /></span>{text}</div>
      ))}
    </div>
  )
}

function WaitStep({ w, set, reset }: { w: Wiz; set: (p: Partial<Wiz>) => void; reset: () => void }) {
  const tb = useTb()
  const qc = useQueryClient()
  const wide = useWide()
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const devices = useQuery({ queryKey: qk.addDevices(), queryFn: () => tb.listShopDevices(), refetchInterval: POLL_MS })
  const snap = useQuery({
    queryKey: qk.addSnap(w.deviceId), queryFn: () => tb.snapshot(w.deviceId!), enabled: w.deviceId !== null, refetchInterval: POLL_MS,
  })
  const all = devices.data ?? []
  const device = all.find((d) => d.id === w.deviceId) ?? null
  const boards = freeBoards(all, w.since)
  const progress = bindProgress(device, snap.data ?? null)
  const customer = customers.data?.find((c) => c.id === w.customerId)?.title
    ?? (w.customerId ? (customers.isError || customers.data ? 'อ่านไม่ได้' : 'กำลังโหลด…') : 'ยังไม่มอบให้ใคร')

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (w.pickedAt === null || progress.online) return
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, w.pickedAt + SLOW_MS - Date.now()) + 50)
    return () => clearTimeout(t)
  }, [w.pickedAt, progress.online])
  const slow = w.pickedAt !== null && !progress.online && now - w.pickedAt >= SLOW_MS

  // binding: three writes, each repeatable; one press runs once, a retry carries on from the part that failed
  const wref = useRef(w)
  wref.current = w
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState<string | null>(null)
  const bind = async () => {
    if (busyRef.current || !device) return
    busyRef.current = true
    setBusy(true)
    setFail(null)
    const parts: Array<[Part, () => Promise<unknown>]> = [
      ['asset', () => tb.ensureShopAsset({ id: device.id, name: device.name })],
      ['label', () => tb.setDeviceLabel(device.id, wref.current.pond.trim())],
      ['assign', async () => { if (wref.current.customerId) await tb.assignDevice(wref.current.customerId, device.id) }],
    ]
    const bound = device.id
    const done = [...wref.current.done]
    try {
      for (const [part, run] of parts) {
        if (done.includes(part)) continue
        try {
          await run()
        } catch (e) {
          setFail(failureText(part, e))
          return
        }
        // the wizard moved to another board meanwhile: this result is not its
        if (wref.current.deviceId !== bound) return
        done.push(part)
        set({ done: [...done] })
      }
      if (wref.current.deviceId === bound) set({ step: 3 })
    } finally {
      // the asset or the name may be made even when a later part failed: the lists other shop screens keep were read before that
      void qc.invalidateQueries({ queryKey: qkRoot('ponds') })
      void qc.invalidateQueries({ queryKey: qkRoot('shop-devices') })
      void qc.invalidateQueries({ queryKey: qk.customers() })
      busyRef.current = false
      setBusy(false)
    }
  }

  const pick = (d: ShopDevice) => {
    if (busyRef.current || d.id === w.deviceId) return
    setFail(null)
    set({ deviceId: d.id, pickedAt: Date.now(), done: [] })
  }
  const bindLabel = fail ? 'ลองอีกครั้ง' : `ผูกบอร์ดนี้กับ ${w.pond}`
  const cancel = <Link to="/shop" className="btn sec" onClick={reset}>ยกเลิก</Link>

  const list = boards.length > 0 && (
    <div className="list" role="radiogroup" aria-label="บอร์ดที่ลงทะเบียนแล้ว">
      {boards.map((d) => (
        <label className="row pick" key={d.id}>
          <input type="radio" name="add-board" checked={d.id === w.deviceId} disabled={busy} onChange={() => pick(d)} aria-label={`${d.name} · ลงทะเบียน ${lastSeenText(d.createdTime, Date.now())}`} />
          <span className="rt"><b>{d.name}</b><small>ลงทะเบียน {lastSeenText(d.createdTime, Date.now())}</small></span>
        </label>
      ))}
    </div>
  )
  const waiting = device === null && boards.length === 0 && devices.isPending && (
    <div className="pbody">
      <span className="circ c72 bg-s2"><Icon name="loader" size={32} /></span>
      <p>กำลังโหลด…</p>
    </div>
  )
  const empty = device === null && boards.length === 0 && devices.isSuccess && (
    <div className="pbody">
      <span className="circ c72 bg-s2"><Icon name="loader" size={32} /></span>
      <p>ยังไม่เห็นบอร์ดใหม่ หน้านี้เปลี่ยนเองเมื่อบอร์ดลงทะเบียน ปกติไม่เกิน 1 นาทีหลังบันทึกในหน้าเว็บของบอร์ด</p>
    </div>
  )
  const body = (
    <>
      {devices.isError && <Note level="warn" text="อ่านรายการบอร์ดไม่ได้ หน้านี้จะลองอ่านใหม่เองทุก 5 วินาที" />}
      {waiting}
      {empty}
      {list}
      {device && (
        <>
          {!wide && <BoardMap progress={progress} picked />}
          <div>
            <div className="kv"><span>บ่อ</span><b>{w.pond}</b></div>
            <div className="kv"><span>ลูกค้า</span><b>{customer}</b></div>
          </div>
          <Checklist progress={progress} />
          {snap.isError && <Note level="warn" text="อ่านค่าจากบอร์ดไม่ได้ หน้านี้จะลองอ่านใหม่เองทุก 5 วินาที" />}
          {slow && <Note level="warn" text="เกิน 2 นาทีแล้วยังไม่ติด ให้เช็กพอร์ตในหน้าเว็บของบอร์ดว่าเป็น 1883" />}
          {fail && <Note level="bad" alert text={fail} />}
          <Button variant="primary" disabled={!progress.online || !w.pond.trim()} busy={busy} busyText="กำลังผูก…" onClick={() => void bind()}>{bindLabel}</Button>
        </>
      )}
      {cancel}
    </>
  )
  return (
    <Box title="รอบอร์ดต่อเข้ามา">
      {!wide && device === null && <BoardMap progress={progress} picked={false} />}
      {body}
    </Box>
  )
}

function SafeStep({ w, set }: { w: Wiz; set: (p: Partial<Wiz>) => void }) {
  return (
    <Box title="ช่วงปลอดภัย">
      <p>ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้</p>
      <Link to={`/settings/${w.deviceId}/safe`} className="btn pri">ตั้งช่วงปลอดภัย</Link>
      <Button variant="secondary" onClick={() => set({ step: 4 })}>ข้ามไปก่อน</Button>
    </Box>
  )
}

function DoneStep({ w, reset }: { w: Wiz; reset: () => void }) {
  const tb = useTb()
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const devices = useQuery({ queryKey: qk.addDevices(), queryFn: () => tb.listShopDevices() })
  const snap = useQuery({ queryKey: qk.addSnap(w.deviceId), queryFn: () => tb.snapshot(w.deviceId!), enabled: w.deviceId !== null })
  const device = devices.data?.find((d) => d.id === w.deviceId)
  const customer = customers.data?.find((c) => c.id === w.customerId)?.title ?? (w.customerId ? null : 'ยังไม่มอบให้ใคร')
  const status = snap.data ? derivePond(snap.data, [], Date.now()).title : snap.isError ? 'อ่านสถานะไม่ได้' : 'กำลังอ่านสถานะ'
  return (
    <Box title="ตรวจและเปิดใช้">
      <div>
        <div className="kv"><span>บ่อ</span><b>{w.pond}</b></div>
        <div className="kv"><span>ลูกค้า</span><b>{customer ?? (customers.isError || customers.data ? 'อ่านไม่ได้' : 'กำลังโหลด…')}</b></div>
        <div className="kv"><span>บอร์ด</span><b>{device?.name ?? (devices.isError ? 'อ่านไม่ได้' : 'กำลังโหลด…')}</b></div>
        <div className="kv"><span>สถานะ</span><b>{status}</b></div>
      </div>
      <Note level="ok" icon="check" text={w.customerId ? 'ผูกบอร์ดแล้ว ลูกค้าเห็นบ่อนี้ทันทีที่เข้าสู่ระบบ' : 'ผูกบอร์ดแล้ว ยังไม่ได้มอบให้ลูกค้า'} />
      <Link to={`/shop/pond/${w.deviceId}`} className="btn pri" onClick={reset}>เปิดหน้าบ่อนี้</Link>
      <Button variant="secondary" onClick={reset}>เพิ่มบ่ออีก</Button>
    </Box>
  )
}

export function AddPondScreen() {
  const wide = useWide()
  const [w, set, reset] = useWiz()
  const title = !wide && w.step === 2 ? `ผูกบอร์ดกับ ${w.pond}` : 'เพิ่มบ่อใหม่'
  return (
    <ShopShell page="ponds" title={title} sub={wide ? 'ทำที่หน้างาน ใช้เวลาประมาณ 10 นาที' : undefined} back={{ to: '/shop', label: 'ภาพรวม' }}>
      <Steps step={w.step} />
      {w.step === 1 && <NameStep w={w} set={set} />}
      {w.step === 2 && (wide ? <div className="cols"><Instructions /><WaitStep w={w} set={set} reset={reset} /></div> : <><WaitStep w={w} set={set} reset={reset} /><Instructions /></>)}
      {w.step === 3 && <SafeStep w={w} set={set} />}
      {w.step === 4 && <DoneStep w={w} reset={reset} />}
    </ShopShell>
  )
}
