import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { downloadCSV } from '../utils/exportCsv'
import {
  ACTIVITY_TYPES, INTENSITIES, EXERCISES, REST_OPTIONS, estimateActivity, describeDetails,
} from '../utils/activityCalc'
import { WORKOUT_TEMPLATES } from '../utils/workoutAnalytics'
import LiveWorkoutSheet from '../components/LiveWorkoutSheet'

const TYPES = Object.keys(ACTIVITY_TYPES)
const ICONS = Object.fromEntries(TYPES.map((t) => [t, ACTIVITY_TYPES[t].icon]))
const QUICK_MINUTES = [15, 30, 45, 60, 90]
const SPEED_CHIPS = { Yürüyüş: [4, 5, 6], Koşu: [8, 10, 12] }
const INCLINE_CHIPS = [0, 2, 5, 8, 12]
const newExercise = () => ({ name: 'Squat', sets: '3', reps: '8', kg: '' })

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
  activity_date: today(),
  notes: '',
  speed: '',
  incline: '0',
  intensity: '',
  exercises: [newExercise()],
  rest: '90',
})

// Türe göre varsayılan alanlar
const defaultsFor = (type) => ({
  speed: type === 'Koşu' ? '10' : type === 'Yürüyüş' ? '5' : '',
  incline: '0',
  intensity: INTENSITIES[type]?.[0]?.key || '',
})

