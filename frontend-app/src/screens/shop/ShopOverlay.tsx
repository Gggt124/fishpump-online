import type { ReactNode } from 'react'
import { useLayout } from '@/app/layout'
import { Drawer } from '@/ui/Drawer'
import { Sheet } from '@/ui/Sheet'

/** Responsive overlay shared by shop flows: bottom Sheet on phone, side Drawer on narrow/desk. */
export function ShopOverlay({ open, onClose, title, children }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const phone = useLayout() === 'phone'
  if (phone) {
    return (
      <Sheet open={open} onClose={onClose} title={title}>
        {children}
      </Sheet>
    )
  }
  return (
    <Drawer open={open} onClose={onClose} title={title}>
      {children}
    </Drawer>
  )
}
