import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

const GOAL_TYPES = {
  'Kilo verme': 'kg',
  'Haftalık antrenman': 'antrenman',
  'Toplam kalori yakma': 'kcal',
  'Adım / mesafe': 'km',
  Özel: 'birim',
}

const today = () => new Date().toLocaleDateString('en-CA')

const emptyForm = () => ({
  title: '',
  goal_type: '',
  target_value: '',
  current_value: '0',
  deadline: '',
})

export default function Goals() {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(emptyForm())
  const [editingId, setEditingId] = useState(null)
  const [originalDeadline, setOriginalDeadline] = useState(null)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [filter, setFilter] = useState('Hepsi')
  const [progressInputs, setProgressInputs] = useState({})

  const load = async () => {
    const { data, error } = await supabase
      .from('goals')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
    if (error) setMessage({ type: 'error', text: 'Hedefler yüklenemedi: ' + error.message })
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
    if (form.title.trim().length < 3) e.title = 'Hedef başlığı en az 3 karakter olmalı.'
    if (!form.goal_type) e.goal_type = 'Lütfen bir hedef türü seçin.'
    const t = Number(form.target_value)
    if (form.target_value === '') e.target_value = 'Hedef değeri boş bırakılamaz.'
    else if (!(t > 0)) e.target_value = 'Hedef değeri 0’dan büyük olmalı.'
    const c = Number(form.current_value)
    if (form.current_value === '' || c < 0) e.current_value = 'Mevcut değer 0 veya daha büyük olmalı.'
    if (!form.deadline) e.deadline = 'Bitiş tarihi seçin.'
    else if (form.deadline < today() && form.deadline !== originalDeadline)
      e.deadline = 'Bitiş tarihi geçmişte olamaz.'
    return e
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    const target = Number(form.target_value)
    const current = Number(form.current_value)
    setSubmitting(true)
    const payload = {
      title: form.title.trim(),
      goal_type: form.goal_type,
      target_value: target,
      current_value: current,
      deadline: form.deadline,
      status: current >= target ? 'completed' : 'active',
    }

    const { error } = editingId
      ? await supabase.from('goals').update(payload).eq('id', editingId)
      : await supabase.from('goals').insert({ ...payload, user_id: user.id })
    setSubmitting(false)

    if (error) {
      showMessage('error', 'İşlem başarısız: ' + error.message)
      return
    }
    showMessage('success', editingId ? 'Hedef güncellendi.' : 'Hedef eklendi.')
    cancelEdit()
    load()
  }

  const startEdit = (g) => {
    setEditingId(g.id)
    setOriginalDeadline(g.deadline)
    setErrors({})
    setForm({
      title: g.title,
      goal_type: g.goal_type,
      target_value: String(g.target_value),
      current_value: String(g.current_value),
      deadline: g.deadline || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setOriginalDeadline(null)
    setErrors({})
    setForm(emptyForm())
  }

  const handleDelete = async (g) => {
    if (!window.confirm(`"${g.title}" hedefini silmek istediğine emin misin?`)) return
    const { error } = await supabase.from('goals').delete().eq('id', g.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Hedef silindi.')
      load()
    }
  }

  const updateProgress = async (g) => {
    const raw = progressInputs[g.id]
    const value = Number(raw)
    if (raw === undefined || raw === '' || value < 0) {
      showMessage('error', 'Geçerli bir ilerleme değeri girin (0 veya daha büyük).')
      return
    }
    const done = value >= Number(g.target_value)
    const { error } = await supabase
      .from('goals')
      .update({ current_value: value, status: done ? 'completed' : 'active' })
      .eq('id', g.id)
    if (error) {
      showMessage('error', 'Güncellenemedi: ' + error.message)
      return
    }
    showMessage('success', done ? '🎉 Tebrikler, hedefe ulaştın!' : 'İlerleme güncellendi.')
    setProgressInputs({ ...progressInputs, [g.id]: '' })
    load()
  }

  const isOverdue = (g) => g.status === 'active' && g.deadline && g.deadline < today()
  const daysLeft = (g) => Math.ceil((new Date(g.deadline) - new Date(today())) / 86400000)

  const visible = items.filter((g) => {
    if (filter === 'Hepsi') return true
    if (filter === 'Süresi doldu') return isOverdue(g)
    if (filter === 'Aktif') return g.status === 'active' && !isOverdue(g)
    return g.status === 'completed'
  })

  const unit = (g) => GOAL_TYPES[g.goal_type] || ''

  return (
    <div>
      <h1>Hedefler</h1>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <form className="card" onSubmit={handleSubmit} noValidate>
        <h2>{editingId ? 'Hedefi Düzenle' : 'Yeni Hedef Belirle'}</h2>
        <div className="form-grid">
          <div>
            <label>Hedef başlığı</label>
            <input name="title" value={form.title} onChange={change}
              className={errors.title ? 'invalid' : ''} placeholder="Örn: Yaz öncesi 5 kg ver" />
            {errors.title && <span className="field-error">{errors.title}</span>}
          </div>
          <div>
            <label>Hedef türü</label>
            <select name="goal_type" value={form.goal_type} onChange={change}
              className={errors.goal_type ? 'invalid' : ''}>
              <option value="">Seçin...</option>
              {Object.keys(GOAL_TYPES).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {errors.goal_type && <span className="field-error">{errors.goal_type}</span>}
          </div>
          <div>
            <label>Hedef değer {form.goal_type && `(${GOAL_TYPES[form.goal_type]})`}</label>
            <input name="target_value" type="number" step="any" value={form.target_value}
              onChange={change} className={errors.target_value ? 'invalid' : ''} placeholder="Örn: 5" />
            {errors.target_value && <span className="field-error">{errors.target_value}</span>}
          </div>
          <div>
            <label>Şu ana kadar ulaşılan</label>
            <input name="current_value" type="number" step="any" value={form.current_value}
              onChange={change} className={errors.current_value ? 'invalid' : ''} />
            {errors.current_value && <span className="field-error">{errors.current_value}</span>}
          </div>
          <div>
            <label>Bitiş tarihi</label>
            <input name="deadline" type="date" value={form.deadline} onChange={change}
              min={editingId ? undefined : today()} className={errors.deadline ? 'invalid' : ''} />
            {errors.deadline && <span className="field-error">{errors.deadline}</span>}
          </div>
        </div>

        <div className="btn-row">
          <button type="submit" className="btn-small" disabled={submitting}>
            {submitting ? 'Kaydediliyor...' : editingId ? 'Güncelle' : 'Hedef Ekle'}
          </button>
          {editingId && (
            <button type="button" className="btn-small btn-secondary" onClick={cancelEdit}>
              Vazgeç
            </button>
          )}
        </div>
      </form>

      <div className="list-header">
        <h2>Hedeflerim</h2>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="filter-select">
          {['Hepsi', 'Aktif', 'Tamamlandı', 'Süresi doldu'].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <p>Yükleniyor...</p>
      ) : visible.length === 0 ? (
        <div className="card"><p className="empty">Bu filtrede hedef yok.</p></div>
      ) : (
        <div className="goal-grid">
          {visible.map((g) => {
            const pct = Math.min(100, Math.round((g.current_value / g.target_value) * 100))
            const overdue = isOverdue(g)
            return (
              <div className="card goal-card" key={g.id}>
                <div className="goal-top">
                  <h3>{g.title}</h3>
                  {g.status === 'completed' ? (
                    <span className="badge badge-green">✓ Tamamlandı</span>
                  ) : overdue ? (
                    <span className="badge badge-red">Süresi doldu</span>
                  ) : (
                    <span className="badge">{daysLeft(g)} gün kaldı</span>
                  )}
                </div>
                <small className="muted">{g.goal_type} • Bitiş: {g.deadline}</small>

                <div className="progress">
                  <div className={`progress-bar ${overdue ? 'bar-red' : ''}`} style={{ width: `${pct}%` }} />
                </div>
                <div className="progress-text">
                  {g.current_value} / {g.target_value} {unit(g)} (%{pct})
                </div>

                {g.status === 'active' && (
                  <div className="progress-update">
                    <input type="number" step="any" placeholder="Yeni değer"
                      value={progressInputs[g.id] ?? ''}
                      onChange={(e) => setProgressInputs({ ...progressInputs, [g.id]: e.target.value })} />
                    <button type="button" className="btn-small" onClick={() => updateProgress(g)}>
                      İlerlemeyi Güncelle
                    </button>
                  </div>
                )}

                <div className="btn-row">
                  <button className="btn-small btn-secondary" onClick={() => startEdit(g)}>Düzenle</button>
                  <button className="btn-small btn-danger" onClick={() => handleDelete(g)}>Sil</button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}