import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { calcMacroTargets, isCheckinDue, isConfirmedAdult } from '../utils/calculations'
import NutritionCard from '../components/NutritionCard'
import InsightsGrid from '../components/InsightsGrid'
import StreakCard from '../components/StreakCard'

// en-CA biçimi YYYY-AA-GG verir, veritabanındaki tarihlerle doğrudan karşılaştırılır
const fmt = (d) => d.toLocaleDateString('en-CA')
const today = () => fmt(new Date())
const weekAgo = () => {
  const d = new Date()
  d.setDate(d.getDate() - 6)
  return fmt(d)
}

// Vücut kitle indeksi: kilo / boy² (boy metre cinsinden)
const bmiInfo = (w, h) => {
  if (!w || !h) return null
  const bmi = w / Math.pow(h / 100, 2)
  let label = 'Normal'
  if (bmi < 18.5) label = 'Zayıf'
  else if (bmi >= 25 && bmi < 30) label = 'Fazla kilolu'
  else if (bmi >= 30) label = 'Obez'
  return { value: bmi.toFixed(1), label }
}

const greeting = () => {
  const h = new Date().getHours()
  if (h < 12) return 'Günaydın'
  if (h < 18) return 'İyi günler'
  return 'İyi akşamlar'
}

// Giriş sonrası açılan özet sayfası
export default function Dashboard() {
  const { user, profile } = useAuth()
  const [data, setData] = useState({ acts: [], goals: [], advice: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      // Üç sorgu aynı anda gönderilir, hepsi bitince sayfa çizilir
      const [a, g, v] = await Promise.all([
        supabase.from('activities').select('calories_burned, activity_date').eq('user_id', user.id).gte('activity_date', weekAgo()),
        supabase.from('goals').select('*').eq('user_id', user.id).eq('status', 'active'),
        supabase.from('advice').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(3),
      ])
      const err = a.error || g.error || v.error
      if (err) setError('Ana sayfa verileri yüklenemedi: ' + err.message)
      else setData({ acts: a.data, goals: g.data, advice: v.data })
      setLoading(false)
    }
    load()
  }, [user.id])

  const burnedToday = data.acts
    .filter((x) => x.activity_date === today())
    .reduce((s, x) => s + x.calories_burned, 0)
  const weekWorkouts = data.acts.length
  // Süresi dolan hedef varsa uyarı kutusu çıkar
  const overdue = data.goals.filter((g) => g.deadline && g.deadline < today()).length
  const adult = isConfirmedAdult(profile)
  const bmi = adult ? bmiInfo(Number(profile?.weight_kg), Number(profile?.height_cm)) : null
  const macroTargets = calcMacroTargets(profile)
  const firstName = (profile?.full_name || '').split(' ')[0]
  // VKİ ve kalori önerileri yalnızca yetişkinlere gösterilir
  const checkinDue = adult && profile?.program_started_at && isCheckinDue(profile)

  return (
    <div className="dashboard">
      <div className="dash-head">
        <h1>Ana Sayfa</h1>
        <p className="muted">{greeting()}{firstName ? `, ${firstName}` : ''}</p>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      {/* Uyarı ve yönlendirme kutuları, yalnızca gerektiğinde görünür */}
      {(!profile?.height_cm || !profile?.weight_kg) && (
        <div className="alert alert-warning">
          ⚠️ Boy ve kilo bilgilerin eksik. <Link to="/profile">Profilini tamamla</Link>, hesaplar daha doğru olsun.
        </div>
      )}

      {adult && !profile?.program_started_at && (
        <Link to="/strategy" className="dash-banner">
          <div>
            <b>Programını oluştur</b>
            <span>Hedefini seç, kalori ve makro hedeflerin sana göre hesaplansın.</span>
          </div>
          <span className="chev">›</span>
        </Link>
      )}

      {checkinDue && (
        <Link to="/strategy" className="dash-banner">
          <div>
            <b>Haftalık check-in zamanı</b>
            <span>Kilo trendine göre kalori hedefini güncelle.</span>
          </div>
          <span className="chev">›</span>
        </Link>
      )}

      {overdue > 0 && (
        <div className="alert alert-warning">
          ⚠️ {overdue} hedefinin süresi doldu. <Link to="/goals">Hedeflere git</Link>
        </div>
      )}

      <NutritionCard targets={macroTargets} />
      {macroTargets?.estimated && (
        <small className="muted">Hedefler eksik profil bilgileriyle varsayılan değerlerden tahmin edilmiştir. <Link to="/profile">Profilini tamamla.</Link></small>
      )}
      <InsightsGrid />
      <StreakCard />

      {!loading && !error && (
        <>
          <section className="insights">
            <h2 className="section-heading">Aktivite ve hedefler</h2>
            <div className="tile-row">
              <Link to="/activities" className="tile">
                <span>Bugün yakılan</span>
                <b>{burnedToday} <small>kcal</small></b>
              </Link>
              <Link to="/activities" className="tile">
                <span>Haftalık antrenman</span>
                <b>{weekWorkouts}</b>
              </Link>
              <Link to="/goals" className="tile">
                <span>Aktif hedef</span>
                <b>{data.goals.length}</b>
              </Link>
              <Link to="/profile" className="tile">
                <span>Vücut kitle indeksi</span>
                <b>{bmi ? bmi.value : '-'} {bmi && <small>{bmi.label}</small>}</b>
              </Link>
            </div>
          </section>

          <section className="insights">
            <h2 className="section-heading">Koçundan tavsiyeler</h2>
            <div className="card advice-card">
              {data.advice.length === 0 ? (
                <p className="empty">Henüz sana özel bir tavsiye yok.</p>
              ) : (
                data.advice.map((a) => (
                  <div className="advice-row" key={a.id}>
                    <span className="advice-icon">💬</span>
                    <div>
                      <p>{a.message}</p>
                      <small className="muted">{new Date(a.created_at).toLocaleDateString('tr-TR')}</small>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
