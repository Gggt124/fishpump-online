// The one way a settings screen sends a command that changes the board: one request per press,
// no resend of its own, and a reason in Thai when the board did not take it.
import { useCallback, useEffect, useRef, useState } from 'react'
import { explainError } from '@/domain/errors'
import { useTb } from '@/tb/context'
import type { RpcResult } from '@/tb/client'

export function useBoardSave(deviceId: string) {
  const tb = useTb()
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
        try {
          r = await tb.rpc(deviceId, method, params)
        } catch {
          r = { ok: false, error: 'network', reply: null }
        }
        pending.current = null
        if (alive.current) {
          setBusy(false)
          if (r.ok) setDone(true)
          else setError(`ยังไม่ได้บันทึก ${explainError(r.error).text}`)
        }
        return r
      })()
      pending.current = p
      return p
    },
    [tb, deviceId],
  )

  return { save, busy, error, done }
}
