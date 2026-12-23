import { useState } from 'react'
import AuthBrand from '../components/AuthBrand'
import PasswordInput from '../components/PasswordInput'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

// E-postadaki sıfırlama bağlantısıyla açılan sayfa
export default function ResetPassword() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [pw, setPw] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (loading) return <div className="center-screen">Yükleniyor...</div>

  // Geçerli bağlantı geçici oturum açar. Oturum yoksa bağlantı geçersizdir.
  if (!session) {
    return (
      <div className="auth-page">
        <AuthBrand />
        <div className="auth-card">
          <div className="auth-logo auth-logo-mobile">💪 FitTrack</div>
          <h1 className="auth-title">Bağlantı geçersiz</h1>
          <div className="alert alert-error">Bağlantı geçersiz veya süresi dolmuş. Lütfen yeni bir sıfırlama isteği gönder.</div>
          <p className="switch"><Link to="/forgot-password">Yeni bağlantı iste</Link></p>
        </div>
      </div>
    )
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    setServerError('')
    // Kayıt sayfasıyla aynı şifre kuralları
    const e = {}
    if (pw.password.length < 8) e.password = 'Şifre en az 8 karakter olmalı.'
    else if (!/\d/.test(pw.password)) e.password = 'Şifre en az bir rakam içermeli.'
    if (pw.confirm !== pw.password) e.confirm = 'Şifreler eşleşmiyor.'
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const { error } = await supabase.auth.updateUser({ password: pw.password })
    setSubmitting(false)

    if (error) {
      setServerError('Şifre değiştirilemedi: ' + error.message)
      return
    }
    setSuccess('Şifren değiştirildi. Yönlendiriliyorsun...')
    setTimeout(() => navigate('/dashboard'), 1800)
  }

  return (
    <div className="auth-page">
      <AuthBrand />
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <div className="auth-logo auth-logo-mobile">💪 FitTrack</div>
        <h1 className="auth-title">Yeni şifre belirle</h1>
        <p className="subtitle">En az 8 karakter ve 1 rakam.</p>

        {serverError && <div className="alert alert-error">{serverError}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <label>Yeni şifre</label>
        <PasswordInput value={pw.password} autoComplete="new-password"
          onChange={(e) => setPw({ ...pw, password: e.target.value })}
          invalid={errors.password} placeholder="En az 8 karakter, 1 rakam" />
        {errors.password && <span className="field-error">{errors.password}</span>}

        <label>Yeni şifre (tekrar)</label>
        <PasswordInput value={pw.confirm} autoComplete="new-password"
          onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
          invalid={errors.confirm} />
        {errors.confirm && <span className="field-error">{errors.confirm}</span>}

        <button type="submit" disabled={submitting || !!success}>
          {submitting ? 'Kaydediliyor...' : 'Şifreyi Kaydet'}
        </button>
      </form>
    </div>
  )
}
