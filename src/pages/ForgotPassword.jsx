import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    setError('')
    setSuccess('')
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Geçerli bir e-posta adresi girin.')
      return
    }

    setSubmitting(true)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setSubmitting(false)

    if (err) setError('İstek gönderilemedi: ' + err.message)
    else setSuccess('Bu e-posta ile bir hesap varsa, şifre sıfırlama bağlantısı gönderildi. Gelen kutunu (ve spam klasörünü) kontrol et.')
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <h1>💪 FitTrack</h1>
        <p className="subtitle">Şifreni sıfırla</p>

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