import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { DetailFrame, FormFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { useUnsavedGuard } from '@/app/unsaved'
import { useOnline } from '@/app/useOnline'
import { explainError } from '@/domain/errors'
import { can } from '@/domain/permissions'
import {
  DEFAULT_RANGES, RANGE_LIMITS, rangeChanges, rangeFormFrom, rangeRuleRequests, rulesFrom, stepRange,
  type AlarmRule, type Range, type RangeForm, type RangeKind,
} from '@/domain/rules'
import { usePond } from '@/pond/usePond'
import { usePonds } from '@/pond/usePonds'
import { useBoardSave } from '@/settings/useBoardSave'
import { pondName } from '@/tb/queries'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Empty } from '@/ui/Feedback'
import { List, ListRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Stepper } from '@/ui/Stepper'
import { Switch } from '@/ui/Switch'
import { useToast } from '@/ui/Toast'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const TEMP_SCALE: Range = [RANGE_LIMITS.temp.min, RANGE_LIMITS.temp.max]
const PH_SCALE: Range = [RANGE_LIMITS.ph.min, RANGE_LIMITS.ph.max]

function pct(v: number, [lo, hi]: Range): number {
  return Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))
}

function withRule(rules: AlarmRule[], sent: AlarmRule, reply: unknown): AlarmRule[] {
  const stored = reply && typeof reply === 'object' && (reply as { rule?: unknown }).rule
  const rule = stored && typeof stored === 'object' ? (stored as AlarmRule) : sent
  return rule.id !== undefined && rules.some((r) => r.id === rule.id) ? rules.map((r) => (r.id === rule.id ? rule : r)) : [...rules, rule]
}

function RangeBar({ label, range, scale, format, ph }: {
  label: string
  range: Range
  scale: Range
  format: (v: number) => string
  ph?: boolean
}) {
  const left = pct(range[0], scale)
  const right = pct(range[1], scale)
  return (
    <div className="st-rng">
      <div className="st-rnghead">
        <b>{label}</b>
        <span>{`${format(range[0])} – ${format(range[1])}`}</span>
      </div>
      <div className="st-rtrack" aria-hidden="true">
        <div className={ph ? 'st-rfill ok' : 'st-rfill'} style={{ left: `${left}%`, width: `${Math.max(4, right - left)}%` }} />
      </div>
      <div className="st-rticks" aria-hidden="true">
        <span>{format(scale[0])}</span>
        <span>{format(scale[1])}</span>
      </div>
    </div>
  )
}

function RangePair({ kind, label, range, text, disabled, onStep }: {
  kind: RangeKind
  label: string
  range: Range
  text: (v: number) => string
  disabled: boolean
  onStep: (end: 0 | 1, dir: -1 | 1) => void
}) {
  const ends: Array<{ end: 0 | 1; name: string }> = [
    { end: 0, name: 'ต่ำสุด' },
    { end: 1, name: 'สูงสุด' },
  ]
  const lim = RANGE_LIMITS[kind]
  return (
    <div className="st-tlist">
      {ends.map(({ end, name }) => {
        const min = end === 0 ? lim.min : +(range[0] + lim.gap).toFixed(1)
        const max = end === 1 ? lim.max : +(range[1] - lim.gap).toFixed(1)
        return (
          <div className="st-trow" key={end}>
            <span className="st-flb">{name}</span>
            <Stepper
              label={`${label}${name}`}
              value={range[end]}
              text={text(range[end])}
              min={min}
              max={max}
              busy={disabled}
              onStep={(d) => onStep(end, d)}
            />
          </div>
        )
      })}
    </div>
  )
}

