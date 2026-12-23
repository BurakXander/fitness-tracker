import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { computeStreakAndHeatmap } from '../utils/streakAnalytics'

const daysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('en-CA')
}

const niceDate = (s) =>
  new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

// Ana sayfadaki alışkanlık serisi: son 28 günün kayıt haritası
export default function StreakCard() {
  const { user } = useAuth()
  const [meals, setMeals] = useState(null)
  const [activities, setActivities] = useState(null)

  useEffect(() => {
    // 27 gün önce + bugün = 28 gün
    const since = daysAgo(27)
    // İki sorgu birbirini beklemeden aynı anda gider
    Promise.all([
      supabase.from('meals').select('meal_date').eq('user_id', user.id).gte('meal_date', since),
      supabase.from('activities').select('activity_date').eq('user_id', user.id).gte('activity_date', since),
    ]).then(([m, a]) => {
      if (!m.error && !a.error) {
        setMeals(m.data || [])
        setActivities(a.data || [])
      }
    })
  }, [user.id])

  const stats = useMemo(() => {
    if (!meals || !activities) return null
    return computeStreakAndHeatmap(meals, activities, 28)
  }, [meals, activities])

  // Veri gelene kadar (veya hata olursa) kart gösterilmez
  if (!stats) return null

  return (
    <section className="insights">
      <div className="list-header streak-head">
        <h2 className="section-heading">Alışkanlık serisi</h2>
        <span className="badge badge-green">🔥 {stats.currentStreak} günlük seri</span>
      </div>
      <div className="card streak-card">
        <div className="heatmap-grid" role="img" aria-label={`Son 28 günde ${stats.activeDays} aktif gün`}>
          {/* Renk koyuluğu o günkü kayıt seviyesini gösterir (lv-0 ... lv-3) */}
          {stats.cells.map((c) => (
            <div
              key={c.date}
              className={`heat-cell lv-${c.level}`}
              title={`${niceDate(c.date)}: ${c.mealCount} öğün, ${c.activityCount} antrenman`}
            />
          ))}
        </div>
        <div className="streak-foot">
          <small className="muted">Son 28 gün: <b>{stats.activeDays}/{stats.totalDays}</b> aktif gün</small>
          <small className="muted">En iyi seri: <b>{stats.bestStreak} gün</b></small>
          <div className="heat-legend">
            <small className="muted">Az</small>
            <i className="heat-cell lv-0" />
            <i className="heat-cell lv-1" />
            <i className="heat-cell lv-2" />
            <i className="heat-cell lv-3" />
            <small className="muted">Çok</small>
          </div>
        </div>
      </div>
    </section>
  )
}
