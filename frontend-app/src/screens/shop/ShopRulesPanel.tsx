import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate, useParams } from 'react-router'
import { DetailFrame, FormFrame, type FrameState } from '@/app/frames'
import { qkRoot } from '@/app/queryKeys'
import { pondBackStateOf } from '@/app/safeFrom'
import { useSession } from '@/app/session'
import { useFormDraft, useUnsavedGuard } from '@/app/unsaved'
import { useOnline } from '@/app/useOnline'
import { explainError } from '@/domain/errors'
import { can } from '@/domain/permissions'
import {
  formatRuleValue, formToRule, nextShopRuleId, parseRuleMeta, RULE_SIGNALS, ruleOwner, ruleSentence,
  rulesFrom, ruleSummaryText, ruleToForm, signalSpec, type AlarmRule,
  type RuleCondition, type RuleForm, type RuleSeverity,
} from '@/domain/rules'
import { num } from '@/domain/values'
import { usePondLive } from '@/pond/usePondLive'
import { useShopSave } from '@/shop/useShopSave'
import type { DeviceSnapshot } from '@/tb/live'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Empty } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { List, OptionRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Segmented } from '@/ui/Segmented'
import { Sheet } from '@/ui/Sheet'
import { Stepper } from '@/ui/Stepper'
import { StepSlider } from '@/ui/StepSlider'
import { Switch } from '@/ui/Switch'
import { TextField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'

const DELAY_STEPS = [
  { value: 0, text: 'ทันที' },
  { value: 60, text: '1 นาที' },
  { value: 300, text: '5 นาที' },
  { value: 900, text: '15 นาที' },
  { value: 1800, text: '30 นาที' },
  { value: 3600, text: '1 ชม.' },
]

const STALE_STEPS = [
  { value: 10, text: '10 วิ' },
  { value: 30, text: '30 วิ' },
  { value: 60, text: '1 นาที' },
  { value: 300, text: '5 นาที' },
  { value: 900, text: '15 นาที' },
]

function snapClosest(value: number, steps: ReadonlyArray<{ value: number }>): number {
  let best = steps[0].value
  let diff = Math.abs(value - best)
  for (const s of steps) {
    const d = Math.abs(value - s.value)
    if (d < diff) {
      best = s.value
      diff = d
    }
  }
  return best
}

function liveValueText(signal: string, snapshot: DeviceSnapshot): string {
  const entry = snapshot.telemetry[signal]
  if (!entry) return 'ไม่มีค่า'
  const spec = signalSpec(signal)
  if (spec?.type === 'boolean') return entry.value ? 'ไม่ตอบ' : 'ปกติ'
  const v = num(entry)
  if (v === null) return 'ไม่มีค่า'
  return formatRuleValue(signal, v, true)
}

function previewSentence(form: RuleForm): string {
  const built = formToRule({ ...form, name: form.name.trim() || 'กฎ' })
  if (built.ok) return ruleSentence(built.rule)
  return ruleSentence({
    signal: form.signal,
    condition: form.condition,
    threshold: form.threshold,
    lo: form.lo,
    hi: form.hi,
    delay_sec: form.delaySec,
    gate: null,
  })
}

function applyReply(rules: AlarmRule[], sent: AlarmRule, reply: unknown): AlarmRule[] {
  const rec = reply && typeof reply === 'object' ? (reply as { rule?: unknown }).rule : undefined
  const rule = rec && typeof rec === 'object' ? (rec as AlarmRule) : sent
  if (rule.id !== undefined && rules.some((r) => r.id === rule.id)) {
    return rules.map((r) => (r.id === rule.id ? rule : r))
  }
  return [...rules, rule]
}

/** Shop rules list (`/shop/pond/:deviceId/rules`): only manages shop rules (1000..64999). */
export function ShopRulesPanel() {
  const live = usePondLive()
  const deviceId = live.pondId
  const navigate = useNavigate()
  const location = useLocation()
  const phoneOnline = useOnline()
  const toast = useToast()
  const { role } = useSession()
  const { save: saveBoard } = useShopSave(deviceId)

  const [stored, setStored] = useState<{ ts: number | undefined; rules: AlarmRule[] } | null>(null)
  const [togglingId, setTogglingId] = useState<number | null>(null)

  const attr = live.snapshot.client.alarm_rules
  const attrRules = rulesFrom(attr?.value) ?? []
  const rules = stored && stored.ts === attr?.ts ? stored.rules : attrRules
  const meta = parseRuleMeta(live.snapshot.server.rule_meta?.value ?? live.snapshot.client.rule_meta?.value)
  const shopRules = rules.filter((r) => ruleOwner(r, rules, meta) === 'shop')

  const online = live.view.online && phoneOnline
  const canEdit = !!role && can(role, 'rules.editShop')
  const canAdd = canEdit && nextShopRuleId(rules) !== null

  const toggleRule = async (r: AlarmRule, nextEnabled: boolean) => {
    if (!canEdit || !online || togglingId !== null || r.id === undefined) return
    setTogglingId(r.id)
    const payload: AlarmRule = { ...r, enabled: nextEnabled }
    const res = await saveBoard('alarms.rules.set', payload)
    setTogglingId(null)
    if (!res.ok) {
      toast.show(explainError(res.error).text, { level: 'bad' })
      return
    }
    setStored({ ts: attr?.ts, rules: applyReply(rules, payload, res.reply) })
    toast.show(nextEnabled ? 'เปิดกฎแล้ว' : 'ปิดกฎแล้ว', { level: 'done' })
  }

  const backTo = `/shop/pond/${deviceId}?tab=tech`
  const backState = pondBackStateOf(location.state)
  const forwardState = backState ? { pondBackTo: backState.backTo } : undefined
  const frameState: FrameState = !phoneOnline ? 'phoneOffline' : 'ready'

  return (
    <DetailFrame title="กฎจากร้าน" subtitle={live.name} backTo={backTo} backState={backState} state={frameState}>
      <div className="al-stack">
        <Note level="info">บอร์ดตรวจกฎเหล่านี้เองตลอดเวลา ลูกค้าเห็นกฎ และปิดการส่งแจ้งเตือนออนไลน์ของบัญชีตัวเองได้ (ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง)</Note>
        {!live.view.online && <Note level="warn">ติดต่อบ่อไม่ได้ตอนนี้ แก้กฎบนบอร์ดไม่ได้</Note>}

        <div className="al-sech">
          <SectionHeader title={`กฎของร้านในบ่อนี้ · ${shopRules.length}`} />
          {canEdit && (
            <Button
              variant="link"
              size="sm"
              icon={canAdd ? 'add' : undefined}
              disabled={!canAdd || !online}
              onClick={() => navigate(`/shop/pond/${deviceId}/rules/new`, { state: forwardState })}
            >
              {canAdd ? 'เพิ่มกฎ' : 'เต็มแล้ว'}
            </Button>
          )}
        </div>

        {shopRules.length === 0 ? (
          <Empty icon="tune" tone="idle" title="ยังไม่มีกฎของร้านในบ่อนี้" detail="กดเพิ่มกฎเพื่อตั้งเตือนสำหรับบ่อนี้" />
        ) : (
          <List>
            {shopRules.map((r) => {
              const spec = signalSpec(r.signal)
              const icon = spec?.icon ?? 'shield'
              const tone = spec?.tone ?? 'blue'
              const enabled = r.enabled !== false
              const summary = ruleSummaryText(r)
              return (
                <div className="row al-rrow" key={r.id ?? r.name}>
                  <button
                    type="button"
                    className="al-rmain"
                    onClick={() => r.id !== undefined && navigate(`/shop/pond/${deviceId}/rules/${r.id}`, { state: forwardState })}
                  >
                    <span className={enabled ? 'rico' : 'rico idle'}>
                      <Icon name={icon} size={22} style={enabled ? 'duo' : 'line'} tone={enabled ? tone : undefined} />
                    </span>
                    <span className="rtx">
                      <span className="rt">{r.name}</span>
                      <span className="rd">{summary}</span>
                    </span>
                    <span className="chev">
                      <Icon name="right" size={16} />
                    </span>
                  </button>
                  <Switch
                    label={`เปิดใช้กฎ ${r.name}`}
                    checked={enabled}
                    busy={togglingId === r.id}
                    disabled={!canEdit || !online || (togglingId !== null && togglingId !== r.id)}
                    onChange={(next) => void toggleRule(r, next)}
                  />
                </div>
              )
            })}
          </List>
        )}

        <Note level="info">กฎของลูกค้าเอง ร้านดูได้ในหน้า &quot;ตั้งค่าจากร้าน&quot; แต่ไม่แก้แทน</Note>
      </div>
    </DetailFrame>
  )
}

/** Create or edit a single shop rule (`/shop/pond/:deviceId/rules/new` or `:ruleId`). */
export function ShopRuleEditPanel() {
  const { ruleId } = useParams()
  const live = usePondLive()
  const deviceId = live.pondId
  const navigate = useNavigate()
  const location = useLocation()
  const phoneOnline = useOnline()
  const { role } = useSession()

  const rules = rulesFrom(live.snapshot.client.alarm_rules?.value) ?? []
  const meta = parseRuleMeta(live.snapshot.server.rule_meta?.value ?? live.snapshot.client.rule_meta?.value)
  const isNew = !ruleId || ruleId === 'new'
  const backTo = `/shop/pond/${deviceId}/rules`
  const pondBack = pondBackStateOf(location.state)
  const forwardState = pondBack ? { pondBackTo: pondBack.backTo } : undefined

  if (!role || !can(role, 'rules.editShop')) {
    return (
      <DetailFrame title="แก้กฎไม่ได้" subtitle={live.name} backTo={backTo} backState={forwardState}>
        <Empty icon="lock" tone="idle" title="บัญชีนี้แก้กฎของร้านไม่ได้" action={{ label: 'กลับไปกฎจากร้าน', onClick: () => navigate(backTo, { state: forwardState }) }} />
      </DetailFrame>
    )
  }

  if (isNew) {
    const newId = nextShopRuleId(rules)
    if (newId === null) {
      return (
        <DetailFrame title="เพิ่มกฎไม่ได้" subtitle={live.name} backTo={backTo} backState={forwardState}>
          <Empty icon="tune" tone="idle" title="กฎของร้านเต็มแล้ว" action={{ label: 'กลับไปกฎจากร้าน', onClick: () => navigate(backTo, { state: forwardState }) }} />
        </DetailFrame>
      )
    }
    return <ShopRuleEditor key={`new:${deviceId}`} pondId={deviceId} pondName={live.name} existing={null} assignedId={newId} online={live.view.online} phoneOnline={phoneOnline} snapshot={live.snapshot} backState={forwardState} />
  }

  const numericId = Number(ruleId)
  const rule = Number.isInteger(numericId) ? rules.find((r) => r.id === numericId) ?? null : null
  if (!rule) {
    return (
      <DetailFrame title="ไม่พบกฎนี้" subtitle={live.name} backTo={backTo} backState={forwardState}>
        <Empty icon="tune" tone="idle" title="ไม่พบกฎนี้บนบ่อ" action={{ label: 'กลับไปกฎจากร้าน', onClick: () => navigate(backTo, { state: forwardState }) }} />
      </DetailFrame>
    )
  }

  if (ruleOwner(rule, rules, meta) !== 'shop') {
    return (
      <DetailFrame title="แก้กฎนี้ไม่ได้" subtitle={live.name} backTo={backTo} backState={forwardState}>
        <Empty
          icon="lock"
          tone="idle"
          title="กฎนี้เป็นของลูกค้าหรือระบบ"
          detail="ร้านดูได้อย่างเดียวในหน้าตั้งค่าจากร้าน"
          action={{ label: 'กลับไปกฎจากร้าน', onClick: () => navigate(backTo, { state: forwardState }) }}
        />
      </DetailFrame>
    )
  }

  return (
    <ShopRuleEditor
      key={`edit:${deviceId}:${rule.id}`}
      pondId={deviceId}
      pondName={live.name}
      existing={rule}
      assignedId={rule.id ?? null}
      online={live.view.online}
      phoneOnline={phoneOnline}
      snapshot={live.snapshot}
      backState={forwardState}
    />
  )
}

function ShopRuleEditor({
  pondId,
  pondName,
  existing,
  assignedId,
  online,
  phoneOnline,
  snapshot,
  backState,
}: {
  pondId: string
  pondName: string
  existing: AlarmRule | null
  assignedId: number | null
  online: boolean
  phoneOnline: boolean
  snapshot: DeviceSnapshot
  backState?: { pondBackTo: string }
}) {
  const qc = useQueryClient()
  const toast = useToast()
  const { save: saveBoard, busy, error: boardError } = useShopSave(pondId)

  const [savedForm] = useState<RuleForm>(() => ruleToForm(existing))
  const { draft, set, dirty } = useFormDraft<RuleForm>(savedForm)
  const form = draft ?? savedForm

  const [signalSheet, setSignalSheet] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)

  const isNew = existing === null
  const spec = signalSpec(form.signal) ?? RULE_SIGNALS[0]
  const isBool = spec.type === 'boolean'
  const canSend = online && phoneOnline
  const backTo = `/shop/pond/${pondId}/rules`

  const performSave = async (): Promise<{ ok: boolean }> => {
    setValidationError(null)
    if (!canSend) {
      setValidationError('ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้')
      return { ok: false }
    }
    const built = formToRule({ ...form, ...(assignedId !== null ? { id: assignedId } : {}) })
    if (!built.ok) {
      setValidationError(built.error)
      return { ok: false }
    }
    const payload: AlarmRule = assignedId !== null ? { ...built.rule, id: assignedId } : built.rule
    const res = await saveBoard('alarms.rules.set', payload)
    if (!res.ok) return { ok: false }
    toast.show(isNew ? 'เพิ่มกฎแล้ว' : 'บันทึกกฎแล้ว', { level: 'done' })
    void qc.invalidateQueries({ queryKey: qkRoot('ponds') })
    void qc.invalidateQueries({ queryKey: qkRoot('pond-summary') })
    return { ok: true }
  }

  const { dialog, leave } = useUnsavedGuard(dirty, performSave)

  const onSaveClick = async () => {
    const r = await performSave()
    if (r.ok) leave(backTo, backState ? { state: backState } : undefined)
  }

  const onDeleteConfirm = async () => {
    if (existing?.id === undefined || deleting || !canSend) return
    setDeleting(true)
    const res = await saveBoard('alarms.rules.delete', { id: existing.id })
    setDeleting(false)
    setConfirmDelete(false)
    if (!res.ok) {
      toast.show(explainError(res.error).text, { level: 'bad' })
      return
    }
    toast.show('ลบกฎแล้ว', { level: 'done' })
    void qc.invalidateQueries({ queryKey: qkRoot('ponds') })
    void qc.invalidateQueries({ queryKey: qkRoot('pond-summary') })
    leave(backTo, backState ? { state: backState } : undefined)
  }

  const pickSignal = (key: string) => {
    const nextSpec = signalSpec(key)
    if (!nextSpec) return
    const nextIsBool = nextSpec.type === 'boolean'
    set({
      signal: key,
      condition: nextIsBool ? 'is_true' : form.condition === 'is_true' ? 'above' : form.condition,
      threshold: nextSpec.defaults[0],
      lo: nextSpec.defaults[1],
      hi: nextSpec.defaults[2],
      hysteresis: nextIsBool ? 0 : nextSpec.step,
    })
    setSignalSheet(false)
  }

  const stepNum = (val: number, dir: -1 | 1, step: number, min: number, max: number) => {
    const next = Math.round((val + dir * step) * 100) / 100
    return Math.min(max, Math.max(min, next))
  }

  const condOptions: Array<{ value: RuleCondition; text: string }> = [
    { value: 'above', text: 'สูงกว่า' },
    { value: 'below', text: 'ต่ำกว่า' },
    { value: form.condition === 'inside' ? 'inside' : 'outside', text: form.condition === 'inside' ? 'ในช่วง' : 'นอกช่วง' },
    { value: 'stale', text: 'ไม่ส่งค่า' },
  ]

  const sevOptions: Array<{ value: RuleSeverity; text: string; icon: 'bad' | 'warn' | 'info'; tone: 'bad' | 'warn' | 'blue' }> = [
    { value: 'critical', text: 'อันตราย', icon: 'bad', tone: 'bad' },
    { value: 'warning', text: 'เตือน', icon: 'warn', tone: 'warn' },
    { value: 'info', text: 'ข้อมูล', icon: 'info', tone: 'blue' },
  ]

  const formSevOpt = sevOptions.find((o) => o.value === form.severity) ?? sevOptions[1]
  const formSevCls = formSevOpt.value === 'critical' ? 'bad' : formSevOpt.value === 'info' ? 'info' : 'warn'
  const frameState: FrameState = !phoneOnline ? 'phoneOffline' : 'ready'

  return (
    <FormFrame
      title={isNew ? 'เพิ่มกฎจากร้าน' : existing.name}
      subtitle={pondName}
      backTo={backTo}
      backState={backState}
      state={frameState}
      save={{
        label: 'บันทึกลงบอร์ด',
        busy,
        error: validationError ?? boardError,
        disabled: !canSend,
        onSave: () => void onSaveClick(),
      }}
    >
      <div className="al-stack">
        {!online && <Note level="warn">ติดต่อบ่อไม่ได้ตอนนี้ บันทึกลงบอร์ดไม่ได้</Note>}

        <div className="al-box al-prev-card" aria-live="polite">
          <Icon name={formSevOpt.icon} size={22} style="duo" tone={formSevOpt.tone} />
          <div className="al-prev-body">
            <span className="al-prev-lvl">
              บอร์ดจะแจ้งระดับ <b className={formSevCls}>{formSevOpt.text}</b> ถึงร้านและลูกค้า
            </span>
            <p className="al-prev-sent"><Phrases text={previewSentence(form)} /></p>
          </div>
        </div>

        <div className="al-formcard">
          <TextField
            label="ชื่อกฎ"
            value={form.name}
            onChange={(name) => {
              setValidationError(null)
              set({ name })
            }}
            placeholder="เช่น ไฟตกหรือน้ำร้อน"
            error={validationError && validationError.includes('ชื่อกฎ') ? validationError : undefined}
          />

          <div className="al-field">
            <SectionHeader title="ค่าที่ตรวจ" />
            <List>
              <OptionRow
                icon={spec.icon}
                tone={spec.tone}
                title={spec.label}
                detail={`ตอนนี้ ${liveValueText(spec.key, snapshot)}`}
                selected
                onSelect={() => setSignalSheet(true)}
              />
            </List>
          </div>

          <div className="al-field">
            <span className="flb">เงื่อนไข</span>
            {isBool ? (
              <Note level="info">แจ้งเตือนเมื่ออุปกรณ์หรือเซนเซอร์ไม่ตอบ</Note>
            ) : (
              <Segmented
                label="เงื่อนไข"
                value={form.condition}
                options={condOptions}
                onChange={(condition) => set({ condition })}
              />
            )}
          </div>

          {!isBool && form.condition === 'stale' && (
            <div className="al-field">
              <span className="flb">ไม่ส่งค่านานเกิน</span>
              <StepSlider
                label="ไม่ส่งค่านานเกิน"
                steps={STALE_STEPS}
                value={snapClosest(form.staleSec, STALE_STEPS)}
                onChange={(staleSec) => set({ staleSec })}
              />
            </div>
          )}

          {!isBool && (form.condition === 'above' || form.condition === 'below') && (
            <div className="al-field">
              <span className="flb">ค่าที่ตั้ง</span>
              <Stepper
                label="ค่าที่ตั้ง"
                value={form.threshold}
                text={formatRuleValue(form.signal, form.threshold, true)}
                min={spec.min}
                max={spec.max}
                onStep={(d) => set({ threshold: stepNum(form.threshold, d, spec.step, spec.min, spec.max) })}
              />
            </div>
          )}

          {!isBool && (form.condition === 'outside' || form.condition === 'inside') && (
            <div className="al-pair">
              <div className="al-field">
                <span className="flb">ค่าต่ำสุด</span>
                <Stepper
                  label="ค่าต่ำสุด"
                  value={form.lo}
                  text={formatRuleValue(form.signal, form.lo, true)}
                  min={spec.min}
                  max={Math.round((form.hi - spec.step) * 100) / 100}
                  onStep={(d) => set({ lo: stepNum(form.lo, d, spec.step, spec.min, form.hi - spec.step) })}
                />
              </div>
              <div className="al-field">
                <span className="flb">ค่าสูงสุด</span>
                <Stepper
                  label="ค่าสูงสุด"
                  value={form.hi}
                  text={formatRuleValue(form.signal, form.hi, true)}
                  min={Math.round((form.lo + spec.step) * 100) / 100}
                  max={spec.max}
                  onStep={(d) => set({ hi: stepNum(form.hi, d, spec.step, form.lo + spec.step, spec.max) })}
                />
              </div>
            </div>
          )}

          <div className="al-field">
            <span className="flb">ต้องเป็นแบบนี้นาน</span>
            <StepSlider
              label="ต้องเป็นแบบนี้นาน"
              steps={DELAY_STEPS}
              value={snapClosest(form.delaySec, DELAY_STEPS)}
              onChange={(delaySec) => set({ delaySec })}
            />
          </div>

          <div className="al-field">
            <span className="flb">ระดับ</span>
            <Segmented
              label="ระดับ"
              value={form.severity}
              options={sevOptions}
              onChange={(severity) => set({ severity })}
            />
          </div>
        </div>

        <Note level="info">ใช้กับบ่อนี้บ่อเดียว · ลูกค้าเห็นกฎนี้ในหน้ารวมกฎ แต่แก้ไม่ได้</Note>

        {!isNew && existing.id !== undefined && (
          <div>
            <Button variant="danger" disabled={!canSend} onClick={() => setConfirmDelete(true)}>
              ลบกฎนี้
            </Button>
          </div>
        )}
      </div>

      <Sheet open={signalSheet} onClose={() => setSignalSheet(false)} title="เลือกค่าที่ตรวจ">
        <div role="radiogroup" aria-label="เลือกค่าที่ตรวจ" className="al-stack">
          {RULE_SIGNALS.map((s) => (
            <OptionRow
              key={s.key}
              icon={s.icon}
              tone={s.tone}
              title={s.label}
              detail={`ตอนนี้ ${liveValueText(s.key, snapshot)}`}
              selected={s.key === form.signal}
              onSelect={() => pickSignal(s.key)}
            />
          ))}
        </div>
      </Sheet>

      <Dialog
        open={confirmDelete}
        title="ลบกฎนี้ไหม?"
        detail="ลูกค้าจะไม่เห็นกฎนี้อีก"
        confirm={{ label: 'ลบกฎ', variant: 'danger', busy: deleting, onClick: () => void onDeleteConfirm() }}
        cancel={{ label: 'ยกเลิก', onClick: () => setConfirmDelete(false), disabled: deleting }}
      />

      {dialog}
    </FormFrame>
  )
}
