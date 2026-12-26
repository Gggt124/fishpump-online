import type { AlarmEventPayload, NotifyPersonRole, NotifyQuiet } from './types.js'

const BANGKOK_TZ = 'Asia/Bangkok'

function parseHhMm(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!m) return null
  const hh = Number(m[1])
  const mm = Number(m[2])
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null
  return hh * 60 + mm
}

export function normalizeSeverity(severity: string | undefined): 'CRITICAL' | 'WARNING' | 'INFO' {
  const s = (severity || '').toUpperCase()
  if (s === 'CRITICAL') return 'CRITICAL'
  if (s === 'WARNING' || s === 'MAJOR' || s === 'MINOR') return 'WARNING'
  return 'INFO'
}

export function inQuietHours(nowMs: number, quiet: NotifyQuiet): boolean {
  if (!quiet.on) return false
  const fromMin = parseHhMm(quiet.from)
  const toMin = parseHhMm(quiet.to)
  if (fromMin === null || toMin === null || fromMin === toMin) return false

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BANGKOK_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(nowMs))

  const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24
  const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  const nowMin = hh * 60 + mm

  if (fromMin < toMin) {
    return nowMin >= fromMin && nowMin < toMin
  }
  return nowMin >= fromMin || nowMin < toMin
}

export function formatBangkokTime(tsMs: number): string {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(tsMs))
}

export function formatTelegramText(
  event: AlarmEventPayload,
  recipientRole?: NotifyPersonRole,
  customerPhone?: string | null,
): string {
  const sev = normalizeSeverity(event.severity)
  const pond = event.device_name || event.device
  const title = event.title || 'แจ้งเตือนระบบบ่อ'
  const ts = formatBangkokTime(event.ts || Date.now())

  if (event.status === 'cleared') {
    const valLine = event.value != null && event.value !== '' ? `\nค่าล่าสุด: ${event.value}` : ''
    return `[หายแล้ว] ${pond}\n${title}${valLine}\nเวลา: ${ts}`
  }

  const lines = [`[${sev}] ${pond}`, title]
  if (event.value != null && event.value !== '') {
    lines.push(`ค่าที่วัดได้: ${event.value}`)
  }
  const isStaff = recipientRole === 'owner' || recipientRole === 'technician'
  const cleanPhone = customerPhone ? customerPhone.replace(/[^+\d]/g, '') : ''
  if (isStaff && cleanPhone && event.status === 'created') {
    lines.push(`โทรหาลูกค้า: ${cleanPhone}`)
  }
  lines.push(`เวลา: ${ts}`)
  return lines.join('\n')
}

export function formatAckedText(originalText: string, ackBy: string | null | undefined): string {
  const actor = (ackBy || '').trim() || 'ผู้ดูแลระบบ'
  const line = `✓ รับทราบแล้วโดย ${actor}`
  if (originalText.includes('✓ รับทราบแล้วโดย')) return originalText
  return `${originalText}\n\n${line}`
}

export function buildAlertUrl(appPublicUrl: string, alarmId: string): string {
  return `${appPublicUrl.replace(/\/+$/, '')}/alerts/${encodeURIComponent(alarmId)}`
}

export interface TelegramReplyMarkup {
  inline_keyboard: Array<Array<{ text: string; url: string }>>
}

export function formatTelegramReplyMarkup(
  event: AlarmEventPayload,
  appPublicUrl: string,
  recipientRole: NotifyPersonRole,
  customerPhone: string | null,
): TelegramReplyMarkup {
  const row: Array<{ text: string; url: string }> = [
    { text: 'เปิดบ่อในแอป', url: buildAlertUrl(appPublicUrl, event.alarm_id) },
  ]
  const isStaff = recipientRole === 'owner' || recipientRole === 'technician'
  const cleanPhone = customerPhone ? customerPhone.replace(/[^+\d]/g, '') : ''
  if (isStaff && cleanPhone && event.status === 'created') {
    row.push({ text: `โทรหาลูกค้า (${cleanPhone})`, url: `${appPublicUrl.replace(/\/+$/, '')}/alerts/${encodeURIComponent(event.alarm_id)}?call=${encodeURIComponent(cleanPhone)}` })
  }
  return { inline_keyboard: [row] }
}

export function formatEmailContent(
  event: AlarmEventPayload,
  appPublicUrl: string,
): { subject: string; text: string } {
  const sev = normalizeSeverity(event.severity)
  const pond = event.device_name || event.device
  const title = event.title || 'แจ้งเตือนระบบบ่อ'
  const link = buildAlertUrl(appPublicUrl, event.alarm_id)
  const subject =
    event.status === 'cleared'
      ? `[Fishpump][หายแล้ว] ${pond}: ${title}`
      : `[Fishpump][${sev}] ${pond}: ${title}`
  const text = `${formatTelegramText(event)}\n\nเปิดดูรายละเอียด: ${link}`
  return { subject, text }
}
