import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, ComposedChart, ReferenceLine,
  XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { calcDailyTarget } from '../utils/calculations'
import StrengthTab from '../components/StrengthTab'
import WeeklyReportTab from '../components/WeeklyReportTab'

const fmt = (d) => d.toLocaleDateString('en-CA')
const today = () => fmt(new Date())
const daysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return fmt(d)
}
const shortDate = (s) =>
  new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
const longDate = (s) =>
  new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

const RANGES = [
  { key: '1W', label: '1H', days: 7 },
  { key: '1M', label: '1A', days: 30 },
  { key: '3M', label: '3A', days: 90 },
  { key: '6M', label: '6A', days: 180 },
  { key: '1Y', label: '1Y', days: 365 },
  { key: 'ALL', label: 'Tümü', days: null },
]

const TABS = [
  { key: 'weight', label: 'Kilo' },
  { key: 'energy', label: 'Enerji' },
  { key: 'activity', label: 'Aktivite' },
  { key: 'strength', label: 'Güç' },
  { key: 'report', label: 'Rapor' },
]

const C = { kcal: '#5b8def', burn: '#f2805a', trend: '#9b8cf2', grid: '#2e2e33', muted: '#9a9aa3' }
const tooltipStyle = {
  contentStyle: { background: '#27272b', border: '1px solid #2e2e33', borderRadius: 12 },
  labelStyle: { color: '#f4f4f5' },
}

// Kilo trendi: üstel hareketli ortalama (tartıdaki günlük oynamaları yumuşatır).
// Kayıtlar arası gün sayısı arttıkça yeni tartının ağırlığı da artar,
// böylece uzun aradan sonraki kayıt trendi eski değerlere bağlı bırakmaz.
const DAILY_ALPHA = 0.1
const withTrend = (logs) => {
  let trend = null
  let prev = null
  return logs.map((w) => {
    const kg = Number(w.weight_kg)
    const day = new Date(w.logged_at.slice(0, 10) + 'T12:00:00')
    if (trend === null) trend = kg
    else {
      const gap = Math.max(1, Math.round((day - prev) / 86400000))
      const alpha = 1 - Math.pow(1 - DAILY_ALPHA, gap)
      trend = trend + alpha * (kg - trend)
    }
    prev = day
    return { ...w, kg, trend: Math.round(trend * 10) / 10 }
  })
}

const emptyForm = () => ({ id: null, weight_kg: '', logged_at: today() })

