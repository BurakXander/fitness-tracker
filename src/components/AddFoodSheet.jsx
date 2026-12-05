import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { FOODS, CATEGORIES, SOURCES, POPULAR } from '../data/foodDatabase'

const mealTypeOf = (h) =>
  h < 11 ? 'Kahvaltı' : h < 16 ? 'Öğle Yemeği' : h < 21 ? 'Akşam Yemeği' : 'Atıştırmalık'
const r1 = (n) => Math.round(n * 10) / 10
const norm = (s) => s.toLocaleLowerCase('tr')
// Arama için Türkçe karakterleri sadeleştir: "kofte" yazınca "köfte" de bulunsun
const fold = (s) =>
  norm(s).replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
const num = (v) => (v === '' ? 0 : Number(v))
const pad = (h) => String(h).padStart(2, '0') + ':00'
const qtyText = (n) => String(Number(Number(n).toFixed(2)))
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i)

// "1 kase (150 g)" -> 150, "30 g" -> 30, "1 adet" -> null
const gramsOf = (food) => {
  const m = /(\d+(?:[.,]\d+)?)\s*g\b/i.exec(food.serving || '')
  return m ? Number(m[1].replace(',', '.')) : null
}

const emptyQuick = { name: '', calories: '', protein: '', fat: '', carbs: '', saveToLibrary: false }
const emptyFood = { name: '', serving: '1 porsiyon', calories: '', protein: '', fat: '', carbs: '' }

function validateNutrition(f) {
  const e = {}
  if (f.name.trim().length < 2) e.name = 'Ad en az 2 karakter olmalı.'
  if (f.calories === '') e.calories = 'Kalori boş bırakılamaz.'
  else if (!(Number(f.calories) >= 0)) e.calories = 'Kalori negatif olamaz.'
  else if (Number(f.calories) > 5000) e.calories = 'En fazla 5000 kcal olabilir.'
  ;['protein', 'fat', 'carbs'].forEach((k) => {
    if (f[k] !== '' && !(Number(f[k]) >= 0 && Number(f[k]) <= 1000)) e[k] = '0 ile 1000 g arasında olmalı.'
  })
  return e
}

