// Giriş / kayıt ekranlarının sol tanıtım paneli (mobilde gizlenir)
const FEATURES = [
  { icon: '🎯', title: 'Sana özel hedefler', text: 'Hedefine göre kalori ve makro hesabı' },
  { icon: '📈', title: 'Kilo trendi', text: 'Haftalık check-in ile otomatik ayar' },
  { icon: '⌚', title: 'Cihaz senkronizasyonu', text: 'Fitbit, Apple Watch, Garmin ve daha fazlası' },
]

export default function AuthBrand() {
  return (
    <aside className="auth-brand" aria-hidden="true">
      <div className="auth-logo">💪 FitTrack</div>
      <h2>Beslenmeni, antrenmanını ve kilonu tek yerde takip et.</h2>

      <div className="brand-preview">
        <div className="brand-ring">
          <b>1640</b>
          <span>/ 2128 kcal</span>
        </div>
        <div className="brand-macros">
          <div><i style={{ background: 'var(--c-protein)', width: '78%' }} /><span>Protein</span></div>
          <div><i style={{ background: 'var(--c-fat)', width: '62%' }} /><span>Yağ</span></div>
          <div><i style={{ background: 'var(--c-carbs)', width: '70%' }} /><span>Karbonhidrat</span></div>
        </div>
      </div>

      <ul className="brand-features">
        {FEATURES.map((f) => (
          <li key={f.title}>
            <span>{f.icon}</span>
            <div>
              <b>{f.title}</b>
              <small>{f.text}</small>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  )
}
