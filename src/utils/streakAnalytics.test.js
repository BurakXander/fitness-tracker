import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeStreakAndHeatmap } from './streakAnalytics.js'

test('computeStreakAndHeatmap computes active streak, best streak and cell levels', () => {
  const now = new Date('2026-12-21T12:00:00Z')
  const meals = [
    { meal_date: '2026-12-21' },
    { meal_date: '2026-12-20' },
    { meal_date: '2026-12-19' },
    { meal_date: '2026-12-19' },
    { meal_date: '2026-12-19' },
    { meal_date: '2026-12-10' },
    { meal_date: '2026-12-11' },
  ]
  const activities = [{ activity_date: '2026-12-21' }]

  const res = computeStreakAndHeatmap(meals, activities, 28, now)
  assert.equal(res.cells.length, 28)
  assert.equal(res.currentStreak, 3)
  assert.equal(res.bestStreak, 3)
  assert.equal(res.activeDays, 5)
  assert.equal(res.cells[res.cells.length - 1].level, 3)
  assert.equal(res.cells[res.cells.length - 2].level, 1)
  assert.equal(res.cells[res.cells.length - 3].level, 2)
})

test('computeStreakAndHeatmap keeps streak when yesterday was logged and today is still empty', () => {
  const now = new Date('2026-12-21T08:00:00Z')
  const meals = [{ meal_date: '2026-12-20' }, { meal_date: '2026-12-19' }]
  const res = computeStreakAndHeatmap(meals, [], 7, now)
  assert.equal(res.currentStreak, 2)
})
