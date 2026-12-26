import { useState } from 'react'
import { choosePond, lastPond, rememberPond, usePonds, type PondItem } from './usePonds'

/**
 * The pond the app is showing: the one the pond page opens (a pond in danger, else the last chosen, else the first).
 * `initial` is a pond a link asked for (an alert's own pond, the pond a settings screen came from); an id the account does not have is ignored.
 */
export function useCurrentPond(initial: string | null = null): {
  pond: PondItem | null
  ponds: PondItem[]
  loading: boolean
  error: boolean
  retry: () => void
  /** switch to another pond and remember it, for the pond page too */
  choose: (id: string) => void
} {
  const { ponds, loading, settled, error, retry } = usePonds()
  const [picked, setPicked] = useState<string | null>(initial)
  const pond = ponds.find((p) => p.id === picked) ?? choosePond(ponds, lastPond())
  return {
    pond,
    ponds,
    // the choice waits for every pond's status, as the pond page does, so it does not change under the user
    loading: loading || !settled,
    error,
    retry,
    choose: (id) => {
      rememberPond(id)
      setPicked(id)
    },
  }
}

/** The pond a link asked for (an alert's graph link), if it named one. */
export function askedPond(state: unknown): string | null {
  const id = (state as { pondId?: unknown } | null)?.pondId
  return typeof id === 'string' ? id : null
}
