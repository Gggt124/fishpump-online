// The one way a shop screen changes a dangerous setting: through the shop path, once per press,
// never for a customer, with no resend of its own. unknown_result is "not known", not "not saved".
import { useCallback, useEffect, useRef, useState } from 'react'
import { explainError } from '@/domain/errors'
import { useSession } from '@/session'
import type { RpcResult } from '@/tb/client'
import { useTb } from '@/tb/context'

export function useShopSave(deviceId: string) {
  const tb = useTb()
  const { role } = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const pending = useRef<Promise<RpcResult> | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const save = useCallback(
    (method: string, params: object): Promise<RpcResult> => {
      if (pending.current) return pending.current
      setBusy(true)
      setError(null)
      setDone(false)
      const p = (async (): Promise<RpcResult> => {
        let r: RpcResult
        if (role !== 'owner' && role !== 'technician') r = { ok: false, error: 'not_allowed', reply: null }
        else {
          try {
            r = await tb.applyViaShop(deviceId, method, params)
          } catch {
            r = { ok: false, error: 'network', reply: null }
          }
        }
        pending.current = null
        if (alive.current) {
          setBusy(false)
          if (r.ok) setDone(true)
          else {
            const text = explainError(r.error).text
            setError(r.error === 'unknown_result' ? text : `ยังไม่ได้บันทึก ${text}`)
          }
        }
        return r
      })()
      pending.current = p
      return p
    },
    [tb, deviceId, role],
  )

  return { save, busy, error, done }
}
