import { useEffect, useState } from 'react'
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

const fmt = (d) => d.toLocaleDateString('en-CA')
const today = () => fmt(new Date())

const lastDays = (n) => {
  const arr = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    arr.push(fmt(d))
  }
  return arr
}

export default function Progress() {
  const { user, refreshProfile } = useAuth()
  const [range, setRange] = useState(7)
  const [activities, setActivities] = useState([])
  const [meals, setMeals] = useState([])
  const [weights, setWeights] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState(null)

  const [wForm, setWForm] = useState({ weight_kg: '', logged_at: today() })
  const [wError, setWError] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const showMessage = (type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }

  const load = async () => {
    setLoading(true)
    const from = lastDays(range)[0]
    const [a, m, w] = await Promise.all([
      supabase.from('activities').select('*').eq('user_id', user.id).gte('activity_date', from),
      supabase.from('meals').select('*').eq('user_id', user.id).gte('meal_date', from),
      supabase.from('weight_logs').select('*').eq('user_id', user.id).gte('logged_at', from)
        .order('logged_at', { ascending: true }).order('id', { ascending: true }),
    ])
    const err = a.error || m.error || w.error
    if (err) showMessage('error', 'Veriler yüklenemedi: ' + err.message)
    else {
      setActivities(a.data)
      setMeals(m.data)
      setWeights(w.data)
    }
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range])

  // Son kilo kaydını profile yaz
  const syncProfileWeight = async () => {
    const { data } = await supabase
      .from('weight_logs')
      .select('weight_kg')
      .eq('user_id', user.id)
      .order('logged_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
    if (data && data.length > 0) {
      await supabase.from('profiles').update({ weight_kg: data[0].weight_kg }).eq('id', user.id)
      refreshProfile()
    }
  }

  const validateWeight = () => {
    const e = {}
    const w = Number(wForm.weight_kg)
    if (wForm.weight_kg === '') e.weight_kg = 'Kilo boş bırakılamaz.'
    else if (!(w >= 20 && w <= 400)) e.weight_kg = 'Kilo 20 ile 400 kg arasında olmalı.'
    if (!wForm.logged_at) e.logged_at = 'Tarih seçin.'
    else if (wForm.logged_at > today()) e.logged_at = 'Gelecek bir tarih seçilemez.'
    return e
  }

  const last = weights[weights.length - 1]
  const bigJump =
    last && wForm.weight_kg !== '' && Math.abs(Number(wForm.weight_kg) - Number(last.weight_kg)) > 5

  const addWeight = async (ev) => {
    ev.preventDefault()
    const e = validateWeight()
    setWError(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const { error } = await supabase.from('weight_logs').insert({
      user_id: user.id,
      weight_kg: Number(wForm.weight_kg),
      logged_at: wForm.logged_at,
    })
    setSubmitting(false)
    if (error) {
      showMessage('error', 'Kaydedilemedi: ' + error.message)
      return
    }
    showMessage('success', 'Kilo kaydedildi.')
    setWForm({ weight_kg: '', logged_at: today() })
    await syncProfileWeight()
    load()
  }

  const deleteWeight = async (w) => {
    if (!window.confirm(`${w.logged_at} tarihli ${w.weight_kg} kg kaydını silmek istiyor musun?`)) return
    const { error } = await supabase.from('weight_logs').delete().eq('id', w.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Kayıt silindi.')
      await syncProfileWeight()
      load()
    }
  }

  // ---- Grafik verileri ----
  const days = lastDays(range)
  const daily = days.map((d) => ({
    date: d.slice(5),
    consumed: meals.filter((x) => x.meal_date === d).reduce((s, x) => s + x.calories, 0),
    burned: activities.filter((x) => x.activity_date === d).reduce((s, x) => s + x.calories_burned, 0),
  }))

  const byTypeMap = {}
  activities.forEach((a) => {
    byTypeMap[a.type] = (byTypeMap[a.type] || 0) + a.duration_min
  })
  const byType = Object.entries(byTypeMap)
    .map(([type, minutes]) => ({ type, minutes }))
    .sort((x, y) => y.minutes - x.minutes)

  const weightData = weights.map((w) => ({ date: w.logged_at.slice(5), kg: Number(w.weight_kg) }))

  // ---- Özet ----
  const totalBurned = activities.reduce((s, a) => s + a.calories_burned, 0)
  const mealDays = new Set(meals.map((m) => m.meal_date)).size
  const avgIntake = mealDays ? Math.round(meals.reduce((s, m) => s + m.calories, 0) / mealDays) : 0
  const change =
    weights.length >= 2
      ? (Number(weights[weights.length - 1].weight_kg) - Number(weights[0].weight_kg)).toFixed(1)
      : null

  const empty = (text) => <p className="empty">{text}</p>

  return (
    <div>
      <div className="list-header">
        <h1>İlerleme Raporları</h1>
        <select value={range} onChange={(e) => setRange(Number(e.target.value))} className="filter-select">
          <option value={7}>Son 7 gün</option>
          <option value={14}>Son 14 gün</option>
          <option value={30}>Son 30 gün</option>
        </select>
      </div>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="card">
        <div className="stats">
          <div><b>{activities.length}</b><span>Antrenman</span></div>
          <div><b>{totalBurned}</b><span>Yakılan kcal</span></div>
          <div><b>{avgIntake}</b><span>Günlük ort. alınan kcal</span></div>
          <div>
            <b>{change === null ? '-' : `${change > 0 ? '+' : ''}${change} kg`}</b>
            <span>Kilo değişimi</span>
          </div>
        </div>
      </div>

      <form className="card" onSubmit={addWeight} noValidate>
        <h2>Kilo Kaydı Ekle</h2>
        <div className="form-grid">
          <div>
            <label>Kilo (kg)</label>
            <input type="number" step="0.1" value={wForm.weight_kg}
              onChange={(e) => setWForm({ ...wForm, weight_kg: e.target.value })}
              className={wError.weight_kg ? 'invalid' : ''} placeholder="Örn: 72.5" />
            {wError.weight_kg && <span className="field-error">{wError.weight_kg}</span>}
          </div>
          <div>
            <label>Tarih</label>
            <input type="date" value={wForm.logged_at} max={today()}
              onChange={(e) => setWForm({ ...wForm, logged_at: e.target.value })}
              className={wError.logged_at ? 'invalid' : ''} />
            {wError.logged_at && <span className="field-error">{wError.logged_at}</span>}
          </div>
        </div>
        {bigJump && (
          <div className="alert alert-warning">
            ⚠️ Son kaydından 5 kg’dan fazla fark var. Değeri doğru girdiğinden emin ol.
          </div>
        )}
        <div className="btn-row">
          <button type="submit" className="btn-small" disabled={submitting}>
            {submitting ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>

        {weights.length > 0 && (
          <div className="weight-list">
            {[...weights].reverse().slice(0, 5).map((w) => (
              <div key={w.id} className="weight-item">
                <span>{w.logged_at}</span>
                <b>{w.weight_kg} kg</b>
                <button type="button" className="btn-small btn-danger" onClick={() => deleteWeight(w)}>Sil</button>
              </div>
            ))}
          </div>
        )}
      </form>

      {loading ? (
        <p>Grafikler yükleniyor...</p>
      ) : (
        <div className="chart-grid">
          <div className="card">
            <h2>Kilo Değişimi</h2>
            {weightData.length < 2 ? (
              empty('Grafik için bu aralıkta en az 2 kilo kaydı gerekli.')
            ) : (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weightData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis domain={['dataMin - 2', 'dataMax + 2']} />
                    <Tooltip />
                    <Line type="monotone" dataKey="kg" name="Kilo (kg)" stroke="#10b981" strokeWidth={3} dot />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="card">
            <h2>Alınan ve Yakılan Kalori</h2>
            {activities.length === 0 && meals.length === 0 ? (
              empty('Bu aralıkta aktivite veya yemek kaydı yok.')
            ) : (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={daily}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="consumed" name="Alınan (kcal)" fill="#f59e0b" />
                    <Bar dataKey="burned" name="Yakılan (kcal)" fill="#10b981" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="card">
            <h2>Aktivite Türüne Göre Süre (dk)</h2>
            {byType.length === 0 ? (
              empty('Bu aralıkta aktivite kaydı yok.')
            ) : (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byType}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="type" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="minutes" name="Süre (dk)" fill="#0ea5e9" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}