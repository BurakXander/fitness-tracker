import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { calcMacroTargets } from '../utils/calculations'
import { downloadCSV } from '../utils/exportCsv'
import AddFoodSheet from '../components/AddFoodSheet'

const fmt = (d) => d.toLocaleDateString('en-CA')
const today = () => fmt(new Date())
const toDate = (s) => new Date(s + 'T12:00:00')
const addDays = (s, n) => {
  const d = toDate(s)
  d.setDate(d.getDate() + n)
  return fmt(d)
}
const weekOf = (s) => {
  const start = addDays(s, -((toDate(s).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

const DAY_NAMES = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct']
const DEFAULT_HOUR = { 'Kahvaltı': 8, 'Öğle Yemeği': 13, 'Akşam Yemeği': 19, 'Atıştırmalık': 16 }
const clampHour = (h) => Math.min(23, Math.max(6, h))
const hourOf = (m) => clampHour(m.meal_time ?? DEFAULT_HOUR[m.meal_type] ?? 12)
const HOURS = Array.from({ length: 18 }, (_, i) => i + 6)
const pad = (h) => String(h).padStart(2, '0') + ':00'
const sum = (arr, key) => arr.reduce((s, x) => s + Number(x[key] || 0), 0)

export default function Meals() {
  const { user, profile } = useAuth()
  const [selectedDate, setSelectedDate] = useState(today())
  const [meals, setMeals] = useState([])
  const [library, setLibrary] = useState([])
  const [recent, setRecent] = useState([])
  const [sheet, setSheet] = useState(null)
  const [message, setMessage] = useState(null)
  const [copying, setCopying] = useState(false)

  const targets = useMemo(() => calcMacroTargets(profile), [profile])
  const week = useMemo(() => weekOf(selectedDate), [selectedDate])
  const weekStart = week[0]
  const weekEnd = week[6]

  const showMessage = useCallback((type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }, [])

  const loadMeals = useCallback(() => {
    return supabase
      .from('meals')
      .select('*')
      .eq('user_id', user.id)
      .gte('meal_date', weekStart)
      .lte('meal_date', weekEnd)
      .order('id', { ascending: true })
      .then(({ data, error }) => {
        if (error) showMessage('error', 'Yemekler yüklenemedi: ' + error.message)
        else setMeals(data)
      })
  }, [user.id, weekStart, weekEnd, showMessage])

  const loadLibrary = useCallback(() => {
    return supabase
      .from('foods')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) showMessage('error', 'Yiyecek kitaplığı yüklenemedi: ' + error.message)
        else setLibrary(data)
      })
  }, [user.id, showMessage])

  const loadRecent = useCallback(() => {
    return supabase
      .from('meals')
      .select('food_name, calories, protein, carbs, fat')
      .eq('user_id', user.id)
      .order('id', { ascending: false })
      .limit(60)
      .then(({ data, error }) => {
        if (error) {
          showMessage('error', 'Son yiyecekler yüklenemedi: ' + error.message)
          return
        }
        const seen = new Set()
        const list = []
        data.forEach((m) => {
          if (seen.has(m.food_name)) return
          seen.add(m.food_name)
          list.push({
            id: 'r-' + m.food_name,
            name: m.food_name,
            serving: '1 porsiyon',
            calories: m.calories,
            protein: m.protein ?? 0,
            carbs: m.carbs ?? 0,
            fat: m.fat ?? 0,
          })
        })
        setRecent(list.slice(0, 10))
      })
  }, [user.id, showMessage])

  useEffect(() => {
    loadMeals()
  }, [loadMeals])

  useEffect(() => {
    loadLibrary()
    loadRecent()
  }, [loadLibrary, loadRecent])

  const isToday = selectedDate === today()
  const nowHour = new Date().getHours()
  const dayMeals = meals.filter((m) => m.meal_date === selectedDate)
  const totals = {
    calories: sum(dayMeals, 'calories'),
    protein: sum(dayMeals, 'protein'),
    fat: sum(dayMeals, 'fat'),
    carbs: sum(dayMeals, 'carbs'),
  }
  const dayKcal = (d) => sum(meals.filter((m) => m.meal_date === d), 'calories')
  const nextDisabled = addDays(week[0], 7) > today()

  const macroRows = [
    { key: 'calories', label: '🔥', unit: '', color: 'var(--c-kcal)' },
    { key: 'protein', label: 'P', unit: '', color: 'var(--c-protein)' },
    { key: 'fat', label: 'F', unit: '', color: 'var(--c-fat)' },
    { key: 'carbs', label: 'C', unit: '', color: 'var(--c-carbs)' },
  ]

  const openAdd = (hour, editing = null) => setSheet({ hour, editing })

  // Alt menüdeki + butonu: /meals?add=1 ile gelince ekleme panelini aç
  const [searchParams, setSearchParams] = useSearchParams()
  useEffect(() => {
    if (searchParams.get('add') === '1') {
      // Sync the add panel with a navigation request, including same-page navigation.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedDate(today())
      openAdd(clampHour(new Date().getHours()))
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const handleDelete = async (m) => {
    if (!window.confirm(`"${m.food_name}" kaydı silinsin mi?`)) return
    const { error } = await supabase.from('meals').delete().eq('id', m.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Yemek silindi.')
      loadMeals()
    }
  }

  const exportCsv = () => {
    if (dayMeals.length === 0) {
      showMessage('error', 'Bu gün için dışa aktarılacak yemek yok.')
      return
    }
    downloadCSV(`beslenme-${selectedDate}.csv`, dayMeals, [
      { key: 'meal_date', label: 'Tarih' },
      { key: 'meal_type', label: 'Öğün' },
      { key: 'food_name', label: 'Yemek' },
      { key: 'calories', label: 'Kalori' },
      { key: 'protein', label: 'Protein (g)' },
      { key: 'carbs', label: 'Karbonhidrat (g)' },
      { key: 'fat', label: 'Yağ (g)' },
    ])
  }

  const goNextWeek = () => {
    const t = addDays(selectedDate, 7)
    setSelectedDate(t > today() ? today() : t)
  }

  const copyPrevDay = async () => {
    const prevDate = addDays(selectedDate, -1)
    setCopying(true)
    const { data, error } = await supabase
      .from('meals')
      .select('food_name, meal_type, meal_time, calories, protein, carbs, fat')
      .eq('user_id', user.id)
      .eq('meal_date', prevDate)

    if (error) {
      setCopying(false)
      showMessage('error', 'Önceki gün yüklenemedi: ' + error.message)
      return
    }
    if (!data || data.length === 0) {
      setCopying(false)
      showMessage('error', 'Önceki gün için kopyalanacak öğün bulunamadı.')
      return
    }
    if (
      dayMeals.length > 0 &&
      !window.confirm(`Bu günde zaten ${dayMeals.length} kayıt var. Önceki günün ${data.length} kaydı eklensin mi?`)
    ) {
      setCopying(false)
      return
    }

    const rows = data.map((m) => ({
      user_id: user.id,
      meal_date: selectedDate,
      food_name: m.food_name,
      meal_type: m.meal_type,
      meal_time: m.meal_time,
      calories: m.calories,
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
    }))
    const { error: insertErr } = await supabase.from('meals').insert(rows)
    setCopying(false)
    if (insertErr) {
      showMessage('error', 'Kopyalanamadı: ' + insertErr.message)
      return
    }
    showMessage('success', `Önceki günden ${rows.length} öğün kopyalandı.`)
    loadMeals()
  }

  return (
    <div className="meals-page">
      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="meals-head">
        <h1>
          {isToday
            ? 'Bugün'
            : toDate(selectedDate).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}
        </h1>
        <div className="head-btns">
          {!isToday && (
            <button className="btn-small btn-secondary" onClick={() => setSelectedDate(today())}>Bugün</button>
          )}
          <button
            className="btn-small btn-secondary"
            disabled={copying}
            onClick={copyPrevDay}
            title="Bir önceki günün öğünlerini bu güne kopyala"
          >
            {copying ? '...' : '↺ Önceki gün'}
          </button>
          <button className="icon-btn" aria-label="Önceki hafta" onClick={() => setSelectedDate(addDays(selectedDate, -7))}>‹</button>
          <button className="icon-btn" aria-label="Sonraki hafta" disabled={nextDisabled} onClick={goNextWeek}>›</button>
          <button className="icon-btn" aria-label="CSV indir" onClick={exportCsv}>⭳</button>
        </div>
      </div>

      <div className="week-strip">
        {week.map((d) => {
          const kcal = dayKcal(d)
          const pct = targets ? Math.min(100, Math.round((kcal / targets.calories) * 100)) : 0
          const over = targets && kcal > targets.calories * 1.1
          const future = d > today()
          return (
            <button key={d} className="day-btn" disabled={future} onClick={() => setSelectedDate(d)}>
              <div
                className={`day-pill ${d === selectedDate ? 'selected' : ''} ${over ? 'over' : ''}`}
                style={{ '--p': pct }}
              >
                <div className="day-inner">
                  <span>{Number(d.slice(8))}</span>
                  <small>{DAY_NAMES[toDate(d).getDay()]}</small>
                </div>
              </div>
            </button>
          )
        })}
      </div>

      <div className="macro-rows">
        {macroRows.map((r) => {
          const value = Math.round(totals[r.key])
          const target = targets?.[r.key]
          const pct = target ? Math.min(100, Math.round((value / target) * 100)) : 0
          return (
            <div key={r.key} className={`macro ${target && value > target * 1.1 ? 'over' : ''}`}>
              <span className="macro-text">
                <b style={{ color: r.color }}>{r.label}</b> {value}{target != null && ` / ${target}`}
              </span>
              {target != null && <div className="macro-bar">
                <div className="macro-fill" style={{ width: `${pct}%`, background: r.color }} />
              </div>}
            </div>
          )
        })}
      </div>

      {targets?.estimated && (
        <small className="muted">
          Hedefler tahmini. <Link to="/profile">Profilini doldur</Link>, sana özel hesaplansın.
        </small>
      )}

      <div className="timeline">
        {HOURS.map((h) => {
          const items = dayMeals.filter((m) => hourOf(m) === h)
          const isNow = isToday && h === nowHour
          return (
            <div className="hour-row" key={h}>
              <div className="hour-head">
                <div className={`hour-pill ${isNow ? 'now' : ''}`}>{pad(h)}</div>
                <button className="add-circle" aria-label={`${pad(h)} için yiyecek ekle`} onClick={() => openAdd(h)}>+</button>
              </div>
              <div className="hour-meals">
                {items.map((m) => (
                  <div className="meal-card" key={m.id}>
                    <div>
                      <div className="meal-name">{m.food_name}</div>
                      <div className="meal-macros">
                        {m.calories} kcal · {m.protein}P {m.fat}F {m.carbs}C
                      </div>
                    </div>
                    <div className="meal-actions">
                      <button className="icon-btn icon-btn-sm" aria-label="Düzenle" onClick={() => openAdd(hourOf(m), m)}>✎</button>
                      <button className="icon-btn icon-btn-sm" aria-label="Sil" onClick={() => handleDelete(m)}>✕</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <button className="fab" aria-label="Yiyecek ekle" onClick={() => openAdd(clampHour(nowHour))}>+</button>

      {sheet && (
        <AddFoodSheet
          key={sheet.editing?.id ?? 'new'}
          hour={sheet.hour}
          date={selectedDate}
          editing={sheet.editing}
          targets={targets}
          totals={totals}
          library={library}
          recent={recent}
          userId={user.id}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null)
            loadMeals()
            loadRecent()
          }}
          onLibraryChange={loadLibrary}
          showMessage={showMessage}
        />
      )}
    </div>
  )
}