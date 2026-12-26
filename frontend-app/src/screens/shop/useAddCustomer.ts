// The add-customer flow of board จ3. It lives in the customers screen, not in the drawer, so closing and opening the
// drawer never loses what was typed or which steps are done: a press after a failure carries on and never makes a second customer.
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { validateEmail } from '@/screens/login/validate'
import { failText } from '@/shop/failText'
import { useShopProfile } from '@/shop/useShopProfile'
import type { AppUser, Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { HttpError } from '@/tb/http'
import { copyText } from '@/lib/copyText'
import { qk, qkRoot } from '@/app/queryKeys'

export const SEND = 'สร้างบัญชีและรับลิงก์'

/** ThingsBoard says "already exists" with a 400 when a title or an email is taken */
export const isTaken = (e: unknown): boolean =>
  e instanceof HttpError && e.status === 400 && /already/i.test(String((e.body as { message?: unknown } | null)?.message ?? ''))

interface Progress {
  customer: Customer | null
  shopDone: boolean
  assigned: Set<string>
  user: AppUser | null
}
const fresh = (): Progress => ({ customer: null, shopDone: false, assigned: new Set(), user: null })

export function useAddCustomer(onDone: (message: string) => void) {
  const tb = useTb()
  const qc = useQueryClient()
  const shop = useShopProfile()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [errs, setErrs] = useState<{ name?: string; email?: string }>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [link, setLink] = useState<{ url: string; ttlMs: number | null; manual: boolean; copied: boolean } | null>(null)
  const [created, setCreated] = useState(false)
  const progress = useRef<Progress>(fresh())
  const running = useRef(false)

  const reset = () => {
    progress.current = fresh()
    setName('')
    setEmail('')
    setPhone('')
    setPicked({})
    setErrs({})
    setProblem(null)
    setLink(null)
    setCreated(false)
  }

  const press = async () => {
    if (running.current) return
    const p = progress.current
    const title = name.trim()
    const mail = email.trim()
    const next = { name: p.customer || title ? undefined : 'กรอกชื่อลูกค้าหรือร้าน', email: validateEmail(mail) }
    setErrs(next)
    if (next.name || next.email) return
    if (!p.customer && (shop.loading || shop.error)) return
    running.current = true
    setBusy(true)
    setProblem(null)
    const stop = (msg: string) => setProblem(msg)
    let finished = false
    try {
      if (!p.customer) {
        try {
          p.customer = await tb.createCustomer({ title, phone: phone.trim() || null, email: mail })
        } catch (e) {
          return stop(isTaken(e) ? 'มีลูกค้าชื่อนี้อยู่แล้ว ใช้ชื่ออื่นหรือเพิ่มชื่อเล่นต่อท้าย' : `ยังไม่ได้สร้างลูกค้า ${failText(e)}`)
        }
        setCreated(true)
      }
      const customer = p.customer
      if (!p.shopDone) {
        const profile = shop.profile
        const hasInfo = Boolean(profile?.hours || profile?.afterHours)
        if (profile && (profile.name || profile.phone || hasInfo)) {
          try {
            await tb.writeCustomerShop(customer.id, {
              name: profile.name,
              phone: profile.phone,
              ...(hasInfo ? { info: { hours: profile.hours ?? null, afterHours: profile.afterHours ?? null } } : {}),
            })
          } catch (e) {
            return stop(`คัดลอกชื่อและเบอร์ร้านให้ลูกค้าไม่สำเร็จ กด "${SEND}" อีกครั้งเพื่อทำต่อ ลูกค้าถูกเพิ่มแล้ว ${failText(e)}`)
          }
        }
        p.shopDone = true
      }
      for (const [id, pond] of Object.entries(picked)) {
        if (p.assigned.has(id)) continue
        try {
          await tb.assignDevice(customer.id, id)
        } catch (e) {
          return stop(`มอบบ่อ ${pond} ไม่สำเร็จ กด "${SEND}" อีกครั้งเพื่อทำต่อ ลูกค้าถูกเพิ่มแล้ว ${failText(e)}`)
        }
        p.assigned.add(id)
      }
      if (!p.user) {
        let sent: { user: AppUser; mailSent: boolean }
        try {
          sent = await tb.inviteUser({ email: mail, firstName: title || customer.title, customerId: customer.id, sendMail: false })
        } catch (e) {
          return stop(isTaken(e)
            ? `อีเมลนี้มีบัญชีอยู่แล้ว ลูกค้าถูกเพิ่มแล้ว แก้อีเมลแล้วกด "${SEND}" อีกครั้ง`
            : `สร้างบัญชีไม่สำเร็จ กด "${SEND}" อีกครั้งเพื่อทำต่อ ลูกค้าถูกเพิ่มแล้ว ${failText(e)}`)
        }
        p.user = sent.user
        if (sent.mailSent) {
          finished = true
          return
        }
      }
      try {
        const info = await tb.activationLinkInfo(p.user.id)
        setLink({ url: info.url, ttlMs: info.ttlMs, manual: false, copied: false })
      } catch (e) {
        stop(`ขอลิงก์เชิญไม่สำเร็จ กด "${SEND}" อีกครั้งเพื่อลองใหม่ ลูกค้าถูกเพิ่มแล้ว ${failText(e)}`)
      }
    } finally {
      running.current = false
      setBusy(false)
      void qc.invalidateQueries({ queryKey: qk.customers() })
      void qc.invalidateQueries({ queryKey: qkRoot('customer-users') })
      void qc.invalidateQueries({ queryKey: qkRoot('shop-devices') })
      if (finished) {
        onDone(`ส่งลิงก์เชิญไปที่ ${mail} แล้ว`)
        reset()
      }
    }
  }

  const copy = async () => {
    if (!link) return
    try {
      await copyText(link.url)
      setLink({ ...link, copied: true, manual: false })
    } catch {
      setLink({ ...link, copied: false, manual: true })
    }
  }

  return {
    name, setName, email, setEmail, phone, setPhone, picked, setPicked, errs, busy, problem, link, created,
    shop, press, copy, reset,
    /** the shop's own details must be known before the customer is made, or the contact copy would be skipped */
    blocked: !created && (shop.loading || shop.error),
  }
}
export type AddFlow = ReturnType<typeof useAddCustomer>
