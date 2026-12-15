// Board ก1–ก7: welcome, sign in, forgot password and "link sent".
// One fixed look (dark water, gold button, glass sheet), never themed (spec 4).
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { LoginError, type LoginErrorKind } from '@/tb/auth'
import { useTb } from '@/tb/context'
import type { TbUser } from '@/tb/types'
import { LoginIcon as Icon } from './LoginIcon'
import { useReducedMotion } from '@/ui/useReducedMotion'
import { Banner, Brand, LoginField } from './fields'
import { PondWater } from './PondWater'
import { validateEmail, validateLogin } from './validate'

type View = 'welcome' | 'login' | 'reset' | 'sent'

const LOGIN_TEXT: Record<LoginErrorKind, string> = {
  bad_credentials: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง หรือกด "ลืมรหัสผ่าน?" เพื่อตั้งใหม่',
  locked: 'บัญชีถูกล็อกชั่วคราวเพราะใส่รหัสผิดหลายครั้ง รอสักครู่หรือติดต่อผู้ติดตั้ง',
  network: 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง',
  server: 'ระบบขัดข้อง เข้าสู่ระบบไม่ได้ตอนนี้ ลองอีกครั้ง',
}

const RESEND_S = 60

export function LoginScreen({ onSignedIn, redirectTo = '/' }: { onSignedIn: (u: TbUser) => void; redirectTo?: string }) {
  const tb = useTb()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const [view, setView] = useState<View>('welcome')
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
  const [bloom, setBloom] = useState<{ x: number; y: number } | null>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const swipeFrom = useRef<number | null>(null)
  const mounted = useRef(true)
  // set true again on mount: StrictMode in dev mounts, cleans up and mounts again
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const close = useCallback(() => {
    if (busy) return
    setView('welcome')
    setErrors({})
    setBanner(null)
  }, [busy])

  useEffect(() => {
    if (view === 'welcome') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [view, close])

  useEffect(() => {
    if (view !== 'sent') return
    const t = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(t)
  }, [view])

  const goToPond = () => {
    const r = submitRef.current?.getBoundingClientRect()
    if (reduced || !r) {
      navigate(redirectTo, { replace: true })
      return
    }
    setBloom({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
    setTimeout(() => {
      if (mounted.current) navigate(redirectTo, { replace: true })
    }, 900)
  }

  const onLogin = async (e: FormEvent) => {
    e.preventDefault()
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
      goToPond()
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
      // never say whether the account exists (board ก7)
    }
  }

  const onReset = async (e: FormEvent) => {
    e.preventDefault()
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

  // swipe the sheet down to close it
  const onSheetPointerDown = (e: React.PointerEvent) => {
    swipeFrom.current = e.clientY
  }
  const onSheetPointerUp = (e: React.PointerEvent) => {
    if (swipeFrom.current !== null && e.clientY - swipeFrom.current > 80) close()
    swipeFrom.current = null
  }
  const sheetProps = { onPointerDown: onSheetPointerDown, onPointerUp: onSheetPointerUp }

  const closeButton = (
    <button className="rnd" type="button" aria-label="ปิด" onClick={close} disabled={busy}>
      <Icon name="x" size={22} />
    </button>
  )
  const resendIn = Math.max(0, Math.ceil((resendAt - clock) / 1000))

  return (
    <main className="lg">
      <PondWater still={reduced} onTap={view === 'welcome' ? undefined : close} />
      <div className="shade" />
      {view !== 'welcome' && <div className="dim" />}
      <Brand small={view !== 'welcome'} animate={!reduced} />

      {view === 'welcome' && (
        <div className="welcome">
          <button className="gbtn" type="button" onClick={() => setView('login')}>เข้าสู่ระบบ</button>
          <p>บัญชีสร้างโดยผู้ติดตั้งบ่อของคุณ ถ้ายังไม่มีบัญชี ติดต่อผู้ติดตั้งได้เลย</p>
          <p className="credit">ภาพ: Iván Martínez Díaz / Unsplash</p>
        </div>
      )}

      {view === 'login' && (
        <form className="glass" aria-label="เข้าสู่ระบบ" aria-busy={busy || undefined} noValidate onSubmit={onLogin} {...sheetProps}>
          <span className="handle" />
          <div className="shh"><h2>เข้าสู่ระบบ</h2>{closeButton}</div>
          {banner && <Banner>{banner}</Banner>}
          <LoginField
            id="fp-email" label="อีเมล" type="email" inputMode="email" autoComplete="username" placeholder="name@example.com"
            value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} disabled={busy}
          />
          <LoginField
            id="fp-password" label="รหัสผ่าน" type={reveal ? 'text' : 'password'} autoComplete="current-password" placeholder="รหัสผ่านของคุณ"
            value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} disabled={busy}
            trailing={
              <button className="reveal" type="button" disabled={busy} aria-pressed={reveal} aria-label={reveal ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'} onClick={() => setReveal(!reveal)}>
                <Icon name="eye" size={20} />
                {reveal ? 'ซ่อน' : 'แสดง'}
              </button>
            }
          />
          <button className="glink" type="button" disabled={busy} onClick={() => { setResetEmail(email); setResetError(undefined); setView('reset') }}>
            ลืมรหัสผ่าน?
          </button>
          <button ref={submitRef} className={busy ? 'gbtn wait' : 'gbtn'} type="submit" disabled={busy}>
            {busy ? <><Icon name="loader" size={22} />กำลังเข้าสู่ระบบ…</> : 'เข้าสู่ระบบ'}
          </button>
        </form>
      )}

      {view === 'reset' && (
        <form className="glass" aria-label="ตั้งรหัสผ่านใหม่" noValidate onSubmit={onReset} {...sheetProps}>
          <span className="handle" />
          <div className="shh">
            <button className="rnd" type="button" aria-label="ย้อนกลับ" onClick={() => setView('login')}><Icon name="chevl" size={22} /></button>
            <h2>ตั้งรหัสผ่านใหม่</h2>
            {closeButton}
          </div>
          <p className="mist">กรอกอีเมลของบัญชี เราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปให้</p>
          <LoginField
            id="fp-remail" label="อีเมล" type="email" inputMode="email" autoComplete="username" placeholder="name@example.com"
            value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} error={resetError} disabled={busy}
          />
          <button className="gbtn" type="submit" disabled={busy}>ส่งลิงก์ตั้งรหัสผ่าน</button>
          <button className="glink c" type="button" onClick={() => setView('login')}>กลับไปเข้าสู่ระบบ</button>
        </form>
      )}

      {view === 'sent' && (
        <div className="glass" role="region" aria-label="ส่งลิงก์แล้ว" {...sheetProps}>
          <span className="handle" />
          <div className="shh"><h2>ส่งลิงก์แล้ว</h2>{closeButton}</div>
          <span className="circ c72 mailc"><Icon name="mail" size={32} /></span>
          <p>{`ถ้า ${sentTo} มีบัญชีอยู่ จะได้อีเมลภายในไม่กี่นาที ถ้าไม่เห็น ลองดูในกล่องจดหมายขยะ`}</p>
          <button className="gbtn" type="button" onClick={() => setView('login')}>กลับไปเข้าสู่ระบบ</button>
          {resendIn > 0 ? (
            <span className="glink c mist" role="status">{`ส่งอีกครั้งได้ใน ${resendIn} วินาที`}</span>
          ) : (
            <button className="glink c" type="button" onClick={resend}>ส่งอีกครั้ง</button>
          )}
        </div>
      )}

      {bloom && <span className="bloom" style={{ left: bloom.x, top: bloom.y }} />}
    </main>
  )
}
