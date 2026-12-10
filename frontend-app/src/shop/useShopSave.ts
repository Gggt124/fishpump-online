// The one way a shop screen changes a dangerous setting: through the shop path, once per press,
// never for a customer, with no resend of its own. unknown_result is "not known", not "not saved".
import { useCallback, useEffect, useRef, useState } from 'react'
import { explainError } from '@/domain/errors'
import { useSession } from '@/app/session'
import type { RpcResult } from '@/tb/client'
import { AuthLostError } from '@/tb/http'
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
          } catch (e) {
            // a lost session while waiting for the result: the request may already be on the board
            r = { ok: false, error: e instanceof AuthLostError ? 'unknown_result' : 'network', reply: null }
          }
        }
        pending.current = null
        if (alive.current) {
          setBusy(false)
          if (r.ok) setDone(true)
          else {
            // no_reply: the rule chain gave up waiting, so what the board did is not known either
            const unknown = r.error === 'unknown_result' || r.error === 'no_reply'
            const text = explainError(unknown ? 'unknown_result' : r.error).text
            setError(unknown ? text : `ยังไม่ได้บันทึก ${text}`)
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
