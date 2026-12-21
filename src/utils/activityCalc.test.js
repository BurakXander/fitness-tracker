import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  treadmillKcalPerMin,
  strengthSummary,
  estimateActivity,
  describeDetails,
} from './activityCalc.js'

test('treadmillKcalPerMin increases with speed, incline and body weight', () => {
  const flatWalk = treadmillKcalPerMin('Yürüyüş', 5, 0, 70)
  const inclineWalk = treadmillKcalPerMin('Yürüyüş', 5, 8, 70)
  const run = treadmillKcalPerMin('Koşu', 10, 0, 70)
  assert.ok(inclineWalk > flatWalk)
  assert.ok(run > flatWalk)
})

test('strengthSummary computes total minutes, kcal and volume', () => {
  const res = strengthSummary(
    [
      { name: 'Squat', sets: 4, reps: 8, kg: 80 },
      { name: 'Bench press', sets: 3, reps: 10, kg: 60 },
    ],
    90,
    75
  )
  assert.equal(res.volume, 4 * 8 * 80 + 3 * 10 * 60)
  assert.ok(res.minutes > 10)
  assert.ok(res.kcal > 50)
})

test('estimateActivity handles treadmill, intensity and strength modes', () => {
  const run = estimateActivity({ type: 'Koşu', duration_min: 30, speed: 10, incline: 1 }, 75)
  assert.equal(run.minutes, 30)
  assert.equal(run.distance, 5)
  assert.ok(run.kcal > 250)

  const swim = estimateActivity({ type: 'Yüzme', duration_min: 40, intensity: 'free_easy' }, 70)
  assert.equal(swim.minutes, 40)
  assert.ok(swim.kcal > 200)

  const strength = estimateActivity(
    { type: 'Ağırlık / Fitness', rest: 90, exercises: [{ name: 'Deadlift', sets: 3, reps: 5, kg: 100 }] },
    80
  )
  assert.equal(strength.volume, 1500)
  assert.ok(strength.kcal > 20)
})

test('describeDetails formats strength, treadmill and intensity summaries', () => {
  assert.match(
    describeDetails('Ağırlık / Fitness', { exercises: [{ name: 'Squat', sets: 4, reps: 8, kg: 80 }] }),
    /Squat 4×8 · 80 kg/
  )
  assert.equal(
    describeDetails('Koşu', { speed: 10, incline: 2, distance: 5.5 }),
    '10 km/s · %2 eğim · 5.5 km'
  )
  assert.equal(describeDetails('Yoga', { intensity: 'hatha' }), 'Hatha / esneme')
})
