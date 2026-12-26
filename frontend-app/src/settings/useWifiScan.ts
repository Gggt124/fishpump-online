// Asks the board which Wi-Fi networks it can see. A read: nothing changes on the board, so no "saved" wording.
import { useCallback, useEffect, useRef, useState } from 'react'
import { explainError } from '@/domain/errors'
import { scanList, type ScanRow } from '@/domain/wifi'
import { useTb } from '@/tb/context'

/** The board waits up to 5 s for a scan; ThingsBoard has to wait longer than that. */
const SCAN_TIMEOUT_MS = 9_000

export function useWifiScan(deviceId: string) {
  const tb = useTb()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [networks, setNetworks] = useState<ScanRow[] | null>(null)
  const pending = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const scan = useCallback(async () => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError(null)
    let r
    try {
      r = await tb.rpc(deviceId, 'wifi.scan', {}, { timeoutMs: SCAN_TIMEOUT_MS })
    } catch {
      r = { ok: false as const, error: 'network', reply: null }
    }
    pending.current = false
    if (!alive.current) return
    setBusy(false)
    if (r.ok) setNetworks(scanList(r.reply))
    else setError(explainError(r.error).text)
  }, [tb, deviceId])

  return { scan, busy, error, networks }
}
