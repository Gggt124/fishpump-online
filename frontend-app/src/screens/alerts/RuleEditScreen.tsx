import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { DetailFrame, FormFrame, type FrameState } from '@/app/frames'
import { qkRoot } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { useFormDraft, useUnsavedGuard } from '@/app/unsaved'
import { useOnline } from '@/app/useOnline'
import { explainError } from '@/domain/errors'
import { clockText } from '@/domain/format'
import { can } from '@/domain/permissions'
import {
  canAddCustomerRule, formatRuleValue, formToRule, isCriticalSeverity, MAX_CUSTOMER_RULES, parseRuleMeta,
  RULE_SIGNALS, ruleOwner, ruleSentence, ruleSeverityLabel, rulesFrom, ruleToForm, signalSpec, type AlarmRule,
  type RuleCondition, type RuleForm, type RuleGate, type RuleMetaEntry, type RuleSeverity,
} from '@/domain/rules'
import { num } from '@/domain/values'
import { useMutes } from '@/notify/useNotify'
import { useNotifyWrite } from '@/notify/useNotifyWrite'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import { useShopContact } from '@/pond/useShopPhone'
import { CallShop } from '@/screens/pond/CallShop'
import { useBoardSave } from '@/settings/useBoardSave'
import type { DeviceSnapshot } from '@/tb/live'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Empty } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { KeyValueRow, List, OptionRow, SectionHeader } from '@/ui/List'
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
    gate:
      form.gate === 'pump_on'
        ? { signal: 'relay1_on', when: true }
        : form.gate === 'pump_off'
          ? { signal: 'relay1_on', when: false }
          : form.gate === 'chiller_on'
            ? { signal: 'cooling_on', when: true }
            : form.gate === 'chiller_off'
              ? { signal: 'cooling_on', when: false }
              : null,
  })
}

