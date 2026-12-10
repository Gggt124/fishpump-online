import { useLayoutEffect, useReducer, useState, type ButtonHTMLAttributes } from 'react'
import { Icon } from './Icon'
import { useMotionAllowed } from '@/settings/useDisplay'

const VARIANT = { primary: 'pri', secondary: 'sec', danger: 'red', ghost: 'ghost' } as const

// Only one pulsing button per screen (spec 8): the first one mounted keeps the pulse.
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
  /** the one button that fixes a danger (Pulsating Button) */
  pulse?: boolean
  /** waiting for the board: disabled, says so */
  busy?: boolean
  busyText?: string
  small?: boolean
}

export function Button({ variant, pulse, busy, busyText = 'กำลังส่ง…', small, className, children, disabled, type, ...rest }: ButtonProps) {
  const reduced = !useMotionAllowed()
  const pulsing = usePulseSlot(!!pulse && !reduced)
  const cls = ['btn', VARIANT[variant], small ? 'sm' : '', pulsing && !busy ? 'pulse' : '', className ?? ''].filter(Boolean).join(' ')
  return (
    <button type={type ?? 'button'} className={cls} disabled={disabled || busy} aria-busy={busy ? 'true' : undefined} {...rest}>
      {busy ? (
        <>
          <Icon name="loader" size={22} />
          {busyText}
        </>
      ) : (
        children
      )}
    </button>
  )
}
