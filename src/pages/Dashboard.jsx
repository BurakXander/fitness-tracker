import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { calcMacroTargets } from '../utils/calculations'
import NutritionCard from '../components/NutritionCard'
import InsightsGrid from '../components/InsightsGrid'

const fmt = (d) => d.toLocaleDateString('en-CA')
const today = () => fmt(new Date())
const weekAgo = () => {
  const d = new Date()
  d.setDate(d.getDate() - 6)
  return fmt(d)
}

const bmiInfo = (w, h) => {
  if (!w || !h) return null
  const bmi = w / Math.pow(h / 100, 2)
  let label = 'Normal'
  if (bmi < 18.5) label = 'Zayıf'
  else if (bmi >= 25 && bmi < 30) label = 'Fazla kilolu'
  else if (bmi >= 30) label = 'Obez'
  return { value: bmi.toFixed(1), label }
}

export default function Dashboard() {
  const { user, profile, isAdmin } = useAuth()
  const [data, setData] = useState({ meals: [], acts: [], goals: [], advice: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      const [m, a, g, v] = await Promise.all([
        supabase.from('meals').select('calories').eq('user_id', user.id).eq('meal_date', today()),
        supabase.from('activities').select('calories_burned, activity_date').eq('user_id', user.id).gte('activity_date', weekAgo()),
        supabase.from('goals').select('*').eq('user_id', user.id).eq('status', 'active'),
        supabase.from('advice').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(5),
      ])
      setData({ meals: m.data || [], acts: a.data || [], goals: g.data || [], advice: v.data || [] })
      setLoading(false)
    }
    load()
  }, [user.id])

  const eaten = data.meals.reduce((s, x) => s + x.calories, 0)
  const burnedToday = data.acts
    .filter((x) => x.activity_date === today())
    .reduce((s, x) => s + x.calories_burned, 0)
  const weekWorkouts = data.acts.length
  const overdue = data.goals.filter((g) => g.deadline && g.deadline < today()).length
  const bmi = bmiInfo(Number(profile?.weight_kg), Number(profile?.height_cm))

  return (
    <div>
      <h1>Hoş geldin, {profile?.full_name || 'Kullanıcı'} 👋</h1>
      <p>Rolün: <b>{isAdmin ? 'Admin' : 'Kullanıcı'}</b></p>

      {!profile?.height_cm || !profile?.weight_kg ? (
        <div className="alert alert-warning">
          ⚠️ Boy ve kilo bilgilerin eksik. <Link to="/profile">Profilini tamamla</Link>, kalori hesapları ve VKİ daha doğru olsun.
        </div>
      ) : null}

      {loading ? (
        <p>Yükleniyor...</p>
      ) : (
        <>
          <NutritionCard targets={calcMacroTargets(profile)} />
          <InsightsGrid />

          <div className="summary-grid">
            <div className="card summary-card">
              <span>Bugün alınan</span>
              <b>{eaten} kcal</b>
              <Link to="/meals">Yemek ekle →</Link>
            </div>
            <div className="card summary-card">
              <span>Bugün yakılan</span>
              <b>{burnedToday} kcal</b>
              <Link to="/activities">Aktivite ekle →</Link>
            </div>
            <div className="card summary-card">
              <span>Son 7 gün antrenman</span>
              <b>{weekWorkouts}</b>
              <Link to="/progress">Raporları gör →</Link>
            </div>
            <div className="card summary-card">
              <span>Aktif hedef</span>
              <b>{data.goals.length}</b>
              <Link to="/goals">
                {overdue > 0 ? `${overdue} hedefin süresi doldu →` : 'Hedeflere git →'}
              </Link>
            </div>
            <div className="card summary-card">
              <span>Vücut kitle indeksi</span>
              <b>{bmi ? bmi.value : '-'}</b>
              <small className="muted">{bmi ? bmi.label : 'Boy ve kilo girilmemiş'}</small>
            </div>
          </div>
          <div className="card">
            <h2>💬 Koçundan Tavsiyeler</h2>
            {data.advice.length === 0 ? (
              <p className="empty">Henüz sana özel bir tavsiye yok.</p>
            ) : (
              data.advice.map((a) => (
                <div className="advice-item" key={a.id}>
                  <div>
                    <small className="muted">{new Date(a.created_at).toLocaleDateString('tr-TR')}</small>
                    <p>{a.message}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}