import { validateEmail, validateLogin, validateNewPassword } from './validate'

test('validateLogin wants both fields', () => {
  expect(validateLogin('', '')).toEqual({ email: 'กรอกอีเมล', password: 'กรอกรหัสผ่าน' })
})

test('validateLogin explains a bad email with an example', () => {
  expect(validateLogin('somchai@', 'pw')).toEqual({ email: 'อีเมลนี้ดูไม่ถูกต้อง ต้องมีชื่อหลัง @ เช่น somchai@gmail.com' })
})

test('validateLogin accepts a good pair and trims spaces around the email', () => {
  expect(validateLogin('  somchai@gmail.com ', 'x')).toEqual({})
})

test('validateEmail', () => {
  expect(validateEmail('a@b.co')).toBeUndefined()
  expect(validateEmail('a b@c.co')).toBeDefined()
})

test('validateNewPassword checks the length and that both match', () => {
  expect(validateNewPassword('abc', 'abc', 6)).toEqual({ password: 'รหัสผ่านต้องยาวอย่างน้อย 6 ตัว' })
  expect(validateNewPassword('abcdef', 'abcdeg', 6)).toEqual({ confirm: 'รหัสผ่านสองช่องไม่ตรงกัน' })
  expect(validateNewPassword('abcdef', 'abcdef', 6)).toEqual({})
})
