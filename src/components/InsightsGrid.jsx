import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { calcDailyTarget, calcWeeklyTrend, isConfirmedAdult } from '../utils/calculations'

const DAY_MS = 24 * 60 * 60 * 1000
const fmt = (d) => d.toLocaleDateString('en-CA')
const daysAgo = (n) => fmt(new Date(Date.now() - n * DAY_MS))
const last7 = () => Array.from({ length: 7 }, (_, i) => daysAgo(6 - i))
const KCAL_PER_KG = 7700

// Küçük çizgi grafik
function Sparkline({ values, color }) {
  const pts = values.filter((v) => v !== null)
  if (pts.length < 2) return <div className="spark-empty">Yeterli veri yok</div>
  const min = Math.min(...pts)
  const max = Math.max(...pts)
  const range = max - min || 1
  const step = 100 / (values.length - 1)
  const coords = values
    .map((v, i) => (v === null ? null : [i * step, 34 - ((v - min) / range) * 28]))
    .filter(Boolean)
  return (
    <svg className="spark" viewBox="-4 0 108 40" preserveAspectRatio="none">
      <polyline points={coords.map((c) => c.join(',')).join(' ')} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {coords.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2.5" fill="var(--surface)" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  )
}

// Günlük kalori çubukları + harcama çizgisi
function BalanceBars({ values, line }) {
  const max = Math.max(line, ...values) || 1
  return (
    <div className="balance-bars">
      <div className="balance-line" style={{ bottom: `${(line / max) * 100}%` }} />
      {values.map((v, i) => (
        <div key={i} className="balance-bar" style={{ height: `${(v / max) * 100}%` }} />
      ))}
    </div>
  )
}

export default function InsightsGrid() {
  const { user, profile } = useAuth()
  const [meals, setMeals] = useState(null)
  const [weights, setWeights] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      supabase.from('meals').select('meal_date, calories').eq('user_id', user.id).gte('meal_date', daysAgo(13)),
      supabase.from('weight_logs').select('weight_kg, logged_at').eq('user_id', user.id).order('logged_at', { ascending: true }),
    ]).then(([m, w]) => {
      const err = m.error || w.error
      if (err) {
        setError('Analiz verileri yüklenemedi: ' + err.message)
        return
      }
      setMeals(m.data)
      setWeights(w.data)
    })
  }, [user.id])

  const stats = useMemo(() => {
    if (!meals || !weights) return null
    const week = last7()

    // Günlük alınan kalori (son 14 gün)
    const intake = {}
    meals.forEach((m) => (intake[m.meal_date] = (intake[m.meal_date] || 0) + Number(m.calories || 0)))
    const loggedDays = Object.keys(intake)

    // Harcama: veri yeterliyse alınan kalori ve kilo değişiminden, değilse formülden
    const formula = calcDailyTarget(profile)?.maintenance ?? null
    const recentWeights = weights.filter((w) => w.logged_at.slice(0, 10) >= daysAgo(13))
    const trend = calcWeeklyTrend(recentWeights) // kg/hafta
    let expenditure = formula
    let fromData = false
    if (isConfirmedAdult(profile) && trend !== null && loggedDays.length >= 7) {
      const avgIntake = loggedDays.reduce((s, d) => s + intake[d], 0) / loggedDays.length
      expenditure = Math.round(avgIntake - (trend * KCAL_PER_KG) / 7)
      fromData = true
    }

    // Kilo: son 7 tartı kaydı
    const weekWeights = weights.slice(-7).map((w) => Number(w.weight_kg))
    const latest = weights.length ? Number(weights[weights.length - 1].weight_kg) : Number(profile?.weight_kg) || null

    // Enerji dengesi: son 7 günün kayıtlı günleri
    const weekIntake = week.map((d) => intake[d] || 0)
    const weekLogged = week.filter((d) => intake[d])
    const balance = expenditure && weekLogged.length
      ? Math.round(weekLogged.reduce((s, d) => s + intake[d], 0) / weekLogged.length - expenditure)
      : null

    // Hedef ilerlemesi: program başlangıcındaki kilodan hedefe
    let progress = null
    const target = Number(profile?.target_weight_kg)
    if (target && latest && profile?.goal_type !== 'maintain') {
      const startDay = profile?.program_started_at
      const startLog = weights.filter((w) => !startDay || w.logged_at.slice(0, 10) <= startDay).pop()
      const start = startLog ? Number(startLog.weight_kg) : weights[0] ? Number(weights[0].weight_kg) : latest
      const total = start - target
      progress = total === 0 ? 100 : Math.max(0, Math.min(100, Math.round(((start - latest) / total) * 100)))
    }

    return { expenditure, fromData, weekWeights, latest, weekIntake, balance, progress, target }
  }, [meals, weights, profile])

  if (error) return <div className="alert alert-error">{error}</div>
  if (!stats) return null

  return (
    <section className="insights">
      <h2 className="section-heading">Analiz</h2>
      <div className="insight-grid">
        <Link to="/strategy" className="insight-card">
          <div className="insight-head">
            <b>Harcama</b>
            <small>{stats.fromData ? 'Son 14 gün verisi' : 'Formül tahmini'}</small>
          </div>
          <Sparkline values={Array(7).fill(stats.expenditure)} color="var(--c-protein)" />
          <div className="insight-foot">
            <span><b>{stats.expenditure ?? '-'}</b> kcal</span>
            <span className="chev">›</span>
          </div>
        </Link>

        <Link to="/progress" className="insight-card">
          <div className="insight-head">
            <b>Kilo trendi</b>
            <small>Son 7 tartı</small>
          </div>
          <Sparkline values={stats.weekWeights} color="#9b8cf2" />
          <div className="insight-foot">
            <span><b>{stats.latest ?? '-'}</b> kg</span>
            <span className="chev">›</span>
          </div>
        </Link>

        <Link to="/meals" className="insight-card">
          <div className="insight-head">
            <b>Enerji dengesi</b>
            <small>Son 7 gün</small>
          </div>
          {stats.balance === null ? (
            <div className="spark-empty">Yeterli veri yok</div>
          ) : (
            <BalanceBars values={stats.weekIntake} line={stats.expenditure} />
          )}
          <div className="insight-foot">
            <span>
              {stats.balance === null ? '-' : (
                <><b>{Math.abs(stats.balance)}</b> kcal {stats.balance >= 0 ? 'fazla' : 'açık'}</>
              )}
            </span>
            <span className="chev">›</span>
          </div>
        </Link>

        <Link to="/strategy" className="insight-card">
          <div className="insight-head">
            <b>Hedef ilerlemesi</b>
            <small>{stats.target ? `Hedef ${stats.target} kg` : 'Hedef kilo yok'}</small>
          </div>
          <div className="goal-track">
            <div className="goal-fill" style={{ width: `${stats.progress ?? 0}%` }} />
          </div>
          <div className="insight-foot">
            <span><b>{stats.progress ?? '-'}</b> %</span>
            <span className="chev">›</span>
          </div>
        </Link>
      </div>
    </section>
  )
}
