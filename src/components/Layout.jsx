import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const links = [
  { to: '/dashboard', label: 'Ana Sayfa' },
  { to: '/activities', label: 'Aktiviteler' },
  { to: '/meals', label: 'Beslenme' },
  { to: '/strategy', label: 'Strateji' },
  { to: '/goals', label: 'Hedefler' },
  { to: '/progress', label: 'İlerleme' },
  { to: '/devices', label: 'Cihazlar' },
]

export default function Layout() {
  const { profile, isAdmin, signOut } = useAuth()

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
        <Outlet />
      </main>
    </div>
  )
}