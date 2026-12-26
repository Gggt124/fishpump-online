import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useGuestTheme } from '@/app/guestTheme'
import { LoginError } from '@/tb/auth'
import { useTb } from '@/tb/context'
import type { TbUser } from '@/tb/types'
import { Button } from '@/ui/Button'
import { Note } from '@/ui/Note'
import { useReducedMotion } from '@/ui/useReducedMotion'
import { AuthShell, LoginField } from './fields'
import { validateNewPassword } from './validate'

export function SetPasswordScreen({ mode, onSignedIn }: { mode: 'activate' | 'reset'; onSignedIn: (u: TbUser) => void }) {
  const tb = useTb()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const { theme, toggle } = useGuestTheme()
  const [params] = useSearchParams()
  const token = params.get(mode === 'activate' ? 'activateToken' : 'resetToken')
  const [minLen, setMinLen] = useState(6)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    let live = true
    void tb.passwordPolicy().then((p) => {
      if (live) setMinLen(p.minimumLength)
    })
    return () => {
      live = false
    }
  }, [tb])

  const title = mode === 'activate' ? 'ตั้งรหัสผ่านของบัญชี' : 'ตั้งรหัสผ่านใหม่'

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!token || busy) return
    const errs = validateNewPassword(password, confirm, minLen)
    setErrors(errs)
    setBanner(null)
    if (errs.password || errs.confirm) return
    setBusy(true)
    try {
      const user = mode === 'activate' ? await tb.activate(token, password) : await tb.resetPassword(token, password)
      if (!mounted.current) return
      onSignedIn(user)
      navigate('/', { replace: true })
    } catch (err) {
      if (!mounted.current) return
      const kind = err instanceof LoginError ? err.kind : 'server'
      setBanner(
        kind === 'network'
          ? 'ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้ง'
          : kind === 'server'
            ? 'ระบบขัดข้อง ตั้งรหัสผ่านไม่ได้ตอนนี้ ลองอีกครั้ง'
            : 'ลิงก์นี้หมดอายุหรือรหัสผ่านใช้ไม่ได้ ขอลิงก์ใหม่ แล้วลองอีกครั้ง',
      )
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  return (
    <AuthShell theme={theme} onToggleTheme={toggle} motion={!reduced} screen="set-password">
      {!token ? (
        <div className="lg-card" role="region" aria-label={title}>
          <div className="lg-head">
            <h1>{title}</h1>
          </div>
          <Note level="bad">
            {'ลิงก์นี้ใช้ไม่ได้ ขอลิงก์ใหม่จากผู้ติดตั้ง หรือกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ'}
          </Note>
          <Link className="btn btnp full lg-submit" to="/login">
            ไปหน้าเข้าสู่ระบบ
          </Link>
        </div>
      ) : (
        <form className="lg-card" aria-label={title} aria-busy={busy || undefined} noValidate onSubmit={onSubmit}>
          <div className="lg-head">
            <h1>{title}</h1>
            <p>{`ตั้งรหัสผ่านอย่างน้อย ${minLen} ตัว แล้วใช้เข้าสู่ระบบครั้งต่อไป`}</p>
          </div>
          {banner && <Note level="bad">{banner}</Note>}
          <LoginField
            id="fp-new"
            label="รหัสผ่านใหม่"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            disabled={busy}
          />
          <LoginField
            id="fp-confirm"
            label="พิมพ์รหัสผ่านอีกครั้ง"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={errors.confirm}
            disabled={busy}
          />
          <Button variant="primary" type="submit" full className="lg-submit" busy={busy} busyText="กำลังตั้งรหัสผ่าน…">
            ตั้งรหัสผ่านและเข้าสู่ระบบ
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
