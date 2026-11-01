import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { downloadCSV } from '../utils/exportCsv'

const MEAL_TYPES = ['Kahvaltı', 'Öğle Yemeği', 'Akşam Yemeği', 'Atıştırmalık']

// Hızlı doldurma için yaklaşık değerler (porsiyon başına)
const PRESETS = {
  'Haşlanmış yumurta (1 adet)': { calories: 78, protein: 6, carbs: 1, fat: 5 },
  'Tam buğday ekmeği (1 dilim)': { calories: 80, protein: 4, carbs: 14, fat: 1 },
  'Muz (1 orta boy)': { calories: 105, protein: 1, carbs: 27, fat: 0 },
  'Elma (1 orta boy)': { calories: 95, protein: 0, carbs: 25, fat: 0 },
  'Yulaf ezmesi (50 g)': { calories: 190, protein: 7, carbs: 33, fat: 3 },
  'Tavuk göğsü ızgara (100 g)': { calories: 165, protein: 31, carbs: 0, fat: 4 },
  'Pilav (1 porsiyon)': { calories: 200, protein: 4, carbs: 44, fat: 1 },
  'Yoğurt (1 kase)': { calories: 120, protein: 8, carbs: 9, fat: 6 },
  'Mercimek çorbası (1 kase)': { calories: 180, protein: 10, carbs: 28, fat: 3 },
  'Süt (1 bardak)': { calories: 120, protein: 8, carbs: 12, fat: 5 },
}

const today = () => new Date().toLocaleDateString('en-CA')

const emptyForm = (date) => ({
  food_name: '',
  meal_type: '',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
  meal_date: date,
})

