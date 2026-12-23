const GOAL_LABELS = { lose: 'Kilo ver', maintain: 'Kilonu koru', gain: 'Kilo al' }

const shortDate = (s) =>
  new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

// Koç panelinde tek bir danışanın özeti. Karta basınca son antrenmanları açılır.
export default function ClientCard({ client, activities, open, onToggle, onAdvise }) {
  const minutes = activities.reduce((sum, a) => sum + Number(a.duration_min || 0), 0)
  const kcal = activities.reduce((sum, a) => sum + Number(a.calories_burned || 0), 0)
  const last = activities[0] // liste yeniden eskiye sıralı gelir

  return (
    <div className="client-card">
      <button type="button" className="client-main" onClick={onToggle} aria-expanded={open}>
        <div className="admin-info">
          <b>
            {client.full_name || client.email}
            {!last && <span className="badge badge-warn">30 gündür kayıt yok</span>}
          </b>
          <span className="muted">
            {client.weight_kg ? `${client.weight_kg} kg` : 'Kilo girilmemiş'}
            {client.program_started_at
              ? ` · ${GOAL_LABELS[client.goal_type] ?? 'Program'}${client.target_weight_kg ? ` (hedef ${client.target_weight_kg} kg)` : ''}`
              : ' · Program yok'}
          </span>
          <small className="muted">
            Son 30 gün: {activities.length} antrenman · {minutes} dk · {kcal} kcal
          </small>
        </div>
        <span className="chev">{open ? '⌃' : '⌄'}</span>
      </button>

      {open && (
        <div className="client-detail">
          {activities.length === 0 ? (
            <p className="muted">Gösterilecek antrenman yok.</p>
          ) : (
            activities.slice(0, 5).map((a) => (
              <div className="client-activity" key={a.id}>
                <span>{shortDate(a.activity_date)}</span>
                <b>{a.type}</b>
                <span>{a.duration_min} dk · {a.calories_burned} kcal</span>
              </div>
            ))
          )}
          <button type="button" className="btn-small" onClick={onAdvise}>💬 Tavsiye yaz</button>
        </div>
      )}
    </div>
  )
}
