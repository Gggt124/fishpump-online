import { useQuery } from '@tanstack/react-query'
import { qk } from '@/app/queryKeys'
import { startOfToday } from '@/domain/today'
import { washEvents, type WashEvent } from '@/domain/wash'
import { useTb } from '@/tb/context'

// the state at midnight comes from before it, so read a few hours back
const BEFORE_MIDNIGHT_MS = 6 * 3_600_000

/** What the filter wash cycle did since midnight (doc 3 6.6). `now` is the page's clock, so a test with fake timers fixes it. */
export function useWashDay(pondId: string, now: number, onSec: number | null = null): { events: WashEvent[] } {
  const tb = useTb()
  const midnight = startOfToday(now)
  const hist = useQuery({
    queryKey: qk.today(pondId, 'wash', midnight),
    queryFn: () => tb.history(pondId, ['wash_running', 'wash_phase'], midnight - BEFORE_MIDNIGHT_MS, Date.now()),
    refetchInterval: 60_000,
  })
  return { events: hist.data ? washEvents(hist.data, midnight, onSec) : [] }
}
