import { StrictMode } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { MemoryRouter, Route, Routes } from 'react-router'
import { TbProvider } from '@/tb/context'
import { createFakeTb, CUSTOMER, loginFails, type FakeTb } from '@/test/fakeTb'
import { setReducedMotion } from '@/test/setup'
import { LoginScreen } from './LoginScreen'
import { SetPasswordScreen } from './SetPasswordScreen'

function renderAt(path: string, tb: FakeTb = createFakeTb({ user: null })) {
  const onSignedIn = vi.fn()
  // StrictMode as main.tsx renders it: effects mount, clean up and mount again in dev
  const r = render(
    <StrictMode>
      <TbProvider client={tb}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/login" element={<LoginScreen onSignedIn={onSignedIn} />} />
            <Route path="/login/createPassword" element={<SetPasswordScreen mode="activate" onSignedIn={onSignedIn} />} />
            <Route path="/login/resetPassword" element={<SetPasswordScreen mode="reset" onSignedIn={onSignedIn} />} />
            <Route path="/" element={<p>หน้าบ่อ</p>} />
          </Routes>
        </MemoryRouter>
      </TbProvider>
    </StrictMode>,
  )
  return { ...r, tb, onSignedIn }
}

async function openSheet() {
  await userEvent.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
  return screen.getByRole('form', { name: 'เข้าสู่ระบบ' })
}

test('ก1 shows the brand, the sign-in button and the photo credit', () => {
  renderAt('/login')
  expect(screen.getByRole('heading', { name: 'Magic drum Filter' })).toBeInTheDocument()
  expect(screen.getByText('ภาพ: Iván Martínez Díaz / Unsplash')).toBeInTheDocument()
  expect(screen.queryByRole('form')).toBeNull()
})

test('empty fields show both messages only after pressing the button', async () => {
  renderAt('/login')
  await openSheet()
  expect(screen.queryByText('กรอกรหัสผ่าน')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ', description: '' }))
  expect(screen.getByText('กรอกอีเมล')).toBeInTheDocument()
  expect(screen.getByText('กรอกรหัสผ่าน')).toBeInTheDocument()
  expect(screen.getByLabelText('อีเมล')).toHaveAttribute('aria-invalid', 'true')
})

async function fillAndSend(email: string, password: string) {
  await userEvent.type(screen.getByLabelText('อีเมล'), email)
  await userEvent.type(screen.getByLabelText('รหัสผ่าน'), password)
  await userEvent.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
}

test('wrong password shows one banner that does not name a field', async () => {
  renderAt('/login')
  await openSheet()
  await fillAndSend('somchai@gmail.com', 'wrong')
  const banner = await screen.findByRole('alert')
  expect(banner).toHaveTextContent('อีเมลหรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง หรือกด "ลืมรหัสผ่าน?" เพื่อตั้งใหม่')
  expect(screen.getByLabelText('อีเมล')).not.toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByLabelText('รหัสผ่าน')).not.toHaveAttribute('aria-invalid', 'true')
})

test.each([
  ['locked', 'บัญชีถูกล็อกชั่วคราวเพราะใส่รหัสผิดหลายครั้ง รอสักครู่หรือติดต่อผู้ติดตั้ง'],
  ['network', 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง'],
] as const)('a %s failure has its own banner', async (kind, text) => {
  const tb = createFakeTb({ user: null })
  tb.loginAs = loginFails(kind)
  renderAt('/login', tb)
  await openSheet()
  await fillAndSend('somchai@gmail.com', 'pw')
  expect(await screen.findByRole('alert')).toHaveTextContent(text)
})

test('fields are disabled while signing in', async () => {
  const tb = createFakeTb({ user: null })
  let finish: (u: typeof CUSTOMER) => void = () => {}
  tb.loginAs = () => new Promise((r) => (finish = r))
  renderAt('/login', tb)
  await openSheet()
  await fillAndSend('somchai@gmail.com', 'pw')
  expect(screen.getByLabelText('อีเมล')).toBeDisabled()
  expect(screen.getByLabelText('รหัสผ่าน')).toBeDisabled()
  expect(screen.getByRole('button', { name: /กำลังเข้าสู่ระบบ/ })).toBeDisabled()
  await act(async () => finish(CUSTOMER))
})

test('success goes to /pond', async () => {
  setReducedMotion(true)
  const { onSignedIn } = renderAt('/login')
  await openSheet()
  await fillAndSend('somchai@gmail.com', 'pw')
  expect(await screen.findByText('หน้าบ่อ')).toBeInTheDocument()
  expect(onSignedIn).toHaveBeenCalledWith(CUSTOMER)
})

test('success with motion plays the gold ring first, then goes to /pond', async () => {
  renderAt('/login')
  await openSheet()
  await fillAndSend('somchai@gmail.com', 'pw')
  await waitFor(() => expect(document.querySelector('.bloom')).not.toBeNull())
  expect(await screen.findByText('หน้าบ่อ', {}, { timeout: 2000 })).toBeInTheDocument()
})

test('the password can be shown and hidden', async () => {
  renderAt('/login')
  await openSheet()
  const pw = screen.getByLabelText('รหัสผ่าน')
  expect(pw).toHaveAttribute('type', 'password')
  await userEvent.click(screen.getByRole('button', { name: 'แสดงรหัสผ่าน' }))
  expect(pw).toHaveAttribute('type', 'text')
})

test('the sheet closes with the close button and with Escape', async () => {
  renderAt('/login')
  await openSheet()
  await userEvent.click(screen.getByRole('button', { name: 'ปิด' }))
  expect(screen.queryByRole('form')).toBeNull()
  await openSheet()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('form')).toBeNull()
})