export function RuleEditScreen() {
  const { ruleId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { role } = useSession()
  const phoneOnline = useOnline()
  const { pond, loading: pondsLoading, error: pondsError, retry: pondsRetry } = useCurrentPond(searchParams.get('pond'))

  if (pondsError || pondsLoading || !pond) {
    const st: FrameState = pondsError ? 'loadError' : pondsLoading ? 'loading' : 'ready'
    return (
      <DetailFrame title="กฎแจ้งเตือน" state={st} onRetry={pondsRetry}>
        {!pondsLoading && !pondsError && <Empty icon="pond" tone="idle" title="ไม่พบบ่อ" />}
      </DetailFrame>
    )
  }

  return (
    <RuleRouteForPond
      pondId={pond.id}
      ruleIdParam={ruleId}
      role={role}
      phoneOnline={phoneOnline}
      back={() => navigate(`/alerts/rules?pond=${pond.id}`)}
    />
  )
}

function RuleRouteForPond({
  pondId,
  ruleIdParam,
  role,
  phoneOnline,
  back,
}: {
  pondId: string
  ruleIdParam: string | undefined
  role: ReturnType<typeof useSession>['role']
  phoneOnline: boolean
  back: () => void
}) {
  const live = usePond(pondId)
  const st: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  if (live.loadFailed || live.loading) {
    return (
      <DetailFrame title="กฎแจ้งเตือน" state={st} onRetry={live.reload}>
        {null}
      </DetailFrame>
    )
  }

  const isNew = !ruleIdParam || ruleIdParam === 'new'
  const rules = rulesFrom(live.snapshot.client.alarm_rules?.value) ?? []
  const meta = parseRuleMeta(live.snapshot.server.rule_meta?.value ?? live.snapshot.client.rule_meta?.value)

  if (isNew) {
    if (!role || !can(role, 'rules.editOwn')) {
      return (
        <DetailFrame title="เพิ่มกฎไม่ได้">
          <Empty icon="lock" tone="idle" title="บัญชีนี้แก้กฎไม่ได้" action={{ label: 'กลับไปหน้ากฎ', onClick: back }} />
        </DetailFrame>
      )
    }
    if (!canAddCustomerRule(rules, meta)) {
      return (
        <DetailFrame title="เพิ่มกฎไม่ได้">
          <Empty
            icon="tune"
            tone="idle"
            title={`ใช้ครบ ${MAX_CUSTOMER_RULES} กฎแล้ว`}
            detail="ลบกฎเก่าออกก่อนจึงจะเพิ่มกฎใหม่ได้"
            action={{ label: 'กลับไปหน้ากฎ', onClick: back }}
          />
        </DetailFrame>
      )
    }
    return <CustomerRuleEditor key={`new:${pondId}`} pondId={pondId} existing={null} live={live} phoneOnline={phoneOnline} />
  }

  const numericId = Number(ruleIdParam)
  const rule = Number.isInteger(numericId) ? rules.find((r) => r.id === numericId) ?? null : null
  if (!rule) {
    return (
      <DetailFrame title="ไม่พบกฎนี้">
        <Empty icon="tune" tone="idle" title="ไม่พบกฎนี้บนบ่อ" action={{ label: 'กลับไปหน้ากฎ', onClick: back }} />
      </DetailFrame>
    )
  }

  const owner = ruleOwner(rule, rules, meta)
  if (owner === 'shop' || !role || !can(role, 'rules.editOwn') || owner === 'system' || owner === 'range') {
    return (
      <ShopOrReadOnlyRuleView
        pondId={pondId}
        rule={rule}
        owner={owner}
        metaEntry={rule.id !== undefined ? meta[String(rule.id)] : undefined}
        snapshot={live.snapshot}
        role={role}
      />
    )
  }

  return <CustomerRuleEditor key={`edit:${pondId}:${rule.id}`} pondId={pondId} existing={rule} live={live} phoneOnline={phoneOnline} />
}

function ShopOrReadOnlyRuleView({
  pondId,
  rule,
  owner,
  metaEntry,
  snapshot,
  role,
}: {
  pondId: string
  rule: AlarmRule
  owner: ReturnType<typeof ruleOwner>
  metaEntry: RuleMetaEntry | undefined
  snapshot: DeviceSnapshot
  role: ReturnType<typeof useSession>['role']
}) {
  const { name: shopName } = useShopContact()
  const mutes = useMutes()
  const notifyWrite = useNotifyWrite()
  const [confirmMuteCrit, setConfirmMuteCrit] = useState(false)

  const critical = isCriticalSeverity(rule.severity)
  const ruleId = rule.id
  const muted = ruleId !== undefined && mutes.isMuted(pondId, ruleId)
  const canToggleMute = !!role && can(role, 'notify.editSelf') && owner === 'shop' && ruleId !== undefined && !mutes.unavailable
  const spec = signalSpec(rule.signal)
  const shopDisplay = shopName ?? 'ร้าน'
  const shopSevText = ruleSeverityLabel(rule.severity)
  const shopSevKey = critical ? 'bad' : (rule.severity ?? '').toUpperCase().includes('INFO') ? 'info' : 'warn'
  const shopSevIcon = shopSevKey === 'bad' ? 'bad' : shopSevKey === 'info' ? 'info' : 'warn'
  const shopSevTone = shopSevKey === 'bad' ? 'bad' : shopSevKey === 'info' ? 'blue' : 'warn'

  const byText = metaEntry
    ? `${metaEntry.name ?? shopDisplay}${metaEntry.at ? ` · ${clockText(metaEntry.at)}` : ''}`
    : shopDisplay

  return (
    <DetailFrame title={rule.name}>
      <div className="al-stack">
        <div className="al-box al-prev-card">
          <Icon name={shopSevIcon} size={22} style="duo" tone={shopSevTone} />
          <div className="al-prev-body">
            <span className="al-prev-lvl">บอร์ดจะแจ้งระดับ <b className={shopSevKey}>{shopSevText}</b></span>
            <p className="al-prev-sent"><Phrases text={ruleSentence(rule)} /></p>
          </div>
        </div>

        <List>
          <KeyValueRow label="ค่าที่ตรวจ" value={spec?.label ?? rule.signal} />
          <KeyValueRow label="ตอนนี้" value={liveValueText(rule.signal, snapshot)} numeric />
          <KeyValueRow label="ระดับ" value={ruleSeverityLabel(rule.severity)} />
          <KeyValueRow label="สถานะกฎ" value={rule.enabled !== false ? 'เปิดไว้' : 'ปิดไว้'} />
          {owner === 'shop' && <KeyValueRow label="ตั้งโดย" value={byText} />}
        </List>

        {owner === 'shop' && ruleId !== undefined && (
          <div className="al-sec">
            {mutes.unavailable && <Note level="info">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>}
            <List>
              <div className="row al-rrow">
                <div className="al-rmain" style={{ cursor: 'default' }}>
                  <span className="rtx">
                    <span className="rt">ส่งแจ้งเตือนออนไลน์ให้ฉัน</span>
                    <span className="rd">เฉพาะบัญชีของคุณ · ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง</span>
                  </span>
                </div>
                <Switch
                  label="ส่งแจ้งเตือนออนไลน์ให้ฉัน"
                  checked={!muted}
                  busy={notifyWrite.busy}
                  disabled={!canToggleMute}
                  onChange={(send) => {
                    if (!send && critical) setConfirmMuteCrit(true)
                    else void notifyWrite.setMute(pondId, ruleId, !send)
                  }}
                />
              </div>
            </List>
            <Dialog
              open={confirmMuteCrit}
              title="หยุดส่งแจ้งเตือนกฎอันตรายนี้ไหม?"
              detail="จะไม่ส่งแจ้งเตือนออนไลน์สำหรับกฎนี้ในบัญชีของคุณ (ไม่มีผลกับไฟ LED หรือเสียงหน้าเครื่อง)"
              confirm={{
                label: 'หยุดส่ง',
                variant: 'danger',
                busy: notifyWrite.busy,
                onClick: async () => {
                  if (await notifyWrite.setMute(pondId, ruleId, true)) setConfirmMuteCrit(false)
                },
              }}
              cancel={{ onClick: () => setConfirmMuteCrit(false), disabled: notifyWrite.busy }}
            />
          </div>
        )}

        {owner === 'shop' && (
          <>
            <Note level="info">อยากเปลี่ยนค่าในกฎนี้ ให้ร้านที่ดูแลแก้ให้</Note>
            <CallShop />
          </>
        )}
      </div>
    </DetailFrame>
  )
}

function CustomerRuleEditor({
  pondId,
  existing,
  live,
  phoneOnline,
}: {
  pondId: string
  existing: AlarmRule | null
  live: ReturnType<typeof usePond>
  phoneOnline: boolean
}) {
  const qc = useQueryClient()
  const toast = useToast()
  const { save: saveBoard, busy, error: boardError } = useBoardSave(pondId)

  const [savedForm] = useState<RuleForm>(() => ruleToForm(existing))
  const { draft, set, dirty } = useFormDraft<RuleForm>(savedForm)
  const form = draft ?? savedForm

  const [signalSheet, setSignalSheet] = useState(false)
  const [advOpen, setAdvOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)

  const isNew = existing === null
  const spec = signalSpec(form.signal) ?? RULE_SIGNALS[0]
  const isBool = spec.type === 'boolean'
  const online = live.view.online
  const frameState: FrameState = !phoneOnline ? 'phoneOffline' : 'ready'

  const performSave = async (): Promise<{ ok: boolean }> => {
    setValidationError(null)
    if (!online) {
      const msg = 'ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'
      setValidationError(msg)
      return { ok: false }
    }
    const built = formToRule(form)
    if (!built.ok) {
      setValidationError(built.error)
      return { ok: false }
    }
    const res = await saveBoard('alarms.rules.set', built.rule)
    if (!res.ok) return { ok: false }
    toast.show(isNew ? 'เพิ่มกฎแล้ว' : 'บันทึกกฎแล้ว', { level: 'done' })
    void qc.invalidateQueries({ queryKey: qkRoot('ponds') })
    void qc.invalidateQueries({ queryKey: qkRoot('pond-summary') })
    return { ok: true }
  }

  const { dialog, leave } = useUnsavedGuard(dirty, performSave)

  const onSaveClick = async () => {
    const r = await performSave()
    if (r.ok) leave(`/alerts/rules?pond=${pondId}`)
  }

  const onDeleteConfirm = async () => {
    if (!existing?.id || deleting) return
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
    leave(`/alerts/rules?pond=${pondId}`)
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

  const gateOptions: Array<{ value: RuleGate; text: string }> =
    form.gate === 'chiller_on' || form.gate === 'chiller_off'
      ? [
          { value: 'any', text: 'ตลอดเวลา' },
          { value: 'chiller_on', text: 'ชิลเลอร์เปิด' },
          { value: 'chiller_off', text: 'ชิลเลอร์ปิด' },
        ]
      : [
          { value: 'any', text: 'ตลอดเวลา' },
          { value: 'pump_on', text: 'ปั๊มเปิด' },
          { value: 'pump_off', text: 'ปั๊มปิด' },
        ]

  const formSevOpt = sevOptions.find((o) => o.value === form.severity) ?? sevOptions[1]
  const formSevCls = formSevOpt.value === 'critical' ? 'bad' : formSevOpt.value === 'info' ? 'info' : 'warn'

  return (
    <FormFrame
      title={isNew ? 'เพิ่มกฎแจ้งเตือน' : existing.name}
      state={frameState}
      save={{ label: 'บันทึกลงบอร์ด', busy, error: validationError ?? boardError, onSave: () => void onSaveClick() }}
    >
      <div className="al-stack">
        {!online && <Note level="warn">ติดต่อบ่อไม่ได้ตอนนี้ บันทึกลงบอร์ดไม่ได้</Note>}

        <div className="al-box al-prev-card" aria-live="polite">
          <Icon name={formSevOpt.icon} size={22} style="duo" tone={formSevOpt.tone} />
          <div className="al-prev-body">
            <span className="al-prev-lvl">บอร์ดจะแจ้งระดับ <b className={formSevCls}>{formSevOpt.text}</b></span>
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
          placeholder="เช่น น้ำร้อนตอนกลางวัน"
          error={validationError && validationError.includes('ชื่อกฎ') ? validationError : undefined}
        />

        <div className="al-field">
          <SectionHeader title="ค่าที่ตรวจ" />
          <List>
            <OptionRow
              icon={spec.icon}
              tone={spec.tone}
              title={spec.label}
              detail={`ตอนนี้ ${liveValueText(spec.key, live.snapshot)}`}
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

        <div className="al-sec">
          <div>
            <Button variant="link" size="sm" aria-expanded={advOpen} onClick={() => setAdvOpen((v) => !v)}>
              {advOpen ? 'ซ่อนตั้งค่าขั้นสูง' : 'ตั้งค่าขั้นสูง'}
            </Button>
          </div>
          {advOpen && (
            <div className="al-adv">
              {!isBool && form.condition !== 'stale' && (
                <div className="al-field">
                  <span className="flb">ช่วงกันสั่น (hysteresis)</span>
                  <Stepper
                    label="ช่วงกันสั่น"
                    value={form.hysteresis}
                    text={formatRuleValue(form.signal, form.hysteresis, true)}
                    min={0}
                    max={Math.max(0, Math.round((spec.step * 10) * 100) / 100)}
                    onStep={(d) => set({ hysteresis: stepNum(form.hysteresis, d, spec.step, 0, spec.step * 10) })}
                  />
                </div>
              )}
              <div className="al-field">
                <span className="flb">ตรวจเฉพาะตอน</span>
                <Segmented
                  label="ตรวจเฉพาะตอน"
                  value={form.gate}
                  options={gateOptions}
                  onChange={(gate) => set({ gate })}
                />
              </div>
              <List>
                <div className="row al-rrow">
                  <div className="al-rmain" style={{ cursor: 'default' }}>
                    <span className="rtx">
                      <span className="rt">ค้างไว้จนกว่าจะกดรับทราบ</span>
                      <span className="rd">แม้ค่ากลับมาปกติแล้ว เรื่องแจ้งจะยังค้างอยู่</span>
                    </span>
                  </div>
                  <Switch label="ค้างไว้จนกว่าจะกดรับทราบ" checked={form.latch} onChange={(latch) => set({ latch })} />
                </div>
              </List>
            </div>
          )}
        </div>

        {!isNew && existing.id !== undefined && (
          <div>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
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
              detail={`ตอนนี้ ${liveValueText(s.key, live.snapshot)}`}
              selected={s.key === form.signal}
              onSelect={() => pickSignal(s.key)}
            />
          ))}
        </div>
      </Sheet>

      <Dialog
        open={confirmDelete}
        title="ลบกฎนี้ไหม?"
        detail={existing?.name}
        confirm={{ label: 'ลบกฎ', variant: 'danger', busy: deleting, onClick: () => void onDeleteConfirm() }}
        cancel={{ label: 'ยกเลิก', onClick: () => setConfirmDelete(false), disabled: deleting }}
      />

      {dialog}
    </FormFrame>
  )
}
