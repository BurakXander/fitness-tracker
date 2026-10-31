import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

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

  const validate = () => {
    const e = {}
    if (form.fullName.trim().length < 3) e.fullName = 'Ad soyad en az 3 karakter olmalı.'
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Geçerli bir e-posta adresi girin.'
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
    if (data.session) navigate('/dashboard')
    else setSuccess('Kayıt başarılı! E-postanı onayladıktan sonra giriş yapabilirsin.')
  }

  const field = (name, label, type = 'text', placeholder = '') => (
    <>
      <label>{label}</label>
      <input
        name={name}
        type={type}
        value={form[name]}
        onChange={change}
        className={errors[name] ? 'invalid' : ''}
        placeholder={placeholder}
      />
      {errors[name] && <span className="field-error">{errors[name]}</span>}
    </>
  )

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <h1>💪 FitTrack</h1>
        <p className="subtitle">Yeni hesap oluştur</p>

        {serverError && <div className="alert alert-error">{serverError}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {field('fullName', 'Ad Soyad', 'text', 'Ad Soyad')}
        {field('email', 'E-posta', 'email', 'ornek@mail.com')}
        {field('password', 'Şifre', 'password', 'En az 8 karakter, 1 rakam')}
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