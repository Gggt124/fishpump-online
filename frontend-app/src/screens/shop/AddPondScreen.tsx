import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { qk, qkRoot } from '@/app/queryKeys'
import { ShellFrame } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { useShopBellPopover } from '@/app/shells/shopChrome'
import { useUnsavedGuard } from '@/app/unsaved'
import { bindProgress, freeBoards, type BindStep } from '@/domain/bind'
import { explainError } from '@/domain/errors'
import { lastSeenText } from '@/domain/overview'
import { derivePond } from '@/domain/pond'
import { copyText } from '@/lib/copyText'
import { failText } from '@/shop/failText'
import { useShopProfile } from '@/shop/useShopProfile'
import type { ShopDevice } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Progress, Spinner } from '@/ui/Feedback'
import { Icon, type IconName } from '@/ui/Icon'
import { KeyValueRow, List, OptionRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { PageHeader } from '@/ui/PageHeader'
import { StatusHero } from '@/ui/StatusHero'
import { TextField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { InviteDrawer } from './InviteDrawer'
import { useAddCustomer } from './useAddCustomer'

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
  since: number
  pickedAt: number | null
  done: Part[]
  skippedSafe: boolean
}

const fresh = (): Wiz => ({
  step: 1,
  pond: '',
  customerId: null,
  deviceId: null,
  since: Date.now(),
  pickedAt: null,
  done: [],
  skippedSafe: false,
})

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
      skippedSafe: w.skippedSafe === true,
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
    try {
      sessionStorage.setItem(KEY, JSON.stringify(ref.current))
    } catch {
      /* private mode: wizard still works in memory */
    }
    setW(ref.current)
  }
  const clear = () => {
    try {
      sessionStorage.removeItem(KEY)
    } catch {
      /* nothing kept */
    }
  }
  return [
    w,
    set,
    () => {
      clear()
      ref.current = fresh()
      setW(ref.current)
    },
  ]
}

const why = (e: unknown): string => (e instanceof Error && e.message === 'rpc_failed' ? explainError('rpc_failed').text : failText(e))

function failureText(part: Part, e: unknown): string {
  if (part === 'asset' && e instanceof Error && e.message === 'no_asset_profile') {
    return 'ThingsBoard ยังไม่มี asset profile ของร้าน ให้ผู้พัฒนารัน tb_setup.py แล้วกด ลองอีกครั้ง'
  }
  const what = { asset: 'สร้างทางสั่งงานของร้านไม่สำเร็จ', label: 'ตั้งชื่อบ่อไม่สำเร็จ', assign: 'มอบบ่อให้ลูกค้าไม่สำเร็จ' }[part]
  return `${what} ${why(e)} กด ลองอีกครั้ง จะทำต่อจากขั้นนี้ ขั้นที่ทำแล้วไม่ทำซ้ำ`
}

function StepBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <div className="shop-stack">
        <h2 className="shop-wiz-h">{title}</h2>
        {children}
      </div>
    </Card>
  )
}

function NameStep({ w, set }: { w: Wiz; set: (p: Partial<Wiz>) => void }) {
  const tb = useTb()
  const toast = useToast()
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const [addingCustomer, setAddingCustomer] = useState(false)
  const flow = useAddCustomer((message) => {
    setAddingCustomer(false)
    toast.show(message, { level: 'done' })
  })

  const blocked = customers.isPending || customers.isError

  return (
    <StepBox title="ตั้งชื่อบ่อและลูกค้า">
      <TextField
        label="ชื่อบ่อ"
        value={w.pond}
        onChange={(pond) => set({ pond })}
        help="ชื่อที่ลูกค้าเรียก เช่น บ่อหน้าบ้าน"
        autoComplete="off"
      />

      <div className="shop-stack">
        <div className="shop-wiz-custhead">
          <span className="flb">ลูกค้า</span>
          <Button variant="secondary" size="sm" icon="userplus" full={false} onClick={() => setAddingCustomer(true)}>
            เพิ่มลูกค้าใหม่
          </Button>
        </div>

        {customers.isError ? (
          <div className="shop-stack">
            <Note level="bad">โหลดรายชื่อลูกค้าไม่สำเร็จ</Note>
            <div>
              <Button variant="secondary" size="sm" full={false} onClick={() => void customers.refetch()}>
                ลองอีกครั้ง
              </Button>
            </div>
          </div>
        ) : (
          <div className="shop-wiz-opts" role="radiogroup" aria-label="ลูกค้า">
            <OptionRow
              icon="user"
              tone="blue"
              title="ยังไม่มอบให้ใคร"
              detail={customers.isPending ? 'กำลังโหลดรายชื่อลูกค้า…' : 'มอบให้ลูกค้าทีหลังได้'}
              selected={w.customerId === null}
              onSelect={() => set({ customerId: null })}
            />
            {(customers.data ?? []).map((c) => (
              <OptionRow
                key={c.id}
                icon="user"
                tone="blue"
                title={c.title}
                detail={[c.phone, c.email].filter(Boolean).join(' · ') || undefined}
                selected={w.customerId === c.id}
                onSelect={() => set({ customerId: c.id })}
              />
            ))}
          </div>
        )}
      </div>

      <div>
        <Button
          variant="primary"
          disabled={!w.pond.trim() || blocked}
          onClick={() => set({ step: 2, pond: w.pond.trim() })}
        >
          ถัดไป: ผูกบอร์ด
        </Button>
      </div>

      <InviteDrawer open={addingCustomer} flow={flow} free={[]} onClose={() => setAddingCustomer(false)} />
    </StepBox>
  )
}

