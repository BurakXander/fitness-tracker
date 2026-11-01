import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

export default function Dashboard() {
  const { user, profile, isAdmin } = useAuth()
  const [advice, setAdvice] = useState([])

  useEffect(() => {
    supabase
      .from('advice')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data }) => setAdvice(data || []))
  }, [user.id])

  return (
    <div>
      <h1>Hoş geldin, {profile?.full_name || 'Kullanıcı'} 👋</h1>
      <p>Rolün: <b>{isAdmin ? 'Admin' : 'Kullanıcı'}</b></p>

      <div className="card">
        <h2>💬 Koçundan Tavsiyeler</h2>
        {advice.length === 0 ? (
          <p className="empty">Henüz sana özel bir tavsiye yok.</p>
        ) : (
          advice.map((a) => (
            <div className="advice-item" key={a.id}>
              <div>
                <small className="muted">{new Date(a.created_at).toLocaleDateString('tr-TR')}</small>
                <p>{a.message}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}