// Who may do what (board จ8) and the small rules of the technician accounts. The table must agree with permissions.ts.
import { roleOf } from '@/domain/permissions'
import type { AppUser, TbClient } from '@/tb/client'
import type { TbUser } from '@/tb/types'

export interface RoleRow {
  group: string
  text: string
  /** a line under the text */
  hint?: string
  owner: string
  technician: string
  customer: string
}

const ALL = 'ทุกบ่อ'
const YES = 'ได้'
const NO = 'ไม่ได้'

export const ROLE_ROWS: RoleRow[] = [
  { group: 'ดูและสั่งงานบ่อ', text: 'ดูบ่อ กราฟ และแจ้งเตือน', owner: ALL, technician: ALL, customer: 'บ่อของตัวเอง' },
  { group: 'ดูและสั่งงานบ่อ', text: 'เปิดหรือหยุดปั๊มน้ำ ปลดล็อกปั๊ม', owner: YES, technician: YES, customer: YES },
  { group: 'ตั้งค่าบ่อ', text: 'ตั้งเวลาปั๊ม ช่วงปลอดภัย และการแจ้งเตือน', owner: YES, technician: YES, customer: YES },
  { group: 'ตั้งค่าบ่อ', text: 'กันปั๊มเดินแห้งและกราฟความเย็น', hint: 'ตั้งผิดแล้วอันตรายต่อปลาหรือปั๊ม', owner: YES, technician: YES, customer: NO },
  { group: 'ร้าน', text: 'เพิ่มบ่อ ผูกบอร์ด และอัปเดตบอร์ด', owner: YES, technician: YES, customer: NO },
  { group: 'ร้าน', text: 'เพิ่มลูกค้าและส่งลิงก์เชิญ', owner: YES, technician: YES, customer: NO },
  { group: 'ร้าน', text: 'ชื่อร้าน เบอร์ช่าง และบัญชีช่าง', owner: YES, technician: 'ไม่มีเมนูในแอป', customer: NO },
]

/** every "no" of the table starts with ไม่ */
export const isYes = (cell: string): boolean => !cell.startsWith('ไม่')

/** Only the owner deletes accounts, only technician ones, never their own: so the last owner can never go. */
export function canDeleteUser(me: TbUser, target: AppUser): boolean {
  return roleOf(me) === 'owner' && target.role === 'technician' && target.id !== me.id
}

/** One customer at a time; a failure does not stop the rest. `onStep` gets the number done so far after each customer. */
export async function copyToCustomers(
  tb: Pick<TbClient, 'writeCustomerShop'>,
  ids: string[],
  p: { name: string | null; phone: string | null; info?: { since?: string | null; hours?: string | null; afterHours?: string | null; contact?: string | null; facebook?: string | null; line?: string | null } },
  onStep?: (done: number) => void,
): Promise<{ done: string[]; failed: string[] }> {
  const done: string[] = []
  const failed: string[] = []
  for (const id of ids) {
    try {
      await tb.writeCustomerShop(id, p)
      done.push(id)
    } catch {
      failed.push(id)
    }
    onStep?.(done.length)
  }
  return { done, failed }
}

/** the first letter of a person's name, else of the email */
export const avatarLetters = (u: Pick<AppUser, 'firstName' | 'email'>): string =>
  ([...(u.firstName ?? u.email).trim()][0] ?? '?').toUpperCase()
