import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { qkRoot } from '@/app/queryKeys'
import { useToast } from '@/ui/Toast'
import { isNotifyUnavailable, type NotifyPrefsPatch, type TelegramLinkResult } from './client'
import { useNotifyClient } from './context'

const UNAVAILABLE_MSG = 'ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง'

export function useNotifyWrite() {
  const notify = useNotifyClient()
  const qc = useQueryClient()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const inflight = useRef(false)

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    if (inflight.current) return null
    inflight.current = true
    setBusy(true)
    try {
      return await fn()
    } finally {
      inflight.current = false
      setBusy(false)
    }
  }, [])

  const savePrefs = useCallback(
    async (patch: NotifyPrefsPatch) =>
      run(async () => {
        try {
          const next = await notify.savePrefs(patch)
          await qc.invalidateQueries({ queryKey: qkRoot('notify') })
          toast.show('บันทึกการแจ้งเตือนแล้ว', { level: 'done' })
          return next
        } catch (err) {
          toast.show(isNotifyUnavailable(err) ? UNAVAILABLE_MSG : 'บันทึกการแจ้งเตือนไม่สำเร็จ', { level: 'bad' })
          return null
        }
      }),
    [notify, qc, run, toast],
  )

  const setMute = useCallback(
    async (deviceId: string, ruleId: number, muted: boolean) =>
      run(async () => {
        try {
          await notify.setMute(deviceId, ruleId, muted)
          await qc.invalidateQueries({ queryKey: qkRoot('notify') })
          toast.show(muted ? 'ปิดเสียงแจ้งเตือนกฎนี้แล้ว' : 'เปิดเสียงแจ้งเตือนกฎนี้แล้ว', { level: 'done' })
          return true
        } catch (err) {
          toast.show(isNotifyUnavailable(err) ? UNAVAILABLE_MSG : 'เปลี่ยนสถานะแจ้งเตือนไม่สำเร็จ', { level: 'bad' })
          return false
        }
      }),
    [notify, qc, run, toast],
  )

  const linkTelegram = useCallback(
    async (): Promise<TelegramLinkResult | null> =>
      run(async () => {
        try {
          return await notify.linkTelegram()
        } catch (err) {
          toast.show(isNotifyUnavailable(err) ? UNAVAILABLE_MSG : 'สร้างลิงก์ Telegram ไม่สำเร็จ', { level: 'bad' })
          return null
        }
      }),
    [notify, run, toast],
  )

  const testTelegram = useCallback(
    async () =>
      run(async () => {
        try {
          const res = await notify.testTelegram()
          if (res.ok) {
            toast.show('ส่งข้อความทดสอบแล้ว', { level: 'done' })
          } else {
            toast.show(res.error || 'ส่งข้อความทดสอบไม่สำเร็จ', { level: 'bad' })
          }
          return res
        } catch (err) {
          toast.show(isNotifyUnavailable(err) ? UNAVAILABLE_MSG : 'ส่งข้อความทดสอบไม่สำเร็จ', { level: 'bad' })
          return null
        }
      }),
    [notify, run, toast],
  )

  const unlinkTelegram = useCallback(
    async () =>
      run(async () => {
        try {
          await notify.unlinkTelegram()
          await qc.invalidateQueries({ queryKey: qkRoot('notify') })
          toast.show('เลิกเชื่อม Telegram แล้ว', { level: 'done' })
          return true
        } catch (err) {
          toast.show(isNotifyUnavailable(err) ? UNAVAILABLE_MSG : 'เลิกเชื่อม Telegram ไม่สำเร็จ', { level: 'bad' })
          return false
        }
      }),
    [notify, qc, run, toast],
  )

  return { busy, savePrefs, setMute, linkTelegram, testTelegram, unlinkTelegram }
}
