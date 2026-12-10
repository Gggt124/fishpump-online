import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'

/** Doc 4.7. Up to 6 steps in rising order. The slider is one tab stop; the labels under the track are for pointing. */
export function StepSlider({ label, steps, value, onChange, disabled }: {
  label: string
  steps: Array<{ value: number; text: string }>
  value: number
  onChange: (v: number) => void
  disabled?: boolean
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const last = steps.length - 1
  const index = Math.max(0, steps.findIndex((s) => s.value === value))
  const pct = (i: number) => (last === 0 ? 0 : (i / last) * 100)
  const pick = (i: number) => {
    const n = Math.min(last, Math.max(0, i))
    if (n !== index) onChange(steps[n].value)
  }
  const fromPointer = (e: PointerEvent) => {
    const box = wrap.current?.getBoundingClientRect()
    if (!box || box.width === 0) return
    pick(Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * last))
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const to: Record<string, number> = {
      ArrowRight: index + 1, ArrowUp: index + 1, ArrowLeft: index - 1, ArrowDown: index - 1, Home: 0, End: last,
    }
    if (!(e.key in to)) return
    e.preventDefault()
    pick(to[e.key])
  }
  const style = { '--pct': `${pct(index)}%` } as CSSProperties
  return (
    <div className="sld" style={style} aria-disabled={disabled ? 'true' : undefined}>
      <div
        ref={wrap}
        className="sldw"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-orientation="horizontal"
        aria-valuemin={steps[0].value}
        aria-valuemax={steps[last].value}
        aria-valuenow={steps[index].value}
        aria-valuetext={steps[index].text}
        aria-disabled={disabled ? 'true' : undefined}
        onKeyDown={disabled ? undefined : onKeyDown}
        onPointerDown={(e) => {
          if (disabled) return
          e.currentTarget.setPointerCapture?.(e.pointerId)
          fromPointer(e)
        }}
        onPointerMove={(e) => {
          if (!disabled && e.buttons & 1) fromPointer(e)
        }}
      >
        <div className="sldt">
          <i className="sldf" />
        </div>
        <i className="sldk" />
      </div>
      <div className="sldl">
        {steps.map((s, i) => (
          <button
            key={s.value}
            type="button"
            tabIndex={-1}
            disabled={disabled}
            className={i === 0 ? 'a0' : i === last ? 'a2' : undefined}
            style={{ left: `${pct(i)}%` }}
            aria-pressed={i === index}
            onClick={() => pick(i)}
          >
            {s.text}
          </button>
        ))}
      </div>
    </div>
  )
}