export default function Progress() {
  const { user, profile, refreshProfile } = useAuth()
  const [tab, setTab] = useState('weight')
  const [range, setRange] = useState('1M')
  const [weights, setWeights] = useState([])
  const [meals, setMeals] = useState([])
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState(null)

  const [sheetOpen, setSheetOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const showMessage = useCallback((type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }, [])

  const from = useMemo(() => {
    const r = RANGES.find((x) => x.key === range)
    return r.days ? daysAgo(r.days - 1) : null
  }, [range])

  const load = useCallback(() => {
    let m = supabase.from('meals').select('meal_date, calories, protein, fat, carbs').eq('user_id', user.id)
    let a = supabase.from('activities').select('*').eq('user_id', user.id)
    if (from) {
      m = m.gte('meal_date', from)
      a = a.gte('activity_date', from)
    }
    // Trend doğru hesaplansın diye kilo kayıtlarının hepsi çekilir
    const w = supabase.from('weight_logs').select('*').eq('user_id', user.id)
      .order('logged_at', { ascending: true }).order('id', { ascending: true })
    return Promise.all([m, a, w]).then(([mr, ar, wr]) => {
      const err = mr.error || ar.error || wr.error
      if (err) showMessage('error', 'Veriler yüklenemedi: ' + err.message)
      else {
        setMeals(mr.data)
        setActivities(ar.data)
        setWeights(wr.data)
      }
      setLoading(false)
    })
  }, [from, showMessage, user.id])

  useEffect(() => {
    load()
  }, [load])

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

  // ---------- Kilo kaydı ekle / düzenle / sil ----------
  const openAdd = () => {
    setForm(emptyForm())
    setFormError({})
    setSheetOpen(true)
  }

  const openEdit = (w) => {
    setForm({ id: w.id, weight_kg: String(w.weight_kg), logged_at: w.logged_at.slice(0, 10) })
    setFormError({})
    setSheetOpen(true)
  }

  const validate = () => {
    const e = {}
    const w = Number(form.weight_kg)
    if (form.weight_kg === '') e.weight_kg = 'Kilo boş bırakılamaz.'
    else if (!(w >= 20 && w <= 400)) e.weight_kg = 'Kilo 20 ile 400 kg arasında olmalı.'
    if (!form.logged_at) e.logged_at = 'Tarih seçin.'
    else if (form.logged_at > today()) e.logged_at = 'Gelecek bir tarih seçilemez.'
    return e
  }

  const save = async (ev) => {
    ev.preventDefault()
    const e = validate()
    setFormError(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const row = { weight_kg: Number(form.weight_kg), logged_at: form.logged_at }
    const { error } = form.id
      ? await supabase.from('weight_logs').update(row).eq('id', form.id)
      : await supabase.from('weight_logs').insert({ ...row, user_id: user.id })
    setSubmitting(false)
    if (error) {
      showMessage('error', 'Kaydedilemedi: ' + error.message)
      return
    }
    showMessage('success', form.id ? 'Kayıt güncellendi.' : 'Kilo kaydedildi.')
    setSheetOpen(false)
    await syncProfileWeight()
    setLoading(true)
    load()
  }

  const remove = async () => {
    if (!window.confirm(`${longDate(form.logged_at)} tarihli ${form.weight_kg} kg kaydını silmek istiyor musun?`)) return
    const { error } = await supabase.from('weight_logs').delete().eq('id', form.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Kayıt silindi.')
      setSheetOpen(false)
      await syncProfileWeight()
      setLoading(true)
      load()
    }
  }

  // ---------- Kilo verileri ----------
  const allTrend = useMemo(() => withTrend(weights), [weights])
  const weightRows = allTrend.filter((w) => !from || w.logged_at.slice(0, 10) >= from)
  const weightChart = weightRows.map((w) => ({ date: shortDate(w.logged_at.slice(0, 10)), kg: w.kg, trend: w.trend }))
  const avgWeight = weightRows.length
    ? (weightRows.reduce((s, w) => s + w.kg, 0) / weightRows.length).toFixed(1)
    : null
  const diff = weightRows.length >= 2
    ? (weightRows[weightRows.length - 1].trend - weightRows[0].trend).toFixed(1)
    : null
  const lastLog = weights[weights.length - 1]
  const bigJump = !form.id && lastLog && form.weight_kg !== '' &&
    Math.abs(Number(form.weight_kg) - Number(lastLog.weight_kg)) > 5

  // ---------- Enerji verileri ----------
  const expenditure = calcDailyTarget(profile)?.maintenance ?? null
  const intakeByDay = {}
  meals.forEach((m) => (intakeByDay[m.meal_date] = (intakeByDay[m.meal_date] || 0) + Number(m.calories || 0)))
  const burnByDay = {}
  activities.forEach((a) => (burnByDay[a.activity_date] = (burnByDay[a.activity_date] || 0) + Number(a.calories_burned || 0)))
  const energyDays = Object.keys({ ...intakeByDay, ...burnByDay }).sort()
  const energyChart = energyDays.map((d) => ({ date: shortDate(d), intake: intakeByDay[d] || 0, burned: burnByDay[d] || 0 }))
  const loggedDays = Object.keys(intakeByDay)
  const avgIntake = loggedDays.length
    ? Math.round(loggedDays.reduce((s, d) => s + intakeByDay[d], 0) / loggedDays.length)
    : null
  const balance = avgIntake !== null && expenditure ? avgIntake - expenditure : null

  // ---------- Aktivite verileri ----------
  const totalBurned = activities.reduce((s, a) => s + Number(a.calories_burned || 0), 0)
  const totalMinutes = activities.reduce((s, a) => s + Number(a.duration_min || 0), 0)
  const byTypeMap = {}
  activities.forEach((a) => (byTypeMap[a.type] = (byTypeMap[a.type] || 0) + Number(a.duration_min || 0)))
  const byType = Object.entries(byTypeMap)
    .map(([type, minutes]) => ({ type, minutes }))
    .sort((x, y) => y.minutes - x.minutes)

  const rangeLabel = from ? `${longDate(from)} – ${longDate(today())}` : 'Tüm kayıtlar'

  return (
    <div className="progress-page">
      <div className="meals-head">
        <h1>İlerleme</h1>
        {tab === 'weight' && (
          <button type="button" className="btn-small" onClick={openAdd}>+ Kilo ekle</button>
        )}
      </div>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="segmented segmented-left progress-tabs no-print">
        {TABS.map((t) => (
          <button key={t.key} type="button" className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'strength' ? (
        <>
          <div className="card range-only-card">
            <div className="range-pills">
              {RANGES.map((r) => (
                <button key={r.key} type="button" className={range === r.key ? 'on' : ''} onClick={() => {
                  if (range !== r.key) {
                    setLoading(true)
                    setRange(r.key)
                  }
                }}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <StrengthTab activities={activities} loading={loading} rangeLabel={rangeLabel} />
        </>
      ) : tab === 'report' ? (
        <WeeklyReportTab
          profile={profile}
          meals={meals}
          activities={activities}
          weights={weights}
          loading={loading}
        />
      ) : (
      <div className="card chart-card">
        {tab === 'weight' && (
          <>
            <div className="headline">
              <div><span>Ortalama</span><b>{avgWeight ?? '-'} <small>kg</small></b></div>
              <div>
                <span>Trend farkı</span>
                <b>{diff === null ? '-' : `${diff > 0 ? '+' : ''}${diff}`} <small>kg</small></b>
              </div>
            </div>
            <small className="muted">{rangeLabel}</small>
            {loading ? <p className="empty">Yükleniyor...</p> : weightChart.length < 2 ? (
              <p className="empty">Grafik için bu aralıkta en az 2 kilo kaydı gerekli.</p>
            ) : (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={weightChart} margin={{ top: 10, right: 0, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke={C.grid} vertical={false} strokeDasharray="4 4" />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={20} />
                    <YAxis orientation="right" domain={['dataMin - 0.5', 'dataMax + 0.5']} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => v.toFixed(1)} />
                    <Tooltip {...tooltipStyle} />
                    <Line type="monotone" dataKey="kg" name="Tartı" stroke={C.trend} strokeOpacity={0.35} strokeWidth={1} dot={{ r: 2, fill: C.trend, fillOpacity: 0.5 }} />
                    <Line type="monotone" dataKey="trend" name="Trend" stroke={C.trend} strokeWidth={3} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </>
        )}

        {tab === 'energy' && (
          <>
            <div className="headline">
              <div><span>Ort. alınan</span><b>{avgIntake ?? '-'} <small>kcal</small></b></div>
              <div>
                <span>{balance === null || balance >= 0 ? 'Fazla' : 'Açık'}</span>
                <b>{balance === null ? '-' : Math.abs(balance)} <small>kcal/gün</small></b>
              </div>
            </div>
            <small className="muted">{rangeLabel}</small>
            {loading ? <p className="empty">Yükleniyor...</p> : energyChart.length === 0 ? (
              <p className="empty">Bu aralıkta yemek veya aktivite kaydı yok.</p>
            ) : (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={energyChart} margin={{ top: 10, right: 0, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke={C.grid} vertical={false} strokeDasharray="4 4" />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={20} />
                    <YAxis orientation="right" tickLine={false} axisLine={false} width={44} />
                    <Tooltip {...tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                    <Bar dataKey="intake" name="Alınan (kcal)" fill={C.kcal} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="burned" name="Aktiviteyle yakılan (kcal)" fill={C.burn} radius={[3, 3, 0, 0]} />
                    {expenditure && (
                      <ReferenceLine y={expenditure} stroke={C.burn} strokeDasharray="6 4" />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </>
        )}

        {tab === 'activity' && (
          <>
            <div className="headline">
              <div><span>Antrenman</span><b>{activities.length}</b></div>
              <div><span>Süre</span><b>{totalMinutes} <small>dk</small></b></div>
              <div><span>Yakılan</span><b>{totalBurned} <small>kcal</small></b></div>
            </div>
            <small className="muted">{rangeLabel}</small>
            {loading ? <p className="empty">Yükleniyor...</p> : byType.length === 0 ? (
              <p className="empty">Bu aralıkta aktivite kaydı yok.</p>
            ) : (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byType} margin={{ top: 10, right: 0, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke={C.grid} vertical={false} strokeDasharray="4 4" />
                    <XAxis dataKey="type" tickLine={false} axisLine={false} />
                    <YAxis orientation="right" tickLine={false} axisLine={false} width={44} />
                    <Tooltip {...tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                    <Bar dataKey="minutes" name="Süre (dk)" fill={C.burn} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </>
        )}

        <div className="range-pills">
          {RANGES.map((r) => (
            <button key={r.key} type="button" className={range === r.key ? 'on' : ''} onClick={() => {
              if (range !== r.key) {
                setLoading(true)
                setRange(r.key)
              }
            }}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      )}

      {tab === 'weight' && (
        <>
          <div className="card legend-card">
            <span><i className="dot dot-faint" /> Tartı</span>
            <span><i className="dot" /> Trend</span>
          </div>
          <div className="info-box">
            <b>💡 Kilo trendi nedir?</b>
            <p>Tartıdaki kilo su, tuz ve yemek yüzünden günden güne oynar. Trend bu oynamaları yumuşatır ve gerçek değişimi gösterir.</p>
          </div>

          <h2 className="section-heading">Kayıtlar</h2>
          <div className="card entry-list">
            {weightRows.length === 0 ? (
              <p className="empty">Bu aralıkta kilo kaydı yok.</p>
            ) : (
              [...weightRows].reverse().map((w) => (
                <button key={w.id} type="button" className="entry-row" onClick={() => openEdit(w)}>
                  <span>{longDate(w.logged_at.slice(0, 10))}</span>
                  <span className="muted">trend {w.trend}</span>
                  <b>{w.kg} kg</b>
                  <span className="chev">›</span>
                </button>
              ))
            )}
          </div>
        </>
      )}

      {tab === 'energy' && (
        <div className="card legend-card">
          <span><i className="dot" style={{ background: C.kcal }} /> Alınan</span>
          <span><i className="dot" style={{ background: C.burn }} /> Aktivite</span>
          <span><i className="dash" /> Tahmini harcama</span>
        </div>
      )}

      {sheetOpen && (
        <div className="sheet-backdrop" onClick={() => setSheetOpen(false)}>
          <form className="sheet small-sheet" onClick={(e) => e.stopPropagation()} onSubmit={save} noValidate>
            <div className="sheet-top">
              <button type="button" className="icon-btn pill-close" aria-label="Kapat" onClick={() => setSheetOpen(false)}>✕</button>
              <b className="sheet-title">{form.id ? 'Kaydı düzenle' : 'Kilo ekle'}</b>
            </div>
            <div className="sheet-body">
              <div className="field">
                <label htmlFor="w-kg">Kilo (kg)</label>
                <input id="w-kg" type="number" step="0.1" inputMode="decimal" placeholder="Örn: 72.5"
                  value={form.weight_kg} className={formError.weight_kg ? 'invalid' : ''}
                  onChange={(e) => setForm({ ...form, weight_kg: e.target.value })} />
                {formError.weight_kg && <span className="field-error">{formError.weight_kg}</span>}
              </div>
              <div className="field">
                <label htmlFor="w-date">Tarih</label>
                <input id="w-date" type="date" max={today()} value={form.logged_at}
                  className={formError.logged_at ? 'invalid' : ''}
                  onChange={(e) => setForm({ ...form, logged_at: e.target.value })} />
                {formError.logged_at && <span className="field-error">{formError.logged_at}</span>}
              </div>
              {bigJump && (
                <div className="alert alert-warning">
                  ⚠️ Son kaydından 5 kg’dan fazla fark var. Değeri doğru girdiğinden emin ol.
                </div>
              )}
            </div>
            <div className="sheet-footer btn-row">
              {form.id && (
                <button type="button" className="btn-danger" onClick={remove}>Sil</button>
              )}
              <button type="submit" className="btn-block" disabled={submitting}>
                {submitting ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
