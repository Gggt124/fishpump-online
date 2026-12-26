import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useGuestTheme } from '@/app/guestTheme'
import { LoginError, type LoginErrorKind } from '@/tb/auth'
import { useTb } from '@/tb/context'
import type { TbUser } from '@/tb/types'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Note } from '@/ui/Note'
import { useReducedMotion } from '@/ui/useReducedMotion'
import { AuthShell, EnteringOverlay, LoginField } from './fields'
import { validateEmail, validateLogin } from './validate'

type View = 'login' | 'reset' | 'sent'

const LOGIN_TEXT: Record<LoginErrorKind, string> = {
  bad_credentials: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง หรือกด "ลืมรหัสผ่าน?" เพื่อตั้งใหม่',
  locked: 'บัญชีถูกล็อกชั่วคราวเพราะใส่รหัสผิดหลายครั้ง รอสักครู่หรือติดต่อผู้ติดตั้ง',
  network: 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง',
  server: 'ระบบขัดข้อง เข้าสู่ระบบไม่ได้ตอนนี้ ลองอีกครั้ง',
}

const RESEND_S = 60
const ENTER_MS = 300

export function LoginScreen({
  onSignedIn,
  redirectTo = '/',
  resolveRedirect,
  notice,
}: {
  onSignedIn: (u: TbUser) => void
  redirectTo?: string
  resolveRedirect?: (u: TbUser) => string
  notice?: string | null
}) {
  const tb = useTb()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const { theme, toggle } = useGuestTheme()
  const [view, setView] = useState<View>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetError, setResetError] = useState<string | undefined>()
  const [sentTo, setSentTo] = useState('')
  const [resendAt, setResendAt] = useState(0)
  const [clock, setClock] = useState(() => Date.now())
  const [entering, setEntering] = useState(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (view !== 'sent') return
    const t = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(t)
  }, [view])

  const goToApp = (target: string) => {
    if (reduced) {
      navigate(target, { replace: true })
      return
    }
    setEntering(true)
    setTimeout(() => {
      if (mounted.current) navigate(target, { replace: true })
    }, ENTER_MS)
  }

  const onLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const errs = validateLogin(email, password)
    setErrors(errs)
    setBanner(null)
    if (errs.email || errs.password) {
      document.getElementById(errs.email ? 'fp-email' : 'fp-password')?.focus()
      return
    }
    setBusy(true)
    try {
      const user = await tb.login(email.trim(), password)
      if (!mounted.current) return
      setPassword('')
      onSignedIn(user)
      goToApp(resolveRedirect ? resolveRedirect(user) : redirectTo)
    } catch (err) {
      if (!mounted.current) return
      setBanner(LOGIN_TEXT[err instanceof LoginError ? err.kind : 'server'])
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const sendReset = async (to: string) => {
    try {
      await tb.requestReset(to)
    } catch {
      // never say whether the account exists
    }
  }

  const onReset = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const err = validateEmail(resetEmail)
    setResetError(err)
    if (err) {
      document.getElementById('fp-remail')?.focus()
      return
    }
    setBusy(true)
    await sendReset(resetEmail.trim())
    if (!mounted.current) return
    setBusy(false)
    setSentTo(resetEmail.trim())
    setResendAt(Date.now() + RESEND_S * 1000)
    setClock(Date.now())
    setView('sent')
  }

  const resend = async () => {
    setResendAt(Date.now() + RESEND_S * 1000)
    setClock(Date.now())
    await sendReset(sentTo)
  }

  const resendIn = Math.max(0, Math.ceil((resendAt - clock) / 1000))

  return (
    <AuthShell
      theme={theme}
      onToggleTheme={toggle}
      motion={!reduced}
      screen="login"
      overlay={entering ? <EnteringOverlay /> : undefined}
    >
      {view === 'login' && (
        <form className="lg-card" aria-label="เข้าสู่ระบบ" aria-busy={busy || undefined} noValidate onSubmit={onLogin}>
          <div className="lg-head">
            <h1>เข้าสู่ระบบ</h1>
            <p>กรอกอีเมลและรหัสผ่านของบัญชีบ่อปลาของคุณ</p>
          </div>
          {banner ? <Note level="bad">{banner}</Note> : notice ? <Note level="bad">{notice}</Note> : null}
          <LoginField
            id="fp-email"
            label="อีเมล"
            type="email"
            inputMode="email"
            autoComplete="username"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            disabled={busy}
          />
          <LoginField
            id="fp-password"
            label="รหัสผ่าน"
            labelAction={
              <button
                className="lg-forgot"
                type="button"
                disabled={busy}
                onClick={() => {
                  setResetEmail(email)
                  setResetError(undefined)
                  setView('reset')
                }}
              >
                ลืมรหัสผ่าน?
              </button>
            }
            type={reveal ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="รหัสผ่านของคุณ"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            disabled={busy}
            trailing={
              <button
                className="lg-eye"
                type="button"
                disabled={busy}
                aria-pressed={reveal}
                aria-label={reveal ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setReveal((r) => !r)}
              >
                <Icon name="eye" size={18} style={reveal ? 'duo' : 'line'} tone={reveal ? 'blue' : undefined} />
              </button>
            }
          />
          <Button variant="primary" type="submit" full className="lg-submit" busy={busy} busyText="กำลังเข้าสู่ระบบ…">
            เข้าสู่ระบบ
          </Button>
        </form>
      )}

      {view === 'reset' && (
        <form className="lg-card" aria-label="ตั้งรหัสผ่านใหม่" aria-busy={busy || undefined} noValidate onSubmit={onReset}>
          <div className="lg-head">
            <div className="lg-head-row">
              <button className="lg-back" type="button" aria-label="ย้อนกลับ" disabled={busy} onClick={() => setView('login')}>
                <Icon name="back" size={20} style="line" />
              </button>
              <h1>ตั้งรหัสผ่านใหม่</h1>
            </div>
            <p>กรอกอีเมลของบัญชี เราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปให้</p>
          </div>
          <LoginField
            id="fp-remail"
            label="อีเมล"
            type="email"
            inputMode="email"
            autoComplete="username"
            placeholder="name@example.com"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            error={resetError}
            disabled={busy}
          />
          <Button variant="primary" type="submit" full className="lg-submit" busy={busy} busyText="กำลังส่งลิงก์…">
            ส่งลิงก์ตั้งรหัสผ่าน
          </Button>
          <button className="lg-link-center" type="button" disabled={busy} onClick={() => setView('login')}>
            กลับไปเข้าสู่ระบบ
          </button>
        </form>
      )}

      {view === 'sent' && (
        <div className="lg-card" role="region" aria-label="ส่งลิงก์แล้ว">
          <div className="lg-mail-circ">
            <Icon name="mail" size={28} style="duo" tone="blue" />
          </div>
          <div className="lg-head lg-sent-head">
            <h1>ส่งลิงก์แล้ว</h1>
          </div>
          <p className="lg-sent-text">
            {`ถ้า ${sentTo} มีบัญชีอยู่ จะได้อีเมลภายในไม่กี่นาที ถ้าไม่เห็น ลองดูในกล่องจดหมายขยะ`}
          </p>
          <Button variant="primary" full className="lg-submit" onClick={() => setView('login')}>
            กลับไปเข้าสู่ระบบ
          </Button>
          {resendIn > 0 ? (
            <span className="lg-countdown" role="status">{`ส่งอีกครั้งได้ใน ${resendIn} วินาที`}</span>
          ) : (
            <button className="lg-link-center" type="button" onClick={resend}>
              ส่งอีกครั้ง
            </button>
          )}
        </div>
      )}
    </AuthShell>
  )
}
