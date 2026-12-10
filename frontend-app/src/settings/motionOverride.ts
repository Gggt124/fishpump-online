import { createContext } from 'react'

/** Set only by the /_ui gallery's ปิดภาพขยับ: when not null, useMotionAllowed() reads it instead of the saved display
 *  setting. The phone's "reduce motion" still wins. The real app never sets it. */
export const MotionOverride = createContext<boolean | null>(null)
