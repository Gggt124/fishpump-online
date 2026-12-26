import { createContext, useContext, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { AlertStrip } from '@/ui/AlertStrip'

export interface PondPreviewState {
  readOnly: boolean
  shopPondTo: string | null
}

const Ctx = createContext<PondPreviewState>({ readOnly: false, shopPondTo: null })

/** Provides read-only preview context when shop staff open `/pond/:pondId?preview=1`. */
export function PondReadOnlyProvider({ readOnly, pondId, children }: { readOnly: boolean; pondId: string; children: ReactNode }) {
  return <Ctx.Provider value={{ readOnly, shopPondTo: readOnly ? `/shop/pond/${pondId}` : null }}>{children}</Ctx.Provider>
}

export function usePondReadOnly(): PondPreviewState {
  return useContext(Ctx)
}

/** Banner rendered inside pond views when staff preview a customer pond in read-only mode. */
export function PondPreviewBanner() {
  const { readOnly, shopPondTo } = usePondReadOnly()
  const navigate = useNavigate()
  if (!readOnly || !shopPondTo) return null
  return (
    <AlertStrip
      level="warn"
      icon="eye"
      title="กำลังดูหน้าบ่อแบบที่ลูกค้าเห็น (ดูอย่างเดียว)"
      detail="คำสั่งปั๊ม ชิลเลอร์ ล้างกรอง และการแก้ไขถูกปิดไว้"
      action={{ label: 'กลับหน้าบ่อร้าน', onClick: () => navigate(shopPondTo) }}
    />
  )
}
