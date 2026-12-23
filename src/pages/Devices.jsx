import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import WearableImportCard from '../components/WearableImportCard'

const DEVICE_INFO = {
  Fitbit: { icon: '⌚', color: '#00b0b9' },
  'Apple Watch': { icon: '⌚', color: '#f4f4f5' },
  Garmin: { icon: '🧭', color: '#5b8def' },
  'Samsung Galaxy Watch': { icon: '⌚', color: '#9b8cf2' },
}
const DEVICE_TYPES = Object.keys(DEVICE_INFO)
const MAX_DEVICES = 3

// Simülasyon için olası aktiviteler (MET değerleri)
const SIM_ACTIVITIES = [
  { type: 'Yürüyüş', met: 3.5, min: 20, max: 60 },
  { type: 'Koşu', met: 9.8, min: 15, max: 45 },
  { type: 'Bisiklet', met: 7.5, min: 20, max: 70 },
  { type: 'Yüzme', met: 8, min: 20, max: 50 },
]

const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a
const today = () => new Date().toLocaleDateString('en-CA')

// "5 dk önce" gibi göreli zaman
const timeAgo = (iso) => {
  if (!iso) return 'Henüz senkronize edilmedi'
  const min = Math.round((Date.now() - new Date(iso)) / 60000)
  if (min < 1) return 'Az önce'
  if (min < 60) return `${min} dk önce`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} saat önce`
  return new Date(iso).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })
}

// Cihaz bağlama, örnek senkronizasyon ve antrenman dosyası yükleme
export default function Devices() {
  const { user, profile } = useAuth()
  const [tab, setTab] = useState('import')
  const [devices, setDevices] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ device_type: '', name: '' })
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [syncingId, setSyncingId] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const load = useCallback(() => {
    return supabase
      .from('devices')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (error) setMessage({ type: 'error', text: 'Cihazlar yüklenemedi: ' + error.message })
        else setDevices(data)
        setLoading(false)
      })
  }, [user.id])

  useEffect(() => {
    load()
  }, [load])

  const showMessage = (type, text) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 4500)
  }

  // Cihaz sayısı sınırı ve aynı türün iki kez eklenmesi kontrolü
  const validate = () => {
    const e = {}
    if (!form.device_type) e.device_type = 'Lütfen bir cihaz türü seçin.'
    if (form.name.trim() && form.name.trim().length < 2) e.name = 'Cihaz adı en az 2 karakter olmalı.'
    if (devices.length >= MAX_DEVICES)
      e.device_type = `En fazla ${MAX_DEVICES} cihaz bağlayabilirsin. Önce birini sil.`
    else if (devices.some((d) => d.device_type === form.device_type))
      e.device_type = `${form.device_type} zaten bağlı.`
    return e
  }

  const handleAdd = async (ev) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    const { error } = await supabase.from('devices').insert({
      user_id: user.id,
      device_type: form.device_type,
      name: form.name.trim() || form.device_type,
      connected: true,
    })
    setSubmitting(false)
    if (error) {
      showMessage('error', 'Cihaz eklenemedi: ' + error.message)
      return
    }
    showMessage('success', `${form.device_type} bağlandı.`)
    setForm({ device_type: '', name: '' })
    setSheetOpen(false)
    load()
  }

  const toggleConnection = async (d) => {
    const { error } = await supabase.from('devices').update({ connected: !d.connected }).eq('id', d.id)
    if (error) showMessage('error', 'Güncellenemedi: ' + error.message)
    else {
      showMessage('success', d.connected ? `${d.name} bağlantısı kesildi.` : `${d.name} tekrar bağlandı.`)
      load()
    }
  }

  const openAdd = () => {
    if (devices.length >= MAX_DEVICES) {
      showMessage('error', `En fazla ${MAX_DEVICES} cihaz bağlayabilirsin. Önce birini kaldır.`)
      return
    }
    setForm({ device_type: '', name: '' })
    setErrors({})
    setSheetOpen(true)
  }

  const handleDelete = async (d) => {
    if (!window.confirm(`"${d.name}" cihazını kaldırmak istediğine emin misin? Daha önce aktarılan aktiviteler silinmez.`)) return
    const { error } = await supabase.from('devices').delete().eq('id', d.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else {
      showMessage('success', 'Cihaz kaldırıldı.')
      load()
    }
  }

  const handleSync = async (d) => {
    if (!d.connected) {
      showMessage('error', 'Cihaz bağlı değil. Önce bağlantıyı aç.')
      return
    }
    setSyncingId(d.id)
    // Gerçek bir API çağrısını taklit etmek için kısa bekleme
    await new Promise((r) => setTimeout(r, 1500))

    const weight = Number(profile?.weight_kg) || 70
    const count = rand(1, 3)
    const rows = Array.from({ length: count }, () => {
      const a = SIM_ACTIVITIES[rand(0, SIM_ACTIVITIES.length - 1)]
      const duration = rand(a.min, a.max)
      return {
        user_id: user.id,
        type: a.type,
        duration_min: duration,
        calories_burned: Math.round(a.met * weight * (duration / 60)),
        activity_date: today(),
        notes: `${d.name} üzerinden otomatik aktarıldı`,
        source: d.device_type,
      }
    })

    const { error } = await supabase.from('activities').insert(rows)
    if (error) {
      setSyncingId(null)
      showMessage('error', 'Senkronizasyon başarısız: ' + error.message)
      return
    }
    const { error: syncError } = await supabase.from('devices').update({ last_sync: new Date().toISOString() }).eq('id', d.id)
    setSyncingId(null)
    if (syncError) {
      showMessage('error', `Aktiviteler aktarıldı, ancak senkronizasyon tarihi güncellenemedi: ${syncError.message}`)
      load()
      return
    }
    showMessage('success', `Senkronizasyon tamam: ${count} yeni aktivite aktarıldı. Aktiviteler sayfasından görebilirsin.`)
    load()
  }

  return (
    <div className="devices-page">
      <div className="meals-head">
        <h1>Cihazlar</h1>
        {tab === 'devices' && (
          <button className="btn-small" onClick={openAdd}>+ Cihaz</button>
        )}
      </div>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="segmented segmented-left device-tabs">
        <button type="button" className={tab === 'import' ? 'on' : ''} onClick={() => setTab('import')}>
          Dosya İçe Aktar
        </button>
        <button type="button" className={tab === 'devices' ? 'on' : ''} onClick={() => setTab('devices')}>
          Bağlı Cihazlar ({devices.length})
        </button>
      </div>

      {tab === 'import' ? (
        <WearableImportCard devices={devices} onImported={load} showMessage={showMessage} />
      ) : (
        <>
          <p className="muted device-count">{devices.length} / {MAX_DEVICES} cihaz bağlı</p>

          {loading ? (
            <p className="empty">Yükleniyor...</p>
          ) : devices.length === 0 ? (
            <div className="card">
              <p className="empty">Henüz bağlı cihaz yok.</p>
              <button type="button" className="btn-block" onClick={openAdd}>Cihaz bağla</button>
            </div>
          ) : (
            <div className="device-list">
              {devices.map((d) => {
                const info = DEVICE_INFO[d.device_type] || { icon: '⌚', color: 'var(--muted)' }
                const syncing = syncingId === d.id
                return (
                  <div className={`device-card ${d.connected ? '' : 'off'}`} key={d.id}>
                    <div className="device-top">
                      <span className="device-icon" style={{ '--c': info.color }}>{info.icon}</span>
                      <div className="device-info">
                        <b>{d.name}</b>
                        <span className="muted">{d.device_type}</span>
                      </div>
                      <label className="toggle-switch" title={d.connected ? 'Bağlantıyı kes' : 'Bağlan'}>
                        <input type="checkbox" checked={d.connected} onChange={() => toggleConnection(d)}
                          aria-label={`${d.name} bağlantısı`} />
                        <span />
                      </label>
                    </div>

                    <div className="device-sync">
                      <div>
                        <small className="muted">Son senkronizasyon</small>
                        <span>{timeAgo(d.last_sync)}</span>
                      </div>
                      <button type="button" className="btn-small" onClick={() => handleSync(d)} disabled={syncing || !d.connected}>
                        <span className={syncing ? 'spin' : ''}>⟳</span> {syncing ? 'Senkronize ediliyor' : 'Senkronize et'}
                      </button>
                    </div>

                    <button type="button" className="device-remove" onClick={() => handleDelete(d)}>Cihazı kaldır</button>
                  </div>
                )
              })}
            </div>
          )}

          <div className="info-box">
            <b>ℹ️ Simülasyon</b>
            <p>Bu sekmedeki hızlı senkronizasyon rastgele örnek aktiviteler üretir. Gerçek saat/uygulama kayıtlarını aktarmak için <b>Dosya İçe Aktar</b> sekmesini kullanabilirsin.</p>
          </div>
        </>
      )}

      {sheetOpen && (
        <div className="sheet-backdrop" onClick={() => setSheetOpen(false)}>
          <form className="sheet small-sheet" onClick={(e) => e.stopPropagation()} onSubmit={handleAdd} noValidate>
            <div className="sheet-top">
              <button type="button" className="icon-btn pill-close" aria-label="Kapat" onClick={() => setSheetOpen(false)}>✕</button>
              <b className="sheet-title">Cihaz bağla</b>
            </div>
            <div className="sheet-body">
              <label>Cihaz türü</label>
              <div className="type-grid type-grid-2">
                {DEVICE_TYPES.map((t) => {
                  const taken = devices.some((d) => d.device_type === t)
                  return (
                    <button key={t} type="button" disabled={taken}
                      className={`type-btn ${form.device_type === t ? 'active' : ''}`}
                      onClick={() => setForm({ ...form, device_type: t })}>
                      <span>{DEVICE_INFO[t].icon}</span>
                      {t}
                      {taken && <small>Zaten bağlı</small>}
                    </button>
                  )
                })}
              </div>
              {errors.device_type && <span className="field-error">{errors.device_type}</span>}

              <label htmlFor="d-name">Cihaz adı (opsiyonel)</label>
              <input id="d-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={errors.name ? 'invalid' : ''} placeholder="Örn: Kol saatim" />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </div>
            <div className="sheet-footer">
              <button type="submit" className="btn-block" disabled={submitting}>
                {submitting ? 'Bağlanıyor...' : 'Cihazı bağla'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
