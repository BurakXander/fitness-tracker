import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { isConfirmedAdult } from '../utils/calculations'

const links = [
  { to: '/dashboard', label: 'Ana Sayfa' },
  { to: '/activities', label: 'Aktiviteler' },
  { to: '/meals', label: 'Beslenme' },
  { to: '/strategy', label: 'Strateji' },
  { to: '/goals', label: 'Hedefler' },
  { to: '/progress', label: 'İlerleme' },
  { to: '/devices', label: 'Cihazlar' },
]

// Mobil alt menüde "Diğer" altında kalan sayfalar
const moreLinks = [
  { to: '/activities', label: 'Aktiviteler', icon: '🏃' },
  { to: '/goals', label: 'Hedefler', icon: '🎯' },
  { to: '/progress', label: 'İlerleme', icon: '📈' },
  { to: '/devices', label: 'Cihazlar', icon: '⌚' },
  { to: '/profile', label: 'Profil', icon: '👤' },
]

const MORE_PATHS = [...moreLinks.map((l) => l.to), '/admin']

export default function Layout() {
  const { profile, isAdmin, signOut } = useAuth()
  const [moreOpen, setMoreOpen] = useState(false)
  const { pathname } = useLocation()
  const close = () => setMoreOpen(false)

  return (
    <div>
      <nav className="navbar">
        <span className="brand">💪 FitTrack</span>
        <div className="nav-links">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to}>{l.label}</NavLink>
          ))}
          {isAdmin && <NavLink to="/admin">Admin Paneli</NavLink>}
        </div>
        <div className="nav-user">
          <NavLink to="/profile" className="profile-link">👤 {profile?.full_name || 'Profil'}</NavLink>
          <button className="btn-small" onClick={signOut}>Çıkış</button>
        </div>
      </nav>

      <main className="content">
        <div className="alert alert-warning" role="note">
          Kalori, yakılan enerji ve VKİ değerleri tahmindir; tıbbi tavsiye değildir. Kişisel değerlendirme için bir doktora veya diyetisyene danış.
          {!isConfirmedAdult(profile) && (
            <> Doğum yılından yetişkinlik kesinleşmediğinde yetişkinlere yönelik hedefler ve VKİ gösterilmez. Doğum günü kaydedilmediği için 18 yaşına girilen yıl da buna dahildir. <Link to="/profile">Profilini kontrol et.</Link></>
          )}
        </div>
        <Outlet />
      </main>

      <nav className="bottom-nav" aria-label="Alt menü">
        <NavLink to="/dashboard" onClick={close}>
          <span className="bn-icon">▦</span>
          <span>Ana Sayfa</span>
        </NavLink>
        <NavLink to="/meals" onClick={close}>
          <span className="bn-icon">🍎</span>
          <span>Beslenme</span>
        </NavLink>
        <Link to="/meals?add=1" className="bn-add" aria-label="Yiyecek ekle" onClick={close}>+</Link>
        <NavLink to="/strategy" onClick={close}>
          <span className="bn-icon">◎</span>
          <span>Strateji</span>
        </NavLink>
        <button
          type="button"
          className={moreOpen || MORE_PATHS.includes(pathname) ? 'active' : ''}
          onClick={() => setMoreOpen((o) => !o)}
        >
          <span className="bn-icon">⋯</span>
          <span>Diğer</span>
        </button>
      </nav>

      {moreOpen && (
        <div className="sheet-backdrop more-backdrop" onClick={close}>
          <div className="sheet more-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="more-grid">
              {moreLinks.map((l) => (
                <Link key={l.to} to={l.to} className="more-item" onClick={close}>
                  <span>{l.icon}</span>
                  {l.label}
                </Link>
              ))}
              {isAdmin && (
                <Link to="/admin" className="more-item" onClick={close}>
                  <span>🛡️</span>
                  Admin Paneli
                </Link>
              )}
            </div>
            <button type="button" className="btn-secondary btn-block" onClick={signOut}>
              Çıkış yap
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
