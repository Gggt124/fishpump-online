import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { qk } from '@/app/queryKeys'
import { energyBars, rangeEnergySummary, type EnergyBar, type RangeEnergySummary } from '@/domain/energy'
import {
  DAY,
  outOfRange,
  RANGES,
  rangeWindow,
  seriesStats,
  type RangeId,
  type SeriesStats,
  type Span as OutSpan,
} from '@/domain/history'
import { DEFAULT_RANGES } from '@/domain/rules'
import { dailyRunHours, runSpans, washingPoints, type DailyRunHours } from '@/domain/runs'
import { useTb } from '@/tb/context'
import type { TsValue } from '@/tb/live'
import type { Runs } from './useRuns'

export type GraphKind = 'temp' | 'ph' | 'power'

export interface UseGraphDataOpts {
  tempKey?: string
  band?: [number, number]
  unitPrice?: number
  now?: number
  enabled?: boolean
}

export interface GraphData {
  kind: GraphKind
  range: RangeId
  start: number
  end: number
  points: TsValue[]
  stats: SeriesStats | null
  outEvents: OutSpan[]
  bars: EnergyBar[]
  energy: RangeEnergySummary | null
  runs24: Runs | null
  dailyRuns: DailyRunHours[]
  loading: boolean
  error: boolean
  retry: () => void
}

const BEFORE_MS = 6 * 3_600_000
const ENERGY_KEYS = ['pump_energy_wh', 'chiller_energy_wh']
const RUNS_24H_KEYS = ['relay1_on', 'cooling_on', 'wash_phase']
const RUNS_DAILY_KEYS = ['relay1_on', 'cooling_on', 'wash_running']

/**
 * Shared TanStack Query hook for PondDesk, /graph, and /graph/full so switching views or opening
 * full-screen reuses warm cached data (staleTime 60s, refetch every 5m).
 */
export function useGraphData(
  pondId: string,
  kind: GraphKind,
  range: RangeId,
  opts: UseGraphDataOpts = {},
): GraphData {
  const tb = useTb()
  const [mountNow] = useState(() => Date.now())
  const enabled = opts.enabled ?? true
  const isPower = kind === 'power'
  const seriesKey = kind === 'temp' ? (opts.tempKey ?? 'pt100_temp_c') : 'water_ph'
  const band = opts.band ?? (kind === 'temp' ? DEFAULT_RANGES.temp : DEFAULT_RANGES.ph)
  const unitPrice = opts.unitPrice ?? 5
  const cfg = RANGES[range]

  const waterQ = useQuery({
    queryKey: qk.graphSeries(pondId, range, kind, seriesKey),
    queryFn: async () => {
      const end = opts.now ?? Date.now()
      const { start } = rangeWindow(range, end)
      const [avgRes, minRes, maxRes] = await Promise.all([
        tb.aggHistory(pondId, [seriesKey], start, end, cfg.bucketMs, 'AVG'),
        tb.aggHistory(pondId, [seriesKey], start, end, cfg.bucketMs, 'MIN'),
        tb.aggHistory(pondId, [seriesKey], start, end, cfg.bucketMs, 'MAX'),
      ])
      return {
        start,
        end,
        avg: avgRes[seriesKey] ?? [],
        min: minRes[seriesKey] ?? [],
        max: maxRes[seriesKey] ?? [],
      }
    },
    enabled: enabled && !isPower && seriesKey.length > 0,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  })

  const powerQ = useQuery({
    queryKey: qk.graph(pondId, range, 'power'),
    queryFn: async () => {
      const end = opts.now ?? Date.now()
      const { start } = rangeWindow(range, end)
      const prevStart = start - cfg.spanMs
      const bucketMs = cfg.energyBucketMs
      const [minRes, maxRes] = await Promise.all([
        tb.aggHistory(pondId, ENERGY_KEYS, prevStart, end, bucketMs, 'MIN'),
        tb.aggHistory(pondId, ENERGY_KEYS, prevStart, end, bucketMs, 'MAX'),
      ])
      const pump = { min: minRes.pump_energy_wh ?? [], max: maxRes.pump_energy_wh ?? [] }
      const chiller = { min: minRes.chiller_energy_wh ?? [], max: maxRes.chiller_energy_wh ?? [] }
      return {
        start,
        end,
        bars: energyBars(start, end, bucketMs, pump, chiller),
        beforeBars: energyBars(prevStart, start, bucketMs, pump, chiller),
      }
    },
    enabled: enabled && isPower,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  })

  const runs24Q = useQuery({
    queryKey: qk.graphRuns(pondId, '24h'),
    queryFn: () => {
      const end = opts.now ?? Date.now()
      return tb.history(pondId, RUNS_24H_KEYS, end - DAY - BEFORE_MS, end)
    },
    enabled: enabled && range === '24h',
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  })

  const runsDailyQ = useQuery({
    queryKey: qk.graphRuns(pondId, range),
    queryFn: () => {
      const end = opts.now ?? Date.now()
      const { start } = rangeWindow(range, end)
      return tb.aggHistory(pondId, RUNS_DAILY_KEYS, start, end, DAY, 'AVG')
    },
    enabled: enabled && range !== '24h',
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  })

  const mainQ = isPower ? powerQ : waterQ
  const runsQ = range === '24h' ? runs24Q : runsDailyQ
  const error = mainQ.isError && mainQ.data === undefined
  const loading = enabled && !error && (mainQ.isPending || runsQ.isPending)

  const calcNow = opts.now ?? mainQ.data?.end ?? mountNow
  const fallbackWin = rangeWindow(range, calcNow)
  const start = mainQ.data?.start ?? fallbackWin.start
  const end = mainQ.data?.end ?? fallbackWin.end

  const points: TsValue[] = !isPower && waterQ.data ? waterQ.data.avg : []
  const stats = !isPower && waterQ.data
    ? seriesStats(waterQ.data.avg, waterQ.data.min, waterQ.data.max)
    : null
  const outEvents: OutSpan[] = !isPower && waterQ.data
    ? outOfRange(waterQ.data.min, waterQ.data.max, band, cfg.bucketMs)
        .map((s) => ({ ...s, end: Math.min(s.end, waterQ.data.end) }))
        .sort((a, b) => b.start - a.start)
    : []

  const bars: EnergyBar[] = isPower && powerQ.data ? powerQ.data.bars : []
  const energy = isPower && powerQ.data
    ? rangeEnergySummary(powerQ.data.bars, powerQ.data.beforeBars, unitPrice)
    : null

  const runs24: Runs | null = range === '24h' && runs24Q.data
    ? {
        pump: runSpans(runs24Q.data.relay1_on ?? [], calcNow - DAY, calcNow),
        chiller: runSpans(runs24Q.data.cooling_on ?? [], calcNow - DAY, calcNow),
        wash: runSpans(washingPoints(runs24Q.data.wash_phase ?? []), calcNow - DAY, calcNow),
      }
    : null

  const dailyRuns: DailyRunHours[] = range !== '24h' && runsDailyQ.data
    ? dailyRunHours(
        {
          pump: runsDailyQ.data.relay1_on ?? [],
          chiller: runsDailyQ.data.cooling_on ?? [],
          wash: runsDailyQ.data.wash_running ?? [],
        },
        start,
        end,
        calcNow,
      )
    : []

  const retry = () => {
    void mainQ.refetch()
    void runsQ.refetch()
  }

  return {
    kind,
    range,
    start,
    end,
    points,
    stats,
    outEvents,
    bars,
    energy,
    runs24,
    dailyRuns,
    loading,
    error,
    retry,
  }
}
