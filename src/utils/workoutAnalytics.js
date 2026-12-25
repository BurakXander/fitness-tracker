import { EXERCISES } from './activityCalc.js'

// Hareket adından kas grubuna hızlı erişim: { 'Squat': 'Bacak', ... }
const EXERCISE_GROUPS = Object.fromEntries(EXERCISES.map((e) => [e.name, e.group]))

// Canlı antrenmandaki hazır programlar
export const WORKOUT_TEMPLATES = [
  {
    key: 'push',
    label: 'Push (İtiş)',
    rest: '90',
    exercises: [
      { name: 'Bench press', sets: '4', reps: '8', kg: '' },
      { name: 'Incline dumbbell press', sets: '3', reps: '10', kg: '' },
      { name: 'Overhead press', sets: '3', reps: '10', kg: '' },
      { name: 'Lateral raise', sets: '3', reps: '12', kg: '' },
      { name: 'Triceps pushdown', sets: '3', reps: '12', kg: '' },
    ],
  },
  {
    key: 'pull',
    label: 'Pull (Çekiş)',
    rest: '90',
    exercises: [
      { name: 'Deadlift', sets: '3', reps: '5', kg: '' },
      { name: 'Barbell row', sets: '4', reps: '8', kg: '' },
      { name: 'Lat pulldown', sets: '3', reps: '10', kg: '' },
      { name: 'Barfiks (pull-up)', sets: '3', reps: '8', kg: '' },
      { name: 'Biceps curl', sets: '3', reps: '12', kg: '' },
    ],
  },
  {
    key: 'legs',
    label: 'Legs (Bacak)',
    rest: '120',
    exercises: [
      { name: 'Squat', sets: '4', reps: '8', kg: '' },
      { name: 'Romanian deadlift', sets: '3', reps: '10', kg: '' },
      { name: 'Leg press', sets: '3', reps: '12', kg: '' },
      { name: 'Leg curl', sets: '3', reps: '12', kg: '' },
      { name: 'Calf raise', sets: '4', reps: '15', kg: '' },
    ],
  },
  {
    key: 'full',
    label: 'Full Body',
    rest: '90',
    exercises: [
      { name: 'Squat', sets: '3', reps: '8', kg: '' },
      { name: 'Bench press', sets: '3', reps: '8', kg: '' },
      { name: 'Barbell row', sets: '3', reps: '8', kg: '' },
      { name: 'Overhead press', sets: '3', reps: '10', kg: '' },
      { name: 'Mekik (crunch)', sets: '3', reps: '15', kg: '' },
    ],
  },
]

// Tamamlanan aynı ardışık setleri düzenleme formunun 20 set sınırına kadar birleştirir.
export function groupCompletedSets(blocks) {
  const exercises = []
  blocks.forEach((block) => {
    block.sets.forEach((set) => {
      if (!set.done) return
      const reps = Number(set.reps)
      const kg = Number(set.kg) > 0 ? Number(set.kg) : null
      const previous = exercises[exercises.length - 1]
      if (previous && previous.name === block.name && previous.reps === reps &&
          previous.kg === kg && previous.sets < 20) {
        previous.sets += 1
      } else {
        exercises.push({ name: block.name, sets: 1, reps, kg })
      }
    })
  })
  return exercises
}

// Tek tekrarda kaldırılabilecek tahmini en yüksek ağırlık (1RM).
// Epley formülü: ağırlık × (1 + tekrar / 30)
export function estimateOneRM(kg, reps) {
  const w = Number(kg)
  const r = Number(reps)
  if (!(w > 0) || !(r > 0)) return 0
  if (r === 1) return Math.round(w * 10) / 10
  return Math.round(w * (1 + r / 30) * 10) / 10
}

