// The words of the pond page on the phone (doc 3 6.1), kept apart from the cards so each file exports only what it is.
import { agoText, clockText } from '@/domain/format'
import { ageMs } from '@/domain/freshness'
import type { PondView } from '@/domain/pond'

/** Cards of an offline board say when their values are from (doc 3 6.1). */
export function lastSeen(view: PondView): string | undefined {
  return !view.online && view.lastTs !== null ? `ล่าสุด ${clockText(view.lastTs)}` : undefined
}

/** The status line under the pond name on the AppBar. */
export function statusLine(view: PondView): string {
  if (!view.online) return 'ออฟไลน์'
  return { ok: 'ปกติ', warn: 'ต้องดู', bad: 'ต้องแก้ตอนนี้', off: 'ออฟไลน์' }[view.level]
}

/** What the hero says. The view's own wording for a problem; the board's "ปลาปลอดภัย · ทุกค่าปกติ" for all well. */
export function heroText(view: PondView, now: number): { title: string; detail: string } {
  if (!view.online) {
    return {
      title: 'บอร์ดไม่ตอบ',
      detail: view.lastTs === null ? 'ยังไม่เคยได้รับข้อมูลจากบอร์ด' : `ค่าล่าสุด ${clockText(view.lastTs)} · บอร์ดยังคุมปั๊มเองตามรอบ`,
    }
  }
  if (view.level === 'ok') {
    return { title: 'ปลาปลอดภัย · ทุกค่าปกติ', detail: view.lastTs === null ? '' : `อัปเดตเมื่อ ${agoText(ageMs(view.lastTs, now))}` }
  }
  return { title: view.title, detail: view.detail }
}
