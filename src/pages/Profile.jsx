import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { ACTIVITY_LEVELS, calcDailyTarget, isConfirmedAdult } from '../utils/calculations'

export default function Profile() {
  const { user, profile, isAdmin, isCoach, refreshProfile, signOut } = useAuth()
  const [pwOpen, setPwOpen] = useState(false)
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

  // Boş bırakılan alanlar veritabanına null olarak yazılır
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

  // Şifreyi Supabase saklar, bizim tablolarımıza hiç yazılmaz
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
      setPwOpen(false)
    }
  }

  // Kaydedilmiş profile göre hesaplanan değerler
  const target = calcDailyTarget(profile)
  const bmi = isConfirmedAdult(profile) && profile?.weight_kg && profile?.height_cm
    ? (profile.weight_kg / Math.pow(profile.height_cm / 100, 2)).toFixed(1)
    : null
  // Ad soyadın baş harfleri. tr-TR: "i" harfi "İ" olur.
  const initials = (profile?.full_name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toLocaleUpperCase('tr-TR'))
    .join('')

  return (
    <div className="profile-page">
      <h1>Profil</h1>
      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="card profile-hero">
        <div className="avatar">{initials}</div>
        <div className="profile-id">
          <b>{profile?.full_name || 'İsimsiz kullanıcı'}</b>
          <span className="muted">{profile?.email || user?.email}</span>
          <span className={`badge ${isAdmin || isCoach ? 'badge-green' : ''}`}>{isAdmin ? 'Admin' : isCoach ? 'Koç' : 'Kullanıcı'}</span>
        </div>
      </div>

      <div className="tile-row tile-row-3">
        <div className="tile"><span>Bazal metabolizma</span><b>{target ? target.bmr : '-'} <small>kcal</small></b></div>
        <div className="tile"><span>Günlük idame</span><b>{target ? target.maintenance : '-'} <small>kcal</small></b></div>
        <div className="tile"><span>VKİ</span><b>{bmi ?? '-'}</b></div>
      </div>
      <small className="muted">Metabolizma, günlük ihtiyaç ve VKİ değerleri yaklaşık sonuçlardır; yaş doğum yılına göre tahmin edilir.</small>

      <form className="card" onSubmit={saveProfile} noValidate>
        <h2>Kişisel bilgiler</h2>
        <div className="form-grid">
          <div>
            <label htmlFor="p-name">Ad Soyad</label>
            <input id="p-name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className={errors.full_name ? 'invalid' : ''} />
            {errors.full_name && <span className="field-error">{errors.full_name}</span>}
          </div>
          <div>
            <label htmlFor="p-birth">Doğum yılı</label>
            <input id="p-birth" type="number" value={form.birth_year}
              onChange={(e) => setForm({ ...form, birth_year: e.target.value })}
              className={errors.birth_year ? 'invalid' : ''} placeholder="Örn: 2003" />
            {errors.birth_year && <span className="field-error">{errors.birth_year}</span>}
          </div>
          <div>
            <label htmlFor="p-height">Boy (cm)</label>
            <input id="p-height" type="number" value={form.height_cm}
              onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
              className={errors.height_cm ? 'invalid' : ''} placeholder="Örn: 175" />
            {errors.height_cm && <span className="field-error">{errors.height_cm}</span>}
          </div>
          <div>
            <label htmlFor="p-weight">Kilo (kg)</label>
            <input id="p-weight" type="number" step="0.1" value={form.weight_kg}
              onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
              className={errors.weight_kg ? 'invalid' : ''} placeholder="Örn: 70" />
            {errors.weight_kg && <span className="field-error">{errors.weight_kg}</span>}
          </div>
        </div>

        <label>Cinsiyet</label>
        <div className="segmented segmented-left">
          {[['male', 'Erkek'], ['female', 'Kadın']].map(([v, l]) => (
            <button key={v} type="button" className={form.gender === v ? 'on' : ''}
              onClick={() => setForm({ ...form, gender: v })}>
              {l}
            </button>
          ))}
        </div>

        <label>Aktivite seviyesi</label>
        <div className="choice-grid">
          {Object.entries(ACTIVITY_LEVELS).map(([key, v]) => {
            const [title, note] = v.label.split(' (')
            return (
              <button key={key} type="button" className={`choice ${form.activity_level === key ? 'active' : ''}`}
                onClick={() => setForm({ ...form, activity_level: key })}>
                <b>{title}</b>
                {note && <small>{note.replace(')', '')}</small>}
              </button>
            )
          })}
        </div>

        <button type="submit" className="btn-block" disabled={saving}>
          {saving ? 'Kaydediliyor...' : 'Kaydet'}
        </button>
      </form>

      <div className="card">
        <button type="button" className="collapse-head" onClick={() => setPwOpen((o) => !o)} aria-expanded={pwOpen}>
          <h2>Şifre değiştir</h2>
          <span className="chev">{pwOpen ? '⌃' : '⌄'}</span>
        </button>
        {pwOpen && (
          <form onSubmit={changePassword} noValidate>
            <div className="form-grid">
              <div>
                <label htmlFor="p-pw">Yeni şifre</label>
                <input id="p-pw" type="password" value={pw.password} autoComplete="new-password"
                  onChange={(e) => setPw({ ...pw, password: e.target.value })}
                  className={pwErrors.password ? 'invalid' : ''} placeholder="En az 8 karakter, 1 rakam" />
                {pwErrors.password && <span className="field-error">{pwErrors.password}</span>}
              </div>
              <div>
                <label htmlFor="p-pw2">Yeni şifre (tekrar)</label>
                <input id="p-pw2" type="password" value={pw.confirm} autoComplete="new-password"
                  onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                  className={pwErrors.confirm ? 'invalid' : ''} />
                {pwErrors.confirm && <span className="field-error">{pwErrors.confirm}</span>}
              </div>
            </div>
            <button type="submit" className="btn-block" disabled={pwSaving}>
              {pwSaving ? 'Değiştiriliyor...' : 'Şifreyi değiştir'}
            </button>
          </form>
        )}
      </div>

      <button type="button" className="btn-secondary btn-block" onClick={signOut}>Çıkış yap</button>
    </div>
  )
}
