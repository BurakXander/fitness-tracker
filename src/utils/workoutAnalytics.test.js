import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  estimateOneRM,
  computePersonalRecords,
  computeMuscleGroupSets,
  computeStrengthSummary,
  computeNutritionAdherence,
  suggestGoalProgress,
  calcElapsedSeconds,
  calcRestRemaining,
  groupCompletedSets,
} from './workoutAnalytics.js'

test('estimateOneRM computes Epley 1RM and handles edge values', () => {
  assert.equal(estimateOneRM(100, 1), 100)
  assert.equal(estimateOneRM(80, 8), 101.3)
  assert.equal(estimateOneRM(0, 10), 0)
  assert.equal(estimateOneRM(60, 0), 0)
})

test('computePersonalRecords tracks heaviest lifts, 1RM, volume and history', () => {
  const acts = [
    {
      activity_date: '2026-12-01',
      details: {
        exercises: [
          { name: 'Bench press', sets: 4, reps: 8, kg: 60 },
          { name: 'Squat', sets: 4, reps: 8, kg: 80 },
        ],
      },
    },
    {
      activity_date: '2026-12-10',
      details: {
        exercises: [{ name: 'Bench press', sets: 4, reps: 8, kg: 70 }],
      },
    },
  ]

  const prs = computePersonalRecords(acts)
  assert.equal(prs.length, 2)
  const bench = prs.find((x) => x.name === 'Bench press')
  assert.equal(bench.bestWeight, 70)
  assert.equal(bench.bestWeightDate, '2026-12-10')
  assert.equal(bench.sessions, 2)
  assert.equal(bench.history.length, 2)
  assert.equal(bench.group, 'Göğüs')
})

test('computeMuscleGroupSets and computeStrengthSummary aggregate sets and volume', () => {
  const acts = [
    {
      details: {
        exercises: [
          { name: 'Squat', sets: 4, reps: 8, kg: 80 },
          { name: 'Leg curl', sets: 3, reps: 12, kg: 40 },
          { name: 'Bench press', sets: 3, reps: 10, kg: 60 },
        ],
      },
    },
  ]

  const groups = computeMuscleGroupSets(acts)
  assert.equal(groups[0].group, 'Bacak')
  assert.equal(groups[0].sets, 7)

  const summary = computeStrengthSummary(acts)
  assert.equal(summary.sessions, 1)
  assert.equal(summary.totalSets, 10)
  assert.equal(summary.totalVolume, 4 * 8 * 80 + 3 * 12 * 40 + 3 * 10 * 60)
})

test('strength analytics preserve different completed sets within one session', () => {
  const acts = [{
    activity_date: '2026-12-10',
    details: { exercises: [
      { name: 'Squat', sets: 1, reps: 10, kg: 20 },
      { name: 'Squat', sets: 1, reps: 1, kg: 100 },
      { name: 'Squat', sets: 1, reps: 8, kg: 80 },
    ] },
  }]
  const pr = computePersonalRecords(acts)[0]
  assert.equal(pr.sessions, 1)
  assert.equal(pr.totalSets, 3)
  assert.equal(pr.bestWeight, 100)
  assert.equal(pr.bestWeightReps, 1)
  assert.equal(pr.bestOneRM, 101.3)
  assert.equal(pr.bestVolume, 940)
  assert.equal(pr.history.length, 1)
  assert.equal(computeStrengthSummary(acts).totalVolume, 940)
  assert.equal(computeMuscleGroupSets(acts)[0].volume, 940)
})

test('strength volume rounds after adding fractional-weight sets', () => {
  const acts = [{ activity_date: '2026-12-10', details: { exercises: [
    { name: 'Squat', sets: 1, reps: 1, kg: 2.5 },
    { name: 'Squat', sets: 1, reps: 1, kg: 2.5 },
  ] } }]
  assert.equal(computePersonalRecords(acts)[0].bestVolume, 5)
  assert.equal(computeMuscleGroupSets(acts)[0].volume, 5)
  assert.equal(computeStrengthSummary(acts).totalVolume, 5)
})

test('completed workouts group only consecutive identical sets without changing analytics', () => {
  const blocks = [
    { name: 'Bench press', sets: [
      { reps: '8', kg: '60', done: true },
      { reps: '8', kg: '60.0', done: true },
      { reps: '8', kg: '60', done: false },
      { reps: '8', kg: '60', done: true },
      { reps: '6', kg: '60', done: true },
      { reps: '8', kg: '60', done: true },
      { reps: '8', kg: '70', done: true },
    ] },
    { name: 'Squat', sets: [
      { reps: '10', kg: '', done: true },
      { reps: '10', kg: '0', done: true },
    ] },
    { name: 'Bench press', sets: [{ reps: '8', kg: '70', done: true }] },
  ]
  const grouped = groupCompletedSets(blocks)
  assert.deepEqual(grouped, [
    { name: 'Bench press', sets: 3, reps: 8, kg: 60 },
    { name: 'Bench press', sets: 1, reps: 6, kg: 60 },
    { name: 'Bench press', sets: 1, reps: 8, kg: 60 },
    { name: 'Bench press', sets: 1, reps: 8, kg: 70 },
    { name: 'Squat', sets: 2, reps: 10, kg: null },
    { name: 'Bench press', sets: 1, reps: 8, kg: 70 },
  ])
  const individual = blocks.flatMap((block) => block.sets.filter((set) => set.done).map((set) => ({
    name: block.name, sets: 1, reps: Number(set.reps), kg: Number(set.kg) || null,
  })))
  const activity = (exercises) => [{ activity_date: '2026-12-10', details: { exercises } }]
  assert.deepEqual(computeStrengthSummary(activity(grouped)), computeStrengthSummary(activity(individual)))
  assert.deepEqual(computePersonalRecords(activity(grouped)), computePersonalRecords(activity(individual)))
  assert.deepEqual(computeMuscleGroupSets(activity(grouped)), computeMuscleGroupSets(activity(individual)))
})

