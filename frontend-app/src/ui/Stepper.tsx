import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react'

const HOLD_DELAY = 400
const HOLD_EVERY = 100
/** the click of a tap comes within this long of its release */
const TAP_CLICK_MS = 500
/** a press that was never released (the pointer was lost) is forgotten after this long */
const PRESS_MAX_MS = 5000

/** Doc 2 4.8. A number with − and +. Held down it repeats after 400 ms, then every 100 ms, and stops at the end. */
export function Stepper({ label, value, text, onStep, min, max, busy }: {
  label: string
  value: number
  /** what the middle shows (and what is read aloud) */
  text: string
  onStep: (dir: -1 | 1) => void
  min: number
  max: number
  busy?: boolean
}) {
  const live = useRef({ value, min, max, onStep })
  useLayoutEffect(() => {
    live.current = { value, min, max, onStep }
  })
  const timers = useRef<{ delay?: ReturnType<typeof setTimeout>; every?: ReturnType<typeof setInterval> }>({})
  // A press (pointer down) steps at once; the click of the same tap must not step again. On a touch screen that click comes
  // after pointerup and pointerleave, so it is told apart by time: only a click right after the release belongs to the press.
  // A press that never produced a click (the finger slid off, or the button went disabled at the end) expires.
  const pressed = useRef<{ at: number; released: number | null } | null>(null)

  const stop = () => {
    clearTimeout(timers.current.delay)
    clearInterval(timers.current.every)
    timers.current = {}
  }
  useEffect(() => stop, [])

  const canStep = (dir: -1 | 1) => (dir < 0 ? live.current.value > live.current.min : live.current.value < live.current.max)
  const step = (dir: -1 | 1) => {
    if (!canStep(dir)) return false
    live.current.onStep(dir)
    return true
  }
  const press = (dir: -1 | 1) => {
    if (busy) return
    stop()
    if (!step(dir)) return
    pressed.current = { at: Date.now(), released: null }
    timers.current.delay = setTimeout(() => {
      timers.current.every = setInterval(() => {
        if (!step(dir)) stop()
      }, HOLD_EVERY)
      // the first repeat comes at 400 ms; the ones after it every 100 ms
      if (!step(dir)) stop()
    }, HOLD_DELAY)
  }
  const click = (dir: -1 | 1) => {
    if (busy) return
    const p = pressed.current
    pressed.current = null
    const t = Date.now()
    // released lately: the click of that tap. Never released: only while a hold could still be going.
    if (p && (p.released === null ? t - p.at < PRESS_MAX_MS : t - p.released < TAP_CLICK_MS)) return
    step(dir)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (busy) return
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') step(1)
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') step(-1)
    else return
    e.preventDefault()
  }
  const release = () => {
    stop()
    if (pressed.current) pressed.current.released = Date.now()
  }
  const btn = (dir: -1 | 1) => (
    <button
      type="button"
      tabIndex={-1}
      aria-label={`${dir < 0 ? 'ลด' : 'เพิ่ม'}${label}`}
      disabled={busy || (dir < 0 ? value <= min : value >= max)}
      onPointerDown={(e) => {
        if (e.button > 0) return // only the main button (or a finger) presses
        press(dir)
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      // losing focus ends a hold, but the click of the same tap can still follow, so `pressed` stays
      onBlur={stop}
      onClick={() => click(dir)}
    >
      <span aria-hidden="true">{dir < 0 ? '−' : '+'}</span>
    </button>
  )
  return (
    <div className="stp" role="group" aria-label={label} aria-busy={busy ? 'true' : undefined}>
      {btn(-1)}
      <output
        className="num"
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={text}
        onKeyDown={onKeyDown}
      >
        {text}
      </output>
      {btn(1)}
    </div>
  )
}