function CopyableRow({ label, value, hide }: { label: string; value: string; hide?: boolean }) {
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
    <div className="shop-copy-block">
      <KeyValueRow
        label={label}
        value={
          <span className="shop-copy-val">
            <b className="num">{shown ? value : '••••••••'}</b>
            {hide && (
              <Button variant="link" size="sm" full={false} aria-pressed={shown} onClick={() => setShown(!shown)}>
                {shown ? 'ซ่อน' : 'แสดง'}
              </Button>
            )}
            <Button variant="link" size="sm" full={false} aria-label={`คัดลอก ${label}`} onClick={() => void copy()}>
              คัดลอก
            </Button>
          </span>
        }
      />
      {state === 'copied' && (
        <div className="shop-copy-msg">
          <Note level="info">{`คัดลอก ${label} แล้ว`}</Note>
        </div>
      )}
      {state === 'failed' && (
        <div className="shop-copy-msg">
          <Note level="warn">{`คัดลอกไม่ได้ ${hide ? 'กด แสดง แล้วพิมพ์เอง' : 'พิมพ์เอง'}`}</Note>
        </div>
      )}
    </div>
  )
}

function Instructions() {
  const tb = useTb()
  const { user } = useSession()
  const profile = useShopProfile()
  const prov = useQuery({ queryKey: qk.provisionInfo(user?.id), queryFn: () => tb.provisionInfo(), enabled: !!user })

  return (
    <StepBox title="ใส่ข้อมูลนี้ในหน้าเว็บของบอร์ด">
      <ol className="shop-wiz-ol">
        {[
          'ต่อมือถือกับ Wi‑Fi ของบอร์ด รหัสอยู่ในชุดติดตั้ง',
          'ตั้ง Wi‑Fi บ้านลูกค้า แล้วเปิดเมนู ThingsBoard',
          'ใส่ค่าด้านล่าง แล้วกดบันทึกในหน้าเว็บของบอร์ด',
        ].map((t, i) => (
          <li key={t}>
            <i>{i + 1}</i>
            <span>{t}</span>
          </li>
        ))}
      </ol>

      <List>
        {profile.profile?.server ? (
          <CopyableRow label="เซิร์ฟเวอร์" value={profile.profile.server} />
        ) : (
          <KeyValueRow
            label="เซิร์ฟเวอร์"
            value={
              profile.loading
                ? 'กำลังโหลด…'
                : profile.error
                  ? 'อ่านไม่ได้'
                  : 'ยังไม่ได้ตั้ง ตั้งได้ที่ ข้อมูลร้าน'
            }
          />
        )}
        <CopyableRow label="พอร์ต" value="1883" />
        {prov.data && (
          <>
            <CopyableRow label="Provision key" value={prov.data.key} />
            <CopyableRow label="Provision secret" value={prov.data.secret} hide />
          </>
        )}
        {prov.isPending && <KeyValueRow label="Provision key" value="กำลังโหลด…" />}
      </List>

      {profile.error && (
        <div className="shop-stack">
          <Note level="bad">โหลดข้อมูลร้านไม่สำเร็จ</Note>
          <div>
            <Button variant="secondary" size="sm" full={false} aria-label="ลองอ่านข้อมูลร้านอีกครั้ง" onClick={profile.retry}>
              ลองอีกครั้ง
            </Button>
          </div>
        </div>
      )}
      {prov.isError && (
        <div className="shop-stack">
          <Note level="bad">อ่านค่าลงทะเบียนบอร์ดจาก ThingsBoard ไม่สำเร็จ</Note>
          <div>
            <Button variant="secondary" size="sm" full={false} aria-label="ลองอ่านค่าลงทะเบียนอีกครั้ง" onClick={() => void prov.refetch()}>
              ลองอีกครั้ง
            </Button>
          </div>
        </div>
      )}
      {prov.data === null && (
        <Note level="warn">ThingsBoard ยังไม่ได้ตั้งการลงทะเบียนบอร์ด ให้ผู้พัฒนารัน tb_setup.py</Note>
      )}
      <Note level="warn">ต่อไม่ติด ให้เช็กพอร์ตก่อน ต้องเป็น 1883</Note>
    </StepBox>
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
    <ol className="shop-ck" aria-live="polite" aria-label="ความคืบหน้าของบอร์ด">
      {ORDER.map((s) => {
        const cls = progress[s] ? 'done' : s === now ? 'now' : 'todo'
        return (
          <li key={s} className={cls}>
            <span className="m">
              {cls === 'done' ? <Icon name="ok" size={18} style="duo" tone="guard" /> : cls === 'now' ? <Spinner size={18} /> : null}
            </span>
            <span>{s === now ? <b>{LABELS[s]}</b> : LABELS[s]}</span>
            {cls === 'done' && <span className="sr-only">เสร็จแล้ว</span>}
          </li>
        )
      })}
    </ol>
  )
}

