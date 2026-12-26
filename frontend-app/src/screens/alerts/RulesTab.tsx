import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { explainError } from '@/domain/errors'
import { can } from '@/domain/permissions'
import {
  canAddCustomerRule, formatRuleValue, isCriticalSeverity, MAX_CUSTOMER_RULES, parseRuleMeta, rangeOfRule,
  ruleOwner, rulesFrom, ruleSummaryText, signalSpec, type AlarmRule,
} from '@/domain/rules'
import { useMutes } from '@/notify/useNotify'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import { rememberPond } from '@/pond/usePonds'
import { useShopContact } from '@/pond/useShopPhone'
import { useBoardSave } from '@/settings/useBoardSave'
import { pondName } from '@/tb/queries'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Empty, Skeleton } from '@/ui/Feedback'
import { FilterChip } from '@/ui/FilterChip'
import type { Tone } from '@/ui/Icon'
import { Icon } from '@/ui/Icon'
import { List, ListRow, KeyValueRow, OptionRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/Sheet'
import { Switch } from '@/ui/Switch'
import { useToast } from '@/ui/Toast'

function applyReply(rules: AlarmRule[], sent: AlarmRule, reply: unknown): AlarmRule[] {
  const rec = reply && typeof reply === 'object' ? (reply as { rule?: unknown }).rule : undefined
  const rule = rec && typeof rec === 'object' ? (rec as AlarmRule) : sent
  if (rule.id !== undefined && rules.some((r) => r.id === rule.id)) {
    return rules.map((r) => (r.id === rule.id ? rule : r))
  }
  return [...rules, rule]
}

export function RulesTab() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { role } = useSession()
  const { name: shopName } = useShopContact()
  const { pond, ponds, loading: pondsLoading, error: pondsError, retry: pondsRetry, choose } = useCurrentPond(searchParams.get('pond'))
  const [pickingPond, setPickingPond] = useState(false)

  if (pondsError) {
    return (
      <div className="al-stack">
        <Note level="bad">โหลดรายชื่อบ่อไม่สำเร็จ</Note>
        <div>
          <Button variant="secondary" size="sm" onClick={pondsRetry}>
            ลองใหม่
          </Button>
        </div>
      </div>
    )
  }

  if (pondsLoading || !pond) {
    if (!pondsLoading && ponds.length === 0) {
      return <Empty icon="pond" tone="idle" title="ยังไม่มีบ่อในบัญชีนี้" />
    }
    return (
      <div className="al-stack" aria-busy="true">
        <Skeleton w="100%" h={72} r={16} />
        <Skeleton w="100%" h={140} r={16} />
      </div>
    )
  }

  return (
    <div className="al-stack">
      {ponds.length > 1 && (
        <div className="chips">
          <FilterChip label="บ่อ" text={pondName(pond)} onClick={() => setPickingPond(true)} />
        </div>
      )}
      <RulesForPond pondId={pond.id} role={role} shopName={shopName} />
      <Sheet open={pickingPond} onClose={() => setPickingPond(false)} title="เลือกบ่อ">
        <div role="radiogroup" aria-label="เลือกบ่อ" className="al-stack">
          {ponds.map((p) => {
            const lvl = p.view?.level ?? 'off'
            const tone: Tone = lvl === 'bad' ? 'bad' : lvl === 'warn' ? 'warn' : lvl === 'off' ? 'off' : 'guard'
            return (
              <OptionRow
                key={p.id}
                icon="pond"
                tone={tone}
                title={pondName(p)}
                selected={p.id === pond.id}
                onSelect={() => {
                  choose(p.id)
                  setSearchParams({ pond: p.id })
                  setPickingPond(false)
                }}
              />
            )
          })}
        </div>
      </Sheet>
    </div>
  )
}

