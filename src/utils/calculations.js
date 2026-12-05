// Saf JavaScript hesaplama modülü (React'ten bağımsız)

export const ACTIVITY_LEVELS = {
  sedentary: { label: 'Hareketsiz (masa başı)', factor: 1.2 },
  light: { label: 'Hafif aktif (haftada 1-3 gün)', factor: 1.375 },
  moderate: { label: 'Orta aktif (haftada 3-5 gün)', factor: 1.55 },
  high: { label: 'Çok aktif (haftada 6-7 gün)', factor: 1.725 },
}

export const GOAL_TYPES = {
  lose: { label: 'Kilo ver', sign: -1 },
  maintain: { label: 'Kilonu koru', sign: 0 },
  gain: { label: 'Kilo al', sign: 1 },
}

// protein: kg başına gram, fatShare: kalorinin yağdan gelen oranı
export const DIET_STYLES = {
  balanced: { label: 'Dengeli', protein: 1.8, fatShare: 0.25 },
  low_fat: { label: 'Düşük yağ', protein: 1.8, fatShare: 0.2 },
  low_carb: { label: 'Düşük karbonhidrat', protein: 2.0, fatShare: 0.4 },
  high_protein: { label: 'Yüksek protein', protein: 2.2, fatShare: 0.25 },
}

// 1 kg vücut yağı yaklaşık 7700 kcal
const KCAL_PER_KG = 7700

// Birth year alone cannot confirm adulthood during the year someone turns 18.
export function isConfirmedAdult(profile, now = new Date()) {
  const year = Number(profile?.birth_year)
  return Number.isInteger(year) && year >= 1900 && now.getFullYear() - year >= 19
}

// Mifflin-St Jeor denklemi
export function calcBMR(weightKg, heightCm, age, gender) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return gender === 'female' ? base - 161 : base + 5
}

export function calcDailyTarget(profile) {
  if (!isConfirmedAdult(profile)) return null
  const { weight_kg, height_cm, birth_year, gender, activity_level } = profile
  if (!weight_kg || !height_cm || !birth_year || !gender) return null

  const age = new Date().getFullYear() - Number(birth_year)
  const bmr = calcBMR(Number(weight_kg), Number(height_cm), age, gender)
  const factor = ACTIVITY_LEVELS[activity_level]?.factor ?? 1.55

  return { bmr: Math.round(bmr), maintenance: Math.round(bmr * factor) }
}

// Hedefe göre günlük kalori farkı (kilo verirken negatif)
export function calcDailyAdjustment(profile) {
  const sign = GOAL_TYPES[profile?.goal_type]?.sign ?? 0
  const rate = Number(profile?.weekly_rate_kg) || 0
  return Math.round((sign * rate * KCAL_PER_KG) / 7)
}

export function calcMacroTargets(profile) {
  if (!isConfirmedAdult(profile)) return null
  const t = calcDailyTarget(profile)
  const maintenance = t ? t.maintenance : 2200
  // Hedef farkı + haftalık check-in düzeltmesi
  const checkin = Number(profile?.calorie_adjustment) || 0
  const adjustment = calcDailyAdjustment(profile) + checkin

  // Kalori BMR'nin (ya da 1200'ün) altına düşmesin
  const floor = t ? Math.max(1200, t.bmr) : 1200
  const calories = Math.max(floor, maintenance + adjustment)

  const style = DIET_STYLES[profile?.diet_style] ?? DIET_STYLES.balanced
  const weight = Number(profile?.weight_kg) || 70
  const protein = Math.round(weight * style.protein)
  const fat = Math.round((calories * style.fatShare) / 9)
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4))

  return {
    calories,
    protein,
    fat,
    carbs,
    maintenance,
    adjustment,
    checkin,
    limited: maintenance + adjustment < floor,
    estimated: !t,
  }
}

// ---------- Haftalık check-in ----------

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_STEP = 200 // bir check-in'de en fazla değişim (kcal)
const MAX_TOTAL = 600 // toplam düzeltme sınırı (kcal)

// Son check-in'den bu yana en az 7 gün geçti mi
export function isCheckinDue(profile, now = new Date()) {
  if (!profile?.last_checkin_at) return true
  const last = new Date(profile.last_checkin_at + 'T12:00:00')
  return now - last >= 7 * DAY_MS
}

// Kilo kayıtlarından haftalık değişim (kg/hafta), en küçük kareler eğimi
export function calcWeeklyTrend(logs) {
  const points = logs
    .filter((l) => l.weight_kg && l.logged_at)
    .map((l) => ({ x: new Date(l.logged_at).getTime() / DAY_MS, y: Number(l.weight_kg) }))
  if (points.length < 2) return null

  const span = Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x))
  if (span < 6) return null // en az ~1 haftalık veri gerekli

  const n = points.length
  const mx = points.reduce((s, p) => s + p.x, 0) / n
  const my = points.reduce((s, p) => s + p.y, 0) / n
  const num = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0)
  const den = points.reduce((s, p) => s + (p.x - mx) ** 2, 0)
  if (den === 0) return null
  return (num / den) * 7
}

// Check-in sonucu: beklenen ve gerçek hız, önerilen kalori değişimi
export function calcCheckin(profile, logs) {
  const actual = calcWeeklyTrend(logs)
  const sign = GOAL_TYPES[profile?.goal_type]?.sign ?? 0
  const expected = sign * (Number(profile?.weekly_rate_kg) || 0)
  const current = Number(profile?.calorie_adjustment) || 0

  if (actual === null) {
    return { ready: false, actual: null, expected, change: 0, newAdjustment: current }
  }

  // Gerçek hız beklenenden yüksekse kalori azalır, düşükse artar.
  // Kilo kaybı kısmen su olabileceği için farkın yarısı uygulanır.
  const diff = actual - expected
  let change = (-diff * KCAL_PER_KG) / 7 / 2
  change = Math.max(-MAX_STEP, Math.min(MAX_STEP, change))
  change = Math.round(change / 25) * 25

  const newAdjustment = Math.max(-MAX_TOTAL, Math.min(MAX_TOTAL, current + change))
  return {
    ready: true,
    actual: Math.round(actual * 100) / 100,
    expected,
    change: newAdjustment - current,
    newAdjustment,
  }
}
