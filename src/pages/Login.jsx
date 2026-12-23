import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import AuthBrand from '../components/AuthBrand'
import PasswordInput from '../components/PasswordInput'

export default function Login() {
  const { signIn, session } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Zaten giriş yapılmışsa bu sayfa gösterilmez
  if (session) return <Navigate to="/dashboard" replace />

  // Hatalı alanları { alan: mesaj } olarak döndürür, boşsa form geçerlidir
  const validate = () => {
    const e = {}
    if (!email.trim()) e.email = 'E-posta alanı boş bırakılamaz.'
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = 'Geçerli bir e-posta adresi girin.'
    if (!password) e.password = 'Şifre alanı boş bırakılamaz.'
    return e
  }

  const handleSubmit = async (ev) => {
    // Tarayıcının sayfayı yenilemesini engelle
    ev.preventDefault()
    setServerError('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const { error } = await signIn(email.trim(), password)
    setSubmitting(false)

    if (error) {
      // Supabase'in İngilizce hatasını anlaşılır Türkçeye çevir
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
      <AuthBrand />
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <div className="auth-logo auth-logo-mobile">💪 FitTrack</div>
        <h1 className="auth-title">Tekrar hoş geldin</h1>
        <p className="subtitle">Hesabına giriş yap</p>

        {serverError && <div className="alert alert-error">{serverError}</div>}

        <label htmlFor="login-email">E-posta</label>
        <input
          id="login-email"
          autoComplete="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={errors.email ? 'invalid' : ''}
          placeholder="ornek@mail.com"
        />
        {errors.email && <span className="field-error">{errors.email}</span>}

        <label htmlFor="login-password">Şifre</label>
        <PasswordInput
          id="login-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          invalid={errors.password}
          placeholder="••••••••"
          autoComplete="current-password"
        />
        {errors.password && <span className="field-error">{errors.password}</span>}
        <p className="forgot-link">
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
