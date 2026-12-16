// Overlay for viewing, assigning, moving, or unassigning a single pond's customer from /shop/pond/:deviceId.
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { qk, qkRoot } from '@/app/queryKeys'
import { failText } from '@/shop/failText'
import type { ShopPond } from '@/shop/useShopPonds'
import type { Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Empty } from '@/ui/Feedback'
import { OptionRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { SearchField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { ShopOverlay } from './ShopOverlay'

const NONE = '__none__'

export function PondAccessOverlay({ open, pond, customers, pondCounts, onClose }: {
  open: boolean
  pond: ShopPond
  customers: Customer[]
  pondCounts: Map<string, number>
  onClose: () => void
}) {
  if (!open) return null
  return (
    <PondAccessForm
      key={`${pond.id}-${pond.customerId ?? 'free'}`}
      pond={pond}
      customers={customers}
      pondCounts={pondCounts}
      onClose={onClose}
    />
  )
}

function PondAccessForm({ pond, customers, pondCounts, onClose }: {
  pond: ShopPond
  customers: Customer[]
  pondCounts: Map<string, number>
  onClose: () => void
}) {
  const tb = useTb()
  const qc = useQueryClient()
  const toast = useToast()
  const initial = pond.customerId ?? NONE
  const [picked, setPicked] = useState(initial)
  const [q, setQ] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const running = useRef(false)

  const needle = q.trim().toLowerCase()
  const shown = customers.filter((c) => !needle || c.title.toLowerCase().includes(needle) || (c.phone ?? '').toLowerCase().includes(needle))
  const showNoneOption = pond.customerId !== null && (!needle || 'ไม่มีลูกค้า ถอดบ่อ บ่อว่าง'.includes(needle))
  const pickedCustomer = customers.find((c) => c.id === picked)

  const apply = async (target: string) => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setProblem(null)
    try {
      if (target === NONE) {
        await tb.unassignDevice(pond.id)
        toast.show(`ถอดบ่อ ${pond.name} เป็นบ่อว่างแล้ว`, { level: 'done' })
      } else {
        await tb.assignDevice(target, pond.id)
        const name = customers.find((c) => c.id === target)?.title ?? 'ลูกค้า'
        toast.show(`มอบบ่อ ${pond.name} ให้ ${name} แล้ว`, { level: 'done' })
      }
      void qc.invalidateQueries({ queryKey: qkRoot('shop-devices') })
      void qc.invalidateQueries({ queryKey: qk.customers() })
      setConfirmOpen(false)
      onClose()
    } catch (e) {
      setConfirmOpen(false)
      setProblem(`บันทึกสิทธิ์บ่อไม่สำเร็จ ${failText(e)}`)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  const pressSave = () => {
    if (picked === initial) {
      onClose()
      return
    }
    if (pond.customerId !== null) {
      setConfirmOpen(true)
      return
    }
    void apply(picked)
  }

  const currentOwner = pond.customerTitle ?? 'ลูกค้าเดิม'
  const confirmTitle = picked === NONE
    ? `ถอดบ่อ ${pond.name} ออกจาก ${currentOwner}?`
    : `ย้ายบ่อ ${pond.name} ไปให้ ${pickedCustomer?.title ?? 'ลูกค้าใหม่'}?`
  const confirmDetail = picked === NONE
    ? `${currentOwner} จะไม่เห็นบ่อนี้ในแอปทันที (ค่าตั้งและประวัติในบ่อยังอยู่ครบ)`
    : `${currentOwner} จะไม่เห็นบ่อนี้ทันที และสิทธิ์จะย้ายไปที่ ${pickedCustomer?.title ?? 'ลูกค้าใหม่'} (ชื่อบ่อและค่าตั้งเดิมยังอยู่ครบ)`

  return (
    <>
      <ShopOverlay open onClose={() => { if (!busy) onClose() }} title={`สิทธิ์เข้าถึงบ่อ · ${pond.name}`}>
        <div className="shop-inv-form">
          <Note level="info">
            {pond.customerId ? `ลูกค้าปัจจุบัน: ${currentOwner}` : 'ยังไม่มีลูกค้า (บ่อว่าง)'}
          </Note>

          {customers.length === 0 && pond.customerId === null ? (
            <Empty icon="users" tone="off" title="ยังไม่มีลูกค้าในร้าน" detail="เพิ่มลูกค้าในหน้าลูกค้าก่อน แล้วค่อยกลับมามอบบ่อได้" />
          ) : (
            <>
              <SearchField
                label="ค้นหาลูกค้า"
                value={q}
                onChange={setQ}
                onClear={() => setQ('')}
                placeholder="ค้นหาชื่อหรือเบอร์โทรลูกค้า"
              />
              {!showNoneOption && shown.length === 0 ? (
                <Empty icon="search" tone="off" title="ไม่พบลูกค้าที่ค้นหา" detail="ลองค้นด้วยชื่อหรือเบอร์โทรอื่น" />
              ) : (
                <div className="shop-inv-ponds" role="radiogroup" aria-label="เลือกลูกค้าที่เข้าถึงบ่อ">
                  {showNoneOption && (
                    <OptionRow
                      icon="cloudx"
                      tone="off"
                      title="ไม่มีลูกค้า (ถอดบ่อเป็นบ่อว่าง)"
                      detail="ลูกค้าปัจจุบันจะไม่เห็นบ่อนี้ในแอป"
                      selected={picked === NONE}
                      onSelect={() => setPicked(NONE)}
                    />
                  )}
                  {shown.map((c) => (
                    <OptionRow
                      key={c.id}
                      icon="user"
                      tone="blue"
                      title={c.title}
                      detail={[c.phone, `${pondCounts.get(c.id) ?? 0} บ่อ`].filter(Boolean).join(' · ')}
                      selected={picked === c.id}
                      onSelect={() => setPicked(c.id)}
                    />
                  ))}
                </div>
              )}

              {problem && <Note level="bad">{problem}</Note>}

              <Button
                variant="primary"
                busy={busy}
                busyText="กำลังบันทึก…"
                disabled={picked === initial}
                onClick={pressSave}
              >
                บันทึกสิทธิ์
              </Button>
            </>
          )}
        </div>
      </ShopOverlay>

      <Dialog
        open={confirmOpen}
        title={confirmTitle}
        detail={confirmDetail}
        tone="info"
        confirm={{ label: picked === NONE ? 'ถอดบ่อ' : 'ยืนยันย้ายบ่อ', variant: 'primary', busy, onClick: () => void apply(picked) }}
        cancel={{ label: 'ยกเลิก', disabled: busy, onClick: () => setConfirmOpen(false) }}
      />
    </>
  )
}
