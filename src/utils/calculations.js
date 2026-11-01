// Saf JavaScript hesaplama modülü (React'ten bağımsız)

export const ACTIVITY_LEVELS = {
  sedentary: { label: 'Hareketsiz (masa başı)', factor: 1.2 },
  light: { label: 'Hafif aktif (haftada 1-3 gün)', factor: 1.375 },
  moderate: { label: 'Orta aktif (haftada 3-5 gün)', factor: 1.55 },
  high: { label: 'Çok aktif (haftada 6-7 gün)', factor: 1.725 },
}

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

export function calcMacroTargets(profile) {
  const t = calcDailyTarget(profile)
  const calories = t ? t.maintenance : 2200
  const weight = Number(profile?.weight_kg) || 70
  const protein = Math.round(weight * 1.8)
  const fat = Math.round((calories * 0.25) / 9)
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4))
  return { calories, protein, fat, carbs, estimated: !t }
}