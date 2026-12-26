import { useEffect, useState, type ReactNode } from 'react'

/** Delays rendering a Suspense fallback so fast lazy chunk loads never flash loading text. */
export function DelayedFallback({ delayMs = 180, children }: { delayMs?: number; children: ReactNode }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setShow(true), delayMs)
    return () => window.clearTimeout(id)
  }, [delayMs])
  return show ? <>{children}</> : null
}
