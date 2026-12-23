import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

const MIN_LENGTH = 10
const MAX_LENGTH = 500

// Tek tıkla metin kutusuna yazılan hazır tavsiyeler
const TEMPLATES = [
  'Bu hafta kardiyo sürenizi 2 gün artırmanızı öneririm.',
  'Protein hedefinize daha çok yaklaşmak için her öğüne bir protein kaynağı ekleyin.',
  'Kilo kayıtlarınızı haftada en az 3 kez girerseniz trend daha doğru hesaplanır.',
  'Harika gidiyorsunuz! Mevcut programınıza aynı şekilde devam edin.',
]

// Admin ve Koç panellerinin ortak tavsiye formu.
// Seçili kullanıcı üst bileşende tutulur, çünkü listedeki "Tavsiye" butonu da onu değiştirir.
export default function AdviceForm({ users, userId, onUserChange, onSent, onError }) {
  const { user } = useAuth()
  const [text, setText] = useState('')
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const validate = () => {
    const e = {}
    const length = text.trim().length
    if (!userId) e.user = 'Lütfen bir kullanıcı seçin.'
    if (length < MIN_LENGTH) e.message = `Tavsiye en az ${MIN_LENGTH} karakter olmalı.`
    else if (length > MAX_LENGTH) e.message = `Tavsiye en fazla ${MAX_LENGTH} karakter olabilir.`
    return e
  }

  const handleSubmit = async (ev) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) return

    setSubmitting(true)
    // admin_id: tavsiyeyi yazan kişi (admin veya koç)
    const { error } = await supabase
      .from('advice')
      .insert({ user_id: userId, admin_id: user.id, message: text.trim() })
    setSubmitting(false)

    if (error) {
      onError('Gönderilemedi: ' + error.message)
      return
    }
    setText('')
    onUserChange('')
    onSent()
  }

  return (
    <form className="card" onSubmit={handleSubmit} noValidate>
      <h2>Kişisel tavsiye gönder</h2>
      <label htmlFor="adv-user">Kullanıcı</label>
      <select id="adv-user" value={userId} onChange={(e) => onUserChange(e.target.value)}
        className={errors.user ? 'invalid' : ''}>
        <option value="">Seçin...</option>
        {users.map((u) => (
          <option key={u.id} value={u.id}>{u.full_name || u.email}</option>
        ))}
      </select>
      {errors.user && <span className="field-error">{errors.user}</span>}

      <label htmlFor="adv-msg">Tavsiye</label>
      <div className="chip-scroll">
        {TEMPLATES.map((t) => (
          <button key={t} type="button" className="chip template-chip" onClick={() => setText(t)}>
            {t.length > 38 ? t.slice(0, 38) + '…' : t}
          </button>
        ))}
      </div>
      <textarea id="adv-msg" rows="3" value={text} onChange={(e) => setText(e.target.value)}
        className={errors.message ? 'invalid' : ''}
        placeholder="Örn: Bu hafta kardiyo sürenizi 2 gün artırmanızı öneririm." />
      <small className={`muted counter ${text.length > MAX_LENGTH ? 'text-danger' : ''}`}>
        {text.length}/{MAX_LENGTH}
      </small>
      {errors.message && <span className="field-error">{errors.message}</span>}

      <button type="submit" className="btn-block" disabled={submitting}>
        {submitting ? 'Gönderiliyor...' : 'Gönder'}
      </button>
    </form>
  )
}