function Field({ label, error, ...props }) {
  return (
    <div className="field">
      <label>{label}</label>
      <input {...props} className={error ? 'invalid' : ''} />
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}

export default function AddFoodSheet({
  hour: initialHour, date, editing, targets, totals, library, recent,
  userId, onClose, onSaved, onLibraryChange, showMessage,
}) {
  const [tab, setTab] = useState(editing ? 'quick' : 'search')
  const [hour, setHour] = useState(initialHour)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(null)
  const [basket, setBasket] = useState([])
  const [detail, setDetail] = useState(null) // { food, qty, unit, error }
  const [quick, setQuick] = useState(
    editing
      ? {
          name: editing.food_name,
          calories: String(editing.calories),
          protein: String(editing.protein ?? 0),
          fat: String(editing.fat ?? 0),
          carbs: String(editing.carbs ?? 0),
          saveToLibrary: false,
        }
      : emptyQuick
  )
  const [quickErrors, setQuickErrors] = useState({})
  const [showNew, setShowNew] = useState(false)
  const [newFood, setNewFood] = useState(emptyFood)
  const [newErrors, setNewErrors] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // ---- Detay ekranı hesapları ----
  let d = null
  if (detail) {
    const grams = gramsOf(detail.food)
    const n = Number(detail.qty)
    const valid = detail.qty !== '' && n > 0
    const mult = valid ? (detail.unit === 'g' && grams ? n / grams : n) : 0
    const cal = Math.round(Number(detail.food.calories) * mult)
    const p = r1(Number(detail.food.protein) * mult)
    const f = r1(Number(detail.food.fat) * mult)
    const c = r1(Number(detail.food.carbs) * mult)
    const macroKcal = p * 4 + f * 9 + c * 4
    const split = macroKcal > 0
      ? { p: Math.round((p * 4 / macroKcal) * 100), f: Math.round((f * 9 / macroKcal) * 100), c: Math.round((c * 4 / macroKcal) * 100) }
      : { p: 0, f: 0, c: 0 }
    d = { grams, n, valid, mult, cal, p, f, c, split }
  }

  const libItem = detail
    ? library.find((l) => norm(l.name) === norm(detail.food.name) && l.serving === detail.food.serving)
    : null

  // ---- Sepet ----
  const addToBasket = (food, qty = 1, label) =>
    setBasket((prev) => {
      const key = food.name + '|' + food.serving
      const i = prev.findIndex((b) => b.key === key)
      if (i >= 0)
        return prev.map((b, idx) =>
          idx === i ? { ...b, qty: Math.round((b.qty + qty) * 100) / 100, label: undefined } : b
        )
      return [...prev, { key, food, qty, label }]
    })

  const changeQty = (key, delta) =>
    setBasket((prev) =>
      prev.flatMap((b) => {
        if (b.key !== key) return [b]
        const q = Math.round((b.qty + delta) * 100) / 100
        return q <= 0 ? [] : [{ ...b, qty: q, label: undefined }]
      })
    )

  const basketCal = basket.reduce((s, b) => s + Number(b.food.calories) * b.qty, 0)
  const projected = Math.round(
    editing ? totals.calories : totals.calories + basketCal + (d && d.valid ? d.cal : 0)
  )

  const suffixOf = (b) => (b.qty === 1 ? '' : ' ' + (b.label || '×' + qtyText(b.qty)))

  const saveBasket = async () => {
    if (basket.length === 0) return
    setSaving(true)
    const rows = basket.map((b) => ({
      user_id: userId,
      food_name: b.food.name + suffixOf(b),
      meal_type: mealTypeOf(hour),
      meal_time: hour,
      meal_date: date,
      calories: Math.round(Number(b.food.calories) * b.qty),
      protein: r1(Number(b.food.protein) * b.qty),
      carbs: r1(Number(b.food.carbs) * b.qty),
      fat: r1(Number(b.food.fat) * b.qty),
    }))
    const { error } = await supabase.from('meals').insert(rows)
    setSaving(false)
    if (error) {
      showMessage('error', 'Kaydedilemedi: ' + error.message)
      return
    }
    showMessage('success', `${rows.length} yiyecek kaydedildi.`)
    onSaved()
  }

  // ---- Detay işlemleri ----
  const openDetail = (food) => setDetail({ food, qty: '1', unit: 'serving', error: '' })

  const changeUnit = (unit) => {
    if (!detail || unit === detail.unit) return
    const n = Number(detail.qty)
    let qty = detail.qty
    if (n > 0 && d.grams) qty = unit === 'g' ? qtyText(n * d.grams) : qtyText(n / d.grams)
    setDetail({ ...detail, unit, qty, error: '' })
  }

  const confirmDetail = () => {
    if (!d.valid) {
      setDetail({ ...detail, error: 'Geçerli bir miktar girin (0’dan büyük).' })
      return
    }
    if (detail.unit === 'g' && d.n > 5000) {
      setDetail({ ...detail, error: 'En fazla 5000 g girilebilir.' })
      return
    }
    if (detail.unit === 'serving' && d.n > 50) {
      setDetail({ ...detail, error: 'En fazla 50 porsiyon girilebilir.' })
      return
    }
    addToBasket(detail.food, d.mult, detail.unit === 'g' ? `${qtyText(d.n)} g` : null)
    setDetail(null)
  }

  const toggleFavorite = async () => {
    const food = detail.food
    if (libItem) {
      const { error } = await supabase.from('foods').update({ favorite: !libItem.favorite }).eq('id', libItem.id)
      if (error) {
        showMessage('error', 'Favori güncellenemedi: ' + error.message)
        return
      }
    } else {
      const { error } = await supabase.from('foods').insert({
        user_id: userId,
        name: food.name,
        serving: food.serving,
        calories: Math.round(Number(food.calories)),
        protein: Number(food.protein),
        fat: Number(food.fat),
        carbs: Number(food.carbs),
        favorite: true,
      })
      if (error) {
        showMessage('error', 'Favoriye eklenemedi: ' + error.message)
        return
      }
    }
    onLibraryChange()
  }

  // ---- Arama ----
  const allFoods = useMemo(() => {
    const lib = library.map((f) => ({ ...f, id: 'l-' + f.id, emoji: '⭐' }))
    const seen = new Set()
    // Aynı isimde kayıt varsa öncelik: kendi kitaplığın > veritabanı > geçmiş öğünler
    return [...lib, ...FOODS, ...recent].filter((f) => {
      const k = norm(f.name)
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }, [library, recent])

  const q = query.trim()
  const results = q
    ? allFoods.filter((f) => {
        const hay = fold(f.name + ' ' + (f.keywords || ''))
        return fold(q).split(/\s+/).every((w) => hay.includes(w))
      })
    : null
  const recentNames = new Set(recent.map((r) => norm(r.name)))

  const renderFood = (f, extra) => (
    <div className="food-row" key={f.id}>
      <div className="food-main" onClick={() => openDetail(f)}>
        <div className="food-icon">{f.emoji || '🍽️'}</div>
        <div className="food-info">
          <div className="food-name">{f.name}</div>
          <div className="food-meta">
            {f.calories} kcal · {f.protein}P {f.fat}F {f.carbs}C · {f.serving}
          </div>
        </div>
      </div>
      {extra}
      <button className="icon-btn" aria-label="Hızlı ekle" onClick={() => addToBasket(f)}>+</button>
    </div>
  )

  // ---- Hızlı ekle ----
  const macroWarning = () => {
    const est = num(quick.protein) * 4 + num(quick.carbs) * 4 + num(quick.fat) * 9
    const cal = num(quick.calories)
    if (est > 0 && cal > 0 && Math.abs(est - cal) / cal > 0.3)
      return `Makrolara göre kalori yaklaşık ${Math.round(est)} kcal çıkıyor, girdiğin değerle uyuşmuyor.`
    return ''
  }

  const submitQuick = async (ev) => {
    ev.preventDefault()
    const e = validateNutrition(quick)
    setQuickErrors(e)
    if (Object.keys(e).length > 0) return

    const food = {
      name: quick.name.trim(),
      serving: '1 porsiyon',
      calories: Math.round(Number(quick.calories)),
      protein: num(quick.protein),
      fat: num(quick.fat),
      carbs: num(quick.carbs),
    }

    if (editing) {
      setSaving(true)
      const { error } = await supabase
        .from('meals')
        .update({
          food_name: food.name,
          calories: food.calories,
          protein: food.protein,
          carbs: food.carbs,
          fat: food.fat,
          meal_time: hour,
          meal_type: mealTypeOf(hour),
        })
        .eq('id', editing.id)
      setSaving(false)
      if (error) {
        showMessage('error', 'Güncellenemedi: ' + error.message)
        return
      }
      showMessage('success', 'Yemek güncellendi.')
      onSaved()
      return
    }

    if (quick.saveToLibrary) {
      const { error } = await supabase.from('foods').insert({ user_id: userId, ...food })
      if (error) showMessage('error', 'Kitaplığa eklenemedi: ' + error.message)
      else onLibraryChange()
    }
    addToBasket({ ...food, id: 'q-' + Date.now(), emoji: '⚡' })
    setQuick(emptyQuick)
    setQuickErrors({})
  }

  // ---- Kitaplık ----
  const createFood = async (ev) => {
    ev.preventDefault()
    const e = validateNutrition(newFood)
    if (newFood.serving.trim().length < 1) e.serving = 'Porsiyon bilgisi gerekli.'
    setNewErrors(e)
    if (Object.keys(e).length > 0) return

    const { error } = await supabase.from('foods').insert({
      user_id: userId,
      name: newFood.name.trim(),
      serving: newFood.serving.trim(),
      calories: Math.round(Number(newFood.calories)),
      protein: num(newFood.protein),
      fat: num(newFood.fat),
      carbs: num(newFood.carbs),
    })
    if (error) {
      showMessage('error', 'Eklenemedi: ' + error.message)
      return
    }
    showMessage('success', 'Yiyecek kitaplığa eklendi.')
    setNewFood(emptyFood)
    setNewErrors({})
    setShowNew(false)
    onLibraryChange()
  }

  const toggleLibFavorite = async (f) => {
    const { error } = await supabase.from('foods').update({ favorite: !f.favorite }).eq('id', f.id)
    if (error) {
      showMessage('error', 'Favori güncellenemedi: ' + error.message)
      return
    }
    onLibraryChange()
  }

  const deleteFood = async (f) => {
    if (!window.confirm(`"${f.name}" kitaplıktan silinsin mi?`)) return
    const { error } = await supabase.from('foods').delete().eq('id', f.id)
    if (error) showMessage('error', 'Silinemedi: ' + error.message)
    else onLibraryChange()
  }

  const sortedLibrary = [...library].sort((a, b) => Number(b.favorite) - Number(a.favorite))
  const warn = tab === 'quick' ? macroWarning() : ''

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-top">
          <button className="icon-btn pill-close" aria-label="Kapat" onClick={onClose}>✕</button>
          <select className="pill-select" value={hour} onChange={(e) => setHour(Number(e.target.value))}>
            {HOUR_OPTIONS.map((h) => (
              <option key={h} value={h}>{pad(h)}</option>
            ))}
          </select>
          <div className="pill-counter">{projected}{targets && ` / ${targets.calories}`}</div>
        </div>

        {!editing && !detail && (
          <div className="sheet-tabs">
            {[['search', '🔍 Ara'], ['quick', '🚀 Hızlı Ekle'], ['library', '📖 Kitaplık']].map(([key, label]) => (
              <button key={key} className={`sheet-tab ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="sheet-body">
          {detail && d ? (
            <div className="detail">
              <div className="detail-head">
                <button className="icon-btn" aria-label="Geri" onClick={() => setDetail(null)}>‹</button>
                <h3>{detail.food.name}</h3>
              </div>

              <div className="detail-macros">
                <div className="dm-main"><b>{d.cal}</b><span>Kalori</span></div>
                <div className="dm"><i className="pct pct-p">{d.split.p}%</i><b>{d.p}</b><span>Protein</span></div>
                <div className="dm"><i className="pct pct-f">{d.split.f}%</i><b>{d.f}</b><span>Yağ</span></div>
                <div className="dm"><i className="pct pct-c">{d.split.c}%</i><b>{d.c}</b><span>Karb.</span></div>
              </div>

              <button className="chip-btn" onClick={toggleFavorite}>
                {libItem?.favorite ? '♥' : '♡'} Favori
              </button>

              {detail.food.per100 && (
                <p className="food-source">
                  100 g: {detail.food.per100.calories} kcal · {detail.food.per100.protein}P {detail.food.per100.fat}F {detail.food.per100.carbs}C
                  <br />
                  Kaynak: {SOURCES[detail.food.source]}
                </p>
              )}

              {targets && <>
              <div className="section-title">Hedeflere etkisi</div>
              <div className="impact">
                {[
                  ['Kalori', d.cal, targets.calories, 'var(--c-kcal)'],
                  ['Protein', d.p, targets.protein, 'var(--c-protein)'],
                  ['Yağ', d.f, targets.fat, 'var(--c-fat)'],
                  ['Karb.', d.c, targets.carbs, 'var(--c-carbs)'],
                ].map(([label, v, t, color]) => {
                  const pct = t ? Math.round((v / t) * 100) : 0
                  return (
                    <div className="impact-item" key={label}>
                      <div className="impact-ring" style={{ '--p': Math.min(100, pct), '--rc': color }}>
                        <div className="impact-inner">{pct}%</div>
                      </div>
                      <span>{label}</span>
                    </div>
                  )
                })}
              </div>
              </>}

              <div className="section-title">Miktar</div>
              <div className="amount-row">
                <input
                  type="number" step="any" inputMode="decimal" autoFocus
                  value={detail.qty}
                  onChange={(e) => setDetail({ ...detail, qty: e.target.value, error: '' })}
                  className={detail.error ? 'invalid' : ''}
                />
                <span className="amount-unit">{detail.unit === 'g' ? 'g' : `× ${detail.food.serving}`}</span>
              </div>
              {detail.error && <span className="field-error">{detail.error}</span>}

              {d.grams && (
                <div className="chips">
                  <button className={`chip ${detail.unit === 'serving' ? 'active' : ''}`} onClick={() => changeUnit('serving')}>
                    porsiyon
                  </button>
                  <button className={`chip ${detail.unit === 'g' ? 'active' : ''}`} onClick={() => changeUnit('g')}>
                    gram
                  </button>
                </div>
              )}

              <button className="btn-block" onClick={confirmDetail}>Ekle</button>
            </div>
          ) : (
            <>
              {tab === 'search' && (
                <>
                  <input placeholder="Yiyecek ara (ör. yoğurt, pilav)" value={query}
                    onChange={(e) => setQuery(e.target.value)} autoFocus />
                  {results ? (
                    results.length === 0 ? (
                      <p className="empty">Sonuç yok. “Hızlı Ekle” sekmesinden kendin ekleyebilirsin.</p>
                    ) : (
                      results.slice(0, 40).map((f) => renderFood(f))
                    )
                  ) : (
                    <>
                      {recent.length > 0 && (
                        <>
                          <div className="section-title">Son eklenenler</div>
                          {recent.slice(0, 8).map((f) => renderFood(f))}
                        </>
                      )}
                      <div className="section-title">Kategoriler</div>
                      <div className="chip-scroll">
                        <button type="button" className={`chip ${category === null ? 'active' : ''}`} onClick={() => setCategory(null)}>
                          Yaygın
                        </button>
                        {Object.entries(CATEGORIES).map(([key, label]) => (
                          <button key={key} type="button" className={`chip ${category === key ? 'active' : ''}`}
                            onClick={() => setCategory(key)}>
                            {label}
                          </button>
                        ))}
                      </div>
                      {category === null
                        ? POPULAR.filter((f) => !recentNames.has(norm(f.name))).slice(0, 15).map((f) => renderFood(f))
                        : FOODS.filter((f) => f.category === category).map((f) => renderFood(f))}
                    </>
                  )}
                </>
              )}

              {tab === 'quick' && (
                <form onSubmit={submitQuick} noValidate>
                  <Field label="Ad" value={quick.name} error={quickErrors.name} placeholder="Örn: Tavuklu salata"
                    onChange={(e) => setQuick({ ...quick, name: e.target.value })} />
                  <Field label="Enerji (kcal)" type="number" value={quick.calories} error={quickErrors.calories}
                    onChange={(e) => setQuick({ ...quick, calories: e.target.value })} />
                  <div className="quick-grid">
                    <Field label="Protein (g)" type="number" value={quick.protein} error={quickErrors.protein}
                      onChange={(e) => setQuick({ ...quick, protein: e.target.value })} />
                    <Field label="Yağ (g)" type="number" value={quick.fat} error={quickErrors.fat}
                      onChange={(e) => setQuick({ ...quick, fat: e.target.value })} />
                    <Field label="Karb. (g)" type="number" value={quick.carbs} error={quickErrors.carbs}
                      onChange={(e) => setQuick({ ...quick, carbs: e.target.value })} />
                  </div>
                  {warn && <div className="alert alert-warning">⚠️ {warn}</div>}
                  {!editing && (
                    <label className="check-row">
                      <input type="checkbox" checked={quick.saveToLibrary}
                        onChange={(e) => setQuick({ ...quick, saveToLibrary: e.target.checked })} />
                      Kitaplığıma da kaydet
                    </label>
                  )}
                  <button type="submit" className="btn-block btn-secondary" disabled={saving}>
                    {editing ? 'Güncelle' : 'Listeye Ekle'}
                  </button>
                </form>
              )}

              {tab === 'library' && (
                <>
                  <div className="list-header">
                    <div className="section-title" style={{ margin: 0 }}>Kitaplığım</div>
                    <button className="btn-small btn-secondary" onClick={() => setShowNew(!showNew)}>
                      {showNew ? 'Vazgeç' : '+ Yeni yiyecek'}
                    </button>
                  </div>

                  {showNew && (
                    <form onSubmit={createFood} noValidate className="new-food">
                      <Field label="Ad" value={newFood.name} error={newErrors.name}
                        onChange={(e) => setNewFood({ ...newFood, name: e.target.value })} />
                      <Field label="Porsiyon (ör. 1 kase (150 g))" value={newFood.serving} error={newErrors.serving}
                        onChange={(e) => setNewFood({ ...newFood, serving: e.target.value })} />
                      <Field label="Enerji (kcal)" type="number" value={newFood.calories} error={newErrors.calories}
                        onChange={(e) => setNewFood({ ...newFood, calories: e.target.value })} />
                      <div className="quick-grid">
                        <Field label="Protein (g)" type="number" value={newFood.protein} error={newErrors.protein}
                          onChange={(e) => setNewFood({ ...newFood, protein: e.target.value })} />
                        <Field label="Yağ (g)" type="number" value={newFood.fat} error={newErrors.fat}
                          onChange={(e) => setNewFood({ ...newFood, fat: e.target.value })} />
                        <Field label="Karb. (g)" type="number" value={newFood.carbs} error={newErrors.carbs}
                          onChange={(e) => setNewFood({ ...newFood, carbs: e.target.value })} />
                      </div>
                      <button type="submit" className="btn-block btn-secondary">Kitaplığa Ekle</button>
                    </form>
                  )}

                  {sortedLibrary.length === 0 ? (
                    <p className="empty">Kitaplığın boş. “Yeni yiyecek” ile ekleyebilirsin.</p>
                  ) : (
                    sortedLibrary.map((f) =>
                      renderFood(
                        { ...f, id: 'l-' + f.id, emoji: '⭐' },
                        <>
                          <button className="icon-btn icon-btn-sm" aria-label="Favori" onClick={() => toggleLibFavorite(f)}>
                            {f.favorite ? '♥' : '♡'}
                          </button>
                          <button className="icon-btn icon-btn-sm" aria-label="Sil" onClick={() => deleteFood(f)}>🗑</button>
                        </>
                      )
                    )
                  )}
                </>
              )}
            </>
          )}
        </div>

        {!editing && (
          <div className="sheet-footer">
            {basket.length > 0 && (
              <div className="basket">
                {basket.map((b) => (
                  <div className="basket-item" key={b.key}>
                    <span className="basket-name">{b.food.name}{suffixOf(b)}</span>
                    <span className="muted">{Math.round(Number(b.food.calories) * b.qty)} kcal</span>
                    <div className="qty">
                      <button aria-label="Azalt" onClick={() => changeQty(b.key, -0.5)}>−</button>
                      <b>{qtyText(b.qty)}</b>
                      <button aria-label="Artır" onClick={() => changeQty(b.key, 0.5)}>+</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <button className="btn-block" disabled={basket.length === 0 || saving} onClick={saveBasket}>
              {saving ? 'Kaydediliyor...' : `Kaydet (${basket.length})`}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}