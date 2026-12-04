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

// Mifflin-St Jeor denklemi
export function calcBMR(weightKg, heightCm, age, gender) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return gender === 'female' ? base - 161 : base + 5
}

export function calcDailyTarget(profile) {
  if (!profile) return null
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
  const t = calcDailyTarget(profile)
  const maintenance = t ? t.maintenance : 2200
  const adjustment = calcDailyAdjustment(profile)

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
    limited: maintenance + adjustment < floor,
    estimated: !t,
  }
}