// Aktivite ekleme, düzenleme, silme, filtreleme ve CSV indirme
export default function Activities() {
  const { user, profile } = useAuth()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(emptyForm())
  const [editingId, setEditingId] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [liveOpen, setLiveOpen] = useState(false)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState(null) // { type, text }
  const [submitting, setSubmitting] = useState(false)
  const [filter, setFilter] = useState('Hepsi')

  const load = useCallback(() => {
    return supabase
      .from('activities')
      .select('*')
      .eq('user_id', user.id)
      .order('activity_date', { ascending: false })
      .order('id', { ascending: false })
      .then(({ data, error }) => {
        if (error) setMessage({ type: 'error', text: 'Aktiviteler yüklenemedi: ' + error.message })
        else setItems(data)
        setLoading(false)
      })
  }, [user.id])

  useEffect(() => {
    load()
  }, [load])

  const showMessage = (type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const change = (e) => set(e.target.name, e.target.value)

  const mode = ACTIVITY_TYPES[form.type]?.mode
  const est = estimateActivity(form, profile?.weight_kg)
  const isDevice = Boolean(editingId && form.source && form.source !== 'manual')
  const lastStrength = useMemo(
    () => items.find((i) => i.details?.exercises?.length > 0) || null,
    [items]
  )

  const applyTemplate = (exercises, rest = '90') => {
    setForm((f) => ({
      ...f,
      rest: String(rest),
      exercises: exercises.map((x) => ({
        name: x.name,
        sets: String(x.sets),
        reps: String(x.reps),
        kg: x.kg == null ? '' : String(x.kg),
      })),
    }))
    setErrors((e) => ({ ...e, exercises: undefined }))
  }

  const validate = () => {
    const e = {}
    if (!form.type) e.type = 'Lütfen bir aktivite türü seçin.'

    if (mode === 'strength') {
      const valid = form.exercises.filter((x) => Number(x.sets) > 0 && Number(x.reps) > 0)
      if (valid.length === 0) e.exercises = 'En az bir hareket için set ve tekrar gir.'
      form.exercises.forEach((x) => {
        const sets = Number(x.sets)
        const reps = Number(x.reps)
        if (x.sets !== '' && (!Number.isInteger(sets) || sets < 1 || sets > 20)) e.exercises = 'Set sayısı 1 ile 20 arasında olmalı.'
        if (x.reps !== '' && (!Number.isInteger(reps) || reps < 1 || reps > 100)) e.exercises = 'Tekrar sayısı 1 ile 100 arasında olmalı.'
        if (x.kg !== '' && !(Number(x.kg) >= 0 && Number(x.kg) <= 500)) e.exercises = 'Ağırlık 0 ile 500 kg arasında olmalı.'
      })
    } else if (mode) {
      const d = Number(form.duration_min)
      if (!form.duration_min) e.duration_min = 'Süre boş bırakılamaz.'
      else if (!Number.isInteger(d) || d <= 0) e.duration_min = 'Süre pozitif bir tam sayı olmalı.'
      else if (d > 600) e.duration_min = 'Süre en fazla 600 dakika olabilir.'
    }

    if (mode === 'treadmill') {
      const sp = Number(form.speed)
      const [min, max] = form.type === 'Koşu' ? [6, 25] : [2, 8]
      if (!(sp >= min && sp <= max)) e.speed = `Hız ${min} ile ${max} km/s arasında olmalı.`
      const inc = Number(form.incline)
      if (!(inc >= 0 && inc <= 15)) e.incline = 'Eğim %0 ile %15 arasında olmalı.'
    }
    if (mode === 'intensity' && !form.intensity) e.intensity = 'Bir yoğunluk seçin.'

    if (!form.activity_date) e.activity_date = 'Tarih seçin.'
    else if (form.activity_date > today()) e.activity_date = 'Gelecek bir tarih için aktivite kaydedilemez.'
    return e
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    if (isDevice) return
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    let details
    if (mode === 'strength') {
      details = {
        rest: Number(form.rest),
        exercises: form.exercises
          .filter((x) => Number(x.sets) > 0 && Number(x.reps) > 0)
          .map((x) => ({ name: x.name, sets: Number(x.sets), reps: Number(x.reps), kg: x.kg === '' ? null : Number(x.kg) })),
        volume: est.volume,
      }
    } else if (mode === 'treadmill') {
      details = { speed: Number(form.speed), incline: Number(form.incline), distance: est.distance }
    } else {
      details = { intensity: form.intensity }
    }

    // Kalori ve (ağırlıkta) süre her zaman hesaplanır, kullanıcı elle girmez
    const payload = {
      type: form.type,
      duration_min: est.minutes,
      calories_burned: est.kcal,
      activity_date: form.activity_date,
      notes: form.notes.trim() || null,
      details,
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
    const d = a.details || {}
    setForm({
      ...emptyForm(),
      ...defaultsFor(a.type),
      type: a.type,
      duration_min: String(a.duration_min),
      activity_date: a.activity_date,
      notes: a.notes || '',
      source: a.source,
      import_format: d.import_format || null,
      elevation_gain_m: d.elevation_gain_m || null,
      avg_hr: d.avg_hr || null,
      calories_burned: a.calories_burned,
      ...(d.speed ? { speed: String(d.speed), incline: String(d.incline ?? 0) } : {}),
      ...(d.intensity ? { intensity: d.intensity } : {}),
      ...(d.exercises?.length
        ? {
            exercises: d.exercises.map((x) => ({
              name: x.name, sets: String(x.sets), reps: String(x.reps), kg: x.kg == null ? '' : String(x.kg),
            })),
            rest: String(d.rest || 90),
          }
        : {}),
    })
    setSheetOpen(true)
  }

  const chooseType = (t) => setForm((f) => ({ ...f, type: t, ...defaultsFor(t) }))

  const setExercise = (i, key, value) =>
    setForm((f) => ({ ...f, exercises: f.exercises.map((x, idx) => (idx === i ? { ...x, [key]: value } : x)) }))
  const addExercise = () => setForm((f) => ({ ...f, exercises: [...f.exercises, newExercise()] }))
  const removeExercise = (i) =>
    setForm((f) => ({ ...f, exercises: f.exercises.length > 1 ? f.exercises.filter((_, idx) => idx !== i) : f.exercises }))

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

  // Ekrandaki (filtrelenmiş) kayıtları indirir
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
    <div className="activities-page">
      <div className="meals-head">
        <h1>Aktiviteler</h1>
        <div className="head-btns">
          <button className="icon-btn" aria-label="CSV indir" onClick={exportCsv}>⭳</button>
          <button className="btn-small btn-secondary" onClick={() => setLiveOpen(true)}>⏱ Canlı</button>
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
                  <span className="muted">
                    {a.duration_min} dk
                    {describeDetails(a.type, a.details) ? ` · ${describeDetails(a.type, a.details)}` : ''}
                    {a.notes ? ` · ${a.notes}` : ''}
                  </span>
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
              {isDevice ? (
                <div className="info-box">
                  <b>
                    {form.import_format
                      ? `Cihaz dosyasından aktarılan kayıt (${form.source} · ${form.import_format})`
                      : 'Cihazdan aktarılan kayıt (simülasyon)'}
                  </b>
                  <p>
                    Bu cihaz kaydı düzenlenemez, istersen silebilirsin: {form.type}, {form.duration_min} dk, {form.calories_burned} kcal
                    {form.elevation_gain_m ? `, +${form.elevation_gain_m} m yükseklik` : ''}
                    {form.avg_hr ? `, ort. ${form.avg_hr} bpm` : ''}.
                  </p>
                </div>
              ) : (
                <>
                  <label>Aktivite türü</label>
                  <div className="type-grid">
                    {TYPES.map((t) => (
                      <button key={t} type="button" className={`type-btn ${form.type === t ? 'active' : ''}`} onClick={() => chooseType(t)}>
                        <span>{ICONS[t]}</span>
                        {t}
                      </button>
                    ))}
                  </div>
                  {errors.type && <span className="field-error">{errors.type}</span>}

                  {mode && mode !== 'strength' && (
                    <>
                      <label htmlFor="a-dur">Süre (dakika)</label>
                      <input id="a-dur" name="duration_min" type="number" inputMode="numeric" value={form.duration_min}
                        onChange={change} className={errors.duration_min ? 'invalid' : ''} placeholder="Örn: 45" />
                      <div className="chips">
                        {QUICK_MINUTES.map((m) => (
                          <button key={m} type="button" className={`chip ${Number(form.duration_min) === m ? 'active' : ''}`}
                            onClick={() => set('duration_min', String(m))}>
                            {m} dk
                          </button>
                        ))}
                      </div>
                      {errors.duration_min && <span className="field-error">{errors.duration_min}</span>}
                    </>
                  )}

                  {mode === 'treadmill' && (
                    <div className="form-grid">
                      <div>
                        <label htmlFor="a-speed">Hız (km/s)</label>
                        <input id="a-speed" name="speed" type="number" step="0.1" inputMode="decimal" value={form.speed}
                          onChange={change} className={errors.speed ? 'invalid' : ''} />
                        <div className="chips">
                          {SPEED_CHIPS[form.type].map((v) => (
                            <button key={v} type="button" className={`chip ${Number(form.speed) === v ? 'active' : ''}`}
                              onClick={() => set('speed', String(v))}>
                              {v}
                            </button>
                          ))}
                        </div>
                        {errors.speed && <span className="field-error">{errors.speed}</span>}
                      </div>
                      <div>
                        <label htmlFor="a-incline">Eğim (%)</label>
                        <input id="a-incline" name="incline" type="number" step="0.5" inputMode="decimal" value={form.incline}
                          onChange={change} className={errors.incline ? 'invalid' : ''} />
                        <div className="chips">
                          {INCLINE_CHIPS.map((v) => (
                            <button key={v} type="button" className={`chip ${Number(form.incline) === v ? 'active' : ''}`}
                              onClick={() => set('incline', String(v))}>
                              {v}
                            </button>
                          ))}
                        </div>
                        {errors.incline && <span className="field-error">{errors.incline}</span>}
                      </div>
                    </div>
                  )}

                  {mode === 'intensity' && (
                    <>
                      <label>{form.type === 'Doğa yürüyüşü' ? 'Parkur' : form.type === 'Yüzme' ? 'Stil' : 'Yoğunluk'}</label>
                      <div className="chips chips-wrap">
                        {INTENSITIES[form.type].map((i) => (
                          <button key={i.key} type="button" className={`chip ${form.intensity === i.key ? 'active' : ''}`}
                            onClick={() => set('intensity', i.key)}>
                            {i.label}
                          </button>
                        ))}
                      </div>
                      {errors.intensity && <span className="field-error">{errors.intensity}</span>}
                    </>
                  )}

                  {mode === 'strength' && (
                    <>
                      {!editingId && (
                        <>
                          <label>Hızlı şablon</label>
                          <div className="chip-scroll">
                            {lastStrength && (
                              <button
                                type="button"
                                className="chip"
                                onClick={() => applyTemplate(lastStrength.details.exercises, lastStrength.details.rest || 90)}
                              >
                                ↺ Son antrenman
                              </button>
                            )}
                            {WORKOUT_TEMPLATES.map((tpl) => (
                              <button
                                key={tpl.key}
                                type="button"
                                className="chip"
                                onClick={() => applyTemplate(tpl.exercises, tpl.rest)}
                              >
                                {tpl.label}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                      <label>Hareketler</label>
                      <div className="exercise-list">
                        <div className="exercise-row exercise-head">
                          <span>Hareket</span><span>Set</span><span>Tekrar</span><span>Kg</span><span />
                        </div>
                        {form.exercises.map((x, i) => (
                          <div className="exercise-row" key={i}>
                            <select value={x.name} onChange={(e) => setExercise(i, 'name', e.target.value)} aria-label="Hareket">
                              {[...new Set(EXERCISES.map((ex) => ex.group))].map((g) => (
                                <optgroup key={g} label={g}>
                                  {EXERCISES.filter((ex) => ex.group === g).map((ex) => (
                                    <option key={ex.name} value={ex.name}>{ex.name}</option>
                                  ))}
                                </optgroup>
                              ))}
                            </select>
                            <input type="number" inputMode="numeric" value={x.sets} aria-label="Set"
                              onChange={(e) => setExercise(i, 'sets', e.target.value)} />
                            <input type="number" inputMode="numeric" value={x.reps} aria-label="Tekrar"
                              onChange={(e) => setExercise(i, 'reps', e.target.value)} />
                            <input type="number" inputMode="decimal" step="0.5" value={x.kg} placeholder="-" aria-label="Ağırlık (kg)"
                              onChange={(e) => setExercise(i, 'kg', e.target.value)} />
                            <button type="button" className="icon-btn icon-btn-sm" aria-label="Hareketi sil"
                              onClick={() => removeExercise(i)} disabled={form.exercises.length === 1}>✕</button>
                          </div>
                        ))}
                      </div>
                      <button type="button" className="btn-small btn-secondary add-exercise" onClick={addExercise}>+ Hareket ekle</button>
                      {errors.exercises && <span className="field-error">{errors.exercises}</span>}

                      <label>Set arası dinlenme</label>
                      <div className="chips">
                        {REST_OPTIONS.map((r) => (
                          <button key={r} type="button" className={`chip ${Number(form.rest) === r ? 'active' : ''}`}
                            onClick={() => set('rest', String(r))}>
                            {r < 120 ? `${r} sn` : `${r / 60} dk`}
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  {est && (
                    <div className="estimate-box">
                      <div>
                        <b>≈ {est.kcal} kcal</b>
                        <span>
                          {est.minutes} dk
                          {est.distance ? ` · ${est.distance} km` : ''}
                          {est.volume ? ` · ${est.volume.toLocaleString('tr-TR')} kg toplam hacim` : ''}
                        </span>
                      </div>
                      <small>
                        {mode === 'treadmill' && 'ACSM yürüyüş/koşu denklemiyle hız, eğim ve kilona göre hesaplandı.'}
                        {mode === 'strength' && 'Her set ≈ tekrar × 3 sn + dinlenme; hareketin MET değeri ve kilona göre hesaplandı.'}
                        {mode === 'intensity' && 'Seçtiğin yoğunluğun MET değeri, süre ve kilona göre hesaplandı.'}
                      </small>
                    </div>
                  )}

                  <label htmlFor="a-date">Tarih</label>
                  <input id="a-date" name="activity_date" type="date" value={form.activity_date} onChange={change}
                    max={today()} className={errors.activity_date ? 'invalid' : ''} />
                  {errors.activity_date && <span className="field-error">{errors.activity_date}</span>}

                  <label htmlFor="a-notes">Not (opsiyonel)</label>
                  <textarea id="a-notes" name="notes" rows="2" value={form.notes} onChange={change} placeholder="Nasıl geçti?" />
                </>
              )}
            </div>

            <div className="sheet-footer btn-row">
              {editingId && (
                <button type="button" className="btn-danger" onClick={handleDelete}>Sil</button>
              )}
              {!isDevice && (
                <button type="submit" className="btn-block" disabled={submitting}>
                  {submitting ? 'Kaydediliyor...' : editingId ? 'Güncelle' : 'Ekle'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
      {liveOpen && (
        <LiveWorkoutSheet
          userId={user.id}
          weightKg={profile?.weight_kg}
          lastStrength={lastStrength}
          onClose={() => setLiveOpen(false)}
          onSaved={() => {
            setLiveOpen(false)
            load()
          }}
          showMessage={showMessage}
        />
      )}
    </div>
  )
}
