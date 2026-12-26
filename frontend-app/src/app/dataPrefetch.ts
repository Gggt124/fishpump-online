import type { QueryClient } from '@tanstack/react-query'
import { qk, STALE_TIME } from '@/app/queryKeys'
import { shouldPreloadRoutes } from '@/app/routePreload'
import { HISTORY_DAYS } from '@/domain/alerts'
import type { RangeId } from '@/domain/history'
import {
  powerGraphQueryOptions,
  powerLinesGraphQueryOptions,
  runs24GraphQueryOptions,
  runsDailyGraphQueryOptions,
  waterGraphQueryOptions,
  type GraphKind,
} from '@/pond/useGraphData'
import { savedKind, savedRange } from '@/screens/graph/graphHelpers'
import type { TbClient } from '@/tb/client'

export const PREFETCH_CLEARED_MAX_PONDS = 3

export function prefetchAlertsData(qc: QueryClient, tb: TbClient, pondIds: string[]): void {
  if (!shouldPreloadRoutes()) return
  for (const id of pondIds.slice(0, PREFETCH_CLEARED_MAX_PONDS)) {
    void qc
      .prefetchQuery({
        queryKey: qk.alarmsCleared(id),
        queryFn: () => tb.clearedAlarms(id, Date.now() - HISTORY_DAYS * 86_400_000),
        staleTime: STALE_TIME.summary,
      })
      .catch(() => {})
  }
}

export function prefetchGraphData(
  qc: QueryClient,
  tb: TbClient,
  pondId: string,
  opts: { kind?: GraphKind; range?: RangeId; tempKey?: string } = {},
): void {
  if (!shouldPreloadRoutes() || !pondId) return
  const kind = opts.kind ?? savedKind()
  const range = opts.range ?? savedRange()
  if (kind === 'power') {
    void qc.prefetchQuery(powerGraphQueryOptions(tb, pondId, range)).catch(() => {})
    void qc.prefetchQuery(powerLinesGraphQueryOptions(tb, pondId, range)).catch(() => {})
  } else {
    const seriesKey = kind === 'temp' ? (opts.tempKey || 'pt100_temp_c') : 'water_ph'
    void qc.prefetchQuery(waterGraphQueryOptions(tb, pondId, range, kind, seriesKey)).catch(() => {})
  }
  if (range === '24h') {
    void qc.prefetchQuery(runs24GraphQueryOptions(tb, pondId)).catch(() => {})
  } else {
    void qc.prefetchQuery(runsDailyGraphQueryOptions(tb, pondId, range)).catch(() => {})
  }
}

export function prefetchDataForPath(
  pathname: string,
  ctx: { qc: QueryClient; tb: TbClient; pondIds: string[]; activePondId?: string; tempKey?: string },
): void {
  if (!shouldPreloadRoutes()) return
  const clean = pathname.split('?')[0].split('#')[0]
  if (/^\/alerts(\/|$)/.test(clean)) {
    prefetchAlertsData(ctx.qc, ctx.tb, ctx.pondIds)
  } else if (/^\/graph(\/|$)/.test(clean) && ctx.activePondId) {
    prefetchGraphData(ctx.qc, ctx.tb, ctx.activePondId, { tempKey: ctx.tempKey })
  }
}