test('reset always shows the sent screen and blocks resend for 60 s', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    const tb = createFakeTb({ user: null })
    const spy = vi.spyOn(tb, 'requestReset').mockRejectedValue(new Error('no such user'))
    renderAt('/login', tb)
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
    await user.click(screen.getByRole('button', { name: 'ลืมรหัสผ่าน?' }))
    await user.type(screen.getByLabelText('อีเมล'), 'nobody@gmail.com')
    await user.click(screen.getByRole('button', { name: 'ส่งลิงก์ตั้งรหัสผ่าน' }))
    expect(await screen.findByText('ถ้า nobody@gmail.com มีบัญชีอยู่ จะได้อีเมลภายในไม่กี่นาที ถ้าไม่เห็น ลองดูในกล่องจดหมายขยะ')).toBeInTheDocument()
    expect(screen.getByText('ส่งอีกครั้งได้ใน 60 วินาที')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ส่งอีกครั้ง' })).toBeNull()
    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })
    await user.click(await screen.findByRole('button', { name: 'ส่งอีกครั้ง' }))
    expect(spy).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})

test('createPassword with a token signs in and goes to /pond', async () => {
  setReducedMotion(true)
  const tb = createFakeTb({ user: null })
  const spy = vi.spyOn(tb, 'activate')
  const { onSignedIn } = renderAt('/login/createPassword?activateToken=AT1', tb)
  await userEvent.type(await screen.findByLabelText('รหัสผ่านใหม่'), 'secret1')
  await userEvent.type(screen.getByLabelText('พิมพ์รหัสผ่านอีกครั้ง'), 'secret1')
  await userEvent.click(screen.getByRole('button', { name: 'ตั้งรหัสผ่านและเข้าสู่ระบบ' }))
  expect(await screen.findByText('หน้าบ่อ')).toBeInTheDocument()
  expect(spy).toHaveBeenCalledWith('AT1', 'secret1')
  expect(onSignedIn).toHaveBeenCalled()
})

test('createPassword refuses a password shorter than the policy', async () => {
  const tb = createFakeTb({ user: null })
  const spy = vi.spyOn(tb, 'activate')
  renderAt('/login/createPassword?activateToken=AT1', tb)
  await userEvent.type(await screen.findByLabelText('รหัสผ่านใหม่'), 'abc')
  await userEvent.type(screen.getByLabelText('พิมพ์รหัสผ่านอีกครั้ง'), 'abc')
  await userEvent.click(screen.getByRole('button', { name: 'ตั้งรหัสผ่านและเข้าสู่ระบบ' }))
  expect(screen.getByText('รหัสผ่านต้องยาวอย่างน้อย 6 ตัว')).toBeInTheDocument()
  expect(spy).not.toHaveBeenCalled()
})

test('resetPassword uses the reset token', async () => {
  setReducedMotion(true)
  const tb = createFakeTb({ user: null })
  const spy = vi.spyOn(tb, 'resetPassword')
  renderAt('/login/resetPassword?resetToken=RT1', tb)
  await userEvent.type(await screen.findByLabelText('รหัสผ่านใหม่'), 'secret1')
  await userEvent.type(screen.getByLabelText('พิมพ์รหัสผ่านอีกครั้ง'), 'secret1')
  await userEvent.click(screen.getByRole('button', { name: 'ตั้งรหัสผ่านและเข้าสู่ระบบ' }))
  await waitFor(() => expect(spy).toHaveBeenCalledWith('RT1', 'secret1'))
})

test('a link without a token says so', () => {
  renderAt('/login/resetPassword')
  expect(screen.getByText('ลิงก์นี้ใช้ไม่ได้ ขอลิงก์ใหม่จากผู้ติดตั้ง หรือกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ')).toBeInTheDocument()
})

test('login page ignores the dark theme', () => {
  const { container } = render(
    <div data-theme="dark">
      <TbProvider client={createFakeTb({ user: null })}>
        <MemoryRouter><LoginScreen onSignedIn={() => {}} /></MemoryRouter>
      </TbProvider>
    </div>,
  )
  const root = container.querySelector('.lg')!
  expect(root).not.toBeNull()
  expect(root.closest('.ph')).toBeNull()
  expect(root.querySelector('.ph, .card, .tile')).toBeNull()
})

test('reduced motion renders the still photo', () => {
  setReducedMotion(true)
  const { container } = renderAt('/login')
  expect(container.querySelector('img.still')).not.toBeNull()
  expect(container.querySelector('canvas')).toBeNull()
})

test('login screens have no axe violations', async () => {
  const { container } = renderAt('/login')
  expect(await axe(container)).toHaveNoViolations()
  await openSheet()
  expect(await axe(container)).toHaveNoViolations()
})