export function SafeRangeBody({
  deviceId,
  pondTitle,
  backTo,
  backState,
  returnTo,
}: {
  deviceId: string
  pondTitle?: string
  backTo?: string
  backState?: unknown
  returnTo?: string
}) {
  const Heading = 'h2'
  const phone = useLayout() === 'phone'
  const live = usePond(deviceId)
  const phoneOnline = useOnline()
  const toast = useToast()
  const { role } = useSession()
  const { save, busy, error } = useBoardSave(deviceId)
  const [edits, setEdits] = useState<Partial<RangeForm>>({})
  const [stored, setStored] = useState<{ ts: number | undefined; rules: AlarmRule[] } | null>(null)
  const [partial, setPartial] = useState<string | null>(null)

  const canEdit = role !== null && can(role, 'rules.editRange')
  const attr = live.snapshot.client.alarm_rules
  const attrRules = rulesFrom(attr?.value)
  const rules = stored && stored.ts === attr?.ts ? stored.rules : attrRules
  const base = rules ? rangeFormFrom(rules) : null
  const form = base ? { ...base, ...edits } : null
  const changed = rules && form ? rangeChanges(rules, form) : { temp: false, ph: false }
  const dirty = canEdit && (changed.temp || changed.ph)
  const online = phoneOnline && live.view.online
  const errText = partial ?? error

  const edit = (e: Partial<RangeForm>) => {
    if (!busy && canEdit) setEdits((x) => ({ ...x, ...e }))
  }

  const doSave = async (): Promise<{ ok: boolean }> => {
    if (!rules || !form || !canEdit) return { ok: false }
    setPartial(null)
    let now = rules
    const sent = rangeRuleRequests(rules, form, changed, live.view.tempKey)
    for (const [i, rule] of sent.entries()) {
      const r = await save('alarms.rules.set', rule)
      if (!r.ok) {
        if (i > 0) setPartial(`บันทึกอุณหภูมิแล้ว แต่ยังไม่ได้บันทึก pH ${explainError(r.error).text}`)
        return { ok: false }
      }
      now = withRule(now, rule, r.reply)
      setStored({ ts: attr?.ts, rules: now })
    }
    setEdits({})
    toast.show('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว', { level: 'done' })
    return { ok: true }
  }

  const guard = useUnsavedGuard(dirty, doSave)
  const frameState: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'

  const handleSave = async () => {
    const res = await doSave()
    if (res.ok && returnTo) guard.leave(returnTo)
  }

  const body = (
    <div className="st-stack">
      {phone && (
        <p className="st-hint">
          <Phrases text="แอปจะแจ้งเตือนเมื่อน้ำออกนอกช่วงนี้นานเกิน 5 นาที และแถบเขียวในกราฟใช้ช่วงนี้" />
        </p>
      )}
      {!canEdit && <Note level="info">ลูกค้าดูช่วงปกติได้อย่างเดียว ร้านเท่านั้นที่ปรับช่วงนี้ได้</Note>}
      {!form ? (
        <Note level="warn">{MISSING}</Note>
      ) : (
        <>
          <div className="st-safe-pair">
            <section className="st-box" aria-label="อุณหภูมิน้ำ">
              <div className="st-cardhead">
                <Heading>อุณหภูมิน้ำ</Heading>
              </div>
              <RangeBar label="ช่วงอุณหภูมิ" range={form.temp} scale={TEMP_SCALE} format={(v) => `${v.toFixed(1)}°`} />
              <RangePair
                kind="temp"
                label="อุณหภูมิ"
                range={form.temp}
                text={(v) => `${v.toFixed(1)} °C`}
                disabled={!canEdit || busy}
                onStep={(end, d) => edit({ temp: stepRange(form.temp, end, d, 'temp') })}
              />
            </section>

            <section className="st-box" aria-label="ค่า pH">
              <div className="st-cardhead">
                <Heading>ค่า pH</Heading>
              </div>
              <RangeBar label="ช่วง pH" range={form.ph} scale={PH_SCALE} format={(v) => v.toFixed(1)} ph />
              <RangePair
                kind="ph"
                label="ค่า pH "
                range={form.ph}
                text={(v) => v.toFixed(1)}
                disabled={!canEdit || busy}
                onStep={(end, d) => edit({ ph: stepRange(form.ph, end, d, 'ph') })}
              />
              {canEdit && (
                <div style={{ marginTop: 'var(--sp-12)' }}>
                  <Button
                    variant="link"
                    size="sm"
                    disabled={busy}
                    onClick={() => edit({ temp: [...DEFAULT_RANGES.temp], ph: [...DEFAULT_RANGES.ph] })}
                  >
                    ใช้ค่าเริ่มต้น (24–28° · pH 7.0–8.2)
                  </Button>
                </div>
              )}
            </section>
          </div>

          <section className="st-sec" aria-label="แจ้งเตือนเมื่อ">
            <List>
              <ListRow
                icon="warn"
                tone="warn"
                title="ค่าออกนอกช่วงปลอดภัย"
                detail="ต้องนานเกิน 5 นาที กันเตือนพร่ำเพรื่อ"
                trailing={
                  <Switch
                    label="ค่าออกนอกช่วงปลอดภัย"
                    checked={form.alert}
                    disabled={!canEdit || busy}
                    onChange={(v) => edit({ alert: v })}
                  />
                }
              />
              <ListRow
                icon="guard"
                tone="guard"
                title="ปั๊มถูกตัดหรือถูกล็อก"
                detail="เปิดไว้เสมอ เพื่อความปลอดภัยของปลา"
                trailing={<Badge level="lock">เปิดตลอด</Badge>}
              />
            </List>
          </section>
          {!online && phoneOnline && <Note level="warn">ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้</Note>}
        </>
      )}
      {guard.dialog}
    </div>
  )

  if (!canEdit) {
    return (
      <DetailFrame title="ช่วงปกติของน้ำ" subtitle={pondTitle} backTo={backTo ?? '/settings'} backState={backState} state={frameState} onRetry={live.reload}>
        {body}
      </DetailFrame>
    )
  }

  return (
    <FormFrame
      title="ช่วงปกติของน้ำ"
      subtitle={pondTitle}
      backTo={backTo ?? '/settings'}
      backState={backState}
      state={frameState}
      onRetry={live.reload}
      save={{
        label: 'บันทึกลงบอร์ด',
        busy,
        error: errText,
        disabled: !dirty || !online,
        onSave: () => void handleSave(),
      }}
    >
      {body}
    </FormFrame>
  )
}