// Her hareket için kişisel rekorları ve gelişim geçmişini çıkarır
export function computePersonalRecords(activities = []) {
  const byExercise = new Map()
  // Eskiden yeniye sıralanır, böylece history grafikte doğru yönde ilerler
  const sorted = [...activities].sort((a, b) =>
    String(a.activity_date || '').localeCompare(String(b.activity_date || ''))
  )

  sorted.forEach((act) => {
    const list = act.details?.exercises
    if (!Array.isArray(list) || list.length === 0) return

    const sessionExercises = new Map()
    list.forEach((ex) => {
      const sets = Number(ex.sets) || 0
      const reps = Number(ex.reps) || 0
      const kg = Number(ex.kg) || 0
      if (!ex.name || sets <= 0 || reps <= 0) return

      const volume = sets * reps * kg
      const oneRM = estimateOneRM(kg, reps)
      const session = sessionExercises.get(ex.name) || {
        sets: 0, volume: 0, kg: 0, reps: 0, oneRM: 0,
      }
      session.sets += sets
      session.volume += volume
      if (kg > session.kg || (kg === session.kg && reps > session.reps)) {
        session.kg = kg
        session.reps = reps
      }
      session.oneRM = Math.max(session.oneRM, oneRM)
      sessionExercises.set(ex.name, session)
    })

    sessionExercises.forEach((session, name) => {
      session.volume = Math.round(session.volume)
      const entry = byExercise.get(name) || {
        name,
        group: EXERCISE_GROUPS[name] || 'Diğer',
        bestWeight: 0,
        bestWeightReps: 0,
        bestWeightDate: null,
        bestOneRM: 0,
        bestOneRMDate: null,
        bestVolume: 0,
        totalSets: 0,
        sessions: 0,
        history: [],
      }

      entry.sessions += 1
      entry.totalSets += session.sets
      if (session.volume > entry.bestVolume) entry.bestVolume = session.volume
      if (session.kg > entry.bestWeight ||
          (session.kg === entry.bestWeight && session.reps > entry.bestWeightReps)) {
        entry.bestWeight = session.kg
        entry.bestWeightReps = session.reps
        entry.bestWeightDate = act.activity_date
      }
      if (session.oneRM > entry.bestOneRM) {
        entry.bestOneRM = session.oneRM
        entry.bestOneRMDate = act.activity_date
      }
      if (session.kg > 0) {
        entry.history.push({
          date: act.activity_date,
          ...session,
        })
      }

      byExercise.set(name, entry)
    })
  })

  return [...byExercise.values()].sort(
    (a, b) => b.bestOneRM - a.bestOneRM || b.bestWeight - a.bestWeight || b.sessions - a.sessions
  )
}

// Kas grubu başına toplam set ve hacim (set × tekrar × kg)
export function computeMuscleGroupSets(activities = []) {
  const groups = new Map()
  activities.forEach((act) => {
    const list = act.details?.exercises
    if (!Array.isArray(list)) return
    list.forEach((ex) => {
      const sets = Number(ex.sets) || 0
      const reps = Number(ex.reps) || 0
      const kg = Number(ex.kg) || 0
      if (sets <= 0) return
      const group = EXERCISE_GROUPS[ex.name] || 'Diğer'
      const cur = groups.get(group) || { group, sets: 0, volume: 0 }
      cur.sets += sets
      cur.volume += sets * reps * kg
      groups.set(group, cur)
    })
  })

  return [...groups.values()]
    .map((group) => ({ ...group, volume: Math.round(group.volume) }))
    .sort((a, b) => b.sets - a.sets)
}

// Güç sekmesinin üstündeki toplamlar
export function computeStrengthSummary(activities = []) {
  let sessions = 0
  let totalVolume = 0
  let totalSets = 0
  activities.forEach((act) => {
    const list = act.details?.exercises
    if (!Array.isArray(list) || list.length === 0) return
    sessions += 1
    list.forEach((ex) => {
      const sets = Number(ex.sets) || 0
      const reps = Number(ex.reps) || 0
      const kg = Number(ex.kg) || 0
      totalSets += sets
      totalVolume += sets * reps * kg
    })
  })
  return {
    sessions,
    totalSets,
    totalVolume: Math.round(totalVolume),
  }
}

