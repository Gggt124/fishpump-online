/** Shared high-impact confirmation copy & danger styling when unassigning a pond from a customer. */
export function unassignPondConfirmCopy(pondName: string, ownerName: string) {
  return {
    title: `ถอดบ่อ ${pondName} ออกจาก ${ownerName}?`,
    detail: `คำเตือน: ${ownerName} จะถูกตัดสิทธิ์เข้าดูบ่อและไม่ได้รับการแจ้งเตือนของบ่อนี้ทันที บ่อจะกลับเป็นบ่อว่าง (ค่าตั้งและประวัติในบอร์ดยังอยู่ครบ)`,
    tone: 'bad' as const,
    confirmLabel: 'ยืนยันถอดบ่อ',
    confirmVariant: 'danger' as const,
  }
}
