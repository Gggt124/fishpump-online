// Number Ticker: runs from the old value to the new one, never from 0 (spec 7.1).
import { animate } from 'motion'
import { useEffect, useRef } from 'react'
import { useMotionAllowed } from '@/settings/useDisplay'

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
    const controls = animate(from, value, {
      duration: 0.8,
      ease: 'easeOut',
      onUpdate: (v) => {
        el.textContent = fmt(v, decimals)
      },
    })
    return () => controls.stop()
  }, [value, from, reduced, decimals])

  return (
    <span ref={ref} className="tk" aria-label={fmt(value, decimals)}>
      {fmt(start, decimals)}
    </span>
  )
}