function BoardMap({ progress, picked }: { progress: Record<BindStep, boolean>; picked: boolean }) {
  const nodes: Array<[IconName, string]> = [
    ['cpu', 'บอร์ด'],
    ['wifi', 'เซิร์ฟเวอร์ร้าน'],
    ['phone', 'มือถือร้าน'],
  ]
  const hop = (done: boolean, going: boolean) => (done ? 'done' : going ? 'flow' : null)
  const a = hop(progress.online, picked)
  const b = hop(progress.first_value, progress.online)
  return (
    <div className="shop-bmn" aria-hidden="true">
      <svg viewBox="0 0 318 64" preserveAspectRatio="none">
        <line className="base" x1="64" y1="32" x2="127" y2="32" />
        <line className="base" x1="191" y1="32" x2="254" y2="32" />
        {a && <line className={a} x1="64" y1="32" x2="127" y2="32" />}
        {b && <line className={b} x1="191" y1="32" x2="254" y2="32" />}
      </svg>
      {nodes.map(([icon, text]) => (
        <div className="nd" key={text}>
          <span className="circ">
            <Icon name={icon} size={24} style="duo" tone="blue" />
          </span>
          <span>{text}</span>
        </div>
      ))}
    </div>
  )
}

function WaitStep({
  w,
  set,
  onCancel,
}: {
  w: Wiz
  set: (p: Partial<Wiz>) => void
  onCancel: () => void
}) {
  const tb = useTb()
  const qc = useQueryClient()
  const phone = useLayout() === 'phone'
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const devices = useQuery({ queryKey: qk.addDevices(), queryFn: () => tb.listShopDevices(), refetchInterval: POLL_MS })
  const snap = useQuery({
    queryKey: qk.addSnap(w.deviceId),
    queryFn: () => tb.snapshot(w.deviceId!),
    enabled: w.deviceId !== null,
    refetchInterval: POLL_MS,
  })
  const all = devices.data ?? []
  const device = all.find((d) => d.id === w.deviceId) ?? null
  const boards = freeBoards(all, w.since)
  const progress = bindProgress(device, snap.data ?? null)
  const customer =
    customers.data?.find((c) => c.id === w.customerId)?.title ??
    (w.customerId ? (customers.isError || customers.data ? 'อ่านไม่ได้' : 'กำลังโหลด…') : 'ยังไม่มอบให้ใคร')

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (w.pickedAt === null || progress.online) return
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, w.pickedAt + SLOW_MS - Date.now()) + 50)
    return () => clearTimeout(t)
  }, [w.pickedAt, progress.online])
  const slow = w.pickedAt !== null && !progress.online && now - w.pickedAt >= SLOW_MS

  const wref = useRef(w)
  useEffect(() => {
    wref.current = w
  }, [w])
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
        if (wref.current.deviceId !== bound) return
        done.push(part)
        set({ done: [...done] })
      }
      if (wref.current.deviceId === bound) set({ step: 3 })
    } finally {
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

  return (
    <StepBox title="รอบอร์ดต่อเข้ามา">
      {phone && <BoardMap progress={progress} picked={device !== null} />}
      {devices.isError && <Note level="warn">อ่านรายการบอร์ดไม่ได้ หน้านี้จะลองอ่านใหม่เองทุก 5 วินาที</Note>}

      {device === null && boards.length === 0 && devices.isPending && (
        <div className="shop-wiz-wait">
          <Spinner size={22} />
          <p>กำลังโหลด…</p>
        </div>
      )}

      {device === null && boards.length === 0 && devices.isSuccess && (
        <div className="shop-wiz-wait">
          <Spinner size={22} />
          <p>ยังไม่เห็นบอร์ดใหม่ หน้านี้เปลี่ยนเองเมื่อบอร์ดลงทะเบียน ปกติไม่เกิน 1 นาทีหลังบันทึกในหน้าเว็บของบอร์ด</p>
        </div>
      )}

      {boards.length > 0 && (
        <div className="shop-wiz-opts" role="radiogroup" aria-label="บอร์ดที่ลงทะเบียนแล้ว">
          {boards.map((d) => (
            <OptionRow
              key={d.id}
              icon="cpu"
              tone="blue"
              title={d.name}
              detail={`ลงทะเบียน ${lastSeenText(d.createdTime, now)}`}
              selected={d.id === w.deviceId}
              onSelect={() => {
                if (!busy) pick(d)
              }}
            />
          ))}
        </div>
      )}

      {device && (
        <div className="shop-stack">
          <StatusHero level="ok" title={`เจอบอร์ดแล้ว · ${device.name}`} detail="ตรวจสถานะการเชื่อมต่อด้านล่างก่อนผูกบอร์ด" />
          <List>
            <KeyValueRow label="บ่อ" value={w.pond} />
            <KeyValueRow label="ลูกค้า" value={customer} />
          </List>
          <Checklist progress={progress} />
          {snap.isError && <Note level="warn">อ่านค่าจากบอร์ดไม่ได้ หน้านี้จะลองอ่านใหม่เองทุก 5 วินาที</Note>}
          {slow && <Note level="warn">เกิน 2 นาทีแล้วยังไม่ติด ให้เช็กพอร์ตในหน้าเว็บของบอร์ดว่าเป็น 1883</Note>}
          {fail && <Note level="bad">{fail}</Note>}
          <div>
            <Button
              variant="primary"
              disabled={!progress.online || !w.pond.trim()}
              busy={busy}
              busyText="กำลังผูก…"
              onClick={() => void bind()}
            >
              {bindLabel}
            </Button>
          </div>
        </div>
      )}

      <div>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          ยกเลิก
        </Button>
      </div>
    </StepBox>
  )
}

