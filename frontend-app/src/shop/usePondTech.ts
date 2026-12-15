import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { qk, qkRoot } from '@/app/queryKeys'
import { failText } from '@/shop/failText'
import { useTb } from '@/tb/context'
import type { PondTech } from '@/tb/queries'

/** Saves per-pond assigned technician (`tech` SERVER_SCOPE attribute) and refreshes pond summaries. */
export function usePondTech(deviceId: string) {
  const tb = useTb()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const pending = useRef<Promise<{ ok: boolean; error: string | null }> | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const save = useCallback(
    (tech: PondTech): Promise<{ ok: boolean; error: string | null }> => {
      if (pending.current) return pending.current
      setBusy(true)
      setError(null)
      setDone(false)
      const p = (async () => {
        try {
          await tb.setPondTech(deviceId, {
            name: tech.name?.trim() || null,
            phone: tech.phone?.trim() || null,
          })
          await Promise.all([
            qc.invalidateQueries({ queryKey: qk.pondSummary(deviceId) }),
            qc.invalidateQueries({ queryKey: qkRoot('ponds') }),
            qc.invalidateQueries({ queryKey: qkRoot('shop-devices') }),
          ])
          if (alive.current) {
            setBusy(false)
            setDone(true)
          }
          return { ok: true, error: null }
        } catch (e) {
          const msg = failText(e)
          if (alive.current) {
            setBusy(false)
            setError(msg)
          }
          return { ok: false, error: msg }
        } finally {
          pending.current = null
        }
      })()
      pending.current = p
      return p
    },
    [tb, qc, deviceId],
  )

  const clearError = useCallback(() => setError(null), [])

  return { save, busy, error, done, clearError }
}
