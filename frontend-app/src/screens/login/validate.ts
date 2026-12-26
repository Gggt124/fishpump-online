// Checks run when the button is pressed, never while typing (board ก3).
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateEmail(email: string): string | undefined {
  const e = email.trim()
  if (!e) return 'กรอกอีเมล'
  if (!EMAIL.test(e)) return 'อีเมลนี้ดูไม่ถูกต้อง ต้องมีชื่อหลัง @ เช่น somchai@gmail.com'
  return undefined
}

export function validateLogin(email: string, password: string): { email?: string; password?: string } {
  const out: { email?: string; password?: string } = {}
  const e = validateEmail(email)
  if (e) out.email = e
  if (!password) out.password = 'กรอกรหัสผ่าน'
  return out
}

export function validateNewPassword(password: string, confirm: string, minimumLength: number): { password?: string; confirm?: string } {
  if (password.length < minimumLength) return { password: `รหัสผ่านต้องยาวอย่างน้อย ${minimumLength} ตัว` }
  if (password !== confirm) return { confirm: 'รหัสผ่านสองช่องไม่ตรงกัน' }
  return {}
}
