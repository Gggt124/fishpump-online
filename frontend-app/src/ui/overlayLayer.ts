import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** The element FRoot keeps at the end of the `.f` root for everything that floats over the page. */
export const OverlayLayerContext = createContext<HTMLElement | null>(null)

/** Renders an overlay (Sheet, Dialog, Drawer, Popover, the toasts) into FRoot's layer: still inside `.f`, so the theme,
 *  `.fd` and `data-layout` reach it, but outside any Drawer, Sheet or scroll box, so `position: fixed` means the
 *  viewport and an overlay opened from inside a Drawer is not boxed by it. No FRoot above (a bare test, or a /_ui frame
 *  that sets the layer to null to keep its sample inside the frame): rendered where it stands.
 *  Plumbing, not a part (so a .ts file, outside the /_ui parts list). */
export function OverlayPortal({ children }: { children: ReactNode }) {
  const layer = useContext(OverlayLayerContext)
  return layer ? createPortal(children, layer) : children
}
