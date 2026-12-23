import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { EXERCISES, REST_OPTIONS } from '../utils/activityCalc'
import {
  WORKOUT_TEMPLATES,
  calcElapsedSeconds,
  calcRestRemaining,
} from '../utils/workoutAnalytics'

const today = () => new Date().toLocaleDateString('en-CA')

// 125 saniye => "02:05"
const formatClock = (totalSec) => {
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

// Dinlenme bitince kısa bir ses. Dosya kullanmadan Web Audio ile üretilir.
const playBeep = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.value = 0.08
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.18)
  } catch {
    return
  }
}

// Şablondaki "4 set" bilgisini tek tek işaretlenebilen set satırlarına açar
const buildBlocks = (list) =>
  list.reduce((blocks, ex, idx) => {
    const count = Math.max(1, Number(ex.sets) || 3)
    const sets = Array.from({ length: count }, () => ({
      reps: String(ex.reps || '8'),
      kg: ex.kg == null ? '' : String(ex.kg),
      done: false,
    }))
    const last = blocks[blocks.length - 1]
    if (last?.name === ex.name) {
      last.sets.push(...sets)
    } else {
      blocks.push({ id: `${ex.name}-${idx}-${Date.now()}`, name: ex.name, sets })
    }
    return blocks
  }, [])

const isValidSet = (set) =>
  Number.isInteger(Number(set.reps)) && Number(set.reps) >= 1 && Number(set.reps) <= 200 &&
  (set.kg === '' || (Number.isFinite(Number(set.kg)) && Number(set.kg) >= 0 && Number(set.kg) <= 500))

