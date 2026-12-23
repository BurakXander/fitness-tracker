import { useState } from 'react'
import AuthBrand from '../components/AuthBrand'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

// Şifre sıfırlama bağlantısı ister
export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    setError('')
    setSuccess('')
    // Basit e-posta kontrolü: bir@iki.uc
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Geçerli bir e-posta adresi girin.')
      return
    }

    setSubmitting(true)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setSubmitting(false)

    // Güvenlik: hesabın var olup olmadığı söylenmez
    if (err) setError('İstek gönderilemedi: ' + err.message)
    else setSuccess('Bu e-posta ile bir hesap varsa, şifre sıfırlama bağlantısı gönderildi. Gelen kutunu (ve spam klasörünü) kontrol et.')
  }

  return (
    <div className="auth-page">
      <AuthBrand />
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <div className="auth-logo auth-logo-mobile">💪 FitTrack</div>
        <h1 className="auth-title">Şifreni sıfırla</h1>
        <p className="subtitle">E-postana bir sıfırlama bağlantısı gönderelim.</p>

        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <label>E-posta</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
          className={error ? 'invalid' : ''} placeholder="ornek@mail.com" />

        <button type="submit" disabled={submitting}>
          {submitting ? 'Gönderiliyor...' : 'Sıfırlama bağlantısı gönder'}
        </button>

        <p className="switch"><Link to="/login">← Girişe dön</Link></p>
      </form>
    </div>
  )
}
