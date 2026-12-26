import { useLayoutEffect, useReducer, useState, type ButtonHTMLAttributes } from 'react'
import { useLayout } from '@/app/layout'
import { useMotionAllowed } from '@/settings/useDisplay'
import { Icon, type IconName } from './Icon'

const VARIANT = { primary: 'btnp', secondary: 'btns', done: 'btnd', danger: 'btnr', quiet: 'btnq', link: 'lnk' } as const
const FULL_BY_DEFAULT = new Set<keyof typeof VARIANT>(['primary', 'secondary', 'danger'])

// Only one pulsing button per screen (doc 2 4.1): the first one mounted keeps the pulse.
const owners: number[] = []
const listeners = new Set<() => void>()
let nextId = 1

function usePulseSlot(want: boolean): boolean {
  const [id] = useState(() => nextId++)
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  useLayoutEffect(() => {
    if (!want) return
    owners.push(id)
    if (owners.length > 1) console.error('Only one pulsing button may show per screen; this one does not pulse.')
    const l = () => rerender()
    listeners.add(l)
    listeners.forEach((f) => f())
    return () => {
      owners.splice(owners.indexOf(id), 1)
      listeners.delete(l)
      listeners.forEach((f) => f())
    }
  }, [want, id])
  return want && owners[0] === id
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant: keyof typeof VARIANT
  /** sm = the small one (เชื่อมใหม่, รับทราบ in a table row) */
  size?: 'md' | 'sm'
  /** drawn before the words (line style) */
  icon?: IconName
  /** waiting for the board: cannot be pressed again, says so; keeps focus (aria-disabled, not disabled) */
  busy?: boolean
  /** default 'กำลังส่ง…' */
  busyText?: string
  /** the one button that fixes a danger */
  pulse?: boolean
  /** the phone default is true for primary, secondary and danger */
  full?: boolean
}

/** Doc 2 4.1. Heights come from CSS (.fd on the root), never from props. */
export function Button({
  variant, size = 'md', icon, busy, busyText = 'กำลังส่ง…', pulse, full, className, children, disabled, type, ...rest
}: ButtonProps) {
  const phone = useLayout() === 'phone'
  const reduced = !useMotionAllowed()
  const pulsing = usePulseSlot(!!pulse && !reduced && variant !== 'done')
  const wide = full ?? (phone && size === 'md' && FULL_BY_DEFAULT.has(variant))
  const cls = ['btn', VARIANT[variant], size === 'sm' ? 'btnsm' : '', wide ? 'full' : '', pulsing && !busy ? 'pulse' : '', className ?? '']
    .filter(Boolean)
    .join(' ')
  const inner = busy ? (
    <>
      <span className="spin" aria-hidden="true" />
      {busyText}
    </>
  ) : (
    <>
      {icon && <Icon name={icon} style={variant === 'secondary' ? 'line' : 'duo'} size={size === 'sm' ? 16 : 20} />}
      {children}
    </>
  )
  // "done" says that something is done; it is not something to press
  if (variant === 'done') {
    return (
      <span role="status" className={cls}>
        {inner}
      </span>
    )
  }
  return (
    <button
      type={type ?? 'button'}
      className={cls}
      disabled={disabled}
      aria-busy={busy ? 'true' : undefined}
      {...rest}
      // busy is not `disabled`: a disabled button drops focus to <body> mid-save. It stays focusable, says so with
      // aria-disabled, and ignores presses (no submit either), as Switch does.
      aria-disabled={busy ? 'true' : rest['aria-disabled']}
      onClick={busy ? (e) => e.preventDefault() : rest.onClick}
    >
      {inner}
    </button>
  )
}
