import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { GOAL_TYPES, DIET_STYLES, calcMacroTargets, isConfirmedAdult } from '../utils/calculations'
import CheckinCard from '../components/CheckinCard'

const STEPS = ['Hedef', 'Hız', 'Diyet', 'Özet']

const RATES = {
  lose: [0.25, 0.5, 0.75, 1],
  gain: [0.25, 0.5],
}

const RATE_NOTES = {
  0.25: 'Yavaş ve kolay',
  0.5: 'Önerilen',
  0.75: 'Hızlı',
  1: 'Çok hızlı, zorlayıcı',
}

const GOAL_NOTES = {
  lose: 'Kalori açığıyla yağ kaybı',
  maintain: 'Mevcut kilonu koru',
  gain: 'Kontrollü kalori fazlası',
}

const DIET_NOTES = {
  balanced: 'Karbonhidrat, yağ ve protein dengeli',
  low_fat: 'Yağ daha az, karbonhidrat daha çok',
  low_carb: 'Yağ daha çok, karbonhidrat daha az',
  high_protein: 'Kas korumak için daha çok protein',
}

export default function Strategy() {
  const { user, profile, refreshProfile } = useAuth()
  const formFromProfile = () => ({
    goal_type: profile?.goal_type || 'maintain',
    target_weight_kg: profile?.target_weight_kg ?? '',
    weekly_rate_kg: Number(profile?.weekly_rate_kg) || 0.5,
    diet_style: profile?.diet_style || 'balanced',
  })

  // Program bir kez kaydedildiyse sihirbaz yerine özet gösterilir
  const hasProgram = Boolean(profile?.program_started_at)
  const [editing, setEditing] = useState(false)
  const showWizard = !hasProgram || editing

  const [step, setStep] = useState(0)
  const [form, setForm] = useState(formFromProfile)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  const isMaintain = form.goal_type === 'maintain'
  const currentWeight = Number(profile?.weight_kg) || null
  const missingProfile = !profile?.weight_kg || !profile?.height_cm || !profile?.birth_year || !profile?.gender

  // Seçimlere göre canlı önizleme
  const preview = useMemo(
    () =>
      calcMacroTargets({
        ...profile,
        ...form,
        weekly_rate_kg: isMaintain ? 0 : form.weekly_rate_kg,
      }),
    [profile, form, isMaintain]
  )

  // Hedef kiloya kaç haftada ulaşılır
  const weeksToGoal = useMemo(() => {
    const target = Number(form.target_weight_kg)
    if (isMaintain || !target || !currentWeight || !form.weekly_rate_kg) return null
    return Math.ceil(Math.abs(currentWeight - target) / form.weekly_rate_kg)
  }, [form, isMaintain, currentWeight])

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  const chooseGoal = (goal) => {
    const rates = RATES[goal]
    setForm((f) => ({
      ...f,
      goal_type: goal,
      weekly_rate_kg: rates && !rates.includes(f.weekly_rate_kg) ? 0.5 : f.weekly_rate_kg,
    }))
  }

  // Adım geçişlerinde kontrol
  const validate = () => {
    if (step === 1 && !isMaintain) {
      const target = Number(form.target_weight_kg)
      if (form.target_weight_kg === '') return 'Hedef kilonu gir.'
      if (!(target >= 30 && target <= 300)) return 'Hedef kilo 30 ile 300 kg arasında olmalı.'
      if (currentWeight && form.goal_type === 'lose' && target >= currentWeight)
        return `Kilo vermek için hedef, şu anki kilondan (${currentWeight} kg) az olmalı.`
      if (currentWeight && form.goal_type === 'gain' && target <= currentWeight)
        return `Kilo almak için hedef, şu anki kilondan (${currentWeight} kg) fazla olmalı.`
    }
    return null
  }

  const next = () => {
    const e = validate()
    setError(e)
    if (!e) setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }

  const back = () => {
    setError(null)
    setStep((s) => Math.max(0, s - 1))
  }

  const save = async () => {
    setSaving(true)
    const { error: err } = await supabase
      .from('profiles')
      .update({
        goal_type: form.goal_type,
        target_weight_kg: isMaintain || form.target_weight_kg === '' ? null : Number(form.target_weight_kg),
        weekly_rate_kg: isMaintain ? 0 : form.weekly_rate_kg,
        diet_style: form.diet_style,
        program_started_at: profile?.program_started_at || new Date().toLocaleDateString('en-CA'),
      })
      .eq('id', user.id)
    setSaving(false)

    if (err) {
      setError('Program kaydedilemedi: ' + err.message)
      return
    }
    await refreshProfile()
    setEditing(false)
    setStep(0)
  }

  const startEdit = () => {
    setForm(formFromProfile())
    setStep(0)
    setError(null)
    setEditing(true)
  }

  const cancelEdit = () => {
    setForm(formFromProfile())
    setError(null)
    setEditing(false)
  }

  if (!isConfirmedAdult(profile)) {
    return (
      <div className="strategy-page">
        <h1>Strateji</h1>
        <div className="alert alert-warning">
          Yetişkinlere yönelik kalori ve makro programı, yaş doğum yılından kesinleşmediğinde kullanılamaz.
          Beslenme ve kilo hedefleri için bir doktora veya diyetisyene danış. <Link to="/profile">Profilini kontrol et</Link>.
        </div>
      </div>
    )
  }

  return (
    <div className="strategy-page">
      <h1>Strateji</h1>
      <p className="muted">
        {showWizard
          ? 'Hedefini seç, kalori ve makro hedeflerin buna göre hesaplansın.'
          : 'Mevcut programın ve haftalık check-in.'}
      </p>

      {missingProfile && (
        <div className="alert alert-warning">
          Boy, kilo, doğum yılı ve cinsiyet eksik. Hesaplama tahmini olacak.{' '}
          <Link to="/profile">Profilini doldur</Link>
        </div>
      )}

      {!showWizard && (
        <>
          <div className="card">
            <div className="list-header">
              <h2>Programın</h2>
              <button type="button" className="btn-small btn-secondary" onClick={startEdit}>
                Programı düzenle
              </button>
            </div>
            <div className="plan-summary">
              <div><span>Hedef</span><b>{(GOAL_TYPES[form.goal_type] ?? GOAL_TYPES.maintain).label}</b></div>
              {!isMaintain && (
                <>
                  <div><span>Hedef kilo</span><b>{form.target_weight_kg} kg</b></div>
                  <div><span>Hız</span><b>{form.weekly_rate_kg} kg / hafta</b></div>
                </>
              )}
              <div><span>Diyet</span><b>{(DIET_STYLES[form.diet_style] ?? DIET_STYLES.balanced).label}</b></div>
              {weeksToGoal && <div><span>Tahmini kalan süre</span><b>{weeksToGoal} hafta</b></div>}
            </div>
          </div>
          <CheckinCard />
        </>
      )}

      {showWizard && (
      <>
      <div className="stepper">
        {STEPS.map((s, i) => (
          <div key={s} className={`step-dot ${i === step ? 'current' : ''} ${i < step ? 'done' : ''}`}>
            <span>{i + 1}</span>
            <small>{s}</small>
          </div>
        ))}
      </div>

      <div className="card strategy-card">
        {step === 0 && (
          <>
            <h2>Hedefin ne?</h2>
            <div className="choice-grid">
              {Object.entries(GOAL_TYPES).map(([key, g]) => (
                <button
                  key={key}
                  type="button"
                  className={`choice ${form.goal_type === key ? 'active' : ''}`}
                  onClick={() => chooseGoal(key)}
                >
                  <b>{g.label}</b>
                  <small>{GOAL_NOTES[key]}</small>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 1 && isMaintain && (
          <>
            <h2>Kilonu koruyorsun</h2>
            <p className="muted">
              Kalori hedefin idame seviyende kalacak. Bu adımda seçilecek bir şey yok.
            </p>
          </>
        )}

        {step === 1 && !isMaintain && (
          <>
            <h2>Hedef kilo ve hız</h2>
            <div className="field">
              <label htmlFor="target">
                Hedef kilo (kg){currentWeight ? ` · şu an ${currentWeight} kg` : ''}
              </label>
              <input
                id="target"
                type="number"
                step="0.1"
                value={form.target_weight_kg}
                className={error ? 'invalid' : ''}
                onChange={(e) => set('target_weight_kg', e.target.value)}
              />
            </div>
            <label>Haftalık değişim</label>
            <div className="choice-grid">
              {RATES[form.goal_type].map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`choice ${form.weekly_rate_kg === r ? 'active' : ''}`}
                  onClick={() => set('weekly_rate_kg', r)}
                >
                  <b>{r} kg / hafta</b>
                  <small>{RATE_NOTES[r]}</small>
                </button>
              ))}
            </div>
            {weeksToGoal && (
              <p className="muted">Bu hızla hedefine yaklaşık {weeksToGoal} haftada ulaşırsın.</p>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <h2>Diyet stili</h2>
            <div className="choice-grid">
              {Object.entries(DIET_STYLES).map(([key, d]) => (
                <button
                  key={key}
                  type="button"
                  className={`choice ${form.diet_style === key ? 'active' : ''}`}
                  onClick={() => set('diet_style', key)}
                >
                  <b>{d.label}</b>
                  <small>{DIET_NOTES[key]}</small>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2>Programın</h2>
            <div className="plan-summary">
              <div><span>Hedef</span><b>{(GOAL_TYPES[form.goal_type] ?? GOAL_TYPES.maintain).label}</b></div>
              {!isMaintain && (
                <>
                  <div><span>Hedef kilo</span><b>{form.target_weight_kg} kg</b></div>
                  <div><span>Hız</span><b>{form.weekly_rate_kg} kg / hafta</b></div>
                </>
              )}
              <div><span>Diyet</span><b>{(DIET_STYLES[form.diet_style] ?? DIET_STYLES.balanced).label}</b></div>
              {weeksToGoal && <div><span>Tahmini süre</span><b>{weeksToGoal} hafta</b></div>}
            </div>
          </>
        )}

        {error && <div className="field-error">{error}</div>}

        <div className="btn-row">
          {editing && step === 0 && (
            <button type="button" className="btn-secondary" onClick={cancelEdit}>Vazgeç</button>
          )}
          {step > 0 && (
            <button type="button" className="btn-secondary" onClick={back}>Geri</button>
          )}
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={next}>Devam</button>
          ) : (
            <button type="button" onClick={save} disabled={saving}>
              {saving ? 'Kaydediliyor...' : 'Programı kaydet'}
            </button>
          )}
        </div>
      </div>
      </>
      )}

      <div className="card">
        <h2>Günlük hedeflerin</h2>
        <div className="stats">
          <div><b style={{ color: 'var(--c-kcal)' }}>{preview.calories}</b><span>kcal</span></div>
          <div><b style={{ color: 'var(--c-protein)' }}>{preview.protein} g</b><span>Protein</span></div>
          <div><b style={{ color: 'var(--c-fat)' }}>{preview.fat} g</b><span>Yağ</span></div>
          <div><b style={{ color: 'var(--c-carbs)' }}>{preview.carbs} g</b><span>Karbonhidrat</span></div>
        </div>
        <small className="muted">
          İdame: {preview.maintenance} kcal
          {preview.adjustment !== 0 && ` · günlük ${preview.adjustment > 0 ? '+' : ''}${preview.adjustment} kcal`}
          {preview.checkin !== 0 && ` (check-in: ${preview.checkin > 0 ? '+' : ''}${preview.checkin})`}
        </small>
        <small className="muted">Kalori ve makro değerleri tahmindir; tıbbi tavsiye değildir.</small>
        {preview.limited && (
          <div className="alert alert-warning">
            Seçtiğin hız nedeniyle hedef, uygulamanın hesaplama sınırına ayarlandı. Bu sınırın senin için güvenli olduğu garanti edilemez; bir uzmana danış.
          </div>
        )}
      </div>
    </div>
  )
}
