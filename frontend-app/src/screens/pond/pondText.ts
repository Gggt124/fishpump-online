// The words of the pond page on the phone (doc 3 6.1), kept apart from the cards so each file exports only what it is.
import { agoText, clockText } from '@/domain/format'
import { ageMs } from '@/domain/freshness'
import { DRY_RUN_ALARM_TYPE, type PondView } from '@/domain/pond'
import type { TbAlarm } from '@/tb/client'

/** Cards of an offline board say when their values are from (doc 3 6.1). */
export function lastSeen(view: PondView): string | undefined {
  return !view.online && view.lastTs !== null ? `ล่าสุด ${clockText(view.lastTs)}` : undefined
}

/** Doc 3: a live value the board is not vouching for now. ThingsBoard says active, but the latest value is over 90 s old,
 *  the socket was lost, or the phone has no internet. Gives the line to show under ค่าเก่า, or null when the values are
 *  current (an offline board has its own words). `also`: the page knows one more reason (a wash countdown gone past zero). */
export function oldLine(view: PondView, phoneOnline: boolean, also = false): string | null {
  if (!view.online || !(view.stale || view.linkLost || !phoneOnline || also)) return null
  return view.lastTs === null ? 'ยังไม่เคยได้รับข้อมูลจากบอร์ด' : `ข้อมูลล่าสุดเมื่อ ${clockText(view.lastTs)}`
}

/** The status line under the pond name on the AppBar. */
export function statusLine(view: PondView): string {
  if (!view.online) return 'ออฟไลน์'
  return { ok: 'ปกติ', warn: 'ต้องดู', bad: 'ต้องแก้ตอนนี้', off: 'ออฟไลน์' }[view.level]
}

/** What the hero says. The view's own wording for a problem; the board's "ปลาปลอดภัย · ทุกค่าปกติ" for all well. */
export function heroText(
  view: PondView,
  now: number,
  lock?: { trips: number | null; since: number | null },
): { title: string; detail: string } {
  if (!view.online) {
    return {
      title: 'บอร์ดไม่ตอบ',
      detail: view.lastTs === null ? 'ยังไม่เคยได้รับข้อมูลจากบอร์ด' : `ค่าล่าสุด ${clockText(view.lastTs)} · บอร์ดยังคุมปั๊มเองตามรอบ`,
    }
  }
  if (view.dryRunLocked && lock) {
    // dated by the dry-run alarm, never by dry_run_state's own time: the board resends it every 30 s (bench 2026-12-02)
    const tried = lock.trips ? `กันเดินแห้งตัดปั๊ม ${lock.trips} ครั้งติด` : 'กันเดินแห้งล็อกปั๊มไว้'
    return { title: view.title, detail: lock.since === null ? tried : `${tried} ตั้งแต่ ${clockText(lock.since)}` }
  }
  if (view.level === 'ok') {
    return { title: 'ปลาปลอดภัย · ทุกค่าปกติ', detail: view.lastTs === null ? '' : `อัปเดตเมื่อ ${agoText(ageMs(view.lastTs, now))}` }
  }
  return { title: view.title, detail: view.detail }
}

/** When the dry-run guard locked the pump: the start of its alarm, or null when none is open. dry_run_state itself comes
 *  again every 30 s, so its own time is only the last report. */
export function lockedSince(alarms: TbAlarm[]): number | null {
  return alarms.find((a) => a.type === DRY_RUN_ALARM_TYPE && a.status !== 'CLEARED')?.startTs ?? null
}

/** The Note of a page that would send a command while the board is not answering (doc 3 6.3). */
export const BOARD_OFFLINE_NOTE = 'บอร์ดออฟไลน์ สั่งปั๊มไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบ'