function SafeStep({
  w,
  set,
  onLeaveToSafe,
}: {
  w: Wiz
  set: (p: Partial<Wiz>) => void
  onLeaveToSafe: (to: string) => void
}) {
  const safePath = `/shop/add/safe/${w.deviceId}`
  return (
    <StepBox title="ช่วงปลอดภัย">
      <p className="shop-cap">ตั้งช่วงที่ปลอดภัยของบ่อนี้ก่อนให้ลูกค้าใช้</p>
      <div className="shop-toolbar">
        <Link
          to={safePath}
          className="btn btnp"
          onClick={(e) => {
            e.preventDefault()
            onLeaveToSafe(safePath)
          }}
        >
          ตั้งช่วงปลอดภัย
        </Link>
        <Button variant="secondary" full={false} onClick={() => set({ step: 4, skippedSafe: true })}>
          ข้ามไปก่อน
        </Button>
      </div>
    </StepBox>
  )
}

function DoneStep({ w, set, reset }: { w: Wiz; set: (p: Partial<Wiz>) => void; reset: () => void }) {
  const tb = useTb()
  const [now] = useState(() => Date.now())
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const devices = useQuery({ queryKey: qk.addDevices(), queryFn: () => tb.listShopDevices() })
  const snap = useQuery({ queryKey: qk.addSnap(w.deviceId), queryFn: () => tb.snapshot(w.deviceId!), enabled: w.deviceId !== null })
  const device = devices.data?.find((d) => d.id === w.deviceId)
  const customer = customers.data?.find((c) => c.id === w.customerId)?.title ?? (w.customerId ? null : 'ยังไม่มอบให้ใคร')
  const status = snap.data ? derivePond(snap.data, [], now).title : snap.isError ? 'อ่านสถานะไม่ได้' : 'กำลังอ่านสถานะ'

  return (
    <StepBox title="ตรวจและเปิดใช้">
      <List>
        <KeyValueRow label="บ่อ" value={w.pond} />
        <KeyValueRow label="ลูกค้า" value={customer ?? (customers.isError || customers.data ? 'อ่านไม่ได้' : 'กำลังโหลด…')} />
        <KeyValueRow label="บอร์ด" value={device?.name ?? (devices.isError ? 'อ่านไม่ได้' : 'กำลังโหลด…')} />
        <KeyValueRow label="สถานะ" value={status} />
        <KeyValueRow label="ช่วงปลอดภัย" value={w.skippedSafe ? 'ยังไม่ได้ตั้ง' : 'ตั้งค่าแล้ว'} />
      </List>

      {w.skippedSafe && (
        <div className="shop-stack">
          <Note level="warn">ยังไม่ได้ตั้งช่วงปลอดภัย แนะนำให้ตั้งค่าก่อนส่งมอบให้ลูกค้า</Note>
          <div>
            <Button variant="secondary" size="sm" full={false} onClick={() => set({ step: 3 })}>
              กลับไปตั้งช่วงปลอดภัย
            </Button>
          </div>
        </div>
      )}

      <StatusHero
        level="ok"
        title={w.customerId ? 'ผูกบอร์ดแล้ว ลูกค้าเห็นบ่อนี้ทันทีที่เข้าสู่ระบบ' : 'ผูกบอร์ดแล้ว ยังไม่ได้มอบให้ลูกค้า'}
        detail={w.customerId ? 'พร้อมใช้งานจากหน้าบ่อของร้านและลูกค้า' : 'มอบให้ลูกค้าทีหลังได้ที่หน้าลูกค้า'}
      />

      <div className="shop-toolbar">
        <Link to={`/shop/pond/${w.deviceId}`} className="btn btnp" onClick={reset}>
          เปิดหน้าบ่อนี้
        </Link>
        <Button variant="secondary" full={false} onClick={reset}>
          เพิ่มบ่ออีก
        </Button>
      </div>
    </StepBox>
  )
}

