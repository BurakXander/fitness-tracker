// en-CA biçimi YYYY-AA-GG verir, veritabanındaki tarihlerle doğrudan karşılaştırılır
const fmt = (d) => d.toLocaleDateString('en-CA')

// Son `days` günün hücrelerini, güncel seriyi ve en iyi seriyi hesaplar
export function computeStreakAndHeatmap(meals = [], activities = [], days = 28, now = new Date()) {
  // Gün başına öğün ve antrenman sayısı
  const mealMap = new Map()
  meals.forEach((m) => {
    if (!m.meal_date) return
    mealMap.set(m.meal_date, (mealMap.get(m.meal_date) || 0) + 1)
  })

  const actMap = new Map()
  activities.forEach((a) => {
    if (!a.activity_date) return
    actMap.set(a.activity_date, (actMap.get(a.activity_date) || 0) + 1)
  })

  const cells = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const date = fmt(d)
    const mealCount = mealMap.get(date) || 0
    const activityCount = actMap.get(date) || 0
    // Seviye: 0 kayıt yok, 1 az öğün, 2 antrenman veya 3+ öğün, 3 ikisi birden
    let level = 0
    if (mealCount > 0 && activityCount > 0) level = 3
    else if (activityCount > 0 || mealCount >= 3) level = 2
    else if (mealCount > 0) level = 1
    cells.push({ date, mealCount, activityCount, level })
  }

  // En iyi seri: arka arkaya dolu günlerin en uzunu
  let bestStreak = 0
  let run = 0
  cells.forEach((c) => {
    if (c.level > 0) {
      run += 1
      if (run > bestStreak) bestStreak = run
    } else {
      run = 0
    }
  })

  // Güncel seri bugünden geriye doğru sayılır.
  // Bugün henüz kayıt yoksa seri bozulmuş sayılmaz, dünden başlanır.
  let currentStreak = 0
  let idx = cells.length - 1
  if (idx >= 0 && cells[idx].level === 0) idx -= 1
  while (idx >= 0 && cells[idx].level > 0) {
    currentStreak += 1
    idx -= 1
  }

  const activeDays = cells.filter((c) => c.level > 0).length

  return {
    cells,
    currentStreak,
    bestStreak,
    activeDays,
    totalDays: days,
  }
}
