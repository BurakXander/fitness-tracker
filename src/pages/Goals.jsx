import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { suggestGoalProgress } from '../utils/workoutAnalytics'

// Hedef türleri, birimleri ve simgeleri
const GOAL_TYPES = {
  'Kilo verme': { unit: 'kg', icon: '⚖️' },
  'Haftalık antrenman': { unit: 'antrenman', icon: '🏋️' },
  'Toplam kalori yakma': { unit: 'kcal', icon: '🔥' },
  'Adım / mesafe': { unit: 'km', icon: '👟' },
  Özel: { unit: 'birim', icon: '⭐' },
}
const FILTERS = ['Hepsi', 'Aktif', 'Tamamlandı', 'Süresi doldu']

const today = () => new Date().toLocaleDateString('en-CA')
const niceDate = (s) =>
  new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

const emptyForm = () => ({
  title: '',
  goal_type: '',
  target_value: '',
  current_value: '0',
  deadline: '',
})

// Hedef ekleme, düzenleme, silme ve ilerleme takibi
export default function Goals() {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [activities, setActivities] = useState(null)
  const [weightLogs, setWeightLogs] = useState(null)
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(emptyForm())
  const [editingId, setEditingId] = useState(null)
  const [originalDeadline, setOriginalDeadline] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [filter, setFilter] = useState('Hepsi')
  const [progressFor, setProgressFor] = useState(null) // ilerlemesi güncellenen hedef id
  const [progressValue, setProgressValue] = useState('')

  const load = useCallback(() => {
    // Aktiviteler ve tartılar, ilerlemeyi otomatik önermek için gerekir
    return Promise.all([
      supabase.from('goals').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('activities').select('activity_date, calories_burned, details').eq('user_id', user.id),
      supabase.from('weight_logs').select('weight_kg, logged_at').eq('user_id', user.id).order('logged_at', { ascending: true }),
    ]).then(([g, a, w]) => {
      if (!g.error) setItems(g.data)
      setActivities(a.error ? null : a.data)
      setWeightLogs(w.error ? null : w.data)
      const failures = [
        g.error && `Hedefler yüklenemedi: ${g.error.message}`,
        a.error && `Aktiviteler yüklenemedi; aktivite önerileri kullanılamıyor: ${a.error.message}`,
        w.error && `Kilo kayıtları yüklenemedi; kilo önerileri kullanılamıyor: ${w.error.message}`,
      ].filter(Boolean)
      if (failures.length) setMessage({ type: 'error', text: failures.join(' ') })
      setLoading(false)
    })
  }, [user.id])

  useEffect(() => {
    load()
  }, [load])

  const showMessage = (type, text) => {
    const next = { type, text }
    setMessage(next)
    setTimeout(() => setMessage((current) => current === next ? null : current), 4000)
  }

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const change = (e) => set(e.target.name, e.target.value)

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
    // Süresi dolmuş hedef düzenlenirken eski tarihi aynen kalabilir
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

    // Aynı form hem ekleme hem düzenleme için kullanılır
    const { error } = editingId
      ? await supabase.from('goals').update(payload).eq('id', editingId)
      : await supabase.from('goals').insert({ ...payload, user_id: user.id })
    setSubmitting(false)

    if (error) {
      showMessage('error', 'İşlem başarısız: ' + error.message)
      return
    }
    showMessage('success', editingId ? 'Hedef güncellendi.' : 'Hedef eklendi.')
    closeSheet()
    load()
  }

  const openAdd = () => {
    setEditingId(null)
    setOriginalDeadline(null)
    setErrors({})
    setForm(emptyForm())
    setSheetOpen(true)
  }

  const openEdit = (g) => {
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
    setSheetOpen(true)
  }

  const closeSheet = () => {
    setSheetOpen(false)
    setEditingId(null)
    setOriginalDeadline(null)
    setErrors({})
  }

  const handleDelete = async () => {
    if (!window.confirm(`"${form.title}" hedefini silmek istediğine emin misin?`)) return
    const { error } = await supabase.from('goals').delete().eq('id', editingId)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Hedef silindi.')
      closeSheet()
      load()
    }
  }

  const startProgress = (g) => {
    setProgressFor(g.id)
    setProgressValue(String(g.current_value))
  }

  // Elle girilen ilerleme. Hedef değere ulaşınca durum 'completed' olur.
  const saveProgress = async (g) => {
    const value = Number(progressValue)
    if (progressValue === '' || value < 0) {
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
    setProgressFor(null)
    load()
  }

  // Kayıtlardan hesaplanan ilerlemeyi tek tıkla uygular
  const applySuggested = async (g, suggestedValue) => {
    const done = suggestedValue >= Number(g.target_value)
    const { error } = await supabase
      .from('goals')
      .update({ current_value: suggestedValue, status: done ? 'completed' : 'active' })
      .eq('id', g.id)
    if (error) {
      showMessage('error', 'Güncellenemedi: ' + error.message)
      return
    }
    showMessage('success', done ? '🎉 Tebrikler, hedefe ulaştın!' : 'İlerleme kayıtlardan güncellendi.')
    load()
  }

  const isOverdue = (g) => g.status === 'active' && g.deadline && g.deadline < today()
  const daysLeft = (g) => {
    if (!g.deadline) return null
    return Math.ceil((new Date(g.deadline + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 86400000)
  }
  const unit = (type) => GOAL_TYPES[type]?.unit || ''

  const counts = {
    active: items.filter((g) => g.status === 'active' && !isOverdue(g)).length,
    done: items.filter((g) => g.status === 'completed').length,
    overdue: items.filter(isOverdue).length,
  }

  const visible = items.filter((g) => {
    if (filter === 'Hepsi') return true
    if (filter === 'Süresi doldu') return isOverdue(g)
    if (filter === 'Aktif') return g.status === 'active' && !isOverdue(g)
    return g.status === 'completed'
  })

  return (
    <div className="goals-page">
      <div className="meals-head">
        <h1>Hedefler</h1>
        <button className="btn-small" onClick={openAdd}>+ Hedef</button>
      </div>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      {counts.overdue > 0 && (
        <div className="alert alert-warning">
          ⚠️ {counts.overdue} hedefinin süresi doldu. Tarihi uzatabilir ya da hedefi silebilirsin.
        </div>
      )}

      <div className="card week-summary">
        <div className="headline">
          <div><b>{counts.active}</b><span>aktif</span></div>
          <div><b>{counts.done}</b><span>tamamlandı</span></div>
          <div><b className={counts.overdue ? 'text-danger' : ''}>{counts.overdue}</b><span>süresi doldu</span></div>
        </div>
      </div>

      <div className="chip-scroll">
        {FILTERS.map((f) => (
          <button key={f} type="button" className={`chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="empty">Yükleniyor...</p>
      ) : visible.length === 0 ? (
        <div className="card">
          <p className="empty">{filter === 'Hepsi' ? 'Henüz hedef yok.' : 'Bu filtrede hedef yok.'}</p>
          {filter === 'Hepsi' && <button type="button" className="btn-block" onClick={openAdd}>İlk hedefini belirle</button>}
        </div>
      ) : (
        <div className="goal-list">
          {visible.map((g) => {
            // Yüzde 0-100 arasında tutulur, halka taşmaz
            const pct = Number(g.target_value) > 0
              ? Math.max(0, Math.min(100, Math.round((Number(g.current_value) / Number(g.target_value)) * 100)))
              : 0
            const left = daysLeft(g)
            const overdue = isOverdue(g)
            const done = g.status === 'completed'
            const color = done ? 'var(--c-carbs)' : overdue ? 'var(--danger)' : 'var(--c-kcal)'
            return (
              <div className="goal-item" key={g.id}>
                <button type="button" className="goal-main" onClick={() => openEdit(g)}>
                  <div className="goal-ring" style={{ '--p': pct, '--c': color }}>
                    <span>{GOAL_TYPES[g.goal_type]?.icon || '⭐'}</span>
                  </div>
                  <div className="goal-info">
                    <b>{g.title}</b>
                    <span className="muted">
                      {g.current_value} / {g.target_value} {unit(g.goal_type)} · %{pct}
                    </span>
                    <span className={`goal-status ${done ? 'ok' : overdue ? 'bad' : ''}`}>
                      {done
                        ? '✓ Tamamlandı'
                        : overdue
                          ? `Süresi doldu · ${niceDate(g.deadline)}`
                          : left === null
                            ? 'Bitiş tarihi yok'
                            : left === 0
                              ? 'Bugün son gün'
                              : `${left} gün kaldı`}
                    </span>
                  </div>
                  <span className="chev">›</span>
                </button>

                {g.status === 'active' && (
                  progressFor === g.id ? (
                    <div className="progress-update">
                      <input type="number" step="any" autoFocus value={progressValue}
                        onChange={(e) => setProgressValue(e.target.value)} aria-label="Yeni değer" />
                      <button type="button" className="btn-small" onClick={() => saveProgress(g)}>Kaydet</button>
                      <button type="button" className="btn-small btn-secondary" onClick={() => setProgressFor(null)}>Vazgeç</button>
                    </div>
                  ) : (() => {
                    const sourceAvailable = g.goal_type === 'Kilo verme'
                      ? weightLogs !== null
                      : activities !== null
                    const suggestion = sourceAvailable
                      ? suggestGoalProgress(g, { activities: activities || [], weightLogs: weightLogs || [] })
                      : null
                    const canSync = suggestion && suggestion.value !== Number(g.current_value)
                    return (
                      <div className="goal-actions-row">
                        <button type="button" className="goal-progress-btn" onClick={() => startProgress(g)}>
                          + İlerleme gir
                        </button>
                        {canSync && (
                          <button
                            type="button"
                            className="goal-progress-btn goal-auto-btn"
                            title={suggestion.reason}
                            onClick={() => applySuggested(g, suggestion.value)}
                          >
                            ⚡ Otomatik ({suggestion.value} {unit(g.goal_type)})
                          </button>
                        )}
                      </div>
                    )
                  })()
                )}
              </div>
            )
          })}
        </div>
      )}

      {sheetOpen && (
        <div className="sheet-backdrop" onClick={closeSheet}>
          <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit} noValidate>
            <div className="sheet-top">
              <button type="button" className="icon-btn pill-close" aria-label="Kapat" onClick={closeSheet}>✕</button>
              <b className="sheet-title">{editingId ? 'Hedefi düzenle' : 'Yeni hedef'}</b>
            </div>

            <div className="sheet-body">
              <label>Hedef türü</label>
              <div className="type-grid type-grid-5">
                {Object.entries(GOAL_TYPES).map(([t, info]) => (
                  <button key={t} type="button" className={`type-btn ${form.goal_type === t ? 'active' : ''}`}
                    onClick={() => set('goal_type', t)}>
                    <span>{info.icon}</span>
                    {t}
                  </button>
                ))}
              </div>
              {errors.goal_type && <span className="field-error">{errors.goal_type}</span>}

              <label htmlFor="g-title">Hedef başlığı</label>
              <input id="g-title" name="title" value={form.title} onChange={change}
                className={errors.title ? 'invalid' : ''} placeholder="Örn: Yaz öncesi 5 kg ver" />
              {errors.title && <span className="field-error">{errors.title}</span>}

              <div className="form-grid">
                <div>
                  <label htmlFor="g-target">Hedef değer {form.goal_type && `(${unit(form.goal_type)})`}</label>
                  <input id="g-target" name="target_value" type="number" step="any" value={form.target_value}
                    onChange={change} className={errors.target_value ? 'invalid' : ''} placeholder="Örn: 5" />
                  {errors.target_value && <span className="field-error">{errors.target_value}</span>}
                </div>
                <div>
                  <label htmlFor="g-current">Şu ana kadar ulaşılan</label>
                  <input id="g-current" name="current_value" type="number" step="any" value={form.current_value}
                    onChange={change} className={errors.current_value ? 'invalid' : ''} />
                  {errors.current_value && <span className="field-error">{errors.current_value}</span>}
                </div>
              </div>

              <label htmlFor="g-deadline">Bitiş tarihi</label>
              <input id="g-deadline" name="deadline" type="date" value={form.deadline} onChange={change}
                min={editingId ? undefined : today()} className={errors.deadline ? 'invalid' : ''} />
              {errors.deadline && <span className="field-error">{errors.deadline}</span>}
            </div>

            <div className="sheet-footer btn-row">
              {editingId && <button type="button" className="btn-danger" onClick={handleDelete}>Sil</button>}
              <button type="submit" className="btn-block" disabled={submitting}>
                {submitting ? 'Kaydediliyor...' : editingId ? 'Güncelle' : 'Hedef ekle'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