// Canlı antrenman: set işaretleme, dinlenme sayacı ve süre takibi
export default function LiveWorkoutSheet({ userId, weightKg, lastStrength, onClose, onSaved, showMessage }) {
  const [phase, setPhase] = useState('setup')
  const [restDuration, setRestDuration] = useState(90)
  const [blocks, setBlocks] = useState(() => buildBlocks(WORKOUT_TEMPLATES[0].exercises))
  const [startedAt, setStartedAt] = useState(null)
  const [restEndsAt, setRestEndsAt] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  // Ref değişince ekran yeniden çizilmez; sesin bir kez çalmasını sağlar
  const restBeepedRef = useRef(true)

  const hasAnyDone = blocks.some((b) => b.sets.some((s) => s.done))
  const guardClose = phase === 'active' || hasAnyDone

  // İşaretli set varken yanlışlıkla kapatmaya karşı onay ister
  const requestClose = useCallback(() => {
    if (guardClose) {
      const ok = window.confirm(
        'Canlı antrenman devam ediyor. Kapatırsan işaretlediğin setler kaybolacak, çıkmak istediğine emin misin?'
      )
      if (!ok) return
    }
    onClose()
  }, [guardClose, onClose])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [requestClose])

  useEffect(() => {
    if (phase !== 'active') return undefined
    // Saat yarım saniyede bir gerçek zamana eşitlenir.
    // Sekmeye geri dönünce de hemen eşitlenir, çünkü tarayıcı arka planda sayacı yavaşlatır.
    const syncClock = () => {
      const t = Date.now()
      setNowMs(t)
      if (restEndsAt && t >= restEndsAt && !restBeepedRef.current) {
        restBeepedRef.current = true
        playBeep()
        setRestEndsAt(null)
      }
    }
    const timer = setInterval(syncClock, 500)
    document.addEventListener('visibilitychange', syncClock)
    window.addEventListener('focus', syncClock)
    // Sayaç ve dinleyiciler temizlenmezse arka planda çalışmaya devam eder
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', syncClock)
      window.removeEventListener('focus', syncClock)
    }
  }, [phase, restEndsAt])

  const elapsedSec = calcElapsedSeconds(startedAt, nowMs)
  const restLeft = calcRestRemaining(restEndsAt, nowMs)

  const startWorkout = () => {
    const t = Date.now()
    setStartedAt(t)
    setNowMs(t)
    setPhase('active')
  }

  // Yalnızca işaretlenen setler sayılır. Kalori = MET × kilo × saat
  const metrics = useMemo(() => {
    const w = Number(weightKg) || 70
    let completedSets = 0
    let totalSets = 0
    let volume = 0
    let metWeighted = 0

    blocks.forEach((b) => {
      const met = EXERCISES.find((e) => e.name === b.name)?.met ?? 4.5
      b.sets.forEach((s) => {
        totalSets += 1
        if (!s.done || !isValidSet(s)) return
        const reps = Number(s.reps)
        const kg = Number(s.kg) || 0
        completedSets += 1
        volume += reps * kg
        metWeighted += met
      })
    })

    const avgMet = completedSets > 0 ? metWeighted / completedSets : 4.5
    const minutes = Math.max(1, Math.round(elapsedSec / 60))
    const kcal = completedSets > 0 ? Math.round(avgMet * w * (minutes / 60)) : 0
    return { completedSets, totalSets, volume: Math.round(volume), minutes, kcal }
  }, [blocks, elapsedSec, weightKg])

  const loadTemplate = (exercises, rest = 90) => {
    setBlocks(buildBlocks(exercises))
    setRestDuration(Number(rest) || 90)
  }

  // İç içe state: yalnızca değişen set kopyalanır, diğerleri aynı kalır
  const updateSet = (bi, si, key, val) => {
    if ((key === 'kg' || key === 'reps') && val !== '' && Number(val) < 0) return
    setBlocks((prev) =>
      prev.map((b, i) =>
        i === bi
          ? { ...b, sets: b.sets.map((s, j) => (j === si ? { ...s, [key]: val } : s)) }
          : b
      )
    )
  }

  // Set tamamlanınca dinlenme sayacı başlar
  const toggleSet = (bi, si) => {
    const target = blocks[bi]?.sets[si]
    if (!target) return
    const nextDone = !target.done
    updateSet(bi, si, 'done', nextDone)
    if (nextDone) {
      const t = Date.now()
      restBeepedRef.current = false
      setNowMs(t)
      setRestEndsAt(t + restDuration * 1000)
    }
  }

  // Dinlenmeyi uzatır veya kısaltır
  const shiftRest = (deltaSec) => {
    const t = Date.now()
    setNowMs(t)
    setRestEndsAt((prev) => {
      if (!prev) return null
      const next = prev + deltaSec * 1000
      if (next <= t) {
        restBeepedRef.current = true
        return null
      }
      return next
    })
  }

  const skipRest = () => {
    restBeepedRef.current = true
    setRestEndsAt(null)
  }

  // Yeni set, son setin tekrar ve ağırlığıyla gelir
  const addSet = (bi) => {
    setBlocks((prev) =>
      prev.map((b, i) => {
        if (i !== bi) return b
        const last = b.sets[b.sets.length - 1] || { reps: '8', kg: '' }
        return { ...b, sets: [...b.sets, { reps: last.reps, kg: last.kg, done: false }] }
      })
    )
  }

  const removeSet = (bi, si) => {
    setBlocks((prev) =>
      prev.map((b, i) =>
        i === bi && b.sets.length > 1
          ? { ...b, sets: b.sets.filter((_, j) => j !== si) }
          : b
      )
    )
  }

  const addExerciseBlock = () => {
    setBlocks((prev) => [
      ...prev,
      ...buildBlocks([{ name: 'Squat', sets: 3, reps: 8, kg: '' }]),
    ])
  }

  const changeBlockName = (bi, name) => {
    setBlocks((prev) => prev.map((b, i) => (i === bi ? { ...b, name } : b)))
  }

  const removeBlock = (bi) => {
    setBlocks((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== bi) : prev))
  }

  // İşaretli setleri özetleyip aktivite olarak kaydeder
  const finishWorkout = async () => {
    if (blocks.some((b) => b.sets.some((s) => s.done && !isValidSet(s)))) {
      showMessage('error', 'Tamamlanan setlerde tekrar 1–200 tam sayı, ağırlık ise 0–500 kg olmalı.')
      return
    }
    if (metrics.completedSets === 0) {
      showMessage('error', 'Kaydetmek için en az 1 seti tamamlandı olarak işaretle.')
      return
    }

    const exercises = blocks.flatMap((b) =>
      b.sets
        .filter((s) => s.done)
        .map((s) => ({
          name: b.name,
          sets: 1,
          reps: Number(s.reps),
          kg: Number(s.kg) > 0 ? Number(s.kg) : null,
        }))
    )

    if (exercises.length === 0) {
      showMessage('error', 'Tamamlanan setlerde geçerli tekrar sayısı (1–200) olmalı.')
      return
    }

    const finalMinutes = Math.max(1, Math.round(calcElapsedSeconds(startedAt, Date.now()) / 60))
    setSaving(true)
    const { error } = await supabase.from('activities').insert({
      user_id: userId,
      type: 'Ağırlık / Fitness',
      duration_min: finalMinutes,
      calories_burned: Math.max(10, metrics.kcal),
      activity_date: today(),
      notes: notes.trim() || `Canlı antrenman (${metrics.completedSets} set)`,
      source: 'manual',
      details: {
        rest: restDuration,
        exercises,
        volume: metrics.volume,
      },
    })
    setSaving(false)

    if (error) {
      showMessage('error', 'Antrenman kaydedilemedi: ' + error.message)
      return
    }
    showMessage('success', `Canlı antrenman kaydedildi (${metrics.completedSets} set · ${metrics.volume} kg).`)
    onSaved()
  }

  const restPct = restDuration > 0 ? Math.min(100, Math.round((restLeft / restDuration) * 100)) : 0

  return (
    <div className="sheet-backdrop" onClick={() => { if (!guardClose) onClose() }}>
      <div className="sheet live-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-top">
          <button type="button" className="icon-btn pill-close" aria-label="Kapat" onClick={requestClose}>✕</button>
          <b className="sheet-title">
            {phase === 'setup' ? 'Canlı antrenman hazırla' : `Canlı antrenman · ${formatClock(elapsedSec)}`}
          </b>
        </div>

        <div className="sheet-body">
          {phase === 'setup' ? (
            <>
              <label>Şablon seç</label>
              <div className="chip-scroll">
                {lastStrength && (
                  <button
                    type="button"
                    className="chip"
                    onClick={() => loadTemplate(lastStrength.details.exercises, lastStrength.details.rest || 90)}
                  >
                    ↺ Son antrenman
                  </button>
                )}
                {WORKOUT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.key}
                    type="button"
                    className="chip"
                    onClick={() => loadTemplate(tpl.exercises, tpl.rest)}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              <label>Set arası dinlenme sayacı</label>
              <div className="chips">
                {REST_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`chip ${restDuration === r ? 'active' : ''}`}
                    onClick={() => setRestDuration(r)}
                  >
                    {r < 120 ? `${r} sn` : `${r / 60} dk`}
                  </button>
                ))}
              </div>

              <label>Seçili hareketler ({blocks.length})</label>
              <div className="live-setup-list">
                {blocks.map((b, bi) => (
                  <div key={b.id} className="live-setup-row">
                    <span>{b.name}</span>
                    <small className="muted">{b.sets.length} set</small>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label="Sil"
                      disabled={blocks.length === 1}
                      onClick={() => removeBlock(bi)}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="btn-small btn-secondary add-exercise" onClick={addExerciseBlock}>
                + Hareket ekle
              </button>
            </>
          ) : (
            <>
              <div className="live-stats">
                <div><b>{metrics.completedSets}/{metrics.totalSets}</b><span>Set</span></div>
                <div><b>{metrics.volume.toLocaleString('tr-TR')}</b><span>Hacim (kg)</span></div>
                <div><b>≈ {metrics.kcal}</b><span>kcal</span></div>
              </div>

              {restLeft > 0 && (
                <div className="rest-banner">
                  <div className="rest-top">
                    <span>Dinlenme sayacı</span>
                    <b>{formatClock(restLeft)}</b>
                    <div className="rest-btns">
                      <button type="button" className="btn-small btn-secondary" onClick={() => shiftRest(-15)}>-15</button>
                      <button type="button" className="btn-small btn-secondary" onClick={() => shiftRest(15)}>+15</button>
                      <button type="button" className="btn-small btn-secondary" onClick={skipRest}>Atla</button>
                    </div>
                  </div>
                  <div className="macro-bar">
                    <div className="macro-fill" style={{ width: `${restPct}%`, background: 'var(--c-kcal)' }} />
                  </div>
                </div>
              )}

              <div className="live-blocks">
                {blocks.map((b, bi) => (
                  <div key={b.id} className="live-block">
                    <div className="live-block-head">
                      <select value={b.name} onChange={(e) => changeBlockName(bi, e.target.value)} aria-label="Hareket">
                        {[...new Set(EXERCISES.map((ex) => ex.group))].map((g) => (
                          <optgroup key={g} label={g}>
                            {EXERCISES.filter((ex) => ex.group === g).map((ex) => (
                              <option key={ex.name} value={ex.name}>{ex.name}</option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        aria-label="Hareketi kaldır"
                        disabled={blocks.length === 1}
                        onClick={() => removeBlock(bi)}
                      >
                        ✕
                      </button>
                    </div>

                    <div className="live-set-head">
                      <span>Set</span><span>Kg</span><span>Tekrar</span><span /><span />
                    </div>
                    {b.sets.map((s, si) => (
                      <div key={si} className={`live-set-row ${s.done ? 'done' : ''}`}>
                        <span className="set-num">{si + 1}</span>
                        <input
                          type="number"
                          step="0.5"
                          inputMode="decimal"
                          placeholder="-"
                          aria-label="Ağırlık (kg)"
                          value={s.kg}
                          onChange={(e) => updateSet(bi, si, 'kg', e.target.value)}
                        />
                        <input
                          type="number"
                          inputMode="numeric"
                          aria-label="Tekrar"
                          value={s.reps}
                          onChange={(e) => updateSet(bi, si, 'reps', e.target.value)}
                        />
                        <button
                          type="button"
                          className={`set-check ${s.done ? 'on' : ''}`}
                          aria-label={`Set ${si + 1} tamamlandı`}
                          onClick={() => toggleSet(bi, si)}
                        >
                          ✓
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          aria-label="Seti sil"
                          disabled={b.sets.length === 1}
                          onClick={() => removeSet(bi, si)}
                        >
                          −
                        </button>
                      </div>
                    ))}
                    <button type="button" className="link-btn" onClick={() => addSet(bi)}>+ Set ekle</button>
                  </div>
                ))}
              </div>

              <button type="button" className="btn-small btn-secondary add-exercise" onClick={addExerciseBlock}>
                + Hareket ekle
              </button>

              <label htmlFor="live-notes">Antrenman notu (opsiyonel)</label>
              <input
                id="live-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Örn: Bench press son sette çok iyiydi"
              />
            </>
          )}
        </div>

        <div className="sheet-footer btn-row">
          {phase === 'setup' ? (
            <button type="button" className="btn-block" onClick={startWorkout}>
              ▶ Antrenmanı Başlat
            </button>
          ) : (
            <button type="button" className="btn-block" disabled={saving || !hasAnyDone} onClick={finishWorkout}>
              {saving ? 'Kaydediliyor...' : `Antrenmanı Bitir ve Kaydet (${metrics.completedSets} set)`}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
