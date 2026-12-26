import { failText } from '@/shop/failText'
import { HttpError } from '@/tb/http'

export function impersonateErrorText(e: unknown): string {
  if (e instanceof HttpError) {
    if (e.status === 403) {
      return 'เซิร์ฟเวอร์ไม่อนุญาตให้เข้าใช้งานในนามลูกค้า (ตรวจสอบการตั้งค่า ThingsBoard: security.user_token_access_enabled)'
    }
    if (e.status === 400 || e.status === 401) {
      return 'บัญชีลูกค้านี้ยังไม่ได้เปิดใช้งานหรือถูกปิดอยู่'
    }
  }
  return `เข้าใช้งานในนามลูกค้าไม่สำเร็จ ${failText(e)}`
}
