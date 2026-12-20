import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { ackAlert } from './ack'
import { alertView, DRY_RUN_ALARM_TYPE, HISTORY_DAYS, HISTORY_PAGE_SIZE, historyRow, type AlertView } from '@/domain/alerts'
import { explainError } from '@/domain/errors'
import type { RuleMetaMap } from '@/domain/rules'
import { usePonds } from '@/pond/usePonds'
import type { TbAlarm } from '@/tb/client'
import { useTb } from '@/tb/context'
import { pondName } from '@/tb/queries'
import { qk, qkRoot, STALE_TIME } from '@/app/queryKeys'

const REFRESH_MS = 30_000

export type HistoryRow = ReturnType<typeof historyRow>

/** Active alarms of every pond (the same query the pond page uses), newest first within bad-before-the-rest. */
export function useActiveAlerts() {
  const tb = useTb()
  const { ponds, loading, error, retry } = usePonds()
  const active = useQueries({
    queries: ponds.map((p) => ({
      queryKey: qk.alarms(p.id),
      queryFn: () => tb.activeAlarms(p.id),
      staleTime: STALE_TIME.summary,
      refetchInterval: REFRESH_MS,
    })),
  })
  const raw: Record<string, TbAlarm> = {}
  const list: Array<{ view: AlertView; startTs: number }> = []
  ponds.forEach((p, i) => {
    for (const a of active[i]?.data ?? []) {
      raw[a.id] = a
      list.push({ view: alertView(a, pondName(p)), startTs: a.startTs })
    }
  })
  list.sort((a, b) => Number(b.view.level === 'bad') - Number(a.view.level === 'bad') || b.startTs - a.startTs)
  const views = list.map((x) => x.view)
  return {
    ponds,
    active: views,
    raw,
    unacked: views.filter((v) => !v.acked).length,
    loading: loading || active.some((q) => q.isPending && !q.isError),
    error: error || active.some((q) => q.isError && !q.data),
    refetch: () => {
      retry()
      active.forEach((q) => void q.refetch())
    },
  }
}

/** The count on the alerts tab: unacknowledged alarms of every pond. */
export function useUnackedCount(): number {
  return useActiveAlerts().unacked
}

/** Alerts of every pond in the account, and what cleared in the last 90 days. */
export function useAlerts() {
  const tb = useTb()
  const a = useActiveAlerts()
  const [limit, setLimit] = useState(HISTORY_PAGE_SIZE)
  const cleared = useQueries({
    queries: a.ponds.map((p) => ({
      queryKey: qk.alarmsCleared(p.id),
      queryFn: () => tb.clearedAlarms(p.id, Date.now() - HISTORY_DAYS * 86_400_000),
      staleTime: STALE_TIME.summary,
      refetchInterval: REFRESH_MS,
    })),
  })
  const now = Date.now()
  const clearedItems: Array<{ id: string; deviceId: string; level: AlertView['level']; row: HistoryRow; at: number; alarm: TbAlarm }> = []
  const clearedRaw: Record<string, TbAlarm> = {}
  a.ponds.forEach((p, i) => {
    for (const x of cleared[i]?.data ?? []) {
      clearedRaw[x.id] = x
      const v = alertView(x, pondName(p))
      clearedItems.push({ id: x.id, deviceId: p.id, level: v.level, row: historyRow(x, pondName(p), now), at: x.clearTs ?? x.startTs, alarm: x })
    }
  })
  clearedItems.sort((x, y) => y.at - x.at)
  const clearedIds = new Set(cleared.flatMap((q) => (q.data ?? []).map((x) => x.id)))
  const ruleMeta: Record<string, RuleMetaMap> = {}
  for (const p of a.ponds) {
    if (p.ruleMeta) ruleMeta[p.id] = p.ruleMeta
  }
  return {
    /** ids of the alarms that cleared in the last 90 days (not cut to the rows shown) */
    clearedIds,
    clearedRaw,
    clearedLoading: cleared.some((q) => q.isPending && !q.isError),
    ponds: a.ponds,
    active: a.active,
    raw: a.raw,
    ruleMeta,
    history: clearedItems.slice(0, limit).map((x) => x.row),
    clearedItems: clearedItems.slice(0, limit),
    totalHistory: clearedItems.length,
    hasMore: clearedItems.length > limit,
    showMore: () => setLimit((n) => n + HISTORY_PAGE_SIZE),
    unacked: a.unacked,
    loading: a.loading,
    error: a.error,
    historyError: cleared.some((q) => q.isError && !q.data),
    refetchHistory: () => cleared.forEach((q) => void q.refetch()),
    refetch: a.refetch,
    /** pond ids the app knows are not reachable (`active` false) */
    offline: new Set(a.ponds.filter((p) => p.view?.online === false).map((p) => p.id)),
  }
}

