import { useEffect, useRef, useState, type ReactNode } from 'react'
import { F_TOKENS } from '@/styles/tokens'
import { OverlayLayerContext } from '@/ui/overlayLayer'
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
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', F_TOKENS.page[theme])
  }, [theme])
  // the overlay layer: the parts portal into it (ui/OverlayLayer). The content waits for it, so an overlay that is open
  // on the first render (a deep link to a Drawer) mounts once, in the layer, not inline and then moved.
  const [layer, setLayer] = useState<HTMLDivElement | null>(null)
  return (
    <div ref={ref} className={layout === 'phone' ? 'f' : 'f fd'} data-layout={layout} data-theme={theme} data-motion={motion ? undefined : 'off'}>
      <OverlayLayerContext.Provider value={layer}>{layer && children}</OverlayLayerContext.Provider>
      <div ref={setLayer} className="flayer" />
    </div>
  )
}
