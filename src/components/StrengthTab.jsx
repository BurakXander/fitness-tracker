import { useMemo, useState } from 'react'
import BarChart from './charts/BarChart'
import LineChart from './charts/LineChart'
import {
  computeMuscleGroupSets,
  computePersonalRecords,
  computeStrengthSummary,
} from '../utils/workoutAnalytics'

// Grafiklerde gösterilecek seriler: veri alanı, görünen ad ve renk
const GROUP_SERIES = [{ key: 'sets', name: 'Toplam set', color: '#9b8cf2' }]
const PROGRESS_SERIES = [
  { key: 'kg', name: 'Kaldırılan', color: '#5b8def', width: 2, dots: 3 },
  { key: 'oneRM', name: 'Tahmini 1RM', color: '#f2805a', width: 3, dots: 3 },
]

const shortDate = (s) =>
  new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

// İlerleme sayfasının Güç sekmesi: kas grubu dağılımı, 1RM gelişimi ve rekorlar
export default function StrengthTab({ activities, loading, rangeLabel }) {
  const prs = useMemo(() => computePersonalRecords(activities), [activities])
  const groups = useMemo(() => computeMuscleGroupSets(activities), [activities])
  const groupChart = groups.map((g) => ({ label: g.group, sets: g.sets }))
  const summary = useMemo(() => computeStrengthSummary(activities), [activities])
  const [selectedName, setSelectedName] = useState('')

  // Aralık değişince seçili hareket listede kalmayabilir, o zaman ilk hareket gösterilir
  const activeName =
    prs.some((p) => p.name === selectedName) ? selectedName : (prs[0]?.name || '')
  const activePr = prs.find((p) => p.name === activeName) || null
  const progression = activePr
    ? activePr.history.map((h) => ({
        label: shortDate(h.date),
        kg: h.kg,
        oneRM: h.oneRM,
      }))
    : []

  if (loading) {
    return (
      <div className="card chart-card">
        <p className="empty">Yükleniyor...</p>
      </div>
    )
  }

  if (summary.sessions === 0) {
    return (
      <div className="card chart-card">
        <p className="empty">
          Bu aralıkta ağırlık antrenmanı yok. Aktiviteler sayfasından set ve ağırlık kaydı ekledikçe rekorların burada görünür.
        </p>
      </div>
    )
  }

  return (
    <>
      <div className="card chart-card">
        <div className="headline">
          <div><span>Antrenman</span><b>{summary.sessions}</b></div>
          <div><span>Toplam set</span><b>{summary.totalSets}</b></div>
          <div><span>Toplam hacim</span><b>{summary.totalVolume.toLocaleString('tr-TR')} <small>kg</small></b></div>
        </div>
        <small className="muted">{rangeLabel}</small>

        {groups.length > 0 && (
          <>
            <h2 className="sub-heading">Kas grubu set dağılımı</h2>
            <BarChart data={groupChart} series={GROUP_SERIES} title="Kas grubuna göre set sayısı" allLabels />
          </>
        )}
      </div>

      {prs.length > 0 && (
        <div className="card chart-card">
          <h2>Hareket gelişimi (Tahmini 1RM)</h2>
          <div className="chip-scroll">
            {prs.map((p) => (
              <button
                key={p.name}
                type="button"
                className={`chip ${activeName === p.name ? 'active' : ''}`}
                onClick={() => setSelectedName(p.name)}
              >
                {p.name}
              </button>
            ))}
          </div>

          {progression.length < 2 ? (
            <p className="empty">Gelişim grafiği için bu harekette en az 2 kayıt gerekli.</p>
          ) : (
            <>
              <LineChart data={progression} series={PROGRESS_SERIES} title={`${activeName} gelişimi (kg)`} />
              <div className="legend-card">
                {PROGRESS_SERIES.map((s) => (
                  <span key={s.key}><i className="dot" style={{ background: s.color }} /> {s.name} (kg)</span>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <h2 className="section-heading">Kişisel rekorlar (PR)</h2>
      <div className="card entry-list">
        {prs.map((p) => (
          <div key={p.name} className="pr-row">
            <div className="pr-info">
              <b>{p.name} <span className="badge">{p.group}</span></b>
              <small className="muted">
                {p.sessions} antrenman · {p.totalSets} set
                {p.bestWeightDate ? ` · En iyi: ${shortDate(p.bestWeightDate)}` : ''}
              </small>
            </div>
            <div className="pr-stats">
              <b>{p.bestWeight > 0 ? `${p.bestWeight} kg × ${p.bestWeightReps}` : `${p.totalSets} set`}</b>
              {p.bestOneRM > 0 && <small className="muted">1RM ≈ {p.bestOneRM} kg</small>}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
