// Aktivite kalori hesapları (React'ten bağımsız, saf JavaScript)
//
// Kaynaklar:
// - Yürüyüş / koşu: ACSM metabolik denklemleri (hız + eğim → oksijen tüketimi)
// - Diğerleri: Compendium of Physical Activities (MET değerleri)
// Kalori = MET × kilo (kg) × süre (saat)   |   1 MET ≈ 3.5 ml O2/kg/dk, 1 L O2 ≈ 5 kcal

export const ACTIVITY_TYPES = {
  Yürüyüş: { icon: '🚶', mode: 'treadmill' },
  Koşu: { icon: '🏃', mode: 'treadmill' },
  'Doğa yürüyüşü': { icon: '🥾', mode: 'intensity' },
  'Ağırlık / Fitness': { icon: '🏋️', mode: 'strength' },
  Bisiklet: { icon: '🚴', mode: 'intensity' },
  Yüzme: { icon: '🏊', mode: 'intensity' },
  Futbol: { icon: '⚽', mode: 'intensity' },
  Yoga: { icon: '🧘', mode: 'intensity' },
  Diğer: { icon: '✨', mode: 'intensity' },
}

// Süre + yoğunluk seçilen aktiviteler için MET değerleri (Compendium)
export const INTENSITIES = {
  'Doğa yürüyüşü': [
    { key: 'easy', label: 'Düz parkur', met: 5.3 },
    { key: 'hills', label: 'İnişli çıkışlı', met: 6.0 },
    { key: 'steep', label: 'Dik yokuş / sırt çantası', met: 7.8 },
  ],
  Bisiklet: [
    { key: 'easy', label: 'Yavaş (<16 km/s)', met: 4.0 },
    { key: 'moderate', label: 'Orta (16–19 km/s)', met: 6.8 },
    { key: 'fast', label: 'Hızlı (19–22 km/s)', met: 8.0 },
    { key: 'race', label: 'Çok hızlı (>22 km/s)', met: 10.0 },
  ],
  Yüzme: [
    { key: 'free_easy', label: 'Serbest, rahat', met: 5.8 },
    { key: 'free_fast', label: 'Serbest, hızlı', met: 9.8 },
    { key: 'breast', label: 'Kurbağalama', met: 5.3 },
    { key: 'back', label: 'Sırtüstü', met: 4.8 },
    { key: 'fly', label: 'Kelebek', met: 13.8 },
  ],
  Futbol: [
    { key: 'casual', label: 'Halı saha / eğlence', met: 7.0 },
    { key: 'match', label: 'Maç (rekabetçi)', met: 10.0 },
  ],
  Yoga: [
    { key: 'hatha', label: 'Hatha / esneme', met: 2.5 },
    { key: 'power', label: 'Power / vinyasa', met: 4.0 },
  ],
  Diğer: [
    { key: 'light', label: 'Hafif', met: 3.0 },
    { key: 'moderate', label: 'Orta', met: 5.0 },
    { key: 'vigorous', label: 'Yoğun', met: 8.0 },
  ],
}

// Ağırlık hareketleri. MET: Compendium (ağır bileşik hareketler 6.0, makine/izolasyon 3.5–5.0, vücut ağırlığı 8.0)
export const EXERCISES = [
  { name: 'Squat', group: 'Bacak', met: 6.0 },
  { name: 'Deadlift', group: 'Sırt', met: 6.0 },
  { name: 'Bench press', group: 'Göğüs', met: 5.0 },
  { name: 'Overhead press', group: 'Omuz', met: 5.0 },
  { name: 'Barbell row', group: 'Sırt', met: 5.0 },
  { name: 'Romanian deadlift', group: 'Bacak', met: 5.0 },
  { name: 'Hip thrust', group: 'Bacak', met: 5.0 },
  { name: 'Lunge', group: 'Bacak', met: 5.0 },
  { name: 'Leg press', group: 'Bacak', met: 5.0 },
  { name: 'Incline dumbbell press', group: 'Göğüs', met: 5.0 },
  { name: 'Lat pulldown', group: 'Sırt', met: 4.0 },
  { name: 'Barfiks (pull-up)', group: 'Sırt', met: 8.0 },
  { name: 'Şınav (push-up)', group: 'Göğüs', met: 8.0 },
  { name: 'Dips', group: 'Göğüs', met: 8.0 },
  { name: 'Leg curl', group: 'Bacak', met: 3.5 },
  { name: 'Leg extension', group: 'Bacak', met: 3.5 },
  { name: 'Biceps curl', group: 'Kol', met: 3.5 },
  { name: 'Triceps pushdown', group: 'Kol', met: 3.5 },
  { name: 'Lateral raise', group: 'Omuz', met: 3.5 },
  { name: 'Cable fly', group: 'Göğüs', met: 3.5 },
  { name: 'Calf raise', group: 'Bacak', met: 3.5 },
  { name: 'Mekik (crunch)', group: 'Karın', met: 3.8 },
]