/** One pond's own alerts: its active alarms and what it cleared in the last 30 days. Reads the same cached queries as
 *  useAlerts but by this pond's id, so another pond (even one with the same name) never mixes in or pushes rows out. */
export function usePondAlerts(pondId: string, pondName: string) {
  const tb = useTb()
  const active = useQuery({
    queryKey: qk.alarms(pondId),
    queryFn: () => tb.activeAlarms(pondId),
    staleTime: STALE_TIME.summary,
    refetchInterval: REFRESH_MS,
  })
  const cleared = useQuery({
    queryKey: qk.alarmsCleared(pondId),
    queryFn: () => tb.clearedAlarms(pondId, Date.now() - HISTORY_DAYS * 86_400_000),
    staleTime: STALE_TIME.summary,
    refetchInterval: REFRESH_MS,
  })
  const now = Date.now()
  const rows = (active.data ?? [])
    .map((a) => ({ view: alertView(a, pondName), startTs: a.startTs }))
    .sort((a, b) => Number(b.view.level === 'bad') - Number(a.view.level === 'bad') || b.startTs - a.startTs)
    .map((x) => x.view)
  const history = (cleared.data ?? [])
    .map((x) => historyRow(x, pondName, now))
    .sort((a, b) => b.at - a.at)
  return { active: rows, history, loading: active.isPending || cleared.isPending }
}

/** Acknowledge one alarm; busy while waiting, the board's reason (as text) when it fails. */
export function useAckAlert() {
  const tb = useTb()
  const qc = useQueryClient()
  const [busy, setBusy] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const ack = async (alarm: TbAlarm): Promise<boolean> => {
    if (busy) return false
    setBusy(alarm.id)
    setErrors((e) => ({ ...e, [alarm.id]: '' }))
    const r = await ackAlert(tb, alarm)
    if (r.ok) await qc.invalidateQueries({ queryKey: qkRoot('alarms') })
    else setErrors((e) => ({ ...e, [alarm.id]: explainError(r.error).text }))
    setBusy(null)
    return r.ok
  }
  return { busy, errors, ack }
}

export interface AckAllResult {
  total: number
  acked: number
  failed: Array<{ alarm: TbAlarm; reason: string }>
}

/** Sequentially acknowledge every eligible unacknowledged alarm once (skips dry-run locks). */
export function useAckAll() {
  const tb = useTb()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const inflight = useRef(false)

  const ackAll = async (alarms: TbAlarm[]): Promise<AckAllResult> => {
    if (inflight.current) return { total: 0, acked: 0, failed: [] }
    inflight.current = true
    setBusy(true)
    const eligible = alarms.filter((a) => a.type !== DRY_RUN_ALARM_TYPE && !a.acknowledged && a.ruleId !== null)
    let acked = 0
    const failed: Array<{ alarm: TbAlarm; reason: string }> = []
    try {
      for (const alarm of eligible) {
        const r = await ackAlert(tb, alarm)
        if (r.ok) acked += 1
        else failed.push({ alarm, reason: explainError(r.error).text })
      }
      if (acked > 0) await qc.invalidateQueries({ queryKey: qkRoot('alarms') })
      return { total: eligible.length, acked, failed }
    } finally {
      inflight.current = false
      setBusy(false)
    }
  }

  return { busy, ackAll }
}