export function SafeRangeScreen({ shopAdd = false }: { shopAdd?: boolean }) {
  const { deviceId = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { ponds, loading, error, retry } = usePonds()
  const from = params.get('from')
  const returnTo = shopAdd ? '/shop/add?step=4' : from === '/start' ? '/start?step=3' : undefined
  const backTo = shopAdd ? '/shop/add' : returnTo ?? '/settings'

  if (loading || error) {
    return (
      <DetailFrame title="ช่วงปกติของน้ำ" backTo={backTo} state={error ? 'loadError' : 'loading'} onRetry={retry}>
        <div />
      </DetailFrame>
    )
  }

  const pond = ponds.find((p) => p.id === deviceId)
  if (!pond) {
    return (
      <DetailFrame title="ช่วงปกติของน้ำ" backTo={backTo}>
        <Empty
          icon="pond"
          tone="idle"
          title="ไม่พบบ่อนี้ในบัญชี"
          detail={shopAdd ? 'กลับไปหน้าเพิ่มบ่อเพื่อเลือกบอร์ดที่ต้องการ' : 'เปิดตั้งค่าจากหน้าตั้งค่า แล้วเลือกบ่อที่ต้องการ'}
          action={{ label: shopAdd ? 'กลับไปเพิ่มบ่อ' : 'กลับไปตั้งค่า', onClick: () => navigate(backTo) }}
        />
      </DetailFrame>
    )
  }

  return <SafeRangeBody key={pond.id} deviceId={pond.id} pondTitle={pondName(pond)} backTo={backTo} returnTo={returnTo} />
}