export const REST_OPTIONS = [60, 90, 120, 180] // set arası dinlenme (saniye)
const SECONDS_PER_REP = 3 // bir tekrarın ortalama süresi

// ---------- Yürüyüş / koşu (ACSM) ----------
// speedKmh: km/saat, inclinePct: eğim (%)
export function treadmillKcalPerMin(type, speedKmh, inclinePct, weightKg) {
  const v = (speedKmh * 1000) / 60 // m/dk
  const grade = inclinePct / 100
  const vo2 =
    type === 'Koşu'
      ? 0.2 * v + 0.9 * v * grade + 3.5 // koşu denklemi
      : 0.1 * v + 1.8 * v * grade + 3.5 // yürüyüş denklemi
  return (vo2 * weightKg) / 1000 * 5
}

// ---------- Ağırlık antrenmanı ----------
// Her set: tekrar × 3 sn çalışma + dinlenme süresi
export function setSeconds(reps, restSec) {
  return reps * SECONDS_PER_REP + restSec
}

export function strengthSummary(exercises, restSec, weightKg) {
  let seconds = 0
  let kcal = 0
  let volume = 0
  exercises.forEach((e) => {
    const sets = Number(e.sets) || 0
    const reps = Number(e.reps) || 0
    if (!sets || !reps) return
    const met = EXERCISES.find((x) => x.name === e.name)?.met ?? 3.5
    const sec = sets * setSeconds(reps, restSec)
    seconds += sec
    kcal += met * weightKg * (sec / 3600)
    volume += sets * reps * (Number(e.kg) || 0)
  })
  return { minutes: Math.round(seconds / 60), kcal: Math.round(kcal), volume: Math.round(volume) }
}

// ---------- Genel hesap ----------
// form: { type, duration_min, speed, incline, intensity, exercises, rest }
export function estimateActivity(form, weightKg) {
  const w = Number(weightKg) || 70
  const info = ACTIVITY_TYPES[form.type]
  if (!info) return null

  if (info.mode === 'strength') {
    const s = strengthSummary(form.exercises || [], Number(form.rest) || 90, w)
    return s.minutes ? { minutes: s.minutes, kcal: s.kcal, volume: s.volume } : null
  }

  const minutes = Number(form.duration_min) || 0
  if (!minutes) return null

  if (info.mode === 'treadmill') {
    const speed = Number(form.speed) || 0
    if (!speed) return null
    const perMin = treadmillKcalPerMin(form.type, speed, Number(form.incline) || 0, w)
    return { minutes, kcal: Math.round(perMin * minutes), distance: Math.round(speed * (minutes / 60) * 10) / 10 }
  }

  const met = (INTENSITIES[form.type] || []).find((i) => i.key === form.intensity)?.met
  if (!met) return null
  return { minutes, kcal: Math.round(met * w * (minutes / 60)) }
}

// Liste kartında gösterilecek kısa özet
export function describeDetails(type, d) {
  if (!d) return ''
  if (d.exercises?.length) {
    return d.exercises
      .map((e) => `${e.name} ${e.sets}×${e.reps}${Number(e.kg) ? ` · ${e.kg} kg` : ''}`)
      .join(', ')
  }
  if (d.speed) return `${d.speed} km/s · %${d.incline || 0} eğim${d.distance ? ` · ${d.distance} km` : ''}`
  const lvl = (INTENSITIES[type] || []).find((i) => i.key === d.intensity)
  return lvl ? lvl.label : ''
}
