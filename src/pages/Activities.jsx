import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { downloadCSV } from '../utils/exportCsv'

// Kalori tahmini için MET değerleri
const MET = {
  Koşu: 9.8,
  Yürüyüş: 3.5,
  Bisiklet: 7.5,
  Yüzme: 8,
  'Ağırlık / Fitness': 5,
  Yoga: 2.5,
  Futbol: 7,
  Diğer: 4,
}
const TYPES = Object.keys(MET)

const today = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD

const emptyForm = () => ({
  type: '',
  duration_min: '',
  calories_burned: '',
  activity_date: today(),
  notes: '',
})

export default function Activities() {
  const { user, profile } = useAuth()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(emptyForm())
  const [editingId, setEditingId] = useState(null)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState(null) // { type, text }
  const [submitting, setSubmitting] = useState(false)
  const [filter, setFilter] = useState('Hepsi')

  const load = async () => {
    const { data, error } = await supabase
      .from('activities')
      .select('*')
      .eq('user_id', user.id)
      .order('activity_date', { ascending: false })
      .order('id', { ascending: false })

    if (error) setMessage({ type: 'error', text: 'Aktiviteler yüklenemedi: ' + error.message })
    else setItems(data)
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const showMessage = (type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const validate = () => {
    const e = {}
    if (!form.type) e.type = 'Lütfen bir aktivite türü seçin.'
    const d = Number(form.duration_min)
    if (!form.duration_min) e.duration_min = 'Süre boş bırakılamaz.'
    else if (!Number.isInteger(d) || d <= 0) e.duration_min = 'Süre pozitif bir tam sayı olmalı.'
    else if (d > 600) e.duration_min = 'Süre en fazla 600 dakika olabilir.'
    if (form.calories_burned !== '') {
      const c = Number(form.calories_burned)
      if (!Number.isInteger(c) || c < 0) e.calories_burned = 'Kalori 0 veya daha büyük bir tam sayı olmalı.'
      else if (c > 5000) e.calories_burned = 'Kalori değeri gerçekçi görünmüyor (en fazla 5000).'
    }
    if (!form.activity_date) e.activity_date = 'Tarih seçin.'
    else if (form.activity_date > today()) e.activity_date = 'Gelecek bir tarih için aktivite kaydedilemez.'
    return e
  }

  const estimateCalories = () => {
    const weight = Number(profile?.weight_kg) || 70
    return Math.round(MET[form.type] * weight * (Number(form.duration_min) / 60))
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const payload = {
      type: form.type,
      duration_min: Number(form.duration_min),
      calories_burned: form.calories_burned === '' ? estimateCalories() : Number(form.calories_burned),
      activity_date: form.activity_date,
      notes: form.notes.trim() || null,
    }

    const { error } = editingId
      ? await supabase.from('activities').update(payload).eq('id', editingId)
      : await supabase.from('activities').insert({ ...payload, user_id: user.id })
    setSubmitting(false)

    if (error) {
      showMessage('error', 'İşlem başarısız: ' + error.message)
      return
    }
    showMessage('success', editingId ? 'Aktivite güncellendi.' : 'Aktivite eklendi.')
    cancelEdit()
    load()
  }

  const startEdit = (a) => {
    setEditingId(a.id)
    setErrors({})
    setForm({
      type: a.type,
      duration_min: String(a.duration_min),
      calories_burned: String(a.calories_burned),
      activity_date: a.activity_date,
      notes: a.notes || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setErrors({})
    setForm(emptyForm())
  }

  const handleDelete = async (a) => {
    if (!window.confirm(`"${a.type}" aktivitesini silmek istediğine emin misin?`)) return
    const { error } = await supabase.from('activities').delete().eq('id', a.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Aktivite silindi.')
      load()
    }
  }

  const visible = filter === 'Hepsi' ? items : items.filter((i) => i.type === filter)
  const totalMin = visible.reduce((s, i) => s + i.duration_min, 0)
  const totalCal = visible.reduce((s, i) => s + i.calories_burned, 0)
  const exportCsv = () => {
  if (visible.length === 0) {
    showMessage('error', 'Dışa aktarılacak kayıt yok.')
    return
  }
  downloadCSV(`aktiviteler-${today()}.csv`, visible, [
    { key: 'activity_date', label: 'Tarih' },
    { key: 'type', label: 'Tür' },
    { key: 'duration_min', label: 'Süre (dk)' },
    { key: 'calories_burned', label: 'Yakılan kalori' },
    { key: 'source', label: 'Kaynak' },
    { key: 'notes', label: 'Not' },
  ])
}

  return (
    <div>
      <h1>Aktivite Takibi</h1>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <form className="card" onSubmit={handleSubmit} noValidate>
        <h2>{editingId ? 'Aktiviteyi Düzenle' : 'Yeni Aktivite Ekle'}</h2>
        <div className="form-grid">
          <div>
            <label>Aktivite türü</label>
            <select name="type" value={form.type} onChange={change} className={errors.type ? 'invalid' : ''}>
              <option value="">Seçin...</option>
              {TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            {errors.type && <span className="field-error">{errors.type}</span>}
          </div>

          <div>
            <label>Süre (dakika)</label>
            <input name="duration_min" type="number" value={form.duration_min} onChange={change}
              className={errors.duration_min ? 'invalid' : ''} placeholder="Örn: 45" />
            {errors.duration_min && <span className="field-error">{errors.duration_min}</span>}
          </div>

          <div>
            <label>Yakılan kalori (opsiyonel)</label>
            <input name="calories_burned" type="number" value={form.calories_burned} onChange={change}
              className={errors.calories_burned ? 'invalid' : ''} placeholder="Boşsa otomatik hesaplanır" />
            {errors.calories_burned && <span className="field-error">{errors.calories_burned}</span>}
          </div>

          <div>
            <label>Tarih</label>
            <input name="activity_date" type="date" value={form.activity_date} onChange={change}
              max={today()} className={errors.activity_date ? 'invalid' : ''} />
            {errors.activity_date && <span className="field-error">{errors.activity_date}</span>}
          </div>
        </div>

        <label>Not (opsiyonel)</label>
        <textarea name="notes" rows="2" value={form.notes} onChange={change} placeholder="Nasıl geçti?" />

        <div className="btn-row">
          <button type="submit" className="btn-small" disabled={submitting}>
            {submitting ? 'Kaydediliyor...' : editingId ? 'Güncelle' : 'Ekle'}
          </button>
          {editingId && (
            <button type="button" className="btn-small btn-secondary" onClick={cancelEdit}>
              Vazgeç
            </button>
          )}
        </div>
      </form>

      <div className="card">
        <div className="list-header">
  <h2>Geçmiş Aktiviteler</h2>
  <div className="header-actions">
    <select value={filter} onChange={(e) => setFilter(e.target.value)} className="filter-select">
      <option>Hepsi</option>
      {TYPES.map((t) => (
        <option key={t}>{t}</option>
      ))}
    </select>
    <button type="button" className="btn-small btn-secondary" onClick={exportCsv}>
      📥 CSV indir
    </button>
  </div>
</div>

        <div className="stats">
          <div><b>{visible.length}</b><span>Antrenman</span></div>
          <div><b>{totalMin}</b><span>Toplam dk</span></div>
          <div><b>{totalCal}</b><span>Yakılan kcal</span></div>
        </div>

        {loading ? (
          <p>Yükleniyor...</p>
        ) : visible.length === 0 ? (
          <p className="empty">Henüz kayıtlı aktivite yok. Yukarıdan ilkini ekle!</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Tarih</th><th>Tür</th><th>Süre</th><th>Kalori</th><th>Not</th><th></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((a) => (
                  <tr key={a.id}>
                    <td>{a.activity_date}</td>
                    <td>{a.type}{a.source !== 'manual' && <span className="badge">⌚ {a.source}</span>}</td>
                    <td>{a.duration_min} dk</td>
                    <td>{a.calories_burned} kcal</td>
                    <td>{a.notes}</td>
                    <td className="actions">
                      <button className="btn-small btn-secondary" onClick={() => startEdit(a)}>Düzenle</button>
                      <button className="btn-small btn-danger" onClick={() => handleDelete(a)}>Sil</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}