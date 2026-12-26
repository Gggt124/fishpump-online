import { useEffect, useState, type RefObject } from 'react'

/** Returns true only when the browser has Web Animations and reduced motion is not requested. */
export function canAnimateMotion(): boolean {
  if (typeof window === 'undefined' || typeof Element === 'undefined') return false
  if (typeof Element.prototype.getAnimations !== 'function') return false
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false
  }
  return true
}

/** Keeps an overlay/toast mounted for `exitMs` while `closing` is true so CSS exit animations play cleanly. */
export function usePresence(
  open: boolean,
  exitMs: number,
  rootRef?: RefObject<HTMLElement | null>,
): { mounted: boolean; closing: boolean } {
  const [prevOpen, setPrevOpen] = useState(open)
  const [stayMounted, setStayMounted] = useState(open)

  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setStayMounted(true)
    } else if (exitMs <= 0 || !canAnimateMotion()) {
      setStayMounted(false)
    }
  }

  const closing = !open && stayMounted

  useEffect(() => {
    if (!closing) return
    const motionOff = Boolean(rootRef?.current?.closest('.f[data-motion="off"]'))
    if (exitMs <= 0 || !canAnimateMotion() || motionOff) {
      setStayMounted(false)
      return
    }
    const id = window.setTimeout(() => setStayMounted(false), exitMs)
    return () => window.clearTimeout(id)
  }, [closing, exitMs, rootRef])

  return { mounted: open || stayMounted, closing }
}