function RulesForPond({ pondId, role, shopName }: { pondId: string; role: ReturnType<typeof useSession>['role']; shopName: string | null }) {
  const layout = useLayout()
  const navigate = useNavigate()
  const toast = useToast()
  const live = usePond(pondId)
  const mutes = useMutes()
  const { save: saveBoard } = useBoardSave(pondId)

  const [stored, setStored] = useState<{ pondId: string; ts: number | undefined; rules: AlarmRule[] } | null>(null)
  const [togglingId, setTogglingId] = useState<number | null>(null)

  if (live.loadFailed) {
    return (
      <div className="al-stack">
        <Note level="bad">โหลดข้อมูลบ่อไม่สำเร็จ</Note>
        <div>
          <Button variant="secondary" size="sm" onClick={live.reload}>
            ลองใหม่
          </Button>
        </div>
      </div>
    )
  }

  if (live.loading) {
    return (
      <div className="al-stack" aria-busy="true">
        <Skeleton w="100%" h={72} r={16} />
        <Skeleton w="100%" h={140} r={16} />
      </div>
    )
  }

  const attr = live.snapshot.client.alarm_rules
  const attrRules = rulesFrom(attr?.value) ?? []
  const rules = stored && stored.pondId === pondId && stored.ts === attr?.ts ? stored.rules : attrRules
  const meta = parseRuleMeta(live.snapshot.server.rule_meta?.value ?? live.snapshot.client.rule_meta?.value)

  const customerRules = rules.filter((r) => ruleOwner(r, rules, meta) === 'customer')
  const shopRules = rules.filter((r) => ruleOwner(r, rules, meta) === 'shop')
  const rangeRules = rules.filter((r) => ruleOwner(r, rules, meta) === 'range')

  const canEditOwn = role !== null && can(role, 'rules.editOwn')
  const canEditRange = role !== null && can(role, 'rules.editRange')
  const canAdd = canAddCustomerRule(rules, meta)
  const online = live.view.online

  const openRule = (ruleId: number | 'new') => {
    rememberPond(pondId)
    navigate(ruleId === 'new' ? `/alerts/rules/new?pond=${pondId}` : `/alerts/rules/${ruleId}?pond=${pondId}`)
  }

  const toggleRule = async (r: AlarmRule, nextEnabled: boolean) => {
    if (togglingId !== null) return
    setTogglingId(r.id ?? -1)
    const payload: AlarmRule = { ...r, enabled: nextEnabled }
    const res = await saveBoard('alarms.rules.set', payload)
    setTogglingId(null)
    if (!res.ok) {
      toast.show(explainError(res.error).text, { level: 'bad' })
      return
    }
    setStored({ pondId, ts: attr?.ts, rules: applyReply(rules, payload, res.reply) })
    toast.show(nextEnabled ? 'เปิดกฎแล้ว' : 'ปิดกฎแล้ว', { level: 'done' })
  }

  const shopLabel = shopName ?? 'ร้าน'

  const mainCol = (
    <div className="al-stack">
      <p className="al-cap"><Phrases text="บอร์ดตรวจกฎเหล่านี้เองตลอดเวลา แม้ปิดแอปหรือเน็ตหลุด" /></p>
      {!online && <Note level="warn">ติดต่อบ่อไม่ได้ตอนนี้ แก้กฎบนบอร์ดไม่ได้</Note>}
      {mutes.unavailable && <Note level="info">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>}

      {/* Group 1: My Rules */}
      <section className="al-sec" aria-label="กฎของฉัน">
        <div className="al-sech">
          <SectionHeader title="กฎของฉัน" note={`ใช้ไป ${customerRules.length}/${MAX_CUSTOMER_RULES}`} />
          {canEditOwn && (
            <Button
              variant="link"
              size="sm"
              icon={canAdd ? 'add' : undefined}
              disabled={!canAdd || !online}
              onClick={() => openRule('new')}
            >
              {canAdd ? 'เพิ่มกฎ' : 'เต็มแล้ว'}
            </Button>
          )}
        </div>
        {customerRules.length === 0 ? (
          <Empty icon="tune" tone="idle" title="ยังไม่มีกฎของตัวเอง" detail={canEditOwn ? 'กดเพิ่มกฎเพื่อตั้งเตือนค่าที่อยากเฝ้าเพิ่มได้สูงสุด 8 กฎ' : undefined} />
        ) : (
          <List>
            {customerRules.map((r) => {
              const spec = signalSpec(r.signal)
              const icon = spec?.icon ?? 'tune'
              const tone = spec?.tone ?? 'blue'
              const enabled = r.enabled !== false
              const summary = ruleSummaryText(r)
              if (canEditOwn && r.id !== undefined) {
                return (
                  <div className="row al-rrow" key={r.id ?? r.name}>
                    <button type="button" className="al-rmain" onClick={() => openRule(r.id!)}>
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
                      disabled={!online || (togglingId !== null && togglingId !== r.id)}
                      onChange={(next) => void toggleRule(r, next)}
                    />
                  </div>
                )
              }
              return (
                <ListRow
                  key={r.id ?? r.name}
                  icon={icon}
                  tone={tone}
                  lit={enabled}
                  title={r.name}
                  detail={summary}
                  trailing={<Badge level={enabled ? 'ok' : 'off'}>{enabled ? 'เปิดอยู่' : 'ปิดไว้'}</Badge>}
                  onClick={r.id !== undefined ? () => openRule(r.id!) : undefined}
                />
              )
            })}
          </List>
        )}
      </section>

      {/* Group 2: Shop Rules */}
      {shopRules.length > 0 && (
        <section className="al-sec" aria-label="กฎจากร้าน">
          <SectionHeader title="กฎจากร้าน" note={`${shopLabel}ตั้งไว้ · แก้ไม่ได้`} />
          <List>
            {shopRules.map((r) => {
              const enabled = r.enabled !== false
              const critical = isCriticalSeverity(r.severity)
              const muted = r.id !== undefined && !mutes.unavailable && mutes.isMuted(pondId, r.id)
              const spec = signalSpec(r.signal)
              const trailing = !enabled ? (
                <Badge level="off">ร้านปิดไว้</Badge>
              ) : muted ? (
                <Badge level="off">ไม่ส่งให้ฉัน</Badge>
              ) : critical ? (
                <Badge level="bad">อันตราย</Badge>
              ) : (
                <Badge level="ok">เปิดอยู่</Badge>
              )
              return (
                <ListRow
                  key={r.id ?? r.name}
                  icon={spec?.icon ?? 'shield'}
                  tone={enabled ? (spec?.tone ?? 'blue') : 'off'}
                  lit={enabled}
                  title={r.name}
                  detail={ruleSummaryText(r)}
                  trailing={trailing}
                  onClick={r.id !== undefined ? () => openRule(r.id!) : undefined}
                />
              )
            })}
          </List>
        </section>
      )}

      {/* Group 3: System & Safe-Range Rules */}
      <section className="al-sec" aria-label="กฎของระบบ">
        <SectionHeader title="กฎของระบบ" />
        <List>
          <ListRow
            icon="guard"
            tone="guard"
            title="กันปั๊มเดินแห้ง"
            detail="อันตราย · ตัดปั๊มเมื่อไม่มีน้ำไหล"
            trailing={<Badge level="lock" />}
            onClick={() => navigate(`/settings/${pondId}/guard`)}
          />
          {rangeRules.map((r) => {
            const enabled = r.enabled !== false
            const spec = signalSpec(r.signal)
            return (
              <ListRow
                key={r.id ?? r.name}
                icon={spec?.icon ?? 'temp'}
                tone={spec?.tone ?? 'temp'}
                lit={enabled}
                title={r.name}
                detail={`${ruleSummaryText(r)} · ช่วงปลอดภัย`}
                trailing={enabled ? <Badge level="lock" /> : <Badge level="off">ปิดไว้</Badge>}
                onClick={canEditRange ? () => navigate(`/settings/${pondId}/safe`) : undefined}
              />
            )
          })}
        </List>
      </section>
    </div>
  )

  if (layout !== 'desk') return mainCol

  return (
    <div className="al-split">
      {mainCol}
      <aside className="al-sec" aria-label="ช่วงปกติของน้ำ">
        <SectionHeader title="ช่วงปกติของน้ำ" />
        <div className="al-box al-stack">
          {rangeRules.length > 0 ? (
            <List>
              {rangeRules.map((r) => {
                const spec = signalSpec(r.signal)
                const band = rangeOfRule(r)
                const val = band
                  ? `${formatRuleValue(r.signal, band[0], false)}–${formatRuleValue(r.signal, band[1], true)}`
                  : ruleSummaryText(r)
                return <KeyValueRow key={r.id ?? r.name} label={spec?.label ?? r.name} value={val} />
              })}
            </List>
          ) : (
            <p><Phrases text="ยังไม่พบกฎช่วงปกติบนบ่อ ตั้งค่าได้จากหน้าตั้งค่าช่วงปลอดภัย" /></p>
          )}
          <p className="al-cap"><Phrases text="ช่วงนี้อ้างอิงจากกฎช่วงปลอดภัยบนบ่อ" /></p>
          {canEditRange && (
            <div>
              <Button variant="secondary" size="sm" onClick={() => navigate(`/settings/${pondId}/safe`)}>
                ปรับช่วงปกติ
              </Button>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
