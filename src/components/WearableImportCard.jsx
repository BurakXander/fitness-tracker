import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { ACTIVITY_TYPES } from '../utils/activityCalc'
import {
  SUPPORTED_EXTENSIONS,
  markDuplicates,
  parseWearableFile,
  toActivityRow,
} from '../utils/wearableParser'

// Boş değer: kaynağı dosyanın içinden otomatik bul
const SOURCE_OPTIONS = ['', 'Apple Watch', 'Garmin', 'Strava', 'Fitbit', 'Samsung Galaxy Watch']

const SAMPLES = [
  { label: 'Örnek GPX (Sahil Koşusu)', path: '/samples/sabah-kosusu.gpx', name: 'sabah-kosusu.gpx' },
  { label: 'Örnek TCX (Garmin Bisiklet)', path: '/samples/garmin-bisiklet.tcx', name: 'garmin-bisiklet.tcx' },
]

// Tekrar kontrolü için kullanıcının aktivitelerini sayfa sayfa yükler.
async function fetchExisting(userId) {
  const records = []
  const pageSize = 500
  for (let offset = 0; ;) {
    const { data, error, count } = await supabase
      .from('activities')
      .select('activity_date, type, duration_min, calories_burned', { count: 'exact' })
      .eq('user_id', userId)
      .order('id')
      .range(offset, offset + pageSize - 1)
    if (error) return { error }
    if (count === null) return { error: { message: 'Aktivite sayısı alınamadı.' } }
    records.push(...data)
    if (records.length >= count) return { records }
    if (data.length === 0) return { error: { message: 'Tüm aktiviteler yüklenemedi.' } }
    offset += data.length
  }
}

// Rotanın yükseklik çizgisi. Değerler 100 × 34 birimlik SVG alanına oranlanır.
function ElevationProfile({ points }) {
  if (!points || points.length < 2) return null
  const min = Math.min(...points)
  const max = Math.max(...points)
  const range = max - min || 1
  const step = 100 / (points.length - 1)
  const coords = points.map((v, i) => [i * step, 30 - ((v - min) / range) * 24])
  const line = coords.map((c) => c.join(',')).join(' ')
  const area = `0,34 ${line} 100,34`

  return (
    <div className="elev-wrap" aria-label={`Yükseklik profili (${Math.round(min)}–${Math.round(max)} m)`}>
      <svg className="elev-svg" viewBox="0 0 100 34" preserveAspectRatio="none">
        <polygon points={area} fill="rgba(91, 141, 239, 0.16)" />
        <polyline points={line} fill="none" stroke="var(--c-kcal)" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="elev-labels">
        <span>{Math.round(min)} m</span>
        <span>Yükseklik profili</span>
        <span>{Math.round(max)} m</span>
      </div>
    </div>
  )
}

