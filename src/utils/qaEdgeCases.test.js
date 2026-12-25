import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatCSV } from './exportCsv.js'
import { calcMacroTargets, calcWeeklyTrend } from './calculations.js'
import { parseGPX, parseTCX, parseActivityCSV, parseWearableFile } from './wearableParser.js'
import { computePersonalRecords, computeNutritionAdherence, suggestGoalProgress } from './workoutAnalytics.js'
import { computeStreakAndHeatmap } from './streakAnalytics.js'

test('formatCSV prevents Excel formula injection and escapes semicolons and quotes', () => {
  const csv = formatCSV(
    [{ name: '=CMD()', note: 'Yumurta; "haşlanmış"' }],
    [
      { key: 'name', label: 'Ad' },
      { key: 'note', label: 'Not' },
    ]
  )
  assert.ok(csv.startsWith('\uFEFF'))
  assert.ok(csv.includes("'=CMD()"))
  assert.ok(csv.includes('"Yumurta; ""haşlanmış"""'))
})

test('parseGPX handles reversed timestamps and GPS teleport spikes safely', () => {
  const gpx = `<?xml version="1.0"?>
  <gpx version="1.1">
    <trk>
      <name>Bozuk Zaman</name>
      <trkseg>
        <trkpt lat="40.9600" lon="29.0600"><ele>10</ele><time>2026-12-10T07:30:00Z</time></trkpt>
        <trkpt lat="55.0000" lon="10.0000"><ele>10</ele><time>2026-12-10T07:20:00Z</time></trkpt>
        <trkpt lat="40.9700" lon="29.0600"><ele>20</ele><time>2026-12-10T07:00:00Z</time></trkpt>
      </trkseg>
    </trk>
  </gpx>`
  const items = parseGPX(gpx, { weightKg: 70 })
  assert.equal(items.length, 1)
  assert.equal(items[0].duration_min, 30)
  assert.ok(items[0].calories_burned > 0)
})

test('parseTCX rejects zero-duration empty activities and parseWearableFile handles extensionless XML', () => {
  const emptyTcx = `<TrainingCenterDatabase><Activities><Activity Sport="Running"><Lap><TotalTimeSeconds>0</TotalTimeSeconds></Lap></Activity></Activities></TrainingCenterDatabase>`
  assert.throws(() => parseTCX(emptyTcx), /geçerli süreye/i)

  const xml = `<HealthData><Workout workoutActivityType="HKWorkoutActivityTypeYoga" duration="30" durationUnit="min" startDate="2026-12-15 10:00:00 +0300" /></HealthData>`
  const parsed = parseWearableFile('apple_export_no_ext', xml)
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].type, 'Yoga')
})

test('parseActivityCSV rejects extreme durations and clamps calories and distance', () => {
  const header = 'Date,Type,Duration,Calories,Distance\n'
  assert.throws(() => parseActivityCSV(header + '2026-12-15,Running,99999,999999,9999'), /süre/i)
  const csv = header + '2026-12-15,Running,600,999999,9999'
  const items = parseActivityCSV(csv)
  assert.equal(items[0].duration_min, 600)
  assert.equal(items[0].calories_burned, 10000)
  assert.equal(items[0].distance_km, 500)
})

test('calcMacroTargets handles zero-carb extreme low_carb floor without NaN', () => {
  const year = new Date().getFullYear()
  const targets = calcMacroTargets({
    birth_year: year - 30,
    weight_kg: 120,
    height_cm: 165,
    gender: 'male',
    activity_level: 'sedentary',
    goal_type: 'lose',
    weekly_rate_kg: 1,
    diet_style: 'low_carb',
  })
  assert.ok(Number.isFinite(targets.calories))
  assert.ok(Number.isFinite(targets.carbs))
  assert.ok(targets.carbs >= 0)
})

test('calcWeeklyTrend returns null for insufficient span or identical dates', () => {
  assert.equal(calcWeeklyTrend([{ logged_at: '2026-12-10', weight_kg: 75 }]), null)
  assert.equal(
    calcWeeklyTrend([
      { logged_at: '2026-12-10', weight_kg: 75 },
      { logged_at: '2026-12-12', weight_kg: 74 },
    ]),
    null
  )
})

test('analytics utilities gracefully handle empty, null and malformed records', () => {
  assert.deepEqual(computePersonalRecords([{}, { details: null }, { details: { exercises: [{ name: '', sets: -1, reps: 0 }] } }]), [])
  assert.equal(computeNutritionAdherence([], null, 7).loggedDays, 0)
  assert.equal(suggestGoalProgress({ status: 'completed', goal_type: 'Kilo verme' }, {}), null)
  assert.equal(computeStreakAndHeatmap([], [], 28).currentStreak, 0)
})
