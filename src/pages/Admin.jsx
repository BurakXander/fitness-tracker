import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

const TABS = ['Kullanıcılar', 'Aktivite Kayıtları', 'Tavsiyeler']

const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })

export default function Admin() {
  const { user } = useAuth()
  const [tab, setTab] = useState(TABS[0])
  const [users, setUsers] = useState([])
  const [activities, setActivities] = useState([])
  const [advice, setAdvice] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState(null)

  const [search, setSearch] = useState('')
  const [actFilter, setActFilter] = useState('')
  const [adviceForm, setAdviceForm] = useState({ user_id: '', message: '' })
  const [adviceErrors, setAdviceErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const showMessage = (type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }

  const load = async () => {
    const [u, a, v] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('activities').select('*').order('activity_date', { ascending: false }).order('id', { ascending: false }).limit(200),
      supabase.from('advice').select('*').order('created_at', { ascending: false }),
    ])
    const err = u.error || a.error || v.error
    if (err) showMessage('error', 'Veriler yüklenemedi: ' + err.message)
    else {
      setUsers(u.data)
      setActivities(a.data)
      setAdvice(v.data)
    }
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const nameOf = (id) => {
    const p = users.find((x) => x.id === id)
    return p ? p.full_name || p.email : 'Silinmiş kullanıcı'
  }

  // ---- Kullanıcılar ----
  const changeRole = async (u, role) => {
    if (u.id === user.id) {
      showMessage('error', 'Kendi rolünü değiştiremezsin.')
      return
    }
    if (!window.confirm(`${u.full_name || u.email} kullanıcısının rolü "${role}" olarak değiştirilsin mi?`)) return
    const { error } = await supabase.from('profiles').update({ role }).eq('id', u.id)
    if (error) showMessage('error', 'Rol değiştirilemedi: ' + error.message)
    else {
      showMessage('success', 'Rol güncellendi.')
      load()
    }
  }

  const deleteUser = async (u) => {
    if (u.id === user.id) {
      showMessage('error', 'Kendi hesabını silemezsin.')
      return
    }
    if (!window.confirm(`${u.full_name || u.email} hesabı ve tüm verileri kalıcı olarak silinecek. Emin misin?`)) return
    const { error } = await supabase.rpc('admin_delete_user', { target: u.id })
    if (error) showMessage('error', 'Kullanıcı silinemedi: ' + error.message)
    else {
      showMessage('success', 'Kullanıcı silindi.')
      load()
    }
  }

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase()
    return !q || (u.full_name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q)
  })

  // ---- Aktiviteler ----
  const deleteActivity = async (a) => {
    if (!window.confirm(`${nameOf(a.user_id)} kullanıcısının "${a.type}" kaydı silinsin mi?`)) return
    const { error } = await supabase.from('activities').delete().eq('id', a.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Aktivite kaydı silindi.')
      load()
    }
  }

  const filteredActs = actFilter ? activities.filter((a) => a.user_id === actFilter) : activities

  // ---- Tavsiyeler ----
  const sendAdvice = async (ev) => {
    ev.preventDefault()
    const e = {}
    if (!adviceForm.user_id) e.user_id = 'Lütfen bir kullanıcı seçin.'
    const len = adviceForm.message.trim().length
    if (len < 10) e.message = 'Tavsiye en az 10 karakter olmalı.'
    else if (len > 500) e.message = 'Tavsiye en fazla 500 karakter olabilir.'
    setAdviceErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const { error } = await supabase.from('advice').insert({
      user_id: adviceForm.user_id,
      admin_id: user.id,
      message: adviceForm.message.trim(),
    })
    setSubmitting(false)
    if (error) {
      showMessage('error', 'Gönderilemedi: ' + error.message)
      return
    }
    showMessage('success', 'Tavsiye gönderildi.')
    setAdviceForm({ user_id: '', message: '' })
    load()
  }

  const deleteAdvice = async (a) => {
    if (!window.confirm('Bu tavsiye silinsin mi?')) return
    const { error } = await supabase.from('advice').delete().eq('id', a.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Tavsiye silindi.')
      load()
    }
  }

  if (loading) return <p>Yükleniyor...</p>

  return (
    <div>
      <h1>Admin Paneli</h1>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="card">
        <div className="stats">
          <div><b>{users.length}</b><span>Kullanıcı</span></div>
          <div><b>{users.filter((u) => u.role === 'admin').length}</b><span>Admin</span></div>
          <div><b>{activities.length}</b><span>Aktivite kaydı</span></div>
          <div><b>{advice.length}</b><span>Gönderilen tavsiye</span></div>
        </div>
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={`tab ${tab === t ? 'tab-active' : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Kullanıcılar' && (
        <div className="card">
          <div className="list-header">
            <h2>Kullanıcı Yönetimi</h2>
            <input className="filter-select" placeholder="İsim veya e-posta ara..."
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {filteredUsers.length === 0 ? (
            <p className="empty">Kullanıcı bulunamadı.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Ad Soyad</th><th>E-posta</th><th>Kilo</th><th>Kayıt</th><th>Rol</th><th></th></tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td>{u.full_name || '-'}{u.id === user.id && <span className="badge">Sen</span>}</td>
                      <td>{u.email}</td>
                      <td>{u.weight_kg ? `${u.weight_kg} kg` : '-'}</td>
                      <td>{fmtDate(u.created_at)}</td>
                      <td>
                        <select value={u.role} disabled={u.id === user.id}
                          onChange={(e) => changeRole(u, e.target.value)} className="role-select">
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="actions">
                        <button className="btn-small btn-danger" disabled={u.id === user.id}
                          onClick={() => deleteUser(u)}>Sil</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'Aktivite Kayıtları' && (
        <div className="card">
          <div className="list-header">
            <h2>Tüm Aktivite Kayıtları</h2>
            <select className="filter-select" value={actFilter} onChange={(e) => setActFilter(e.target.value)}>
              <option value="">Tüm kullanıcılar</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.full_name || u.email}</option>
              ))}
            </select>
          </div>
          {filteredActs.length === 0 ? (
            <p className="empty">Kayıt bulunamadı.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Tarih</th><th>Kullanıcı</th><th>Tür</th><th>Süre</th><th>Kalori</th><th>Kaynak</th><th></th></tr>
                </thead>
                <tbody>
                  {filteredActs.map((a) => (
                    <tr key={a.id}>
                      <td>{a.activity_date}</td>
                      <td>{nameOf(a.user_id)}</td>
                      <td>{a.type}</td>
                      <td>{a.duration_min} dk</td>
                      <td>{a.calories_burned} kcal</td>
                      <td>{a.source === 'manual' ? 'Manuel' : `⌚ ${a.source}`}</td>
                      <td className="actions">
                        <button className="btn-small btn-danger" onClick={() => deleteActivity(a)}>Sil</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'Tavsiyeler' && (
        <>
          <form className="card" onSubmit={sendAdvice} noValidate>
            <h2>Kişisel Tavsiye Gönder</h2>
            <label>Kullanıcı</label>
            <select value={adviceForm.user_id}
              onChange={(e) => setAdviceForm({ ...adviceForm, user_id: e.target.value })}
              className={adviceErrors.user_id ? 'invalid' : ''}>
              <option value="">Seçin...</option>
              {users.filter((u) => u.id !== user.id).map((u) => (
                <option key={u.id} value={u.id}>{u.full_name || u.email}</option>
              ))}
            </select>
            {adviceErrors.user_id && <span className="field-error">{adviceErrors.user_id}</span>}

            <label>Tavsiye</label>
            <textarea rows="3" value={adviceForm.message}
              onChange={(e) => setAdviceForm({ ...adviceForm, message: e.target.value })}
              className={adviceErrors.message ? 'invalid' : ''}
              placeholder="Örn: Bu hafta kardiyo sürenizi 2 gün artırmanızı öneririm." />
            <small className="muted">{adviceForm.message.length}/500</small>
            {adviceErrors.message && <span className="field-error">{adviceErrors.message}</span>}

            <div className="btn-row">
              <button type="submit" className="btn-small" disabled={submitting}>
                {submitting ? 'Gönderiliyor...' : 'Gönder'}
              </button>
            </div>
          </form>

          <div className="card">
            <h2>Gönderilen Tavsiyeler</h2>
            {advice.length === 0 ? (
              <p className="empty">Henüz tavsiye gönderilmedi.</p>
            ) : (
              advice.map((a) => (
                <div className="advice-item" key={a.id}>
                  <div>
                    <b>{nameOf(a.user_id)}</b>
                    <small className="muted"> • {fmtDate(a.created_at)}</small>
                    <p>{a.message}</p>
                  </div>
                  <button className="btn-small btn-danger" onClick={() => deleteAdvice(a)}>Sil</button>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  )
}