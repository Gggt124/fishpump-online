import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { qkRoot } from '@/app/queryKeys'
import { useToast } from '@/ui/Toast'
import {
  isNotifyUnavailable,
  type NotifyPrefsPatch,
  type PondNotifyOverrideInput,
  type TelegramLinkResult,
  type TelegramPauseReason,
} from './client'
import { useNotifyClient } from './context'

const UNAVAILABLE_MSG = 'ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง'

const PAUSE_TOAST: Record<TelegramPauseReason, string> = {
  online_off: 'ส่งทดสอบแล้ว (ตอนนี้ปิดรับแจ้งเตือนออนไลน์อยู่)',
  channel_off: 'ส่งทดสอบแล้ว (ตอนนี้ปิดช่องทาง Telegram อยู่)',
  critical_off: 'ส่งทดสอบแล้ว (ตอนนี้ปิดระดับอันตรายใน Telegram อยู่)',
}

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
          toast.show(muted ? 'หยุดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว' : 'เปิดส่งแจ้งเตือนออนไลน์กฎนี้แล้ว', { level: 'done' })
          return true
        } catch (err) {
          toast.show(isNotifyUnavailable(err) ? UNAVAILABLE_MSG : 'เปลี่ยนสถานะแจ้งเตือนไม่สำเร็จ', { level: 'bad' })
          return false
        }
      }),
    [notify, qc, run, toast],
  )

  const savePondPref = useCallback(
    async (deviceId: string, body: PondNotifyOverrideInput) =>
      run(async () => {
        try {
          const saved = await notify.savePondPref(deviceId, body)
          await qc.invalidateQueries({ queryKey: qkRoot('notify') })
          toast.show('บันทึกแจ้งเตือนบ่อนี้แล้ว', { level: 'done' })
          return saved
        } catch (err) {
          toast.show(isNotifyUnavailable(err) ? UNAVAILABLE_MSG : 'บันทึกแจ้งเตือนบ่อนี้ไม่สำเร็จ', { level: 'bad' })
          return null
        }
      }),
    [notify, qc, run, toast],
  )

  const resetPondPref = useCallback(
    async (deviceId: string) =>
      run(async () => {
        try {
          await notify.resetPondPref(deviceId)
          await qc.invalidateQueries({ queryKey: qkRoot('notify') })
          toast.show('กลับไปใช้ค่าเริ่มต้นของร้านแล้ว', { level: 'done' })
          return true
        } catch (err) {
          toast.show(isNotifyUnavailable(err) ? UNAVAILABLE_MSG : 'รีเซ็ตแจ้งเตือนบ่อนี้ไม่สำเร็จ', { level: 'bad' })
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
            if (res.deliveryPaused && res.pauseReason) {
              toast.show(PAUSE_TOAST[res.pauseReason], { level: 'info' })
            } else {
              toast.show('ส่งข้อความทดสอบแล้ว', { level: 'done' })
            }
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

  return { busy, savePrefs, savePondPref, resetPondPref, setMute, linkTelegram, testTelegram, unlinkTelegram }
}