/** `/shop/add`: 4-step F add-pond wizard with `Progress`, inline customer sheet, and `useUnsavedGuard`. */
export function AddPondScreen() {
  const layout = useLayout()
  const phone = layout === 'phone'
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const toast = useToast()
  const { bell, popover } = useShopBellPopover()
  const [w, set, resetWiz] = useWiz()
  const returnStep = searchParams.get('step') === '4' && w.deviceId !== null
  const reset = () => {
    resetWiz()
    if (searchParams.has('step')) navigate('/shop/add', { replace: true })
  }

  useEffect(() => {
    if (returnStep && (w.step !== 4 || w.skippedSafe)) {
      set({ step: 4, skippedSafe: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnStep])

  const step = returnStep ? 4 : w.step
  const viewW: Wiz = step === w.step ? w : { ...w, step: 4, skippedSafe: false }

  const dirty = step < 4 && (w.pond.trim().length > 0 || w.customerId !== null || w.deviceId !== null)
  const guard = useUnsavedGuard(dirty, async () => {
    toast.show('กด ยกเลิก หรือทำต่อให้ครบ 4 ขั้น', { level: 'info' })
    return { ok: false }
  })

  const title = phone && step === 2 ? `ผูกบอร์ดกับ ${w.pond}` : 'เพิ่มบ่อใหม่'
  const onPhoneBack = () => {
    if (step > 1) {
      set({ step: (step - 1) as 1 | 2 | 3 })
      if (searchParams.has('step')) navigate('/shop/add', { replace: true })
      return
    }
    navigate('/shop')
  }

  return (
    <ShellFrame
      form
      title={title}
      bell={bell}
      onBack={phone ? onPhoneBack : undefined}
    >
      {popover}
      {!phone && <PageHeader title={title} description="ทำที่หน้างาน ใช้เวลาประมาณ 10 นาที" />}
      <div className="shop-stack">
        <div className="shop-wiz-head">
          <Progress steps={4} done={step} />
          <div className="shop-wiz-meta">
            <span className="num">{`ขั้นที่ ${step} จาก 4`}</span>
            <span>{STEPS[step - 1]}</span>
          </div>
        </div>

        {step === 1 && <NameStep w={viewW} set={set} />}
        {step === 2 && (
          <div className="shop-wiz-cols">
            {phone ? (
              <>
                <WaitStep w={viewW} set={set} onCancel={() => { reset(); guard.leave('/shop') }} />
                <Instructions />
              </>
            ) : (
              <>
                <Instructions />
                <WaitStep w={viewW} set={set} onCancel={() => { reset(); guard.leave('/shop') }} />
              </>
            )}
          </div>
        )}
        {step === 3 && <SafeStep w={viewW} set={set} onLeaveToSafe={(to) => guard.leave(to)} />}
        {step === 4 && <DoneStep w={viewW} set={set} reset={reset} />}
      </div>
      {guard.dialog}
    </ShellFrame>
  )
}
