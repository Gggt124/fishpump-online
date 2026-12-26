// When the pump, the chiller and the filter wash ran in the last 24 hours (the computer overview, doc 3 6.1).
import { useQuery } from '@tanstack/react-query'
import { qk, STALE_TIME } from '@/app/queryKeys'
import { runSpans, washingPoints, type Span } from '@/domain/runs'
import { useTb } from '@/tb/context'

const DAY_MS = 24 * 3_600_000
// the state at the start of the window comes from before it
const BEFORE_MS = 6 * 3_600_000

export interface Runs { pump: Span[]; chiller: Span[]; wash: Span[] }

export function useRuns(pondId: string, now: number): { runs: Runs | null; loading: boolean } {
  const tb = useTb()
  const q = useQuery({
    queryKey: qk.today(pondId, 'runs24', 0),
    queryFn: () => {
      const end = Date.now()
      return tb.history(pondId, ['relay1_on', 'cooling_on', 'wash_phase'], end - DAY_MS - BEFORE_MS, end)
    },
    staleTime: STALE_TIME.history,
    refetchInterval: 5 * 60_000,
  })
  const d = q.data
  if (!d) return { runs: null, loading: q.isLoading }
  const from = now - DAY_MS
  return {
    runs: {
      pump: runSpans(d.relay1_on ?? [], from, now),
      chiller: runSpans(d.cooling_on ?? [], from, now),
      wash: runSpans(washingPoints(d.wash_phase ?? []), from, now),
    },
    loading: false,
  }
}
