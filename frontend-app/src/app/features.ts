/**
 * ฟีเจอร์ที่พักไว้ก่อน (archive) — true = ปิด/ซ่อนจากผู้ใช้, false = เปิดคืน
 * ดูรายละเอียดและวิธีเปิดคืน: docs/frontend/archived-features.md
 */
export const ARCHIVED_FEATURES = {
  shopStaff: true,
  familyRole: true,
  shopExtendedInfo: true,
  shopChromeBox: true,
  powerCost: true,
  pondPeople: true,
} as const

export type ArchivedFeature = keyof typeof ARCHIVED_FEATURES
export const archived = (k: ArchivedFeature): boolean => ARCHIVED_FEATURES[k]
