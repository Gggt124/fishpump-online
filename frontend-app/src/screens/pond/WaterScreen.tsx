// Doc 3 6.2: one water value (temperature or pH) in full: now, the last 24 hours, and the way to its range.
import { useNavigate } from 'react-router'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useOnline } from '@/app/useOnline'
import { clockText, updatedText } from '@/domain/format'
import { ageMs } from '@/domain/freshness'
import { gaugeReason, type GaugeView } from '@/domain/pond'
import { findRangeRule, rulesFrom } from '@/domain/rules'
import { useWaterDay } from '@/pond/useWaterDay'
import { usePondReadOnly } from '@/pond/preview'
import { usePondLive } from '@/pond/usePondLive'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { List, ListRow, SectionHeader } from '@/ui/List'
import { MiniChart } from '@/ui/MiniChart'
import { Note } from '@/ui/Note'
import { StatusWord, type StatusLevel } from '@/ui/StatusWord'

export type WaterKind = 'temp' | 'ph'

const DAY_MS = 24 * 3_600_000
const GAP_MS = 10 * 60_000

const TITLE: Record<WaterKind, string> = { temp: 'อุณหภูมิน้ำ', ph: 'ค่า pH' }

/** the status word of a gauge, worded as the pond page's dial words it */
function wordOf(g: GaugeView, old: boolean): { level: StatusLevel; text: string; icon?: 'clock' } {
  if (g.value === null) return { level: 'off', text: g.fault ? 'เซนเซอร์ไม่ส่งค่า' : 'ไม่มีข้อมูล' }
  if (old) return { level: 'off', text: 'ค่าเก่า', icon: 'clock' }
  if (g.level === 'warn') return { level: 'bad', text: g.value > g.range[1] ? 'สูงเกิน' : 'ต่ำเกิน' }
  return { level: 'ok', text: 'ปกติ' }
}

export function WaterScreen({ kind }: { kind: WaterKind }) {
  const live = usePondLive()
  const navigate = useNavigate()
  const { readOnly } = usePondReadOnly()
  const { view, now, pondId } = live
  const temp = kind === 'temp'
  const g = temp ? view.temp : view.ph
  const key = temp ? view.tempKey : 'water_ph'
  const phoneOnline = useOnline()
  const frame: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const day = useWaterDay(pondId, key, !live.loading && !live.loadFailed)
  // a value the board is not vouching for now: offline, the socket lost, or old
  const dated = !view.online || view.linkLost || g.stale
  const word = wordOf(g, dated)
  const old = g.value === null || dated
  const rule = findRangeRule(rulesFrom(live.snapshot.client.alarm_rules?.value) ?? [], kind)
  const delayMin = rule?.delay_sec ? Math.round(rule.delay_sec / 60) : 0
  const reason = old ? null : gaugeReason(g, kind)
  const unit = temp ? '°C' : 'pH'
  const fmt = (n: number) => n.toFixed(1)
  const [lo, hi] = g.range
  const rangeText = temp ? `${lo}–${hi}°` : `${lo.toFixed(1)}–${hi.toFixed(1)}`
  const upd = g.ts === null ? undefined : old ? `ค่าล่าสุด ${clockText(g.ts)}` : updatedText(ageMs(g.ts, now))
  const last = g.value
  const chartLabel = `กราฟ${TITLE[kind]} 24 ชั่วโมง${last !== null ? ` ล่าสุด ${fmt(last)}${temp ? ' องศา' : ''}` : ''} ช่วงปกติ ${rangeText}`

  return (
    <DetailFrame title={TITLE[kind]} subtitle={live.name} state={frame} onRetry={live.reload}>
      <div className="flex flex-col gap-3">
        <Card title="ตอนนี้" icon={temp ? 'temp' : 'ph'} tone={old ? 'off' : temp ? 'temp' : 'ph'} aside={upd} alarm={g.level === 'warn' && !old}>
          <div className="wbig">
            <span className={`pbigv num${g.value === null ? ' dash' : g.level === 'warn' && !old ? ' bad' : ''}`}>{g.value === null ? '—' : fmt(g.value)}</span>
            {g.value !== null && <span className="wunit">{unit}</span>}
          </div>
          {g.value !== null && (
            <div className="wscale">
              <span className="wtrack" aria-hidden="true">
                <i className={old ? 'off' : g.level === 'warn' ? 'bad' : kind} style={{ width: `${(Math.min(1, Math.max(0, (g.value - g.scale[0]) / (g.scale[1] - g.scale[0] || 1))) * 100).toFixed(0)}%` }} />
              </span>
              <span className="wends num" aria-hidden="true">
                <span>{g.scale[0]}{temp ? '°' : ''}</span>
                <span>{g.scale[1]}{temp ? '°' : ''}</span>
              </span>
            </div>
          )}
          <div className="wstat">
            <StatusWord level={word.level} icon={word.icon}>{word.text}</StatusWord>
            <span className="pcap">ช่วงปกติ <span className="num">{rangeText}</span></span>
          </div>
          {reason && <Note level="warn">{`${reason} · ช่วงปกติ ${rangeText}`}</Note>}
        </Card>

        <section aria-label="24 ชม. ที่ผ่านมา">
          <SectionHeader title="24 ชม. ที่ผ่านมา" />
          <Card loading={day.loading}>
            {day.error ? (
              <div className="flex flex-col gap-3">
                <Note level="bad">โหลดข้อมูลไม่สำเร็จ</Note>
                <Button variant="secondary" onClick={day.retry}>ลองใหม่</Button>
              </div>
            ) : (
              <>
                <MiniChart points={day.points} range={g.range} gapMs={GAP_MS} start={now - DAY_MS} end={now} label={chartLabel} unit={temp ? '°' : ''} />
                {day.stats && (
                  <dl className="wsum">
                    {([['ต่ำสุด', day.stats.min], ['เฉลี่ย', day.stats.avg], ['สูงสุด', day.stats.max]] as const).map(([label, v]) => (
                      <div key={label}>
                        <dt className="pcap">{label}</dt>
                        <dd className={`num${v < lo || v > hi ? ' bad' : ''}`}>{fmt(v)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </>
            )}
          </Card>
        </section>

        <List>
          <ListRow icon="graph" tone="blue" title="ดูกราฟ 7 วัน / 30 วัน" trailing="chevron" onClick={() => navigate(`/graph?k=${kind}&r=7d`)} />
          <ListRow
            icon="tune"
            tone="blue"
            title="ช่วงปกติและการแจ้งเตือน"
            detail={`${rangeText} · แจ้งเมื่อออกนอกช่วง${delayMin > 0 ? `นาน ${delayMin} นาที` : ''}`}
            trailing={readOnly ? undefined : 'chevron'}
            onClick={readOnly ? undefined : () => navigate(`/settings/${pondId}/safe`)}
          />
        </List>
      </div>
    </DetailFrame>
  )
}
