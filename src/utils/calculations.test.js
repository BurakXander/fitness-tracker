import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcDailyTarget, calcMacroTargets, isConfirmedAdult } from './calculations.js'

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
