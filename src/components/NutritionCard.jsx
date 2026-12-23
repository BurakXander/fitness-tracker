import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

const fmt = (d) => d.toLocaleDateString('en-CA')
const today = () => fmt(new Date())
const addDays = (s, n) => {
  const d = new Date(s + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return fmt(d)
}
// Pazartesiden başlayan bu hafta
const thisWeek = () => {
  const t = today()
  const start = addDays(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}
const DAY_LETTERS = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz']

const ROWS = [
  { key: 'calories', label: 'kcal', short: '🔥', color: 'var(--c-kcal)' },
  { key: 'protein', label: 'Protein', short: 'P', color: 'var(--c-protein)' },
  { key: 'fat', label: 'Yağ', short: 'Y', color: 'var(--c-fat)' },
  { key: 'carbs', label: 'Karbonhidrat', short: 'K', color: 'var(--c-carbs)' },
]

// 270 derecelik yay (altı açık gösterge)
const R = 80
const ARC = 2 * Math.PI * R * 0.75

// Yayın uzunluğu strokeDasharray ile ayarlanır. Hedef %10 aşılırsa kırmızı olur.
function Gauge({ value, target }) {
  const pct = target ? Math.min(1, value / target) : 0
  const over = value > target * 1.1
  return (
    <svg className="gauge" viewBox="0 0 200 200" aria-hidden="true">
      <circle
        cx="100" cy="100" r={R} fill="none" stroke="var(--surface-3)" strokeWidth="12"
        strokeLinecap="round" strokeDasharray={`${ARC} 999`} transform="rotate(135 100 100)"
      />
      {pct > 0 && <circle
        cx="100" cy="100" r={R} fill="none"
        stroke={over ? 'var(--danger)' : 'var(--c-kcal)'} strokeWidth="12"
        strokeLinecap="round" strokeDasharray={`${ARC * pct} 999`} transform="rotate(135 100 100)"
        style={{ transition: 'stroke-dasharray 0.6s' }}
      />}
    </svg>
  )
}

// Ana sayfadaki beslenme kartı: günlük ve haftalık kalori/makro durumu
export default function NutritionCard({ targets }) {
  const { user } = useAuth()
  const week = useMemo(() => thisWeek(), [])
  const [meals, setMeals] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0) // 0: günlük, 1: haftalık
  const [mode, setMode] = useState('consumed') // consumed | remaining
  const [selected, setSelected] = useState(today())

  useEffect(() => {
    supabase
      .from('meals')
      .select('meal_date, calories, protein, fat, carbs')
      .eq('user_id', user.id)
      .gte('meal_date', week[0])
      .lte('meal_date', week[6])
      .then(({ data, error: err }) => {
        if (err) setError('Beslenme verileri yüklenemedi: ' + err.message)
        else setMeals(data)
        setLoading(false)
      })
  }, [user.id, week])

  if (loading) return <p>Beslenme verileri yükleniyor...</p>
  if (error) return <div className="alert alert-error">{error}</div>

  const totalsFor = (date) => {
    const t = { calories: 0, protein: 0, fat: 0, carbs: 0 }
    meals
      .filter((m) => m.meal_date === date)
      .forEach((m) => ROWS.forEach((r) => (t[r.key] += Number(m[r.key] || 0))))
    ROWS.forEach((r) => (t[r.key] = Math.round(t[r.key])))
    return t
  }

  const show = (value, key) =>
    mode === 'consumed' ? value : Math.max(0, targets[key] - value)

  const day = totalsFor(today())
  const sel = totalsFor(selected)

  if (!targets) {
    return (
      <div className="card nutrition-card">
        <h2>Bugünkü beslenme</h2>
        <p>{day.calories} kcal · {day.protein} g protein · {day.fat} g yağ · {day.carbs} g karbonhidrat</p>
        <small className="muted">Yetişkinlere yönelik hedefler yaş kesinleşmediğinde gösterilmez.</small>
      </div>
    )
  }

  return (
    <div className="card nutrition-card">
      <div className="list-header">
        <h2>{page === 0 ? 'Günlük beslenme' : 'Haftalık beslenme'}</h2>
        <Link to="/strategy" className="muted small-link">Hedefler</Link>
      </div>

      {page === 0 && (
        <>
          <div className="gauge-wrap">
            <div className="gauge-side">
              <b>{Math.max(0, targets.calories - day.calories)}</b>
              <span>Kalan</span>
            </div>
            <div className="gauge-center">
              <Gauge value={day.calories} target={targets.calories} />
              <div className="gauge-label">
                <b>{show(day.calories, 'calories')}</b>
                <span>{mode === 'consumed' ? 'Alınan' : 'Kalan'}</span>
              </div>
            </div>
            <div className="gauge-side">
              <b>{targets.calories}</b>
              <span>Hedef</span>
            </div>
          </div>

          <div className="gauge-macros">
            {ROWS.slice(1).map((r) => {
              const pct = targets[r.key] > 0 ? Math.min(100, Math.round((day[r.key] / targets[r.key]) * 100)) : 0
              return (
                <div key={r.key}>
                  <span>{r.label}</span>
                  <div className="macro-bar">
                    <div className="macro-fill" style={{ width: `${pct}%`, background: r.color }} />
                  </div>
                  <small>{show(day[r.key], r.key)} / {targets[r.key]} g</small>
                </div>
              )
            })}
          </div>
        </>
      )}

      {page === 1 && (
        <div className="week-grid">
          <div className="week-cols">
            {week.map((d, i) => {
              const t = totalsFor(d)
              const future = d > today()
              return (
                <button
                  key={d}
                  type="button"
                  className={`week-col ${d === selected ? 'selected' : ''}`}
                  disabled={future}
                  onClick={() => setSelected(d)}
                >
                  {ROWS.map((r) => {
                    const pct = future || !(targets[r.key] > 0) ? 0 : Math.min(100, (t[r.key] / targets[r.key]) * 100)
                    return (
                      <div className="mini-bar" key={r.key}>
                        <div className="mini-fill" style={{ height: `${pct}%`, background: r.color }} />
                      </div>
                    )
                  })}
                  <small className={d === today() ? 'today' : ''}>{DAY_LETTERS[i]}</small>
                </button>
              )
            })}
          </div>
          <div className="week-values">
            {ROWS.map((r) => (
              <div key={r.key}>
                <b>{show(sel[r.key], r.key)} <i style={{ color: r.color }}>{r.short}</i></b>
                <small>/ {targets[r.key]}</small>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="segmented">
        <button type="button" className={mode === 'consumed' ? 'on' : ''} onClick={() => setMode('consumed')}>
          Alınan
        </button>
        <button type="button" className={mode === 'remaining' ? 'on' : ''} onClick={() => setMode('remaining')}>
          Kalan
        </button>
      </div>

      <div className="page-dots">
        {[0, 1].map((i) => (
          <button
            key={i}
            type="button"
            aria-label={i === 0 ? 'Günlük görünüm' : 'Haftalık görünüm'}
            className={page === i ? 'on' : ''}
            onClick={() => setPage(i)}
          />
        ))}
      </div>
    </div>
  )
}
