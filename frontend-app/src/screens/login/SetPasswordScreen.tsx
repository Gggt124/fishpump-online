// The pages the links in ThingsBoard's activation and reset emails open
// (/login/createPassword, /login/resetPassword; spec 11). Same look as login.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { LoginError } from '@/tb/auth'
import { useTb } from '@/tb/context'
import type { TbUser } from '@/tb/types'
import { LoginIcon as Icon } from './LoginIcon'
import { useReducedMotion } from '@/ui/useReducedMotion'
import { Banner, Brand, LoginField } from './fields'
import { PondWater } from './PondWater'
import { validateNewPassword } from './validate'

export function SetPasswordScreen({ mode, onSignedIn }: { mode: 'activate' | 'reset'; onSignedIn: (u: TbUser) => void }) {
  const tb = useTb()
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const [params] = useSearchParams()
  const token = params.get(mode === 'activate' ? 'activateToken' : 'resetToken')
  const [minLen, setMinLen] = useState(6)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)
  // set true again on mount: StrictMode in dev mounts, cleans up and mounts again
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
    if (!token) return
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
    <main className="lg">
      <PondWater still={reduced} />
      <div className="shade" />
      <div className="dim" />
      <Brand small animate={false} />
      {!token ? (
        <div className="glass" role="region" aria-label={title}>
          <span className="handle" />
          <div className="shh"><h2>{title}</h2></div>
          <Banner>ลิงก์นี้ใช้ไม่ได้ ขอลิงก์ใหม่จากผู้ติดตั้ง หรือกด "ลืมรหัสผ่าน?" ที่หน้าเข้าสู่ระบบ</Banner>
          <Link className="gbtn" to="/login" style={{ textDecoration: 'none' }}>ไปหน้าเข้าสู่ระบบ</Link>
        </div>
      ) : (
        <form className="glass" aria-label={title} noValidate onSubmit={onSubmit}>
          <span className="handle" />
          <div className="shh"><h2>{title}</h2></div>
          <p className="mist">{`ตั้งรหัสผ่านอย่างน้อย ${minLen} ตัว แล้วใช้เข้าสู่ระบบครั้งต่อไป`}</p>
          {banner && <Banner>{banner}</Banner>}
          <LoginField id="fp-new" label="รหัสผ่านใหม่" type="password" autoComplete="new-password"
            value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} disabled={busy} />
          <LoginField id="fp-confirm" label="พิมพ์รหัสผ่านอีกครั้ง" type="password" autoComplete="new-password"
            value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} disabled={busy} />
          <button className={busy ? 'gbtn wait' : 'gbtn'} type="submit" disabled={busy}>
            {busy ? <><Icon name="loader" size={22} />กำลังตั้งรหัสผ่าน…</> : 'ตั้งรหัสผ่านและเข้าสู่ระบบ'}
          </button>
        </form>
      )}
    </main>
  )
}
