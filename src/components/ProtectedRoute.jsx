import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children, adminOnly = false }) {
  const { session, isAdmin, loading, authError, retryProfile, signOut } = useAuth()

  if (loading) return <div className="center-screen">Yükleniyor...</div>
  if (authError) return (
    <div className="center-screen">
      <p className="alert alert-error">{authError}</p>
      <button onClick={session ? retryProfile : () => window.location.reload()}>Tekrar dene</button>
      {session && <button className="btn-secondary" onClick={signOut}>Çıkış yap</button>}
    </div>
  )
  if (!session) return <Navigate to="/login" replace />
  if (adminOnly && !isAdmin) return <Navigate to="/dashboard" replace />

  return children
}