// Saat veya spor uygulamasından alınan dosyayı okur, önizler ve aktivitelere ekler
export default function WearableImportCard({ devices = [], onImported, showMessage }) {
  const { user, profile } = useAuth()
  const fileRef = useRef(null)
  const [sourceOverride, setSourceOverride] = useState('')
  const [dragging, setDragging] = useState(false)
  const [existing, setExisting] = useState(null)
  const [existingError, setExistingError] = useState('')
  const [items, setItems] = useState([])
  const [selectedKeys, setSelectedKeys] = useState(new Set())
  const [parseError, setParseError] = useState('')
  const [importing, setImporting] = useState(false)

  // Aynı antrenman ikinci kez eklenmesin diye mevcut kayıtlar alınır
  const loadExisting = useCallback(() => {
    return fetchExisting(user.id).then(({ records, error }) => {
      if (error) {
        setExisting(null)
        setExistingError('Tekrar kayıt kontrolü yapılamadı: ' + error.message)
        return null
      }
      setExisting(records)
      setExistingError('')
      return records
    })
  }, [user.id])

  useEffect(() => {
    loadExisting()
  }, [loadExisting])

  // Dosyaları okur. Biri bozuksa diğerleri yine işlenir.
  const processEntries = useCallback(
    (entries) => {
      setParseError('')
      if (existing === null) {
        setParseError('Önce mevcut aktivitelerin yüklenmesi gerekir.')
        return
      }
      // Dosyada kalori yoksa tahmin için kilo gerekir
      const weightKg = Number(profile?.weight_kg) || 70
      const parsed = []
      const errors = []

      entries.forEach(({ name, text }) => {
        try {
          const rows = parseWearableFile(name, text, { weightKg, sourceOverride })
          parsed.push(...rows)
        } catch (err) {
          errors.push(`${name}: ${err.message}`)
        }
      })

      if (errors.length > 0 && parsed.length === 0) {
        setParseError(errors.join(' '))
        return
      }
      if (errors.length > 0) {
        setParseError(`Bazı dosyalar okunamadı: ${errors.join(' ')}`)
      }

      const marked = markDuplicates(parsed, existing)
      setItems(marked)
      // Olası tekrarların seçimi baştan kaldırılır; kullanıcı isterse seçebilir.
      setSelectedKeys(new Set(marked.filter((x) => !x.isDuplicate).map((x) => x._key)))
    },
    [existing, profile?.weight_kg, sourceOverride]
  )

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || [])
    if (files.length === 0) return
    // Çok büyük dosyalar tarayıcıyı dondurabilir
    const MAX_BYTES = 25 * 1024 * 1024
    const oversized = files.find((f) => f.size > MAX_BYTES)
    if (oversized) {
      setParseError(
        `${oversized.name} dosyası 25 MB sınırını aşıyor. Büyük Apple Health arşivlerinde export içindeki GPX rota dosyalarını yükleyebilirsin.`
      )
      return
    }
    const entries = await Promise.all(
      files.map(async (f) => ({ name: f.name, text: await f.text() }))
    )
    processEntries(entries)
  }

  const loadSample = async (sample) => {
    setParseError('')
    try {
      const res = await fetch(sample.path)
      if (!res.ok) throw new Error('Örnek dosya yüklenemedi.')
      const text = await res.text()
      processEntries([{ name: sample.name, text }])
    } catch (err) {
      setParseError(err.message)
    }
  }

  // State doğrudan değiştirilmez, Set'in kopyası oluşturulur
  const toggleItem = (key) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const clearPreview = () => {
    setItems([])
    setSelectedKeys(new Set())
    setParseError('')
    if (fileRef.current) fileRef.current.value = ''
  }

  // Seçilen antrenmanları tek istekte veritabanına ekler
  const handleImport = async () => {
    const chosen = items.filter((i) => selectedKeys.has(i._key))
    if (chosen.length === 0) return

    setImporting(true)
    const latest = await loadExisting()
    if (latest === null) {
      setImporting(false)
      return
    }
    const refreshed = markDuplicates(items, latest)
    const newlyDuplicate = refreshed.filter((item, index) =>
      item.isDuplicate && !items[index].isDuplicate && selectedKeys.has(item._key)
    )
    if (newlyDuplicate.length) {
      const keys = new Set(newlyDuplicate.map((item) => item._key))
      setItems(refreshed)
      setSelectedKeys((previous) => new Set([...previous].filter((key) => !keys.has(key))))
      setParseError('Yeni olası tekrarlar bulundu. Aktarmadan önce seçimini kontrol et.')
      setImporting(false)
      return
    }
    const rows = chosen.map((item) => toActivityRow(item, user.id))
    const { error } = await supabase.from('activities').insert(rows)
    if (error) {
      setImporting(false)
      showMessage('error', 'Aktarım başarısız: ' + error.message)
      return
    }

    // Aynı türde bağlı cihaz varsa son senkron zamanı güncellenir
    const sources = new Set(chosen.map((c) => c.source))
    const matchedDevices = devices.filter((d) => sources.has(d.device_type))
    const syncResults = await Promise.all(
      matchedDevices.map((d) =>
        supabase.from('devices').update({ last_sync: new Date().toISOString() }).eq('id', d.id)
      )
    )

    setImporting(false)
    const syncErrors = syncResults.filter((result) => result.error).map((result) => result.error.message)
    if (syncErrors.length) {
      showMessage('error', `${rows.length} antrenman aktarıldı, ancak senkronizasyon tarihi güncellenemedi: ${syncErrors.join(', ')}`)
    } else {
      showMessage('success', `${rows.length} gerçek antrenman Aktiviteler sayfasına aktarıldı.`)
    }
    clearPreview()
    await loadExisting()
    if (onImported) onImported()
  }

  const selectedCount = selectedKeys.size

  return (
    <div className="import-section">
      <div className="card">
        <h2>Gerçek antrenman dosyası yükle</h2>
        <p className="muted import-desc">
          Apple Watch, Garmin, Strava, Fitbit veya Samsung Health uygulamasından dışa aktardığın
          {' '}<b>.gpx</b>, <b>.tcx</b>, <b>.xml</b> veya <b>.csv</b> dosyalarını yükle; mesafe, eğim,
          nabız ve kalori otomatik hesaplansın.
        </p>

        {existing === null && (
          <div className={`alert ${existingError ? 'alert-error' : ''}`}>
            {existingError || 'Mevcut aktiviteler kontrol ediliyor...'}
            {existingError && <button type="button" className="btn-small" onClick={loadExisting}>Tekrar dene</button>}
          </div>
        )}

        <label>Kaynak cihaz (opsiyonel)</label>
        <div className="chip-scroll">
          {SOURCE_OPTIONS.map((s) => (
            <button
              key={s || 'auto'}
              type="button"
              className={`chip ${sourceOverride === s ? 'active' : ''}`}
              onClick={() => setSourceOverride(s)}
            >
              {s || 'Otomatik algıla'}
            </button>
          ))}
        </div>

        <div
          className={`dropzone ${dragging ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            handleFiles(e.dataTransfer.files)
          }}
          onClick={() => fileRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              fileRef.current?.click()
            }
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept={SUPPORTED_EXTENSIONS.join(',')}
            multiple
            hidden
            onChange={(e) => handleFiles(e.target.files)}
          />
          <span className="dropzone-icon">⌚</span>
          <b>Dosyaları buraya sürükle veya seç</b>
          <small className="muted">
            Desteklenenler: GPX · TCX · Apple Health XML · Fitbit/Genel CSV (maks. 25 MB; büyük Apple Health arşivlerinde GPX rota dosyalarını kullan)
          </small>
        </div>

        <div className="sample-bar">
          <span className="muted">Hemen dene:</span>
          {SAMPLES.map((s) => (
            <button
              key={s.name}
              type="button"
              className="btn-small btn-secondary"
              onClick={() => loadSample(s)}
            >
              {s.label}
            </button>
          ))}
        </div>

        {parseError && <div className="alert alert-error">{parseError}</div>}
      </div>

      {items.length > 0 && (
        <div className="card">
          <div className="list-header">
            <h2>Önizleme ({items.length} kayıt)</h2>
            <button type="button" className="link-btn" onClick={clearPreview}>Temizle</button>
          </div>

          <div className="import-list">
            {items.map((item) => {
              const checked = selectedKeys.has(item._key)
              const icon = ACTIVITY_TYPES[item.type]?.icon || '✨'
              return (
                <div key={item._key} className={`import-item ${checked ? 'selected' : ''}`}>
                  <label className="import-head">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item._key)}
                    />
                    <span className="activity-icon">{icon}</span>
                    <div className="activity-info">
                      <b>
                        {item.type}
                        <span className="badge">{item.source}</span>
                        <span className="badge">{item.format}</span>
                        {item.isDuplicate && <span className="badge badge-red">Olası tekrar</span>}
                      </b>
                      <span className="muted">
                        {item.activity_date} · {item.title}
                      </span>
                    </div>
                    <div className="activity-kcal">
                      <b>{item.calories_burned}</b>
                      <small>kcal</small>
                    </div>
                  </label>

                  <div className="import-metrics">
                    <span>⏱ {item.duration_min} dk</span>
                    {item.distance_km > 0 && <span>📏 {item.distance_km} km</span>}
                    {item.speed_kmh > 0 && <span>⚡ {item.speed_kmh} km/s</span>}
                    {item.elevation_gain_m > 0 && <span>⛰ +{item.elevation_gain_m} m</span>}
                    {item.avg_hr > 0 && <span>❤️ {item.avg_hr} bpm</span>}
                  </div>

                  <ElevationProfile points={item.elevation_profile} />
                </div>
              )
            })}
          </div>

          <button
            type="button"
            className="btn-block"
            disabled={selectedCount === 0 || importing || existing === null}
            onClick={handleImport}
          >
            {importing ? 'Aktarılıyor...' : `Seçilenleri Aktivitelere Aktar (${selectedCount})`}
          </button>
        </div>
      )}
    </div>
  )
}
