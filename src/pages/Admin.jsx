import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

const TABS = ['Kullanıcılar', 'Aktivite Kayıtları', 'Tavsiyeler']

const ICONS = {
  Koşu: '🏃', Yürüyüş: '🚶', Bisiklet: '🚴', Yüzme: '🏊',
  'Ağırlık / Fitness': '🏋️', Yoga: '🧘', Futbol: '⚽', Diğer: '✨',
}

// Hızlı tavsiye şablonları
const TEMPLATES = [
  'Bu hafta kardiyo sürenizi 2 gün artırmanızı öneririm.',
  'Protein hedefinize daha çok yaklaşmak için her öğüne bir protein kaynağı ekleyin.',
  'Kilo kayıtlarınızı haftada en az 3 kez girerseniz trend daha doğru hesaplanır.',
  'Harika gidiyorsunuz! Mevcut programınıza aynı şekilde devam edin.',
]

const initials = (p) =>
  (p.full_name || p.email || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toLocaleUpperCase('tr-TR'))
    .join('')

const fmtDate = (iso) => {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
}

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

  const showMessage = useCallback((type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4000)
  }, [])

  const load = useCallback(() => {
    return Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('activities').select('*').order('activity_date', { ascending: false }).order('id', { ascending: false }).limit(200),
      supabase.from('advice').select('*').order('created_at', { ascending: false }),
    ]).then(([u, a, v]) => {
      const err = u.error || a.error || v.error
      if (err) showMessage('error', 'Veriler yüklenemedi: ' + err.message)
      else {
        setUsers(u.data)
        setActivities(a.data)
        setAdvice(v.data)
      }
      setLoading(false)
    })
  }, [showMessage])

  useEffect(() => {
    load()
  }, [load])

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

  const adviseUser = (u) => {
    setAdviceForm({ user_id: u.id, message: '' })
    setAdviceErrors({})
    setTab('Tavsiyeler')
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

  if (loading) return <p className="empty">Yükleniyor...</p>

  return (
    <div className="admin-page">
      <div className="dash-head">
        <h1>Admin Paneli</h1>
        <p className="muted">Kullanıcıları, aktivite kayıtlarını ve tavsiyeleri yönet.</p>
      </div>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="tile-row">
        <div className="tile"><span>Kullanıcı</span><b>{users.length}</b></div>
        <div className="tile"><span>Admin</span><b>{users.filter((u) => u.role === 'admin').length}</b></div>
        <div className="tile"><span>Aktivite kaydı</span><b>{activities.length}</b></div>
        <div className="tile"><span>Gönderilen tavsiye</span><b>{advice.length}</b></div>
      </div>

      <div className="segmented segmented-left admin-tabs">
        {TABS.map((t) => (
          <button key={t} type="button" className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>

      {tab === 'Kullanıcılar' && (
        <>
          <input className="search-input" placeholder="🔍 İsim veya e-posta ara..."
            value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Kullanıcı ara" />
          {filteredUsers.length === 0 ? (
            <div className="card"><p className="empty">Kullanıcı bulunamadı.</p></div>
          ) : (
            <div className="admin-list">
              {filteredUsers.map((u) => {
                const me = u.id === user.id
                return (
                  <div className="admin-row" key={u.id}>
                    <div className="avatar avatar-sm">{initials(u)}</div>
                    <div className="admin-info">
                      <b>{u.full_name || '-'}{me && <span className="badge">Sen</span>}</b>
                      <span className="muted">{u.email}</span>
                      <small className="muted">
                        {u.weight_kg ? `${u.weight_kg} kg · ` : ''}Kayıt: {fmtDate(u.created_at)}
                      </small>
                    </div>
                    <div className="admin-actions">
                      <div className="segmented role-toggle" aria-label="Rol">
                        {['user', 'admin'].map((r) => (
                          <button key={r} type="button" disabled={me} className={u.role === r ? 'on' : ''}
                            onClick={() => u.role !== r && changeRole(u, r)}>
                            {r === 'admin' ? 'Admin' : 'Kullanıcı'}
                          </button>
                        ))}
                      </div>
                      {!me && (
                        <div className="admin-links">
                          <button type="button" className="link-btn" onClick={() => adviseUser(u)}>💬 Tavsiye</button>
                          <button type="button" className="link-btn danger" onClick={() => deleteUser(u)}>Sil</button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {tab === 'Aktivite Kayıtları' && (
        <>
          <select className="search-input" value={actFilter} onChange={(e) => setActFilter(e.target.value)} aria-label="Kullanıcıya göre filtrele">
            <option value="">Tüm kullanıcılar</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.full_name || u.email}</option>
            ))}
          </select>
          {filteredActs.length === 0 ? (
            <div className="card"><p className="empty">Kayıt bulunamadı.</p></div>
          ) : (
            <div className="admin-list">
              {filteredActs.map((a) => (
                <div className="admin-row" key={a.id}>
                  <span className="activity-icon">{ICONS[a.type] || '✨'}</span>
                  <div className="admin-info">
                    <b>{a.type} <span className="muted admin-user">· {nameOf(a.user_id)}</span></b>
                    <span className="muted">
                      {fmtDate(a.activity_date)} · {a.duration_min} dk · {a.calories_burned} kcal
                    </span>
                    <small className="muted">{a.source === 'manual' || !a.source ? 'Manuel' : `⌚ ${a.source}`}</small>
                  </div>
                  <button type="button" className="link-btn danger" onClick={() => deleteActivity(a)}>Sil</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'Tavsiyeler' && (
        <>
          <form className="card" onSubmit={sendAdvice} noValidate>
            <h2>Kişisel tavsiye gönder</h2>
            <label htmlFor="adv-user">Kullanıcı</label>
            <select id="adv-user" value={adviceForm.user_id}
              onChange={(e) => setAdviceForm({ ...adviceForm, user_id: e.target.value })}
              className={adviceErrors.user_id ? 'invalid' : ''}>
              <option value="">Seçin...</option>
              {users.filter((u) => u.id !== user.id).map((u) => (
                <option key={u.id} value={u.id}>{u.full_name || u.email}</option>
              ))}
            </select>
            {adviceErrors.user_id && <span className="field-error">{adviceErrors.user_id}</span>}

            <label htmlFor="adv-msg">Tavsiye</label>
            <div className="chip-scroll">
              {TEMPLATES.map((t) => (
                <button key={t} type="button" className="chip template-chip"
                  onClick={() => setAdviceForm({ ...adviceForm, message: t })}>
                  {t.length > 38 ? t.slice(0, 38) + '…' : t}
                </button>
              ))}
            </div>
            <textarea id="adv-msg" rows="3" value={adviceForm.message}
              onChange={(e) => setAdviceForm({ ...adviceForm, message: e.target.value })}
              className={adviceErrors.message ? 'invalid' : ''}
              placeholder="Örn: Bu hafta kardiyo sürenizi 2 gün artırmanızı öneririm." />
            <small className={`muted counter ${adviceForm.message.length > 500 ? 'text-danger' : ''}`}>
              {adviceForm.message.length}/500
            </small>
            {adviceErrors.message && <span className="field-error">{adviceErrors.message}</span>}

            <button type="submit" className="btn-block" disabled={submitting}>
              {submitting ? 'Gönderiliyor...' : 'Gönder'}
            </button>
          </form>

          <h2 className="section-heading">Gönderilen tavsiyeler</h2>
          {advice.length === 0 ? (
            <div className="card"><p className="empty">Henüz tavsiye gönderilmedi.</p></div>
          ) : (
            <div className="admin-list">
              {advice.map((a) => (
                <div className="admin-row" key={a.id}>
                  <span className="advice-icon">💬</span>
                  <div className="admin-info">
                    <b>{nameOf(a.user_id)} <small className="muted">· {fmtDate(a.created_at)}</small></b>
                    <p className="advice-text">{a.message}</p>
                  </div>
                  <button type="button" className="link-btn danger" onClick={() => deleteAdvice(a)}>Sil</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
