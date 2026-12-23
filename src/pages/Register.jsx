import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import AuthBrand from '../components/AuthBrand'
import PasswordInput from '../components/PasswordInput'

// Basit şifre gücü: uzunluk, rakam, büyük harf, sembol
const strength = (pw) => {
  if (!pw) return 0
  let s = 0
  if (pw.length >= 8) s++
  if (/\d/.test(pw)) s++
  if (/[A-ZÇĞİÖŞÜ]/.test(pw)) s++
  if (/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]/.test(pw) || pw.length >= 12) s++
  return s
}
const STRENGTH_LABEL = ['', 'Zayıf', 'Orta', 'İyi', 'Güçlü']

export default function Register() {
  const { signUp, session } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (session) return <Navigate to="/dashboard" replace />

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  // Hatalı alanları { alan: mesaj } olarak döndürür, boşsa form geçerlidir
  const validate = () => {
    const e = {}
    if (form.fullName.trim().length < 3) e.fullName = 'Ad soyad en az 3 karakter olmalı.'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Geçerli bir e-posta adresi girin.'
    if (form.password.length < 8) e.password = 'Şifre en az 8 karakter olmalı.'
    else if (!/\d/.test(form.password)) e.password = 'Şifre en az bir rakam içermeli.'
    if (form.confirm !== form.password) e.confirm = 'Şifreler eşleşmiyor.'
    return e
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    setServerError('')
    setSuccess('')
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const { data, error } = await signUp(form.email.trim(), form.password, form.fullName.trim())
    setSubmitting(false)

    if (error) {
      setServerError(
        error.message.toLowerCase().includes('already')
          ? 'Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı deneyin.'
          : 'Kayıt başarısız: ' + error.message
      )
      return
    }
    // E-posta onayı açıksa Supabase hemen oturum açmaz, kullanıcıya haber verilir
    if (data.session) navigate('/dashboard')
    else setSuccess('Kayıt başarılı! E-postanı onayladıktan sonra giriş yapabilirsin.')
  }

  const AUTOCOMPLETE = { fullName: 'name', email: 'email', password: 'new-password', confirm: 'new-password' }

  const field = (name, label, type = 'text', placeholder = '') => (
    <>
      <label htmlFor={`reg-${name}`}>{label}</label>
      {type === 'password' ? (
        <PasswordInput
          id={`reg-${name}`}
          name={name}
          value={form[name]}
          onChange={change}
          invalid={errors[name]}
          placeholder={placeholder}
          autoComplete={AUTOCOMPLETE[name]}
        />
      ) : (
        <input
          id={`reg-${name}`}
          name={name}
          type={type}
          value={form[name]}
          onChange={change}
          className={errors[name] ? 'invalid' : ''}
          placeholder={placeholder}
          autoComplete={AUTOCOMPLETE[name]}
        />
      )}
      {errors[name] && <span className="field-error">{errors[name]}</span>}
    </>
  )

  const level = strength(form.password)

  return (
    <div className="auth-page">
      <AuthBrand />
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <div className="auth-logo auth-logo-mobile">💪 FitTrack</div>
        <h1 className="auth-title">Hesap oluştur</h1>
        <p className="subtitle">Birkaç saniyede başla, ücretsiz.</p>

        {serverError && <div className="alert alert-error">{serverError}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {field('fullName', 'Ad Soyad', 'text', 'Ad Soyad')}
        {field('email', 'E-posta', 'email', 'ornek@mail.com')}
        {field('password', 'Şifre', 'password', 'En az 8 karakter, 1 rakam')}
        {form.password && (
          <div className={`strength s${level}`} aria-live="polite">
            <div className="strength-bars">{[1, 2, 3, 4].map((i) => <i key={i} className={i <= level ? 'on' : ''} />)}</div>
            <small>{STRENGTH_LABEL[level]}</small>
          </div>
        )}
        {field('confirm', 'Şifre (tekrar)', 'password', 'Şifreyi tekrar yazın')}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Kaydediliyor...' : 'Kayıt Ol'}
        </button>

        <p className="switch">
          Zaten hesabın var mı? <Link to="/login">Giriş yap</Link>
        </p>
      </form>
    </div>
  )
}
