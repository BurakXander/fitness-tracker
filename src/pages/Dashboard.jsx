import { useAuth } from '../context/AuthContext'

export default function Dashboard() {
  const { profile, isAdmin } = useAuth()

  return (
    <div>
      <h1>Hoş geldin, {profile?.full_name || 'Kullanıcı'} 👋</h1>
      <p>Rolün: <b>{isAdmin ? 'Admin' : 'Kullanıcı'}</b></p>
    </div>
  )
}