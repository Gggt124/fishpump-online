import { useEffect, useRef, type ReactNode } from 'react'
import { LayoutContext, useLayout, type Layout } from './layout'

/** The F look's root. Theme and motion arrive already resolved (app/theme.tsx does that for the old screens). */
export function FRoot({
  theme,
  motion,
  forceLayout,
  children,
}: {
  theme: 'light' | 'dark'
  motion: boolean
  forceLayout?: Layout
  children: ReactNode
}) {
  return (
    <LayoutContext.Provider value={forceLayout ?? null}>
      <Inner theme={theme} motion={motion}>{children}</Inner>
    </LayoutContext.Provider>
  )
}

function Inner({ theme, motion, children }: { theme: 'light' | 'dark'; motion: boolean; children: ReactNode }) {
  const layout = useLayout()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // the old CSS is fenced to .ph and .lg and shares class names with F, so F must never sit inside them
    if (import.meta.env.DEV && ref.current?.closest('.ph, .lg')) {
      console.error('FRoot must not render inside the old .ph or .lg wrapper: its CSS would restyle the F parts.')
    }
  }, [])
  return (
    <div ref={ref} className={layout === 'phone' ? 'f' : 'f fd'} data-layout={layout} data-theme={theme} data-motion={motion ? undefined : 'off'}>
      {children}
    </div>
  )
}
