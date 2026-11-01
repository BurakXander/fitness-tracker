import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { ACTIVITY_LEVELS } from '../utils/calculations'

export default function Profile() {
  const { user, profile, refreshProfile } = useAuth()
  const [form, setForm] = useState({
  full_name: profile?.full_name || '',
  height_cm: profile?.height_cm ?? '',
  weight_kg: profile?.weight_kg ?? '',
  birth_year: profile?.birth_year ?? '',
  gender: profile?.gender || '',
  activity_level: profile?.activity_level || 'moderate',
})
  const [errors, setErrors] = useState({})
  const [pw, setPw] = useState({ password: '', confirm: '' })
  const [pwErrors, setPwErrors] = useState({})
  const [message, setMessage] = useState(null)
  const [saving, setSaving] = useState(false)
  const [pwSaving, setPwSaving] = useState(false)

  const showMessage = (type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }

  const saveProfile = async (ev) => {
    ev.preventDefault()
    const e = {}
    if (form.full_name.trim().length < 3) e.full_name = 'Ad soyad en az 3 karakter olmalı.'
    if (form.height_cm !== '' && !(Number(form.height_cm) >= 100 && Number(form.height_cm) <= 250))
      e.height_cm = 'Boy 100 ile 250 cm arasında olmalı.'
    if (form.weight_kg !== '' && !(Number(form.weight_kg) >= 20 && Number(form.weight_kg) <= 400))
      e.weight_kg = 'Kilo 20 ile 400 kg arasında olmalı.'
    if (form.birth_year !== '' && !(Number(form.birth_year) >= 1940 && Number(form.birth_year) <= new Date().getFullYear() - 10))
  e.birth_year = 'Doğum yılı 1940 ile ' + (new Date().getFullYear() - 10) + ' arasında olmalı.'
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSaving(true)
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: form.full_name.trim(),
        height_cm: form.height_cm === '' ? null : Number(form.height_cm),
        weight_kg: form.weight_kg === '' ? null : Number(form.weight_kg),
        birth_year: form.birth_year === '' ? null : Number(form.birth_year),
        gender: form.gender || null,
        activity_level: form.activity_level,
      })
      .eq('id', user.id)
    setSaving(false)

    if (error) showMessage('error', 'Profil güncellenemedi: ' + error.message)
    else {
      showMessage('success', 'Profil güncellendi.')
      refreshProfile()
    }
  }

  const changePassword = async (ev) => {
    ev.preventDefault()
    const e = {}
    if (pw.password.length < 8) e.password = 'Şifre en az 8 karakter olmalı.'
    else if (!/\d/.test(pw.password)) e.password = 'Şifre en az bir rakam içermeli.'
    if (pw.confirm !== pw.password) e.confirm = 'Şifreler eşleşmiyor.'
    setPwErrors(e)
    if (Object.keys(e).length > 0) return

    setPwSaving(true)
    const { error } = await supabase.auth.updateUser({ password: pw.password })
    setPwSaving(false)

    if (error) showMessage('error', 'Şifre değiştirilemedi: ' + error.message)
    else {
      showMessage('success', 'Şifren başarıyla değiştirildi.')
      setPw({ password: '', confirm: '' })
    }
  }

  return (
    <div>
      <h1>Profilim</h1>
      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <form className="card" onSubmit={saveProfile} noValidate>
        <h2>Kişisel Bilgiler</h2>
        <div className="form-grid">
          <div>
            <label>Ad Soyad</label>
            <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className={errors.full_name ? 'invalid' : ''} />
            {errors.full_name && <span className="field-error">{errors.full_name}</span>}
          </div>
          <div>
            <label>E-posta</label>
            <input value={profile?.email || ''} disabled />
          </div>
          <div>
            <label>Boy (cm)</label>
            <input type="number" value={form.height_cm}
              onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
              className={errors.height_cm ? 'invalid' : ''} placeholder="Örn: 175" />
            {errors.height_cm && <span className="field-error">{errors.height_cm}</span>}
          </div>
          <div>
            <label>Kilo (kg)</label>
            <input type="number" step="0.1" value={form.weight_kg}
              onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
              className={errors.weight_kg ? 'invalid' : ''} placeholder="Örn: 70" />
            {errors.weight_kg && <span className="field-error">{errors.weight_kg}</span>}
          </div>
        </div>
        <div className="btn-row">
          <button type="submit" className="btn-small" disabled={saving}>
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>
        <div>
        <label>Doğum yılı</label>
        <input type="number" value={form.birth_year}
        onChange={(e) => setForm({ ...form, birth_year: e.target.value })}
        className={errors.birth_year ? 'invalid' : ''} placeholder="Örn: 2003" />
        {errors.birth_year && <span className="field-error">{errors.birth_year}</span>}
    </div>
    <div>
        <label>Cinsiyet</label>
        <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
        <option value="">Seçin...</option>
        <option value="male">Erkek</option>
        <option value="female">Kadın</option>
        </select>
    </div>
    <div>
  <label>Aktivite seviyesi</label>
  <select value={form.activity_level} onChange={(e) => setForm({ ...form, activity_level: e.target.value })}>
    {Object.entries(ACTIVITY_LEVELS).map(([key, v]) => (
      <option key={key} value={key}>{v.label}</option>
    ))}
  </select>
</div>
      </form>

      <form className="card" onSubmit={changePassword} noValidate>
        <h2>Şifre Değiştir</h2>
        <div className="form-grid">
          <div>
            <label>Yeni şifre</label>
            <input type="password" value={pw.password}
              onChange={(e) => setPw({ ...pw, password: e.target.value })}
              className={pwErrors.password ? 'invalid' : ''} placeholder="En az 8 karakter, 1 rakam" />
            {pwErrors.password && <span className="field-error">{pwErrors.password}</span>}
          </div>
          <div>
            <label>Yeni şifre (tekrar)</label>
            <input type="password" value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
              className={pwErrors.confirm ? 'invalid' : ''} />
            {pwErrors.confirm && <span className="field-error">{pwErrors.confirm}</span>}
          </div>
        </div>
        <div className="btn-row">
          <button type="submit" className="btn-small" disabled={pwSaving}>
            {pwSaving ? 'Değiştiriliyor...' : 'Şifreyi Değiştir'}
          </button>
        </div>
      </form>
    </div>
  )
}