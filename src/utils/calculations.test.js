import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  calcBMR,
  calcDailyAdjustment,
  calcDailyTarget,
  calcMacroTargets,
  calcWeeklyTrend,
  calcCheckin,
  isCheckinDue,
  isConfirmedAdult,
} from './calculations.js'

const now = new Date()
const year = now.getFullYear()
const profile = { weight_kg: 70, height_cm: 175, gender: 'male', activity_level: 'moderate' }

test('adult estimates are unavailable for minors, unknown age and the year turning 18', () => {
  for (const birth_year of [undefined, '', year - 17, year - 18, year + 1]) {
    const person = { ...profile, birth_year }
    assert.equal(isConfirmedAdult(person, now), false)
    assert.equal(calcDailyTarget(person), null)
    assert.equal(calcMacroTargets(person), null)
  }
})

test('confirmed adults retain calculated and incomplete-profile estimates', () => {
  const person = { ...profile, birth_year: year - 19 }
  assert.equal(isConfirmedAdult(person, now), true)
  assert.ok(calcDailyTarget(person).maintenance > 0)
  assert.equal(calcMacroTargets(person).estimated, false)
  assert.equal(calcMacroTargets({ birth_year: year - 19 }).estimated, true)
})

test('calcBMR differentiates male and female Mifflin-St Jeor values', () => {
  const male = calcBMR(70, 175, 25, 'male')
  const female = calcBMR(70, 175, 25, 'female')
  assert.equal(male - female, 166)
})

test('calcDailyAdjustment and calcMacroTargets clamp below BMR floor', () => {
  const person = {
    ...profile,
    birth_year: year - 25,
    goal_type: 'lose',
    weekly_rate_kg: 1,
    diet_style: 'high_protein',
    activity_level: 'sedentary',
  }
  assert.equal(calcDailyAdjustment(person), -1100)
  const macros = calcMacroTargets(person)
  assert.equal(macros.limited, true)
  assert.ok(macros.calories >= calcDailyTarget(person).bmr)
  assert.equal(macros.protein, Math.round(70 * 2.2))
})

test('isCheckinDue, calcWeeklyTrend and calcCheckin compute calorie adjustments', () => {
  const today = new Date('2026-12-21T12:00:00Z')
  assert.equal(isCheckinDue({ last_checkin_at: '2026-12-10' }, today), true)
  assert.equal(isCheckinDue({ last_checkin_at: '2026-12-18' }, today), false)

  const logs = [
    { logged_at: '2026-12-07', weight_kg: 80.0 },
    { logged_at: '2026-12-14', weight_kg: 79.8 },
    { logged_at: '2026-12-21', weight_kg: 79.6 },
  ]
  const trend = calcWeeklyTrend(logs)
  assert.ok(trend < -0.15 && trend > -0.25)

  const checkin = calcCheckin({ goal_type: 'lose', weekly_rate_kg: 0.5, calorie_adjustment: 0 }, logs)
  assert.equal(checkin.ready, true)
  assert.ok(checkin.change < 0)
})
