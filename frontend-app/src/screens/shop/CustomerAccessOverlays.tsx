// Overlays for editing an existing customer and assigning/moving ponds to them.
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { qk, qkRoot } from '@/app/queryKeys'
import { validateEmail } from '@/screens/login/validate'
import { failText } from '@/shop/failText'
import type { ShopPond } from '@/shop/useShopPonds'
import type { Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { Checkbox } from '@/ui/Checkbox'
import { Empty } from '@/ui/Feedback'
import { Note } from '@/ui/Note'
import { SearchField, TextField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { ShopOverlay } from './ShopOverlay'
import { isTaken } from './useAddCustomer'

export function EditCustomerOverlay({ customer, onClose }: {
  customer: Customer | null
  onClose: () => void
}) {
  if (!customer) return null
  return <EditCustomerForm key={customer.id} customer={customer} onClose={onClose} />
}

function EditCustomerForm({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const tb = useTb()
  const qc = useQueryClient()
  const toast = useToast()
  const [title, setTitle] = useState(customer.title)
  const [phone, setPhone] = useState(customer.phone ?? '')
  const [email, setEmail] = useState(customer.email ?? '')
  const [errs, setErrs] = useState<{ title?: string; email?: string }>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const running = useRef(false)

  const save = async () => {
    if (running.current) return
    const nextTitle = title.trim()
    const nextEmail = email.trim()
    const nextErrs = {
      title: nextTitle ? undefined : 'กรอกชื่อลูกค้าหรือร้าน',
      email: nextEmail ? validateEmail(nextEmail) : undefined,
    }
    setErrs(nextErrs)
    if (nextErrs.title || nextErrs.email) return

    running.current = true
    setBusy(true)
    setProblem(null)
    try {
      await tb.updateCustomer({
        id: customer.id,
        title: nextTitle,
        phone: phone.trim() || null,
        email: nextEmail || null,
      })
      void qc.invalidateQueries({ queryKey: qk.customers() })
      void qc.invalidateQueries({ queryKey: qkRoot('shop-devices') })
      toast.show('บันทึกข้อมูลลูกค้าแล้ว', { level: 'done' })
      onClose()
    } catch (e) {
      setProblem(isTaken(e) ? 'มีลูกค้าชื่อนี้อยู่แล้ว ใช้ชื่ออื่นหรือเพิ่มชื่อเล่นต่อท้าย' : `บันทึกข้อมูลลูกค้าไม่สำเร็จ ${failText(e)}`)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <ShopOverlay open onClose={() => { if (!busy) onClose() }} title="แก้ไขข้อมูลลูกค้า">
      <div className="shop-inv-form">
        <TextField
          label="ชื่อลูกค้าหรือร้าน"
          value={title}
          onChange={setTitle}
          error={errs.title}
          disabled={busy}
          autoComplete="off"
        />
        <TextField
          label="เบอร์โทร"
          value={phone}
          onChange={setPhone}
          disabled={busy}
          inputMode="tel"
          autoComplete="off"
        />
        <TextField
          label="อีเมลติดต่อ"
          value={email}
          onChange={setEmail}
          help="ใช้ติดต่อเท่านั้น — หากเปลี่ยนอีเมลล็อกอิน ให้เชิญบัญชีใหม่แล้วลบบัญชีเดิม"
          error={errs.email}
          disabled={busy}
          inputMode="email"
          autoComplete="off"
        />
        {problem && <Note level="bad">{problem}</Note>}
        <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" onClick={() => void save()}>
          บันทึกข้อมูลลูกค้า
        </Button>
      </div>
    </ShopOverlay>
  )
}

export function CustomerPondsOverlay({ customer, allPonds, onClose }: {
  customer: Customer | null
  allPonds: ShopPond[]
  onClose: () => void
}) {
  if (!customer) return null
  return <CustomerPondsForm key={customer.id} customer={customer} allPonds={allPonds} onClose={onClose} />
}

function matchPond(p: ShopPond, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return [p.name, p.deviceName, p.customerTitle ?? ''].some((t) => t.toLowerCase().includes(needle))
}

function CustomerPondsForm({ customer, allPonds, onClose }: {
  customer: Customer
  allPonds: ShopPond[]
  onClose: () => void
}) {
  const tb = useTb()
  const qc = useQueryClient()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<Record<string, ShopPond>>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const doneRef = useRef(new Set<string>())
  const running = useRef(false)

  const freePonds = allPonds.filter((p) => p.customerId === null && matchPond(p, q))
  const otherPonds = allPonds.filter((p) => p.customerId !== null && p.customerId !== customer.id && matchPond(p, q))
  const candidates = allPonds.filter((p) => p.customerId !== customer.id)
  const pickedList = Object.values(picked)
  const hasTransfer = pickedList.some((p) => p.customerId !== null)

  const toggle = (p: ShopPond, checked: boolean) => {
    setPicked((cur) => {
      const { [p.id]: _gone, ...rest } = cur
      return checked ? { ...rest, [p.id]: p } : rest
    })
  }

  const save = async () => {
    if (running.current || pickedList.length === 0) return
    running.current = true
    setBusy(true)
    setProblem(null)
    let assignedNow = 0
    try {
      for (const p of pickedList) {
        if (doneRef.current.has(p.id)) continue
        try {
          await tb.assignDevice(customer.id, p.id)
          doneRef.current.add(p.id)
          assignedNow += 1
        } catch (e) {
          if (assignedNow > 0) {
            void qc.invalidateQueries({ queryKey: qkRoot('shop-devices') })
            void qc.invalidateQueries({ queryKey: qk.customers() })
          }
          setProblem(`มอบบ่อ ${p.name} ไม่สำเร็จ กดบันทึกอีกครั้งเพื่อทำต่อ ${failText(e)}`)
          return
        }
      }
      void qc.invalidateQueries({ queryKey: qkRoot('shop-devices') })
      void qc.invalidateQueries({ queryKey: qk.customers() })
      toast.show(pickedList.length === 1 ? `เพิ่มบ่อ ${pickedList[0].name} แล้ว` : `เพิ่มบ่อแล้ว ${pickedList.length} บ่อ`, { level: 'done' })
      onClose()
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <ShopOverlay open onClose={() => { if (!busy) onClose() }} title={`เพิ่มบ่อให้ ${customer.title}`}>
      <div className="shop-inv-form">
        {candidates.length === 0 ? (
          <Empty icon="water" tone="off" title="ไม่มีบ่ออื่นให้เพิ่ม" detail="บ่อทั้งหมดของร้านผูกกับลูกค้ารายนี้แล้ว" />
        ) : (
          <>
            <SearchField
              label="ค้นหาชื่อบ่อหรือลูกค้าเดิม"
              value={q}
              onChange={setQ}
              onClear={() => setQ('')}
              placeholder="ค้นหาชื่อบ่อหรือลูกค้าเดิม"
            />
            {freePonds.length === 0 && otherPonds.length === 0 ? (
              <Empty icon="search" tone="off" title="ไม่พบบ่อที่ค้นหา" detail="ลองค้นด้วยชื่อบ่อ รหัสบอร์ด หรือชื่อลูกค้าเดิม" />
            ) : (
              <>
                <div className="fld">
                  <span className="flb">{`บ่อว่าง (ยังไม่มีลูกค้า) · ${freePonds.length}`}</span>
                  {freePonds.length === 0 ? (
                    <Note level="info">ไม่มีบ่อว่างที่ตรงกับคำค้นหา</Note>
                  ) : (
                    <div className="shop-inv-ponds">
                      {freePonds.map((p) => (
                        <Checkbox
                          key={p.id}
                          label={`${p.name} (${p.deviceName})`}
                          checked={p.id in picked}
                          disabled={busy}
                          onChange={(checked) => toggle(p, checked)}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {otherPonds.length > 0 && (
                  <div className="fld">
                    <span className="flb">{`ย้ายบ่อจากลูกค้ารายอื่น · ${otherPonds.length}`}</span>
                    <div className="shop-inv-ponds">
                      {otherPonds.map((p) => (
                        <Checkbox
                          key={p.id}
                          label={`${p.name} (${p.deviceName}) · ปัจจุบันอยู่กับ: ${p.customerTitle ?? 'ลูกค้าอื่น'}`}
                          checked={p.id in picked}
                          disabled={busy}
                          onChange={(checked) => toggle(p, checked)}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {hasTransfer && (
              <Note level="warn">บ่อที่ย้ายมาจะหายจากหน้าจอลูกค้าเดิมทันที (ชื่อบ่อและค่าตั้งเดิมในบอร์ดยังอยู่ครบ)</Note>
            )}
            {problem && <Note level="bad">{problem}</Note>}

            <Button
              variant="primary"
              busy={busy}
              busyText="กำลังบันทึก…"
              disabled={pickedList.length === 0}
              onClick={() => void save()}
            >
              {pickedList.length > 0 ? `บันทึก (${pickedList.length} บ่อ)` : 'บันทึก'}
            </Button>
          </>
        )}
      </div>
    </ShopOverlay>
  )
}
