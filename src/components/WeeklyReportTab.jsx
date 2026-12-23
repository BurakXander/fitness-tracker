import { useMemo } from 'react'
import { calcMacroTargets, isConfirmedAdult } from '../utils/calculations'
import { computeNutritionAdherence, computePersonalRecords } from '../utils/workoutAnalytics'

const fmtDate = (d) =>
  new Date(d + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })

const daysAgoStr = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('en-CA')
}

// Son 7 günün özet raporu. Yazdır butonu tarayıcının PDF kaydetme penceresini açar.
export default function WeeklyReportTab({ profile, meals, activities, weights, loading }) {
  const adult = isConfirmedAdult(profile)
  // useMemo: aynı veriyle hesap tekrar yapılmaz
  const targets = useMemo(() => calcMacroTargets(profile), [profile])
  const startStr = daysAgoStr(6)
  const todayStr = daysAgoStr(0)

  const nutrition = useMemo(
    () => computeNutritionAdherence(meals, targets, 7),
    [meals, targets]
  )

  const weekActs = useMemo(
    () => activities.filter((a) => a.activity_date >= startStr),
    [activities, startStr]
  )
  const weekMinutes = weekActs.reduce((s, a) => s + Number(a.duration_min || 0), 0)
  const weekBurned = weekActs.reduce((s, a) => s + Number(a.calories_burned || 0), 0)

  const weekWeights = useMemo(
    () => weights.filter((w) => String(w.logged_at).slice(0, 10) >= startStr),
    [weights, startStr]
  )
  // Haftanın ilk ve son tartısı arasındaki fark, en az 2 kayıt gerekir
  const startW = weekWeights.length ? Number(weekWeights[0].weight_kg) : null
  const endW = weekWeights.length ? Number(weekWeights[weekWeights.length - 1].weight_kg) : null
  const weightDelta =
    startW !== null && endW !== null && weekWeights.length >= 2
      ? Math.round((endW - startW) * 10) / 10
      : null

  const topPrs = useMemo(() => computePersonalRecords(weekActs).slice(0, 4), [weekActs])

  if (loading) {
    return (
      <div className="card">
        <p className="empty">Rapor hazırlanıyor...</p>
      </div>
    )
  }

  return (
    <div className="report-sheet">
      <div className="card report-card">
        <div className="list-header">
          <div>
            <h2>Haftalık sağlık özeti</h2>
            <small className="muted">
              {profile?.full_name || 'Kullanıcı'} · {fmtDate(startStr)} – {fmtDate(todayStr)}
            </small>
          </div>
          <button type="button" className="btn-small no-print" onClick={() => window.print()}>
            🖨️ PDF / Yazdır
          </button>
        </div>

        <div className="tile-row report-tiles">
          <div className="tile">
            <span>Ort. alınan</span>
            <b>{nutrition.loggedDays ? nutrition.avgCalories : '-'} <small>kcal</small></b>
          </div>
          <div className="tile">
            <span>Haftalık spor</span>
            <b>{weekActs.length} <small>· {weekMinutes} dk</small></b>
          </div>
          <div className="tile">
            <span>Yakılan kalori</span>
            <b>{weekBurned} <small>kcal</small></b>
          </div>
          <div className="tile">
            <span>Kilo değişimi</span>
            <b>
              {weightDelta === null ? (endW ? `${endW}` : '-') : `${weightDelta > 0 ? '+' : ''}${weightDelta}`}
              {' '}<small>kg</small>
            </b>
          </div>
        </div>

        <h3 className="sub-heading">Beslenme ve makro uyumu (son 7 gün)</h3>
        {nutrition.loggedDays === 0 ? (
          <p className="empty">Son 7 günde kayıtlı öğün bulunamadı.</p>
        ) : (
          <>
            <div className="macro-split-bar" aria-label="Makro dağılımı">
              <span style={{ width: `${nutrition.macroSplit.proteinPct}%`, background: 'var(--c-protein)' }} />
              <span style={{ width: `${nutrition.macroSplit.fatPct}%`, background: 'var(--c-fat)' }} />
              <span style={{ width: `${nutrition.macroSplit.carbsPct}%`, background: 'var(--c-carbs)' }} />
            </div>
            <div className="report-macros">
              <span><i className="dot" style={{ background: 'var(--c-protein)' }} /> Protein: <b>{nutrition.avgProtein} g</b> (%{nutrition.macroSplit.proteinPct})</span>
              <span><i className="dot" style={{ background: 'var(--c-fat)' }} /> Yağ: <b>{nutrition.avgFat} g</b> (%{nutrition.macroSplit.fatPct})</span>
              <span><i className="dot" style={{ background: 'var(--c-carbs)' }} /> Karb.: <b>{nutrition.avgCarbs} g</b> (%{nutrition.macroSplit.carbsPct})</span>
            </div>

            {/* Kalori hedefleri yalnızca yetişkin kullanıcılara gösterilir */}
            {adult && targets && (
              <div className="plan-summary report-adherence">
                <div><span>Kayıt girilen gün</span><b>{nutrition.loggedDays} / 7 gün</b></div>
                <div><span>Kalori hedefine uyum (±%12)</span><b>{nutrition.calorieHitDays} / {nutrition.loggedDays} gün (%{nutrition.adherencePct})</b></div>
                <div><span>Protein hedefine ulaşma (≥%90)</span><b>{nutrition.proteinHitDays} / {nutrition.loggedDays} gün</b></div>
                <div><span>Günlük hedefler</span><b>{targets.calories} kcal · {targets.protein}P {targets.fat}Y {targets.carbs}K</b></div>
              </div>
            )}
          </>
        )}

        {topPrs.length > 0 && (
          <>
            <h3 className="sub-heading">Bu haftanın öne çıkan ağırlık kayıtları</h3>
            <div className="plan-summary">
              {topPrs.map((p) => (
                <div key={p.name}>
                  <span>{p.name}</span>
                  <b>{p.bestWeight > 0 ? `${p.bestWeight} kg × ${p.bestWeightReps} (1RM ≈ ${p.bestOneRM} kg)` : `${p.totalSets} set`}</b>
                </div>
              ))}
            </div>
          </>
        )}

        <small className="muted report-note">
          Bu özet uygulamadaki kişisel kayıtlardan hesaplanan tahmini değerler içerir; tıbbi tavsiye değildir.
        </small>
      </div>
    </div>
  )
}
