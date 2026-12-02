import type { DeviceFirmware } from '@/tb/client'

// Firmware version helpers shared by the shop screens.

function parts(version: string): number[] {
  return version.trim().replace(/^v/i, '').split(/[.\-+]/).map((p) => Number.parseInt(p, 10) || 0)
}

/** Compare x.y.z as numbers (so 0.10.0 is above 0.9.1); a leading "v" is ignored. Negative when a is older than b. */
export function compareVersion(a: string, b: string): number {
  const x = parts(a)
  const y = parts(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

export interface OtaRow {
  text: string
  level: 'ok' | 'warn' | 'bad' | 'off'
  note: string
  /** the board is working on the update right now */
  busy: boolean
}

/** Thai words for the fw_error codes of device-api 12.3 */
const ERROR_TEXT: Record<string, string> = {
  bad_attributes: 'ข้อมูลของไฟล์รุ่นนี้ไม่ครบ บอร์ดไม่ติดตั้ง ให้ช่างอัปโหลดใหม่',
  too_large: 'ไฟล์ใหญ่เกินที่บอร์ดรับได้',
  busy: 'บอร์ดกำลังรับไฟล์ทางหน้าเว็บอยู่ จะลองใหม่เอง',
  no_memory: 'หน่วยความจำของบอร์ดไม่พอชั่วคราว จะลองใหม่เอง',
  ota_begin_failed: 'บอร์ดยังไม่พร้อมรับรุ่นใหม่ จะลองใหม่เอง',
  chunk_timeout: 'ดาวน์โหลดไฟล์ไม่ทัน สัญญาณอาจไม่ดี จะลองใหม่เอง',
  server_error: 'เซิร์ฟเวอร์ส่งไฟล์ไม่ได้ จะลองใหม่เอง',
  bad_chunk: 'ไฟล์ที่ได้มาไม่ครบ บอร์ดไม่ติดตั้ง',
  write_failed: 'บอร์ดเขียนไฟล์ไม่ได้ จะลองใหม่เอง',
  checksum_mismatch: 'ไฟล์เสียหาย ไม่ตรงกับที่ควรเป็น บอร์ดไม่ติดตั้ง',
  invalid_image: 'ไฟล์นี้ใช้กับบอร์ดไม่ได้ บอร์ดไม่ติดตั้ง',
  version_mismatch: 'รุ่นในไฟล์ไม่ตรงกับชื่อรุ่น ให้ช่างอัปโหลดใหม่',
  set_boot_failed: 'บอร์ดตั้งรุ่นใหม่ไม่สำเร็จ จะลองใหม่เอง',
}

/** The states a board reports while it is working on an update */
function progress(state: string | null): OtaRow | null {
  switch (state) {
    case 'DOWNLOADING':
      return { text: 'กำลังดาวน์โหลด', level: 'warn', note: 'ปั๊มและความเย็นทำงานต่อระหว่างดาวน์โหลด', busy: true }
    case 'DOWNLOADED':
    case 'VERIFIED':
      return { text: 'ตรวจไฟล์แล้ว รอติดตั้ง', level: 'warn', note: '', busy: true }
    case 'UPDATING':
      return { text: 'กำลังติดตั้ง', level: 'warn', note: 'บอร์ดจะรีสตาร์ต 1 ครั้ง', busy: true }
    default:
      return null
  }
}

/** What the update table says about one board. `target` is the version the board was offered (null = no job). */
export function otaRow(target: string | null, fw: DeviceFirmware, online: boolean): OtaRow {
  if (target === null) {
    // the job was cancelled, but a board that already started installs to the end
    const going = online ? progress(fw.state) : null
    if (going) return { ...going, note: 'ยกเลิกแล้ว บอร์ดติดตั้งรุ่นนี้ต่อจนจบ' }
    return { text: 'ไม่มีงานอัปเดต', level: 'ok', note: '', busy: false }
  }
  if (fw.running !== null && compareVersion(fw.running, target) === 0) {
    return { text: 'อัปเดตแล้ว', level: 'ok', note: 'รีสตาร์ต 1 ครั้ง ประมาณ 20 วินาที', busy: false }
  }
  if (!online) return { text: 'รอบอร์ดออนไลน์', level: 'off', note: 'จะเริ่มเองเมื่อบอร์ดกลับมา', busy: false }
  const going = progress(fw.state)
  if (going) return going
  switch (fw.state) {
    case 'FAILED':
      if (fw.error === 'rolled_back') {
        const old = fw.running ? `รุ่น ${fw.running}` : 'รุ่นเดิม'
        return { text: 'กลับไปรุ่นเดิม', level: 'bad', note: `รุ่นใหม่ต่อเซิร์ฟเวอร์ไม่ได้ใน 5 นาที บอร์ดยังทำงานปกติด้วย${old}`, busy: false }
      }
      return {
        text: 'อัปเดตไม่สำเร็จ',
        level: 'bad',
        note: fw.error === null ? 'ไม่ได้รับรหัสสาเหตุจากบอร์ด' : (ERROR_TEXT[fw.error] ?? `รหัส ${fw.error}`),
        busy: false,
      }
    default: // includes QUEUED and INITIATED, which ThingsBoard writes when a package is assigned
      return { text: 'รอเริ่ม', level: 'warn', note: 'บอร์ดจะเริ่มเมื่อเห็นงานอัปเดต', busy: false }
  }
}
