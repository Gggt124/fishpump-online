import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ackAlert } from './ack'
import { alertView, historyRow, type AlertView } from '@/domain/alerts'
import { explainError } from '@/domain/errors'
import { usePonds } from '@/pond/usePonds'
import type { TbAlarm } from '@/tb/client'
import { useTb } from '@/tb/context'
import { pondName } from '@/tb/queries'
import { qk, qkRoot } from '@/app/queryKeys'

const REFRESH_MS = 30_000
const HISTORY_DAYS = 30
const HISTORY_ROWS = 30

export type HistoryRow = ReturnType<typeof historyRow>

/** Active alarms of every pond (the same query the pond page uses), newest first within bad-before-the-rest. */
export function useActiveAlerts() {
  const tb = useTb()
  const { ponds, loading, error, retry } = usePonds()
  const active = useQueries({
    queries: ponds.map((p) => ({
      queryKey: qk.alarms(p.id),
      queryFn: () => tb.activeAlarms(p.id),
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

/** Alerts of every pond in the account, and what cleared in the last 30 days. */
export function useAlerts() {
  const tb = useTb()
  const a = useActiveAlerts()
  const cleared = useQueries({
    queries: a.ponds.map((p) => ({
      queryKey: qk.alarmsCleared(p.id),
      queryFn: () => tb.clearedAlarms(p.id, Date.now() - HISTORY_DAYS * 86_400_000),
      refetchInterval: REFRESH_MS,
    })),
  })
  const now = Date.now()
  const rows: Array<{ row: HistoryRow; at: number }> = []
  a.ponds.forEach((p, i) => {
    for (const x of cleared[i]?.data ?? []) rows.push({ row: historyRow(x, pondName(p), now), at: x.clearTs ?? x.startTs })
  })
  rows.sort((x, y) => y.at - x.at)
  const clearedIds = new Set(cleared.flatMap((q) => (q.data ?? []).map((x) => x.id)))
  return {
    /** ids of the alarms that cleared in the last 30 days (not cut to the rows shown) */
    clearedIds,
    clearedLoading: cleared.some((q) => q.isPending && !q.isError),
    ponds: a.ponds,
    active: a.active,
    raw: a.raw,
    history: rows.slice(0, HISTORY_ROWS).map((x) => x.row),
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
  const active = useQuery({ queryKey: qk.alarms(pondId), queryFn: () => tb.activeAlarms(pondId), refetchInterval: REFRESH_MS })
  const cleared = useQuery({
    queryKey: qk.alarmsCleared(pondId),
    queryFn: () => tb.clearedAlarms(pondId, Date.now() - HISTORY_DAYS * 86_400_000),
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
  const ack = async (alarm: TbAlarm) => {
    if (busy) return
    setBusy(alarm.id)
    setErrors((e) => ({ ...e, [alarm.id]: '' }))
    const r = await ackAlert(tb, alarm)
    if (r.ok) await qc.invalidateQueries({ queryKey: qkRoot('alarms') })
    else setErrors((e) => ({ ...e, [alarm.id]: explainError(r.error).text }))
    setBusy(null)
  }
  return { busy, errors, ack }
}
