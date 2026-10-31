import { useAuth } from '../context/AuthContext'

export default function Dashboard() {
  const { profile, isAdmin, signOut } = useAuth()

  return (
    <div className="center-screen">
      <h1>Hoş geldin, {profile?.full_name || 'Kullanıcı'} 👋</h1>
      <p>Rolün: <b>{isAdmin ? 'Admin' : 'Kullanıcı'}</b></p>
      <button onClick={signOut}>Çıkış Yap</button>
    </div>
  )
}