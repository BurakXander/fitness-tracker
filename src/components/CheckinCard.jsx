import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { calcCheckin, isCheckinDue } from '../utils/calculations'

const fmtKg = (v) => `${v > 0 ? '+' : ''}${v} kg/hafta`
const fmtKcal = (v) => `${v > 0 ? '+' : ''}${v} kcal`

// Haftalık check-in: gerçek kilo değişimine göre kalori hedefini düzeltir
export default function CheckinCard() {
  const { user, profile, refreshProfile } = useAuth()
  const [logs, setLogs] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  // Son 14 günün kilo kayıtları
  useEffect(() => {
    const from = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA')
    supabase
      .from('weight_logs')
      .select('weight_kg, logged_at')
      .eq('user_id', user.id)
      .gte('logged_at', from)
      .order('logged_at', { ascending: true })
      .then(({ data, error: err }) => {
        if (err) setError('Kilo kayıtları yüklenemedi: ' + err.message)
        setLogs(data || [])
      })
  }, [user.id])

  if (!logs) return null

  const due = isCheckinDue(profile)
  const result = calcCheckin(profile, logs)
  const total = Number(profile?.calorie_adjustment) || 0

  const nextDate = () => {
    const d = new Date(profile.last_checkin_at + 'T12:00:00')
    d.setDate(d.getDate() + 7)
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
  }

  // Önerilen düzeltmeyi profile kaydeder
  const apply = async () => {
    setSaving(true)
    setError(null)
    const { error: err } = await supabase
      .from('profiles')
      .update({
        calorie_adjustment: result.newAdjustment,
        last_checkin_at: new Date().toLocaleDateString('en-CA'),
      })
      .eq('id', user.id)
    setSaving(false)
    if (err) setError('Check-in kaydedilemedi: ' + err.message)
    else refreshProfile()
  }

  return (
    <div className="card checkin-card">
      <div className="list-header">
        <h2>Haftalık check-in</h2>
        {total !== 0 && <span className="badge">Toplam düzeltme {fmtKcal(total)}</span>}
      </div>

      {!due && (
        <p className="muted">Bu haftanın check-in'i yapıldı. Sıradaki: {nextDate()}.</p>
      )}

      {due && !result.ready && (
        <p className="muted">
          Check-in için son 14 günde, aralarında en az 7 gün olan 2 kilo kaydı gerekli
          (şu an {logs.length} kayıt var).{' '}
          <Link to="/progress">Kilonu kaydet</Link>
        </p>
      )}

      {due && result.ready && (
        <>
          <div className="plan-summary">
            <div><span>Hedeflenen hız</span><b>{fmtKg(result.expected)}</b></div>
            <div><span>Gerçek hız (son 2 hafta)</span><b>{fmtKg(result.actual)}</b></div>
            <div>
              <span>Önerilen değişim</span>
              <b className={result.change < 0 ? 'text-down' : result.change > 0 ? 'text-up' : ''}>
                {result.change === 0 ? 'Değişiklik yok' : `${fmtKcal(result.change)} / gün`}
              </b>
            </div>
          </div>
          <button type="button" className="btn-block" onClick={apply} disabled={saving}>
            {saving ? 'Kaydediliyor...' : result.change === 0 ? 'Check-in yap' : 'Düzeltmeyi uygula'}
          </button>
        </>
      )}

      {error && <div className="field-error">{error}</div>}
    </div>
  )
}
