import { barLabel } from '@/domain/energy'
import { clockText } from '@/domain/format'
import { DAY, RANGES, type RangeId } from '@/domain/history'
import type { DailyRunHours } from '@/domain/runs'
import type { GraphData, GraphKind } from '@/pond/useGraphData'
import type { Runs } from '@/pond/useRuns'
import type { IconName, Tone } from '@/ui/Icon'

export const KIND_KEY = 'fp.graphKind'
export const RANGE_KEY = 'fp.range'
const RANGE_IDS = Object.keys(RANGES) as RangeId[]

export const GRAPH_META: Record<GraphKind, { title: string; icon: 'temp' | 'ph' | 'power'; tone: 'temp' | 'ph' | 'power'; unit: string }> = {
  temp: { title: 'อุณหภูมิน้ำ', icon: 'temp', tone: 'temp', unit: '°C' },
  ph: { title: 'ค่า pH', icon: 'ph', tone: 'ph', unit: 'pH' },
  power: { title: 'ไฟฟ้า', icon: 'power', tone: 'power', unit: 'kWh' },
}

export const METRIC_OPTIONS: Array<{ value: GraphKind; text: string; icon: IconName; tone: Tone }> = [
  { value: 'temp', text: 'อุณหภูมิ', icon: 'temp', tone: 'temp' },
  { value: 'ph', text: 'pH', icon: 'ph', tone: 'ph' },
  { value: 'power', text: 'ไฟฟ้า', icon: 'power', tone: 'power' },
]

export const RANGE_OPTIONS: Array<{ value: RangeId; text: string }> = RANGE_IDS.map((id) => ({
  value: id,
  text: RANGES[id].label,
}))

export function parseKindOrNull(raw: string | null): GraphKind | null {
  if (raw === 'ph' || raw === 'power' || raw === 'temp') return raw
  return null
}

export function parseKind(raw: string | null): GraphKind {
  return parseKindOrNull(raw) ?? 'temp'
}

export function savedKind(): GraphKind {
  try {
    return parseKindOrNull(sessionStorage.getItem(KIND_KEY)) ?? 'temp'
  } catch {
    return 'temp'
  }
}

export function saveKind(kind: GraphKind): void {
  try {
    sessionStorage.setItem(KIND_KEY, kind)
  } catch {
    // private mode or blocked storage: kind still updates in URL
  }
}

export function resolveKind(param: string | null): GraphKind {
  return parseKindOrNull(param) ?? savedKind()
}

export function parseRange(raw: string | null): RangeId | null {
  return RANGE_IDS.find((id) => id === raw) ?? null
}

export function savedRange(): RangeId {
  try {
    return parseRange(sessionStorage.getItem(RANGE_KEY)) ?? '24h'
  } catch {
    return '24h'
  }
}

export function saveRange(id: RangeId): void {
  try {
    sessionStorage.setItem(RANGE_KEY, id)
  } catch {
    // private mode or blocked storage: range still updates in URL
  }
}

export function resolveRange(param: string | null): RangeId {
  return parseRange(param) ?? savedRange()
}

export function clearGraphPrefs(): void {
  try {
    sessionStorage.removeItem(KIND_KEY)
    sessionStorage.removeItem(RANGE_KEY)
  } catch {
    // nothing stored we could reach
  }
}

export function fmtMetric(kind: 'temp' | 'ph', value: number): string {
  return kind === 'temp' ? `${value.toFixed(1)}°` : value.toFixed(1)
}

export function fmtBand(kind: 'temp' | 'ph', band: [number, number]): string {
  return kind === 'temp' ? `${band[0]}–${band[1]}°` : `${band[0].toFixed(1)}–${band[1].toFixed(1)}`
}

export function whenText(ts: number, range: RangeId): string {
  if (range === '24h') return clockText(ts)
  return `${barLabel(ts, DAY, range)} ${clockText(ts)}`
}

function normalizeCells(values: Array<number | null>, maxRef?: number): number[] {
  const finite = values.filter((v): v is number => v !== null && Number.isFinite(v) && v > 0)
  const denom = maxRef ?? (finite.length > 0 ? Math.max(...finite) : 0)
  return values.map((v) => {
    if (v === null || !Number.isFinite(v) || v <= 0 || denom <= 0) return 0
    return Math.max(0.12, Math.min(1, v / denom))
  })
}

export function toRunsLanes(runs24: Runs | null, dailyRuns: DailyRunHours[], range: RangeId) {
  if (range === '24h') {
    if (!runs24) return undefined
    return [
      { label: 'ปั๊มน้ำ', icon: 'pump' as const, tone: 'pump' as const, spans: runs24.pump },
      { label: 'ชิลเลอร์', icon: 'cool' as const, tone: 'cool' as const, spans: runs24.chiller },
      { label: 'ล้างกรอง', icon: 'wash' as const, tone: 'wash' as const, ticks: true, spans: runs24.wash },
    ]
  }
  const hasAny = dailyRuns.some((d) => d.pumpHrs !== null || d.chillerHrs !== null || d.washHrs !== null)
  if (!hasAny) return undefined
  return [
    { label: 'ปั๊มน้ำ', icon: 'pump' as const, tone: 'pump' as const, cells: normalizeCells(dailyRuns.map((d) => d.pumpHrs), 24) },
    { label: 'ชิลเลอร์', icon: 'cool' as const, tone: 'cool' as const, cells: normalizeCells(dailyRuns.map((d) => d.chillerHrs), 24) },
    { label: 'ล้างกรอง', icon: 'wash' as const, tone: 'wash' as const, cells: normalizeCells(dailyRuns.map((d) => d.washHrs)) },
  ]
}

export function finiteSeries(points: GraphData['points']): Array<{ ts: number; value: number }> {
  return points.filter((p): p is { ts: number; value: number } => typeof p.value === 'number' && Number.isFinite(p.value))
}

export function summarizeDailyRuns(days: DailyRunHours[], key: 'pumpHrs' | 'chillerHrs' | 'washHrs') {
  const valid = days.map((d) => d[key]).filter((v): v is number => v !== null && Number.isFinite(v))
  if (valid.length === 0) return null
  const total = valid.reduce((a, b) => a + b, 0)
  return { avg: total / valid.length, total, days: valid.length }
}

export function formatHours(hrs: number | null): string {
  return hrs === null ? '–' : `${hrs.toFixed(1)} ชม.`
}
