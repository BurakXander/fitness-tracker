import { useEffect, useMemo, useState } from 'react'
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
const ICONS = {
  Koşu: '🏃',
  Yürüyüş: '🚶',
  Bisiklet: '🚴',
  Yüzme: '🏊',
  'Ağırlık / Fitness': '🏋️',
  Yoga: '🧘',
  Futbol: '⚽',
  Diğer: '✨',
}
const TYPES = Object.keys(MET)
const QUICK_MINUTES = [15, 30, 45, 60, 90]

const fmt = (d) => d.toLocaleDateString('en-CA')
const today = () => fmt(new Date()) // YYYY-MM-DD
const daysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return fmt(d)
}
const weekStart = () => daysAgo((new Date().getDay() + 6) % 7)

const dayTitle = (s) => {
  if (s === today()) return 'Bugün'
  if (s === daysAgo(1)) return 'Dün'
  return new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })
}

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
  const [sheetOpen, setSheetOpen] = useState(false)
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

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const change = (e) => set(e.target.name, e.target.value)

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

  const estimate = () => {
    if (!form.type || !Number(form.duration_min)) return null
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
      calories_burned: form.calories_burned === '' ? estimate() : Number(form.calories_burned),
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
    closeSheet()
    load()
  }

  const openAdd = () => {
    setEditingId(null)
    setErrors({})
    setForm(emptyForm())
    setSheetOpen(true)
  }

  const openEdit = (a) => {
    setEditingId(a.id)
    setErrors({})
    setForm({
      type: a.type,
      duration_min: String(a.duration_min),
      calories_burned: String(a.calories_burned),
      activity_date: a.activity_date,
      notes: a.notes || '',
    })
    setSheetOpen(true)
  }

  const closeSheet = () => {
    setSheetOpen(false)
    setEditingId(null)
    setErrors({})
  }

  const handleDelete = async () => {
    if (!window.confirm(`"${form.type}" aktivitesini silmek istediğine emin misin?`)) return
    const { error } = await supabase.from('activities').delete().eq('id', editingId)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Aktivite silindi.')
      closeSheet()
      load()
    }
  }

  const visible = filter === 'Hepsi' ? items : items.filter((i) => i.type === filter)

  // Bu haftanın özeti (filtreden bağımsız)
  const week = items.filter((i) => i.activity_date >= weekStart())
  const weekMin = week.reduce((s, i) => s + i.duration_min, 0)
  const weekCal = week.reduce((s, i) => s + i.calories_burned, 0)

  // Listeyi güne göre grupla
  const groups = useMemo(() => {
    const map = new Map()
    visible.forEach((a) => {
      if (!map.has(a.activity_date)) map.set(a.activity_date, [])
      map.get(a.activity_date).push(a)
    })
    return [...map.entries()]
  }, [visible])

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

  const est = estimate()

  return (
    <div className="activities-page">
      <div className="meals-head">
        <h1>Aktiviteler</h1>
        <div className="head-btns">
          <button className="icon-btn" aria-label="CSV indir" onClick={exportCsv}>⭳</button>
          <button className="btn-small" onClick={openAdd}>+ Aktivite</button>
        </div>
      </div>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="card week-summary">
        <small className="muted">Bu hafta</small>
        <div className="headline">
          <div><b>{week.length}</b><span>antrenman</span></div>
          <div><b>{weekMin}</b><span>dakika</span></div>
          <div><b>{weekCal}</b><span>kcal yakıldı</span></div>
        </div>
      </div>

      <div className="chip-scroll">
        {['Hepsi', ...TYPES].map((t) => (
          <button
            key={t}
            type="button"
            className={`chip ${filter === t ? 'active' : ''}`}
            onClick={() => setFilter(t)}
          >
            {t !== 'Hepsi' && `${ICONS[t]} `}{t}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="empty">Yükleniyor...</p>
      ) : visible.length === 0 ? (
        <div className="card">
          <p className="empty">
            {filter === 'Hepsi' ? 'Henüz kayıtlı aktivite yok.' : `${filter} kaydı yok.`}
          </p>
          <button type="button" className="btn-block" onClick={openAdd}>İlk aktiviteni ekle</button>
        </div>
      ) : (
        groups.map(([date, list]) => (
          <section key={date} className="day-group">
            <div className="day-group-head">
              <b>{dayTitle(date)}</b>
              <span className="muted">
                {list.reduce((s, a) => s + a.duration_min, 0)} dk · {list.reduce((s, a) => s + a.calories_burned, 0)} kcal
              </span>
            </div>
            {list.map((a) => (
              <button key={a.id} type="button" className="activity-card" onClick={() => openEdit(a)}>
                <span className="activity-icon">{ICONS[a.type] || '✨'}</span>
                <div className="activity-info">
                  <b>
                    {a.type}
                    {a.source && a.source !== 'manual' && <span className="badge">⌚ {a.source}</span>}
                  </b>
                  <span className="muted">{a.duration_min} dk{a.notes ? ` · ${a.notes}` : ''}</span>
                </div>
                <div className="activity-kcal">
                  <b>{a.calories_burned}</b>
                  <small>kcal</small>
                </div>
              </button>
            ))}
          </section>
        ))
      )}

      {sheetOpen && (
        <div className="sheet-backdrop" onClick={closeSheet}>
          <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit} noValidate>
            <div className="sheet-top">
              <button type="button" className="icon-btn pill-close" aria-label="Kapat" onClick={closeSheet}>✕</button>
              <b className="sheet-title">{editingId ? 'Aktiviteyi düzenle' : 'Yeni aktivite'}</b>
            </div>

            <div className="sheet-body">
              <label>Aktivite türü</label>
              <div className="type-grid">
                {TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`type-btn ${form.type === t ? 'active' : ''}`}
                    onClick={() => set('type', t)}
                  >
                    <span>{ICONS[t]}</span>
                    {t}
                  </button>
                ))}
              </div>
              {errors.type && <span className="field-error">{errors.type}</span>}

              <label htmlFor="a-dur">Süre (dakika)</label>
              <input id="a-dur" name="duration_min" type="number" inputMode="numeric" value={form.duration_min}
                onChange={change} className={errors.duration_min ? 'invalid' : ''} placeholder="Örn: 45" />
              <div className="chips">
                {QUICK_MINUTES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip ${Number(form.duration_min) === m ? 'active' : ''}`}
                    onClick={() => set('duration_min', String(m))}
                  >
                    {m} dk
                  </button>
                ))}
              </div>
              {errors.duration_min && <span className="field-error">{errors.duration_min}</span>}

              <div className="form-grid">
                <div>
                  <label htmlFor="a-cal">Yakılan kalori</label>
                  <input id="a-cal" name="calories_burned" type="number" inputMode="numeric" value={form.calories_burned}
                    onChange={change} className={errors.calories_burned ? 'invalid' : ''}
                    placeholder={est ? `Tahmini ${est}` : 'Boşsa otomatik hesaplanır'} />
                  {errors.calories_burned && <span className="field-error">{errors.calories_burned}</span>}
                </div>
                <div>
                  <label htmlFor="a-date">Tarih</label>
                  <input id="a-date" name="activity_date" type="date" value={form.activity_date} onChange={change}
                    max={today()} className={errors.activity_date ? 'invalid' : ''} />
                  {errors.activity_date && <span className="field-error">{errors.activity_date}</span>}
                </div>
              </div>

              <label htmlFor="a-notes">Not (opsiyonel)</label>
              <textarea id="a-notes" name="notes" rows="2" value={form.notes} onChange={change} placeholder="Nasıl geçti?" />
            </div>

            <div className="sheet-footer btn-row">
              {editingId && (
                <button type="button" className="btn-danger" onClick={handleDelete}>Sil</button>
              )}
              <button type="submit" className="btn-block" disabled={submitting}>
                {submitting ? 'Kaydediliyor...' : editingId ? 'Güncelle' : 'Ekle'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
