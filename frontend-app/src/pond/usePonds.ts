import { useQueries, useQuery } from '@tanstack/react-query'
import { derivePond, sortPonds, type PondView } from '@/domain/pond'
import { parseRuleMeta, type RuleMetaMap } from '@/domain/rules'
import { parseValue } from '@/tb/live'
import { useSession } from '@/app/session'
import { useTb } from '@/tb/context'
import { clearImpersonationPond, isImpersonatingSession, readImpersonationPond, writeImpersonationPond } from '@/tb/impersonateStorage'
import { pondName, type Pond } from '@/tb/queries'
import { qk, STALE_TIME } from '@/app/queryKeys'
import { seedPondSnapshot } from './pondStore'

/** view: null while loading, or when its status could not be read (failed: true) */
export type PondItem = Pond & {
  view: PondView | null
  failed: boolean
  /** the board's running version (tb_link.fw_version), null until it reported one */
  fw: string | null
  /** when the newest value of the board arrived */
  lastSeen: number | null
  /** shop-provided rule ownership / attribution metadata */
  ruleMeta?: RuleMetaMap
}

export function fwOf(raw: unknown): string | null {
  const link = parseValue(raw)
  const v = link && typeof link === 'object' ? (link as Record<string, unknown>).fw_version : null
  return typeof v === 'string' && v ? v : null
}

/** The ponds this user can see, each with a status read over REST once a minute. */
export function usePonds(): {
  ponds: PondItem[]
  loading: boolean
  /** the list itself is being read again (a cached list may still lack a pond just added) */
  fetching: boolean
  settled: boolean
  error: boolean
  retry: () => void
  updatedAt: number | null
} {
  const tb = useTb()
  const { user } = useSession()
  const list = useQuery({
    queryKey: qk.ponds(user?.id),
    queryFn: () => tb.listPonds(user!),
    enabled: !!user,
    staleTime: STALE_TIME.static,
  })
  const ponds = list.data ?? []
  const details = useQueries({
    queries: ponds.map((p) => ({
      queryKey: qk.pondSummary(p.id),
      queryFn: async () => {
        const [s, a] = await Promise.all([tb.snapshot(p.id), tb.activeAlarms(p.id)])
        seedPondSnapshot(tb, p.id, s)
        const view = derivePond(s, a, Date.now())
        const ruleMeta = parseRuleMeta(s.server.rule_meta?.value ?? s.client.rule_meta?.value)
        return { view, fw: fwOf(s.client.tb_link?.value), lastSeen: view.lastTs, ruleMeta }
      },
      staleTime: STALE_TIME.summary,
      refetchInterval: 60_000,
    })),
  })
  return {
    ponds: ponds.map((p, i) => ({
      ...p,
      view: details[i]?.data?.view ?? null,
      failed: details[i]?.isError === true && !details[i]?.data,
      fw: details[i]?.data?.fw ?? null,
      lastSeen: details[i]?.data?.lastSeen ?? null,
      ruleMeta: details[i]?.data?.ruleMeta,
    })),
    updatedAt: details.reduce<number | null>((m, d) => (d.dataUpdatedAt ? Math.max(m ?? 0, d.dataUpdatedAt) : m), null),
    loading: list.isPending && !list.isError,
    fetching: list.isFetching,
    settled: !list.isPending && details.every((d) => !d.isPending),
    error: list.isError && !list.data,
    retry: () => void list.refetch(),
  }
}

/** Ponds sorted for the switcher: bad, warn, off, ok, then by name. */
export function sortedPonds(ponds: PondItem[]): PondItem[] {
  return sortPonds(ponds.map((p) => ({ ...p, name: pondName(p), pond: p }))).map((x) => x.pond)
}

export const LAST_POND_KEY = 'fp.pond'

/** The pond to open: one in danger first, else the last one chosen, else the first by name (board ข7). */
export function choosePond(ponds: PondItem[], last: string | null): PondItem | null {
  if (ponds.length === 0) return null
  const danger = sortedPonds(ponds).find((p) => p.view?.level === 'bad')
  if (danger) return danger
  const remembered = ponds.find((p) => p.id === last)
  if (remembered) return remembered
  return [...ponds].sort((a, b) => pondName(a).localeCompare(pondName(b), 'th'))[0]
}

export function rememberPond(id: string) {
  if (isImpersonatingSession()) {
    writeImpersonationPond(id)
    return
  }
  try {
    localStorage.setItem(LAST_POND_KEY, id)
  } catch {
    // private mode: the app still works, it just forgets
  }
}

export function lastPond(): string | null {
  if (isImpersonatingSession()) return readImpersonationPond()
  try {
    return localStorage.getItem(LAST_POND_KEY)
  } catch {
    return null
  }
}

export function clearLastPond(): void {
  if (isImpersonatingSession()) {
    clearImpersonationPond()
    return
  }
  try {
    localStorage.removeItem(LAST_POND_KEY)
  } catch {
    // nothing stored we could reach
  }
}
