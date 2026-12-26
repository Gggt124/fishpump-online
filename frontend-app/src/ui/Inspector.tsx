import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLayout } from '@/app/layout'
import { Drawer } from './Drawer'
import { EmbeddedContext } from './embedded'
import { IconButton } from './IconButton'
import { useRegisterInspectorDrawer } from './useInspectorDrawer'

/** Doc 2 8.4. The 440 pane beside a list on the wide computer. Below 1024 it is a Drawer instead (chosen here from
 *  `useLayout()`, so a screen renders the same Inspector everywhere). Shorter than the window it sticks while the page
 *  scrolls; taller, it scrolls with the page (`.tall`), so there is never a scroll area inside the page's. */
export function Inspector({ title, onClose, children, footer }: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  const layout = useLayout()
  useRegisterInspectorDrawer(layout !== 'desk')
  if (layout !== 'desk') {
    return (
      <EmbeddedContext.Provider value={true}>
        <Drawer open onClose={onClose} title={title} footer={footer}>{children}</Drawer>
      </EmbeddedContext.Provider>
    )
  }
  return (
    <EmbeddedContext.Provider value={true}>
      <Pane title={title} onClose={onClose} footer={footer}>{children}</Pane>
    </EmbeddedContext.Provider>
  )
}

function Pane({ title, onClose, children, footer }: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  const [tall, setTall] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setTall(el.offsetHeight > window.innerHeight)
    measure()
    window.addEventListener('resize', measure)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => {
      window.removeEventListener('resize', measure)
      ro?.disconnect()
    }
  }, [])
  return (
    <aside ref={ref} className={tall ? 'insp tall' : 'insp'} aria-label={title}>
      <div className="ih">
        <h2>{title}</h2>
        <IconButton icon="close" label="ปิด" onClick={onClose} />
      </div>
      <div className="ib2">
        {children}
        {footer && <div className="drwft">{footer}</div>}
      </div>
    </aside>
  )
}