export default function Meals() {
  const { user } = useAuth()
  const [selectedDate, setSelectedDate] = useState(today())
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(emptyForm(today()))
  const [editingId, setEditingId] = useState(null)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const load = async (date) => {
    setLoading(true)
    const { data, error } = await supabase
      .from('meals')
      .select('*')
      .eq('user_id', user.id)
      .eq('meal_date', date)
      .order('id', { ascending: true })

    if (error) setMessage({ type: 'error', text: 'Yemekler yüklenemedi: ' + error.message })
    else setItems(data)
    setLoading(false)
  }

  useEffect(() => {
    load(selectedDate)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate])

  const showMessage = (type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const applyPreset = (e) => {
    const name = e.target.value
    if (!name) return
    setForm({ ...form, food_name: name.replace(/ \(.*\)$/, ''), ...stringify(PRESETS[name]) })
    e.target.value = ''
  }

  const stringify = (obj) =>
    Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, String(v)]))

  const num = (v) => (v === '' ? 0 : Number(v))

  const validate = () => {
    const e = {}
    if (form.food_name.trim().length < 2) e.food_name = 'Yemek adı en az 2 karakter olmalı.'
    if (!form.meal_type) e.meal_type = 'Lütfen öğün türünü seçin.'
    if (form.calories === '') e.calories = 'Kalori boş bırakılamaz.'
    else if (Number(form.calories) < 0 || !Number.isFinite(Number(form.calories)))
      e.calories = 'Kalori negatif olamaz.'
    else if (Number(form.calories) > 5000) e.calories = 'Kalori değeri gerçekçi görünmüyor (en fazla 5000).'
    ;['protein', 'carbs', 'fat'].forEach((k) => {
      if (form[k] !== '' && (Number(form[k]) < 0 || Number(form[k]) > 1000))
        e[k] = 'Değer 0 ile 1000 gram arasında olmalı.'
    })
    if (!form.meal_date) e.meal_date = 'Tarih seçin.'
    else if (form.meal_date > today()) e.meal_date = 'Gelecek bir tarih için yemek kaydedilemez.'
    return e
  }

  // Kalori ile makrolar arasında büyük fark varsa uyarı (engellemez)
  const macroWarning = () => {
    const est = num(form.protein) * 4 + num(form.carbs) * 4 + num(form.fat) * 9
    const cal = num(form.calories)
    if (est > 0 && cal > 0 && Math.abs(est - cal) / cal > 0.3)
      return `Makrolara göre kalori yaklaşık ${Math.round(est)} kcal çıkıyor, girdiğin değerle uyuşmuyor. Kontrol etmek isteyebilirsin.`
    return ''
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const payload = {
      food_name: form.food_name.trim(),
      meal_type: form.meal_type,
      calories: Math.round(Number(form.calories)),
      protein: num(form.protein),
      carbs: num(form.carbs),
      fat: num(form.fat),
      meal_date: form.meal_date,
    }

    const { error } = editingId
      ? await supabase.from('meals').update(payload).eq('id', editingId)
      : await supabase.from('meals').insert({ ...payload, user_id: user.id })
    setSubmitting(false)

    if (error) {
      showMessage('error', 'İşlem başarısız: ' + error.message)
      return
    }
    showMessage('success', editingId ? 'Yemek güncellendi.' : 'Yemek eklendi.')
    const savedDate = payload.meal_date
    setEditingId(null)
    setErrors({})
    setForm(emptyForm(savedDate))
    if (savedDate !== selectedDate) setSelectedDate(savedDate)
    else load(savedDate)
  }

  const startEdit = (m) => {
    setEditingId(m.id)
    setErrors({})
    setForm({
      food_name: m.food_name,
      meal_type: m.meal_type,
      calories: String(m.calories),
      protein: String(m.protein ?? 0),
      carbs: String(m.carbs ?? 0),
      fat: String(m.fat ?? 0),
      meal_date: m.meal_date,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setErrors({})
    setForm(emptyForm(selectedDate))
  }

  const handleDelete = async (m) => {
    if (!window.confirm(`"${m.food_name}" kaydını silmek istediğine emin misin?`)) return
    const { error } = await supabase.from('meals').delete().eq('id', m.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Yemek silindi.')
      load(selectedDate)
    }
  }

  const total = (key) => items.reduce((s, i) => s + Number(i[key] || 0), 0)
  const warn = macroWarning()
  const exportCsv = () => {
  if (items.length === 0) {
    showMessage('error', 'Bu gün için dışa aktarılacak yemek yok.')
    return
  }
  downloadCSV(`beslenme-${selectedDate}.csv`, items, [
    { key: 'meal_date', label: 'Tarih' },
    { key: 'meal_type', label: 'Öğün' },
    { key: 'food_name', label: 'Yemek' },
    { key: 'calories', label: 'Kalori' },
    { key: 'protein', label: 'Protein (g)' },
    { key: 'carbs', label: 'Karbonhidrat (g)' },
    { key: 'fat', label: 'Yağ (g)' },
  ])
}

  const input = (name, label, placeholder, type = 'number') => (
    <div>
      <label>{label}</label>
      <input name={name} type={type} value={form[name]} onChange={change}
        className={errors[name] ? 'invalid' : ''} placeholder={placeholder} />
      {errors[name] && <span className="field-error">{errors[name]}</span>}
    </div>
  )

  return (
    <div>
      <h1>Beslenme Günlüğü</h1>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <form className="card" onSubmit={handleSubmit} noValidate>
        <h2>{editingId ? 'Yemeği Düzenle' : 'Yeni Yemek Ekle'}</h2>

        {!editingId && (
          <div className="preset-row">
            <label>Hızlı seç (değerleri otomatik doldurur)</label>
            <select onChange={applyPreset} defaultValue="">
              <option value="">Hazır yemek seç...</option>
              {Object.keys(PRESETS).map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        )}

        <div className="form-grid">
          {input('food_name', 'Yemek adı', 'Örn: Tavuklu salata', 'text')}
          <div>
            <label>Öğün</label>
            <select name="meal_type" value={form.meal_type} onChange={change}
              className={errors.meal_type ? 'invalid' : ''}>
              <option value="">Seçin...</option>
              {MEAL_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {errors.meal_type && <span className="field-error">{errors.meal_type}</span>}
          </div>
          {input('calories', 'Kalori (kcal)', 'Örn: 350')}
          {input('protein', 'Protein (g)', '0')}
          {input('carbs', 'Karbonhidrat (g)', '0')}
          {input('fat', 'Yağ (g)', '0')}
          <div>
            <label>Tarih</label>
            <input name="meal_date" type="date" value={form.meal_date} onChange={change}
              max={today()} className={errors.meal_date ? 'invalid' : ''} />
            {errors.meal_date && <span className="field-error">{errors.meal_date}</span>}
          </div>
        </div>

        {warn && <div className="alert alert-warning">⚠️ {warn}</div>}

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
  <h2>Günlük Özet</h2>
  <div className="header-actions">
    <input type="date" value={selectedDate} max={today()}
      onChange={(e) => setSelectedDate(e.target.value)} className="filter-select" />
    <button type="button" className="btn-small btn-secondary" onClick={exportCsv}>
      📥 CSV indir
    </button>
  </div>
</div>

        <div className="stats">
          <div><b>{total('calories')}</b><span>Kalori (kcal)</span></div>
          <div><b>{total('protein')} g</b><span>Protein</span></div>
          <div><b>{total('carbs')} g</b><span>Karbonhidrat</span></div>
          <div><b>{total('fat')} g</b><span>Yağ</span></div>
        </div>

        {loading ? (
          <p>Yükleniyor...</p>
        ) : items.length === 0 ? (
          <p className="empty">Bu gün için kayıtlı yemek yok.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Öğün</th><th>Yemek</th><th>Kalori</th><th>P / K / Y (g)</th><th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((m) => (
                  <tr key={m.id}>
                    <td>{m.meal_type}</td>
                    <td>{m.food_name}</td>
                    <td>{m.calories} kcal</td>
                    <td>{m.protein} / {m.carbs} / {m.fat}</td>
                    <td className="actions">
                      <button className="btn-small btn-secondary" onClick={() => startEdit(m)}>Düzenle</button>
                      <button className="btn-small btn-danger" onClick={() => handleDelete(m)}>Sil</button>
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