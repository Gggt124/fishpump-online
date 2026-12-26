// Thai wording for times and durations on the screens.

const pad = (n: number) => String(n).padStart(2, '0')

/** "4 วินาทีที่แล้ว", "14 นาทีที่แล้ว", "2 ชั่วโมงที่แล้ว", "3 วันที่แล้ว" */
export function agoText(ms: number): string {
  const s = Math.floor(ms / 1000)
  if (s < 1) return 'เมื่อสักครู่'
  if (s < 60) return `${s} วินาทีที่แล้ว`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} นาทีที่แล้ว`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} ชั่วโมงที่แล้ว`
  return `${Math.floor(h / 24)} วันที่แล้ว`
}

/** "อัปเดตเมื่อ 8 วินาทีที่แล้ว", and "อัปเดตเมื่อสักครู่" (never "เมื่อ เมื่อสักครู่") */
export function updatedText(ms: number): string {
  const ago = agoText(ms)
  return ago === 'เมื่อสักครู่' ? `อัปเดต${ago}` : `อัปเดตเมื่อ ${ago}`
}

/** 760 -> "12:40 นาที", 6300 -> "1 ชม. 45 นาที" */
export function countdownText(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  if (s < 3600) return `${Math.floor(s / 60)}:${pad(s % 60)} นาที`
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return m ? `${h} ชม. ${m} นาที` : `${h} ชม.`
}

/** "15:12 น." in the phone's own time zone */
export function clockText(ts: number): string {
  const d = new Date(ts)
  return `${pad(d.getHours())}:${pad(d.getMinutes())} น.`
}

/** 1800 -> "30 นาที", 90 -> "1 นาที 30 วินาที", 26400 -> "7 ชม. 20 นาที" */
export function durationText(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return `${s} วินาที`
  if (s < 3600) {
    const m = Math.floor(s / 60)
    const r = s % 60
    return r ? `${m} นาที ${r} วินาที` : `${m} นาที`
  }
  const h = Math.floor(s / 3600)
  const m = Math.round((s % 3600) / 60)
  return m ? `${h} ชม. ${m} นาที` : `${h} ชม.`
}
