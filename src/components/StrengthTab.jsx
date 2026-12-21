import { useMemo, useState } from 'react'
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip,
} from 'recharts'
import {
  computeMuscleGroupSets,
  computePersonalRecords,
  computeStrengthSummary,
} from '../utils/workoutAnalytics'

const C = { trend: '#9b8cf2', burn: '#f2805a', kcal: '#5b8def', grid: '#2e2e33' }
const tooltipStyle = {
  contentStyle: { background: '#27272b', border: '1px solid #2e2e33', borderRadius: 12 },
  labelStyle: { color: '#f4f4f5' },
}

const shortDate = (s) =>
  new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

export default function StrengthTab({ activities, loading, rangeLabel }) {
  const prs = useMemo(() => computePersonalRecords(activities), [activities])
  const groups = useMemo(() => computeMuscleGroupSets(activities), [activities])
  const summary = useMemo(() => computeStrengthSummary(activities), [activities])
  const [selectedName, setSelectedName] = useState('')

  const activeName =
    prs.some((p) => p.name === selectedName) ? selectedName : (prs[0]?.name || '')
  const activePr = prs.find((p) => p.name === activeName) || null
  const progression = activePr
    ? activePr.history.map((h) => ({
        date: shortDate(h.date),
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
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groups} margin={{ top: 10, right: 0, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke={C.grid} vertical={false} strokeDasharray="4 4" />
                  <XAxis dataKey="group" tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 12 }} />
                  <YAxis orientation="right" tickLine={false} axisLine={false} width={40} allowDecimals={false} />
                  <Tooltip {...tooltipStyle} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                  <Bar dataKey="sets" name="Toplam set" fill={C.trend} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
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
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={progression} margin={{ top: 10, right: 0, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke={C.grid} vertical={false} strokeDasharray="4 4" />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={20} />
                  <YAxis orientation="right" domain={['dataMin - 5', 'dataMax + 5']} tickLine={false} axisLine={false} width={44} />
                  <Tooltip {...tooltipStyle} />
                  <Line type="monotone" dataKey="kg" name="Kaldırılan (kg)" stroke={C.kcal} strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="oneRM" name="Tahmini 1RM (kg)" stroke={C.burn} strokeWidth={3} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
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
