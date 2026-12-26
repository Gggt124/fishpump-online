// Number Ticker: runs from the old value to the new one, never from 0 (spec 7.1).
import { useEffect, useRef } from 'react'
import { useMotionAllowed } from '@/settings/useDisplay'

const DURATION_MS = 800

const fmt = (v: number, decimals: number) =>
  v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })

export function Ticker({ value, from, decimals = 0 }: { value: number; from?: number; decimals?: number }) {
  const reduced = !useMotionAllowed()
  const ref = useRef<HTMLSpanElement>(null)
  const start = reduced || from === undefined ? value : from

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (reduced || from === undefined || from === value) {
      el.textContent = fmt(value, decimals)
      return
    }
    let raf = 0
    let t0: number | null = null
    const step = (now: number) => {
      if (t0 === null) t0 = now
      const p = Math.min(1, (now - t0) / DURATION_MS)
      const eased = 1 - (1 - p) ** 3
      el.textContent = fmt(from + (value - from) * eased, decimals)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    el.textContent = fmt(from, decimals)
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, from, reduced, decimals])

  return (
    <span ref={ref} className="tk" aria-label={fmt(value, decimals)}>
      {fmt(start, decimals)}
    </span>
  )
}