test('grouped sets remain editable when more than 20 identical sets are completed', () => {
  const sets = Array.from({ length: 21 }, () => ({ reps: '8', kg: '60', done: true }))
  assert.deepEqual(groupCompletedSets([{ name: 'Bench press', sets }]), [
    { name: 'Bench press', sets: 20, reps: 8, kg: 60 },
    { name: 'Bench press', sets: 1, reps: 8, kg: 60 },
  ])
})

test('computeNutritionAdherence calculates hit days and macro percentages', () => {
  const now = new Date('2026-12-21T12:00:00Z')
  const meals = [
    { meal_date: '2026-12-20', calories: 2000, protein: 160, fat: 60, carbs: 205 },
    { meal_date: '2026-12-21', calories: 2100, protein: 150, fat: 65, carbs: 220 },
    { meal_date: '2026-12-01', calories: 3500, protein: 80, fat: 120, carbs: 400 },
  ]
  const targets = { calories: 2100, protein: 160, fat: 65, carbs: 220 }

  const res = computeNutritionAdherence(meals, targets, 7, now)
  assert.equal(res.loggedDays, 2)
  assert.equal(res.avgCalories, 2050)
  assert.equal(res.calorieHitDays, 2)
  assert.equal(res.proteinHitDays, 2)
  assert.equal(res.adherencePct, 100)
  assert.ok(res.macroSplit.proteinPct > 25)
})

test('suggestGoalProgress computes values from activities and weight logs', () => {
  const now = new Date('2026-12-21T12:00:00Z')
  const activities = [
    { activity_date: '2026-12-21', calories_burned: 400, details: { distance: 5.5 } },
    { activity_date: '2026-12-19', calories_burned: 300, details: { distance: 4.0 } },
  ]
  const weightLogs = [
    { logged_at: '2026-12-05', weight_kg: 80.0 },
    { logged_at: '2026-12-20', weight_kg: 78.2 },
  ]

  const w = suggestGoalProgress(
    { goal_type: 'Kilo verme', status: 'active', created_at: '2026-12-01T10:00:00Z' },
    { activities, weightLogs, now }
  )
  assert.equal(w.value, 1.8)

  const dist = suggestGoalProgress(
    { goal_type: 'Adım / mesafe', status: 'active', created_at: '2026-12-01T10:00:00Z' },
    { activities, weightLogs, now }
  )
  assert.equal(dist.value, 9.5)

  const cal = suggestGoalProgress(
    { goal_type: 'Toplam kalori yakma', status: 'active', created_at: '2026-12-01T10:00:00Z' },
    { activities, weightLogs, now }
  )
  assert.equal(cal.value, 700)

  const custom = suggestGoalProgress({ goal_type: 'Özel', status: 'active' }, { activities, weightLogs, now })
  assert.equal(custom, null)
})

test('weight goal suggestions require two measurements since the goal began', () => {
  const goal = { goal_type: 'Kilo verme', status: 'active', created_at: '2026-12-10T10:00:00Z' }
  const before = [
    { logged_at: '2026-12-01', weight_kg: 90 },
    { logged_at: '2026-12-05', weight_kg: 85 },
  ]
  assert.equal(suggestGoalProgress(goal, { weightLogs: before }), null)
  assert.equal(suggestGoalProgress(goal, { weightLogs: [...before, { logged_at: '2026-12-12', weight_kg: 84 }] }), null)
  const result = suggestGoalProgress(goal, { weightLogs: [...before,
    { logged_at: '2026-12-12', weight_kg: 84 },
    { logged_at: '2026-12-19', weight_kg: 83 },
  ] })
  assert.equal(result.value, 1)
})

test('wall-clock timer helpers compute exact elapsed and remaining seconds across background sleep', () => {
  const t0 = 1_700_000_000_000
  assert.equal(calcElapsedSeconds(t0, t0 + 185_400), 185)
  assert.equal(calcElapsedSeconds(t0, t0 - 1000), 0)
  assert.equal(calcElapsedSeconds(null, t0), 0)

  assert.equal(calcRestRemaining(t0 + 90_000, t0 + 15_200), 75)
  assert.equal(calcRestRemaining(t0 + 90_000, t0 + 95_000), 0)
  assert.equal(calcRestRemaining(null, t0), 0)
})
