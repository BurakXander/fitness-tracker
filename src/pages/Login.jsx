import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const { signIn, session } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (session) return <Navigate to="/dashboard" replace />

  const validate = () => {
    const e = {}
    if (!email.trim()) e.email = 'E-posta alanı boş bırakılamaz.'
    else if (!/^\S+@\S+\.\S+$/.test(email)) e.email = 'Geçerli bir e-posta adresi girin.'
    if (!password) e.password = 'Şifre alanı boş bırakılamaz.'
    return e
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    setServerError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const { error } = await signIn(email.trim(), password)
    setSubmitting(false)

    if (error) {
      setServerError(
        error.message.includes('Invalid login')
          ? 'E-posta veya şifre hatalı. Lütfen tekrar deneyin.'
          : 'Giriş yapılamadı: ' + error.message
      )
      return
    }
    navigate('/dashboard')
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <h1>💪 FitTrack</h1>
        <p className="subtitle">Hesabına giriş yap</p>

        {serverError && <div className="alert alert-error">{serverError}</div>}

        <label>E-posta</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={errors.email ? 'invalid' : ''}
          placeholder="ornek@mail.com"
        />
        {errors.email && <span className="field-error">{errors.email}</span>}

        <label>Şifre</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={errors.password ? 'invalid' : ''}
          placeholder="••••••••"
        />
        {errors.password && <span className="field-error">{errors.password}</span>}
        <p className="switch" style={{ textAlign: 'right', marginTop: 8 }}>
          <Link to="/forgot-password">Şifreni mi unuttun?</Link>
        </p>

        <button type="submit" disabled={submitting}>
          {submitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
        </button>

        <p className="switch">
          Hesabın yok mu? <Link to="/register">Kayıt ol</Link>
        </p>
      </form>
    </div>
  )
}