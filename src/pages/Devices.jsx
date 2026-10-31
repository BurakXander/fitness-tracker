import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

const DEVICE_TYPES = ['Fitbit', 'Apple Watch', 'Garmin', 'Samsung Galaxy Watch']
const MAX_DEVICES = 3

// Simülasyon için olası aktiviteler (MET değerleri)
const SIM_ACTIVITIES = [
  { type: 'Yürüyüş', met: 3.5, min: 20, max: 60 },
  { type: 'Koşu', met: 9.8, min: 15, max: 45 },
  { type: 'Bisiklet', met: 7.5, min: 20, max: 70 },
  { type: 'Yüzme', met: 8, min: 20, max: 50 },
]

const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a
const today = () => new Date().toLocaleDateString('en-CA')

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }) : 'Henüz senkronize edilmedi'

export default function Devices() {
  const { user, profile } = useAuth()
  const [devices, setDevices] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ device_type: '', name: '' })
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [syncingId, setSyncingId] = useState(null)

  const load = async () => {
    const { data, error } = await supabase
      .from('devices')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
    if (error) setMessage({ type: 'error', text: 'Cihazlar yüklenemedi: ' + error.message })
    else setDevices(data)
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const showMessage = (type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4500)
  }

  const validate = () => {
    const e = {}
    if (!form.device_type) e.device_type = 'Lütfen bir cihaz türü seçin.'
    if (form.name.trim() && form.name.trim().length < 2) e.name = 'Cihaz adı en az 2 karakter olmalı.'
    if (devices.length >= MAX_DEVICES)
      e.device_type = `En fazla ${MAX_DEVICES} cihaz bağlayabilirsin. Önce birini sil.`
    else if (devices.some((d) => d.device_type === form.device_type))
      e.device_type = `${form.device_type} zaten bağlı.`
    return e
  }

  const handleAdd = async (ev) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const { error } = await supabase.from('devices').insert({
      user_id: user.id,
      device_type: form.device_type,
      name: form.name.trim() || form.device_type,
      connected: true,
    })
    setSubmitting(false)
    if (error) {
      showMessage('error', 'Cihaz eklenemedi: ' + error.message)
      return
    }
    showMessage('success', `${form.device_type} bağlandı.`)
    setForm({ device_type: '', name: '' })
    load()
  }

  const toggleConnection = async (d) => {
    const { error } = await supabase.from('devices').update({ connected: !d.connected }).eq('id', d.id)
    if (error) showMessage('error', 'Güncellenemedi: ' + error.message)
    else {
      showMessage('success', d.connected ? `${d.name} bağlantısı kesildi.` : `${d.name} tekrar bağlandı.`)
      load()
    }
  }

  const handleDelete = async (d) => {
    if (!window.confirm(`"${d.name}" cihazını kaldırmak istediğine emin misin? Daha önce aktarılan aktiviteler silinmez.`)) return
    const { error } = await supabase.from('devices').delete().eq('id', d.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Cihaz kaldırıldı.')
      load()
    }
  }

  const handleSync = async (d) => {
    if (!d.connected) {
      showMessage('error', 'Cihaz bağlı değil. Önce bağlantıyı aç.')
      return
    }
    setSyncingId(d.id)
    // Gerçek bir API çağrısını taklit etmek için kısa bekleme
    await new Promise((r) => setTimeout(r, 1500))

    const weight = Number(profile?.weight_kg) || 70
    const count = rand(1, 3)
    const rows = Array.from({ length: count }, () => {
      const a = SIM_ACTIVITIES[rand(0, SIM_ACTIVITIES.length - 1)]
      const duration = rand(a.min, a.max)
      return {
        user_id: user.id,
        type: a.type,
        duration_min: duration,
        calories_burned: Math.round(a.met * weight * (duration / 60)),
        activity_date: today(),
        notes: `${d.name} üzerinden otomatik aktarıldı`,
        source: d.device_type,
      }
    })

    const { error } = await supabase.from('activities').insert(rows)
    if (error) {
      setSyncingId(null)
      showMessage('error', 'Senkronizasyon başarısız: ' + error.message)
      return
    }
    await supabase.from('devices').update({ last_sync: new Date().toISOString() }).eq('id', d.id)
    setSyncingId(null)
    showMessage('success', `Senkronizasyon tamam: ${count} yeni aktivite aktarıldı. Aktiviteler sayfasından görebilirsin.`)
    load()
  }

  return (
    <div>
      <h1>Cihazlar</h1>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <form className="card" onSubmit={handleAdd} noValidate>
        <h2>Yeni Cihaz Bağla</h2>
        <div className="form-grid">
          <div>
            <label>Cihaz türü</label>
            <select value={form.device_type}
              onChange={(e) => setForm({ ...form, device_type: e.target.value })}
              className={errors.device_type ? 'invalid' : ''}>
              <option value="">Seçin...</option>
              {DEVICE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {errors.device_type && <span className="field-error">{errors.device_type}</span>}
          </div>
          <div>
            <label>Cihaz adı (opsiyonel)</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={errors.name ? 'invalid' : ''} placeholder="Örn: Kol saatim" />
            {errors.name && <span className="field-error">{errors.name}</span>}
          </div>
        </div>
        <div className="btn-row">
          <button type="submit" className="btn-small" disabled={submitting}>
            {submitting ? 'Bağlanıyor...' : 'Cihazı Bağla'}
          </button>
        </div>
        <small className="muted" style={{ marginTop: 12 }}>
          Not: Bu sürümde cihaz verileri simüle edilir. Gerçek entegrasyonda aynı akış cihaz API’sinden veri çekerek çalışır.
        </small>
      </form>

      <h2>Bağlı Cihazlarım</h2>
      {loading ? (
        <p>Yükleniyor...</p>
      ) : devices.length === 0 ? (
        <div className="card"><p className="empty">Henüz bağlı cihaz yok. Yukarıdan bir cihaz bağla.</p></div>
      ) : (
        <div className="goal-grid">
          {devices.map((d) => (
            <div className="card goal-card" key={d.id}>
              <div className="goal-top">
                <h3>⌚ {d.name}</h3>
                <span className={`badge ${d.connected ? 'badge-green' : 'badge-red'}`}>
                  {d.connected ? 'Bağlı' : 'Bağlantı kesik'}
                </span>
              </div>
              <small className="muted">{d.device_type}</small>
              <small className="muted">Son senkronizasyon: {fmtDate(d.last_sync)}</small>

              <div className="btn-row">
                <button className="btn-small" onClick={() => handleSync(d)} disabled={syncingId === d.id}>
                  {syncingId === d.id ? 'Senkronize ediliyor...' : 'Senkronize Et'}
                </button>
                <button className="btn-small btn-secondary" onClick={() => toggleConnection(d)}>
                  {d.connected ? 'Bağlantıyı Kes' : 'Bağlan'}
                </button>
                <button className="btn-small btn-danger" onClick={() => handleDelete(d)}>Kaldır</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}