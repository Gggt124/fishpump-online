import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { qk, qkRoot } from '@/app/queryKeys'
import { isNotifyUnavailable } from './client'
import { useNotifyClient } from './context'

const STALE_MS = 60_000
const LINK_POLL_MS = 3_000
const LINK_TIMEOUT_MS = 600_000

export function useNotifyPrefs() {
  const notify = useNotifyClient()
  const q = useQuery({
    queryKey: qk.notify(),
    queryFn: () => notify.me(),
    staleTime: STALE_MS,
    retry: false,
  })
  return {
    ...q,
    unavailable: isNotifyUnavailable(q.error),
  }
}

export function usePondNotifyPrefs(enabled = true) {
  const notify = useNotifyClient()
  const q = useQuery({
    queryKey: qk.notifyPondPrefs(),
    queryFn: () => notify.pondPrefs(),
    enabled,
    staleTime: STALE_MS,
    retry: false,
  })
  const overrides = q.data ?? []
  return {
    ...q,
    overrides,
    overrideOf: (deviceId: string) => overrides.find((o) => o.deviceId === deviceId) ?? null,
    unavailable: isNotifyUnavailable(q.error),
  }
}

export function useTelegramStatus() {
  const notify = useNotifyClient()
  const q = useQuery({
    queryKey: qk.notifyTelegram(),
    queryFn: () => notify.telegram(),
    staleTime: STALE_MS,
    retry: false,
  })
  return {
    ...q,
    state: q.data?.state ?? null,
    username: q.data?.username ?? null,
    unavailable: isNotifyUnavailable(q.error),
  }
}

export function useTelegramLinkPoll(waiting: boolean) {
  const notify = useNotifyClient()
  const qc = useQueryClient()
  const [timedOut, setTimedOut] = useState(false)

  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setTimedOut(true), LINK_TIMEOUT_MS)
    return () => {
      clearTimeout(timer)
      setTimedOut(false)
    }
  }, [waiting])

  const shouldPoll = waiting && !timedOut
  const q = useQuery({
    queryKey: qk.notifyTelegram(),
    queryFn: () => notify.telegram(),
    enabled: waiting,
    refetchInterval: (query) => {
      if (!shouldPoll) return false
      if (query.state.data?.state === 'linked') return false
      return LINK_POLL_MS
    },
    retry: false,
  })

  const linked = q.data?.state === 'linked'
  useEffect(() => {
    if (linked) void qc.invalidateQueries({ queryKey: qkRoot('notify') })
  }, [linked, qc])

  return {
    ...q,
    state: q.data?.state ?? null,
    username: q.data?.username ?? null,
    linked,
    timedOut,
    unavailable: isNotifyUnavailable(q.error),
  }
}

export function useMutes() {
  const notify = useNotifyClient()
  const q = useQuery({
    queryKey: qk.notifyMutes(),
    queryFn: () => notify.mutes(),
    staleTime: STALE_MS,
    retry: false,
  })
  const list = q.data ?? []
  return {
    ...q,
    mutes: list,
    isMuted: (deviceId: string, ruleId: number) => list.some((m) => m.deviceId === deviceId && m.ruleId === ruleId),
    unavailable: isNotifyUnavailable(q.error),
  }
}

export function usePondPeople(deviceId: string | undefined, enabled = true) {
  const notify = useNotifyClient()
  const q = useQuery({
    queryKey: qk.pondPeople(deviceId ?? ''),
    queryFn: () => notify.people(deviceId!),
    enabled: !!deviceId && enabled,
    staleTime: STALE_MS,
    retry: false,
  })
  return {
    ...q,
    people: q.data ?? [],
    unavailable: isNotifyUnavailable(q.error),
  }
}
