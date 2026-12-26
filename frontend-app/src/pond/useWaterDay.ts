import { useQuery } from '@tanstack/react-query'
import { qk } from '@/app/queryKeys'
import { seriesStats, type SeriesStats } from '@/domain/history'
import { useTb } from '@/tb/context'
import type { TsValue } from '@/tb/live'

const DAY_MS = 24 * 3_600_000
const BUCKET_MS = 5 * 60_000

/** The last 24 hours of one water value at 5 minutes: the line (AVG) and the low, mean and high under it (doc 5 6.2).
 *  Fresh for a minute, read again every 5 minutes. A failed refetch keeps the chart it has: `error` is only for no data at all.
 *  `enabled` false waits (the live read has not said which temperature key is in use yet). */
export function useWaterDay(pondId: string, key: string, enabled = true): {
  points: TsValue[]
  stats: SeriesStats | null
  loading: boolean
  error: boolean
  retry: () => void
} {
  const tb = useTb()
  const q = useQuery({
    queryKey: qk.waterDay(pondId, key),
    queryFn: async () => {
      const end = Date.now()
      const start = end - DAY_MS
      const [avg, min, max] = await Promise.all(
        (['AVG', 'MIN', 'MAX'] as const).map(async (agg) => (await tb.aggHistory(pondId, [key], start, end, BUCKET_MS, agg))[key] ?? []),
      )
      return { points: avg, stats: seriesStats(avg, min, max) }
    },
    enabled,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  })
  return { points: q.data?.points ?? [], stats: q.data?.stats ?? null, loading: enabled && q.isPending, error: q.isError && q.data === undefined, retry: () => void q.refetch() }
}