// Son `days` günün beslenme ortalamaları ve hedefe uyumu
export function computeNutritionAdherence(meals = [], targets = null, days = 7, now = new Date()) {
  const cutoffDate = new Date(now)
  cutoffDate.setDate(cutoffDate.getDate() - (days - 1))
  const cutoff = cutoffDate.toLocaleDateString('en-CA')

  // Öğünleri güne göre topla
  const byDay = new Map()
  meals.forEach((m) => {
    if (!m.meal_date || m.meal_date < cutoff) return
    const cur = byDay.get(m.meal_date) || { calories: 0, protein: 0, fat: 0, carbs: 0 }
    cur.calories += Number(m.calories || 0)
    cur.protein += Number(m.protein || 0)
    cur.fat += Number(m.fat || 0)
    cur.carbs += Number(m.carbs || 0)
    byDay.set(m.meal_date, cur)
  })

  const dayList = [...byDay.values()]
  const loggedDays = dayList.length
  if (loggedDays === 0) {
    return {
      loggedDays: 0,
      avgCalories: 0,
      avgProtein: 0,
      avgFat: 0,
      avgCarbs: 0,
      calorieHitDays: 0,
      proteinHitDays: 0,
      adherencePct: null,
      macroSplit: { proteinPct: 0, fatPct: 0, carbsPct: 0 },
    }
  }

  // Ortalama 7'ye değil, kayıt girilen gün sayısına bölünür
  const sum = (key) => dayList.reduce((s, d) => s + d[key], 0)
  const avgCalories = Math.round(sum('calories') / loggedDays)
  const avgProtein = Math.round(sum('protein') / loggedDays)
  const avgFat = Math.round(sum('fat') / loggedDays)
  const avgCarbs = Math.round(sum('carbs') / loggedDays)

  // 1 g protein ve karbonhidrat 4 kcal, 1 g yağ 9 kcal
  const macroKcal = avgProtein * 4 + avgFat * 9 + avgCarbs * 4
  const macroSplit =
    macroKcal > 0
      ? {
          proteinPct: Math.round(((avgProtein * 4) / macroKcal) * 100),
          fatPct: Math.round(((avgFat * 9) / macroKcal) * 100),
          carbsPct: Math.round(((avgCarbs * 4) / macroKcal) * 100),
        }
      : { proteinPct: 0, fatPct: 0, carbsPct: 0 }

  let calorieHitDays = 0
  let proteinHitDays = 0
  let adherencePct = null

  if (targets?.calories > 0) {
    dayList.forEach((d) => {
      const ratio = d.calories / targets.calories
      // Kaloride ±%12 sapma ve proteinin %90'ı hedefe uymuş sayılır
      if (ratio >= 0.88 && ratio <= 1.12) calorieHitDays += 1
      if (targets.protein > 0 && d.protein >= targets.protein * 0.9) proteinHitDays += 1
    })
    adherencePct = Math.round((calorieHitDays / loggedDays) * 100)
  }

  return {
    loggedDays,
    avgCalories,
    avgProtein,
    avgFat,
    avgCarbs,
    calorieHitDays,
    proteinHitDays,
    adherencePct,
    macroSplit,
  }
}

// Hedefin ilerlemesini kayıtlardan hesaplar. Hesaplanamıyorsa null döner.
export function suggestGoalProgress(goal, { activities = [], weightLogs = [], now = new Date() } = {}) {
  if (!goal || goal.status !== 'active') return null
  const createdDate = goal.created_at ? String(goal.created_at).slice(0, 10) : null

  if (goal.goal_type === 'Haftalık antrenman') {
    const d = new Date(now)
    // Haftanın pazartesisine dön (getDay pazarı 0 sayar)
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    const weekStart = d.toLocaleDateString('en-CA')
    const count = activities.filter((a) => a.activity_date >= weekStart).length
    return { value: count, reason: 'Bu haftaki antrenman sayısı' }
  }

  if (goal.goal_type === 'Toplam kalori yakma') {
    const list = createdDate ? activities.filter((a) => a.activity_date >= createdDate) : activities
    const total = Math.round(list.reduce((s, a) => s + Number(a.calories_burned || 0), 0))
    return { value: total, reason: 'Aktivitelerde yakılan toplam kalori' }
  }

  if (goal.goal_type === 'Adım / mesafe') {
    const list = createdDate ? activities.filter((a) => a.activity_date >= createdDate) : activities
    const km = list.reduce((s, a) => s + Number(a.details?.distance || 0), 0)
    const rounded = Math.round(km * 10) / 10
    if (rounded <= 0) return null
    return { value: rounded, reason: 'Kayıtlı aktivitelerdeki toplam mesafe' }
  }

  if (goal.goal_type === 'Kilo verme') {
    const sorted = [...weightLogs]
      .filter((w) => w.weight_kg && w.logged_at)
      .sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)))
    const afterStart = createdDate
      ? sorted.filter((w) => String(w.logged_at).slice(0, 10) >= createdDate)
      : sorted
    if (afterStart.length < 2) return null
    const base = afterStart[0]
    const latest = afterStart[afterStart.length - 1]
    const lost = Math.max(0, Math.round((Number(base.weight_kg) - Number(latest.weight_kg)) * 10) / 10)
    return { value: lost, reason: `${base.weight_kg} kg → ${latest.weight_kg} kg tartı değişimi` }
  }

  return null
}

// Süre sayaçla değil saat farkıyla bulunur.
// Telefon ekranı kapanıp sayaç dursa bile sonuç doğru kalır.
export function calcElapsedSeconds(startedAt, nowMs = Date.now()) {
  if (!startedAt || nowMs <= startedAt) return 0
  return Math.floor((nowMs - startedAt) / 1000)
}

// Dinlenmenin bitmesine kalan saniye
export function calcRestRemaining(restEndsAt, nowMs = Date.now()) {
  if (!restEndsAt || nowMs >= restEndsAt) return 0
  return Math.ceil((restEndsAt - nowMs) / 1000)
}
