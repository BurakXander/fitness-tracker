import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import AdviceForm from '../components/AdviceForm'
import ClientCard from '../components/ClientCard'

const DAYS = 30
const sinceDate = () => {
  const d = new Date()
  d.setDate(d.getDate() - DAYS)
  return d.toLocaleDateString('en-CA') // YYYY-MM-DD
}

// Koç paneli: danışanları izler ve tavsiye yazar.
// Koç; rol değiştiremez, kullanıcı veya aktivite silemez. Bunu veritabanı kuralları (RLS) da engeller.
export default function Coach() {
  const { user } = useAuth()
  const [clients, setClients] = useState([])
  const [activities, setActivities] = useState([])
  const [advice, setAdvice] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState(null)
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState(null)
  const [adviceUser, setAdviceUser] = useState('')
  const timerRef = useRef(null)
  const formRef = useRef(null)

  const showMessage = useCallback((type, text) => {
    clearTimeout(timerRef.current) // önceki mesajın süresi yenisini kapatmasın
    setMessage({ type, text })
    timerRef.current = setTimeout(() => setMessage(null), 4000)
  }, [])

  const load = useCallback(() => {
    return Promise.all([
      supabase.from('profiles').select('*').eq('role', 'user').order('full_name'),
      supabase.from('activities').select('*').gte('activity_date', sinceDate())
        .order('activity_date', { ascending: false }),
      supabase.from('advice').select('*').eq('admin_id', user.id).order('created_at', { ascending: false }),
    ]).then(([c, a, v]) => {
      const err = c.error || a.error || v.error
      if (err) showMessage('error', 'Veriler yüklenemedi: ' + err.message)
      else {
        setClients(c.data)
        setActivities(a.data)
        setAdvice(v.data)
      }
      setLoading(false)
    })
  }, [user.id, showMessage])

  useEffect(() => {
    load()
    return () => clearTimeout(timerRef.current)
  }, [load])

  // Aktiviteleri kullanıcıya göre grupla: { kullanıcıId: [aktivite, ...] }
  const activitiesByUser = useMemo(() => {
    const groups = {}
    activities.forEach((a) => (groups[a.user_id] ??= []).push(a))
    return groups
  }, [activities])

  const query = search.trim().toLocaleLowerCase('tr')
  const visible = clients.filter((c) =>
    `${c.full_name || ''} ${c.email || ''}`.toLocaleLowerCase('tr').includes(query)
  )
  const inactive = clients.filter((c) => !activitiesByUser[c.id]).length

  const nameOf = (id) => {
    const c = clients.find((x) => x.id === id)
    return c ? c.full_name || c.email : 'Eski danışan'
  }

  const adviseClient = (id) => {
    setAdviceUser(id)
    formRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const deleteAdvice = async (a) => {
    if (!window.confirm('Bu tavsiye silinsin mi?')) return
    const { error } = await supabase.from('advice').delete().eq('id', a.id)
    if (error) {
      showMessage('error', 'Silinemedi: ' + error.message)
      return
    }
    showMessage('success', 'Tavsiye silindi.')
    load()
  }

  if (loading) return <p className="empty">Yükleniyor...</p>

  return (
    <div className="admin-page">
      <div className="dash-head">
        <h1>Koç Paneli</h1>
        <p className="muted">Danışanlarının antrenmanlarını izle ve kişisel tavsiye yaz.</p>
      </div>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="tile-row tile-row-3">
        <div className="tile"><span>Danışan</span><b>{clients.length}</b></div>
        <div className="tile"><span>Pasif (30 gün)</span><b>{inactive}</b></div>
        <div className="tile"><span>Yazdığın tavsiye</span><b>{advice.length}</b></div>
      </div>

      <h2 className="section-heading">Danışanlar</h2>
      <input className="search-input" placeholder="🔍 İsim veya e-posta ara..." aria-label="Danışan ara"
        value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="admin-list">
        {visible.length === 0 ? (
          <p className="empty">Danışan bulunamadı.</p>
        ) : (
          visible.map((c) => (
            <ClientCard
              key={c.id}
              client={c}
              activities={activitiesByUser[c.id] ?? []}
              open={openId === c.id}
              onToggle={() => setOpenId(openId === c.id ? null : c.id)}
              onAdvise={() => adviseClient(c.id)}
            />
          ))
        )}
      </div>

      <div ref={formRef} className="coach-form">
        <AdviceForm
          users={clients}
          userId={adviceUser}
          onUserChange={setAdviceUser}
          onSent={() => {
            showMessage('success', 'Tavsiye gönderildi.')
            load()
          }}
          onError={(text) => showMessage('error', text)}
        />
      </div>

      <h2 className="section-heading">Yazdığın tavsiyeler</h2>
      <div className="admin-list">
        {advice.length === 0 ? (
          <p className="empty">Henüz tavsiye yazmadın.</p>
        ) : (
          advice.map((a) => (
            <div className="admin-row" key={a.id}>
              <span className="advice-icon">💬</span>
              <div className="admin-info">
                <b>{nameOf(a.user_id)}</b>
                <p className="advice-text">{a.message}</p>
                <small className="muted">{new Date(a.created_at).toLocaleDateString('tr-TR')}</small>
              </div>
              <button type="button" className="link-btn danger" onClick={() => deleteAdvice(a)}>Sil</button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
